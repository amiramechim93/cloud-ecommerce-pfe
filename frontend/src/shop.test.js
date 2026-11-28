import { test } from "node:test";
import assert from "node:assert/strict";
import { categoryName, setQuantity, total, newKey } from "./shop.js";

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
