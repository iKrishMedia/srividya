import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const now = new Date();
const BUILD_VERSION = now.toISOString();
const BUILD_TIME = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Phoenix",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
}).format(now) + " MST";

function versionManifestPlugin() {
  return {
    name: "version-manifest",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "version.json",
        source: JSON.stringify({ version: BUILD_VERSION, builtAt: BUILD_TIME }, null, 2) + "\n",
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), versionManifestPlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(BUILD_VERSION),
    __BUILD_TIME__: JSON.stringify(BUILD_TIME),
  },
  build: { chunkSizeWarningLimit: 900 },
});
