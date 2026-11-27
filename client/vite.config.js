import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// During development, /api requests are forwarded to the Express server so no
// CORS setup is needed. Set API_TARGET to change where it runs.
const API_TARGET = process.env.API_TARGET || "http://localhost:8080";

export default defineConfig({
    plugins: [react()],
    // Relative asset paths, so the built app works at the site root or under a
    // sub-path such as https://example.com/lab4/ behind a reverse proxy.
    base: "./",
    server: {
        proxy: {
            "/api": {
                target: API_TARGET,
                changeOrigin: true
            }
        }
    }
});
