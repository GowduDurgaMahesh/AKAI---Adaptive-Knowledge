import { report9, digest } from "@akai/contracts";
const decode = (value: string) =>
  Uint8Array.from(atob(value), (ch) => ch.charCodeAt(0));
export async function verifyReport(
  raw: { payload: string; signature: string },
  publicKey: string,
) {
  const key = await crypto.subtle.importKey(
    "raw",
    decode(publicKey),
    "Ed25519",
    false,
    ["verify"],
  );
  const data = decode(raw.payload);
  if (
    !(await crypto.subtle.verify("Ed25519", key, decode(raw.signature), data))
  )
    throw Error("Invalid evidence");
  const verified = report9.parse(JSON.parse(new TextDecoder().decode(data)));
  return { ...verified, digest: await digest(data) };
}
export const sharedScope = (s: string) =>
  /\b(authenticated|authentication|log[ -]?in|sign[ -]?in|shared|multi[- ]?user|synchroni[sz]\w*|team access|multiple users|cloud sync|role[- ]based|patient|payment|passwords?)\b/i.test(
    s,
  );
