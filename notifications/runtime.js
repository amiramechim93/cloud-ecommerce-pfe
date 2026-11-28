const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function createApp() {
    const app = express();
    app.disable("x-powered-by");
    app.use((req, res, next) => {
        res.set("X-Content-Type-Options", "nosniff");
        const start = Date.now();
        res.on("finish", () => {
            if (req.path !== "/health") console.log("notifications", req.method, req.route?.path || "/", res.statusCode, Date.now() - start, "ms");
        });
        next();
    });
    app.use(express.json({ limit: "32kb" }));
    return app;
}

function listen(app) {
    app.use((req, res) => res.status(404).json({ message: "Route introuvable" }));
    app.use((error, req, res, next) => {
        if (res.headersSent) return next(error);
        if (error instanceof HttpError) return res.status(error.status).json({ message: error.message });
        if (error.status === 400 || error.status === 413) {
            return res.status(error.status).json({ message: "Corps JSON invalide ou trop volumineux" });
        }
        console.error(error.name, error.code || "");
        res.status(500).json({ message: "Erreur interne" });
    });
    const server = app.listen(Number(process.env.PORT || 3003), "0.0.0.0", () => console.log("Port", server.address().port));
    return server;
}

function store() {
    const directory = process.env.DATA_DIR || path.resolve(__dirname, "../.runtime/notifications");
    const file = path.join(directory, "notifications.json");

    function write(entries) {
        const temporary = file + ".tmp";
        fs.writeFileSync(temporary, JSON.stringify(entries, null, 2) + "\n", { mode: 0o600 });
        fs.renameSync(temporary, file);
    }

    fs.mkdirSync(directory, { recursive: true });
    if (!fs.existsSync(file)) {
        const legacy = path.join(__dirname, "notifications.json");
        const source = process.env.SEED_FILE || (fs.existsSync(legacy) ? legacy : path.join(__dirname, "seed/notifications.json"));
        write(JSON.parse(fs.readFileSync(source, "utf8")));
    }

    return { read: () => JSON.parse(fs.readFileSync(file, "utf8")), write };
}

function internal(req, res, next) {
    const expected = Buffer.from(process.env.INTERNAL_TOKEN || "");
    const supplied = Buffer.from(req.get("x-internal-token") || "");
    if (!expected.length || expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) {
        throw new HttpError(403, "Accès réservé au service");
    }
    next();
}

function isEmail(value) {
    return typeof value === "string" && value.length <= 254 && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(value);
}

module.exports = { createApp, listen, store, internal, isEmail, HttpError };
