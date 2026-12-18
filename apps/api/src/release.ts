import { z } from "zod";
import {
  digest,
  liveReceipt,
  type Publication,
  type CodeState,
  type Memory,
} from "@akai/contracts";
export type ReleaseEnv = {
  RELEASE_SETTINGS?: string;
  SITE_PROOF?: string;
  QUALITY_PUBLIC_KEY?: string;
  ALLOWED_ORIGIN?: string;
  SUPABASE_URL?: string;
  WORKER_PROOF?: string;
  KEY_WRAP_SECRET?: string;
};
export const originOk = (s: string) => {
  try {
    const u = new URL(s);
    return (
      u.origin === s &&
      (u.protocol === "https:" || /^http:\/\/127\.0\.0\.1:\d+$/.test(s))
    );
  } catch {
    return false;
  }
};
export async function targetFor(env: ReleaseEnv, project: string) {
  try {
    const s = z
      .strictObject({
        project: z.uuid(),
        origin: z.string().refine(originOk),
        visibility: z.enum(["private", "public"]),
        zero: z.literal(true),
        isolated: z.literal(true),
        expires: z.iso.datetime(),
      })
      .parse(JSON.parse(env.RELEASE_SETTINGS || ""));
    const key = env.SITE_PROOF;
    if (
      !env.QUALITY_PUBLIC_KEY ||
      !key ||
      !/^[a-f0-9]{64}$/.test(key) ||
      key === env.WORKER_PROOF ||
      key === env.KEY_WRAP_SECRET ||
      project !== s.project ||
      Date.parse(s.expires) < Date.now() + 3600000 ||
      s.origin === env.ALLOWED_ORIGIN ||
      s.origin === env.SUPABASE_URL
    )
      return null;
    return {
      ...s,
      binding: await digest(new TextEncoder().encode(key)),
      verifier: await digest(new TextEncoder().encode(env.QUALITY_PUBLIC_KEY)),
    };
  } catch {
    return null;
  }
}
const bytes = (s: string) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
export async function liveCheck(
  report: { payload: string; signature: string },
  pub: string,
  r: Publication,
) {
  const key = await crypto.subtle.importKey(
    "raw",
    bytes(pub),
    "Ed25519",
    false,
    ["verify"],
  );
  const data = bytes(report.payload);
  if (
    !(await crypto.subtle.verify("Ed25519", key, bytes(report.signature), data))
  )
    throw Error();
  const receipt = liveReceipt.parse(JSON.parse(new TextDecoder().decode(data)));
  if (
    receipt.release !== r.id ||
    receipt.sha256 !== r.evidence.sha256 ||
    receipt.origin !== r.target
  )
    throw Error();
  return { passed: receipt.passed, digest: await digest(data) };
}
