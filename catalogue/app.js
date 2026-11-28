const path = require("node:path");
const express = require("express");
const { service, store, health, listen, internal, positiveInteger, HttpError } = require("../shared/service");
const productDescriptions = new Map(require("../seed/products.json").map(({ id, name, description }) => [id + ":" + name, description]));

const app = service("catalogue", express);
const data = store("products.json", path.join(__dirname, "products.json"),
    (state) => Array.isArray(state) ? { products: state, reservations: [] } : state);
const plain = (value) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

function describe(product) {
    return { ...product, description: product.description || productDescriptions.get(product.id + ":" + product.name) };
}

function productById(products, id) {
    const product = products.find((entry) => entry.id === Number(id));
    if (!product) throw new HttpError(404, "Produit introuvable");
    return product;
}

app.get("/", (req, res) => res.json({ message: "Service Catalogue - E-commerce API", status: "Running" }));
health(app, data);

app.get("/products", (req, res) => {
    const { q = "", category = "", page, limit } = req.query;
    if (typeof q !== "string" || typeof category !== "string" || q.length > 120 || category.length > 80) {
        throw new HttpError(400, "Filtres invalides");
    }
    const products = data.read().products.map(describe).filter((p) =>
        (!category || plain(p.category) === plain(category)) &&
        (!q || plain([p.name, p.category, p.description].join(" ")).includes(plain(q))));
    if (page === undefined && limit === undefined) return res.json(products);
    const current = Number(page ?? 1);
    const size = Number(limit ?? 12);
    if (!positiveInteger(current) || current > 100000 || !positiveInteger(size) || size > 100) {
        throw new HttpError(400, "Pagination invalide");
    }
    return res.json({ items: products.slice((current - 1) * size, current * size), total: products.length, page: current, limit: size });
});

app.get("/products/:id", (req, res) => res.json(describe(productById(data.read().products, req.params.id))));
app.get("/products/:id/availability", (req, res) => {
    const product = productById(data.read().products, req.params.id);
    const quantity = Number(req.query.quantity ?? 1);
    if (!positiveInteger(quantity)) throw new HttpError(400, "Quantité invalide");
    res.json({ productId: product.id, available: product.stock >= quantity, stock: product.stock });
});

app.post("/internal/reservations", internal, (req, res) => {
    const { reservationId, items } = req.body || {};
    if (typeof reservationId !== "string" || !/^[a-f0-9-]{36}$/i.test(reservationId) ||
        !Array.isArray(items) || !items.length || items.length > 30 ||
        items.some((item) => !positiveInteger(item?.productId) || !positiveInteger(item?.quantity)) ||
        new Set(items.map((item) => item.productId)).size !== items.length) {
        throw new HttpError(400, "Réservation invalide");
    }

    // No asynchronous step between read, validation and atomic write.
    const state = data.read();
    const existing = state.reservations.find((entry) => entry.id === reservationId);
    if (existing) {
        const previous = existing.items.map(({ productId, quantity }) => ({ productId, quantity }));
        const requested = items.map(({ productId, quantity }) => ({ productId, quantity }));
        if (JSON.stringify(previous) !== JSON.stringify(requested)) throw new HttpError(409, "Réservation incompatible");
        return res.json(existing);
    }
    const reserved = items.map(({ productId, quantity }) => {
        const product = productById(state.products, productId);
        if (product.stock < quantity) throw new HttpError(409, "Stock insuffisant pour " + product.name);
        return { productId, productName: product.name, quantity, unitPrice: product.price };
    });
    for (const item of reserved) productById(state.products, item.productId).stock -= item.quantity;
    const reservation = { id: reservationId, items: reserved };
    state.reservations.push(reservation);
    data.write(state);
    res.status(201).json(reservation);
});

listen(app, 3001);
