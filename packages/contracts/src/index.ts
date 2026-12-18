import { z } from "zod";
export const health = z.object({
  service: z.literal("akai"),
  status: z.literal("ok"),
  mode: z.literal("zero-only"),
});
export const failure = z.object({
  code: z.enum(["NOT_FOUND", "COST_MODE_BLOCKED", "INTERNAL", "MAINTENANCE"]),
  message: z.string(),
  requestId: z.string().uuid(),
});
export type ApiError = z.infer<typeof failure>;

export const provider = z.enum(["groq", "openrouter", "nvidia"]);
export const privacy = z.enum(["private", "public"]);
export const freeNemotron = "nvidia/nemotron-3.5-lightning:free";
export function permitsModel(r: {
  provider: string;
  model: string;
  privacy?: string;
}) {
  if (r.provider !== "openrouter") return true;
  return (
    /^[a-z0-9][a-z0-9_-]*\/[a-z0-9][a-z0-9._-]*:free$/.test(r.model) &&
    (!r.model.startsWith("nvidia/") || r.privacy === "public")
  );
}
export const routeSpec = z
  .strictObject({
    provider,
    model: z.string().regex(/^[\w./:-]{1,128}$/),
    slot: z.enum(["workspace", "gateway", "primary", "backup"]),
    workspace: z.number().int().min(1).max(6).nullable(),
    priority: z.number().int().min(0).max(9),
    privacy,
    key: z
      .string()
      .trim()
      .min(8)
      .max(4096)
      .regex(/^[!-~]+$/),
  })
  .refine(permitsModel)
  .refine((x) => (x.slot === "workspace") === (x.workspace !== null));
export const proofList = z.array(
  z.strictObject({
    provider,
    model: z.string(),
    free: z.literal(true),
    hardStop: z.literal(true),
    privacy,
    expires: z.string().datetime(),
    limit: z.number().int().min(1).max(1000),
  }),
);
export const job = z.strictObject({
  goal: z.string().trim().min(1).max(3000),
  mode: z.enum(["manual", "automatic"]).default("manual"),
  workspace: z.number().int().min(1).max(6),
  privacy,
  approved: z.array(z.string().uuid()).max(18),
});
export const retry = z.strictObject({ version: z.number().int().positive() });
export const review = z.strictObject({
  operation: z.string().uuid(),
  evidence: z.string().trim().min(8).max(400),
});
export const uuid = z.string().uuid();
export const requestKey = z.string().regex(/^[A-Za-z0-9:_-]{8,128}$/);
export type RouteInfo = Omit<z.infer<typeof routeSpec>, "key"> & { id: string };

const short = z.string().trim().min(1).max(500);
const source = z.strictObject({
  url: z
    .string()
    .max(400)
    .url()
    .refine((s) => {
      try {
        const u = new URL(s);
        return u.protocol === "https:" && !u.username && !u.password;
      } catch {
        return false;
      }
    }),
  date: z.iso.date().refine((d) => d <= new Date().toISOString().slice(0, 10)),
  claim: short,
});
export const brief = z.strictObject({
  goal: z.string().trim().min(1).max(3000),
  limits: z.string().trim().max(800),
  facts: z.string().trim().max(800),
  answers: z.string().trim().max(1200),
  sources: z.array(source).max(4),
});
export const editBrief = z.strictObject({
  briefVersion: z.number().int().positive(),
  data: brief,
});
export const consult = z.strictObject({
  briefVersion: z.number().int().positive(),
  message: short,
  approved: z.array(uuid).min(1).max(18),
});
export const analysisSchema = z
  .strictObject({
    summary: short,
    assumptions: z.array(short).max(5),
    questions: z.array(short).max(4),
    alternatives: z
      .array(
        z.strictObject({
          name: short,
          tradeoff: short,
          source: z.number().int().nonnegative().nullable(),
        }),
      )
      .min(2)
      .max(4),
    feasibility: short,
    roadmap: z.array(short).min(2).max(6),
  })
  .refine(
    (x) =>
      new Set(x.alternatives.map((a) => a.name.toLowerCase())).size ===
      x.alternatives.length,
  );
