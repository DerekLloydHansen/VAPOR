# VAPOR

A web app for drawing VAPOR (Visualizing Attack Patterns for Operational Risk) diagrams. It is a set of plain files with no build step. Signing in is optional, and the small server for it is in `server/`. Open `index.html` in a browser, or put the folder on any static host such as GitHub Pages.

| File | What it holds |
| --- | --- |
| `about.html` | The About page: what VAPOR is, the articles and the contributors. Its picture is `images/example.svg` |
| `examples.html` | The Examples page: a link to the 101 Attack Patterns site with four of its diagrams, and the case studies. The four diagrams load from that site (`/attack-patterns/diagrams/`) |
| `case-studies/` | The case study files: one PDF for each case, and each diagram as `json`, `pdf` and `svg` (the small picture on the page) |
| `js/header.js` | The "Saved in this browser" note on the Examples, About and icon credits pages. The header itself is written out in all four `.html` files, so change it in each of them |
| `images/favicon.svg` | The icon in the browser tab. `favicon.png` is for browsers that cannot show the SVG, and `apple-touch-icon.png` is for iPhone and iPad home screens |
| `credits.html` | The icon credits. The sidebar links to a section of this page for each icon that came from a library |
| `js/icons.js` | The 69 VAPOR icons. 31 come from the introduction slides, one of them (DoS) redrawn. Wait and Network Device were drawn for VAPOR. The other 36 come from open source libraries and are listed in `credits.html` |
| `js/guide.js` | When to use each icon, the search words, and the attack type suggestions. Edit this to change the advice. |
| `js/check.js` | The feedback rules |
| `js/model.js` | The diagram file format |
| `js/render.js` | Layout and drawing, shared by the editor and the exports |
| `js/files.js` | Export of PNG, SVG and VAPOR files, and opening any exported file |
| `js/pdf.js` | The portrait PDF export |
| `js/examples.js` | The diagram that people see on their first visit |
| `js/extra/` | Extra icons that show up in searches: Tabler Icons (MIT), and technical selections from Material Design Icons and IBM Carbon (both Apache 2.0). See `js/extra/LICENSES.txt`. `products.js` holds products by name, drawn with general icons. |
| `js/account.js` | The login, and saving to a student's account. The 101 Attack Patterns site loads this same file |
| `server/` | The server for the login, which runs on Cloudflare. Its `README.md` says how to set it up |
| `js/app.js` | The editor itself |

## Editing

Point at an object and drag one of its blue arrows to another object to connect them, or use Draw arrow and click the two objects. Drag a corner to resize an icon. Drag something off the white canvas to remove it. Double-click a text box to type in it.

Every diagram is saved in the browser as you work, and in the account of anyone who is signed in. Each one is either in a tab or under "Saved for later" in the Open window. Closing a tab asks whether to save the diagram for later or delete it. Several windows of the same browser stay in step.

## Linking to a diagram

Add `?open=` and the path of a diagram file to the address, such as `https://dereklloydhansen.github.io/VAPOR/?open=/attack-patterns/diagrams/json/26.json`. The file has to be on the same website as the app. Any file that the app exports works. Each person gets their own copy in a new tab beside the diagrams they already have, and opening the same link again returns to that copy.

To open several diagrams at once, repeat it: `?open=case-studies/json/mirai-part-1-build-the-botnet.json&open=case-studies/json/mirai-part-2-take-down-dyn.json`. Each one gets its own tab.

## Crediting an icon

When you add an icon from a library, give it a `src` in `js/icons.js` (and a `by` with the creator's name if it is from Noun Project), add that library's name to `SOURCES` in `js/app.js`, and add a section with the same `id` to `credits.html`. Put the license text in `js/extra/LICENSES.txt`.

## Publishing a change

Browsers keep a copy of each file for a while. When you change any file, also change the `v=` number on every line of `index.html`, `about.html`, `examples.html` and `credits.html` that has one, so that visitors get all the new files together.

## Trademarks

Docker is a trademark or registered trademark of Docker, Inc. in the United States and/or other countries. Windows is a trademark of the Microsoft group of companies. VAPOR uses these names only to refer to the products. It does not include their logos and is not affiliated with or endorsed by either company.
