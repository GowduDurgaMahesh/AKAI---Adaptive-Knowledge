import { execFileSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

export async function connected({
  send,
  env,
  query,
  login,
  owner,
  base: root,
  a,
  dir: work,
  next,
}) {
  const dir = join(work, "repo");
  mkdirSync(dir);
  const previous = globalThis.fetch;
  const repo = "fixture/stockroom";
  const access = root + "/access";
  const ids = ["1:2", "1:3", "1:4", "1:5", "1:6", "1:7"];
  const connect = async (kind) => {
    const target = (await send(access)).options.find((o) => o.kind === kind);
    await send(access, {
      action: "connect",
      kind,
      consent: true,
      binding: target.binding,
    });
  };
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: dir,
      encoding: "utf8",
      env: {
        PATH: process.env.PATH,
        GIT_AUTHOR_NAME: "Fixture",
        GIT_AUTHOR_EMAIL: "fixture@example.org",
        GIT_COMMITTER_NAME: "Fixture",
        GIT_COMMITTER_EMAIL: "fixture@example.org",
      },
    }).trim();
  try {
    git("init", "-q", "-b", "main");
    git("commit", "-qm", "Initial", "--allow-empty");
    const base = git("rev-parse", "HEAD");
    let ref = "",
      commit = "",
      writes = 0,
      prs = [];
    const call = async (p, body) => {
      if (body) writes++;
      if (!p)
        return {
          default_branch: "main",
          full_name: repo,
          id: 101,
          private: true,
        };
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
        throw Error("simulated loss after branch write");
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
          content: execFileSync("git", ["cat-file", "-p", p.split("/").pop()], {
            cwd: dir,
          }).toString("base64"),
        };
      if (p.startsWith("/pulls?")) return prs;
      if (p === "/pulls") {
        prs.push({
          number: 1,
          state: "open",
          head: { sha: commit, repo: { full_name: repo } },
          base: { sha: base },
        });
        return prs[0];
      }
      throw Error(p);
    };

    Object.assign(env, {
      FIGMA_PROJECT_ID: a,
      FIGMA_READ_TOKEN: "fixture-only",
      FIGMA_FILE_KEY: "sample",
      GITHUB_TARGETS: JSON.stringify([
        {
          project: a,
          repo,
          installation: "12",
          id: 101,
          free: true,
          isolated: true,
        },
      ]),
      GITHUB_APP_ID: "100",
      GITHUB_APP_PRIVATE_KEY: generateKeyPairSync("rsa", {
        modulusLength: 2048,
      }).privateKey.export({ format: "pem", type: "pkcs8" }),
    });
    let locked = true;
    globalThis.fetch = async (url, init) => {
      if (url.startsWith("https://api.figma.com/")) {
        if (url.includes("depth=1")) return Response.json({ document: {} });
        const layout = next.design.layout;
        const nodes = Object.fromEntries(
          ids.map((id, i) => [
            id,
            {
              document: {
                name:
                  "AKAI " +
                  next.base +
                  " / " +
                  (i < 3 ? "Desktop" : "Phone") +
                  " / " +
                  ((i % 3) + 1),
                type: "FRAME",
                locked: locked && i === 1,
                absoluteBoundingBox: { width: i < 3 ? 1040 : 390 },
                children: [layout.brand, layout.labels[i % 3]].map(
                  (characters) => ({ type: "TEXT", characters }),
                ),
              },
            },
          ]),
        );
        return Response.json({ version: "fixture-v1", nodes });
      }
      if (url.startsWith("https://api.github.com/app/"))
        return Response.json({ token: "fixture" });
      if (url.startsWith("https://api.github.com/repos/" + repo)) {
        const result = await call(
          url.slice(("https://api.github.com/repos/" + repo).length),
          init.body ? JSON.parse(init.body) : undefined,
        );
        return result
          ? Response.json(result)
          : new Response(null, { status: 404 });
      }
      return previous(url, init);
    };
    await connect("figma");
    const f = {
      action: "figma",
      base: next.base,
      url: "https://www.figma.com/design/sample?node-id=1-2",
      ids: ids.join(","),
      consent: true,
    };
    await send(root + "/design", f, undefined, 409);
    locked = false;
    const now = await send(root + "/design", f);
    assert.equal(now.design.status, "figma");
    await connect("github");
    const path = root + "/code";
    const b = await send(path, { action: "build", base: now.base });
    const cmd = { base: now.base, repo, artifact: b.id };
    const preview = await send(path, { ...cmd, action: "preview" });
    assert.equal(writes, 0);
    assert.ok(preview.diff.includes("app.js"));
    const apply = {
      ...cmd,
      action: "apply",
      confirm: true,
      expected: preview.expected,
    };
    await send(path, apply, undefined, 503);
    assert.ok(ref);
    await send(path, apply, undefined, 409);
    await query("reset role");
    await query(
      "update akai.operations set lease_until=now()-interval '1 second' where actor_ref='w3-delivery' and dedup_key=$1",
      [b.id],
    );
    await login(owner.uid);
    const receipt = await send(path, apply);
    assert.equal(receipt.commit, commit);
    assert.deepEqual(await send(path, apply), receipt);
    assert.equal(writes, 4);
    assert.equal(prs.length, 1);
    assert.equal(git("rev-parse", "main"), base);
    assert.equal(git("rev-list", "--count", base + ".." + ref), "1");
    const fixed = (await send(path)).items[0];
    for (const [file, content] of Object.entries(fixed.files))
      assert.equal(
        execFileSync("git", ["show", commit + ":" + preview.prefix + file], {
          cwd: dir,
          encoding: "utf8",
        }),
        content,
      );
    if (process.env.EVIDENCE_DIR) {
      const out = process.env.EVIDENCE_DIR;
      writeFileSync(join(out, "Stockroom.diff"), git("diff", base, ref) + "\n");
      execFileSync(
        "git",
        ["bundle", "create", join(out, "Stockroom.bundle"), "--branches"],
        { cwd: dir },
      );
      writeFileSync(
        join(out, "Branch.json"),
        JSON.stringify(
          {
            project: a,
            revision: now.base,
            transport:
              "Simulated GitHub and Figma APIs, real disposable Git branch",
            frames: 6,
            lockedFrameRejected: true,
            base,
            commit,
            branch: ref,
            commits: 1,
            pullRequests: 1,
            simulatedResponseLoss: "after ref creation",
            sha256: fixed.sha256,
            prefix: preview.prefix,
          },
          null,
          2,
        ),
      );
    }
    console.log(
      "B editable frame contract, locked frame refusal, local Git diff and dropped branch response recovered once",
    );
    return fixed;
  } finally {
    globalThis.fetch = previous;
    for (const name of [
      "FIGMA_PROJECT_ID",
      "FIGMA_FILE_KEY",
      "FIGMA_READ_TOKEN",
      "GITHUB_TARGETS",
      "GITHUB_APP_ID",
      "GITHUB_APP_PRIVATE_KEY",
    ])
      delete env[name];
  }
}
