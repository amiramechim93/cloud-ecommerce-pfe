const nodemailer = require("nodemailer");

function flag(env, name, fallback) {
    if (!env[name]) return fallback;
    if (env[name] === "true") return true;
    if (env[name] === "false") return false;
    throw new Error(name + " doit valoir true ou false");
}

function configureMail(env) {
    const sender = env.MAIL_FROM?.trim();
    const transport = env.MAIL_TRANSPORT || "auto";
    if (!["auto", "smtp", "resend"].includes(transport)) {
        throw new Error("MAIL_TRANSPORT doit valoir auto, smtp ou resend");
    }
    if (transport === "resend" || (transport === "auto" && env.RESEND_API_KEY)) {
        if (!sender) throw new Error("MAIL_FROM est requis avec Resend");
        const address = (sender.match(/<([^<>]+)>$/)?.[1] || sender).trim();
        const testMode = address.toLowerCase().endsWith("@resend.dev");
        const enabled = flag(env, "RESEND_SEND_ENABLED", !testMode);
        const recipient = env.RESEND_TEST_RECIPIENT?.trim().toLowerCase() || null;
        if (recipient && !/^[a-z0-9._+-]+@gmail\.com$/.test(recipient)) {
            throw new Error("RESEND_TEST_RECIPIENT doit être une adresse Gmail");
        }
        if (enabled && testMode && !recipient) throw new Error("RESEND_TEST_RECIPIENT est requis avec resend.dev");
        if (enabled && !env.RESEND_API_KEY?.trim()) throw new Error("RESEND_API_KEY est requis pour activer Resend");
        return { mode: "resend", sender, enabled, recipient };
    }

    const host = env.SMTP_HOST?.trim();
    if (!host && transport === "smtp") throw new Error("SMTP_HOST est requis avec MAIL_TRANSPORT=smtp");
    if (!host) return { mode: "disabled" };
    const secure = flag(env, "SMTP_SECURE", Number(env.SMTP_PORT) === 465);
    const port = Number(env.SMTP_PORT || (secure ? 465 : host === "mailpit" ? 1025 : 587));
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("SMTP_PORT invalide");

    const user = env.SMTP_USER;
    const pass = env.SMTP_PASS;
    if (Boolean(user) !== Boolean(pass)) throw new Error("SMTP_USER et SMTP_PASS sont requis ensemble");
    const requireTLS = !secure && flag(env, "SMTP_REQUIRE_TLS", Boolean(user) || host !== "mailpit");
    if (!secure && !requireTLS && user) throw new Error("Un SMTP authentifié nécessite TLS");
    if (!sender && (host !== "mailpit" || user)) throw new Error("MAIL_FROM est requis avec le relais SMTP");

    return {
        mode: "smtp",
        sender: sender || "Commandes <commandes@atelier.example>",
        smtp: {
            host, port, secure, requireTLS, auth: user ? { user, pass } : undefined,
            connectionTimeout: 4000, greetingTimeout: 4000, socketTimeout: 5000
        }
    };
}

function createMailer(env) {
    const config = configureMail(env);
    if (config.mode === "disabled") return null;
    if (config.mode === "smtp") {
        const smtp = nodemailer.createTransport(config.smtp);
        return async ({ email, eventId, subject, message }) => {
            const result = await smtp.sendMail({
                from: config.sender, to: { address: email }, subject, text: message,
                messageId: "<" + eventId + "@atelier.example>"
            });
            if (!result.accepted.length) throw new Error("Destinataire non accepté par le relais");
            return "sent";
        };
    }

    if (!config.enabled) return null;
    return async ({ email, eventId, subject, message }) => {
        if (config.recipient && email?.toLowerCase() !== config.recipient) return "suppressed";
        const result = await fetch("https://api.resend.com/emails", {
            method: "POST", signal: AbortSignal.timeout(5500), redirect: "error",
            headers: { Authorization: "Bearer " + env.RESEND_API_KEY.trim(), "Content-Type": "application/json", "Idempotency-Key": eventId },
            body: JSON.stringify({ from: config.sender, to: [config.recipient || email], subject, text: message })
        });
        await result.arrayBuffer();
        if (!result.ok) throw new Error("Envoi HTTPS refusé");
        return "sent";
    };
}

module.exports = { configureMail, createMailer };
