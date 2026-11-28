import { defineConfig } from "vite";

export default defineConfig({
  server: { proxy: { "/api": process.env.VITE_API_PROXY || "http://localhost:3002" } }
});
