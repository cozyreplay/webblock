"use strict";

const $ = (id) => document.getElementById(id);

// Only ever navigate to plain web URLs; this page can be opened with any #url value.
function readTargetUrl() {
  const raw = location.hash.slice(1); // everything after the first "#", taken as is
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

async function goBack() {
  // After a late redirect (see background.js) the previous entry is the blocked page itself.
  const steps = location.search === "?late" ? 2 : 1;
  if (history.length > steps) return history.go(-steps);
  try {
    const tab = await chrome.tabs.getCurrent();
    if (tab) return chrome.tabs.remove(tab.id);
  } catch {
    // fall through
  }
  window.close();
}

function showMessage(text) {
  const message = $("message");
  message.textContent = text;
  message.hidden = false;
}

async function init() {
  $("backButton").addEventListener("click", goBack);

  const target = readTargetUrl();
  $("url").textContent = target || "";
  $("url").hidden = !target;
  // No unblock controls inside a frame: another site could disguise them to get a click.
  if (!target || window.top !== window) return;

  WB.protectPinInput($("pin"));

  const [sites, locked, options, legacy] = await Promise.all([
    WB.getSites(),
    WB.hasLock(),
    WB.getOptions(),
    WB.getLegacy(),
  ]);
  const matches = WB.findMatches(sites, target, options, legacy);
  if (!matches.length) return; // already unblocked or opened directly

  const noted = matches.find((entry) => options[entry] && options[entry].note);
  if (noted) {
    $("note").textContent = options[noted].note;
    $("note").hidden = false;
  }

  $("unblockForm").hidden = false;
  $("pin").hidden = !locked;
  $("unblockButton").textContent = `Unblock ${matches.join(", ")}`;

  $("unblockForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!(await WB.verifyPin($("pin").value))) {
      $("pin").value = "";
      return showMessage("Wrong PIN.");
    }
    await WB.removeSites(matches);
    await WB.flushRules();
    location.replace(target);
  });
}

init();
