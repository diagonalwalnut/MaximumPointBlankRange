# Maximum point blank range

A rifle ballistics app for Android. Give it a load and it shows the best zero, how far you can hold dead on, how high to sight in, the bullet's path, and a drop table. It works with no signal.

- **My ammo** holds your own loads. The minimum is a bullet and a muzzle velocity.
- **Update velocity** takes an average or your chronograph shots, shows old and new side by side, and keeps history.
- **Bullet library** ships inside the app and picks up newer copies when online.
- **Learn** has short articles on the physics.
- **Back up and restore** moves your ammo to another phone.

## Work on it

```
npm install
npm test
npm start        # the screens in a browser at http://localhost:8000
```

## Build for Google Play

Needs Node 24, JDK 21 and the Android SDK (platform 37). Raise `versionCode` in `android/app/build.gradle` for every upload.

```
export KEYSTORE_PROPERTIES=/path/to/keystore.properties
npm run bundle   # android/app/build/outputs/bundle/release/app-release.aab
```

`keystore.properties` has `storeFile` (relative to itself), `storePassword`, `keyAlias` and `keyPassword`. Never commit it or the key.

## Where things are

- `js/ballistics.js`: drag tables, solver, point blank range and zero. Copied unchanged from the original page.
- `js/presets.js`: starting loads. Speeds and sight heights are estimates.
- `js/loads.js`: saved ammo, velocity history, backup rules.
- `js/bullets.js` and `data/bullets.json`: the bullet library. Rebuild the file with `tools/build-bullets.mjs`; its licenses are in `data/LICENSE.md`.
- `js/app.js`: the screens.
- `native/bridge.js`: the only code that talks to Android.
- `sw.js`: offline copy for the browser version. After changing any app file, run `npm run stamp`.

The Barlow fonts are under the SIL Open Font License (`fonts/LICENSE`).
