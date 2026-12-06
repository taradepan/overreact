import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Plain HTML files in out/, served as static assets. No server.
  output: "export",
  images: { unoptimized: true },
  // The extension's own lockfile sits one folder up; this folder is the project.
  turbopack: { root: process.cwd() },
};

export default nextConfig;
