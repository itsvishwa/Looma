/** Session token signing/verification. Edge-safe (used by proxy.ts and the server). */
import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "looma_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function secretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("SESSION_SECRET is missing or too short (use at least 32 random characters).");
  }
  return new TextEncoder().encode(secret);
}

export interface SessionPayload {
  /** Session version; bumping it in settings logs out every device. */
  sv: number;
}

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ sv: payload.sv })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("owner")
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(secretKey());
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (payload.sub !== "owner" || typeof payload.sv !== "number") return null;
    return { sv: payload.sv };
  } catch {
    return null;
  }
}
