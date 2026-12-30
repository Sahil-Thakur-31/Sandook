<img src="mobile/assets/splash.png" width="88" alt="Sandook icon: a trunk with a rounded lid">

# Sandook

A sandook is the family trunk where important things are kept. This one is an app: a private place for the things a
home has to keep track of. Appliances and warranties, repairs, bills, insurance and claims, vehicles, bank accounts and
nominees, household help, health records, medicines, contacts, and the papers for all of them.

It works offline on your own phone and computer. No account, no cloud.

| | Where | State |
|---|---|---|
| **Sandook** | Android 8 or newer, and iPhone with iOS 16.4 or newer. One React Native app, in `mobile` | New in version 2. Still being tested on real phones |
| **Gharbook** | Computer, in a browser | The computer version, which keeps the name Sandook had before version 2 |

Both keep the same kind of records and can open each other's backups and family files.

## What it does

- **Today:** what is late and what is coming up, with one tap to mark a bill paid or a service done.
- **Reminders:** one message in the morning, only on days when something is due. They also come when the app is closed.
- **Emergency page:** blood groups, allergies, doctors, claim phones and policy numbers on one page to print.
- **Family file:** accounts, nominees, loans, policies, bills and where the original papers are, on one page to print
  and keep safe. It also lists what is still missing. Do not write PINs or passwords in it.
- **Household help:** tap "Off today" when a helper is away, and note advances as you give them. The month's pay is
  worked out from the pay, the agreed days off and the cut you set. Nothing is cut unless you enter it.
- **When a warranty or claim is refused:** a letter filled in from your records, the papers to have ready, and who to go
  to next.
- **On the phone:** app lock with fingerprint, face or phone PIN, photos of bills with the camera, and five home screen
  widgets: what is due, next up, money, call, and quick add.

Emergency numbers, complaint steps and time limits are for India.

## Your data

Records stay on the device you typed them on. The Android app has no internet permission.

- **Back up:** Settings > Backup. A backup with a passphrase opens only in Sandook or Gharbook. A plain zip can be read
  by anyone. A forgotten passphrase cannot be recovered.
- **Removing the phone app** removes its records too, so keep a backup somewhere else.
- **App lock** hides the records from someone holding the unlocked phone. It does not encrypt them further than the
  phone itself does.
- **On the computer** everything is in the `data` folder: `gharbook.db` (records), `files` (your documents, with
  readable names) and `backups` (one copy a day). It is not encrypted there, and git ignores it.

## Sharing with family

Each phone and computer has its own records. **Share with family** makes one file, locked with a passphrase, that you
send any way you like. The other person opens it in their app, sees what would change, and adds it to their own.
Newer changes replace older ones. When both of you changed the same thing, it asks which is right. Records marked
"Only me" are never put in the file.

Everyone should have version 1.1 or newer: older ones leave out accounts and household help.

## Start it on a computer

You need [Node.js](https://nodejs.org) 24 or newer. On Windows, double-click **Gharbook.cmd**. It opens
http://localhost:4700 in your browser. Keep its window open while you use the app. To give it its own window, choose
"Install Gharbook" in the Chrome or Edge address bar.

## Build it for a phone

There is no ready-made download yet.

**iPhone:** see [docs/IPHONE.md](docs/IPHONE.md).

**Android:** you need JDK 17 and the Android SDK, with `ANDROID_HOME` set to its folder. The build is signed with your own
key, `android/key/gharbook.jks` (alias `gharbook`), and its password in `android/key/password.txt`. Git ignores both.
Keep a private copy: without the key, an update needs the old app removed first, and its records with it.

```
npm install
cd mobile
npm install
npx expo prebuild --platform android
cd android
gradlew assembleRelease
```

The app is then in `mobile/android/app/build/outputs/apk/release`. Set `GHARBOOK_TEST=1` before the last three steps to
make a separate "Sandook test" app that never touches the real one's records.

## For development

| Command | What it does |
|---|---|
| `npm run dev` | The computer version, live-reloading, on your real data |
| `npm run demo` | Sample data in `data-demo`, port 4710. Reset on every start (`-- --keep` keeps it, `-- --empty` starts blank) |
| `npm run build` | Build the app that Gharbook.cmd serves. Run it after changing `src` or `shared` |
| `npm test`, `npm run typecheck` | Checks |
| `npm run typecheck` in `mobile` | Checks the phone app |
| `npm run phone` | Build and install the earlier Android app, Gharbook 1.1 |

`GHARBOOK_DATA` and `GHARBOOK_PORT` change the data folder and port. The hidden names, such as the app ID
`app.gharbook`, stay as they were so that Sandook can update the earlier app and keep its records.

| Folder | What is in it |
|---|---|
| `shared` | The rules both versions use: record types, repeating dates, reminders, spending, merging, letters |
| `server` | Storing records and files, backups and sharing. The phone app uses `server/store.ts` too |
| `mobile` | The React Native app |
| `src` | The screens of the computer version |
| `android` | The earlier Android app |

- To add a field, add one line in `shared/schema.ts`. Forms, lists, search, validation, reminders and CSV pick it up.
- Complaint numbers and time limits are in `shared/complain.ts`, each with its source and the date it was checked. Pay for
  household help is in `shared/helpers.ts`.

See [docs/PLAN.md](docs/PLAN.md) for the design.
