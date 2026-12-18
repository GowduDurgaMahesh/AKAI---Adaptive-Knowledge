import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
type Item = { sku: string; quantity: number; version: number };
type Write = {
  pid: string;
  code: string;
  amount: number;
  expected: number;
  op: string;
};
export function Stock({ db, pid }: { db: SupabaseClient; pid: string }) {
  const [items, list] = useState<Item[]>([]),
    [editable, allow] = useState(false),
    [code, identify] = useState(""),
    [qty, enter] = useState(""),
    [busy, wait] = useState(false),
    [message, say] = useState("Load stock to see the latest quantities."),
    [pending, retry] = useState<Write | null>(null);
  const selected = items.find((row) => row.sku === code);
  async function request(change?: Write) {
    wait(true);
    let confirmed = false;
    try {
      if (change) {
        retry(change);
        const { data, error } = await db.rpc("akai_stock", change);
        if (error) throw error;
        retry(null);
        if (data.status !== "saved") {
          if (data.status === "full") {
            say("The preview holds up to 100 items.");
            return;
          }
          list([]);
          allow(false);
          say(
            data.status === "conflict"
              ? "Another person changed this item. Reload and review the new quantity before editing."
              : "Save refused. Reload stock to check your access.",
          );
          return;
        }
        confirmed = true;
      }
      const { data, error } = await db.rpc("akai_stock", { pid });
      if (error) throw error;
      identify("");
      enter("");
      list(data.status === "ok" ? data.items : []);
      allow(data.status === "ok" && data.editable);
      say(
        data.status === "paused"
          ? "Stock access is paused."
          : data.status !== "ok"
            ? "Stock access unavailable."
            : confirmed
              ? "Quantity saved."
              : !data.editable
                ? "Read only."
                : data.items.length
                  ? "Choose an item or enter a new code."
                  : "Add the first item.",
      );
    } catch {
      list([]);
      allow(false);
      say(
        confirmed
          ? "Saved. Reload to see the latest stock."
          : change
            ? "Save status unknown. Retry this same request."
            : "Unable to load stock. Check your connection.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <details className="stock">
      <summary>Shared stock preview</summary>
      <p role="status">{message}</p>
      {pending ? (
        <button disabled={busy} onClick={() => request(pending)}>
          Retry same save
        </button>
      ) : (
        <button disabled={busy} onClick={() => request()}>
          Reload stock
        </button>
      )}
      {items.map((row) => (
        <div className="stock-row" key={row.sku}>
          <strong>{row.sku}</strong> <span>{row.quantity} in stock</span>{" "}
          {editable && (
            <button
              disabled={busy}
              aria-label={"Edit " + row.sku}
              onClick={() => {
                identify(row.sku);
                enter(String(row.quantity));
              }}
            >
              Edit
            </button>
          )}
        </div>
      ))}
      {editable && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy && !pending)
              void request({
                pid,
                code,
                amount: Number(qty),
                expected: selected?.version ?? 0,
                op: crypto.randomUUID(),
              });
          }}
        >
          <label>
            Item code
            <input
              required
              disabled={busy}
              maxLength={32}
              pattern="[A-Z0-9][A-Z0-9_\-]{0,31}"
              value={code}
              onChange={(e) => {
                identify(e.target.value.toUpperCase());
                enter("");
              }}
            />
          </label>
          <label>
            New quantity
            <input
              type="number"
              required
              min={0}
              max={99999}
              disabled={busy}
              value={qty}
              onChange={(e) => enter(e.target.value)}
            />
          </label>
          <button disabled={busy}>
            {selected ? "Update quantity" : "Add item"}
          </button>
        </form>
      )}
    </details>
  );
}
