import { handle } from "./handler.ts";
Deno.serve((req) => handle(req, Deno.env.get("OPENROUTER_API_KEY")));
