const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { isDeepStrictEqual } = require("node:util");
const { totalFor } = require("../commandes/order");
const { transaction } = require("../shared/postgres");

const orderLineKey = ({ order_id, product_id }) => order_id + ":" + product_id;
const tables = {
    products: { key: ["id"] },
    stock_reservations: { key: ["id"] },
    orders: { key: ["id"], unique: ["request_key", "event_id"] },
    order_items: { key: ["order_id", "product_id"], identify: orderLineKey },
    notifications: { key: ["id"], unique: ["event_id"] }
};
const identity = (row) => String(row.id);
const validId = (value) => Number.isSafeInteger(value) && value > 0;
const timestamp = (value) => value == null ? null : new Date(value).toISOString();
const unknownDelivery = "legacy-unknown";

function readSnapshot(directory) {
    const manifest = JSON.parse(fs.readFileSync(path.join(directory, "manifest.json"), "utf8"));
    function read(name) {
        const bytes = fs.readFileSync(path.join(directory, name + ".json"));
        if (createHash("sha256").update(bytes).digest("hex") !== manifest.hashes[name]) {
            throw new Error("Empreinte incorrecte pour " + name);
        }
        return JSON.parse(bytes);
    }
    const catalogue = read("products");
    const products = Array.isArray(catalogue) ? catalogue : catalogue.products;
    const reservations = Array.isArray(catalogue) ? [] : catalogue.reservations;
    const orders = read("orders");
    const notifications = read("notifications");
    const rows = {
        products: products.map(({ id, name, category, price, stock, description }) => ({ id, name, category, price, stock, description: description ?? null })),
        stock_reservations: reservations.map(({ id, items, createdAt }) => ({ id, items, created_at: timestamp(createdAt) })),
        orders: orders.map((order) => ({
            id: order.id, status: order.status, total: order.total ?? 0, created_at: timestamp(order.createdAt),
            email: order.email ?? null, request_key: order.requestKey ?? null, event_id: order.eventId ?? null,
            requested_items: order.requestedItems ?? null, notification_pending: order.notificationPending ?? false,
            error_message: order.error ?? null, error_status: order.errorStatus ?? null,
            legacy_single_line: !order.items && order.status === "Confirmed"
        })),
        order_items: orders.flatMap((order) => {
            const items = order.items ?? (order.status === "Confirmed" ? [order] : []);
            return items.map((item) => ({
                order_id: order.id, product_id: item.productId, product_name: item.productName,
                quantity: item.quantity, unit_price: item.unitPrice
            }));
        }),
        notifications: notifications.map((event) => ({
            id: event.id, order_id: event.orderId, message: event.message, created_at: timestamp(event.createdAt),
            email: event.email ?? null, event_id: event.eventId ?? null, status: event.delivery ?? unknownDelivery,
            sent_at: timestamp(event.sentAt), failed_attempts: event.failedAttempts ?? null, retry_at: timestamp(event.retryAt)
        }))
    };
    const report = {
        counts: Object.fromEntries(Object.entries(rows).map(([name, entries]) => [name, entries.length])),
        historical: {
            ordersWithoutEventId: rows.orders.filter((row) => row.event_id == null).length,
            notificationsWithoutEventId: rows.notifications.filter((row) => row.event_id == null).length,
            ordersWithoutEmail: rows.orders.filter((row) => row.email == null).length,
            notificationsWithoutEmail: rows.notifications.filter((row) => row.email == null).length,
            notificationsWithoutDelivery: notifications.filter((event) => event.delivery == null).length,
            reservationsWithoutTimestamp: rows.stock_reservations.filter((row) => row.created_at == null).length
        },
        conflicts: []
    };
    for (const [table, { identify = identity, unique = [] }] of Object.entries(tables)) {
        if (new Set(rows[table].map(identify)).size !== rows[table].length) report.conflicts.push(table + ": clé source dupliquée");
        for (const field of unique) {
            const values = rows[table].map((row) => row[field]).filter((value) => value != null);
            if (new Set(values).size !== values.length) report.conflicts.push(table + "." + field + ": clé source dupliquée");
        }
    }
    const productIds = new Set(products.map((row) => row.id));
    const ordersById = new Map(orders.map((row) => [row.id, row]));
    const validLine = (productId, quantity, price) =>
        productIds.has(productId) && validId(quantity) && Number.isFinite(price) && price >= 0;
    if (products.some((p) => !validId(p.id) || !Number.isSafeInteger(p.stock) || p.stock < 0 || !Number.isFinite(p.price) || p.price < 0)) {
        report.conflicts.push("products: identifiant, stock ou prix invalide");
    }
    if (rows.order_items.some((line) => !validLine(line.product_id, line.quantity, line.unit_price))) {
        report.conflicts.push("order_items: produit absent, quantité ou prix invalide");
    }
    if (reservations.some((reservation) => typeof reservation.id !== "string" || !reservation.items.length ||
        reservation.items.some((line) => !validLine(line.productId, line.quantity, line.unitPrice)))) {
        report.conflicts.push("stock_reservations: identifiant, produit, quantité ou prix invalide");
    }
    if (orders.some((order) => !validId(order.id) || !order.createdAt ||
        !["Pending", "Confirmed", "Rejected"].includes(order.status) ||
        (order.status === "Pending" && (!order.eventId || !order.requestedItems?.length)) ||
        (order.notificationPending && (!order.eventId || !order.items?.length)) ||
        (order.status === "Confirmed" && (!(order.items ?? [order]).length || totalFor(order.items ?? [order]) !== order.total)))) {
        report.conflicts.push("orders: état, date, identifiant ou total incompatible");
    }
    if (notifications.some((event) => {
        const order = ordersById.get(event.orderId);
        return !validId(event.id) || !event.createdAt || !order || (event.eventId && order.eventId && event.eventId !== order.eventId);
    })) report.conflicts.push("notifications: commande, date ou événement incompatible");
    if (notifications.some(({ delivery }) => delivery != null &&
        (typeof delivery !== "string" || !delivery.trim() || delivery === unknownDelivery || [...delivery].length > 30))) {
        report.conflicts.push("notifications.delivery: état incompatible avec l'archivage sans perte");
    }
    return { rows, report };
}

