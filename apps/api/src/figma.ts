import type { Layout } from "@akai/contracts";
type NodeInfo = {
  type: string;
  name: string;
  children?: NodeInfo[];
  characters?: string;
  locked?: boolean;
  visible?: boolean;
  absoluteBoundingBox?: { width: number };
};
function editable(node: NodeInfo, label: string): boolean {
  if (node.locked || node.visible === false) return false;
  return (
    (node.type === "TEXT" && node.characters === label) ||
    !!node.children?.some((child) => editable(child, label))
  );
}
export async function verifyFile(
  file: string,
  token: string,
  url: string,
  ids: string,
  revision: string,
  layout: Layout,
  send: typeof fetch = fetch,
) {
  const link = new URL(url),
    nodes = ids.split(",");
  if (
    !/^[a-zA-Z0-9]+$/.test(file) ||
    link.origin !== "https://www.figma.com" ||
    link.username ||
    link.password ||
    link.pathname.split("/")[1] !== "design" ||
    link.pathname.split("/")[2] !== file ||
    link.searchParams.get("node-id")?.replace("-", ":") !== nodes[0] ||
    new Set(nodes).size !== 6 ||
    !token
  )
    throw Error();
  const response = await send(
    "https://api.figma.com/v1/files/" +
      file +
      "/nodes?ids=" +
      encodeURIComponent(ids),
    {
      headers: { "X-Figma-Token": token },
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    },
  );
  if (!response.ok) throw Error();
  const data = (await response.json()) as {
    version: string;
    nodes: Record<string, { document: NodeInfo }>;
  };
  if (!data.version) throw Error();
  nodes.forEach((id, i) => {
    const n = data.nodes[id]?.document;
    if (
      n?.type !== "FRAME" ||
      n.name !==
        "AKAI " +
          revision +
          " / " +
          (i < 3 ? "Desktop" : "Phone") +
          " / " +
          ((i % 3) + 1) ||
      n.absoluteBoundingBox?.width !== (i < 3 ? 1040 : 390) ||
      !editable(n, layout.brand) ||
      !editable(n, layout.labels[i % 3])
    )
      throw Error();
  });
  return {
    version: data.version,
    link:
      "https://www.figma.com/design/" +
      file +
      "?node-id=" +
      nodes[0].replace(":", "-"),
    ids,
  };
}
