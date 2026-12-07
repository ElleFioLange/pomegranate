# Example patches

Pomegranate's file browser shows this folder until you pick a folder of your own, and its
**examples** button (beside refresh) comes back here any time.

Add examples by dropping files in this folder:

- `.js` Hydra patches, listed in the patch browser (subfolders work too)
- `.mjs` Poiesis configs, listed in the config browser
- images, videos and scripts the examples load by name, like `s0.initImage('reds.png')`

They ship with the app. In a built app the folder is read-only, so Save Patch on an example asks
where to save your copy; in `pnpm dev` it saves back here.
