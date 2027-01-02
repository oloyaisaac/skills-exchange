import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const output = resolve("dist");
const forbiddenMarkers = [
  "worker••••1042",
  "worker••••2871",
  "worker••••6104",
  "training••••2871",
  "training••••9317",
  "DSP-261124-22A",
  "DSP-261123-71K",
  "SUP-261124-2HF",
  "SUP-261124-7QK",
  "demo.operator@example.invalid",
  "fonts.googleapis.com",
  "fonts.gstatic.com",
];

function walk(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const assets = walk(output);
const jsAssets = assets.filter((path) => path.endsWith(".js"));
if (jsAssets.length === 0) {
  throw new Error(`No JavaScript production assets found under ${output}`);
}

const findings = [];
for (const path of assets) {
  const content = readFileSync(path, "utf8");
  for (const marker of forbiddenMarkers) {
    if (content.includes(marker)) findings.push(`${path}: ${marker}`);
  }
}

if (findings.length > 0) {
  console.error("Local demo fixtures must not be present in production assets:");
  for (const finding of findings) console.error(`- ${finding}`);
  process.exitCode = 1;
} else {
  console.log(`Production artifact privacy check passed (${assets.length} assets scanned).`);
}
