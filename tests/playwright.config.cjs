const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
    testDir: ".",
    testMatch: "storefront.spec.cjs",
    outputDir: "../test-results",
    retries: 0,
    workers: 1,
    use: {
        baseURL: process.env.WEB_URL || "http://localhost:8080",
        channel: process.env.BROWSER_CHANNEL || undefined,
        screenshot: "only-on-failure"
    }
});
