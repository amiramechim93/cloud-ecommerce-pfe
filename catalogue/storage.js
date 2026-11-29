const path = require("node:path");
const { store, HttpError } = require("../shared/service");
const { database, transaction, apiInteger } = require("../shared/postgres");

function productById(products, id) {
    const product = products.find((entry) => entry.id === Number(id));
    if (!product) throw new HttpError(404, "Produit introuvable");
    return product;
}

function reserveItems(products, items) {
    return items.map(({ productId, quantity }) => {
        const product = productById(products, productId);
        if (product.stock < quantity) throw new HttpError(409, "Stock insuffisant pour " + product.name);
        return { productId, productName: product.name, quantity, unitPrice: product.price };
    });
}

function replay(reservation, requested) {
    const previous = reservation.items.map(({ productId, quantity }) => ({ productId, quantity }));
    if (JSON.stringify(previous) !== JSON.stringify(requested)) throw new HttpError(409, "Réservation incompatible");
    return { reservation, created: false };
}

function jsonCatalogue() {
    const data = store("products.json", path.join(__dirname, "products.json"),
        (state) => Array.isArray(state) ? { products: state, reservations: [] } : state);
    return {
        check: data.read,
        list: () => data.read().products,
        reserve(id, items) {
            const state = data.read();
            const previous = state.reservations.find((entry) => entry.id === id);
            if (previous) return replay(previous, items);
            const reservation = { id, items: reserveItems(state.products, items) };
            for (const item of reservation.items) productById(state.products, item.productId).stock -= item.quantity;
            state.reservations.push(reservation);
            data.write(state);
            return { reservation, created: true };
        }
    };
}

function apiProduct({ id, name, category, price, stock, description }) {
    return { id: apiInteger(id), name, category, price: Number(price), stock: apiInteger(stock), description };
}

function postgresCatalogue() {
    const pool = database(require("pg").Pool);
    const fields = "id, name, category, price, stock, description";
    return {
        check: () => pool.query("SELECT 1 FROM public.products, public.stock_reservations LIMIT 0"),
        async list() {
            const { rows } = await pool.query("SELECT " + fields + " FROM public.products ORDER BY id");
            return rows.map(apiProduct);
        },
        reserve(id, items) {
            return transaction(pool, async (client) => {
                await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [id]);
                const previous = await client.query("SELECT id, items FROM public.stock_reservations WHERE id = $1", [id]);
                if (previous.rowCount) return replay(previous.rows[0], items);
                const { rows } = await client.query("SELECT " + fields +
                    " FROM public.products WHERE id = ANY($1::bigint[]) ORDER BY id FOR UPDATE",
                [items.map((item) => item.productId)]);
                const reservation = { id, items: reserveItems(rows.map(apiProduct), items) };
                for (const { productId, quantity } of reservation.items) {
                    await client.query("UPDATE public.products SET stock = stock - $2 WHERE id = $1", [productId, quantity]);
                }
                await client.query("INSERT INTO public.stock_reservations(id, items) VALUES ($1, $2)",
                    [id, JSON.stringify(reservation.items)]);
                return { reservation, created: true };
            });
        }
    };
}

module.exports = { catalogueStorage: () => process.env.DATABASE_URL ? postgresCatalogue() : jsonCatalogue(), productById };
