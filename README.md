<p align="center">
  <img src="WebBlockNewIcon.png" alt="WebBlock logo" width="200">
</p>

<h1 align="center">WebBlock</h1>

<p align="center">Block distracting websites with one click. For Firefox and Chrome.</p>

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

### Firefox

![Block page with the WebBlock popup open](firefox/screenshots/Screenshot%202026-12-07%20031422.png)

| Popup | PIN settings |
| :---: | :---: |
| ![Popup with an empty block list](firefox/screenshots/Screenshot%202026-12-07%20031337.png) | ![PIN lock and popup PIN settings](firefox/screenshots/Screenshot%202026-12-07%20031355.png) |
| **Site options** | **Note on the block page** |
| ![Subdomain and note options for a blocked site](firefox/screenshots/Screenshot%202026-12-07%20031445.png) | ![Custom note shown on the block page](firefox/screenshots/Screenshot%202026-12-07%20031511.png) |

### Chrome

![Block page with the WebBlock popup open](chrome/screenshots/Screenshot%202026-12-07%20031650.png)

| Popup | PIN settings |
| :---: | :---: |
| ![Popup with an empty block list](chrome/screenshots/Screenshot%202026-12-07%20031629.png) | ![PIN lock and popup PIN settings](chrome/screenshots/Screenshot%202026-12-07%20031636.png) |
| **Site options** | **Note on the block page** |
| ![Subdomain and note options for a blocked site](chrome/screenshots/Screenshot%202026-12-07%20031701.png) | ![Custom note shown on the block page](chrome/screenshots/Screenshot%202026-12-07%20031717.png) |

## Installation

### Firefox

Requires Firefox 78 or later. To run this version from source:

1. Download or clone this repository.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on** and select `firefox/manifest.json`.

A temporary add-on is removed when Firefox closes.

### Chrome

Requires Chrome 102 or later. WebBlock is not on the Chrome Web Store, so load it from source:

1. Download or clone this repository.
2. Open `chrome://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the `chrome` folder.

## Usage

1. Click the WebBlock icon in the toolbar.
2. Type a site such as `reddit.com` and press **Block**.
3. Use **Options** next to a site to change subdomain blocking, add a note or add exceptions.
4. To allow a link, type it under **Exceptions** and press **Allow**. Pages below that link are allowed too.

## Good to know

- The PINs are there to add friction, not security. Removing the extension resets everything.
- The popup PIN only protects the popup. To require a PIN for unblocking from the block page, turn on the PIN lock.
- By default query strings are ignored: `youtube.com/watch?v=abc` blocks every `youtube.com/watch` page, and a bare word such as `reddit` blocks nothing.
- With **Version 1.1 matching** on, a bare word blocks any address containing it, and a query must match (parameters in the order written). Turn it on if you are upgrading from 1.1 and relied on either.
- Queries are kept for entries saved by 1.1, and for entries added while the setting is on.
- Export saves the list of sites only, not notes, exceptions, subdomain settings or PINs.
- An exception applies to the exact host you type (and `www.`), cannot include a `?` part, and does not override a more specific blocked entry. Each site can have up to 20.
- Only pages you navigate to are blocked, not content embedded in other pages.
- The list can hold up to 1000 sites.

## Privacy

Your block list, notes and PIN hashes are kept in your browser's local extension storage. WebBlock has no analytics and sends nothing to any server.

## Project layout

- [`firefox/`](firefox/): Firefox version (Manifest V2). See its [README](firefox/README.md).
- [`chrome/`](chrome/): Chrome version (Manifest V3). See its [README](chrome/README.md).

The two folders share most of their code, so a fix in one usually belongs in the other too.

## License

[MIT](LICENSE) © 2026 cozyreplay
