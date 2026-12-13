import { eq } from "drizzle-orm";
import { drizzle, type SqliteRemoteDatabase } from "drizzle-orm/sqlite-proxy";
import * as schema from "../drizzle/schema";

const CLOUDFLARE_ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID;
const CLOUDFLARE_DATABASE_ID = process.env.CLOUDFLARE_DATABASE_ID;
const CLOUDFLARE_D1_TOKEN = process.env.CLOUDFLARE_D1_TOKEN;

function hasD1Config() {
  return Boolean(CLOUDFLARE_ACCOUNT_ID && CLOUDFLARE_DATABASE_ID && CLOUDFLARE_D1_TOKEN);
}

function serializeParams(params: unknown[]): unknown[] {
  return params.map((param) => {
    if (param instanceof Uint8Array || Buffer.isBuffer(param)) {
  return Array.from(param as Uint8Array);    }
    return param;
  });
}

async function d1HttpExecutor(
  sql: string,
  params: unknown[],
  method: "run" | "all" | "values" | "get"
): Promise<{ rows: any[] }> {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/d1/database/${CLOUDFLARE_DATABASE_ID}/raw`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${CLOUDFLARE_D1_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      sql,
      params: serializeParams(params),
    }),
  });

  const payload = (await response.json()) as {
    success?: boolean;
    errors?: Array<{ message?: string }>;
    result?: Array<{
      success?: boolean;
      results?: { rows?: any[] };
    }>;
  };

  if (!response.ok || !payload.success || !payload.result?.[0]?.success) {
    const message = payload.errors?.[0]?.message || `D1 query failed (${response.status})`;
    throw new Error(message);
  }

  const rows = payload.result[0].results?.rows ?? [];

  if (method === "get") {
    // drizzle-orm/sqlite-proxy expects a single row array (or undefined) for `get`
    return { rows: rows[0] as any };
  }

  return { rows };
}

let _db: SqliteRemoteDatabase<typeof schema> | null = null;

export async function getDb() {
  if (!_db && hasD1Config()) {
    try {
      _db = drizzle(d1HttpExecutor, { schema });
    } catch (error) {
      console.warn("[Database] Failed to initialize D1 client:", error);
      _db = null;
    }
  }
  return _db;
}

export async function getUserById(id: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(schema.users).where(eq(schema.users.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getUserByEmail(email: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getUserByAuthSubject(authSubject: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.authSubject, authSubject))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function upsertAuth0User({
  email,
  authSubject,
  name,
  avatarUrl,
  oauthProvider = "auth0",
  emailVerified = false,
}: {
  email: string;
  authSubject?: string | null;
  name?: string | null;
  avatarUrl?: string | null;
  oauthProvider?: string | null;
  emailVerified?: boolean;
}) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot sync user: database not available");
    return undefined;
  }

  const existing =
    (authSubject ? await getUserByAuthSubject(authSubject) : undefined) ??
    (await getUserByEmail(email));

  if (existing) {
    if (existing.authSubject && authSubject && existing.authSubject !== authSubject) {
      throw new Error("This email address is already linked to another identity.");
    }
    const [updated] = await db
      .update(schema.users)
      .set({
        authSubject: authSubject ?? existing.authSubject,
        name: name ?? existing.name,
        avatarUrl: avatarUrl ?? existing.avatarUrl,
        oauthProvider: oauthProvider ?? existing.oauthProvider ?? "auth0",
        emailVerified: emailVerified ?? existing.emailVerified,
        lastLogin: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.users.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await db
    .insert(schema.users)
    .values({
      email,
      authSubject: authSubject ?? null,
      name: name ?? null,
      avatarUrl: avatarUrl ?? null,
      oauthProvider: oauthProvider ?? "auth0",
      emailVerified: emailVerified ?? false,
      lastLogin: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      role: "user",
    })
    .returning();
  return created;
}