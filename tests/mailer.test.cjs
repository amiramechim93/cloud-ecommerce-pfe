const { test } = require("node:test");
const assert = require("node:assert/strict");
const { configureMail, createMailer } = require("../notifications/mailer");

const relay = {
    SMTP_HOST: "smtp.example.test", SMTP_USER: "utilisateur-test",
    SMTP_PASS: "mot-de-passe-de-test", MAIL_FROM: "Commandes <achats@example.test>"
};

test("configure Mailpit sur 1025 sans authentification et accepte le mode historique", () => {
    const config = configureMail({ SMTP_HOST: "mailpit" });
    assert.equal(config.mode, "smtp");
    assert.equal(config.smtp.port, 1025);
    assert.equal(config.smtp.secure, false);
    assert.equal(config.smtp.requireTLS, false);
    assert.equal(config.smtp.auth, undefined);
    assert.equal(createMailer({}), null);
});

test("impose STARTTLS pour le SMTP authentifié, ou TLS direct sur 465", () => {
    const submission = configureMail(relay);
    assert.equal(submission.smtp.port, 587);
    assert.equal(submission.smtp.secure, false);
    assert.equal(submission.smtp.requireTLS, true);
    assert.deepEqual(submission.smtp.auth, { user: relay.SMTP_USER, pass: relay.SMTP_PASS });
    assert.equal(configureMail({ ...relay, SMTP_PORT: "465" }).smtp.secure, true);
    assert.throws(() => configureMail({ ...relay, SMTP_REQUIRE_TLS: "false" }), /nécessite TLS/);
    assert.throws(() => configureMail({ ...relay, SMTP_PASS: "" }), /requis ensemble/);
    assert.throws(() => configureMail({ ...relay, SMTP_PORT: "70000" }), /SMTP_PORT/);
    assert.throws(() => configureMail({ ...relay, MAIL_FROM: "" }), /MAIL_FROM/);
});

test("sélectionne la voie HTTPS sur configuration Resend sans exposer la clé dans la configuration", () => {
    assert.deepEqual(configureMail({ ...relay, RESEND_API_KEY: "cle-de-test" }), {
        mode: "resend", sender: relay.MAIL_FROM
    });
    assert.throws(() => configureMail({ RESEND_API_KEY: "cle-de-test" }), /MAIL_FROM/);
});

test("envoie une confirmation HTTPS idempotente et signale un refus du prestataire", async (t) => {
    const input = { email: "jury@example.test", eventId: "event-test", subject: "Commande", message: "Confirmée" };
    const statuses = [202, 503];
    const server = t.mock.method(globalThis, "fetch", async (url, options) => {
        assert.equal(url, "https://api.resend.com/emails");
        assert.equal(options.headers["Idempotency-Key"], input.eventId);
        assert.deepEqual(JSON.parse(options.body), {
            from: relay.MAIL_FROM, to: [input.email], subject: input.subject, text: input.message
        });
        return new Response(null, { status: statuses.shift() });
    });
    const send = createMailer({ ...relay, RESEND_API_KEY: "cle-de-test" });
    await send(input);
    await assert.rejects(send(input), /Envoi HTTPS refusé/);
    assert.equal(server.mock.callCount(), 2);
});