export type Brief = z.infer<typeof brief>;
export type Analysis = z.infer<typeof analysisSchema>;
export type Turn = {
  id: string;
  version: number;
  message: string;
  state: string;
  reason: string;
  created_at: string;
  analysis: Analysis | null;
};
export type Snapshot = {
  version: number;
  data: Brief;
  history: Turn[];
  draft: string | null;
};

export const isInventory = (goal: string) =>
  /\b(inventory|stock tracking|stock management)\b/i.test(goal);
export const clarifyAccess = (b: Brief) =>
  isInventory(b.goal) &&
  !/\b(shared|share stock|single[- ]user|one user|one person|only me|solo|multi[- ]user|multiple users|individual use)\b/i.test(
    [b.goal, b.facts, b.limits, b.answers].join(" "),
  );
export const specs = [
  {
    kind: "prd",
    name: "01_PRD.md",
    owner: 1,
    sections: [
      "Product and tagline",
      "Problem and value",
      "Target user",
      "Must have",
      "Nice to have",
      "User stories",
      "Out of scope",
      "Success metrics",
    ],
  },
  {
    kind: "trd",
    name: "02_TRD.md",
    owner: 3,
    sections: [
      "Stack and versions",
      "Storage and authentication",
      "Hosting and APIs",
      "Costs and fallback",
      "Folders and environment",
    ],
  },
  {
    kind: "app_flow",
    name: "03_APP_FLOW.md",
    owner: 2,
    sections: [
      "Screens and navigation",
      "Entry and authentication",
      "Core journeys",
      "Errors and recovery",
    ],
  },
  {
    kind: "ui_ux_brief",
    name: "04_UI_UX_BRIEF.md",
    owner: 2,
    sections: [
      "Visual system",
      "Typography and components",
      "Interactions",
      "Mobile and accessibility",
    ],
  },
  {
    kind: "backend_schema",
    name: "05_BACKEND_SCHEMA.md",
    owner: 5,
    sections: [
      "Entities and relationships",
      "Keys and indexes",
      "Ownership and permissions",
      "Sensitive data and storage",
      "API and events",
    ],
  },
  {
    kind: "implementation_plan",
    name: "06_IMPLEMENTATION_PLAN.md",
    owner: 3,
    sections: [
      "Dependencies",
      "Build sequence",
      "Testing and recovery",
      "Deployment",
      "Completion criteria",
    ],
  },
] as const;
export const required = (i: number) => [
  ...specs[i].sections,
  "Acceptance check",
];
export function sections(i: number, body: string) {
  const rows = body.replace(/\r/g, "").split(/^## /m).slice(1);
  return required(i).map((title) => {
    const match = rows.filter((s) => s.split("\n")[0].trim() === title);
    const value =
      match.length === 1 ? match[0].split("\n").slice(1).join("\n").trim() : "";
    return {
      title,
      value,
      ok:
        value.length >= 8 &&
        !/\b(TBD|TODO|FIXME)\b/i.test(value) &&
        /[\p{L}\p{N}]/u.test(value),
    };
  });
}
export const documentCommand = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("generate"), base: z.uuid().nullable() }),
  z.strictObject({
    action: z.literal("edit"),
    base: z.uuid(),
    index: z.number().int().min(0).max(5),
    body: z.string().max(24000),
  }),
  z.strictObject({ action: z.literal("validate"), base: z.uuid() }),
]);
const plain = z.string().trim().min(1).max(200);
export const knowledgeCommand = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("import"),
    base: z.uuid(),
    origin: plain,
    version: plain,
    index: z.number().int().min(0).max(5),
    text: z
      .string()
      .trim()
      .min(8)
      .max(24000)
      .refine((x) => !x.includes("\0")),
  }),
  z.strictObject({
    action: z.enum(["dispute", "resolve"]),
    base: z.uuid(),
    source: z.uuid(),
    reason: plain.min(8),
  }),
]);
export type Doc = {
  kind: string;
  body: string;
  version: number;
  sha256: string;
};
export type Edition = {
  base: string | null;
  revision: string | null;
  brief: number;
  current: boolean;
  ready: boolean;
  conflicts: number;
  issues: string[];
  docs: Doc[];
  history: { id: string; created_at: string }[];
};
export type Passage = {
  id: string;
  origin: string;
  version: string;
  date: string;
  state: string;
  body: string;
  topic: string;
  gap: string | null;
  ordinal: number;
  digest: string;
};

