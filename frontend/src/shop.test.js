import { test } from "node:test";
import assert from "node:assert/strict";
import { api, categoryName, setQuantity, total, newKey } from "./shop.js";

test("borne le panier par stock, permet le retrait et ne mute pas", () => {
  const initial = { 1: 1 };
  assert.deepEqual(setQuantity(initial, 1, 20, 3), { 1: 3 });
  assert.deepEqual(setQuantity(initial, 1, 0, 3), {});
  assert.deepEqual(setQuantity(initial, 2, 1, 0), { 1: 1 });
  assert.deepEqual(initial, { 1: 1 });
});

test("conserve les montants en millimes et crée des clés de requête", () => {
  assert.equal(total([{ price: 0.253, quantity: 2 }, { price: 0.1, quantity: 3 }]), 0.806);
  assert.equal(categoryName("Cosmetique"), "Cosmétiques");
  const key = newKey();
  assert.match(key, /^[a-f0-9]{32}$/);
  assert.notEqual(key, newKey());
});

test("distingue les erreurs de l’API d’une réponse HTML de l’hébergeur", async (t) => {
  const responses = [
    Response.json([{ id: 1 }]),
    Response.json({ message: "Stock insuffisant" }, { status: 409 }),
    new Response("<html>Indisponible</html>", { status: 502, headers: { "Content-Type": "text/html" } })
  ];
  const fetchMock = t.mock.method(globalThis, "fetch", async (path, { headers }) => {
    assert.equal(path, "/api/products");
    assert.equal(headers.get("Accept"), "application/json");
    assert.equal(headers.has("X-Internal-Token"), false);
    return responses.shift();
  });

  assert.deepEqual(await api("/products"), [{ id: 1 }]);
  await assert.rejects(api("/products"), { message: "Stock insuffisant", status: 409 });
  await assert.rejects(api("/products"), /API est momentanément inaccessible/);
  assert.equal(fetchMock.mock.callCount(), 3);
});
