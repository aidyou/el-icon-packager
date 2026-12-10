#!/usr/bin/env node
// Validates the generated catalog and the bundle writer without a browser.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildBundle,
  categoryOptions,
  filterIcons,
  listFileName,
  matchBatchNames,
  normalizeName,
  parseBatchNames,
  renderListTsv,
  renderReadme,
  renderRust,
  renderTsv,
  setById,
} from "../lib.js";
import { STRINGS, detectLanguage, translate } from "../i18n.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const data = JSON.parse(await readFile(join(root, "data", "icons.json"), "utf8"));

assert.equal(data.version, 1);
assert.equal(data.sets.length, 3);

const phosphor = setById(data, "phosphor");
assert.ok(phosphor, "Phosphor must be present");
assert.equal(phosphor.label, "Phosphor");
assert.equal(phosphor.style, "Regular", "only Phosphor Regular is bundled");
assert.equal(phosphor.version, "2.1.1");
assert.equal(phosphor.packageName, "@phosphor-icons/core");
assert.equal(phosphor.icons.length, 1512);
assert.equal(data.sets[0].id, "phosphor", "Phosphor is the primary set");

for (const set of data.sets) {
  assert.ok(set.version, `${set.id} needs a package version`);
  assert.ok(set.packageName, `${set.id} needs a package name`);
  assert.ok(set.license, `${set.id} needs a license`);
  assert.ok(set.homepage, `${set.id} needs a homepage`);
  assert.ok(set.licenseText.length > 0, `${set.id} needs license text`);
  assert.equal(new Set(set.icons.map((icon) => icon.name)).size, set.icons.length);
  for (const icon of set.icons) {
    assert.ok(icon.name.length > 0, `${set.id} has an empty name`);
    assert.ok(icon.category.length > 0, `${set.id}/${icon.name} has no category`);
    assert.ok(Array.isArray(icon.tags), `${set.id}/${icon.name} tags must be an array`);
    assert.ok(icon.svg.includes("<svg"), `${set.id}/${icon.name} is not an SVG`);
    assert.ok(icon.svg.endsWith("</svg>"), `${set.id}/${icon.name} is truncated`);
    assert.ok(
      !/<script\b|<foreignObject\b|<style\b|@import|\son[a-z]+\s*=/i.test(icon.svg),
      `${set.id}/${icon.name} contains active SVG content`,
    );
  }
  assert.ok(categoryOptions(set).includes("All categories"));
}

const arrows = filterIcons(phosphor, { query: "arrow" });
assert.ok(arrows.length > 0, "search should find arrow icons");
assert.ok(
  filterIcons(phosphor, { category: "arrows" }).every((icon) => icon.category === "arrows"),
);
const favoriteNames = new Set(arrows.slice(0, 3).map((icon) => icon.name));
const favoriteResults = filterIcons(phosphor, {
  favorites: favoriteNames,
  favoritesOnly: true,
});
assert.deepEqual(
  favoriteResults.map((icon) => icon.name).sort(),
  [...favoriteNames].sort(),
);

assert.equal(normalizeName("ArrowDown"), "arrow-down");
assert.equal(normalizeName("arrow_down"), "arrow-down");
assert.deepEqual(
  parseBatchNames("acorn, address-book\nairplane-in-flight; Acorn；ArrowDown"),
  ["acorn", "address-book", "airplane-in-flight", "arrow-down"],
);
const batch = matchBatchNames(
  parseBatchNames("acorn, ArrowDown, not-an-icon, address-book"),
  phosphor.icons,
);
assert.deepEqual(
  batch.matched.map((icon) => icon.name),
  ["acorn", "arrow-down", "address-book"],
);
assert.deepEqual(batch.missing, ["not-an-icon"]);

