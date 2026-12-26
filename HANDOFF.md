# Handoff: Point Blank 1.5

Delete this file when 1.5 ships.

## The job

Add rifles, cartridges and shared bullets to the 1.4 app, and release it as 1.5. The request, in short: a rifle can have many cartridges; a cartridge has a bullet, powder charge, brass and primer, and an average muzzle velocity; one bullet can be in many cartridges; factory loads and hand loads both work; picking a rifle and cartridge should feel seamless.

## Where things stand

- This branch, `claude/peaceful-sagan-wtghcd`, now holds the 1.4 app (versionCode 5) exactly as on `android-app`, merged in with full history. **No 1.5 feature code is written on it yet.**
- An earlier, separate version of rifles and cartridges is at commit `9414180`, for reference. See `js/library.js`, `js/app.js` and `test/app.test.js` there. It was built on the old web app, so it lacks My ammo, velocity history, the bullet library and Learn. Reuse its ideas, not its Android project.
- `js/ballistics.js` is the same in both. Leave the math unchanged.

## Do not upload the packages made in this session

`point-blank-1.0.0.aab` and `point-blank-1.5-build6.aab` came from that separate version. They lack 1.4's features, store data in a different place, and are signed with a new key. Sign 1.5 with the key used for earlier uploads. None of them, nor 1.4, has been checked on a real Android device in this session.

## Two bugs found in 1.4 by reading the code

1. `Update velocity` and `Edit details` on the Calculator have `hidden` in `index.html`, and nothing in `js/app.js` ever shows them. The estimate note tells people to tap Update velocity.
2. `clean()` in `js/loads.js` drops `bulletId`, so the link to a library bullet is lost when the app restarts. Older saved ammo can be relinked by matching `bulletName` to `label(bullet)`.

## Suggested design (not built or tested)

- **Rifle:** name, chambering, barrel, sight height, sight-in distance.
- **Ammo:** the 1.4 entry plus chambering, `bulletId` and a factory product name. It keeps its vital zone, velocity history and notes. Sight height and sight-in distance move to the rifle.
- **Matching:** a rifle shows ammo in its chambering, and a 5.56 rifle also shows .223, never the reverse. If either chambering is blank, show the ammo anyway so nothing is hidden.
- **A rifle stays optional.** A bullet and a velocity are still the minimum. With no rifle, use one shared sight height and sight-in distance.
- **Remember pairs:** each rifle's last ammo, and each ammo's last rifle.
- **Shared bullets:** correcting one of your own bullets updates all ammo that uses it, after a warning. A changed weight makes a new bullet.
- **Editor:** entering a chambering sets the caliber filter. Show powder, charge, brass and primer for hand loads, and product for factory loads.

## Must not break

- Saved 1.4 ammo (`mpbr.loads`, `mpbr.bullets`, `mpbr.last`) and 1.4 backup files must carry over with every number and result the same. The old entries have rifle as a text note, plus their own sight height and sight-in distance, so two entries with the same rifle name can disagree. Make separate rifles in that case. Leave the old saved copy in place.
- A restore never overwrites anything already on the phone.
- No sample loads. 1.4 removed them on purpose.
- The app never suggests or checks load data.

## Release convention

- `versionName` goes up by a tenth and `versionCode` by one: 1.4 (5), then 1.5 (6).
- Name the upload `point-blank-1.5-build6.aab`.
- End the commit message with `Version 1.5 (versionCode 6).`
- Run `npm run stamp` after changing app files, then `npm test`. Build steps are in `README.md`.

The wider 1.5 plan (weather, wind, slopes, factory ammo list, My zero) is in the owner's "Point Blank: next version plan" document. This job covers only rifles, cartridges and bullets. Store text and form answers are in "Point Blank: Play Store release kit".
