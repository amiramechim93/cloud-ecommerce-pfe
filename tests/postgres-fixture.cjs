const { readFile } = require("node:fs/promises");
const { join } = require("node:path");
const { Pool } = require("../commandes/node_modules/pg");

async function fixture(t, name) {
    const connection = "postgresql://postgres@127.0.0.1:" + process.env.NORIA_TEST_PG_PORT;
    const admin = new Pool({ connectionString: connection + "/postgres" });
    try {
        await admin.query("CREATE DATABASE " + name);
    } finally {
        await admin.end();
    }
    const url = connection + "/" + name;
    const pool = new Pool({ connectionString: url });
    t.after(() => pool.end());
    await pool.query(await readFile(join(__dirname, "postgres-base.sql"), "utf8"));
    return { pool, url };
}

async function extendSchema(pool) {
    await pool.query(await readFile(join(__dirname, "../database/001-postgresql.sql"), "utf8"));
}

module.exports = { fixture, extendSchema };
