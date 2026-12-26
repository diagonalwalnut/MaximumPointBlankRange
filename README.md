# Maximum point blank range

A rifle ballistics app for Android. Give it a load and it shows the best zero, how far you can hold dead on, how high to sight in, the bullet's path, and a drop table. It works with no signal.

- **Rifles and ammo** holds your rifles and loads. A rifle shows every load in its cartridge, one bullet can be in many loads, and factory and hand loads both work. The minimum is a bullet and a muzzle velocity; a rifle is optional.
- **Zero** is the best one for the most range, or one you already have, kept with the conditions you set it in.
- **Today's conditions** adds weather, wind drift and slopes. **Dial a distance** gives scope clicks. Left blank, results are the same as 1.4.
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
- `js/shot.js`: 1.5's additions to the math: measured air, your own zero, slopes, wind drift, dialing, powder temperature.
- `js/loads.js`: saved ammo and velocity history.
- `js/library.js`: rifles, ammo and bullets together, the move from 1.4, backups.
- `js/weather.js`: the US National Weather Service, asked only on a tap. `PlacePlugin.java` gives approximate location and address lookup.
- `js/bullets.js` and `data/bullets.json`: the bullet library. Rebuild the file with `tools/build-bullets.mjs`; its licenses are in `data/LICENSE.md`.
- `data/factory.json`: factory ammo, each load checked against its maker's page (`page`).
- `js/app.js`: the screens.
- `native/bridge.js`: the only code that talks to Android.
- `sw.js`: offline copy for the browser version. After changing any app file, run `npm run stamp`.

The Barlow fonts are under the SIL Open Font License (`fonts/LICENSE`).
