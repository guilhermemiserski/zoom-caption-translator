import { defineConfig } from "wxt";

export default defineConfig({
  manifest: {
    name: "Zoom Caption Translator",
    description: "Traduz closed captions do Zoom web em tempo real.",
    version: "0.1.0",
    permissions: ["storage", "tabs"],
    host_permissions: [
      "https://zoom.us/*",
      "https://*.zoom.us/*",
      "https://api.openai.com/*",
    ],
  },
  hooks: {
    "build:manifestGenerated": (_wxt, manifest) => {
      if (manifest.options_ui !== undefined) {
        manifest.options_ui.open_in_tab = true;
      }
    },
  },
});
