const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { spawn } = require("node:child_process");
const { once } = require("node:events");

const root = path.resolve(__dirname, "..");
const token = "integration-token";
const key = () => randomBytes(16).toString("hex");
const email = "jury@example.test";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function call(url, route, method = "GET", body, headers = {}) {
    const response = await fetch(url + route, {
        method, headers: { "Content-Type": "application/json", ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(7000)
    });
    return { status: response.status, body: await response.json() };
}

async function eventually(check) {
    for (let i = 0; i < 45; i += 1) {
        if (await check()) return;
        await sleep(150);
    }
    assert.fail("État attendu indisponible après 6,75 secondes");
}

const postgres = Boolean(process.env.NORIA_TEST_PG_PORT);

test("API réelles, course de stock, reprise et persistance " + (postgres ? "(PostgreSQL)" : "(JSON)"), { timeout: 45000 }, async (t) => {
    let databaseUrl = "";
    if (postgres) {
        const { fixture, extendSchema } = require("./postgres-fixture.cjs");
        const { pool, url } = await fixture(t, "noria_api");
        await extendSchema(pool);
        for (const { id, name, category, price, stock, description } of require("../seed/products.json")) {
            await pool.query("INSERT INTO public.products (id, name, category, price, stock, description) VALUES ($1, $2, $3, $4, $5, $6)",
                [id, name, category, price, stock, description]);
        }
        databaseUrl = url;
    }
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), "noria-api-"));
    const children = new Set();
    t.after(async () => {
        await Promise.all([...children].map(async (child) => {
            const closed = once(child, "close");
            child.kill();
            await closed;
        }));
        await fs.rm(temp, { force: true, recursive: true });
    });

    async function start(name, filename, env = {}) {
        const child = spawn(process.execPath, ["app.js"], {
            cwd: path.join(root, name),
            env: { ...process.env, PORT: "0", INTERNAL_TOKEN: token,
                RENDER: "", PUBLIC_DEMO: "", CHECKOUT_CODE: "", SEED_FILE: path.join(root, "seed", filename),
                DATA_DIR: path.join(temp, name), DATABASE_URL: name === "notifications" ? "" : databaseUrl,
                MAIL_TRANSPORT: "auto", SMTP_HOST: "", RESEND_API_KEY: "", ...env },
            stdio: ["ignore", "pipe", "pipe"]
        });
        children.add(child);
        child.once("close", () => children.delete(child));
        let output = "";
        child.stderr.on("data", (chunk) => { output += chunk; });
        child.stdout.on("data", (chunk) => { output += chunk; });
        await eventually(() => /Port \d+/.test(output) || child.exitCode !== null);
        const match = /Port (\d+)/.exec(output);
        assert.ok(match, output);
        return { child, url: "http://127.0.0.1:" + match[1] };
    }

    async function stop({ child }) {
        const closed = once(child, "close");
        child.kill();
        await closed;
    }

    const catalogue = await start("catalogue", "products.json");
    const catalogPort = new URL(catalogue.url).port;
    const notifications = await start("notifications", "notifications.json");
    const notifyPort = new URL(notifications.url).port;
    const ordersEnv = { CATALOGUE_URL: catalogue.url, NOTIFICATIONS_URL: notifications.url };
    const orders = await start("commandes", "orders.json", ordersEnv);
    const create = (body, id = key()) => call(orders.url, "/orders", "POST", body, { "idempotency-key": id });

    assert.equal((await call(catalogue.url, "/health")).status, 200);
    const listing = await call(orders.url, "/api/products?q=cosmétique&page=1&limit=1");
    assert.equal(listing.body.total, 2);
    assert.equal(listing.body.items.length, 1);
    assert.equal((await call(orders.url, "/api/products?q=rituel")).body[0].description,
        "Un savon doux pour le rituel quotidien.");
    assert.equal((await call(catalogue.url, "/products?limit=101")).status, 400);
    assert.equal((await call(catalogue.url, "/products/1/availability?quantity=51")).body.available, false);
    assert.equal((await call(catalogue.url, "/internal/reservations", "POST", {})).status, 403);
    assert.equal((await call(notifications.url, "/notify", "POST", {})).status, 403);
    assert.equal((await call(notifications.url, "/notify", "POST", {}, { "x-internal-token": token })).status, 400);
    assert.equal((await call(notifications.url, "/notify", "POST", {
        eventId: "-".repeat(36), orderId: 1, message: "Confirmation", email
    }, { "x-internal-token": token })).status, 400);
    assert.equal((await create({ productId: 999, quantity: 1 })).status, 404);
    assert.equal((await create({ productId: 1, quantity: 0 })).status, 400);
    assert.equal((await create({ items: [{ productId: 1, quantity: 1 }, { productId: 3, quantity: 21 }], email })).status, 409);
    assert.equal((await call(catalogue.url, "/products/1")).body.stock, 50);

    const basket = { items: [{ productId: 1, quantity: 40 }, { productId: 2, quantity: 2 }], email };
    const keys = [key(), key()];
    const submitted = await Promise.all(keys.map((id) => create(basket, id)));
    assert.deepEqual(submitted.map(({ status }) => status).sort(), [201, 409]);
    const index = submitted.findIndex((entry) => entry.status === 201);
    const created = submitted[index];
    const idempotency = keys[index];
    const replays = await Promise.all([create(basket, idempotency), create(basket, idempotency)]);
    for (const result of replays) {
        assert.equal(result.status, 200);
        assert.equal(result.body.order.id, created.body.order.id);
    }
    assert.equal(created.body.order.total, 650);
    assert.equal((await create({ ...basket, email: "autre@example.test" }, idempotency)).status, 409);
    assert.equal((await call(catalogue.url, "/products/1")).body.stock, 10);
    assert.equal((await call(catalogue.url, "/products/2")).body.stock, 28);
    await eventually(async () => (await call(notifications.url, "/notifications")).body.length === 1);
    const event = (await call(notifications.url, "/notifications")).body[0];
    const replay = await call(notifications.url, "/notify", "POST",
        { eventId: event.eventId, orderId: event.orderId, message: event.message, email }, { "x-internal-token": token });
    assert.equal(replay.status, 200);
    assert.equal(replay.body.notification.email, undefined);
    const conflict = await call(notifications.url, "/notify", "POST",
        { eventId: event.eventId, orderId: event.orderId, message: "Autre confirmation", email }, { "x-internal-token": token });
    assert.equal(conflict.status, 409);
    assert.equal((await call(notifications.url, "/notifications")).body.length, 1);

    await stop(catalogue);
    const pending = await create({ productId: 3, quantity: 1 });
    assert.equal(pending.status, 202);
    assert.equal(pending.body.order.status, "Pending");
    await stop(orders);
    await stop(notifications);
    const restartedCatalogue = await start("catalogue", "products.json", { PORT: catalogPort });
    const restartedOrders = await start("commandes", "orders.json", {
        ...ordersEnv, PUBLIC_DEMO: "true", CHECKOUT_CODE: "demo-code", DEMO_RECIPIENT: email
    });
    const orderPath = "/orders/" + pending.body.order.id;
    const ownerHeaders = { "x-order-key": pending.body.orderKey };
    await eventually(async () => (await call(restartedOrders.url, orderPath, "GET", undefined, ownerHeaders)).body.status === "Confirmed");
    assert.equal((await call(restartedCatalogue.url, "/products/3")).body.stock, 19);
    const restartedNotifications = await start("notifications", "notifications.json", { PORT: notifyPort, RENDER: "true" });
    assert.equal((await call(restartedNotifications.url, "/notifications")).status, 403);
    assert.equal((await call(restartedNotifications.url, "/notifications", "POST", {})).status, 403);
    await eventually(async () => (await call(restartedNotifications.url, "/notifications", "GET", undefined, { "x-internal-token": token })).body.length === 2);
    assert.equal((await call(restartedOrders.url, "/orders")).status, 403);
    assert.equal((await call(restartedOrders.url, orderPath)).status, 404);
    assert.equal((await call(restartedOrders.url, "/orders", "POST", basket)).status, 403);
    const unauthorized = await call(restartedOrders.url, "/orders", "POST", { ...basket, email: "other@example.test" },
        { "x-checkout-code": "demo-code", "idempotency-key": key() });
    assert.equal(unauthorized.status, 400);

    const reservationHeaders = { "x-internal-token": token };
    const reservation = { reservationId: require("node:crypto").randomUUID(), items: [{ productId: 3, quantity: 2 }] };
    const attempts = await Promise.all([1, 2].map(() =>
        call(restartedCatalogue.url, "/internal/reservations", "POST", reservation, reservationHeaders)));
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 201]);
    assert.deepEqual(attempts[0].body, attempts[1].body);
    const incompatible = { ...reservation, items: [{ productId: 3, quantity: 3 }] };
    assert.equal((await call(restartedCatalogue.url, "/internal/reservations", "POST", incompatible, reservationHeaders)).status, 409);
    assert.equal((await call(restartedCatalogue.url, "/products/3")).body.stock, 17);
});
