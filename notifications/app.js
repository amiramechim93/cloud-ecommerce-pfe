const path = require("node:path");
const crypto = require("node:crypto");
const express = require("express");
const { service, store, health, listen, internal, positiveInteger, isEmail, nextId, HttpError, spaceDeployment } = require("../shared/service");
const { createMailer } = require("./mailer");

const app = service("notifications", express);
const data = store("notifications.json", path.join(__dirname, "notifications.json"), (state) => state);
const active = new Set();
const mailer = createMailer(process.env);
const retryInterval = 5000;

function updateDelivery(id, changes) {
    const saved = data.read();
    const entry = saved.find((item) => item.id === id);
    Object.assign(entry, changes);
    data.write(saved);
}

async function deliver(notification) {
    if (!mailer || notification.delivery !== "pending" || active.has(notification.id) ||
        Date.parse(notification.retryAt) > Date.now()) return;
    active.add(notification.id);
    const { id, eventId, email, orderId, message } = notification;
    try {
        let delivery;
        try {
            delivery = await mailer({ email, eventId, subject: "Confirmation de commande #" + orderId, message });
        } catch {
            const failedAttempts = (notification.failedAttempts || 0) + 1;
            const delay = Math.min(300000, retryInterval * 2 ** (failedAttempts - 1));
            updateDelivery(id, { failedAttempts, retryAt: new Date(Date.now() + delay).toISOString() });
            console.warn("Email à reprendre", id, "tentative", failedAttempts);
            return;
        }
        updateDelivery(id, { delivery, sentAt: delivery === "sent" ? new Date().toISOString() : undefined, retryAt: undefined });
    } catch {
        console.error("Impossible d’enregistrer le statut de livraison", id);
    } finally {
        active.delete(id);
    }
}

app.get("/", (req, res) => res.json({ message: "Service Notifications - API", status: "Running" }));
health(app, data);
const historyAccess = spaceDeployment || process.env.RENDER === "true" || process.env.PUBLIC_DEMO === "true" ? internal : (req, res, next) => next();
app.get("/notifications", historyAccess, (req, res) => res.json(data.read().map(({ email, ...entry }) => entry)));

function addNotification(req, res) {
    const { eventId = crypto.randomUUID(), orderId, message, email } = req.body || {};
    if (!positiveInteger(orderId) || typeof message !== "string" || !message.trim() || message.length > 800 ||
        typeof eventId !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(eventId) ||
        (email != null && !isEmail(email))) {
        throw new HttpError(400, "Notification invalide");
    }
    const notifications = data.read();
    const previous = notifications.find((entry) => entry.eventId === eventId);
    if (previous && (previous.email !== (email || null) || previous.orderId !== orderId || previous.message !== message)) {
        throw new HttpError(409, "Événement de notification incompatible");
    }
    const notification = previous || {
        id: nextId(notifications), eventId, orderId, message, email: email || null,
        delivery: email ? "pending" : "history-only", createdAt: new Date().toISOString()
    };
    if (!previous) {
        notifications.push(notification);
        data.write(notifications);
    }
    void deliver(notification);
    const { email: recipient, ...visible } = notification;
    res.status(previous ? 200 : 201).json({ message: "Notification enregistrée", notification: visible });
}

app.post("/notify", internal, addNotification);
app.post("/notifications", historyAccess, addNotification);
listen(app, 3003);
setInterval(() => {
    try {
        for (const notification of data.read()) void deliver(notification);
    } catch (error) {
        console.error("Reprise emails", error.code || error.name);
    }
}, retryInterval).unref();
