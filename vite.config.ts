import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

// GitHub Pages serve o app em /passaporte-jogos/. Para outro endereço: BASE=/ npm run build
const base = process.env.BASE ?? "/passaporte-jogos/";

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: false, // registro em src/lib/pwa.ts (procura versão nova ao voltar para o app)
      includeAssets: ["favicon-v2.png", "apple-touch-icon-v2.png", "crest.webp"],
      manifest: {
        name: "Passaporte de Jogos",
        short_name: "Passaporte",
        description: "Seu registro de partidas de jogos de tabuleiro.",
        lang: "pt-BR",
        display: "standalone",
        orientation: "portrait",
        background_color: "#F6EFE6",
        theme_color: "#26405F",
        start_url: ".",
        scope: ".",
        icons: [
          { src: "icon-192-v2.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512-v2.png", sizes: "512x512", type: "image/png" },
          { src: "icon-maskable-512-v2.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,webp,woff2,svg}"],
        navigateFallback: "index.html",
        // A API do GitHub (sincronização) nunca passa pelo cache.
        navigateFallbackDenylist: [/^\/api/],
      },
    }),
  ],
  build: { target: "es2022", sourcemap: false },
});
