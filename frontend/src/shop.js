export const presentation = {
  1: { name: "Savon naturel", image: "/images/savon.webp", description: "Un savon doux pour le rituel quotidien." },
  2: { name: "Huile essentielle", image: "/images/huile.webp", description: "Une huile aromatique aux notes végétales." },
  3: { name: "Crème naturelle", image: "/images/creme.webp", description: "Une crème à la texture souple et enveloppante." }
};

export const categoryName = (name) => ({ Cosmetique: "Cosmétiques", Huiles: "Huiles essentielles" })[name] || name;
export const productName = (product) => presentation[product.id]?.name || product.name;
const currency = new Intl.NumberFormat("fr-TN", { style: "currency", currency: "TND", currencyDisplay: "code", minimumFractionDigits: 2, maximumFractionDigits: 3 });
export const money = (value) => currency.format(value);
export const total = (items) => items.reduce((sum, { price, quantity }) => sum + Math.round(price * 1000) * quantity, 0) / 1000;

export function setQuantity(cart, productId, quantity, stock) {
  const next = { ...cart };
  if (quantity > 0) next[productId] = Math.min(quantity, stock);
  if (!next[productId] || quantity <= 0) delete next[productId];
  return next;
}

export function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

export async function api(path, options) {
  let response;
  try {
    response = await fetch("/api" + path, { ...options, signal: AbortSignal.timeout(12000) });
  } catch {
    throw new Error("Connexion indisponible. Réessaie dans un instant.");
  }
  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error("Le service est momentanément indisponible.");
  }
  if (!response.ok) throw Object.assign(new Error(body.message || "Requête impossible."), { status: response.status });
  return body;
}

export function newKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) => value.toString(16).padStart(2, "0")).join("");
}