const caption = z
  .string()
  .trim()
  .min(1)
  .max(26)
  .regex(/^[^<>\r\n]+$/);
const publicCopy = z
  .string()
  .trim()
  .min(1)
  .max(240)
  .regex(/^[^<>\r\n]+$/);
export const layoutSchema = z
  .strictObject({
    brand: caption,
    labels: z.tuple([caption, caption, caption]),
    inventory: z.boolean(),
    portfolio: z
      .tuple([publicCopy, publicCopy, publicCopy, publicCopy])
      .optional(),
    accent: z.enum(["teal", "indigo"]),
    notes: z.tuple([
      z.string().max(600),
      z.string().max(600),
      z.string().max(600),
    ]),
  })
  .refine((x) => new Set(x.labels).size === 3 && !(x.portfolio && x.inventory));
export type Layout = z.infer<typeof layoutSchema>;
export const designCommand = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("save"),
    base: z.uuid(),
    layout: layoutSchema,
  }),
  z.strictObject({ action: z.enum(["direct", "disconnect"]), base: z.uuid() }),
  z.strictObject({
    action: z.literal("figma"),
    base: z.uuid(),
    consent: z.literal(true),
    url: z.string().url().max(500),
    ids: z
      .string()
      .regex(/^\d+:\d+(,\d+:\d+){5}$/)
      .max(160),
  }),
]);
export type Design = {
  layout: Layout;
  status: "draft" | "direct" | "figma";
  source: string;
  link?: string;
  version?: string;
};
export type Studio = {
  ready: boolean;
  base: string | null;
  name: string;
  goal: string;
  design: Design | null;
  history: { id: string; status: string; created_at: string }[];
  configured: boolean;
};

import { zipSync, strToU8 } from "fflate";
export type Files = Record<string, string>;
export function archive(files: Files) {
  const bytes: Record<string, Uint8Array> = {};
  for (const key of Object.keys(files).sort()) bytes[key] = strToU8(files[key]);
  return zipSync(bytes, { level: 0, mtime: new Date(2020, 0, 1, 0, 0, 0) });
}
export async function digest(data: Uint8Array) {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new Uint8Array(data)),
  );
  return Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("");
}
export const extension = z.strictObject({
  path: z.string().regex(/^extras\/[a-z][a-z0-9_-]{0,50}\.(js|ts|py|css|txt)$/),
  content: z
    .string()
    .trim()
    .min(8)
    .max(16000)
    .refine((s) => !s.includes("\0") && !s.includes("```")),
});
const target = z.string().regex(/^[a-zA-Z0-9_-][\w.-]*\/[a-zA-Z0-9_-][\w.-]*$/);
export const codeCommand = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("build"),
    base: z.uuid(),
    task: z.uuid().optional(),
  }),
  z.strictObject({
    action: z.literal("preview"),
    base: z.uuid(),
    artifact: z.uuid(),
    repo: target,
  }),
  z.strictObject({
    action: z.literal("apply"),
    base: z.uuid(),
    artifact: z.uuid(),
    repo: target,
    expected: z.string().regex(/^[a-f0-9]{40}$/),
    confirm: z.literal(true),
  }),
]);
export type Bundle = {
  id: string;
  sha256: string;
  revision: string;
  files: Files;
  checks: string[];
  manualOnly: boolean;
  created: string;
  delivery?: { commit: string; url: string; branch: string };
};
export type CodeState = {
  ready: boolean;
  base: string | null;
  items: Bundle[];
  repos: string[];
};
export type Comparison = {
  branch: string;
  base: string;
  expected: string;
  prefix: string;
  repo: string;
  diff: string;
};

