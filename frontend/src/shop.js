export const presentation = {
  1: { image: "/images/savon.webp" },
  2: { image: "/images/huile.webp" },
  3: { image: "/images/creme.webp" }
};

export const categoryName = (name) => ({ Cosmetique: "Cosmétiques", Huiles: "Huiles essentielles" })[name] || name;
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
  const headers = new Headers(options?.headers);
  headers.set("Accept", "application/json");
  const signal = AbortSignal.timeout(12000);
  try {
    const response = await fetch("/api" + path, { ...options, headers, signal });
    const type = response.headers.get("content-type") || "";
    if (!type.toLowerCase().includes("application/json")) {
      throw new Error("L’API est momentanément inaccessible. Réessaie dans un instant.");
    }
    const body = await response.json();
    if (!body || typeof body !== "object") throw new Error("La réponse de l’API est inattendue.");
    if (!response.ok) throw Object.assign(new Error(body.message || "Requête impossible."), { status: response.status });
    return body;
  } catch (error) {
    if (signal.aborted) throw new Error("L’API met trop de temps à répondre. Réessaie dans un instant.");
    if (error instanceof TypeError) throw new Error("Connexion indisponible. Réessaie dans un instant.");
    if (error instanceof SyntaxError) throw new Error("La réponse de l’API est illisible. Réessaie dans un instant.");
    throw error;
  }
}

export function newKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) => value.toString(16).padStart(2, "0")).join("");
}

export function checkoutContact(form) {
  const value = (name) => String(form.get(name) ?? "").trim();
  const firstName = value("firstName");
  const lastName = value("lastName");
  const email = value("email");
  const phone = value("phone");
  const address = value("address").replace(/\r\n?/g, "\n");
  const validName = (name) => name.length <= 80 && /^\p{L}[\p{L}\p{M} .’'\-]*$/u.test(name);
  if (!validName(firstName) || !validName(lastName)) throw new Error("Vérifie le prénom et le nom.");
  if (email.length > 254 || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) {
    throw new Error("Vérifie l’adresse email.");
  }
  if (phone.length > 32 || !/^\+?[0-9 ().-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ""))) {
    throw new Error("Saisis un numéro de téléphone de 7 à 15 chiffres.");
  }
  if (!address || address.length > 500 || /[\x00-\x09\x0B-\x1F\x7F]/.test(address)) {
    throw new Error("Vérifie l’adresse de livraison.");
  }
  return { email, customer: { firstName, lastName, phone, address } };
}
