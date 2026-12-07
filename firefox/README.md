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
- **Optional PIN lock** for removing and unblocking sites, plus a separate **popup PIN**.
- Light and dark themes, and a greeting that changes with the time of day.

## Screenshots

### Popup

<img src="screenshots/Screenshot%202026-12-07%20031337.png" alt="Firefox: popup" width="360">

### PIN settings

<img src="screenshots/Screenshot%202026-12-07%20031355.png" alt="Firefox: pin settings" width="360">

### Block page

<img src="screenshots/Screenshot%202026-12-07%20031422.png" alt="Firefox: block page" width="700">

### Site options

<img src="screenshots/Screenshot%202026-12-07%20031445.png" alt="Firefox: site options" width="360">

### Note on the block page

<img src="screenshots/Screenshot%202026-12-07%20031511.png" alt="Firefox: note on the block page" width="700">

## Installation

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

## Good to know

- The PINs are there to add friction, not security. Removing the extension resets everything.
- The popup PIN only protects the popup. To require a PIN for unblocking from the block page, turn on the PIN lock.
- Query strings are ignored: `youtube.com/watch?v=abc` blocks every `youtube.com/watch` page.
- Export saves the list of sites only, not notes, exceptions, subdomain settings or PINs.
- An exception applies to the exact host you type (and `www.`), cannot include a `?` part, and does not override a more specific blocked entry. Each site can have up to 20.
- Only pages you navigate to are blocked, not content embedded in other pages.
- The list can hold up to 1000 sites.

## Privacy

Your block list, notes and PIN hashes are kept in your browser's local extension storage. WebBlock has no analytics and sends nothing to any server.

## License

[MIT](../LICENSE) © 2026 cozyreplay
