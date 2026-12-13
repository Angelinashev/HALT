// Збирає розширення в dist/: три точки входу + статичні файли + manifest.
import { build, context } from "esbuild";
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";

const watch = process.argv.includes("--watch");
const pkg = JSON.parse(readFileSync("package.json", "utf8"));

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });
cpSync("public", "dist", { recursive: true });

const manifest = JSON.parse(readFileSync("src/manifest.json", "utf8"));
manifest.version = pkg.version;
writeFileSync("dist/manifest.json", JSON.stringify(manifest, null, 2));

const options = {
  entryPoints: {
    background: "src/entrypoints/background.ts",
    content: "src/entrypoints/content.ts",
    options: "src/entrypoints/options.ts",
  },
  bundle: true,
  format: "iife",
  target: "chrome116",
  outdir: "dist",
  sourcemap: watch ? "inline" : false,
  logLevel: "info",
};

if (watch) {
  const ctx = await context(options);
  await ctx.watch();
} else {
  await build(options);
}
