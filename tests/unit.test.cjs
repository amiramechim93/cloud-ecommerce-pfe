const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { once } = require("node:events");
const { parseOrder, totalFor } = require("../commandes/order");
const { isEmail, matchesSecret, nextId, request } = require("../shared/service");

test("normalise le panier et préserve le contrat historique", () => {
    assert.deepEqual(parseOrder({ productId: 1, quantity: 2 }), {
        items: [{ productId: 1, quantity: 2 }], email: null
    });
    assert.deepEqual(parseOrder({ email: "jury@example.test", items: [{ productId: 2, quantity: 1 }, { productId: 1, quantity: 3 }] }), {
        email: "jury@example.test", items: [{ productId: 1, quantity: 3 }, { productId: 2, quantity: 1 }]
    });
});

test("rejette les paniers et adresses invalides", () => {
    const item = { productId: 1, quantity: 1 };
    for (const body of [null, { productId: -1, quantity: 1 }, { productId: 1, quantity: "2" },
        { items: [null] }, { items: [item] }, { items: [item, item], email: "jury@example.test" },
        { items: [item], email: "a@b.c\r\nBcc: other@example.test" }]) {
        assert.throws(() => parseOrder(body), { status: 400 });
    }
    assert.equal(isEmail("jury@example.test"), true);
});

test("calcule en millimes et produit un identifiant après le maximum", () => {
    assert.equal(totalFor([{ unitPrice: 0.1, quantity: 3 }, { unitPrice: 0.256, quantity: 2 }]), 0.812);
    assert.equal(nextId([{ id: 10 }, { id: 3 }]), 11);
    assert.equal(matchesSecret("abcd", "abcd"), true);
    assert.equal(matchesSecret("abcd", "abc"), false);
    assert.equal(matchesSecret("", ""), false);
});

test("distingue le statut HTTP, la réponse illisible et le délai dépassé", async (t) => {
    const server = createServer((req, res) => {
        if (req.url === "/delai") return;
        if (req.url === "/html") {
            res.writeHead(500, { "Content-Type": "text/html" }).end("<h1>Erreur</h1>");
            return;
        }
        res.writeHead(403, { "Content-Type": "application/json" }).end('{"message":"Accès réservé"}');
    });
    server.listen(0, "127.0.0.1");
    t.after(() => {
        server.close();
        server.closeAllConnections();
    });
    await once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port;
    assert.equal((await request(url)).status, 403);
    for (const [target, cause] of [
        [url + "/html", { kind: "invalid-json", status: 500 }],
        [url + "/delai", { kind: "timeout", status: undefined }],
        ["url-invalide", { kind: "transport", status: undefined }]
    ]) {
        await assert.rejects(request(target), (error) => {
            assert.equal(error.status, 503);
            assert.deepEqual(error.cause, cause);
            return true;
        });
    }
});
