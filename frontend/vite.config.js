import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";

const frontendDir = fileURLToPath(new URL(".", import.meta.url));
const repoDir = fileURLToPath(new URL("..", import.meta.url));

export default defineConfig(({ mode, command, isPreview }) => {
  if (command === "build" && !isPreview) return {};

  const frontendEnv = loadEnv(mode, frontendDir, "VITE_API_PROXY");
  const composeEnv = loadEnv(mode, repoDir, ["VITE_API_PROXY", "ORDERS_PORT"]);
  const target = frontendEnv.VITE_API_PROXY || composeEnv.VITE_API_PROXY ||
    "http://127.0.0.1:" + (composeEnv.ORDERS_PORT || "3002");
  const upstream = URL.parse(target);
  if (!upstream || !["http:", "https:"].includes(upstream.protocol) || upstream.username || upstream.password ||
      upstream.pathname !== "/" || upstream.search || upstream.hash) {
    throw new Error("VITE_API_PROXY doit contenir une origine HTTP ou HTTPS sans identifiants ni chemin.");
  }

  const proxy = { "^/api(?:/|$)": { target: upstream.origin, changeOrigin: true, secure: true } };
  return { server: { proxy }, preview: { proxy } };
});
