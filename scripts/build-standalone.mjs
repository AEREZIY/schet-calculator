import { readFile, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import postcss from "postcss";
import tailwindcss from "@tailwindcss/postcss";

const result = await build({
  entryPoints: ["src/standalone.jsx"],
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2020",
  write: false,
});

const [template, styles] = await Promise.all([
  readFile("index.template.html", "utf8"),
  readFile("src/styles.css", "utf8"),
]);

for (const marker of ["<!-- STYLES -->", "<!-- REACT_APP -->"]) {
  if (!template.includes(marker)) throw new Error(`index.template.html is missing ${marker}`);
}

const bundle = result.outputFiles[0].text;
const compiledStyles = await postcss([tailwindcss()]).process(styles, { from: "src/styles.css" });
const html = template
  .replace("<!-- STYLES -->", () => compiledStyles.css)
  .replace("<!-- REACT_APP -->", () => bundle);

await writeFile("index.html", html);
