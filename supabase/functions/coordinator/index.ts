import {guardFor} from "./pricing.ts";
import { handle } from "./handler.ts";
Deno.serve((req) => handle(req, Deno.env.get("OPENROUTER_API_KEY"),fetch,{
  planning:Deno.env.get("AKAI_W1_OPENROUTER_KEY"),
  design:Deno.env.get("AKAI_W2_OPENROUTER_KEY"),
  coding:Deno.env.get("AKAI_W3_OPENROUTER_KEY")
},guardFor(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),fetch)));
