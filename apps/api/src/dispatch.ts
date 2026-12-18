import { proofList, type RouteInfo } from "@akai/contracts";
import { eligible } from "@akai/core";
const urls = {
  groq: "https://api.groq.com/openai/v1/chat/completions",
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
  nvidia: "https://integrate.api.nvidia.com/v1/chat/completions",
};
export type Env = import("./github").Settings & {
  AKAI_STAGE?: string;
  AKAI_ACCESS?: string;
  AKAI_REVISION?: string;
  COST_MODE?: string;
  CLIENT_KEY_PEPPER?: string;
  INTEGRATION_TARGETS?: string;
  QUALITY_PUBLIC_KEY?: string;
  RELEASE_SETTINGS?: string;
  SITE_PROOF?: string;
  ALLOWED_ORIGIN?: string;
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  KEY_WRAP_SECRET?: string;
  WORKER_PROOF?: string;
  FREE_ROUTES?: string;
  FIGMA_PROJECT_ID?: string;
  FIGMA_FILE_KEY?: string;
  FIGMA_READ_TOKEN?: string;
};
const hex = (value: ArrayBuffer | Uint8Array) =>
  Array.from(new Uint8Array(value), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
function bytes(s: string) {
  if (!/^(?:[a-f0-9]{2})+$/.test(s)) throw Error("configuration");
  return Uint8Array.from(s.match(/../g)!, (v) => parseInt(v, 16));
}
const utf = new TextEncoder();
async function aes(
  secret: string,
  nonce: string,
  id: string,
  provider: string,
  model: string,
) {
  const material = bytes(secret);
  if (material.length !== 32) throw Error("configuration");
  const key = await crypto.subtle.importKey("raw", material, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
  const params = {
    name: "AES-GCM",
    iv: bytes(nonce),
    additionalData: utf.encode(JSON.stringify([id, provider, model])),
  };
  return { key, params };
}
export async function seal(
  secret: string,
  id: string,
  provider: string,
  model: string,
  value: string,
) {
  const nonce = hex(crypto.getRandomValues(new Uint8Array(12)));
  const { key, params } = await aes(secret, nonce, id, provider, model);
  return {
    cipher: hex(await crypto.subtle.encrypt(params, key, utf.encode(value))),
    nonce,
  };
}
export type Claim = Pick<RouteInfo, "id" | "model" | "provider"> & {
  nonce: string;
  cipher: string;
  goal: string;
};
export async function unseal(secret: string, r: Claim) {
  const { key, params } = await aes(secret, r.nonce, r.id, r.provider, r.model);
  return new TextDecoder().decode(
    await crypto.subtle.decrypt(params, key, bytes(r.cipher)),
  );
}
export function candidates(routes: RouteInfo[], env: Env) {
  let raw: unknown;
  try {
    raw = JSON.parse(env.FREE_ROUTES || "[]");
  } catch {
    return [];
  }
  const parsed = proofList.safeParse(raw);
  if (!parsed.success) return [];
  const rank = { workspace: 0, primary: 1, gateway: 2, backup: 3 };
  return [...routes]
    .sort((a, b) => rank[a.slot] - rank[b.slot] || a.priority - b.priority)
    .flatMap((r) => {
      const matches = parsed.data.filter(
        (p) => p.provider === r.provider && p.model === r.model,
      );
      const p = matches[0];
      if (
        matches.length !== 1 ||
        Date.parse(p.expires) <= Date.now() + 30000 ||
        r.privacy !== p.privacy
      )
        return [];
      if (r.provider === "openrouter" && !r.model.endsWith(":free")) return [];
      const limit = Math.min(
        ...parsed.data
          .filter((a) => a.provider === p.provider)
          .map((a) => a.limit),
      );
      return eligible(env.COST_MODE, { ...p, privacy: true, capacity: limit })
        ? [{ id: r.id, limit }]
        : [];
    });
}
export async function invoke(
  r: Claim,
  secret: string,
  send: typeof fetch = fetch,
) {
  const key = await unseal(secret, r);
  const res = await send(urls[r.provider], {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: r.model,
      messages: [{ role: "user", content: r.goal }],
      max_tokens: 256,
      stream: false,
    }),
  });
  if ([400, 401, 403, 404, 429].includes(res.status))
    return { rejected: res.status };
  if (!res.ok) throw Error("unknown");
  const data = (await res.json()) as {
    choices?: { message?: { content?: unknown } }[];
  };
  const output = data.choices?.[0]?.message?.content;
  if (
    typeof output !== "string" ||
    !output.trim() ||
    output.includes(key) ||
    output.length > 32768
  )
    throw Error("unknown");
  return { output };
}
