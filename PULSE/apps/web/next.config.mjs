import { config } from "dotenv";
import path from "node:path";
config({ path: path.resolve(process.cwd(), ".env") });
export default {
  devIndicators: false,
  outputFileTracingRoot: path.resolve(import.meta.dirname, "../.."),
  async rewrites() {
    const api = process.env.API_URL || "http://127.0.0.1:4300";
    const owner =
      process.env.ADMIN_UPSTREAM ||
      "http://127.0.0.1:" + (process.env.ADMIN_PORT || 4310);
    return [
      { source: "/admin", destination: owner + "/panel" },
      { source: "/admin/settings", destination: owner + "/panel" },
      { source: "/admin/:path+", destination: owner + "/:path+" },
      { source: "/cfg", destination: api + "/cfg" },
      {
        source: "/api/v1/:path*",
        destination: api + "/api/v1/:path*",
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        source: "/:path*",
        headers: [{ key: "X-Frame-Options", value: "DENY" }],
      },
    ];
  },
};
