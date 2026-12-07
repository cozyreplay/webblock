"use strict";

const $ = (id) => document.getElementById(id);

const UNDO_TIMEOUT_MS = 8000;
const SEARCH_THRESHOLD = 8; // show the search box once the list gets long

const state = {
  sites: [],
  locked: false, // a PIN is set
  unlocked: false, // the PIN was entered in this popup session
  tab: null, // active tab, used by "Block this site"
  filter: "",
  options: {}, // per-site { exact, note }
  appLocked: false, // a popup PIN is set
  appUnlocked: false, // the popup PIN was entered in this popup session
  expanded: new Set(), // sites whose options panel is open
  legacy: false, // version 1.1 matching
  settingsOpen: false,
};

const GREETINGS = [
  // [first hour, last hour, messages]
  [0, 4, ["Hello, You Night Owl!", "Chilling under the moonlight?", "The world is asleep, but you're not!", "Still up? Respect."]],
  [5, 7, ["Good morning!", "Rise and shine!", "Early bird, nice!", "Morning, sunshine!"]],
  [8, 11, ["Good morning!", "Have a great morning!", "Easy does it today.", "Hope your coffee's good!"]],
  [12, 16, ["Good afternoon!", "Hope your day is going well!", "Keep up the focus!", "Afternoon! Stay on track."]],
  [17, 20, ["Good evening!", "Winding down?", "Hope you had a good day!", "Evening! Almost there."]],
  [21, 23, ["Getting late, huh?", "Good night soon?", "Late night browsing?", "Time to wind down!"]],
];

function pickGreeting(hour = new Date().getHours()) {
  const bucket = GREETINGS.find(([from, to]) => hour >= from && hour <= to) || GREETINGS[0];
  const messages = bucket[2];
  return messages[Math.floor(Math.random() * messages.length)];
}

const canEdit = () => !state.locked || state.unlocked;

// ---------- Status line ----------

let statusTimer;

function showStatus(message, { error = false, action = null } = {}) {
  const status = $("status");
  clearTimeout(statusTimer);
  status.replaceChildren();
  status.classList.toggle("error", error);

  const text = document.createElement("span");
  text.textContent = message;
  status.append(text);

  if (action) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = action.label;
    button.addEventListener("click", async () => {
      status.replaceChildren();
      await action.run();
    });
    status.append(button);
  }
  statusTimer = setTimeout(() => status.replaceChildren(), UNDO_TIMEOUT_MS);
}

function showAddResult(result) {
  const { added, invalid, duplicates, full } = result;
  if (full) return showStatus(`The list is full (${WB.MAX_SITES} sites).`, { error: true });
  if (added.length === 1) return showStatus(`Blocked ${added[0]}`);
  if (added.length > 1) {
    const skipped = invalid + duplicates;
    return showStatus(`Added ${added.length} sites${skipped ? `, skipped ${skipped}` : ""}.`);
  }
  if (duplicates) return showStatus("Already blocked.");
  showStatus("That doesn't look like a website. Try something like reddit.com", { error: true });
}

// ---------- Rendering ----------

function render() {
  const sorted = [...state.sites].sort();
  const query = state.filter.trim().toLowerCase();
  const visible = query ? sorted.filter((site) => site.includes(query)) : sorted;

  $("count").textContent = state.sites.length ? String(state.sites.length) : "";
  $("empty").hidden = state.sites.length > 0;
  $("filterInput").hidden = state.sites.length <= SEARCH_THRESHOLD;
  $("unlockForm").hidden = !(state.locked && !state.unlocked);
  $("lockOff").hidden = state.locked;
  $("lockOn").hidden = !state.locked;
  $("clearPinButton").disabled = !canEdit();

  const gated = state.appLocked && !state.appUnlocked;
  $("app").hidden = gated;
  $("appLockForm").hidden = !gated;
  $("appLockOff").hidden = state.appLocked;
  $("appLockOn").hidden = !state.appLocked;

  $("settingsButton").hidden = gated;
  $("settingsButton").setAttribute("aria-expanded", String(state.settingsOpen));
  $("settingsView").hidden = !state.settingsOpen;
  $("mainView").hidden = state.settingsOpen;
  $("legacyToggle").checked = state.legacy;
  $("legacyToggle").disabled = !canEdit();
  $("settingsLocked").hidden = canEdit();

  const list = $("list");
  list.replaceChildren(...visible.map(renderItem));

  renderBlockCurrent();
}

