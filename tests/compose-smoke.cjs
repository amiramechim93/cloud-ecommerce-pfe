const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");

const web = process.env.WEB_URL || "http://localhost:8080";
const catalogue = process.env.CATALOGUE_TEST_URL || "http://localhost:3001";
const notifications = process.env.NOTIFICATIONS_TEST_URL || "http://localhost:3003";
const mail = process.env.MAILPIT_TEST_URL || "http://localhost:8025";

async function json(url) {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    assert.ok(res.ok, url + " → " + res.status);
    return res.json();
}

async function main() {
    const products = await json(catalogue + "/products");
    const product = products.find((item) => item.stock > 0);
    assert.ok(product, "Un produit doit être disponible");
    const email = "jury-" + randomBytes(5).toString("hex") + "@example.test";
    const orderKey = randomBytes(16).toString("hex");
    const create = () => fetch(web + "/api/orders", {
        method: "POST", signal: AbortSignal.timeout(12000),
        headers: { "Content-Type": "application/json", "idempotency-key": orderKey },
        body: JSON.stringify({ items: [{ productId: product.id, quantity: 1 }], email })
    });
    const response = await create();
    assert.equal(response.status, 201);
    const { order } = await response.json();
    assert.equal(order.status, "Confirmed");
    assert.equal(order.total, product.price);
    const replay = await create();
    assert.equal(replay.status, 200);
    assert.equal((await replay.json()).order.id, order.id);
    assert.equal((await json(catalogue + "/products/" + product.id)).stock, product.stock - 1);
    assert.equal((await json(web + "/orders/" + order.id)).status, "Confirmed");
    for (let attempt = 0; attempt < 24; attempt += 1) {
        const { messages } = await json(mail + "/api/v1/messages");
        const history = (await json(notifications + "/notifications")).filter((entry) => entry.orderId === order.id);
        const [delivery] = history;
        const received = (messages || []).filter((entry) => entry.Subject === "Confirmation de commande #" + order.id &&
            entry.To.some((recipient) => recipient.Address === email));
        if (delivery?.delivery === "sent" && received.length) {
            assert.equal(received.length, 1);
            assert.equal(history.length, 1);
            assert.equal(delivery.email, undefined);
            console.log("Commande", order.id, "confirmée, stock", product.stock, "→", product.stock - 1, "et email reçu dans Mailpit");
            return;
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
    assert.fail("Confirmation SMTP non reçue dans Mailpit");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
