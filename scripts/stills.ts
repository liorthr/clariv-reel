import path from "node:path";
import fs from "node:fs";
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
/** Aperçu rapide (images clés) : npx tsx scripts/stills.ts clariv-001 2,15,26 [préfixe] -> out/<id>/<préfixe>-<t>.png */
const ROOT = path.resolve(import.meta.dirname, "..");
const id = process.argv[2]; const times = process.argv[3].split(",").map(Number); const tag = process.argv[4] || "s";
const inputProps = JSON.parse(fs.readFileSync(path.join(ROOT, "out", id, "props.json"), "utf8"));
const browserExecutable = process.env.REMOTION_BROWSER || null;
const chromiumOptions = { gl: "swangle" as const };
const serveUrl = await bundle({ entryPoint: path.join(ROOT, "src/index.ts"), publicDir: path.join(ROOT, "public") });
const composition = await selectComposition({ serveUrl, id: "ClarivVideo", inputProps, browserExecutable, chromiumOptions });
for (const t of times) {
  const t0 = Date.now();
  await renderStill({ composition, serveUrl, inputProps, browserExecutable, chromiumOptions, frame: Math.round(t * 30), output: path.join(ROOT, "out", id, `${tag}-${t}.${process.env.FMT || "png"}`), imageFormat: (process.env.FMT || "png") as any, scale: 0.5 });
  console.log(`still ${t}s en ${Date.now() - t0} ms`);
}
