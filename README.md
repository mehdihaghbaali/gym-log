# Gym Log

Offline workout log for iPhone (installable web app). Open https://mehdihaghbaali.github.io/gym-log/ in Safari → Share → Add to Home Screen.

All logged data stays on the phone (localStorage). Nothing personal is stored in this repo. Sync with the Claude tracker by copy/paste of a backup (Check-in tab).

When `index.html` changes, bump `VERSION` in `sw.js` so installed copies update.

## Editing

The app is built from `src/`: `program.js` holds the plan, `app.js` the interface. Run `python3 src/build.py` to rebuild `index.html`, and `python3 src/build.py claude OUT.html` for the Claude tracker edition. Never rename the storage key in `src/store.pwa.js`.
