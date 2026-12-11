import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { z } from "zod";

const keys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
export async function verifyGoogle(
  credential: string,
  clientId: string,
  nonce: string,
  key: JWTVerifyGetKey = keys,
) {
  const { payload } = await jwtVerify(credential, key, {
    algorithms: ["RS256"],
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: clientId,
    requiredClaims: ["exp", "iat", "sub", "nonce"],
    maxTokenAge: "10m",
  });
  if (
    !nonce ||
    payload.nonce !== nonce ||
    payload.aud !== clientId ||
    (payload.azp !== undefined && payload.azp !== clientId)
  )
    throw Error("Invalid Google credential");
  return z
    .object({
      sub: z.string().min(1).max(255),
      email: z.string().email(),
      email_verified: z.literal(true),
    })
    .parse(payload);
}
