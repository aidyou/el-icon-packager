[简体中文](README.zh.md) | [English](README.md)

# Icon Packager

用于浏览、收藏并打包 Phosphor / Lucide / Iconoir SVG 的独立静态站点，输出可直接供
[gpui-el](https://github.com/aidyou/gpui-el) 的 `register_icon_pack` 使用。

在线使用：<https://aidyou.github.io/el-icon-packager/>

**在线站点使用固定的数据快照。** Phosphor 目前只包含标准版 `Regular`；其他字重
（Thin/Light/Bold/Fill/Duotone 等）和更新版本不会在运行时自动获取。需要使用它们时，
请在本地重新生成数据，或直接从自己的 SVG 生成 `icons.rs`；见
[更换字重、版本或图标库](#更换字重版本或图标库)。Lucide 与 Iconoir 作为附加集合提供。

## 当前数据版本

| 集合 | 上游包 | 版本 | 许可 | 图标数 |
| --- | --- | --- | --- | --- |
| Phosphor Regular | `@phosphor-icons/core` | 2.1.1 | MIT | 1512 |
| Lucide Outline | `lucide-static` | 1.89.0 | ISC | 2506 |
| Iconoir Regular | `iconoir` | 7.12.2 | MIT | 1383 |

版本会显示在页面顶部、集合选择器、页脚，并写入导出的 `README.md`、`icons.rs`
和 ZIP 文件名。升级上游包后重新生成数据即可。如果宿主使用自研图标字体
（`register_icon_font_pack`），也建议在宿主文档中标注字体文件版本；本打包站
只处理上述上游 SVG 集合。

## 在线使用或本地运行

直接打开 <https://aidyou.github.io/el-icon-packager/> 即可在线使用，无需安装；
收藏和语言选择保存在浏览器的 `localStorage`。

如果想使用自己的副本或离线运行，可以下载或克隆仓库，并通过 HTTP 启动这个目录：

```sh
git clone https://github.com/aidyou/el-icon-packager.git
cd el-icon-packager
python3 -m http.server 4173 --bind 127.0.0.1
# Serving HTTP on 127.0.0.1 port 4173 (http://127.0.0.1:4173/)
# 浏览器打开 http://127.0.0.1:4173/
```

静态站点通过 `fetch` 读取 `data/icons.json`，必须通过 HTTP 打开；直接双击
`index.html` 不会工作。也可以用 `npm run serve`（已带上 `--bind 127.0.0.1`）或
`npx serve .`。不要使用 `0.0.0.0` 形式的地址，它不是浏览器可访问的本机地址。

无论使用在线站点还是本地副本，导出的 ZIP 内容一致。

## 功能

- 搜索名称、分类和标签；按集合/分类过滤。
- 自动按浏览器语言选择简体中文或英文（英文回退）；右上角可手动切换，选择会保存到
  `localStorage`。
- 集合标题旁的 `Download the latest ...` 链接打开对应上游字体网站；页脚版本也可点击。
- 星标收藏，收藏状态保存在 `localStorage`，按集合区分。
- 鼠标悬停图标时显示复制按钮，点击即可复制图标名称。
- `Batch add` 粘贴逗号、分号、制表符或换行分隔的名称，自动收藏匹配图标；未匹配名称会列出。
- `Only favorites` 只显示当前集合已收藏的图标。
- `Select all` 批量选中当前过滤结果；`Deselect all` 清空当前集合收藏。
- `Export TSV` 导出当前集合全部图标的列表：`name<TAB>category<TAB>tags`，带表头、
  按名称排序；`tags` 用逗号分隔，列名保持英文以便脚本处理。它与 ZIP 内的
  `icons.tsv`（`name<TAB>category<TAB>svg`，无表头）用途不同。
- `Export ZIP` 导出当前集合的收藏（不同集合不合并，避免同名图标冲突），包含：
  - `icons/<name>.svg`：逐个 SVG。
  - `icons.tsv`：每行 `name<TAB>category<TAB>svg`（无表头）。
  - `icons.rs`：可直接被 `register_icon_pack` 使用的静态表。
  - `README.md`：集合版本、许可、用法。
  - `LICENSE`：上游许可证全文。

导出的 `icons.rs` 形如：

```rust
pub static ICONS: &[(&str, &[u8])] = &[
    ("acorn", include_bytes!("icons/acorn.svg")),
];
```

页面尾部也会显示同样的用法；保持 `icons/` 与 `icons.rs` 同级：

```rust
mod icons;
use icons::ICONS;
use gpui_el::{IconPack, register_icon_pack};

register_icon_pack(ICONS)?;
IconPack::Custom.set(cx);
let icon = gpui_el::el_icon("acorn");
```

## 重新生成数据

从 npm 包目录生成 `data/icons.json`（目录需先解包）：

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

脚本只读取 `phosphor/assets/regular`，并断言每个 SVG 完整、集合内名称唯一。
许可证会复制到 `data/licenses/`。

## 更换字重、版本或图标库

在线站点直接提供生成好的 `data/icons.json`，不会在运行时查询 npm 或图标项目。
要修改数据，需要运行自己的副本。

### 使用不同的 Phosphor 字重

`scripts/build-data.mjs` 目前读取 `phosphor/assets/regular`，并把集合标为
`Regular`。例如改用 Bold：

1. 按上面的步骤下载并解包 `@phosphor-icons/core`。
2. 在 `scripts/build-data.mjs` 中把
   `join(phosphorDir, "assets", "regular")` 改成
   `join(phosphorDir, "assets", "bold")`，并把 Phosphor 集合的
   `style: "Regular"` 改成 `style: "Bold"`。
3. 用三个解包目录重新运行 `node scripts/build-data.mjs ...`。
4. 更新 `scripts/check.mjs` 中的严格断言（它期望内置 Phosphor 为
   `Regular`、版本 `2.1.1`、1512 个图标）；如果是私有分支，也可以移除这些
   断言。然后运行 `node scripts/check.mjs` 并启动站点。

如果要在同一个站点保留多个字重，可以复制 Phosphor 集合配置，使用唯一的 `id`
（例如 `phosphor-bold`）、不同的 label，并指向对应的 `assets/<weight>` 目录。
前端会渲染 `data.sets` 中的所有集合。

### 使用更新的上游版本

打包时指定需要的版本，例如：

```sh
npm pack @phosphor-icons/core@latest lucide-static@latest iconoir@latest
```

按实际下载的文件名调整 `tar xzf` 命令，然后重新运行
`node scripts/build-data.mjs ...`。页面和导出文件中的版本来自各包的
`package.json`。如果上游改了内部目录结构，需要同步修改
`scripts/build-data.mjs` 中对应的路径；脚本会拒绝不完整或包含活动内容的 SVG。

### 使用其他图标库

使用 gpui-el 时不必修改本网站。任何包含完整 SVG 的目录都可以作为自定义图标包。
把 SVG 放到 `icons/`，然后在例如 `src/` 目录中生成 `icons.rs`：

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

注册生成的表：

```rust
mod icons;
use gpui_el::{IconPack, register_icon_pack};

register_icon_pack(icons::ICONS)?;
IconPack::Custom.set(cx);
let icon = gpui_el::el_icon("my-icon");
```

这条路径适用于其他 Phosphor 字重、更新版本或任何其他 SVG 图标库。请核对上游许可证，
并保留其许可声明。

如果希望在本站点中浏览新的图标库，可以往 `data/icons.json` 添加一个集合，或扩展
`scripts/build-data.mjs`。每个集合需要 `id`、`label`、`style`、`version`、
`packageName`、`license`、`homepage`、`licenseText` 和 `icons`；每个图标需要
`name`、`category`、`tags` 和 `svg`。前端会动态渲染 `data.sets`，因此新增集合
不需要改 UI。集合内名称必须唯一，并避免活动 SVG 内容（`<script>`、
`<foreignObject>`、`<style>`、`@import` 和 `on*=` 处理器），与构建脚本的校验保持一致。

## 检查

```sh
node scripts/check.mjs
```

检查项包括：Phosphor 集合存在且为 `Regular`、版本正确、每个 SVG 完整、搜索/收藏
过滤、批量名称规范化与匹配、列表 TSV（`name/category/tags` 表头与行数）、中英文
词条键一致、语言检测、TSV/Rust/README 生成，以及 ZIP 头、中央目录和每个条目的内容。

## 部署

站点没有构建步骤，`icon-packager/` 目录本身就是发布目录。

- **Cloudflare Pages**：Build command 留空，Build output directory 填
  `icon-packager`。
- **GitHub Pages**：仓库已包含 `.github/workflows/pages.yml`。在 GitHub 打开
  **Settings → Pages → Build and deployment**，把 **Source** 设为
  **GitHub Actions**；推送到 `main` 或手动运行工作流后会部署到
  <https://aidyou.github.io/el-icon-packager/>。工作流会先运行
  `node scripts/check.mjs`，只暂存静态站点文件，再发布 Pages artifact。站点使用
  相对路径，因此可以直接运行在 `/el-icon-packager/` 项目路径下。

## 许可以及来源

- Phosphor Icons — MIT — <https://phosphoricons.com>
- Lucide — ISC — <https://lucide.dev>
- Iconoir — MIT — <https://iconoir.com>

许可证全文见 `data/licenses/`，导出的 ZIP 也会附带当前集合的 `LICENSE`。
