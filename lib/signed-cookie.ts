import "server-only";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { getKey } from "./session-token";

// A small JSON record kept in a signed, httpOnly cookie. The same pattern as
// the NDA and mandate cookies: the server signs it, so it can trust it, and
// the browser can't edit it.
//
// Prototype only. The staff features (activity, enquiries, admin edits) use
// this instead of a database, which means staff see what happened in the same
// browser (the demo: sign in as Sarah, then as the advisor). Production: one
// database table per record type; only lib/activity.ts, lib/staff-review.ts
// and lib/catalogue.ts would change.
//
// Size limits: a browser keeps cookies up to about 4 KB each, and servers
// reject requests whose headers pass 16 KB. So records are compressed, each
// cookie stays under `maxChars`, and all of this app's cookies together stay
// under TOTAL_BUDGET; older entries are dropped to fit.

const PER_COOKIE = 3800;
const TOTAL_BUDGET = 11_000;

function pack(data: unknown) {
  return deflateRawSync(Buffer.from(JSON.stringify(data))).toString("base64url");
}

function unpack<T>(z: string): T {
  return JSON.parse(inflateRawSync(Buffer.from(z, "base64url")).toString()) as T;
}

export async function readSigned<T>(name: string, subject: string): Promise<T | null> {
  const token = (await cookies()).get(name)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getKey(), { algorithms: ["HS256"] });
    if (payload.sub !== subject || typeof payload.z !== "string") return null;
    return unpack<T>(payload.z);
  } catch {
    return null; // tampered, expired or unreadable: treat as empty
  }
}

/**
 * Save a record. `shrink` is called while the record is too big; it should
 * drop the oldest entries and return the smaller record (or null to give up,
 * in which case nothing is saved and false is returned).
 */
export async function writeSigned<T>(
  name: string,
  subject: string,
  data: T,
  opts: { days: number; maxChars?: number; shrink?: (data: T) => T | null },
): Promise<boolean> {
  const jar = await cookies();
  const others = jar
    .getAll()
    .filter((c) => c.name !== name)
    .reduce((sum, c) => sum + c.name.length + c.value.length + 3, 0);
  const limit = Math.min(opts.maxChars ?? PER_COOKIE, TOTAL_BUDGET - others);

  let current: T | null = data;
  for (let i = 0; current != null && i < 200; i++) {
    const token = await new SignJWT({ z: pack(current) })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(subject)
      .setIssuedAt()
      .setExpirationTime(`${opts.days}d`)
      .sign(getKey());
    if (token.length <= limit) {
      jar.set(name, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: opts.days * 24 * 60 * 60,
      });
      return true;
    }
    current = opts.shrink ? opts.shrink(current) : null;
  }
  return false;
}
