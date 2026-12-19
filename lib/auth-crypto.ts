import crypto from "crypto";

export const SESSION_COOKIE_NAME = "ff_session";

export interface SessionPayload {
  uid: string;
  role: "admin" | "staff";
  name: string;
  identifier: string; // email for admin, phone for staff
  allowedPaths: string[]; // empty/ignored for admin (full access)
  exp: number; // epoch ms
}

function getEncryptionKey(): Buffer {
  const secret =
    process.env.AUTH_SESSION_SECRET ||
    "ff_default_dev_secret_change_in_production_2026";
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptSession(payload: SessionPayload): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  const json = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(json, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString("base64url")}.${authTag.toString("base64url")}.${encrypted.toString(
    "base64url"
  )}`;
}

export function decryptSession(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, "base64url");
    const authTag = Buffer.from(tagB64, "base64url");
    const encrypted = Buffer.from(dataB64, "base64url");

    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    const parsed = JSON.parse(decrypted.toString("utf8")) as SessionPayload;

    if (!parsed || typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function isPathAllowed(pathname: string, session: SessionPayload): boolean {
  if (session.role === "admin") return true;
  if (pathname === "/" || pathname === "/unauthorized") return true;

  for (const allowed of session.allowedPaths) {
    if (pathname === allowed) return true;
    // Allow detail sub-routes (e.g. /masters/products/123 when /masters/products is allowed),
    // but do NOT let /settings grant /settings/users-permissions unless explicitly listed.
    if (allowed !== "/settings" && pathname.startsWith(allowed + "/")) {
      return true;
    }
  }
  return false;
}
