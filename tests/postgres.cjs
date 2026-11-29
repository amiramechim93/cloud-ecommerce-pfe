const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { fixture, extendSchema } = require("./postgres-fixture.cjs");
const { readSnapshot, dryRun, importSnapshot } = require("../database/snapshot");

test("Schéma PostgreSQL Supabase, migration additive et idempotente", { timeout: 30000 }, async (t) => {
    const { pool } = await fixture(t, "noria_schema");
    await pool.query(`
        INSERT INTO public.orders(id, email, status, total) VALUES (101, 'fixture@example.test', 'Confirmed', 4.25);
        INSERT INTO public.notifications(id, order_id, email, status)
        VALUES (102, 101, 'fixture@example.test', 'sent');
    `);
    const originals = async () => (await pool.query(`
        SELECT to_jsonb(o) AS orders, to_jsonb(n) AS notifications FROM public.orders o
        JOIN public.notifications n ON n.order_id = o.id WHERE n.id = 102`)).rows[0];
    const before = await originals();
    await extendSchema(pool);
    const first = await originals();
    await extendSchema(pool);
    const second = await originals();
    assert.deepEqual(second, first);
    for (const table of ["orders", "notifications"]) {
        for (const [column, value] of Object.entries(before[table])) assert.deepEqual(second[table][column], value);
    }

    const { rows: [notification] } = await pool.query(`
        WITH history AS (
            INSERT INTO public.orders (email, status, total) VALUES (NULL, 'Confirmed', 4.25) RETURNING id
        )
        INSERT INTO public.notifications(order_id, email, status, message)
        SELECT id, NULL, 'suppressed', 'Confirmation historique' FROM history
        RETURNING email, status, message`);
    assert.deepEqual(notification, { email: null, status: "suppressed", message: "Confirmation historique" });
    await assert.rejects(pool.query(`
        INSERT INTO public.notifications(order_id, email, status) VALUES (-1, NULL, 'sent')`), { code: "23503" });
    const reservation = "INSERT INTO public.stock_reservations(id, items) VALUES ($1, $2)";
    const eventId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    await pool.query(reservation, [eventId, '[{"productId":1,"quantity":1}]']);
    await assert.rejects(pool.query(reservation, [eventId, '[{"productId":1,"quantity":1}]']), { code: "23505" });
    await assert.rejects(pool.query(reservation, ["empty", "[]"]), { code: "23514" });

    const indexes = await pool.query("SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname LIKE 'noria_%'");
    assert.deepEqual(indexes.rows.map(({ indexname }) => indexname).sort(), [
        "noria_notifications_event_id", "noria_order_items_order_product", "noria_orders_event_id", "noria_orders_request_key"
    ]);
});

test("Migration PostgreSQL locale, simulation, conflits et rejeu", { timeout: 30000 }, async (t) => {
    const { pool } = await fixture(t, "noria_migration");
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "noria-dry-run-"));
    t.after(() => fs.rm(directory, { recursive: true, force: true }));
    const createdAt = "2026-01-12T13:45:00.123Z";
    const line = { productId: 5, productName: "Savon", quantity: 2, unitPrice: 3.25 };
    const artifacts = {
        products: { products: [{ id: 5, name: "Savon", category: "Soins", price: 3.25, stock: 29 }],
            reservations: [{ id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", items: [line] }] },
        orders: [{ id: 42, status: "Confirmed", total: 6.5, createdAt, ...line }],
        notifications: [{ id: 12, orderId: 42, message: "Confirmation", createdAt }]
    };
    const hashes = {};
    for (const [name, json] of Object.entries(artifacts)) {
        const body = JSON.stringify(json);
        hashes[name] = createHash("sha256").update(body).digest("hex");
        await fs.writeFile(path.join(directory, name + ".json"), body);
    }
    await fs.writeFile(path.join(directory, "manifest.json"), JSON.stringify({ hashes }));
    const snapshot = readSnapshot(directory);
    assert.deepEqual(snapshot.report.conflicts, []);
    const base = await dryRun(pool, snapshot);
    assert.ok(base.schemaIssues.some((issue) => issue.includes("request_key")));
    assert.ok(base.schemaIssues.some((issue) => issue.includes("stock_reservations")));
    await pool.query(`
        INSERT INTO public.products(id, name, category, price, stock) VALUES (1, 'Test', 'Soins', 1, 2);
        INSERT INTO public.orders(id, email, status, total) VALUES (1, 'fixture@example.test', 'Confirmed', 2);
        INSERT INTO public.order_items(order_id, product_id, quantity, unit_price) VALUES (1, 1, 1, 1), (1, 1, 1, 1);
    `);
    const duplicates = await dryRun(pool, snapshot);
    assert.ok(duplicates.schemaIssues.some((issue) => issue.includes("doublons existants pour order_id, product_id")));
    await pool.query("TRUNCATE public.notifications, public.order_items, public.orders, public.products RESTART IDENTITY");
    await extendSchema(pool);
    const initial = await dryRun(pool, snapshot);
    assert.deepEqual(initial.conflicts, []);
    assert.equal(initial.target.orders.inserts, 1);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM public.orders")).rows[0].n, 0);
    await pool.query("INSERT INTO public.products(id, name, category, price, stock) VALUES (5, 'Autre', 'Soins', 3.25, 29)");
    const conflict = await importSnapshot(pool, snapshot);
    assert.equal(conflict.conflicts.length, 1);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM public.orders")).rows[0].n, 0);
    await pool.query("DELETE FROM public.products");
    assert.deepEqual((await importSnapshot(pool, snapshot)).conflicts, []);
    const repeated = await importSnapshot(pool, snapshot);
    assert.ok(Object.values(repeated.target).every(({ inserts, identical }) => inserts === 0 && identical === 1));
    const order = (await pool.query("SELECT id, created_at, total, notification_pending FROM public.orders")).rows[0];
    assert.equal(order.id, "42");
    assert.equal(order.created_at.toISOString(), createdAt);
    assert.equal(order.total, "6.50");
    assert.equal(order.notification_pending, false);
    assert.equal((await pool.query("SELECT stock FROM public.products")).rows[0].stock, 29);
    assert.equal((await pool.query("SELECT created_at FROM public.stock_reservations")).rows[0].created_at, null);
    assert.equal((await pool.query("INSERT INTO public.orders(status, total) VALUES ('Pending', 0) RETURNING id")).rows[0].id, "43");
    await pool.query("ALTER TABLE public.products ALTER COLUMN price TYPE numeric(10,1)");
    const rounded = await dryRun(pool, snapshot);
    assert.ok(rounded.conflicts.some((issue) => issue.includes("conversion avec perte")));
});
