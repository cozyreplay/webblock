"use strict";

// Service worker. Blocks top-level page loads for any site on the list by turning the list
// into declarativeNetRequest rules that redirect to blocked.html before the page is requested.

importScripts("lib.js");

const BLOCK_PAGE_URL = chrome.runtime.getURL("blocked.html");
const MAX_RULES = 1000; // Chrome's limit on regex rules

/** Replaces all dynamic rules with rules built from what is in storage right now. */
async function applyRules() {
  const [sites, options, legacy] = await Promise.all([WB.getSites(), WB.getOptions(), WB.getLegacy()]);
  const candidates = WB.buildRules(sites, options, BLOCK_PAGE_URL, legacy);

  // updateDynamicRules is all-or-nothing, so leave out any regex Chrome would refuse
  // (too large once compiled). The navigation check below still blocks those entries.
  const checks = await Promise.all(
    candidates.map(({ action, condition }) =>
      chrome.declarativeNetRequest.isRegexSupported({
        regex: condition.regexFilter,
        isCaseSensitive: condition.isUrlFilterCaseSensitive,
        requireCapturing: action.type === "redirect",
      })
    )
  );

  const old = await chrome.declarativeNetRequest.getDynamicRules();
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: old.map((rule) => rule.id),
    addRules: candidates.filter((_, i) => checks[i].isSupported).slice(0, MAX_RULES),
  });
}

// Updates run one at a time so that two quick changes cannot overwrite each other.
let queue = Promise.resolve();

function syncRules() {
  const run = queue.then(applyRules);
  queue = run.catch((error) => console.error("WebBlock: could not update blocking rules", error));
  return run;
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes[WB.SITES_KEY] || changes[WB.OPTIONS_KEY] || changes[WB.LEGACY_KEY]) syncRules();
});

// Pages send this before navigating, to be sure the rules reflect their latest change.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.type !== WB.SYNC_MESSAGE) return false;
  syncRules().then(
    () => sendResponse({ ok: true }),
    () => sendResponse({ ok: false })
  );
  return true; // the response is sent asynchronously
});

// Backstop for what the rules do not see: pages served by a site's own service worker, and sites
// that change the address without loading a new page (such as leaving an allowed link).
async function checkNavigation({ tabId, frameId, url }) {
  if (frameId !== 0) return;
  const [sites, options, legacy] = await Promise.all([WB.getSites(), WB.getOptions(), WB.getLegacy()]);
  if (!WB.isBlocked(sites, url, options, legacy)) return;
  // "?late" tells the block page that the blocked URL is still in the tab's history.
  chrome.tabs.update(tabId, { url: `${BLOCK_PAGE_URL}?late#${url}` }).catch(() => {});
}

const WEB_PAGES = { url: [{ schemes: ["http", "https"] }] };
chrome.webNavigation.onCommitted.addListener(checkNavigation, WEB_PAGES);
chrome.webNavigation.onHistoryStateUpdated.addListener(checkNavigation, WEB_PAGES);

// Listeners so that the worker is started (and syncs below) after install and browser start.
chrome.runtime.onInstalled.addListener(() => {});
chrome.runtime.onStartup.addListener(() => {});

WB.migrateSites()
  .catch((error) => console.error("WebBlock: could not migrate the block list", error))
  .then(syncRules);
