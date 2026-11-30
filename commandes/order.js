const { HttpError, positiveInteger, isEmail } = require("../shared/service");

function parseCustomer(customer) {
    if (!customer || typeof customer !== "object" || Array.isArray(customer)) {
        throw new HttpError(400, "Coordonnées client invalides");
    }
    const clean = (value) => typeof value === "string" ? value.trim() : "";
    const firstName = clean(customer.firstName);
    const lastName = clean(customer.lastName);
    const phone = clean(customer.phone);
    const address = clean(customer.address).replace(/\r\n?/g, "\n");
    const validName = (name) => name.length <= 80 && /^\p{L}[\p{L}\p{M} .’'\-]*$/u.test(name);
    if (!validName(firstName) || !validName(lastName)) throw new HttpError(400, "Prénom ou nom invalide");
    if (phone.length > 32 || !/^\+?[0-9 ().-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ""))) {
        throw new HttpError(400, "Numéro de téléphone invalide");
    }
    if (!address || address.length > 500 || /[\x00-\x09\x0B-\x1F\x7F]/.test(address)) {
        throw new HttpError(400, "Adresse de livraison invalide");
    }
    return { firstName, lastName, phone, address };
}

function parseOrder(body) {
    const { items, productId, quantity, email, customer } = body || {};
    const legacy = items === undefined;
    const lines = legacy ? [{ productId, quantity }] : items;
    if (!Array.isArray(lines) || !lines.length || lines.length > 30 ||
        lines.some((line) => !positiveInteger(line?.productId) || !positiveInteger(line?.quantity) || line.quantity > 1000)) {
        throw new HttpError(400, "Produits ou quantités invalides");
    }
    if (new Set(lines.map((line) => line.productId)).size !== lines.length) {
        throw new HttpError(400, "Chaque produit doit apparaître une seule fois");
    }
    if ((!legacy || email !== undefined || customer !== undefined) && !isEmail(email)) {
        throw new HttpError(400, "Adresse email invalide");
    }

    const normalized = lines.map(({ productId, quantity }) => ({ productId, quantity })).sort((a, b) => a.productId - b.productId);
    return { items: normalized, email: email || null, ...(customer === undefined ? {} : { customer: parseCustomer(customer) }) };
}

function totalFor(items) {
    return items.reduce((total, item) => total + Math.round(item.unitPrice * 1000) * item.quantity, 0) / 1000;
}

module.exports = { parseOrder, totalFor };
