const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parseOrder, totalFor } = require("../commandes/order");
const { isEmail, matchesSecret, nextId } = require("../shared/service");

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
