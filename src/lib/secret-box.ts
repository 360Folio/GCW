import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/*
 * Encrypts small secrets (the AI API key) before they are stored in the
 * database. The key is derived from AUTH_SECRET, so a copy of the database
 * alone can't reveal them. If AUTH_SECRET changes, saved secrets can no
 * longer be read and must be entered again.
 */

const keyFrom = (secret: string) => Buffer.from(hkdfSync("sha256", secret, "gcw-app-settings", "secret-box-v1", 32));

export function seal(plain: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(secret), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(":");
}

/** The original text, or null if it was sealed with another secret or altered. */
export function unseal(sealed: string, secret: string): string | null {
  const [version, iv, tag, data] = sealed.split(":");
  if (version !== "v1" || !iv || !tag || data === undefined) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", keyFrom(secret), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
