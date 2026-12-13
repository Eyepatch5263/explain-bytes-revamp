import { eq, desc } from "drizzle-orm";
import { createDb } from "../drizzle/index.ts";
import { documents, users } from "../drizzle/schema.ts";
import { authenticate } from "./d1-api.ts";

export interface Env {
  DB: D1Database;
  AUTH0_DOMAIN: string;
  AUTH0_AUDIENCE: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/documents" && request.method === "GET") {
      try {
        const { authSubject } = await authenticate(
          request,
          env.AUTH0_DOMAIN,
          env.AUTH0_AUDIENCE
        );

        const db = createDb(env.DB);
        const [user] = await db
          .select()
          .from(users)
          .where(eq(users.authSubject, authSubject))
          .limit(1);

        if (!user) {
          return Response.json({ documents: [] });
        }

        const docs = await db
          .select()
          .from(documents)
          .where(eq(documents.ownerId, user.id))
          .orderBy(desc(documents.updatedAt));

        return Response.json({ documents: docs });
      } catch {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    return Response.json({ error: "Not Found" }, { status: 404 });
  },
};