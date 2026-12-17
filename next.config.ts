import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Só no `npm run dev`: libera abrir o servidor de desenvolvimento pelo IP do computador
  // na rede local (ex.: testar no celular em http://192.168.0.10:3000). Não afeta o deploy.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
