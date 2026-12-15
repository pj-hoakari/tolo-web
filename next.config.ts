import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const devOrigins = [];
if (
  process.env.TUNNEL_SUBDOMAIN ||
  process.env.SINGLE_ORIGIN_TENANT_SUBDOMAIN
) {
  devOrigins.push("*.trycloudflare.com");
  if (process.env.ROOT_DOMAIN) {
    devOrigins.push(process.env.ROOT_DOMAIN.trim().toLowerCase());
  }
}

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,

  output: "standalone",

  logging: { incomingRequests: { ignore: [/[?&](?:code|token)=/] } },

  headers: async () => [
    {
      source: "/login",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
      ],
    },
  ],

  allowedDevOrigins: devOrigins,
};

const withNextIntl = createNextIntlPlugin();

export default withNextIntl(nextConfig);
