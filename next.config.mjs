import { networkInterfaces } from "node:os";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

export default function config(phase) {
  if (process.env.VERCEL === "1" || process.env.TURF_CLOUD === "1") {
    return {
      devIndicators: false,
      serverExternalPackages: ["@libsql/client"],
      env: { NEXT_PUBLIC_TURF_SYNC: "poll" },
    };
  }
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    return {
      devIndicators: false,
      pageExtensions: ["tsx", "ts"],
      allowedDevOrigins: [
        "127.0.0.1",
        ...Object.values(networkInterfaces())
          .flat()
          .filter((n) => n?.family === "IPv4" && !n.internal)
          .map((n) => n.address),
      ],
      async rewrites() {
        return [
          {
            source: "/api/:path*",
            destination: "http://127.0.0.1:3210/api/:path*",
          },
        ];
      },
    };
  }
  return {
    output: "export",
    pageExtensions: ["tsx", "ts"],
    distDir: "site",
    devIndicators: false,
  };
}
