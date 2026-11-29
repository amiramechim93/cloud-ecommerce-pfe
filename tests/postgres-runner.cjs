const { randomUUID } = require("node:crypto");
const { execFileSync, spawnSync } = require("node:child_process");
const { setTimeout: pause } = require("node:timers/promises");

async function run() {
    const container = "noria-pg-test-" + randomUUID();
    const docker = (args) => execFileSync("docker", args, { encoding: "utf8", timeout: 60000 }).trim();
    let started = false;
    try {
        docker(["run", "--detach", "--rm", "--name", container, "--tmpfs", "/var/lib/postgresql/data",
            "-e", "POSTGRES_HOST_AUTH_METHOD=trust", "-p", "127.0.0.1::5432", "postgres:17-alpine"]);
        started = true;
        let ready = false;
        for (let i = 0; i < 15; i++) {
            try {
                docker(["exec", container, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"]);
                ready = true;
                break;
            } catch {
                await pause(500);
            }
        }
        if (!ready) throw new Error("PostgreSQL de test indisponible");
        const port = docker(["port", container, "5432/tcp"]).match(/^127\.0\.0\.1:(\d+)$/)?.[1];
        if (!port) throw new Error("Port PostgreSQL de test introuvable");
        const result = spawnSync(process.execPath, ["--test", ...process.argv.slice(2), "tests/api.test.cjs", "tests/postgres.cjs"], {
            stdio: "inherit", env: { ...process.env, DATABASE_URL: "", NORIA_TEST_PG_PORT: port }
        });
        process.exitCode = result.status ?? 1;
    } finally {
        if (started) docker(["stop", container]);
    }
}

run().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
});