function renderItem(site) {
  const opts = state.options[site] || {};
  const open = state.expanded.has(site);
  const item = document.createElement("li");

  const name = document.createElement("span");
  name.className = "site";
  name.textContent = site;

  const info = document.createElement("div");
  info.className = "site-info";
  info.append(name);

  const exceptions = WB.exceptionsOf(state.options, site).length;
  const { word } = WB.parseEntry(site, true);
  const badgeTexts = [
    // Say how an old-style entry behaves while the setting is off.
    !state.legacy && word ? "needs 1.1 matching" : "",
    !state.legacy && !word && site.includes("?") ? "\"?\" part ignored" : "",
    opts.exact ? "no subdomains" : "",
    opts.note ? "note" : "",
    exceptions ? `${exceptions} exception${exceptions > 1 ? "s" : ""}` : "",
  ].filter(Boolean);
  if (badgeTexts.length) {
    const badges = document.createElement("div");
    badges.className = "badges";
    for (const text of badgeTexts) {
      const badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = text;
      badges.append(badge);
    }
    info.append(badges);
  }
  item.append(info);

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.textContent = "Options";
  toggle.setAttribute("aria-expanded", String(open));
  toggle.setAttribute("aria-label", `Options for ${site}`);
  toggle.addEventListener("click", () => {
    if (state.expanded.has(site)) state.expanded.delete(site);
    else state.expanded.add(site);
    render();
  });

  const remove = document.createElement("button");
  remove.type = "button";
  remove.textContent = "Remove";
  remove.disabled = !canEdit();
  remove.setAttribute("aria-label", `Remove ${site}`);
  remove.addEventListener("click", () => removeSite(site));

  item.append(toggle, remove);
  if (open) item.append(renderOptionsPanel(site, opts));
  return item;
}

function renderOptionsPanel(site, opts) {
  const panel = document.createElement("div");
  panel.className = "options-panel";

  const label = document.createElement("label");
  label.className = "check";
  const box = document.createElement("input");
  box.type = "checkbox";
  box.checked = !opts.exact;
  box.disabled = !canEdit();
  box.addEventListener("change", () => WB.setOption(site, { exact: !box.checked }));
  const boxText = document.createElement("span");
  boxText.textContent = "Also block subdomains";
  label.append(box, boxText);

  const noteLabel = document.createElement("label");
  noteLabel.className = "muted";
  noteLabel.textContent = "Note shown on the block page";
  const note = document.createElement("textarea");
  note.rows = 2;
  note.maxLength = WB.MAX_NOTE_LENGTH;
  note.value = opts.note || "";
  note.disabled = !canEdit();
  note.placeholder = "e.g. Why are you visiting this site?";
  noteLabel.append(note);

  const save = document.createElement("button");
  save.type = "button";
  save.textContent = "Save note";
  save.disabled = !canEdit();
  save.addEventListener("click", async () => {
    await WB.setOption(site, { note: note.value });
    showStatus(note.value.trim() ? "Note saved." : "Note cleared.");
  });

  panel.append(label, noteLabel, save, ...renderExceptions(site));
  return panel;
}

function renderExceptions(site) {
  const heading = document.createElement("span");
  heading.className = "muted";
  heading.textContent = "Exceptions (links that stay allowed)";

  const rows = WB.exceptionsOf(state.options, site).map((exception) => {
    const row = document.createElement("div");
    row.className = "exception";
    const text = document.createElement("span");
    text.textContent = exception;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove";
    remove.disabled = !canEdit();
    remove.setAttribute("aria-label", `Remove exception ${exception}`);
    remove.addEventListener("click", () => WB.removeException(site, exception));
    row.append(text, remove);
    return row;
  });

  const form = document.createElement("form");
  form.className = "row";
  const input = document.createElement("input");
  input.type = "text";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.disabled = !canEdit();
  input.placeholder = site.includes("/") ? `${site}/page` : `${site}/some/page`;
  input.setAttribute("aria-label", `Link to allow on ${site}`);
  const add = document.createElement("button");
  add.type = "submit";
  add.textContent = "Allow";
  add.disabled = !canEdit();
  form.append(input, add);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!canEdit()) return;
    try {
      showStatus(`Allowed ${await WB.addException(site, input.value)}`);
    } catch (error) {
      showStatus(error.message, { error: true });
    }
  });

  return [heading, ...rows, form];
}

function renderBlockCurrent() {
  const button = $("blockCurrent");
  const url = state.tab && state.tab.url;
  const site = url ? WB.siteOf(url) : null;
  const show = Boolean(site) && !state.sites.includes(site) && !WB.isBlocked(state.sites, url, state.options, state.legacy);
  button.hidden = !show;
  if (show) {
    button.textContent = `Block ${site}`;
    button.dataset.site = site;
  }
}

// ---------- Actions ----------

async function addSites(entries) {
  const result = await WB.addSites(entries);
  showAddResult(result);
  return result;
}

async function removeSite(site) {
  if (!canEdit()) return;
  const savedOptions = await WB.removeSites([site]);
  state.expanded.delete(site);
  showStatus(`Removed ${site}`, {
    action: {
      label: "Undo",
      run: async () => {
        await addSites([site]);
        await WB.restoreOptions(savedOptions);
      },
    },
  });
}

