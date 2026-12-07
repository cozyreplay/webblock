<p align="center">
  <img src="../WebBlockNewIcon.png" alt="WebBlock logo" width="200">
</p>

<h1 align="center">WebBlock for Firefox</h1>

<p align="center">Block distracting websites with one click.</p>

## Features

- **Block a site** by typing it in, or block the current one from the popup.
- **Block just part of a site** with a path, such as `reddit.com/r/funny`.
- **Choose whether subdomains are blocked** for each site (they are by default).
- **Allow specific links** on a blocked site, such as `reddit.com/r/kanye`.
- **Leave yourself a note** that appears on the block page.
- **Unblock from the block page**, or go back.
- **Undo** a removal, and **search** the list once it has more than 8 sites.
- **Export and import** your list as JSON.
- **Version 1.1 matching** (optional, off by default): in Settings, behind the cog icon.
- **Optional PIN lock** for removing and unblocking sites, plus a separate **popup PIN**.
- Light and dark themes, and a greeting that changes with the time of day.

## Screenshots

![Block page with a custom note, with the popup open](screenshots/Screenshot%202026-12-07%20040212.png)

| Popup | PIN settings |
| :---: | :---: |
| ![Popup with one blocked site](screenshots/Screenshot%202026-12-07%20040101.png) | ![PIN lock and popup PIN settings](screenshots/Screenshot%202026-12-07%20040506.png) |
| **Site options** | **Exceptions** |
| ![Subdomain and note options for a blocked site](screenshots/Screenshot%202026-12-07%20040529.png) | ![Adding a link that stays allowed](screenshots/Screenshot%202026-12-07%20040253.png) |
| **Settings** | **Block page** |
| ![Version 1.1 matching setting](screenshots/Screenshot%202026-12-07%20040259.png) | ![Block page without a note](screenshots/Screenshot%202026-12-07%20040233.png) |

## Installation

- **Firefox:** [get WebBlock from Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/webblock/)
- **Chrome:** [Chrome Web Store](#) (coming soon)

### From source

Requires Firefox 78 or later. To run this version from source:

1. Download or clone this repository.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on** and select `firefox/manifest.json`.

A temporary add-on is removed when Firefox closes.

## Usage

1. Click the WebBlock icon in the toolbar.
2. Type a site such as `reddit.com` and press **Block**.
3. Use **Options** next to a site to change subdomain blocking, add a note or add exceptions.
4. To allow a link, type it under **Exceptions** and press **Allow**. Pages below that link are allowed too.

## Permissions

| Permission | Why it is needed |
|---|---|
| `storage` | Save your list and settings |
| `webRequest`, `webRequestBlocking` | Redirect blocked sites to the block page |
| `<all_urls>` | You can block any site |

## Exceptions

An exception keeps one link available on a site that is otherwise blocked. For example, block `reddit.com` and allow `reddit.com/r/kanye`.

1. Click **Options** next to the blocked site.
2. Type the link under **Exceptions** and press **Allow**.

- Pages below the link are allowed too (`/r/kanye/comments`), but similar names (`/r/kanyewest`) stay blocked.
- An exception covers the host you type and `www.`, so `old.reddit.com/r/kanye` needs its own.
- Links with a `?` part cannot be added.
- With the PIN lock on, changing exceptions needs the PIN.

## Version 1.1 matching

Click the cog icon in the popup to open Settings. This option is **off by default**. Turn it on if you are upgrading from 1.1 and your list relies on how it matched.

| Entry | Off | On |
|---|---|---|
| `reddit` | Blocks nothing | Blocks any address containing `reddit` |
| `youtube.com/watch?v=abc` | Blocks every `youtube.com/watch` page | Blocks only that video |

## Good to know

- The PINs are there to add friction, not security. Removing the extension resets everything.
- The popup PIN only protects the popup. To require a PIN for unblocking from the block page, turn on the PIN lock.
- Queries are kept for entries saved by 1.1, and for entries added while the setting is on.
- Export saves the list of sites only, not notes, exceptions, subdomain settings or PINs.
- An exception does not override a more specific blocked entry. Each site can have up to 20.
- Only pages you navigate to are blocked, not content embedded in other pages.
- The list can hold up to 1000 sites.

## Privacy

Your block list, notes and PIN hashes are kept in your browser's local extension storage. WebBlock has no analytics and sends nothing to any server.

## License

[MIT](../LICENSE)
