[简体中文](README.zh.md) | [English](README.md)

# Icon Packager

A standalone static site for browsing, favoriting, and packaging Phosphor /
Lucide / Iconoir SVGs, producing output that [gpui-el](https://github.com/aidyou/gpui-el)'s
`register_icon_pack` can consume directly.

Live site: <https://aidyou.github.io/el-icon-packager/>

**The hosted catalog is a pinned snapshot.** Phosphor currently uses only the
standard `Regular` weight; other Phosphor weights (Thin/Light/Bold/Fill/Duotone,
and so on) and newer upstream versions are not fetched automatically. To use
them, rebuild the data locally or generate an `icons.rs` from your own SVGs; see
[Changing weights, versions, or icon sets](#changing-weights-versions-or-icon-sets).
Lucide and Iconoir are additional collections.

## Current data versions

| Collection | Upstream package | Version | License | Icons |
| --- | --- | --- | --- | --- |
| Phosphor Regular | `@phosphor-icons/core` | 2.1.1 | MIT | 1512 |
| Lucide Outline | `lucide-static` | 1.89.0 | ISC | 2506 |
| Iconoir Regular | `iconoir` | 7.12.2 | MIT | 1383 |

Versions are shown in the page header, the collection selector, and the footer,
and are written into the exported `README.md`, `icons.rs`, and ZIP file names.
Regenerate the data after upgrading an upstream package. If a host app uses its
own icon font (`register_icon_font_pack`), it should document the font file
version in its own docs; this packager only handles the upstream SVG collections
listed above.

## Use online or run locally

Open <https://aidyou.github.io/el-icon-packager/> for the hosted site; no
installation is required. Favorites and the language choice stay in the
browser's `localStorage`.

To use your own copy or work offline, download or clone the repository and
serve this directory over HTTP:

```sh
git clone https://github.com/aidyou/el-icon-packager.git
cd el-icon-packager
python3 -m http.server 4173 --bind 127.0.0.1
# Serving HTTP on 127.0.0.1 port 4173 (http://127.0.0.1:4173/)
# Open http://127.0.0.1:4173/ in the browser
```

The static site reads `data/icons.json` via `fetch`, so it must be opened over
HTTP; opening `index.html` directly will not work. You can also use
`npm run serve` (already passes `--bind 127.0.0.1`) or `npx serve .`. Do not use
a `0.0.0.0` address; it is not a browser-accessible local address.

The exported ZIP is the same whether you use the hosted site or a local copy.

## Features

- Search by name, category, and tags; filter by collection and category.
- Automatic Simplified Chinese or English selection based on the browser
  language (English fallback); manual switch in the top right, with the choice
  persisted in `localStorage`.
- A `Download the latest ...` link next to each collection title opens the
  matching upstream font site; the footer version is clickable too.
- Star favorites, persisted in `localStorage` and kept per collection.
- Hover an icon to reveal a copy button; clicking it copies the icon name.
- `Batch add` accepts comma-, semicolon-, tab-, or newline-separated names and
  favorites every matching icon; unmatched names are listed.
- `Only favorites` shows only the current collection's favorited icons.
- `Select all` batch-selects the current filter results; `Deselect all` clears
  the current collection's favorites.
- `Export TSV` exports the full list of the current collection:
  `name<TAB>category<TAB>tags`, with a header row, sorted by name; `tags` are
  comma-separated and column names stay English for script processing. This
  differs from the `icons.tsv` inside the ZIP (`name<TAB>category<TAB>svg`,
  no header).
- `Export ZIP` exports the current collection's favorites (collections are never
  merged, to avoid same-name icon conflicts), containing:
  - `icons/<name>.svg`: one SVG per icon.
  - `icons.tsv`: one `name<TAB>category<TAB>svg` row per icon (no header).
  - `icons.rs`: a static table ready for `register_icon_pack`.
  - `README.md`: collection version, license, and usage.
  - `LICENSE`: the full upstream license.

The exported `icons.rs` looks like:

```rust
pub static ICONS: &[(&str, &[u8])] = &[
    ("acorn", include_bytes!("icons/acorn.svg")),
];
```

The same usage is shown at the bottom of the page; keep `icons/` next to
`icons.rs`:

```rust
mod icons;
use icons::ICONS;
use gpui_el::{IconPack, register_icon_pack};

register_icon_pack(ICONS)?;
IconPack::Custom.set(cx);
let icon = gpui_el::el_icon("acorn");
```

## Regenerating the data

Generate `data/icons.json` from the npm packages (unpack them first):

```sh
npm pack @phosphor-icons/core lucide-static iconoir

mkdir -p /tmp/gpui-el-icon-packages/phosphor \
  /tmp/gpui-el-icon-packages/lucide \
  /tmp/gpui-el-icon-packages/iconoir
tar xzf phosphor-icons-core-2.1.1.tgz -C /tmp/gpui-el-icon-packages/phosphor
tar xzf lucide-static-1.89.0.tgz -C /tmp/gpui-el-icon-packages/lucide
tar xzf iconoir-7.12.2.tgz -C /tmp/gpui-el-icon-packages/iconoir

node scripts/build-data.mjs \
  /tmp/gpui-el-icon-packages/phosphor/package \
  /tmp/gpui-el-icon-packages/lucide/package \
  /tmp/gpui-el-icon-packages/iconoir/package
```

The script only reads `phosphor/assets/regular` and asserts that every SVG is
complete and that names are unique within a collection. Licenses are copied to
`data/licenses/`.

## Changing weights, versions, or icon sets

The hosted site serves the generated `data/icons.json`; it does not query npm or
the icon projects at runtime. Changing the data means running your own copy.

### A different Phosphor weight

`scripts/build-data.mjs` currently reads `phosphor/assets/regular` and labels
the set `Regular`. To use Bold, for example:

1. Download and extract `@phosphor-icons/core` as described above.
2. In `scripts/build-data.mjs`, change `join(phosphorDir, "assets", "regular")`
   to `join(phosphorDir, "assets", "bold")`, and change the Phosphor set's
   `style: "Regular"` to `style: "Bold"`.
3. Run `node scripts/build-data.mjs ...` with the three extracted package
   directories.
4. Update the strict assertions in `scripts/check.mjs` (it expects the bundled
   Phosphor set to be `Regular`, version `2.1.1`, with 1512 icons), or remove
   those assertions in a private fork. Then run `node scripts/check.mjs` and
   serve the site.

To keep multiple weights in one catalog, duplicate the Phosphor set block with
a unique `id` (for example `phosphor-bold`), a distinct label and the matching
`assets/<weight>` directory. The UI renders every entry in `data.sets`.

### Newer upstream versions

Use the version you want when packing the npm package, for example:

```sh
npm pack @phosphor-icons/core@latest lucide-static@latest iconoir@latest
```

Adjust the `tar xzf` file names to the downloaded versions, then rerun
`node scripts/build-data.mjs ...`. The version shown in the page and written to
the export comes from each package's `package.json`. If an upstream package
changes its internal directory layout, update the corresponding path in
`scripts/build-data.mjs`; the script rejects incomplete or active SVG content.

### Another icon library

For gpui-el, you do not need to modify this site. Any directory of complete SVGs
can become a custom pack. Put the SVGs in `icons/`, then generate `icons.rs`
from (for example) `src/`:

```sh
cd src
{
  printf 'pub static ICONS: &[(&str, &[u8])] = &[\n'
  for svg in icons/*.svg; do
    name="${svg##*/}"
    name="${name%.svg}"
    printf '    ("%s", include_bytes!("icons/%s.svg")),\n' "$name" "$name"
  done
  printf '];\n'
} > icons.rs
```

Register the generated table with gpui-el:

```rust
mod icons;
use gpui_el::{IconPack, register_icon_pack};

register_icon_pack(icons::ICONS)?;
IconPack::Custom.set(cx);
let icon = gpui_el::el_icon("my-icon");
```

This path works for other Phosphor weights, newer versions, or any other SVG
library. Check the upstream license and keep its notice with the SVGs.

To browse the new library in this site, add another entry to `data/icons.json`
or extend `scripts/build-data.mjs`. Every set needs `id`, `label`, `style`,
`version`, `packageName`, `license`, `homepage`, `licenseText`, and `icons`;
each icon needs `name`, `category`, `tags` and `svg`. The front end renders
`data.sets` dynamically, so no UI change is required for another set. Keep names
unique within a set and avoid active SVG content (`<script>`, `<foreignObject>`,
`<style>`, `@import`, and `on*=` handlers), matching the validation in the build
script.

## Checks

```sh
node scripts/check.mjs
```

The checks cover: the Phosphor collection being present and `Regular`, correct
versions, every SVG being complete, search and favorite filtering, batch name
normalization and matching, the list TSV (`name/category/tags` header and row
counts), consistent i18n entry keys across Chinese and English, language
detection, TSV/Rust/README generation, and ZIP headers, central directory, and
every entry's content.

## Deployment

The site has no build step; the `icon-packager/` directory itself is the
publishable directory.

- **Cloudflare Pages**: leave the build command empty and set the build output
  directory to `icon-packager`.
- **GitHub Pages**: the repository includes `.github/workflows/pages.yml`.
  In GitHub, open **Settings → Pages → Build and deployment** and set
  **Source** to **GitHub Actions**. Pushes to `main`, or a manual workflow run,
  then deploy to <https://aidyou.github.io/el-icon-packager/>. The workflow runs
  `node scripts/check.mjs`, stages only the static site files, and publishes the
  Pages artifact. The site uses relative URLs, so it works under the
  `/el-icon-packager/` project path.

## License and sources

- Phosphor Icons — MIT — <https://phosphoricons.com>
- Lucide — ISC — <https://lucide.dev>
- Iconoir — MIT — <https://iconoir.com>

Full license texts live in `data/licenses/`, and every exported ZIP carries the
current collection's `LICENSE`.
