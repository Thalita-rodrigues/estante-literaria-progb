import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const appRoot = fileURLToPath(new URL(".", import.meta.url));
const sharedRoot = fileURLToPath(new URL("../shared", import.meta.url));
const assetDirectories = ["ui", "shelf", "unlockables", "backgrounds", "fonts"].map((directory) =>
  fileURLToPath(new URL("../assets/" + directory, import.meta.url)),
);

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { "/api": "http://127.0.0.1:3000" },
    fs: { allow: [appRoot, sharedRoot, ...assetDirectories] },
  },
});
