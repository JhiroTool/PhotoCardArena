# PhotoCard Arena

Turn a photo into a collectible battle card. Score it on your phone, rank it in
your binder, battle a rival or a friend, and sync the binder to your account.

You can use the app offline as a guest. Sign in to sync cards, photos, XP and
streaks across phones, and to battle friends online.

![Arena screen](docs/shots/arena.png)

## What it does

1. **Shoot or pick** a photo in the Arena tab. The camera runs inside the app.
2. **Scan.** The app reads the photo pixels and the subject on the phone.
3. **Card.** The photo becomes a card: name, type, tier, HP, four stats, three
   or four moves, rarity, card number. Legendary and Epic cards get a holo
   frame.
4. **Binder.** Cards rank themselves into S / A / B / C tiers and a
   leaderboard. This updates on every add or delete.
5. **Battle.** Pick a card and fight a random rival card. Win XP and a streak.
6. **Friend battle.** Sign in, make a room, share the six-letter code. Both
   players pick moves and see the same live battle.
7. **Daily pack.** Three sample cards on the first open of each day.
8. **Export.** Save the card as a PNG to `Pictures/PhotoCardArena`, or send it
   with the Android share sheet.
9. **Cloud sync.** With an account, cards, photos, XP, wins, streak and pack
   date follow you to a new phone.

| Card | Tier board |
| --- | --- |
| ![Card screen](docs/shots/card.png) | ![Binder](docs/shots/binder.png) |

| Battle | Daily pack |
| --- | --- |
| ![Battle](docs/shots/battle.png) | ![Pack](docs/shots/pack.png) |

> The screenshots above are rendered from the real React Native components in a
> browser harness (`web/`), because this machine has no Android emulator.

## Install the APK

Download the beta APK from the GitHub release page:

https://github.com/JhiroTool/PhotoCardArena/releases

On the phone, open the file and allow "Install unknown apps" for the app you
open it with. Then open **PhotoCard Arena**.

The release APK is signed with a private release key (kept outside git). Keep
`android/app/release.keystore` and `android/keystore.properties` safe: you need
the same key for every future update. If the properties file is missing, a
release build falls back to the debug key.

### Build it yourself

Needs Node 18+, JDK 17 or 21, and the Android SDK with platform 35.

```bash
npm install
cd android
./gradlew assembleDebug     # android/app/build/outputs/apk/debug/app-debug.apk
./gradlew assembleRelease   # bundles the JS, output in build/outputs/apk/release/
```

`android/keystore.properties` holds the release key settings:

```properties
storeFile=release.keystore
storePassword=YOUR_PASSWORD
keyAlias=photocardarena
keyPassword=YOUR_PASSWORD
```

The APK includes `armeabi-v7a` and `arm64-v8a`. `android/local.properties` must
point at your SDK:

```
sdk.dir=C\:\\Users\\YOU\\AppData\\Local\\Android\\Sdk
```

## Permissions

| Permission | Why | If you say no |
| --- | --- | --- |
| `CAMERA` | Take the photo for the card. The preview is inside the app. | The Arena shows a "No camera? No problem." panel. You can still pick a photo from the gallery. If you picked "Don't allow" twice, it offers **Open settings**. |
| `WRITE_EXTERNAL_STORAGE` (Android 9 and older only) | Put the card PNG in `Pictures/PhotoCardArena`. | Save stops with a note. Sharing still works. |
| `VIBRATE` | Small tap feedback. | Nothing breaks. |
| `INTERNET`, `ACCESS_NETWORK_STATE` (added by the Supabase library) | Sign in, cloud sync and friend battles. | Guest mode still works offline. |

The gallery uses the system photo picker (`ACTION_GET_CONTENT`), so the app does
not get read access to your whole library.

The app saves photos it uses in its own private folder (`files/cards`), and the
JSON binder in `files/arena-store.json`. Both go away when you uninstall.

## Accounts, sync and privacy

- Sign in or sign up with email and password. **Forgot password?** sends a
  reset link to your email. If email confirmation is on, sign up asks you to
  open the link first.
- Cards and delete markers sync with the `cards` and `deleted_cards` tables.
  Card photos upload to the `card-art` storage bucket. Deleted cards stay gone
  on every phone.
- XP, wins, losses, streak, best streak, battle count and pack date sync through
  `merge_profile_stats`. It keeps the larger counter from each phone, so two
  phones add up.
- Friend battle rooms are visible only to the host and the guest. A guest joins
  with the code through `join_battle_room`.
- **Delete account** (top bar, signed in) removes the account, cards, photos,
  progress and battle rooms from Supabase and clears this phone.

Read the full policy in [PRIVACY.md](PRIVACY.md) (public link:
https://github.com/JhiroTool/PhotoCardArena/blob/main/PRIVACY.md).

## How the score works

Everything is computed on the phone, in Kotlin and TypeScript. The photo is
uploaded only when you sign in and the card syncs.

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
so labels work with no network and no Play Services. Labels map to ten card
types in `src/lib/scoring.ts`. If the detector returns nothing useful, the app
falls back to colour and light. The card screen shows which one was used.

### Power, tier and rarity

```
basePower = quality × 0.58 + (50 + confidence × 50) × 0.2 + timeScore × 0.22 + labelVariety
power     = round(basePower × 10)          // 0–1000
```

- Tiers: S ≥ 880, A ≥ 780, B ≥ 660, else C.
- Rarity: Legendary ≥ 91, Epic ≥ 82, Rare ≥ 72, Uncommon ≥ 59, else Common
  (base power, plus 3 when detection confidence is above 70%).
- Time of day comes from the capture time. For a gallery photo, the app reads
  the EXIF date from the picked file before import: Golden Hour 100, Dawn 86,
  Blue Hour 84, Morning 78, Midday 70, Nightfall 62, Late Night 44.
- HP = 40 + power × 0.09. ATK, DEF, SPD and LCK come from the quality scores
  and the detection confidence.

Names, titles, moves and flavour text are seeded from the photo, so the same
photo always makes the same card.

## Battles

Two cards fight one round at a time. The faster card strikes first. Damage comes
from ATK, the chosen move's power and a small luck roll, and the defender's DEF
cuts it. A win gives 36 XP plus a rarity bonus, a draw 18, a loss 10. Levels need
120 XP plus 90 for each level after that.

## Project layout

```
src/lib/        scoring, card building, names, battle, stats merge, sample pack (unit tested)
src/screens/    Capture, Scan, Result, Binder, Battle, Login
src/components/ CardView, CameraStage, daily pack, splash, buttons, frame
src/state/      ArenaProvider (reducer, save/load), AuthProvider
src/native/     typed bridge to the Kotlin module
android/app/src/main/java/com/photocardarena/
                ImageAnalyzer, ArenaNativeModule, ArenaCameraView, package
web/            browser harness used only for the screenshots
__tests__/      Jest tests for scoring, cards, battle, save state, stats merge
supabase_setup.sql   database tables, access rules and functions
PRIVACY.md      privacy policy
```

## Checks that passed

- `npx tsc --noEmit` — clean, strict TypeScript.
- `npx jest` — all tests pass.
- `./gradlew assembleRelease` — signed release APK built.

Still needs a real phone: camera permission prompt and preview, photo capture,
ML Kit labels on real photos, PNG save and share sheet, haptics, and the app on
a small and a large screen.
