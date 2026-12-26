# Maximum point blank range

A rifle ballistics app. Pick a rifle and a cartridge and it shows the best zero, how far you can hold dead on, how high to sight in, the bullet's path, and a drop table. It installs on a phone or computer and works with no signal.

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
- `js/presets.js`: starting rifles, cartridges and bullets. Speeds and sight heights are estimates; everything can be edited in the app.
- `js/library.js`: how rifles, cartridges and bullets link, allowed range for each number, and restoring from a backup.
- `js/app.js`: the screen.
- `sw.js`: offline copy for the web version. After changing any app file, run `npm run stamp` so installed copies update.

## Android app

`android/` wraps these same files as a native app, with nothing to host and no permissions. It needs JDK 17 or newer and the Android SDK (platform 36).

```
cd android
./gradlew assembleDebug      # an APK to try on a phone
./gradlew bundleRelease      # app/build/outputs/bundle/release/app-release.aab, for Play
```

A release build is signed when `android/keystore.properties` exists:

```
storeFile=../release/upload-key.jks
keyAlias=upload
storePassword=...
```

That file and the key are ignored by git. Keep them private and backed up. For each Play upload, raise `versionCode` in `android/app/build.gradle`. Store text and images are in `android/play-store/`.

## Rifles, cartridges and bullets

- A rifle has a chambering, and shows every cartridge in that chambering. A 5.56 rifle also shows .223.
- A cartridge has a bullet and an average muzzle velocity. Factory loads can have a product name; hand loads have powder, charge, brass and primer.
- A bullet has a weight, diameter and ballistic coefficient. It is its own record, so many cartridges can share it.

Everything is saved on the device. "Back up" and "Restore" move it between devices.

The Barlow fonts are under the SIL Open Font License (`fonts/LICENSE`).
