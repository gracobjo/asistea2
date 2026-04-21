import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Ajusta si el proyecto no está en http://localhost/asistea2/
const ASISTEA_PREFIX = "/asistea2";

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === "production" ? ASISTEA_PREFIX + "/frontend/dist/" : "/",
  server: {
    proxy: {
      [ASISTEA_PREFIX + "/api"]: {
        target: "http://localhost",
        changeOrigin: true,
      },
    },
  },
}));