$("addForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = $("siteInput");
  const result = await addSites([input.value]);
  if (result.added.length || result.duplicates) input.value = "";
  input.focus();
});

$("blockCurrent").addEventListener("click", async (event) => {
  const result = await addSites([event.currentTarget.dataset.site]);
  if (result.added.length && state.tab) {
    const { id } = state.tab; // read now: state can change while waiting
    await WB.flushRules();
    chrome.tabs.reload(id);
  }
});

$("filterInput").addEventListener("input", (event) => {
  state.filter = event.target.value;
  render();
});

// ---------- Settings ----------

function showSettings(open) {
  state.settingsOpen = open;
  render();
  $(open ? "settingsBack" : "settingsButton").focus();
}

$("settingsButton").addEventListener("click", () => showSettings(!state.settingsOpen));
$("settingsBack").addEventListener("click", () => showSettings(false));

$("legacyToggle").addEventListener("change", async (event) => {
  if (!canEdit()) return;
  await WB.setLegacy(event.target.checked);
});

// ---------- Export / import ----------

$("exportButton").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state.sites, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "webblock-sites.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$("importButton").addEventListener("click", () => $("importFile").click());

$("importFile").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  event.target.value = "";
  if (!file) return;
  try {
    const entries = WB.parseImport(await file.text());
    await addSites(entries);
  } catch (error) {
    showStatus(error.message, { error: true });
  }
});

// ---------- PIN lock ----------

$("unlockForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = $("unlockPin");
  if (await WB.verifyPin(input.value)) {
    state.unlocked = true;
    showStatus("Unlocked.");
    render();
  } else {
    showStatus("Wrong PIN.", { error: true });
  }
  input.value = "";
});

$("setPinForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = $("newPin");
  try {
    await WB.setPin(input.value);
    state.locked = true;
    state.unlocked = true; // whoever just set it may keep editing until the popup closes
    showStatus("PIN lock is on.");
  } catch (error) {
    showStatus(error.message, { error: true });
  }
  input.value = "";
  render();
});

$("clearPinButton").addEventListener("click", async () => {
  if (!canEdit()) return;
  await WB.clearLock();
  state.locked = false;
  state.unlocked = false;
  showStatus("PIN lock is off.");
  render();
});

// ---------- Popup PIN (gates opening the popup) ----------

$("appLockForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = $("appPin");
  const message = $("appLockStatus");
  if (await WB.verifyPin(input.value, WB.APP_LOCK_KEY)) {
    state.appUnlocked = true;
    message.hidden = true;
    render();
  } else {
    message.textContent = "Wrong PIN.";
    message.hidden = false;
  }
  input.value = "";
});

$("setAppPinForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = $("newAppPin");
  try {
    await WB.setPin(input.value, WB.APP_LOCK_KEY);
    state.appLocked = true;
    state.appUnlocked = true; // whoever just set it may keep using the popup until it closes
    showStatus("Popup PIN is on.");
  } catch (error) {
    showStatus(error.message, { error: true });
  }
  input.value = "";
  render();
});

$("clearAppPinButton").addEventListener("click", async () => {
  if (state.appLocked && !state.appUnlocked) return;
  await WB.clearLock(WB.APP_LOCK_KEY);
  state.appLocked = false;
  state.appUnlocked = false;
  showStatus("Popup PIN is off.");
  render();
});

// ---------- Startup ----------

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes[WB.SITES_KEY]) {
    const next = changes[WB.SITES_KEY].newValue;
    state.sites = Array.isArray(next) ? next : [];
  }
  if (changes[WB.OPTIONS_KEY]) {
    const next = changes[WB.OPTIONS_KEY].newValue;
    state.options = next && typeof next === "object" ? next : {};
  }
  if (changes[WB.LEGACY_KEY]) state.legacy = changes[WB.LEGACY_KEY].newValue === true;
  if (changes[WB.LOCK_KEY]) state.locked = Boolean(changes[WB.LOCK_KEY].newValue);
  if (changes[WB.APP_LOCK_KEY]) state.appLocked = Boolean(changes[WB.APP_LOCK_KEY].newValue);
  render();
});

async function init() {
  $("greeting").textContent = pickGreeting();
  for (const id of ["appPin", "unlockPin", "newPin", "newAppPin"]) WB.protectPinInput($(id));
  try {
    [state.sites, state.locked, state.options, state.appLocked, state.legacy] = await Promise.all([
      WB.getSites(),
      WB.hasLock(),
      WB.getOptions(),
      WB.hasLock(WB.APP_LOCK_KEY),
      WB.getLegacy(),
    ]);
    [state.tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  } catch (error) {
    // The current tab is optional; the rest of the popup works without it.
    console.warn("WebBlock: could not read the active tab", error);
  }
  render();
}

init();
