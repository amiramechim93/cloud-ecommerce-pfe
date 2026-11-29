const path = require("node:path");
const { store, nextId } = require("../shared/service");
const { database, transaction, apiInteger } = require("../shared/postgres");

function needsWork(order) {
    return order.status === "Pending" || (order.status === "Confirmed" && order.notificationPending);
}

function jsonOrders() {
    const data = store("orders.json", path.join(__dirname, "orders.json"), (state) => state);
    return {
        check: data.read,
        list: data.read,
        get: (id) => data.read().find((order) => order.id === id),
        work: () => data.read().filter(needsWork),
        create(fields) {
            const orders = data.read();
            const previous = orders.find((order) => order.requestKey === fields.requestKey);
            if (previous) return { order: previous, existing: true };
            const order = { id: nextId(orders), ...fields, status: "Pending" };
            orders.push(order);
            data.write(orders);
            return { order, existing: false };
        },
        update(id, changes) {
            const orders = data.read();
            const order = orders.find((entry) => entry.id === id);
            if (!changes.status || order.status === "Pending") {
                Object.assign(order, changes);
                data.write(orders);
            }
            return order;
        }
    };
}

const orderSelect = `
    SELECT o.*, ARRAY(SELECT jsonb_build_object('productId', i.product_id::text,
        'productName', COALESCE(i.product_name, p.name), 'quantity', i.quantity,
        'unitPrice', i.unit_price::text)
        FROM public.order_items i JOIN public.products p ON p.id = i.product_id
        WHERE i.order_id = o.id ORDER BY i.product_id) AS lines
    FROM public.orders o`;

function apiOrder(row) {
    if (!row) return undefined;
    const order = {
        id: apiInteger(row.id), status: row.status, createdAt: new Date(row.created_at).toISOString(),
        email: row.email ?? null,
        requestedItems: row.requested_items?.map(({ productId, quantity }) => ({ productId, quantity })),
        requestKey: row.request_key,
        eventId: row.event_id, notificationPending: row.notification_pending, errorStatus: row.error_status
    };
    if (order.status === "Confirmed") {
        const items = row.lines.map((line) => ({ ...line, productId: apiInteger(line.productId), unitPrice: Number(line.unitPrice) }));
        if (items.length === 1) Object.assign(order, items[0]);
        if (!row.legacy_single_line) order.items = items;
        order.total = Number(row.total);
    }
    if (row.error_message != null) order.error = row.error_message;
    return order;
}

async function selectOrders(db, suffix, values) {
    const { rows } = await db.query(orderSelect + suffix, values);
    return rows.map(apiOrder);
}

function postgresOrders() {
    const pool = database(require("pg").Pool);
    async function get(db, id) {
        return (await selectOrders(db, " WHERE o.id = $1", [id]))[0];
    }
    return {
        check: () => selectOrders(pool, " LIMIT 0"),
        list: () => selectOrders(pool, " ORDER BY o.id"),
        get: (id) => Number.isSafeInteger(id) && id > 0 ? get(pool, id) : undefined,
        work: () => selectOrders(pool, " WHERE o.status = 'Pending' OR o.status = 'Confirmed' AND o.notification_pending ORDER BY o.id"),
        create(fields) {
            return transaction(pool, async (client) => {
                const result = await client.query(`
                    INSERT INTO public.orders(status, total, created_at, email, request_key, event_id, requested_items)
                    VALUES ('Pending', 0, $1, $2, $3, $4, $5)
                    ON CONFLICT (request_key) DO NOTHING RETURNING id`,
                [fields.createdAt, fields.email, fields.requestKey, fields.eventId, JSON.stringify(fields.requestedItems)]);
                const [order] = await selectOrders(client, " WHERE o.request_key = $1", [fields.requestKey]);
                return { order, existing: result.rowCount === 0 };
            });
        },
        update(id, changes) {
            return transaction(pool, async (client) => {
                if (changes.status === "Confirmed") {
                    const result = await client.query(`
                        UPDATE public.orders SET status = 'Confirmed', total = $2, notification_pending = true
                        WHERE id = $1 AND status = 'Pending'`, [id, changes.total]);
                    if (result.rowCount) {
                        for (const item of changes.items) {
                            await client.query(`
                                INSERT INTO public.order_items(order_id, product_id, product_name, quantity, unit_price)
                                VALUES ($1, $2, $3, $4, $5)`, [id, item.productId, item.productName, item.quantity, item.unitPrice]);
                        }
                    }
                } else if (changes.status === "Rejected") {
                    await client.query(`
                        UPDATE public.orders SET status = 'Rejected', error_message = $2, error_status = $3
                        WHERE id = $1 AND status = 'Pending'`, [id, changes.error, changes.errorStatus]);
                } else {
                    await client.query("UPDATE public.orders SET notification_pending = false WHERE id = $1 AND status = 'Confirmed'", [id]);
                }
                return get(client, id);
            });
        }
    };
}

module.exports = { ordersStorage: () => process.env.DATABASE_URL ? postgresOrders() : jsonOrders() };
