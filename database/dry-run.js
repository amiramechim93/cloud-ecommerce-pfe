const { parseArgs } = require("node:util");
const { database } = require("../shared/postgres");
const { dryRun, readSnapshot } = require("./snapshot");

async function main() {
    const { values } = parseArgs({ options: { snapshot: { type: "string" }, "source-only": { type: "boolean" } } });
    if (!values.snapshot) {
        console.error("Indiquer le dossier de sauvegarde avec --snapshot.");
        process.exitCode = 1;
        return;
    }
    const snapshot = readSnapshot(values.snapshot);
    if (values["source-only"]) {
        console.log(JSON.stringify(snapshot.report, null, 2));
        if (snapshot.report.conflicts.length) process.exitCode = 1;
        return;
    }
    if (!process.env.DATABASE_URL) {
        console.error("DATABASE_URL est absente. Utiliser --source-only pour vérifier les JSON seuls.");
        process.exitCode = 1;
        return;
    }
    const pool = database(require("../commandes/node_modules/pg").Pool);
    try {
        const report = await dryRun(pool, snapshot);
        console.log(JSON.stringify(report, null, 2));
        if (report.conflicts.length || report.schemaIssues?.length) process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

main().catch((error) => {
    console.error("Simulation interrompue", error.code || error.name);
    process.exitCode = 1;
});
