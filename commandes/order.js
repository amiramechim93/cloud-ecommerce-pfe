const { HttpError, positiveInteger, isEmail } = require("../shared/service");

function parseOrder(body) {
    const { items, productId, quantity, email } = body || {};
    const legacy = items === undefined;
    const lines = legacy ? [{ productId, quantity }] : items;
    if (!Array.isArray(lines) || !lines.length || lines.length > 30 ||
        lines.some((line) => !positiveInteger(line?.productId) || !positiveInteger(line?.quantity) || line.quantity > 1000)) {
        throw new HttpError(400, "Produits ou quantités invalides");
    }
    if (new Set(lines.map((line) => line.productId)).size !== lines.length) {
        throw new HttpError(400, "Chaque produit doit apparaître une seule fois");
    }
    if ((!legacy || email !== undefined) && !isEmail(email)) throw new HttpError(400, "Adresse email invalide");

    const normalized = lines.map(({ productId, quantity }) => ({ productId, quantity })).sort((a, b) => a.productId - b.productId);
    return { items: normalized, email: email || null };
}

function totalFor(items) {
    return items.reduce((total, item) => total + Math.round(item.unitPrice * 1000) * item.quantity, 0) / 1000;
}

module.exports = { parseOrder, totalFor };
