import { build } from "esbuild";
import { copyFileSync } from "node:fs";
await build({
  entryPoints: ["src/main.tsx"],
  bundle: true,
  minify: true,
  outdir: "dist",
  loader: { ".woff2": "file" },
  legalComments: "external",
});
copyFileSync("src/index.html", "dist/index.html");
copyFileSync("src/mark.svg", "dist/mark.svg");
copyFileSync(
  "node_modules/@fontsource-variable/manrope/LICENSE",
  "dist/Manrope-LICENSE.txt",
);
