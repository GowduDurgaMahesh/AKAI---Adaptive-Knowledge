import { prototype } from "../../../packages/core/src/prototype";
import {
  archive,
  digest,
  extension,
  type Layout,
  type Files,
} from "@akai/contracts";
export async function generateSource(
  layout: Layout,
  revision: string,
  output?: string,
) {
  const full = prototype(layout, 0, "normal", revision, true);
  const css = full.match(/<style>([\s\S]*?)<\/style>/)?.[1];
  const js = full.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  if (
    !css ||
    !js ||
    (!layout.portfolio && !js.includes("localStorage.setItem")) ||
    !css.includes("@media")
  )
    throw Error("template");
  const html = full
    .replace(
      /<style>[\s\S]*?<\/style>/,
      '<link rel="stylesheet" href="styles.css">',
    )
    .replace(
      /<script>[\s\S]*?<\/script>/,
      '<script src="app.js" defer></script>',
    )
    .replace(
      "style-src 'unsafe-inline';script-src 'unsafe-inline'",
      "style-src 'self';script-src 'self'",
    )
    .replace(" · Preview", "");
  const files: Files = {
    "index.html": html,
    "app.js": js.replace(" · Preview", ""),
    "styles.css": css,
    "README.md":
      [
        "# Local records",
        "Design revision " + revision,
        "Serve this folder on localhost using python -m http.server 8080 --bind 127.0.0.1 and open http://127.0.0.1:8080.",
        "Add or edit an item and refresh to check persistence. Records belong to this browser, origin and revision. Clearing site data removes them. Use sample data only.",
        "This is a single-browser starter. Shared storage, authentication, deployment and production checks are not included.",
        ...(output
          ? [
              "Files in extras are untrusted model output. Review separately before use. The app never imports them.",
            ]
          : []),
      ].join("\n\n") + "\n",
  };
  if (layout.portfolio)
    files["README.md"] =
      "# Static portfolio\n\nRevision " +
      revision +
      "\n\nRun python -m http.server 8080 --bind 127.0.0.1 in this directory. Open http://127.0.0.1:8080 and test Work, About, project notes and Back to top. Only the three web assets are served by AKAI. No visitor accounts or persistence. Review all public copy before publishing.\n";
  if (output !== undefined) {
    const extra = extension.parse(JSON.parse(output));
    files[extra.path] = extra.content + "\n";
  }
  if (
    !html.includes('src="app.js"') ||
    !html.includes('href="styles.css"') ||
    Object.values(files).some((s) => !s.trim())
  )
    throw Error("incomplete");
  const checks = [
    "Allowed filenames and nonempty content",
    "HTML references match both assets",
    layout.portfolio
      ? "Responsive static portfolio with internal navigation"
      : "Responsive rule and storage handler present",
  ];
  if (output !== undefined)
    checks.push("Extra file isolated from the entry point. Not executed.");
  return {
    files,
    sha256: await digest(archive(files)),
    checks,
    manualOnly: output !== undefined,
  };
}
