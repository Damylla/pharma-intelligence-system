import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

const frontendHost = process.env.FRONTEND_HOST || "127.0.0.1";
const frontendPort = Number(process.env.FRONTEND_PORT || 5173);
const apiTarget = process.env.VITE_API_TARGET || "http://127.0.0.1:8000";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    host: frontendHost,
    port: frontendPort,
    strictPort: true,
    proxy: {
      "/api": {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
});
