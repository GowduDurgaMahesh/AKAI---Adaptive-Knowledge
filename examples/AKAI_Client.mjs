import { pathToFileURL } from "node:url";
// Node 22.12+. Run on a trusted server. Supply secrets through environment variables.
export async function client({
  origin,
  project,
  key,
  action,
  task,
  goal,
  workspace = 1,
  route,
  requestId,
  send = fetch,
}) {
  const id = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (
    !origin ||
    new URL(origin).origin !== origin ||
    !(
      origin.startsWith("https://") ||
      /^http:\/\/(127\.0\.0\.1|localhost):[0-9]+$/.test(origin)
    )
  )
    throw Error(
      "Set AKAI_ORIGIN to the trusted API origin without a trailing slash.",
    );
  if (!id.test(project) || !/^akai_c_[a-f0-9]{64}$/.test(key))
    throw Error("Set AKAI_PROJECT and AKAI_CLIENT_KEY.");
  if (!["submit", "status", "resume", "knowledge"].includes(action))
    throw Error("Choose submit, status, resume or knowledge.");
  const base = origin + "/api/v1/external/" + project;
  async function call(path, body) {
    if (body && !/^[A-Za-z0-9:_-]{8,128}$/.test(requestId || ""))
      throw Error(
        "Set AKAI_REQUEST_ID to a unique value per write. Keep it for retries.",
      );
    const res = await send(base + path, {
      method: body ? "POST" : "GET",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(45000),
      headers: {
        Authorization: "Bearer " + key,
        ...(body
          ? { "Content-Type": "application/json", "Idempotency-Key": requestId }
          : {}),
      },
      body: body && JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok && !(res.status === 429 && data.id))
      throw Error(
        "AKAI request failed (HTTP " +
          res.status +
          "). Check access, quota and revision.",
      );
    return data;
  }
  if (action === "knowledge") return call("/knowledge");
  if (action === "submit") {
    if (route && !id.test(route)) throw Error("Invalid approved route.");
    if (!goal) throw Error("Set AKAI_GOAL.");
    return call("/tasks", {
      goal,
      workspace,
      privacy: "private",
      mode: "manual",
      approved: route ? [route] : [],
    });
  }
  if (!id.test(task)) throw Error("Supply the task UUID.");
  const path = "/tasks/" + task;
  const snapshot = await call(path);
  if (action === "status") return snapshot;
  if (snapshot.state !== "paused")
    throw Error("Only paused tasks are resumed by this example.");
  return call(path + "/resume", { version: snapshot.version });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const e = process.env;
  try {
    console.log(
      JSON.stringify(
        await client({
          origin: e.AKAI_ORIGIN,
          project: e.AKAI_PROJECT,
          key: e.AKAI_CLIENT_KEY,
          action: process.argv[2],
          task: process.argv[3],
          goal: e.AKAI_GOAL,
          workspace: Number(e.AKAI_WORKSPACE || 1),
          route: e.AKAI_APPROVED_ROUTE,
          requestId: e.AKAI_REQUEST_ID,
        }),
        null,
        2,
      ),
    );
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
}
