import { randomBytes, randomUUID } from "node:crypto";
import { freeNemotron } from "@akai/contracts";
import { invoke, seal } from "../apps/api/src/dispatch.ts";

async function run() {
  const key = process.env.OPENROUTER_API_KEY;
  if (
    process.argv[2] !== "--send-fictional" ||
    !key ||
    !/^[!-~]{8,4096}$/.test(key)
  ) {
    console.error(
      "No request sent. Requires --send-fictional and a server-side OPENROUTER_API_KEY.",
    );
    return 2;
  }
  const secret = randomBytes(32).toString("hex");
  const id = randomUUID();
  const provider = "openrouter";
  const model = freeNemotron;
  const box = await seal(secret, id, provider, model, key);
  const result = await invoke(
    {
      id,
      provider,
      model,
      privacy: "public",
      ...box,
      goal: "For a fictional inventory check, reply only with AKAI_OK.",
    },
    secret,
  );
  if (result.rejected) {
    console.error("Request blocked or rejected. Status", result.rejected);
    return 1;
  }
  if (result.output?.trim() !== "AKAI_OK") throw Error();
  console.log("Nemotron returned AKAI_OK.");
  return 0;
}
process.exitCode = await run().catch(() => {
  console.error("Result unconfirmed. Check provider activity before retrying.");
  return 1;
});
