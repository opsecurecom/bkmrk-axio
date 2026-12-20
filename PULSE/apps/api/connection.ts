import { Reader } from "mmdb-lib";
import { isIP } from "node:net";
import { readFileSync } from "node:fs";
import type { FastifyRequest } from "fastify";

let database: Reader<any> | undefined;
function locate(ip: string) {
  if (["127.0.0.1", "::1"].includes(ip)) return "Localhost";
  if (
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|f[cd][0-9a-f]{2}:|fe80:)/i.test(
      ip,
    )
  )
    return "Private network";
  try {
    database ??= new Reader(
      readFileSync(
        new URL(
          import.meta
            .resolve("@ip-location-db/geo-asn-country-mmdb/geo-asn-country.mmdb"),
        ),
      ),
    );
    const code = database.get(ip)?.country_code;
    if (code)
      return (
        new Intl.DisplayNames(["en"], { type: "region" }).of(code) || "Unknown"
      );
  } catch {
    /* Database absence never prevents joining. */
  }
  return "Unknown";
}
export function connectionDetails(req: FastifyRequest) {
  const ua = String(req.headers["user-agent"] || "").slice(0, 512);
  const peer = (req.raw.socket.remoteAddress || "").replace(/^::ffff:/i, "");
  // Only honor one overwritten header from a specifically configured proxy.
  const forwarded = String(req.headers["x-real-ip"] || "").trim();
  const ip =
    peer && peer === process.env.PULSE_TRUSTED_PROXY && isIP(forwarded)
      ? forwarded
      : peer;
  const os = /iPhone|iPad|iPod/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Windows/.test(ua)
        ? "Windows"
        : /CrOS/.test(ua)
          ? "ChromeOS"
          : /Mac OS/.test(ua)
            ? "macOS"
            : /Linux/.test(ua)
              ? "Linux"
              : "Unknown";
  const device = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua)
    ? "Tablet"
    : /Mobile|iPhone|iPod/i.test(ua)
      ? "Phone"
      : os === "Unknown"
        ? "Unknown"
        : "Desktop";
  const match =
    ua.match(/(Edg(?:A|iOS)?|OPR|Firefox|FxiOS)\/(\d+)/) ||
    ua.match(/(Chrome|CriOS)\/(\d+)/) ||
    ua.match(/(Version)\/(\d+).*Safari/);
  const browser = match
    ? (/Edg/.test(match[1])
        ? "Edge"
        : /Firefox|FxiOS/.test(match[1])
          ? "Firefox"
          : match[1] === "OPR"
            ? "Opera"
            : match[1] === "Version"
              ? "Safari"
              : "Chrome") +
      " " +
      match[2]
    : "Unknown";
  return { ip: ip || "Unknown", country: locate(ip), device, os, browser };
}
