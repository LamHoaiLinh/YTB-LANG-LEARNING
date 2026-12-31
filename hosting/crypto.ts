import { hmac } from "@noble/hashes/hmac";
import { sha256 } from "@noble/hashes/sha256";
import { Buffer } from "buffer";
export const randomUUID = () => crypto.randomUUID();
export function createHmac(_algorithm: string, secret: string) {
  let value = "";
  return {
    update(v: string) {
      value += v;
      return this;
    },
    digest(_encoding: string) {
      return Buffer.from(
        hmac(sha256, new TextEncoder().encode(secret), new TextEncoder().encode(value)),
      )
        .toString("base64")
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
    },
  };
}
export function timingSafeEqual(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
