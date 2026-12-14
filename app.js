import {
  buildBundle,
  categoryOptions,
  filterIcons,
  listFileName,
  matchBatchNames,
  parseBatchNames,
  renderListTsv,
  setById,
} from "./lib.js";
import { detectLanguage, translate } from "./i18n.js";

const FAVORITES_KEY = "gpui-el-icon-packager:favorites:v1";
const LANGUAGE_KEY = "gpui-el-icon-packager:language:v1";
const ALL_CATEGORIES = "All categories";

const elements = {
  appTitle: document.querySelector("#app-title"),
  setMeta: document.querySelector("#set-meta"),
  setLink: document.querySelector("#set-link"),
  languageSelect: document.querySelector("#language"),
  setSelect: document.querySelector("#set"),
  categorySelect: document.querySelector("#category"),
  search: document.querySelector("#search"),
  searchLabel: document.querySelector("#search-label"),
  setLabel: document.querySelector("#set-label"),
  categoryLabel: document.querySelector("#category-label"),
  controls: document.querySelector("#controls"),
  grid: document.querySelector("#grid"),
  empty: document.querySelector("#empty"),
  resultCount: document.querySelector("#result-count"),
  favoritesOnly: document.querySelector("#favorites-only"),
  favoritesLabel: document.querySelector("#favorites-label"),
  favoriteCount: document.querySelector("#favorite-count"),
  selectionActions: document.querySelector("#selection-actions"),
  batchToggle: document.querySelector("#batch-toggle"),
  batchPanel: document.querySelector("#batch-panel"),
  batchTitle: document.querySelector("#batch-title"),
  batchNames: document.querySelector("#batch-names"),
  batchAdd: document.querySelector("#batch-add"),
  batchClose: document.querySelector("#batch-close"),
  batchHint: document.querySelector("#batch-hint"),
  selectResults: document.querySelector("#select-results"),
  clearFavorites: document.querySelector("#clear-favorites"),
  exportTsv: document.querySelector("#export-tsv"),
  exportButton: document.querySelector("#export"),
  versions: document.querySelector("#versions"),
  footerPrimary: document.querySelector("#footer-primary"),
  usageTitle: document.querySelector("#usage-title"),
  usageIntro: document.querySelector("#usage-intro"),
  usageNote: document.querySelector("#usage-note"),
  toast: document.querySelector("#toast"),
};

let data;
let currentSet;
let query = "";
let category = ALL_CATEGORIES;
let favoritesOnly = false;
let toastTimer;

function loadLanguage() {
  try {
    const stored = localStorage.getItem(LANGUAGE_KEY);
    if (stored === "en" || stored === "zh-Hans") {
      return stored;
    }
  } catch {
    // Fall through to the browser language.
  }
  const browserLanguage = typeof navigator === "undefined" ? "en" : navigator.language;
  return detectLanguage(browserLanguage);
}

let language = loadLanguage();

function t(key, ...args) {
  return translate(language, key, ...args);
}

function saveLanguage() {
  try {
    localStorage.setItem(LANGUAGE_KEY, language);
  } catch {
    // Keep the in-memory choice when storage is unavailable.
  }
}

function loadFavorites() {
  try {
    const stored = JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? "{}");
    return new Map(
      Object.entries(stored).map(([setId, names]) => [setId, new Set(names)]),
    );
  } catch {
    return new Map();
  }
}

const favoritesBySet = loadFavorites();

function favoritesFor(setId) {
  if (!favoritesBySet.has(setId)) {
    favoritesBySet.set(setId, new Set());
  }
  return favoritesBySet.get(setId);
}

function saveFavorites() {
  try {
    localStorage.setItem(
      FAVORITES_KEY,
      JSON.stringify(
        Object.fromEntries(
          [...favoritesBySet].map(([setId, names]) => [setId, [...names]]),
        ),
      ),
    );
  } catch {
    // Private browsing or a disabled storage API: keep the in-memory state.
  }
}

function showToast(message, error = false) {
  clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.toggle("error", error);
  elements.toast.hidden = false;
  toastTimer = setTimeout(() => {
    elements.toast.hidden = true;
  }, 4200);
}

function showBatchMessage(message, kind = "") {
  elements.batchHint.textContent = message;
  elements.batchHint.classList.toggle("warning", kind === "warning");
  elements.batchHint.classList.toggle("error", kind === "error");
}

async function copyIconName(name) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(name);
    } else {
      const input = document.createElement("textarea");
      input.value = name;
      input.setAttribute("readonly", "");
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.append(input);
      input.select();
      const copied = document.execCommand("copy");
      input.remove();
      if (!copied) throw new Error("copy command failed");
    }
    showToast(t("copiedName", name));
  } catch {
    showToast(t("copyFailed"), true);
  }
}

