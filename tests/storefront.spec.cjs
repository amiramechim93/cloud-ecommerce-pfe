const { test, expect } = require("@playwright/test");

test("commande web, stock et historique après rechargement", async ({ page, request }, testInfo) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const before = await (await request.get("/api/products/1")).json();

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Le soin au naturel." })).toBeVisible();
    const product = page.getByRole("link", { name: "Voir Savon naturel" });
    await expect(product).toBeVisible();
    await expect.poll(() => product.locator("img").evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
    if (process.env.CAPTURE_DEMO === "1") {
        await page.screenshot({ path: testInfo.outputPath("accueil.png"), fullPage: true });
    }
    await product.click();
    await expect(page.getByRole("heading", { name: "Savon naturel" })).toBeVisible();
    await expect(page.getByText("Un savon doux pour le rituel quotidien.")).toBeVisible();
    await page.getByRole("button", { name: "Augmenter du produit" }).click();
    await page.getByRole("button", { name: "Ajouter au panier" }).click();
    await page.getByRole("link", { name: "Panier, 2 articles" }).click();
    await expect(page.getByRole("heading", { name: "Le panier" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("link", { name: "Panier, 2 articles" })).toBeVisible();
    await page.getByRole("button", { name: "Diminuer Savon naturel" }).click();
    await page.getByRole("textbox", { name: "Adresse email" }).fill("noria-browser@example.test");
    await page.getByRole("button", { name: "Confirmer la commande" }).click();
    await expect(page.getByRole("heading", { name: "Mes commandes" })).toBeVisible();
    await expect(page.getByText("Confirmée", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText("Confirmée", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Panier, 0 articles" })).toBeVisible();
    const after = await (await request.get("/api/products/1")).json();
    expect(after.stock).toBe(before.stock - 1);
    expect(errors).toEqual([]);
    if (process.env.CAPTURE_DEMO === "1") {
        await page.screenshot({ path: testInfo.outputPath("commande.png"), fullPage: true });
    }
});

test("catalogue mobile, filtre, panier vide et récupération réseau", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Voir Huile essentielle" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    if (process.env.CAPTURE_DEMO === "1") {
        await page.screenshot({ path: testInfo.outputPath("mobile.png"), fullPage: true });
    }
    await page.getByRole("button", { name: "Huiles essentielles" }).click();
    await expect(page.getByRole("heading", { name: "Le catalogue" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Voir Huile essentielle" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Voir Savon naturel" })).toHaveCount(0);
    const search = page.getByRole("searchbox");
    await search.fill("produit-absent");
    await expect(page.getByText("Aucun produit ne correspond")).toBeVisible();
    await page.route("**/api/products?*", (route) => route.abort());
    await search.fill("huile");
    await expect(page.getByRole("alert")).toContainText("Connexion indisponible");
    await page.unroute("**/api/products?*");
    await page.getByRole("button", { name: "Réessayer" }).click();
    await expect(page.getByRole("link", { name: "Voir Huile essentielle" })).toBeVisible();
    await page.getByRole("button", { name: "Ajouter Huile essentielle au panier" }).click();
    await page.getByRole("link", { name: "Panier, 1 articles" }).click();
    await page.getByRole("button", { name: "Retirer Huile essentielle" }).click();
    await expect(page.getByText("Ton panier est vide.")).toBeVisible();
});
