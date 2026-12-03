/** Rendu d'un épisode : npx tsx scripts/render.ts --id clariv-001 (après scripts/build_episode.py). */
import path from "node:path";
import fs from "node:fs";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";

const id = process.argv[process.argv.indexOf("--id") + 1];
const ROOT = path.resolve(import.meta.dirname, "..");
const outDir = path.join(ROOT, "out", id);
const inputProps = JSON.parse(fs.readFileSync(path.join(outDir, "props.json"), "utf8"));
const browserExecutable = process.env.REMOTION_BROWSER || null;
const chromiumOptions = { gl: "swangle" as const }; // 3D sans carte graphique (runners GitHub)
const t0 = Date.now();
const serveUrl = await bundle({ entryPoint: path.join(ROOT, "src/index.ts"), publicDir: path.join(ROOT, "public") });
const composition = await selectComposition({ serveUrl, id: "ClarivVideo", inputProps, browserExecutable, chromiumOptions });
let last = -1;
await renderMedia({
  composition, serveUrl, inputProps, browserExecutable, chromiumOptions,
  codec: "h264", audioCodec: "aac", pixelFormat: "yuv420p", crf: 20, gopSize: 60, audioBitrate: "192k", sampleRate: 48000,
  concurrency: Number(process.env.RENDER_CONCURRENCY || 2), timeoutInMilliseconds: 180_000,
  imageFormat: (process.env.IMG_FMT as any) || undefined,
  frameRange: process.env.FRAME_RANGE ? (process.env.FRAME_RANGE.split("-").map(Number) as [number, number]) : null,
  outputLocation: path.join(outDir, process.env.OUT_NAME || "video.mp4"),
  onProgress: ({ progress }) => { const p = Math.floor(progress * 10); if (p !== last) { last = p; console.log(`[render] ${p * 10}% (${((Date.now() - t0) / 1000).toFixed(0)} s)`); } },
});
console.log(`[render] ${id} : ${composition.durationInFrames} images en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
