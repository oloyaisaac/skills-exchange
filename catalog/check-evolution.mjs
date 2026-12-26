#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { validateCatalogue, validateCatalogueEvolution } from "./lib/validate.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const MANIFEST_PATH = path.join(HERE, "service-catalog.json");

async function loadManifest(filePath) {
  const label = path.relative(ROOT, filePath) || filePath;
  let raw;
  try {
    raw = await readFile(filePath, "utf8");
  } catch (error) {
    throw new Error(`Cannot read ${label}: ${error.message}`);
  }
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(`Invalid JSON in ${label}: ${error.message}`);
  }
}

export async function run(argv = process.argv.slice(2)) {
  if (argv.length > 2) {
    throw new Error("Usage: node catalog/check-evolution.mjs [previous-manifest.json [current-manifest.json]]");
  }

  const [previousArgument, currentArgument] = argv;
  const currentPath = currentArgument ? path.resolve(currentArgument) : MANIFEST_PATH;
  const current = await loadManifest(currentPath);
  const issues = previousArgument
    ? validateCatalogueEvolution(await loadManifest(path.resolve(previousArgument)), current)
    : validateCatalogue(current);

  if (issues.length) {
    const label = path.relative(ROOT, currentPath) || currentPath;
    throw new Error(`${label} is invalid:\n${issues.map((issue) => `- ${issue}`).join("\n")}`);
  }

  const currentLabel = path.relative(ROOT, currentPath) || currentPath;
  const mode = previousArgument ? "valid; evolution is compatible" : "valid";
  console.log(`${currentLabel}: ${mode}`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  run().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