function normalized(row, expected) {
    return Object.fromEntries(Object.entries(expected).map(([field, value]) => {
        const actual = row[field];
        if (actual == null) return [field, actual];
        if (field.endsWith("_at")) return [field, timestamp(actual)];
        return [field, typeof value === "number" ? Number(actual) : actual];
    }));
}

async function inspect(client, { rows, report }, inserts) {
    const conflicts = [...report.conflicts];
    const issues = await schemaIssues(client, rows);
    if (issues.length) return { ...report, conflicts, schemaIssues: issues };
    if (conflicts.length) return { ...report, conflicts };
    const counts = {};
    for (const [table, { key, identify = identity, unique = [] }] of Object.entries(tables)) {
        const entries = rows[table];
        counts[table] = { inserts: 0, identical: 0 };
        if (!entries.length) continue;
        const fields = Object.keys(entries[0]).join(", ");
        // Validate target types, including precision and scale, using a read-only cast.
        const cast = await client.query(`SELECT ${fields} FROM jsonb_populate_recordset(NULL::public.${table}, $1)`,
            [JSON.stringify(entries)]);
        const predicates = [...key, ...unique].map((field, index) => `${field} = ANY($${index + 1})`);
        const selected = await client.query(`SELECT ${fields} FROM public.${table} WHERE ${predicates.join(" OR ")}`,
            [...key, ...unique].map((field) => entries.map((row) => row[field]).filter((value) => value != null)));
        const existing = new Map(selected.rows.map((row) => [identify(row), row]));
        for (const [index, row] of entries.entries()) {
            const id = identify(row);
            const previous = existing.get(id);
            const collision = unique.some((field) => row[field] != null && selected.rows.some((candidate) =>
                candidate[field] === row[field] && identify(candidate) !== id));
            if (!isDeepStrictEqual(normalized(cast.rows[index], row), row)) {
                conflicts.push(table + " " + (table === "stock_reservations" ? index + 1 : id) + ": conversion avec perte");
            } else if (collision || (previous && !isDeepStrictEqual(normalized(previous, row), row))) {
                conflicts.push(table + " " + (table === "stock_reservations" ? index + 1 : id) + ": conflit sur la cible");
            } else {
                counts[table][previous ? "identical" : "inserts"]++;
                if (!previous && inserts) inserts[table].push(row);
            }
        }
    }
    return { ...report, target: counts, conflicts };
}

