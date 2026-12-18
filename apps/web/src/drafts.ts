import type { Brief } from "@akai/contracts";
export type Drafts = {
  brief?: { version: number; value: Brief };
  doc?: { base: string | null; index: number; body: string };
};
const cache = new Map<string, Drafts>();
export function draftFor(id: string) {
  if (!cache.has(id)) cache.set(id, {});
  return cache.get(id)!;
}
let current = "";
export function retainDrafts(user: string, projects: string[]) {
  if (current !== user) cache.clear();
  current = user;
  for (const id of cache.keys()) if (!projects.includes(id)) cache.delete(id);
}
export const hasDrafts = () =>
  [...cache.values()].some((x) => x.doc || x.brief);
export function warnOnExit(event: BeforeUnloadEvent) {
  if (hasDrafts()) {
    event.preventDefault();
    event.returnValue = true;
  }
}
