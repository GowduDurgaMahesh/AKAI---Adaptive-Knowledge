export const validInvite = (token: string) => /^[a-f0-9]{64}$/.test(token);
export function safeReturn(path: string | null) {
  return path &&
    /^\/(activity|projects(\/(new|[a-f0-9-]{36}))?|admin\/members|settings\/(providers|keys|integrations))$/.test(
      path,
    )
    ? path
    : "/projects";
}
export function captureInvite(url: URL) {
  const path = url.pathname.match(/^\/invite\/([a-f0-9]{64})$/);
  const hash = url.pathname === "/invite/accept" ? url.hash.slice(1) : "";
  return path?.[1] ?? (validInvite(hash) ? hash : null);
}
