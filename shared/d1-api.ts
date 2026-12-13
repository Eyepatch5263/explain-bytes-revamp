import { createRemoteJWKSet, jwtVerify } from "jose";

let cachedDomain: string | undefined;
let cachedJwks: ReturnType<typeof createRemoteJWKSet> | undefined;

export async function authenticate(request: Request, auth0Domain: string,audience:string) {
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    throw new Error("Unauthorized");
  }

  if (!cachedJwks || cachedDomain !== auth0Domain) {
    cachedDomain = auth0Domain;
    cachedJwks = createRemoteJWKSet(new URL(`https://${auth0Domain}/.well-known/jwks.json`));
  }

  const token = authorization.slice(7);
  const { payload } = await jwtVerify(token, cachedJwks, {
    issuer: `https://${auth0Domain}/`,
    audience
  });

  if (!payload.sub) {
    throw new Error("Invalid user identity");
  }

  return { authSubject: payload.sub };
}