async function schemaIssues(client, rows) {
    const issues = [];
    const columns = await client.query(`
        SELECT table_name, column_name, is_nullable, column_default, is_identity, identity_generation, data_type
        FROM information_schema.columns WHERE table_schema = 'public' AND table_name = ANY($1)`, [Object.keys(tables)]);
    const constraints = await client.query(`
        SELECT t.relname AS table_name, c.contype, pg_get_constraintdef(c.oid) AS definition
        FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE n.nspname = 'public' AND t.relname = ANY($1)`, [Object.keys(tables)]);
    const indexes = await client.query(`
        SELECT t.relname AS table_name, ARRAY(SELECT a.attname::text
            FROM unnest(i.indkey) WITH ORDINALITY AS k(attnum, position)
            JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.attnum
            WHERE k.position <= i.indnkeyatts ORDER BY k.position) AS fields
        FROM pg_index i JOIN pg_class t ON t.oid = i.indrelid JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE n.nspname = 'public' AND i.indisunique AND i.indisvalid AND i.indimmediate
            AND i.indpred IS NULL AND i.indexprs IS NULL AND t.relname = ANY($1)`, [Object.keys(tables)]);

    for (const [table, { key, unique = [] }] of Object.entries(tables)) {
        const target = columns.rows.filter((column) => column.table_name === table);
        const source = rows[table];
        const fields = Object.keys(source[0] ?? {});
        for (const field of fields) {
            const column = target.find((entry) => entry.column_name === field);
            if (!column) issues.push(table + "." + field + ": colonne absente");
            else if (column.is_nullable === "NO" && source.some((row) => row[field] == null)) {
                issues.push(table + "." + field + ": valeur historique NULL refusée");
            }
        }
        for (const column of target) {
            if (fields.length && !fields.includes(column.column_name) && column.is_nullable === "NO" &&
                column.column_default == null && column.is_identity === "NO") {
                issues.push(table + "." + column.column_name + ": colonne obligatoire sans valeur source ni défaut");
            }
        }
        if (!constraints.rows.some((row) => row.table_name === table && row.contype === "p" && row.definition === "PRIMARY KEY (id)")) {
            issues.push(table + ": clé primaire id absente");
        }
        if (table !== "stock_reservations" && !target.some((column) => column.column_name === "id" &&
            column.data_type === "bigint" && column.identity_generation === "BY DEFAULT")) {
            issues.push(table + ".id: identité BIGINT BY DEFAULT attendue");
        }
        for (const group of [key, ...unique.map((field) => [field])]) {
            if (!indexes.rows.some((row) => row.table_name === table && isDeepStrictEqual(row.fields, group))) {
                issues.push(table + ": unicité opérationnelle absente pour " + group.join(", "));
                if (group.every((field) => target.some((column) => column.column_name === field))) {
                    const filter = group.map((field) => field + " IS NOT NULL").join(" AND ");
                    const { rows: [{ duplicate }] } = await client.query(`
                        SELECT EXISTS (SELECT 1 FROM public.${table} WHERE ${filter}
                        GROUP BY ${group.join(", ")} HAVING count(*) > 1) AS duplicate`);
                    if (duplicate) issues.push(table + ": doublons existants pour " + group.join(", "));
                }
            }
        }
    }
    for (const [table, field, target] of [
        ["order_items", "order_id", "orders"], ["order_items", "product_id", "products"], ["notifications", "order_id", "orders"]
    ]) {
        const definition = `FOREIGN KEY (${field}) REFERENCES ${target}(id)`;
        if (!constraints.rows.some((row) => row.table_name === table && row.contype === "f" &&
            row.definition.replaceAll("public.", "").startsWith(definition) && !row.definition.includes("NOT VALID"))) {
            issues.push(table + "." + field + ": clé étrangère validée absente");
        }
    }
    return issues;
}

async function dryRun(pool, snapshot) {
    return transaction(pool, async (client) => {
        await client.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
        return inspect(client, snapshot);
    });
}

async function importSnapshot(pool, snapshot) {
    return transaction(pool, async (client) => {
        const names = Object.keys(tables).map((table) => "public." + table);
        await client.query("LOCK TABLE " + names.join(", ") + " IN SHARE ROW EXCLUSIVE MODE");
        const inserts = Object.fromEntries(Object.keys(tables).map((table) => [table, []]));
        const report = await inspect(client, snapshot, inserts);
        if (report.conflicts.length || report.schemaIssues?.length) return report;
        for (const [table, { key }] of Object.entries(tables)) {
            for (const row of inserts[table]) {
                const fields = Object.keys(row);
                const values = Object.values(row).map((value) => Array.isArray(value) ? JSON.stringify(value) : value);
                const parameters = fields.map((_, i) => "$" + (i + 1));
                await client.query(`INSERT INTO public.${table} (${fields.join(", ")}) VALUES (${parameters.join(", ")})
                    ON CONFLICT (${key.join(", ")}) DO NOTHING`, values);
            }
        }
        for (const table of ["products", "orders", "notifications"]) {
            const { rows: [sequence] } = await client.query(`
                SELECT pg_get_serial_sequence($1, 'id') AS name, max(id) AS maximum,
                    pg_sequence_last_value(pg_get_serial_sequence($1, 'id')::regclass) AS last
                FROM public.${table}`, ["public." + table]);
            if (!sequence.name) throw new Error("Identité absente pour " + table);
            if (sequence.maximum != null && BigInt(sequence.maximum) >= BigInt(sequence.last ?? 0)) {
                const next = (BigInt(sequence.maximum) + 1n).toString();
                const { rows: [{ ddl }] } = await client.query(
                    "SELECT format('ALTER SEQUENCE %s RESTART WITH %s', $1::regclass, $2::bigint) AS ddl", [sequence.name, next]);
                await client.query(ddl);
            }
        }
        return report;
    });
}

module.exports = { readSnapshot, dryRun, importSnapshot };
