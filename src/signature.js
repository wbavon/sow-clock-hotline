// Twilio request-signature verification for the WebSocket handshake and webhooks.
// Same algorithm as twilio-node's validateRequest: HMAC-SHA1(authToken,
// url + sorted(params) flattened to key+value) in base64, constant-time compare.
import { createHmac, timingSafeEqual } from "node:crypto";

/** Build the string Twilio signs: the URL, then the params sorted by key. */
export function signingInput(url, params = {}) {
  return Object.keys(params).sort().reduce((acc, key) => acc + key + (params[key] ?? ""), url);
}

export function expectedSignature(authToken, url, params = {}) {
  return createHmac("sha1", authToken).update(Buffer.from(signingInput(url, params), "utf-8")).digest("base64");
}

/** Is this X-Twilio-Signature valid for this URL and auth token? */
export function validSignature(authToken, signature, url, params = {}) {
  if (!authToken || !signature) return false;
  const expected = expectedSignature(authToken, url, params);
  const a = Buffer.from(String(signature));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Reconstruct the URL Twilio signed from an incoming request: scheme + host +
 * original URL. Behind a tunnel the Host header is the public hostname; with a
 * PUBLIC_HOST passed explicitly we prefer that so the signed URL matches.
 */
export function signedUrl(req, publicHost = "") {
  const host = publicHost || req.headers.host || "localhost";
  const forwarded = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const proto = forwarded || (req.socket && req.socket.encrypted ? "https" : "http");
  return proto + "://" + host + (req.url || "/");
}
