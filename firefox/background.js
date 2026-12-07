"use strict";

// Blocks top-level page loads for any site on the list by redirecting them to blocked.html
// before the page is requested. The list is cached in memory and kept in sync with storage.

const BLOCK_PAGE_URL = browser.runtime.getURL("blocked.html");

let sites = [];
let options = {};
let legacy = false;
// Options are read after the migration, which may move them to renamed entries.
const ready = WB.migrateSites().then(async (list) => {
  sites = list;
  [options, legacy] = await Promise.all([WB.getOptions(), WB.getLegacy()]);
});

browser.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes[WB.SITES_KEY]) {
    const next = changes[WB.SITES_KEY].newValue;
    sites = Array.isArray(next) ? next : [];
  }
  if (changes[WB.LEGACY_KEY]) legacy = changes[WB.LEGACY_KEY].newValue === true;
  if (changes[WB.OPTIONS_KEY]) {
    const next = changes[WB.OPTIONS_KEY].newValue;
    options = next && typeof next === "object" ? next : {};
  }
});

browser.webRequest.onBeforeRequest.addListener(
  async (details) => {
    await ready;
    if (!WB.isBlocked(sites, details.url, options, legacy)) return {};
    return { redirectUrl: `${BLOCK_PAGE_URL}?url=${encodeURIComponent(details.url)}` };
  },
  { urls: ["http://*/*", "https://*/*"], types: ["main_frame"] },
  ["blocking"]
);

// Sites can change the address without loading a new page (such as leaving an allowed link),
// which webRequest never sees.
browser.tabs.onUpdated.addListener(async (tabId, { url }) => {
  if (!url) return;
  await ready;
  if (!WB.isBlocked(sites, url, options, legacy)) return;
  // "late" tells the block page that the blocked URL is still in the tab's history.
  browser.tabs.update(tabId, { url: `${BLOCK_PAGE_URL}?late=1&url=${encodeURIComponent(url)}` }).catch(() => {});
});
