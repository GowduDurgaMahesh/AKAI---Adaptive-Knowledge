import { it, expect } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { archive, digest, type Layout, type Bundle } from "@akai/contracts";
import { generateSource } from "../apps/api/src/generator";
import {
  deliver,
  Conflict,
  github,
  type Transport,
} from "../apps/api/src/github";

const layout: Layout = {
  brand: "Stockroom",
  inventory: true,
  labels: ["Inventory", "Item details", "Edit item"],
  accent: "teal",
  notes: ["PRIVATE NOTE", "", ""],
};
const revision = "a7a70000-a7a7-4720-8888-000000000007";
async function build(extra?: string): Promise<Bundle> {
  return {
    ...(await generateSource(layout, revision, extra)),
    revision,
    id: "demo",
    created: "2026-12-18T00:00:00Z",
  };
}
const repo = "sample/stockroom";
it("delivers a byte-stable manual archive without contacting GitHub", async () => {
  const b = await build(),
    zip = archive(b.files),
    files = unzipSync(zip);
  expect(await digest(zip)).toBe((await build()).sha256);
  expect(JSON.stringify(b.files)).not.toContain("PRIVATE NOTE");
  expect(Object.keys(files)).toHaveLength(4);
  for (const path of Object.keys(files))
    expect(strFromU8(files[path])).toBe(b.files[path]);
  if (process.env.OUT8)
    writeFileSync(join(process.env.OUT8, "AKAI_Stockroom_Source.zip"), zip);
});
it("rejects unsafe extra paths", async () => {
  for (const path of [
    "../app.js",
    ".github/workflows/a.yml",
    "extras/../a.js",
    "app.js",
  ])
    await expect(
      build(JSON.stringify({ path, content: "example only" })),
    ).rejects.toThrow();
});
it("does not publish unreviewed AI files", async () => {
  const b = await build(
    JSON.stringify({ path: "extras/report.py", content: "print('sample')" }),
  );
  await expect(
    deliver(
      async () => {
        throw Error();
      },
      repo,
      b,
    ),
  ).rejects.toThrow(Conflict);
});
it("refuses altered bytes", async () => {
  const b = await build();
  b.files["app.js"] += "!";
  await expect(
    deliver(
      async () => {
        throw Error();
      },
      repo,
      b,
    ),
  ).rejects.toThrow(Conflict);
});
it("refuses unconfigured GitHub access", async () =>
  await expect(github({}, "project", repo, true)).rejects.toThrow());
it("limits GitHub App token permissions for comparison", async () => {
  const key = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
    },
    true,
    ["sign", "verify"],
  );
  const env = {
    GITHUB_APP_ID: "123",
    GITHUB_APP_PRIVATE_KEY: Buffer.from(
      await crypto.subtle.exportKey("pkcs8", key.privateKey),
    ).toString("base64"),
    GITHUB_TARGETS: JSON.stringify([
      {
        project: revision,
        id: 10,
        repo,
        installation: "101",
        free: true,
        isolated: true,
      },
    ]),
  };
  await github(env, revision, repo, false, async (url, init) => {
    if (init?.method === "POST") {
      expect(JSON.parse(String(init.body))).toEqual({
        repository_ids: [10],
        permissions: { contents: "read", pull_requests: "read" },
      });
      return Response.json({ token: "fixture" });
    }
    return Response.json({ private: true, full_name: repo, id: 10 });
  });
});
it("stops when the base changes before writing", async () => {
  const b = await build();
  let reads = 0,
    writes = 0;
  const call: Transport = async (p, body) => {
    if (body) writes++;
    if (!p) return { default_branch: "main" };
    if (p.includes("/ref/heads/main"))
      return { object: { sha: (reads++ ? "b" : "a").repeat(40) } };
    if (p.includes("/commits/")) return { tree: { sha: "f".repeat(40) } };
    if (p.includes("/trees/")) return { tree: [] };
    return null;
  };
  await expect(deliver(call, repo, b, "a".repeat(40))).rejects.toThrow(
    Conflict,
  );
  expect(writes).toBe(0);
});
it("creates a real local branch and diff, recovers a lost PR response, and replays without writes", async () => {
  const dir = mkdtempSync(join(tmpdir(), "akai-w3-"));
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: dir,
      encoding: "utf8",
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: "Fixture",
        GIT_AUTHOR_EMAIL: "fixture@example.org",
        GIT_COMMITTER_NAME: "Fixture",
        GIT_COMMITTER_EMAIL: "fixture@example.org",
      },
    }).trim();
  try {
    git("init", "-q", "-b", "main");
    git("commit", "-qm", "Initial", "--allow-empty");
    const base = git("rev-parse", "HEAD"),
      b = await build();
    let ref = "",
      commit = "",
      writes = 0,
      prs: any[] = [];
    const call: Transport = async (p, body: any) => {
      if (body) writes++;
      if (!p) return { default_branch: "main" };
      if (p === "/git/ref/heads/main") return { object: { sha: base } };
      if (p.startsWith("/git/ref/heads/"))
        return ref ? { object: { sha: git("rev-parse", ref) } } : null;
      if (p === "/git/commits/" + base)
        return { tree: { sha: git("rev-parse", "HEAD^{tree}") } };
      if (p === "/git/commits/" + commit)
        return {
          message: git("log", "-1", "--format=%s", commit),
          parents: [{ sha: git("rev-parse", commit + "^") }],
        };
      if (p.startsWith("/git/trees/")) return { tree: [] };
      if (p === "/git/trees") {
        for (const f of body.tree) {
          mkdirSync(join(dir, f.path.split("/")[0]), { recursive: true });
          writeFileSync(join(dir, f.path), f.content);
        }
        git("add", ".");
        return { sha: git("write-tree") };
      }
      if (p === "/git/commits") {
        commit = git("commit-tree", body.tree, "-p", base, "-m", body.message);
        return { sha: commit };
      }
      if (p === "/git/refs") {
        ref = body.ref;
        git("update-ref", ref, body.sha, "0".repeat(40));
        return {};
      }
      if (p.startsWith("/compare/"))
        return {
          files: git("diff", "--name-only", base, commit)
            .split("\n")
            .map((filename) => ({
              filename,
              status: "added",
              sha: git("rev-parse", commit + ":" + filename),
            })),
        };
      if (p.startsWith("/git/blobs/"))
        return {
          content: execFileSync(
            "git",
            ["cat-file", "-p", p.split("/").pop()!],
            { cwd: dir },
          ).toString("base64"),
        };
      if (p.startsWith("/pulls?")) return prs;
      if (p === "/pulls") {
        prs.push({
          number: 1,
          state: "open",
          head: { sha: commit, repo: { full_name: repo } },
          base: { sha: base },
        });
        throw Error("lost response");
      }
      throw Error(p);
    };
    const comparison = await deliver(call, repo, b);
    expect(writes).toBe(0);
    expect(comparison).toHaveProperty("diff");
    await expect(deliver(call, repo, b, base)).rejects.toThrow("lost response");
    expect(await deliver(call, repo, b, base)).toHaveProperty("commit", commit);
    expect(writes).toBe(4);
    expect(prs).toHaveLength(1);
    expect(git("rev-parse", "main")).toBe(base);
    expect(git("rev-list", "--count", base + ".." + ref)).toBe("1");
    if (process.env.OUT8)
      writeFileSync(
        join(process.env.OUT8, "Stockroom.diff"),
        git("diff", base, ref) + "\n",
      );
    git("update-ref", ref, base);
    await expect(deliver(call, repo, b, base)).rejects.toThrow(Conflict);
    expect(writes).toBe(4);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
