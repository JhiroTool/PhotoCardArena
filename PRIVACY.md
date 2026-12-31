# PhotoCard Arena Privacy Policy

Last update: 31 December 2026

PhotoCard Arena is made by JhiroTool. This policy says what the app stores and where it goes.

## What the app stores

- **Account:** your email address. Supabase Auth holds it. The app does not show your email to other users.
- **Cards:** name, type, power, rarity, tier, card number, stats, moves and the photo link. The app keeps them on your phone. When you sign in, it also keeps them in your account in Supabase.
- **Photos:** a photo you turn into a card is copied into the app's private folder on your phone. When you sign in, the app uploads that card photo to the `card-art` bucket in Supabase. The bucket is public: anyone who has the direct photo link can open that photo. The app does not list photo links to other users, and the storage rules stop other users from listing the bucket. Photos you do not turn into a card stay on the phone.
- **Progress:** XP, level, wins, losses, battles, streak, best streak and the daily pack date. Stored on the phone and, when you sign in, in your account in Supabase.
- **Friend battles:** the room code, player name (the part of your email before `@`), the card facts for the battle and the battle result. These rows live in Supabase. Only the host and the guest can read a room. A guest joins with the room code through a database function.
- **Daily pack:** sample cards made on the phone from art bundled in the app. No personal data is used.

## What the app does not collect

- No location, contacts, calendar, health data or advertising ID.
- No analytics and no crash reporting tool.
- No third-party ads.

## Where the data is stored

Supabase hosts the account, card, progress and battle data for this app (project `vldekswybolnvesdsuav`). The access rules let a signed-in user read and change only their own rows. Card photos sit in a public bucket, so a direct photo link can be opened by anyone who has it.

On the phone, the data sits in the app's private folder (`files/arena-store.json` and `files/cards/`). It is removed when you uninstall the app.

## Delete your data

In the app, sign in and tap **DELETE ACCOUNT**. This removes your account, profile, cards, delete markers, battle rooms and card photos from Supabase. It also clears the binder and card photos on this phone. You can also ask for deletion through the contact link below.

## Children

The app is not made for children under 13. Do not create an account if you are under 13.

## Contact

Open an issue at https://github.com/JhiroTool/PhotoCardArena/issues.
