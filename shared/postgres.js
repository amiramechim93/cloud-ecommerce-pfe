function database(Pool) {
    const url = URL.parse(process.env.DATABASE_URL || "");
    if (!url || !["postgresql:", "postgres:"].includes(url.protocol) || !url.hostname || url.pathname.length < 2) {
        throw new Error("Configuration DATABASE_URL PostgreSQL invalide");
    }
    const pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        max: 4,
        connectionTimeoutMillis: 3000,
        statement_timeout: 5000
    });
    pool.on("error", (error) => console.error("PostgreSQL", error.code || error.name));
    return pool;
}

async function transaction(pool, work) {
    const client = await pool.connect();
    let discard = false;
    try {
        await client.query("BEGIN");
        const result = await work(client);
        await client.query("COMMIT");
        return result;
    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch {
            discard = true;
        }
        throw error;
    } finally {
        client.release(discard);
    }
}

function apiInteger(value) {
    const number = Number(value);
    if (value == null || !Number.isSafeInteger(number)) throw new RangeError("Entier PostgreSQL hors plage JSON");
    return number;
}

module.exports = { database, transaction, apiInteger };
