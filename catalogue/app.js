const express = require("express");
const { service, health, listen, internal, positiveInteger, HttpError } = require("../shared/service");
const { catalogueStorage, productById } = require("./storage");
const productDescriptions = new Map(require("../seed/products.json").map(({ id, name, description }) => [id + ":" + name, description]));

const app = service("catalogue", express);
const data = catalogueStorage();
const plain = (value) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

function describe(product) {
    return { ...product, description: product.description || productDescriptions.get(product.id + ":" + product.name) };
}

app.get("/", (req, res) => res.json({ message: "Service Catalogue - E-commerce API", status: "Running" }));
health(app, data);

app.get("/products", async (req, res) => {
    const { q = "", category = "", page, limit } = req.query;
    if (typeof q !== "string" || typeof category !== "string" || q.length > 120 || category.length > 80) {
        throw new HttpError(400, "Filtres invalides");
    }
    const products = (await data.list()).map(describe).filter((p) =>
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

app.get("/products/:id", async (req, res) => res.json(describe(productById(await data.list(), req.params.id))));
app.get("/products/:id/availability", async (req, res) => {
    const product = productById(await data.list(), req.params.id);
    const quantity = Number(req.query.quantity ?? 1);
    if (!positiveInteger(quantity)) throw new HttpError(400, "Quantité invalide");
    res.json({ productId: product.id, available: product.stock >= quantity, stock: product.stock });
});

app.post("/internal/reservations", internal, async (req, res) => {
    const { reservationId, items } = req.body || {};
    if (typeof reservationId !== "string" || !/^[a-f0-9-]{36}$/i.test(reservationId) ||
        !Array.isArray(items) || !items.length || items.length > 30 ||
        items.some((item) => !positiveInteger(item?.productId) || !positiveInteger(item?.quantity)) ||
        new Set(items.map((item) => item.productId)).size !== items.length) {
        throw new HttpError(400, "Réservation invalide");
    }

    const requested = items.map(({ productId, quantity }) => ({ productId, quantity }));
    const { reservation, created } = await data.reserve(reservationId, requested);
    res.status(created ? 201 : 200).json(reservation);
});

listen(app, 3001);
