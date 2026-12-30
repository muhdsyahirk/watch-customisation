# Atelier · watch customiser

Design your own watch in the browser: case, bezel, dial, hour markers, hands,
text and logos, complications, crystal and bracelet. Drag parts from the trays
onto the watch, or click them.

Plain HTML, CSS and JavaScript modules. No build step and nothing to install.

## Run it on your computer

Browsers won't load JavaScript modules from a `file://` page, so serve the folder
with any static server. Python is already installed:

```powershell
python -m http.server 5173 --bind 127.0.0.1
```

Then open http://127.0.0.1:5173.

## Put it on GitHub Pages

1. Create a GitHub repository and push this folder to it.
2. In the repository, go to **Settings → Pages**. Under **Source**, pick
   **Deploy from a branch**, then choose `main` and `/ (root)`.
3. After a minute or so the site is live at `https://<your-name>.github.io/<repo>/`.

All paths are relative, so it works from a sub-folder like that.

## Where things are saved

- Your current design saves itself in this browser (IndexedDB) as you work.
- **Designs → Save** keeps named designs in this browser.
- **Designs → Download design file** gives you a `.watch.json` file that
  includes your uploaded pictures, so you can move a design to another computer.
- **Share** makes a link that holds the whole design in the URL. Uploaded
  pictures are too big for a link, so they're left out.

Nothing is sent to a server. The site only fetches its fonts from Google Fonts.

## Keys

| Key | Does |
| --- | --- |
| Ctrl+Z / Ctrl+Y | Undo / redo |
| Delete | Remove the selected marker or item |
| Arrows (Shift for bigger steps) | Nudge the selected item |
| Ctrl+D | Duplicate the selected item |
| Ctrl+S | Save to Designs |
| L | Lights off (lume) |
| P | Pose the hands at 10:10 |
| Esc | Deselect |

Hold **Shift** while dropping a marker to place it anywhere instead of on an
hour.

## Code map

```
index.html          page layout
css/app.css         dark studio theme
js/main.js          start-up, top bar, keys, drag from trays, modals
js/catalog.js       every option, the default design and the presets
js/geometry.js      case shapes and where things sit (in millimetres)
js/materials.js     metals, lume colours, gradients, textures, shadows
js/clock.js         live time, chronograph, moon phase
js/state.js         design store with undo/redo
js/storage.js       IndexedDB, uploaded images, share links, design files
js/warnings.js      "allowed, but unusual" checks, with one-click fixes
js/render/*         drawing: dial, markers, hands, case, bezel, bracelet, crystal
js/ui/*             canvas stage, trays, inspector, controls, thumbnails
```

## Milestones

1. **Done:** realistic 2D editor.
2. 3D view (Three.js, pinned through an import map).
3. Skeleton and open-heart dials with a moving balance wheel, an exhibition
   caseback, and polish.
