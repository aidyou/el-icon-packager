#!/usr/bin/env node
// Builds data/icons.json from the published icon packages.
//
// Usage:
//   node scripts/build-data.mjs <phosphor-core> <lucide-static> <iconoir>
//
// Each argument points at the extracted npm package directory. Phosphor uses
// only assets/regular so the packager stays on the standard weight.

import { copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [phosphorDir, lucideDir, iconoirDir] = process.argv.slice(2).map((value) => resolve(value));

if (!phosphorDir || !lucideDir || !iconoirDir) {
  console.error(
    "usage: node scripts/build-data.mjs <phosphor-core> <lucide-static> <iconoir>",
  );
  process.exit(1);
}

const root = fileURLToPath(new URL("..", import.meta.url));
const licenseDir = join(root, "data", "licenses");

async function mapLimit(items, limit, mapper) {
  const out = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      out[index] = await mapper(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: limit }, worker));
  return out;
}

async function readSvgs(directory, filter = () => true) {
  const files = (await readdir(directory))
    .filter((file) => file.endsWith(".svg") && filter(file))
    .sort();
  const entries = await mapLimit(files, 64, async (file) => {
    const name = basename(file, ".svg");
    const svg = (await readFile(join(directory, file), "utf8")).trim();
    return [name, svg];
  });
  return new Map(entries);
}

function metadataFor(name, metadata) {
  const entry = metadata.get(name);
  const categories = entry?.categories ?? [];
  return {
    category: categories[0] ?? "General",
    tags: [...new Set([...categories, ...(entry?.tags ?? [])])],
  };
}

const phosphor = await import(pathToFileURL(join(phosphorDir, "dist", "index.mjs")));
const phosphorMetadata = new Map(phosphor.icons.map((icon) => [icon.name, icon]));
const phosphorSvgs = await readSvgs(join(phosphorDir, "assets", "regular"));
const phosphorIcons = [...phosphorSvgs].map(([name, svg]) => ({
  name,
  ...metadataFor(name, phosphorMetadata),
  svg,
}));

const lucideTags = JSON.parse(await readFile(join(lucideDir, "tags.json"), "utf8"));
const lucideSvgs = await readSvgs(join(lucideDir, "icons"));
const lucideIcons = [...lucideSvgs].map(([name, svg]) => ({
  name,
  category: "General",
  tags: lucideTags[name] ?? [],
  svg,
}));

const iconoirSvgs = await readSvgs(join(iconoirDir, "icons", "regular"));
const iconoirIcons = [...iconoirSvgs].map(([name, svg]) => ({
  name,
  category: "General",
  tags: [],
  svg,
}));

async function licenseText(path) {
  return (await readFile(path, "utf8")).trim();
}

async function packageVersion(directory) {
  return JSON.parse(await readFile(join(directory, "package.json"), "utf8")).version;
}

const sets = [
  {
    id: "phosphor",
    label: "Phosphor",
    style: "Regular",
    version: await packageVersion(phosphorDir),
    packageName: "@phosphor-icons/core",
    license: "MIT",
    homepage: "https://phosphoricons.com",
    licenseText: await licenseText(join(phosphorDir, "LICENSE")),
    icons: phosphorIcons,
  },
  {
    id: "lucide",
    label: "Lucide",
    style: "Outline",
    version: await packageVersion(lucideDir),
    packageName: "lucide-static",
    license: "ISC",
    homepage: "https://lucide.dev",
    licenseText: await licenseText(join(lucideDir, "LICENSE")),
    icons: lucideIcons,
  },
  {
    id: "iconoir",
    label: "Iconoir",
    style: "Regular",
    version: await packageVersion(iconoirDir),
    packageName: "iconoir",
    license: "MIT",
    homepage: "https://iconoir.com",
    licenseText: await licenseText(join(iconoirDir, "LICENSE")),
    icons: iconoirIcons,
  },
];

for (const set of sets) {
  if (set.icons.length === 0) {
    throw new Error(`no icons found for ${set.label}`);
  }
  if (new Set(set.icons.map((icon) => icon.name)).size !== set.icons.length) {
    throw new Error(`duplicate icon names in ${set.label}`);
  }
  for (const icon of set.icons) {
    if (!icon.svg.includes("<svg") || !icon.svg.endsWith("</svg>")) {
      throw new Error(`${set.id}/${icon.name} is not a complete SVG`);
    }
    if (/<script\b|<foreignObject\b|<style\b|@import|\son[a-z]+\s*=/i.test(icon.svg)) {
      throw new Error(`${set.id}/${icon.name} contains active SVG content`);
    }
  }
}

await mkdir(join(root, "data"), { recursive: true });
await mkdir(licenseDir, { recursive: true });
await writeFile(
  join(root, "data", "icons.json"),
  JSON.stringify({ version: 1, sets }),
  "utf8",
);

for (const set of sets) {
  const source = {
    phosphor: join(phosphorDir, "LICENSE"),
    lucide: join(lucideDir, "LICENSE"),
    iconoir: join(iconoirDir, "LICENSE"),
  }[set.id];
  await copyFile(source, join(licenseDir, `${set.id}-LICENSE.txt`));
}

for (const set of sets) {
  console.log(`${set.label} ${set.style}: ${set.icons.length} icons`);
}
console.log(`wrote ${join(root, "data", "icons.json")}`);