function setBatchOpen(open) {
  elements.batchPanel.hidden = !open;
  elements.batchToggle.setAttribute("aria-expanded", String(open));
  if (open) {
    showBatchMessage(t("batchHint"));
    elements.batchNames.focus();
  }
}

function closeBatchPanel() {
  setBatchOpen(false);
}

function addBatchFavorites() {
  const names = parseBatchNames(elements.batchNames.value);
  if (names.length === 0) {
    showBatchMessage(t("batchEmpty"), "error");
    return;
  }
  const { matched, missing } = matchBatchNames(names, currentSet.icons);
  if (matched.length === 0) {
    showBatchMessage(
      t("batchNoMatch", currentSet.label, missing.slice(0, 8).join(", ")),
      "error",
    );
    return;
  }
  const favorites = favoritesFor(currentSet.id);
  for (const icon of matched) {
    favorites.add(icon.name);
  }
  saveFavorites();
  render();

  const missingText = missing.length
    ? t(
        "batchMissing",
        missing.slice(0, 8).join(", "),
        missing.length > 8 ? missing.length - 8 : 0,
      )
    : "";
  showBatchMessage(
    t("batchAdded", matched.length.toLocaleString(), currentSet.label, missingText),
    missing.length ? "warning" : "",
  );
  showToast(t("batchToast", matched.length.toLocaleString()));
}

function selectedIcons() {
  return currentSet.icons.filter((icon) => favoritesFor(currentSet.id).has(icon.name));
}

function updateFavoriteUi() {
  if (!currentSet) return;
  const count = favoritesFor(currentSet.id).size;
  elements.favoriteCount.textContent = String(count);
  elements.favoritesOnly.setAttribute("aria-pressed", String(favoritesOnly));
  elements.exportButton.disabled = count === 0;
  elements.exportButton.textContent =
    count === 0 ? t("exportZip") : t("exportZipCount", count);
}

function renderCard(icon) {
  const favorite = favoritesFor(currentSet.id).has(icon.name);
  const card = document.createElement("div");
  card.tabIndex = 0;
  card.className = "icon-card";
  card.dataset.name = icon.name;
  card.setAttribute("role", "button");
  card.setAttribute("aria-pressed", String(favorite));
  card.setAttribute(
    "aria-label",
    `${icon.name}, ${icon.category}${favorite ? ", favorited" : ""}`,
  );
  card.title = [icon.name, icon.category, ...icon.tags.slice(0, 8)].join("\n");

  const preview = document.createElement("span");
  preview.className = "preview";
  // The SVG comes from the vendored package data in data/icons.json, never
  // from user input.
  preview.innerHTML = icon.svg;

  const label = document.createElement("span");
  label.className = "label";
  label.textContent = icon.name;

  const categoryLabel = document.createElement("span");
  categoryLabel.className = "category";
  categoryLabel.textContent = icon.category;

  const star = document.createElement("span");
  star.className = "star";
  star.setAttribute("aria-hidden", "true");
  star.textContent = "★";

  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "copy";
  copy.dataset.name = icon.name;
  copy.title = t("copyName");
  copy.setAttribute("aria-label", `${t("copyName")}: ${icon.name}`);
  copy.innerHTML = `
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <rect x="5" y="5" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.2"/>
      <path d="M3.5 10.5V3.5A1 1 0 0 1 4.5 2.5h7" fill="none" stroke="currentColor" stroke-width="1.2"/>
    </svg>
  `;

  card.append(preview, label, categoryLabel, star, copy);
  return card;
}

function render() {
  const icons = filterIcons(currentSet, {
    query,
    category,
    favorites: favoritesFor(currentSet.id),
    favoritesOnly,
  });
  elements.resultCount.textContent = t(
    "resultCount",
    icons.length.toLocaleString(),
    currentSet.icons.length.toLocaleString(),
  );
  elements.empty.hidden = icons.length !== 0;
  elements.empty.textContent = favoritesOnly ? t("favoritesEmpty") : t("noResults");

  const fragment = document.createDocumentFragment();
  for (const icon of icons) {
    fragment.append(renderCard(icon));
  }
  elements.grid.replaceChildren(fragment);
  updateFavoriteUi();
}

