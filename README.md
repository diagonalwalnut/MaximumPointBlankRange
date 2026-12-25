# Maximum point blank range

A rifle ballistics app. Give it a load and it shows the best zero, how far you can hold dead on, how high to sight in, the bullet's path, and a drop table. It installs on a phone or computer and works with no signal.

## Run it

```
npm start        # then open http://localhost:8000
npm test
```

There is nothing to build and there are no packages to install.

## Put it on your phone

It has to be served over HTTPS. With GitHub Pages: Settings, Pages, "Deploy from a branch", choose the branch and the `/ (root)` folder. Open the address it gives you, then:

- iPhone: in Safari, Share, Add to Home Screen.
- Android: in Chrome, menu, Install app.

## Where things are

- `js/ballistics.js`: drag tables, solver, point blank range and zero. Copied unchanged from the original page.
- `js/presets.js`: starting loads. Speeds and sight heights are estimates; every field can be edited in the app.
- `js/loads.js`: allowed range for each field, and restoring from a backup.
- `js/app.js`: the screen.
- `sw.js`: offline copy. After changing any app file, run `npm run stamp` so installed copies update.

Saved loads live on the device. "Back up loads" and "Restore loads" move them between devices.

The Barlow fonts are under the SIL Open Font License (`fonts/LICENSE`).
