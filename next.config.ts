import type { NextConfig } from "next";

// US-228: yayın derlemesinin işçi sayısı; değişken yalnızca stack.js derlemesinde (veya elle) verilir
const requestedCpus = process.env.VSF_BUILD_CPUS;
const buildCpus = requestedCpus === undefined ? undefined : /^[1-9]\d*$/.test(requestedCpus) ? Number(requestedCpus) : 2;

const nextConfig: NextConfig = {
  // US-180: yayın derlemesi geliştirme sunucusunun `.next` klasörüne dokunmaz (scripts/publish/stack.js)
  distDir: process.env.VSF_DIST_DIR || ".next",
  typescript: { tsconfigPath: process.env.VSF_DIST_DIR ? "tsconfig.prod.json" : "tsconfig.json" },
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  // US-223: proxy gövdeyi belleğe alır; varsayılan 10 MB yedek ve görselli kayıtları sessizce kırpar
  experimental: { proxyClientMaxBodySize: "50mb", ...(buildCpus ? { cpus: buildCpus } : {}) },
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
