# Maximum point blank range

A rifle ballistics app for Android. Give it a load and it shows the best zero, how far you can hold dead on, how high to sight in, the bullet's path, and a drop table. It works with no signal.

- **My ammo** holds your own loads. The minimum is a bullet and a muzzle velocity.
- **Update velocity** takes an average or your chronograph shots, shows old and new side by side, and keeps history.
- **Bullet library** ships inside the app and picks up newer copies when online.
- **Conditions** covers altitude, temperature, pressure, humidity, wind and slope. **Get weather** fills them from the US National Weather Service.
- **Zero** can be the best one the app works out, or your own. **Dial for a distance** gives MOA or MIL and clicks.
- **Factory loads** fill in the bullet and box speed. **My rifles** remembers sight height and sight-in distance.
- **Map** marks your spot and the target on USGS maps (US), and gives distance, slope, wind and scope settings. Spots can be saved.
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

- `js/ballistics.js`: drag tables, solver, point blank range and zero, from the original page. The one addition is a slope, which changes nothing when it is level.
- `js/shot.js`: measured air, your own zero, wind drift, powder temperature and dialing, around the solver.
- `js/weather.js`: the weather request. Coordinates are rounded to about 2 km before they are sent.
- `js/map.js` and `js/geo.js`: the Map screen, its elevation lookup and saved map pictures. `vendor/` holds Leaflet 1.9.4.
- `android/.../AddressPlugin.java`: the phone's own address lookup.
- `data/factory.json`: box speeds. Edit `tools/factory-rows.txt` and run `node tools/build-factory.mjs`.
- `js/loads.js`: saved ammo, velocity history, backup rules.
- `js/bullets.js` and `data/bullets.json`: the bullet library. Rebuild the file with `tools/build-bullets.mjs`; its licenses are in `data/LICENSE.md`.
- `js/app.js`: the screens.
- `native/bridge.js`: the only code that talks to Android.
- `sw.js`: offline copy for the browser version. After changing any app file, run `npm run stamp`.

The Barlow fonts are under the SIL Open Font License (`fonts/LICENSE`).
