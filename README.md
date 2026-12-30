# PhotoCard Arena

Turn a photo into a collectible battle card. Score it on your phone, rank it
against your other cards, then fight.

No account. No server. No upload. The photo stays on the phone.

![Arena screen](docs/shots/arena.png)

## What it does

1. **Shoot or pick** a photo in the Arena tab. The camera runs inside the app.
2. **Scan.** The app reads the photo pixels and the subject on the phone.
3. **Card.** The photo becomes a card: name, type, tier, HP, four stats, three
   or four moves, rarity, card number. Legendary and Epic cards get a holo
   frame.
4. **Binder.** Cards rank themselves into S / A / B / C tiers and a
   leaderboard. This updates on every add or delete.
5. **Battle.** Pick a card, fight a rival card, win XP and a streak.
6. **Daily pack.** Three sample cards on the first open of each day.
7. **Export.** Save the card as a PNG to `Pictures/PhotoCardArena`, or send it
   with the Android share sheet.

| Card | Tier board |
| --- | --- |
| ![Card screen](docs/shots/card.png) | ![Binder](docs/shots/binder.png) |

| Battle | Daily pack |
| --- | --- |
| ![Battle](docs/shots/battle.png) | ![Pack](docs/shots/pack.png) |

> The screenshots above are rendered from the real React Native components in a
> browser harness (`web/`), because this machine has no Android emulator. The
> Android build is separate, see below. Fonts, layout and colours are the same.
> Screenshots from a real phone are still to do.

## Install the APK

1. Copy one APK to the phone:
   - `dist/PhotoCardArena-debug.apk` — debug build, needs Metro to run.
   - `dist/PhotoCardArena-release.apk` — JS bundled inside, runs on its own.
2. On the phone, open the file and allow "Install unknown apps" for the app you
   open it with.
3. Open **PhotoCard Arena**.

The release APK is signed with the debug key, so it installs on your phone but
it is not a Play Store upload. Make a real key before you publish.

The release APK is about 28 MB (arm64-v8a only). The debug APK is about
46 MB. The launcher icon is a real PhotoCard Arena icon now, not the default
Android robot.

### Build it yourself

Needs Node 18+, JDK 17 or 21, and the Android SDK with platform 35.

```bash
npm install
cd android
./gradlew assembleDebug     # android/app/build/outputs/apk/debug/app-debug.apk
./gradlew assembleRelease   # bundles the JS, same output folder, release/
```

The build ships only `arm64-v8a`. If you need an x86 emulator build, set
`reactNativeArchitectures=armeabi-v7a,arm64-v8a,x86,x86_64` in
`android/gradle.properties` and widen the `abiFilters` in
`android/app/build.gradle`.

`android/local.properties` must point at your SDK:

```
sdk.dir=C\:\\Users\\YOU\\AppData\\Local\\Android\\Sdk
```

## Permissions

| Permission | Why | If you say no |
| --- | --- | --- |
| `CAMERA` | Take the photo for the card. The preview is inside the app. | The Arena shows a "No camera? No problem." panel. You can still pick a photo from the gallery. If you picked "Don't allow" twice, it offers **Open settings**. |
| `WRITE_EXTERNAL_STORAGE` (Android 9 and older only) | Put the card PNG in `Pictures/PhotoCardArena`. | Save stops with a note. Sharing still works. |
| `VIBRATE` | Small tap feedback. | Nothing breaks. |

There is no storage, contacts, location or internet permission in the manifest.
The gallery uses the system photo picker (`ACTION_GET_CONTENT`), so the app does
not get read access to your whole library.

The app saves photos it uses in its own private folder (`files/cards`), and the
JSON binder in `files/arena-store.json`. Both go away when you uninstall.

## How the score works

Everything is computed on the phone, in Kotlin and TypeScript. Nothing is sent
anywhere.

### Photo quality (0–100)

`ImageAnalyzer.kt` decodes a 320 px copy of the photo and measures real pixels:

| Score | Measure | Weight |
| --- | --- | --- |
| Sharpness | Laplacian variance (edge energy), log-scaled | 30% |
| Light | Mean brightness against 142/255, minus clipped shadows and highlights | 18% |
| Contrast | Standard deviation of brightness | 18% |
| Colour | Mean saturation plus colourfulness | 17% |
| Framing | How much detail sits away from the centre | 17% |

### Type (subject)

The app runs **ML Kit Image Labeling with the bundled model**
(`com.google.mlkit:image-labeling:17.0.9`). The model file ships inside the APK,
so labels work with no network and no Play Services. Labels are mapped to ten
card types in `src/lib/scoring.ts` (Food, Person, Pet, Sky, Plant, Building,
Document, Street, Artifact, Night).

If the detector returns nothing useful (weak labels, no model, a photo of a
blank wall), the app falls back to colour and light: dark photo → Night, flat
grey → Document, green → Plant, blue → Sky, warm → Food, else Street. The card
screen shows which one was used (`ML Kit · 88%` or `Colour + light · 40%`).

### Power, tier and rarity

```
basePower = quality × 0.58 + (50 + confidence × 50) × 0.2 + timeScore × 0.22 + labelVariety
power     = round(basePower × 10)          // 0–1000
```

- Tiers: S ≥ 880, A ≥ 780, B ≥ 660, else C.
- Rarity: Legendary ≥ 91, Epic ≥ 82, Rare ≥ 72, Uncommon ≥ 59, else Common
  (base power, plus 3 when detection confidence is above 70%).
- Time of day comes from the capture time, or the EXIF time for gallery photos:
  Golden Hour 100, Dawn 86, Blue Hour 84, Morning 78, Midday 70, Nightfall 62,
  Late Night 44.
- HP = 40 + power × 0.09. ATK, DEF, SPD and LCK come from the quality scores
  and the detection confidence.

Names, titles, moves and flavour text are generated from a seeded random number
based on the photo, so the same photo always makes the same card.

## Battles

Two cards fight one round at a time. The faster card strikes first. Damage comes
from ATK, the chosen move's power and a small luck roll, and the defender's DEF
cuts it. A win gives 36 XP plus a rarity bonus, a draw 18, a loss 10. Levels need
120 XP plus 90 for each level after that.

## Privacy

- No network permission, no analytics, no accounts.
- The photo is copied at 1600 px into the app's private folder.
- Exported PNGs go to `Pictures/PhotoCardArena` only when you tap **Save PNG**.
- Deleting a card deletes its photo.

## Project layout

```
src/lib/        scoring, card building, names, battle, sample pack (pure TypeScript, unit tested)
src/screens/    Capture, Scan, Result, Binder, Battle
src/components/ CardView, CameraStage, daily pack, buttons, frame
src/state/      ArenaProvider: reducer, ranking, save/load
src/native/     typed bridge to the Kotlin module
android/app/src/main/java/com/photocardarena/
                ImageAnalyzer, ArenaNativeModule, ArenaCameraView, package
web/            browser harness used only for the screenshots
__tests__/      27 Jest tests for scoring, cards, battle, save state
```

## Checks that passed

- `npx tsc --noEmit` — clean, strict TypeScript.
- `npx jest` — 27 tests pass.
- `./gradlew assembleDebug` and `./gradlew assembleRelease` — APKs built.

Still needs a real phone: camera permission prompt and preview, photo capture,
ML Kit labels on real photos, PNG save and share sheet, haptics, and the app on
a small and a large screen.
