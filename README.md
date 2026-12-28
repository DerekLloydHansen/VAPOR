# VAPOR

A web app for drawing VAPOR (Visualizing Attack Patterns for Operational Risk) diagrams. It is a set of plain files with no build step, no server and no accounts. Open `index.html` in a browser, or put the folder on any static host such as GitHub Pages.

| File | What it holds |
| --- | --- |
| `js/icons.js` | The 62 VAPOR icons, taken from the introduction slides |
| `js/guide.js` | When to use each icon, the search words, and the attack type suggestions. Edit this to change the advice. |
| `js/check.js` | The feedback rules |
| `js/model.js` | The diagram file format |
| `js/render.js` | Layout and drawing, shared by the editor and the exports |
| `js/files.js` | Export and import of PNG, SVG and VAPOR files |
| `js/examples.js` | The worked examples from the slides |
| `js/extra-icons.js` | Extra icons from Tabler Icons (MIT License, see `js/extra-icons.LICENSE.txt`) |
| `js/app.js` | The editor itself |

## Editing

Point at an object and drag one of its blue arrows to another object to connect them, or use Draw arrow and click the two objects. Drag a corner to resize an icon. Double-click a text box to type in it.