function updateSetMeta() {
  if (!currentSet) return;
  const version = currentSet.version ?? "unknown";
  elements.setMeta.textContent = `${currentSet.label} ${currentSet.style} v${version} · ${currentSet.icons.length.toLocaleString()} ${t("iconsUnit")} · ${currentSet.license}`;
  elements.setMeta.title = `${currentSet.packageName ?? currentSet.label} ${version}`;

  if (currentSet.homepage) {
    elements.setLink.hidden = false;
    elements.setLink.href = currentSet.homepage;
    elements.setLink.textContent = t("downloadLatest", currentSet.label);
    elements.setLink.title = t(
      "downloadLatestTitle",
      currentSet.packageName ?? currentSet.label,
      version,
    );
  } else {
    elements.setLink.hidden = true;
    elements.setLink.removeAttribute("href");
  }
}

function updateCategoryOptions() {
  if (!currentSet) return;
  const categories = categoryOptions(currentSet);
  elements.categorySelect.replaceChildren(
    ...categories.map((value, index) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = index === 0 ? t("allCategories") : value;
      return option;
    }),
  );
  if (!categories.includes(category)) {
    category = ALL_CATEGORIES;
  }
  elements.categorySelect.value = category;
}

function updateSet() {
  currentSet = setById(data, elements.setSelect.value);
  elements.setSelect.value = currentSet.id;
  elements.exportTsv.disabled = false;
  updateSetMeta();
  category = ALL_CATEGORIES;
  favoritesOnly = false;
  elements.favoritesOnly.setAttribute("aria-pressed", "false");
  closeBatchPanel();
  elements.batchNames.value = "";
  showBatchMessage(t("batchHint"));
  updateCategoryOptions();
  render();
}

function applyLanguage() {
  document.documentElement.lang = language;
  document.title = t("documentTitle");
  elements.appTitle.textContent = t("appTitle");
  elements.languageSelect.value = language;
  elements.languageSelect.setAttribute("aria-label", t("language"));
  elements.favoritesLabel.textContent = t("onlyFavorites");
  elements.favoritesOnly.title = t("onlyFavoritesTitle");
  elements.batchToggle.textContent = t("batchAdd");
  elements.selectResults.textContent = t("selectAll");
  elements.selectResults.title = t("selectAllTitle");
  elements.clearFavorites.textContent = t("deselectAll");
  elements.clearFavorites.title = t("deselectAllTitle");
  elements.exportTsv.textContent = t("exportTsv");
  elements.exportTsv.title = t("exportTsvTitle");
  elements.search.placeholder = t("searchPlaceholder");
  elements.searchLabel.textContent = t("searchLabel");
  elements.setLabel.textContent = t("setLabel");
  elements.categoryLabel.textContent = t("categoryLabel");
  elements.batchTitle.textContent = t("batchTitle");
  elements.batchNames.placeholder = t("batchPlaceholder");
  elements.batchAdd.textContent = t("batchAddButton");
  elements.batchClose.textContent = t("batchClose");
  elements.selectionActions.setAttribute("aria-label", t("selectionActions"));
  elements.controls.setAttribute("aria-label", t("filters"));
  elements.batchPanel.setAttribute("aria-label", t("batchAria"));
  elements.grid.setAttribute("aria-label", t("iconsAria"));
  elements.footerPrimary.textContent = t("footerPrimary");
  elements.usageTitle.textContent = t("usageTitle");
  elements.usageIntro.textContent = t("usageIntro");
  elements.usageNote.textContent = t("usageNote");
  elements.batchHint.textContent = t("batchHint");
  elements.batchHint.classList.remove("warning", "error");
  if (!currentSet) {
    elements.setMeta.textContent = t("loading");
  } else {
    updateSetMeta();
    updateCategoryOptions();
  }
  updateFavoriteUi();
  if (currentSet) render();
}

function toggleFavorite(name) {
  const favorites = favoritesFor(currentSet.id);
  if (favorites.has(name)) {
    favorites.delete(name);
  } else {
    favorites.add(name);
  }
  saveFavorites();

  if (favoritesOnly) {
    render();
    return;
  }

  const card = elements.grid.querySelector(`.icon-card[data-name="${CSS.escape(name)}"]`);
  if (card) {
    const favorite = favorites.has(name);
    card.setAttribute("aria-pressed", String(favorite));
    const icon = currentSet.icons.find((entry) => entry.name === name);
    if (icon) {
      card.setAttribute(
        "aria-label",
        `${icon.name}, ${icon.category}${favorite ? ", favorited" : ""}`,
      );
    }
  }
  updateFavoriteUi();
}

