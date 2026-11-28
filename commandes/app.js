const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const { service, store, health, listen, internalHeaders, matchesSecret, nextId, request, HttpError, spaceDeployment, spaceOrigin } = require("../shared/service");
const { parseOrder, totalFor } = require("./order");

const app = service("commandes", express);
const catalogueUrl = spaceDeployment ? spaceOrigin("CATALOGUE_URL") : process.env.CATALOGUE_URL || "http://localhost:3001";
const notificationsUrl = spaceDeployment ? spaceOrigin("NOTIFICATIONS_URL", { optional: true }) : process.env.NOTIFICATIONS_URL || "http://localhost:3003";
const data = store("orders.json", path.join(__dirname, "orders.json"), (state) => state);
const publicMode = spaceDeployment || process.env.PUBLIC_DEMO === "true";
const checkoutCode = process.env.CHECKOUT_CODE;
const activeOrders = new Map();
const activeNotifications = new Set();

if (publicMode && (!checkoutCode || !process.env.INTERNAL_TOKEN || !process.env.DEMO_RECIPIENT)) {
    throw new Error("Le mode public requiert CHECKOUT_CODE, INTERNAL_TOKEN et DEMO_RECIPIENT");
}

function update(id, changes) {
    const orders = data.read();
    const order = orders.find((entry) => entry.id === id);
    Object.assign(order, changes);
    data.write(orders);
    return order;
}

function advance(order) {
    if (order.status !== "Pending") return Promise.resolve(order);
    if (activeOrders.has(order.id)) return activeOrders.get(order.id);

    const job = reserve(order).finally(() => activeOrders.delete(order.id));
    activeOrders.set(order.id, job);
    return job;
}

async function reserve(order) {
    const result = await request(catalogueUrl + "/internal/reservations", {
        method: "POST", headers: internalHeaders(),
        body: JSON.stringify({ reservationId: order.eventId, items: order.requestedItems })
    });

    if (result.status === 404 || result.status === 409) {
        return update(order.id, { status: "Rejected", error: result.body.message, errorStatus: result.status });
    }
    if (!result.ok) {
        throw new HttpError(503, "Vérification du stock momentanément indisponible", {
            cause: { kind: "http", status: result.status }
        });
    }

    const { items } = result.body;
    const legacy = items.length === 1 ? items[0] : {};
    const confirmed = update(order.id, {
        ...legacy, items, total: totalFor(items), status: "Confirmed", notificationPending: true
    });
    void notify(confirmed);
    return confirmed;
}

function logReservationFailure(id, error) {
    const { kind, status } = error.cause || {};
    const reason = {
        http: "réponse Catalogue",
        "invalid-json": "réponse Catalogue illisible",
        timeout: "délai Catalogue dépassé (5,5 s)",
        transport: "connexion Catalogue impossible ou redirection"
    }[kind] || "erreur interne";
    console.warn("Réservation à reprendre", id, reason, status ? "HTTP " + status : "");
}

async function notify(order) {
    if (!notificationsUrl || !order.notificationPending || activeNotifications.has(order.id)) return;
    activeNotifications.add(order.id);
    try {
        const products = order.items.map((item) => item.productName).join(", ");
        const result = await request(notificationsUrl + "/notify", {
            method: "POST", headers: internalHeaders(),
            body: JSON.stringify({
                eventId: order.eventId, orderId: order.id, email: order.email,
                message: "Commande " + order.id + " confirmée : " + products
            })
        });
        if (result.ok) update(order.id, { notificationPending: false });
        else console.warn("Reprise notification", order.id, result.status);
    } catch (error) {
        console.warn("Reprise notification", order.id, error.code || error.name);
    } finally {
        activeNotifications.delete(order.id);
    }
}

function visible(order) {
    const { email, requestKey, requestedItems, eventId, notificationPending, errorStatus, ...fields } = order;
    return fields;
}

function canRead(req, order) {
    return !publicMode || matchesSecret(order.requestKey, req.get("x-order-key")) ||
        matchesSecret(process.env.INTERNAL_TOKEN, req.get("x-internal-token"));
}

async function proxyCatalogue(req, res) {
    const suffix = req.originalUrl.replace(/^\/api/, "");
    const result = await request(catalogueUrl + suffix);
    res.status(result.status).json(result.body);
}

health(app, data);
app.get("/api/config", (req, res) => res.json({ checkoutCodeRequired: Boolean(checkoutCode), demo: publicMode }));
app.get(["/api/products", "/api/products/:id", "/api/products/:id/availability"], proxyCatalogue);
app.get(["/orders", "/api/orders"], (req, res) => {
    if (publicMode && !matchesSecret(process.env.INTERNAL_TOKEN, req.get("x-internal-token"))) {
        throw new HttpError(403, "Historique global réservé");
    }
    res.json(data.read().map(visible));
});
app.get(["/orders/:id", "/api/orders/:id"], (req, res) => {
    const order = data.read().find((entry) => entry.id === Number(req.params.id));
    if (!order || !canRead(req, order)) throw new HttpError(404, "Commande introuvable");
    res.json(visible(order));
});

app.post(["/orders", "/api/orders"], async (req, res) => {
    if (checkoutCode && !matchesSecret(checkoutCode, req.get("x-checkout-code"))) {
        throw new HttpError(403, "Code de démonstration invalide");
    }
    const { items, email } = parseOrder(req.body);
    if (publicMode && email !== process.env.DEMO_RECIPIENT) {
        throw new HttpError(400, "Utilisez l’adresse de démonstration convenue");
    }
    const suppliedKey = req.get("idempotency-key");
    if ((publicMode || suppliedKey !== undefined) && !/^[a-f0-9]{32}$/i.test(suppliedKey || "")) {
        throw new HttpError(400, "Clé de commande invalide");
    }
    const requestKey = suppliedKey || crypto.randomBytes(16).toString("hex");
    const orders = data.read();
    let order = orders.find((entry) => entry.requestKey === requestKey);
    const existing = Boolean(order);
    if (order && (order.email !== email || JSON.stringify(order.requestedItems) !== JSON.stringify(items))) {
        throw new HttpError(409, "Cette clé correspond déjà à un autre panier");
    }
    if (!order) {
        order = { id: nextId(orders), status: "Pending", requestedItems: items, email, requestKey,
            eventId: crypto.randomUUID(), createdAt: new Date().toISOString() };
        orders.push(order);
        data.write(orders);
    }

    try {
        order = await advance(order);
    } catch (error) {
        if (!(error instanceof HttpError) || error.status !== 503) throw error;
        logReservationFailure(order.id, error);
        return res.status(202).json({ message: "Vérification du stock en cours", order: visible(order), orderKey: requestKey });
    }
    if (order.status === "Rejected") throw new HttpError(order.errorStatus, order.error);
    res.status(existing ? 200 : 201).json({ message: "Commande créée avec succès", order: visible(order), orderKey: requestKey });
});

const web = process.env.FRONTEND_DIR || path.resolve(__dirname, "../frontend/dist");
if (fs.existsSync(path.join(web, "index.html"))) {
    app.use(express.static(web));
} else {
    app.get("/", (req, res) => res.json({ message: "Service Commandes - API", status: "Running" }));
}

listen(app, 3002);
setInterval(() => {
    try {
        for (const order of data.read()) {
            if (order.status === "Pending") void advance(order).catch((error) => logReservationFailure(order.id, error));
            if (order.status === "Confirmed" && order.notificationPending) void notify(order);
        }
    } catch (error) {
        console.error("Reprise commandes", error.code || error.name);
    }
}, 3500).unref();
