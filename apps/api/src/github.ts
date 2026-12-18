import { z } from "zod";
import { archive, digest, type Bundle, type Comparison } from "@akai/contracts";
const config = z.array(
  z.strictObject({
    project: z.uuid(),
    repo: z.string().regex(/^[a-zA-Z0-9_-][\w.-]*\/[a-zA-Z0-9_-][\w.-]*$/),
    installation: z.string().regex(/^\d+$/),
    id: z.number().int().positive().safe(),
    free: z.literal(true),
    isolated: z.literal(true),
  }),
);
export type Settings = {
  GITHUB_APP_ID?: string;
  GITHUB_APP_PRIVATE_KEY?: string;
  GITHUB_TARGETS?: string;
};
export function targets(env: Settings, project: string) {
  try {
    if (!env.GITHUB_APP_PRIVATE_KEY || !env.GITHUB_APP_ID) return [];
    const entries = config.parse(JSON.parse(env.GITHUB_TARGETS || "[]"));
    return entries.filter(
      (x) =>
        x.project === project &&
        entries.filter(
          (y) => x.id === y.id || x.repo.toLowerCase() === y.repo.toLowerCase(),
        ).length === 1,
    );
  } catch {
    return [];
  }
}
const b64 = (str: string) =>
  btoa(str).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
