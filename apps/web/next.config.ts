import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Deployed behind the backoffice host at /portal (same host, so the shared sign-in cookie reaches it). Empty locally.
  basePath: process.env.PORTAL_BASE_PATH || undefined,
  // Document uploads go through a server action; the API allows 10 MB per file, so leave room for the form envelope.
  experimental: { serverActions: { bodySizeLimit: '11mb' } },
  // Self-contained server for the Docker image. Tracing starts at the repo root (pnpm workspace).
  output: 'standalone',
  outputFileTracingRoot: path.resolve(process.cwd(), '../..'),
};

export default nextConfig;
