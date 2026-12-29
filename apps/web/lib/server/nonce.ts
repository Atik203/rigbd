import { headers } from "next/headers";

/** Per-request CSP nonce set by proxy.ts (undefined outside a proxied request). */
export async function getNonce(): Promise<string | undefined> {
  return (await headers()).get("x-nonce") ?? undefined;
}