export async function sign(app: string, pem: string) {
  const raw = Uint8Array.from(
    atob(pem.replace(/-----[^-]+-----|\s/g, "")),
    (c) => c.charCodeAt(0),
  );
  const key = await crypto.subtle.importKey(
    "pkcs8",
    raw,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const now = Math.floor(Date.now() / 1000);
  const data =
    b64(JSON.stringify({ alg: "RS256", typ: "JWT" })) +
    "." +
    b64(JSON.stringify({ iat: now - 60, exp: now + 480, iss: app }));
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(data),
  );
  return data + "." + b64(String.fromCharCode(...new Uint8Array(signature)));
}
export type Transport = (
  path: string,
  body?: unknown,
  optional?: boolean,
) => Promise<any>;
export async function github(
  env: Settings,
  project: string,
  repo: string,
  write: boolean,
  send: typeof fetch = fetch,
): Promise<Transport> {
  const entry = targets(env, project).find((x) => x.repo === repo);
  if (!entry) throw Error("Target unavailable");
  let token = await sign(env.GITHUB_APP_ID!, env.GITHUB_APP_PRIVATE_KEY!);
  const request: Transport = async (path, body, optional) => {
    const response = await send("https://api.github.com" + path, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + token,
        Accept: "application/vnd.github+json",
        "User-Agent": "AKAI-Workspace3",
        "Content-Type": "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 404 && optional) return null;
    if (!response.ok) throw Error("GitHub unavailable");
    return response.json();
  };
  const grant = await request(
    "/app/installations/" + entry.installation + "/access_tokens",
    {
      repository_ids: [entry.id],
      permissions: {
        contents: write ? "write" : "read",
        pull_requests: write ? "write" : "read",
      },
    },
  );
  if (!grant.token) throw Error();
  token = grant.token;
  const call: Transport = (path, body, optional) =>
    request("/repos/" + repo + path, body, optional);
  const meta = await call("");
  if (
    meta.id !== entry.id ||
    meta.full_name !== repo ||
    meta.archived ||
    !meta.private ||
    meta.fork
  )
    throw Error("Repository identity");
  return call;
}
const sha = /^[a-f0-9]{40}$/;
export class Conflict extends Error {}
export async function deliver(
  call: Transport,
  repo: string,
  b: Bundle,
  expected?: string,
  guard: () => Promise<void> = async () => {},
) {
  if (
    b.manualOnly ||
    Object.keys(b.files).sort().join(",") !==
      "README.md,app.js,index.html,styles.css" ||
    (await digest(archive(b.files))) !== b.sha256
  )
    throw new Conflict();
  const base = (await call("")).default_branch;
  if (!/^[\w.-]+$/.test(base) || base.includes("..")) throw new Conflict();
  const branch = "akai/w3-" + b.sha256.slice(0, 24),
    prefix = "akai-" + b.sha256.slice(0, 16) + "/";
  const head = async () => (await call("/git/ref/heads/" + base)).object.sha;
  const start = await head();
  if (!sha.test(start) || (expected && start !== expected) || base === branch)
    throw new Conflict();
  const parent = await call("/git/commits/" + start);
  const tree = await call("/git/trees/" + parent.tree.sha);
  if (
    tree.truncated ||
    tree.tree.some((x: { path: string }) =>
      [".github", prefix.slice(0, -1)].includes(x.path.toLowerCase()),
    )
  )
    throw new Conflict();
  const files = Object.keys(b.files)
    .sort()
    .map((path) => ({
      path: prefix + path,
      mode: "100644",
      type: "blob",
      content: b.files[path],
    }));
  const diff = files
    .map(
      (f) =>
        "--- /dev/null\n+++ b/" +
        f.path +
        "\n" +
        f.content
          .split("\n")
          .map((s) => "+" + s)
          .join("\n"),
    )
    .join("\n");
  const result: Comparison = {
    repo,
    branch,
    base,
    expected: start,
    prefix,
    diff,
  };
  if (!expected) return result;
  async function check() {
    await guard();
    if ((await head()) !== expected || (await call("")).default_branch !== base)
      throw new Conflict();
  }
  const current = () => call("/git/ref/heads/" + branch, undefined, true);
  const message = "AKAI W3 " + b.sha256;
  let commit = (await current())?.object.sha;
  if (commit) {
    const prior = await call("/git/commits/" + commit);
    if (
      prior.message !== message ||
      prior.parents.length !== 1 ||
      prior.parents[0].sha !== expected
    )
      throw new Conflict();
    const compare = await call("/compare/" + expected + "..." + commit);
    if (compare.files?.length !== files.length) throw new Conflict();
    for (const f of files) {
      const added = compare.files.find(
        (x: { filename: string }) => x.filename === f.path,
      );
      if (added?.status !== "added" || !sha.test(added.sha))
        throw new Conflict();
      const blob = await call("/git/blobs/" + added.sha);
      const raw = Uint8Array.from(atob(blob.content), (c) => c.charCodeAt(0));
      if (new TextDecoder().decode(raw) !== f.content) throw new Conflict();
    }
  } else {
    await check();
    const newTree = await call("/git/trees", {
      base_tree: parent.tree.sha,
      tree: files,
    });
    if (!sha.test(newTree.sha)) throw Error();
    const person = {
      name: "AKAI",
      email: "akai@users.noreply.github.com",
      date: new Date(b.created).toISOString(),
    };
    await check();
    commit = (
      await call("/git/commits", {
        message,
        parents: [expected],
        tree: newTree.sha,
        author: person,
        committer: person,
      })
    ).sha;
    if (!sha.test(commit)) throw Error();
    await check();
    await call("/git/refs", { ref: "refs/heads/" + branch, sha: commit });
  }
  const owner = repo.split("/")[0];
  const list = await call(
    "/pulls?state=all&head=" +
      encodeURIComponent(owner + ":" + branch) +
      "&base=" +
      encodeURIComponent(base),
  );
  await check();
  if ((await current())?.object.sha !== commit) throw new Conflict();
  const pr =
    list[0] ||
    (await call("/pulls", {
      head: branch,
      base,
      title: "AKAI · Review " + b.sha256.slice(0, 12),
      body:
        "Source ZIP SHA-256 " +
        b.sha256 +
        "\nDesign revision " +
        b.revision +
        "\nStatic checks only. No merge or deployment requested.",
      draft: false,
    }));
  if (
    !Number.isSafeInteger(pr.number) ||
    pr.head.sha !== commit ||
    pr.base.sha !== expected ||
    pr.head.repo.full_name !== repo ||
    pr.state !== "open"
  )
    throw new Conflict();
  return {
    commit,
    branch,
    url: "https://github.com/" + repo + "/pull/" + pr.number,
  };
}