function selectResults() {
  const favorites = favoritesFor(currentSet.id);
  const icons = filterIcons(currentSet, {
    query,
    category,
    favorites,
    favoritesOnly,
  });
  if (icons.length === 0) {
    showToast(t("noVisible"));
    return;
  }
  for (const icon of icons) {
    favorites.add(icon.name);
  }
  saveFavorites();
  render();
  showToast(t("selected", icons.length.toLocaleString(), currentSet.label));
}

function clearFavorites() {
  const count = favoritesFor(currentSet.id).size;
  if (count === 0) {
    return;
  }
  if (!window.confirm(t("confirmDeselect", count, currentSet.label))) {
    return;
  }
  favoritesFor(currentSet.id).clear();
  saveFavorites();
  render();
  showToast(t("deselected", currentSet.label));
}

function exportSelection() {
  const icons = selectedIcons();
  if (icons.length === 0) {
    showToast(t("exportEmpty"), true);
    return;
  }
  const { fileName, bytes } = buildBundle(currentSet, icons);
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/zip" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(
    t(
      "exported",
      icons.length.toLocaleString(),
      currentSet.label,
      currentSet.style,
      currentSet.version ?? "unknown",
    ),
  );
}

function exportListTsv() {
  const text = renderListTsv(currentSet);
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/tab-separated-values;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = listFileName(currentSet);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(
    t("listExported", currentSet.icons.length.toLocaleString(), currentSet.label),
  );
}

function bindEvents() {
  let searchTimer;
  elements.search.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      query = elements.search.value.trim();
      render();
    }, 120);
  });
  elements.search.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      clearTimeout(searchTimer);
      query = elements.search.value.trim();
      render();
    }
  });
  elements.setSelect.addEventListener("change", updateSet);
  elements.languageSelect.addEventListener("change", () => {
    language = detectLanguage(elements.languageSelect.value);
    saveLanguage();
    applyLanguage();
  });
  elements.categorySelect.addEventListener("change", () => {
    category = elements.categorySelect.value;
    render();
  });
  elements.favoritesOnly.addEventListener("click", () => {
    favoritesOnly = !favoritesOnly;
    elements.favoritesOnly.setAttribute("aria-pressed", String(favoritesOnly));
    render();
  });
  elements.batchToggle.addEventListener("click", () => {
    setBatchOpen(elements.batchPanel.hidden);
  });
  elements.batchClose.addEventListener("click", () => {
    closeBatchPanel();
    elements.batchToggle.focus();
  });
  elements.batchAdd.addEventListener("click", addBatchFavorites);
  elements.batchNames.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      addBatchFavorites();
    } else if (event.key === "Escape") {
      closeBatchPanel();
      elements.batchToggle.focus();
    }
  });
  elements.selectResults.addEventListener("click", selectResults);
  elements.clearFavorites.addEventListener("click", clearFavorites);
  elements.exportTsv.addEventListener("click", exportListTsv);
  elements.exportButton.addEventListener("click", exportSelection);
  elements.grid.addEventListener("click", (event) => {
    const copy = event.target.closest(".icon-card .copy");
    if (copy) {
      copyIconName(copy.dataset.name);
      return;
    }
    const card = event.target.closest(".icon-card");
    if (card) {
      toggleFavorite(card.dataset.name);
    }
  });
  elements.grid.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const card = event.target.closest(".icon-card");
    if (!card || event.target.closest(".copy")) return;
    event.preventDefault();
    toggleFavorite(card.dataset.name);
  });
}

async function start() {
  elements.languageSelect.value = language;
  applyLanguage();
  try {
    const response = await fetch("./data/icons.json");
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    data = await response.json();
  } catch (error) {
    const message = t("loadError", error.message);
    elements.setMeta.textContent = message;
    showToast(message, true);
    return;
  }

  for (const set of data.sets) {
    const option = document.createElement("option");
    option.value = set.id;
    option.textContent = `${set.label} · ${set.style} · v${set.version ?? "unknown"}`;
    elements.setSelect.append(option);
  }
  const versionNodes = [];
  data.sets.forEach((set, index) => {
    if (index > 0) {
      versionNodes.push(document.createTextNode(" · "));
    }
    const link = document.createElement("a");
    link.href = set.homepage;
    link.target = "_blank";
    link.rel = "noreferrer noopener";
    link.textContent = `${set.label} ${set.style} v${set.version ?? "unknown"} (${set.license})`;
    link.title = `${set.packageName ?? set.label} on the official site`;
    versionNodes.push(link);
  });
  elements.versions.replaceChildren(...versionNodes);

  const preferred = data.sets.some((set) => set.id === "phosphor")
    ? "phosphor"
    : data.sets[0].id;
  elements.setSelect.value = preferred;
  bindEvents();
  updateSet();
}

start();
