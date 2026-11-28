const path = require("node:path");
const crypto = require("node:crypto");
const nodemailer = require("nodemailer");
const express = require("express");
const { service, store, health, listen, internal, positiveInteger, isEmail, nextId, HttpError, spaceDeployment } = require("../shared/service");

const app = service("notifications", express);
const data = store("notifications.json", path.join(__dirname, "notifications.json"), (state) => state);
const active = new Set();
const smtp = process.env.SMTP_HOST && nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 1025),
    secure: process.env.SMTP_SECURE === "true",
    connectionTimeout: 4000, greetingTimeout: 4000, socketTimeout: 5000
});
const apiKey = process.env.RESEND_API_KEY;
const sender = process.env.MAIL_FROM || "Commandes <commandes@atelier.example>";

async function deliver(notification) {
    if (notification.delivery !== "pending" || active.has(notification.id)) return;
    active.add(notification.id);
    const { id, eventId, email, orderId, message } = notification;
    try {
        const subject = "Confirmation de commande #" + orderId;
        if (apiKey) {
            const result = await fetch("https://api.resend.com/emails", {
                method: "POST", signal: AbortSignal.timeout(5500), redirect: "error",
                headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json", "Idempotency-Key": eventId },
                body: JSON.stringify({ from: sender, to: [email], subject, text: message })
            });
            await result.arrayBuffer();
            if (!result.ok) throw new Error("Échec HTTP " + result.status);
        } else if (smtp) {
            await smtp.sendMail({ from: sender, to: email, subject, text: message, messageId: "<" + eventId + "@atelier.example>" });
        } else {
            return;
        }
        const saved = data.read();
        const entry = saved.find((item) => item.id === id);
        entry.delivery = "sent";
        entry.sentAt = new Date().toISOString();
        data.write(saved);
    } catch {
        console.warn("Reprise email", id);
    } finally {
        active.delete(id);
    }
}

app.get("/", (req, res) => res.json({ message: "Service Notifications - API", status: "Running" }));
health(app, data);
const historyAccess = spaceDeployment || process.env.PUBLIC_DEMO === "true" ? internal : (req, res, next) => next();
app.get("/notifications", historyAccess, (req, res) => res.json(data.read().map(({ email, ...entry }) => entry)));

function addNotification(req, res) {
    const { eventId = crypto.randomUUID(), orderId, message, email } = req.body || {};
    if (!positiveInteger(orderId) || typeof message !== "string" || !message.trim() || message.length > 800 ||
        typeof eventId !== "string" || !/^[a-f0-9-]{36}$/i.test(eventId) || (email != null && !isEmail(email))) {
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
}, 5000).unref();
