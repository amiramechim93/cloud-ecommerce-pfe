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
        mode: "resend", sender: relay.MAIL_FROM, enabled: true, recipient: null
    });
    assert.throws(() => configureMail({ RESEND_API_KEY: "cle-de-test" }), /MAIL_FROM/);
});

test("garde Mailpit prioritaire tant que le transport SMTP est sélectionné", () => {
    const config = configureMail({ MAIL_TRANSPORT: "smtp", SMTP_HOST: "mailpit", RESEND_API_KEY: "cle-de-test" });
    assert.equal(config.mode, "smtp");
});

const onboarding = {
    MAIL_TRANSPORT: "resend", MAIL_FROM: "Atelier Noria <onboarding@resend.dev>",
    RESEND_API_KEY: "cle-de-test", RESEND_TEST_RECIPIENT: "titulaire-test@gmail.com"
};

test("le mode resend.dev reste désactivé par défaut et exige un Gmail à l’activation", () => {
    assert.equal(createMailer(onboarding), null);
    assert.equal(createMailer({ ...onboarding, RESEND_SEND_ENABLED: "false", RESEND_API_KEY: "" }), null);
    const enabled = { ...onboarding, RESEND_SEND_ENABLED: "true" };
    assert.throws(() => createMailer({ ...enabled, RESEND_TEST_RECIPIENT: "" }), /RESEND_TEST_RECIPIENT/);
    assert.throws(() => createMailer({ ...enabled, RESEND_TEST_RECIPIENT: "autre@example.test" }), /adresse Gmail/);
    assert.throws(() => createMailer({ ...enabled, RESEND_API_KEY: "" }), /RESEND_API_KEY/);
});

test("bloque tout autre destinataire avant l’appel HTTPS", async (t) => {
    const server = t.mock.method(globalThis, "fetch", async (url, options) => {
        assert.equal(url, "https://api.resend.com/emails");
        const payload = JSON.parse(options.body);
        assert.equal(payload.from, onboarding.MAIL_FROM);
        assert.deepEqual(payload.to, [onboarding.RESEND_TEST_RECIPIENT]);
        return new Response(null, { status: 200 });
    });
    const send = createMailer({ ...onboarding, RESEND_SEND_ENABLED: "true" });
    const input = { eventId: "event-test", subject: "Commande", message: "Confirmée" };
    assert.equal(await send({ ...input, email: "autre@gmail.com" }), "suppressed");
    assert.equal(server.mock.callCount(), 0);
    assert.equal(await send({ ...input, email: "Titulaire-Test@GMAIL.COM" }), "sent");
    assert.equal(server.mock.callCount(), 1);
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