assert.deepEqual(
  Object.keys(STRINGS.en).sort(),
  Object.keys(STRINGS["zh-Hans"]).sort(),
  "both languages need the same keys",
);
assert.equal(detectLanguage("zh-CN"), "zh-Hans");
assert.equal(detectLanguage("zh-Hans"), "zh-Hans");
assert.equal(detectLanguage("en-US"), "en");
assert.equal(detectLanguage(""), "en");
assert.equal(translate("zh-Hans", "selectAll"), "全选");
assert.equal(translate("en", "selectAll"), "Select all");
assert.equal(translate("zh-Hans", "resultCount", "2", "10"), "2 / 10 个图标");
assert.equal(translate("en", "resultCount", "2", "10"), "2 of 10 icons");

const sample = phosphor.icons.slice(0, 3);
const tsv = renderTsv(sample);
const tsvRows = tsv.trimEnd().split("\n");
assert.equal(tsvRows.length, sample.length);
for (const row of tsvRows) {
  assert.equal(row.split("\t").length, 3, "TSV rows must have three cells");
}

const list = renderListTsv(phosphor);
const listRows = list.trimEnd().split("\n");
assert.equal(listRows[0], "name\tcategory\ttags");
assert.equal(listRows.length, phosphor.icons.length + 1);
const acornRow = listRows.find((row) => row.startsWith("acorn\t"));
assert.ok(acornRow);
assert.equal(acornRow.split("\t").length, 3);
assert.ok(acornRow.startsWith("acorn\tfinances\t"));
assert.ok(acornRow.length > "acorn\tfinances\t".length);
assert.equal(listFileName(phosphor), "phosphor-regular-v2.1.1-list.tsv");
assert.equal(renderListTsv({ ...phosphor, icons: [] }), "name\tcategory\ttags\n");

const rustSource = renderRust(phosphor, sample);
assert.ok(rustSource.includes("Phosphor Regular v2.1.1"));
for (const icon of sample) {
  assert.ok(rustSource.includes(`("${icon.name}", include_bytes!("icons/${icon.name}.svg"))`));
}

const readme = renderReadme(phosphor, sample);
assert.ok(readme.includes("Package: @phosphor-icons/core v2.1.1"));
assert.ok(readme.includes("mod icons;"));
assert.ok(readme.includes("register_icon_pack(ICONS)?;"));
assert.ok(readme.includes(phosphor.licenseText));

const bundle = buildBundle(phosphor, sample);
assert.equal(bundle.fileName, "phosphor-regular-v2.1.1-3-icons.zip");
assert.equal(
  new TextDecoder().decode(bundle.bytes.subarray(0, 4)),
  "PK\u0003\u0004",
  "ZIP local header",
);

function readZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  let eocd = -1;
  for (let offset = bytes.length - 22; offset >= 0; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      eocd = offset;
      break;
    }
  }
  assert.notEqual(eocd, -1, "ZIP end-of-central-directory record");
  const count = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  const entries = new Map();
  for (let index = 0; index < count; index += 1) {
    assert.equal(view.getUint32(offset, true), 0x02014b50, "central directory header");
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const size = view.getUint32(offset + 24, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    assert.equal(view.getUint32(localOffset, true), 0x04034b50, "local header");
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    entries.set(name, decoder.decode(bytes.subarray(dataOffset, dataOffset + size)));
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

const entries = readZip(bundle.bytes);
assert.deepEqual(
  [...entries.keys()].sort(),
  [
    "LICENSE",
    "README.md",
    "icons.rs",
    "icons.tsv",
    ...sample.map((icon) => `icons/${icon.name}.svg`),
  ].sort(),
);
assert.ok(entries.get("icons.rs").includes("Phosphor Regular v2.1.1"));
assert.ok(entries.get("README.md").includes("Package: @phosphor-icons/core v2.1.1"));
assert.equal(entries.get("icons.tsv").trimEnd().split("\n").length, sample.length);
for (const icon of sample) {
  assert.equal(entries.get(`icons/${icon.name}.svg`), `${icon.svg}\n`);
}

console.log(`ok: ${data.sets.map((set) => `${set.label} v${set.version} (${set.icons.length})`).join(", ")}`);
console.log("ok: search, favorites, TSV, Rust, README, ZIP");
