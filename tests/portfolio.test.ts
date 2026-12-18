import { it, expect } from "vitest";
import { generateSource } from "../apps/api/src/generator";
import { layoutSchema } from "@akai/contracts";
import { sharedScope } from "../apps/api/src/quality";
import { createHash } from "node:crypto";
export const sample = {
  portfolio: ["Welcome", "First", "Second", "Student"],
  labels: ["One", "Two", "About"],
  brand: "Portfolio",
  accent: "teal",
  inventory: false,
  notes: ["INTERNAL", "", ""],
};
it("publishes only the approved portfolio copy and reviewed static assets", async () => {
  const { files } = await generateSource(layoutSchema.parse(sample), "sample");
  expect(JSON.stringify(files)).not.toContain("INTERNAL");
  expect(files["app.js"]).not.toContain("localStorage");
  for (const name of ["styles.css", "index.html", "app.js"]) {
    const normalized = files[name].replace(
      /const portfolio=.+;/,
      "const portfolio={};",
    );
    expect(createHash("sha256").update(normalized).digest("hex")).toBe(
      (
        {
          "styles.css":
            "f218c67a9051a28221e9891beb2e6ec9a467c18c9ad9d4a06202726c9b26d889",
          "index.html":
            "4ad34dd53a078e552271f468aa4f799b13add073c3f248c3330dfd66bd3a0c9b",
          "app.js":
            "94492c307af82a6415c91464f41fbd8bfeffdea5bee7890f6df208938647a035",
        } as Record<string, string>
      )[name],
    );
  }
});
it("rejects markup in publishable portfolio fields", () => {
  expect(
    layoutSchema.safeParse({
      ...sample,
      portfolio: ["</script>", "a", "b", "c"],
    }).success,
  ).toBe(false);
});
it("requires a different backend for authenticated inventory", () => {
  expect(sharedScope("Authenticated inventory")).toBe(true);
  expect(sharedScope("Users must sign in")).toBe(true);
});
