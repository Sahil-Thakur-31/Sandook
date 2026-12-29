# Gharbook

A private place for the things a home has to keep track of: appliances and warranties, repairs, bills, insurance and
claims, vehicles, bank accounts and nominees, household help, health records, medicines, contacts and the papers for
all of them.
It runs on your own computer and phone. No account, no cloud.

## Start it

Double-click **Gharbook.cmd**. It opens http://localhost:4700 in your browser. Keep its window open while you
use the app. To give it its own window, choose "Install Gharbook" in the Chrome or Edge address bar.

## Your data

Everything is in the `data` folder: `gharbook.db` (records), `files` (your documents, readable names) and
`backups` (one copy a day). It is not encrypted on the computer, and git ignores it.

- **Back up:** Settings > Backup. A backup with a passphrase opens only in Gharbook. A plain zip can be read by anyone.
  A forgotten passphrase cannot be recovered.
- **Move to another computer:** copy this whole folder, or restore the backup in Settings there.
- **Family file:** accounts, nominees, loans, policies, bills and where the original papers are, on one page to print and
  keep safe. It also lists what is still missing. Do not write PINs or passwords in Gharbook.
- **Emergency page:** blood groups, allergies, doctors, claim phones and policy numbers on one page. Print it.

## Household help

Tap "Off today" when a helper is away, and note advances as you give them. The month's pay is worked out from the pay,
the agreed days off and the cut you set. Nothing is cut or taken back from an advance unless you enter it.

## When a warranty or claim is refused

Open the thing or the claim and choose "If they refuse" or "If you disagree". You get a letter filled in from your
records, the papers to have ready, and who to go to next.

## Sharing with family

Both devices need the same version of Gharbook: an older one leaves out accounts and household help.

Each phone and computer has its own records. **Share with family** makes one file, locked with a passphrase, that you
send any way you like. The other person opens it in their Gharbook, sees what would change, and adds it to their own.
Newer changes replace older ones. When both of you changed the same thing, it asks which is right.
Records marked "Only me" are never put in the file.

## On an Android phone

The phone app works on its own, offline. It needs Android 14 or newer. It has no internet permission.
Removing the app removes its records unless you choose to keep them.

- **Reminders:** one message in the morning, only on days when something is due. They also come when the app is closed
  and after a restart. The app plans 90 days ahead, so open it at least that often. Some phones stop apps in the
  background: if the test message does not arrive, allow Gharbook in the phone's battery settings.
- **App lock:** fingerprint, face or phone PIN. It hides the records from someone holding the unlocked phone. It does
  not encrypt them further than Android itself does.
- **Widgets:** what is due, and quick add. A tick on the widget is kept and written to your records the next time any
  part of the app opens.

To install or update it, connect the phone with USB debugging on and run `npm run phone`. Updates keep the records.
`android/key` signs the updates. Keep a private copy: without it, an update needs the old app removed first.

## For development

| Command | What it does |
|---|---|
| `npm run dev` | Live-reloading app on your real data |
| `npm run demo` | Sample data in `data-demo`, port 4710. Reset on every start (`-- --keep` keeps it, `-- --empty` starts blank) |
| `npm run phone` | Build the Android app and install it. `-- --test` installs a separate copy that can be inspected |
| `npm run build` | Build the app that Gharbook.cmd serves. Run it after changing `src` or `shared` |
| `npm test`, `npm run typecheck` | Checks |

`GHARBOOK_DATA` and `GHARBOOK_PORT` change the data folder and port.

- To add a field, add one line in `shared/schema.ts`. Forms, lists, search, validation, reminders and CSV pick it up.
- Repeating dates are in `shared/repeat.ts`, reminders in `shared/reminders.ts`, merging in `shared/merge.ts`.
- `server/routes.ts` answers every request, on the computer and inside the phone app.
- The Android side is in `android/java`. `Reminders.java` sends the messages, `Lock.java` is the app lock.
- The emergency numbers are in `src/emergency.tsx`, and complaint numbers and time limits in `shared/complain.ts`, each
  with its source and the date it was checked. Pay for household help is in `shared/helpers.ts`.

See [docs/PLAN.md](docs/PLAN.md) for the design.
