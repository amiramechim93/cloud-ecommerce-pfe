const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

class HttpError extends Error {
    constructor(status, message, options) {
        super(message, options);
        this.status = status;
    }
}

function service(name, express) {
    const app = express();
    app.disable("x-powered-by");
    app.use((req, res, next) => {
        res.set("X-Content-Type-Options", "nosniff");
        const startedAt = Date.now();
        res.on("finish", () => {
            if (req.path !== "/health") console.log(name, req.method, req.route?.path || "/", res.statusCode, Date.now() - startedAt, "ms");
        });
        next();
    });
    app.use(express.json({ limit: "32kb" }));
    return app;
}

function errors(app) {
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
}

function store(filename, seed, normalize) {
    const directory = process.env.DATA_DIR || path.resolve(__dirname, "../.runtime", filename.replace(".json", ""));
    const file = path.join(directory, filename);

    function write(state) {
        const temporary = file + ".tmp";
        fs.writeFileSync(temporary, JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
        fs.renameSync(temporary, file);
    }

    fs.mkdirSync(directory, { recursive: true });
    if (!fs.existsSync(file)) {
        const source = process.env.SEED_FILE || (fs.existsSync(seed) ? seed : path.resolve(__dirname, "../seed", filename));
        write(normalize(JSON.parse(fs.readFileSync(source, "utf8"))));
    }

    return {
        read: () => normalize(JSON.parse(fs.readFileSync(file, "utf8"))),
        write
    };
}

function health(app, data) {
    app.get("/health", (req, res) => {
        try {
            data.read();
            res.json({ status: "ok" });
        } catch {
            res.status(503).json({ status: "unavailable" });
        }
    });
}

function listen(app, port) {
    errors(app);
    const server = app.listen(Number(process.env.PORT || port), "0.0.0.0", () => console.log("Port", server.address().port));
    return server;
}

function matchesSecret(expected, supplied) {
    if (!expected || typeof supplied !== "string") return false;
    const a = Buffer.from(expected);
    const b = Buffer.from(supplied);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function internal(req, res, next) {
    if (!matchesSecret(process.env.INTERNAL_TOKEN, req.get("x-internal-token"))) {
        throw new HttpError(403, "Accès réservé au service");
    }
    next();
}

function internalHeaders() {
    return { "Content-Type": "application/json", "x-internal-token": process.env.INTERNAL_TOKEN || "" };
}

function positiveInteger(value) {
    return Number.isSafeInteger(value) && value > 0;
}

function isEmail(value) {
    return typeof value === "string" && value.length <= 254 && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(value);
}

function nextId(records) {
    return records.reduce((max, record) => Math.max(max, record.id), 0) + 1;
}

const spaceDeployment = process.env.SPACE_DEPLOYMENT === "true" || Boolean(process.env.HF_SPACE_ID);

function spaceOrigin(name, { optional = false } = {}) {
    const value = process.env[name];
    if (!value && optional) return null;
    const url = URL.parse(value || "");
    if (!url || url.protocol !== "https:" || url.username || url.password || url.port ||
        url.pathname !== "/" || url.search || url.hash) {
        throw new Error(name + " doit contenir une origine HTTPS sans identifiants ni chemin");
    }
    return url.origin;
}

async function request(url, options) {
    let response;
    let body;
    const signal = AbortSignal.timeout(5500);
    try {
        response = await fetch(url, { ...options, redirect: "error", signal });
        body = await response.json();
    } catch {
        const cause = {
            kind: signal.aborted ? "timeout" : response ? "invalid-json" : "transport",
            status: response?.status
        };
        throw new HttpError(503, "Service momentanément indisponible", { cause });
    }
    return { status: response.status, ok: response.ok, body };
}

module.exports = { service, store, health, listen, internal, internalHeaders, matchesSecret, positiveInteger, isEmail, nextId, request, HttpError, spaceDeployment, spaceOrigin };
