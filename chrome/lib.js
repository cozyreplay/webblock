"use strict";

/**
 * Shared logic for the background script, popup and block page.
 * Pure helpers (normalize / match) have no browser dependencies so they can be
 * tested in Node; storage and PIN helpers use the `chrome.*` API.
 *
 * A block entry looks like "example.com" or "example.com/some/path".
 * It matches the host itself and all of its subdomains, and, when a path is
 * given, only URLs whose path is that path or sits below it.
 */
const WB = (() => {
  const SITES_KEY = "blockedSites";
  const LOCK_KEY = "lock";
  const APP_LOCK_KEY = "appLock";
  const OPTIONS_KEY = "siteOptions";
  const LEGACY_KEY = "legacyMatching"; // setting: match the way version 1.1 did; off by default
  const MAX_NOTE_LENGTH = 300;
  const MAX_SITES = 1000;
  const MAX_EXCEPTIONS = 20; // per blocked entry
  const MAX_ENTRY_LENGTH = 200;
  const MAX_IMPORT_BYTES = 1024 * 1024;
  const PIN_MIN_LENGTH = 4;
  const PBKDF2_ITERATIONS = 150000;
  const SYNC_MESSAGE = "wb:sync";

  // ---------- Entries & matching (pure) ----------

  function isValidHost(host) {
    if (host.length > 253) return false;
    if (!/^([a-z0-9-]+\.)*[a-z0-9-]+$/.test(host)) return false;
    return host.includes(".") || host === "localhost";
  }

  const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  /**
   * "https://www.Reddit.com/r/Foo/?x=1" -> "reddit.com/r/foo". Returns null if invalid.
   * With `legacy`, the query is kept ("reddit.com/r/foo?x=1") and a bare word is accepted.
   */
  function normalizeEntry(input, legacy = false) {
    if (typeof input !== "string") return null;
    let text = input.trim().toLowerCase();
    if (!text || text.length > MAX_ENTRY_LENGTH || /\s/.test(text)) return null;
    if (!/^[a-z][a-z0-9+.-]*:\/\//.test(text)) text = "http://" + text;

    let url;
    try {
      url = new URL(text);
    } catch {
      return null;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;

    const host = url.hostname.replace(/^www\./, "").replace(/\.$/, "");
    if (!isValidHost(host)) {
      const word = input.trim().toLowerCase();
      return legacy && /^[a-z0-9_-]{3,}$/.test(word) ? word : null;
    }
    const path = url.pathname.replace(/^\/+|\/+$/g, "");
    const entry = path ? `${host}/${path.toLowerCase()}` : host;
    const query = legacy ? url.search.slice(1).split("&").filter(Boolean).join("&") : "";
    return query ? `${entry}?${query.toLowerCase()}` : entry;
  }

  /**
   * Splits a stored entry for matching. A "word" is an entry that is not a web address; it only
   * works with `legacy`. Without `legacy`, any query on an entry is ignored.
   */
  function parseEntry(entry, legacy) {
    if (!normalizeEntry(entry) && legacy) return { word: entry.toLowerCase() };
    const mark = entry.indexOf("?");
    const base = mark === -1 ? entry : entry.slice(0, mark);
    const slash = base.indexOf("/");
    return {
      host: slash === -1 ? base : base.slice(0, slash),
      path: slash === -1 ? "" : base.slice(slash), // includes leading "/"
      query: legacy && mark !== -1 ? entry.slice(mark + 1) : "",
    };
  }

  // The entry's parameters must appear whole and in the same order; others may surround them.
  const queryPattern = (query) =>
    `(?:[^#]*&)?${query.split("&").map(escapeRegex).join("&(?:[^#]*&)?")}(?:&[^#]*)?`;

  /** Just the site (no path) of a full URL, normalized. Null for non-web URLs. */
  function siteOf(urlString) {
    try {
      const url = new URL(urlString);
      return normalizeEntry(url.hostname);
    } catch {
      return null;
    }
  }

  function parseTarget(urlString) {
    try {
      const url = new URL(urlString);
      if (url.protocol !== "http:" && url.protocol !== "https:") return null;
      return {
        host: url.hostname.replace(/\.$/, "").toLowerCase(),
        path: url.pathname.toLowerCase(),
        query: url.search.slice(1).toLowerCase(),
        href: url.href.toLowerCase(),
      };
    } catch {
      return null;
    }
  }

  // `options` maps entry -> { exact?: true, note?: string, allow?: string[] }. `exact` means subdomains are not blocked,
  // except "www.", which counts as the site itself (normalizeEntry strips it from entries).
  function entryMatches(entry, target, options, legacy) {
    const { word, host, path, query } = parseEntry(entry, legacy);
    if (word) return target.href.includes(word);

    const exact = Boolean(options && options[entry] && options[entry].exact);
    const isSite = target.host === host || target.host === "www." + host;
    if (!isSite && (exact || !target.host.endsWith("." + host))) return false;
    if (query) {
      const samePath = target.path === path || target.path === path + "/";
      return samePath && new RegExp(`^${queryPattern(query)}$`).test(target.query);
    }
    if (!path) return true;
    return target.path === path || target.path.startsWith(path + "/");
  }

  // ---------- Exceptions (pure) ----------

  function exceptionsOf(options, entry) {
    const list = options && options[entry] && options[entry].allow;
    return Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
  }

  /** How specific an entry is: more host labels first, then a longer path and query. */
  function rankOf(entry, legacy) {
    const { word, host, path, query } = parseEntry(entry, legacy);
    if (word) return 1; // a word is broader than any address
    return host.split(".").length * 1000 + path.length + (query ? query.length + 1 : 0) + 1;
  }

  // An exception covers its own host (and "www.") plus everything below its path.
  const exceptionMatches = (exception, target) =>
    entryMatches(exception, target, { [exception]: { exact: true } });

  /**
   * All entries in `sites` that block `urlString`. An exception overrides the entry it belongs to
   * and any broader entry; a more specific entry still blocks.
   */
  function findMatches(sites, urlString, options, legacy) {
    const target = parseTarget(urlString);
    if (!target) return [];
    let allowed = 0;
    for (const entry of sites) {
      if (exceptionsOf(options, entry).some((x) => exceptionMatches(x, target))) {
        allowed = Math.max(allowed, rankOf(entry, legacy));
      }
    }
    return sites.filter(
      (entry) => rankOf(entry, legacy) > allowed && entryMatches(entry, target, options, legacy)
    );
  }

  function isBlocked(sites, urlString, options, legacy) {
    return findMatches(sites, urlString, options, legacy).length > 0;
  }

  // ---------- Blocking rules ----------

  /** The condition matching the same URLs as `entryMatches`, or null if nothing can match. */
  function buildCondition(entry, exact, legacy) {
    const { word, host, path, query } = parseEntry(entry, legacy);
    if (!/^[\x21-\x7e]+$/.test(entry)) return null;
    const common = { isUrlFilterCaseSensitive: false, resourceTypes: ["main_frame"] };
    if (word) return { regexFilter: `^https?://.*${escapeRegex(word)}.*$`, ...common };
    if (!isValidHost(host)) return null;

    // `requestDomains` covers the host and its subdomains; an exact entry also pins the host here.
    const authority = exact ? `(?:[^/@]*@)?(?:www\\.)?${escapeRegex(host)}\\.?(?::[0-9]+)?` : "[^/]+";
    let rest = path ? `${escapeRegex(path)}(?:[/?#].*)?` : "/.*";
    if (query) rest = `${escapeRegex(path)}/?\\?${queryPattern(query)}(?:#.*)?`;

    return {
      regexFilter: `^https?://${authority}${rest}$`,
      requestDomains: [host],
      ...common,
    };
  }

  /**
   * The declarativeNetRequest rules for the list; together they must agree with `findMatches`.
   * Each entry redirects to the block page with its rank as priority. Its exceptions are "allow"
   * rules of the same priority, which beat redirects of equal or lower priority. Allow rules come
   * first so that they survive if the list has to be cut to the browser's rule limit.
   * The original URL is appended after "#" because rules cannot URL-encode it into a query.
   */
  function buildRules(sites, options, blockPageUrl, legacy) {
    const allows = [];
    const redirects = [];
    for (const entry of sites) {
      const priority = rankOf(entry, legacy);
      const exact = Boolean(options && options[entry] && options[entry].exact);
      const condition = buildCondition(entry, exact, legacy);
      if (!condition) continue;
      const redirect = { regexSubstitution: `${blockPageUrl}#\\0` };
      redirects.push({ priority, action: { type: "redirect", redirect }, condition });
      for (const exception of exceptionsOf(options, entry)) {
        const allowed = buildCondition(exception, true);
        if (allowed) allows.push({ priority, action: { type: "allow" }, condition: allowed });
      }
    }
    return [...allows, ...redirects].map((rule, i) => ({ id: i + 1, ...rule }));
  }

  /** Resolves once the background worker has applied the current list to its rules. */
  async function flushRules() {
    try {
      await chrome.runtime.sendMessage({ type: SYNC_MESSAGE });
    } catch (error) {
      console.warn("WebBlock: could not reach the background worker", error);
    }
  }

  // ---------- Block list storage ----------

  async function getSites() {
    const data = await chrome.storage.local.get(SITES_KEY);
    const list = data[SITES_KEY];
    return Array.isArray(list) ? list.filter((s) => typeof s === "string") : [];
  }

  /**
   * Adds entries (typed by the user or imported). Invalid and duplicate entries are
   * skipped. Returns { added, invalid, duplicates, full }.
   */
  async function addSites(rawEntries) {
    const [sites, legacy] = await Promise.all([getSites(), getLegacy()]);
    const known = new Set(sites);
    const result = { added: [], invalid: 0, duplicates: 0, full: false };

    for (const raw of rawEntries) {
      const entry = normalizeEntry(raw, legacy);
      if (!entry) {
        result.invalid++;
      } else if (known.has(entry)) {
        result.duplicates++;
      } else if (sites.length >= MAX_SITES) {
        result.full = true;
        break;
      } else {
        sites.push(entry);
        known.add(entry);
        result.added.push(entry);
      }
    }

    if (result.added.length) await chrome.storage.local.set({ [SITES_KEY]: sites });
    return result;
  }

  /** Removes entries and their options. Returns the options that were removed (for Undo). */
  async function removeSites(entries) {
    const doomed = new Set(entries);
    const [sites, options] = await Promise.all([getSites(), getOptions()]);
    const removedOptions = {};
    for (const entry of doomed) {
      if (options[entry]) {
        removedOptions[entry] = options[entry];
        delete options[entry];
      }
    }
    await chrome.storage.local.set({
      [SITES_KEY]: sites.filter((s) => !doomed.has(s)),
      [OPTIONS_KEY]: options,
    });
    return removedOptions;
  }

  /**
   * Cleans up lists saved by older versions (full URLs, mixed case, duplicates).
   * Entries that cannot be normalized are kept as they are, never silently dropped.
   */
  async function migrateSites() {
    const [original, options] = await Promise.all([getSites(), getOptions()]);
    let moved = false;
    const seen = new Set();
    const cleaned = [];
    for (const site of original) {
      const entry = normalizeEntry(site, true) || site;
      if (entry !== site && options[site]) {
        options[entry] = { ...options[site], ...options[entry] };
        delete options[site];
        moved = true;
      }
      if (!seen.has(entry)) {
        seen.add(entry);
        cleaned.push(entry);
      }
    }
    if (cleaned.length !== original.length || cleaned.some((s, i) => s !== original[i])) {
      await chrome.storage.local.set({ [SITES_KEY]: cleaned });
    }
    if (moved) await chrome.storage.local.set({ [OPTIONS_KEY]: options });
    return cleaned;
  }

  /** Parses a JSON export (an array of strings, or { blockedSites: [...] }). */
  function parseImport(text) {
    if (text.length > MAX_IMPORT_BYTES) throw new Error("File is too large.");
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error("That file is not valid JSON.");
    }
    if (data && !Array.isArray(data) && Array.isArray(data[SITES_KEY])) data = data[SITES_KEY];
    if (!Array.isArray(data)) throw new Error("Expected a list of sites.");
    return data;
  }

  // ---------- Settings ----------

  async function getLegacy() {
    const data = await chrome.storage.local.get(LEGACY_KEY);
    return data[LEGACY_KEY] === true;
  }

  async function setLegacy(on) {
    await chrome.storage.local.set({ [LEGACY_KEY]: Boolean(on) });
  }

  // ---------- Optional PIN lock ----------

  const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
  const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

  async function hashPin(pin, salt) {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, [
      "deriveBits",
    ]);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS },
      key,
      256
    );
    return new Uint8Array(bits);
  }

  // `key` picks which PIN: LOCK_KEY (unblocking / removing sites) or APP_LOCK_KEY (opening the popup).
  async function hasLock(key = LOCK_KEY) {
    const data = await chrome.storage.local.get(key);
    return Boolean(data[key]);
  }

  async function setPin(pin, key = LOCK_KEY) {
    if (typeof pin !== "string" || pin.length < PIN_MIN_LENGTH) {
      throw new Error(`PIN must be at least ${PIN_MIN_LENGTH} characters.`);
    }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hash = await hashPin(pin, salt);
    await chrome.storage.local.set({ [key]: { salt: toBase64(salt), hash: toBase64(hash) } });
  }

  /** True if the PIN is right (or if no lock is set). */
  async function verifyPin(pin, key = LOCK_KEY) {
    const data = await chrome.storage.local.get(key);
    const lock = data[key];
    if (!lock) return true;
    try {
      const expected = fromBase64(lock.hash);
      const actual = await hashPin(String(pin), fromBase64(lock.salt));
      let diff = expected.length ^ actual.length;
      for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ (expected[i] || 0);
      return diff === 0;
    } catch {
      return false;
    }
  }

  async function clearLock(key = LOCK_KEY) {
    await chrome.storage.local.remove(key);
  }

  /**
   * Stops the browser from autofilling saved/generated passwords into a PIN box: the field is
   * read-only (so it is skipped by autofill) until the user focuses or taps it.
   */
  function protectPinInput(input) {
    input.setAttribute("autocomplete", "off");
    input.setAttribute("name", "wb-pin-entry");
    input.readOnly = true;
    const enable = () => {
      input.readOnly = false;
    };
    input.addEventListener("focus", enable, { once: true });
    input.addEventListener("pointerdown", enable, { once: true });
  }

  // ---------- Per-site options (subdomains toggle, note) ----------

  async function getOptions() {
    const data = await chrome.storage.local.get(OPTIONS_KEY);
    const options = data[OPTIONS_KEY];
    return options && typeof options === "object" && !Array.isArray(options) ? options : {};
  }

  /** Merges `patch` ({exact, note}) into the options for `entry`; empty options are dropped. */
  async function setOption(entry, patch) {
    const options = await getOptions();
    const next = { ...(options[entry] || {}) };
    if ("exact" in patch) {
      if (patch.exact) next.exact = true;
      else delete next.exact;
    }
    if ("note" in patch) {
      const note = String(patch.note || "").trim().slice(0, MAX_NOTE_LENGTH);
      if (note) next.note = note;
      else delete next.note;
    }
    if (Object.keys(next).length) options[entry] = next;
    else delete options[entry];
    await chrome.storage.local.set({ [OPTIONS_KEY]: options });
  }

  /** Allows one page (and those below it) on a blocked entry. Returns the stored exception. */
  async function addException(entry, raw) {
    // Query strings are not matched, so accepting one would allow far more than was typed.
    if (String(raw).includes("?")) throw new Error("Exceptions can't include a \"?\" part.");
    const exception = normalizeEntry(raw);
    if (!exception) throw new Error("That doesn't look like a link.");
    if (exception === entry) throw new Error("That is the blocked site itself.");
    const target = parseTarget("http://" + exception);
    const legacy = await getLegacy();
    if (!entryMatches(entry, target, undefined, legacy)) throw new Error(`The link must be part of ${entry}`);

    const options = await getOptions();
    if (!entryMatches(entry, target, options, legacy)) throw new Error("That link isn't blocked by this entry.");
    const list = exceptionsOf(options, entry);
    if (list.includes(exception)) throw new Error("That exception is already there.");
    if (list.length >= MAX_EXCEPTIONS) throw new Error(`Limit of ${MAX_EXCEPTIONS} exceptions reached.`);
    options[entry] = { ...options[entry], allow: [...list, exception] };
    await chrome.storage.local.set({ [OPTIONS_KEY]: options });
    return exception;
  }

  async function removeException(entry, exception) {
    const options = await getOptions();
    const next = { ...options[entry] };
    next.allow = exceptionsOf(options, entry).filter((x) => x !== exception);
    if (!next.allow.length) delete next.allow;
    if (Object.keys(next).length) options[entry] = next;
    else delete options[entry];
    await chrome.storage.local.set({ [OPTIONS_KEY]: options });
  }

  /** Puts back options saved earlier (used by Undo after a removal). */
  async function restoreOptions(saved) {
    const entries = Object.entries(saved || {});
    if (!entries.length) return;
    const options = await getOptions();
    for (const [entry, value] of entries) options[entry] = value;
    await chrome.storage.local.set({ [OPTIONS_KEY]: options });
  }

  return {
    SITES_KEY,
    LOCK_KEY,
    APP_LOCK_KEY,
    OPTIONS_KEY,
    LEGACY_KEY,
    MAX_SITES,
    MAX_NOTE_LENGTH,
    PIN_MIN_LENGTH,
    SYNC_MESSAGE,
    buildRules,
    flushRules,
    protectPinInput,
    getOptions,
    setOption,
    restoreOptions,
    exceptionsOf,
    addException,
    removeException,
    normalizeEntry,
    parseEntry,
    getLegacy,
    setLegacy,
    siteOf,
    findMatches,
    isBlocked,
    getSites,
    addSites,
    removeSites,
    migrateSites,
    parseImport,
    hasLock,
    setPin,
    verifyPin,
    clearLock,
  };
})();

if (typeof module !== "undefined") module.exports = WB;
