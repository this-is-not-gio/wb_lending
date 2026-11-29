import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Document uploads go through a server action; the API allows 10 MB per file, so leave room for the form envelope.
  experimental: { serverActions: { bodySizeLimit: '11mb' } },
};

export default nextConfig;