export const runnerChecks = [
  "unit",
  "integration",
  "journey",
  "dependencies",
  "privacy",
  "fairness",
] as const;
export const checks9 = [...runnerChecks, "permissions", "assumptions"] as const;
export const ticket9 = z.strictObject({
  project: uuid,
  artifact: uuid,
  revision: uuid,
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  nonce: uuid,
  commit: z
    .string()
    .regex(/^[a-f0-9]{40}$/)
    .nullable(),
  suite: z.literal("records-1"),
});
export const report9 = z.strictObject({
  ticket: ticket9,
  checks: z.record(
    z.enum(runnerChecks),
    z.enum(["passed", "failed", "blocked"]),
  ),
});
const envelope = z.strictObject({
  payload: z.string().max(3000).base64(),
  signature: z.string().length(88).base64(),
});
const review9 = z.enum(["passed", "failed", "blocked"]);
export const qualityCommand = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("start"),
    artifact: uuid,
    repair: uuid.optional(),
  }),
  z.strictObject({ action: z.literal("refer"), artifact: uuid, finding: uuid }),
  z.strictObject({
    action: z.literal("report"),
    artifact: uuid,
    report: envelope,
    permissions: review9,
    assumptions: review9,
  }),
]);
export type Quality = {
  ready: boolean;
  eligible: boolean;
  owner: boolean;
  configured: boolean;
  fresh: boolean;
  session: string | null;
  repair: string | null;
  date: string | null;
  state: string | null;
  ticket: z.infer<typeof ticket9> | null;
  results: Partial<
    Record<
      (typeof checks9)[number],
      "passed" | "failed" | "blocked" | "untested"
    >
  >;
  findings: {
    id: string;
    label: (typeof checks9)[number];
    severity: string;
    state: string;
    revision: string;
    artifact: string;
    session: string;
    assigned: boolean;
  }[];
};

export const deployCommand = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("prepare"),
    artifact: uuid,
    cleanup: z.boolean(),
    origin: z.string().max(250),
    visibility: z.enum(["private", "public"]),
  }),
  z.strictObject({
    action: z.literal("decide"),
    approval: uuid,
    hash: z.string().regex(/^[0-9a-f]{64}$/),
    decision: z.enum(["approve", "deny"]),
    reason: z.string().trim().max(240),
  }),
  z.strictObject({
    action: z.enum(["activate", "revert", "cleanup", "readback"]),
    release: uuid,
  }),
  z.strictObject({
    action: z.literal("verify"),
    release: uuid,
    report: envelope,
  }),
]);
export const liveReceipt = z.strictObject({
  release: uuid,
  origin: z.string().max(250),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  suite: z.literal("live-1"),
  passed: z.boolean(),
});
export type Decision = {
  id: string;
  state: string;
  hash: string;
  expires_at: string;
  reason: string;
  scope: {
    origin: string;
    visibility: string;
    prior: string | null;
    rollback: string;
    session: string;
    artifact: string;
    revision: string;
    sha256: string;
    commit: string | null;
    requestedBy: string;
    cleanup: boolean;
    passages: number;
    cost: number;
  };
};
export type Publication = {
  id: string;
  approval_id: string;
  artifact_id: string;
  revision_id: string;
  target: string;
  visibility: string;
  state: string;
  active: boolean;
  prior_id: string | null;
  evidence: {
    sha256: string;
    deadline?: string;
    memory?: string;
    cleared?: number;
    failure?: string;
  };
};
export type Inbox = {
  owner: boolean;
  decisions: Decision[];
  releases: Publication[];
  passages: number;
  target: { origin: string; visibility: "private" | "public" } | null;
  eligible: Pick<Bundle, "id" | "revision" | "sha256" | "delivery">[];
};
export type Memory = {
  id: string | null;
  version: number;
  body: string | null;
  sha256: string | null;
  checked: string | null;
};
