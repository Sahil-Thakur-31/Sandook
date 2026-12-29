# Gharbook

A private place for everything about your exams, education, learning and career, with the files attached.
It runs on your own computer. No account, no cloud.

## Start it

Double-click **Gharbook.cmd**. It opens http://localhost:4700 in your browser. Keep its window open while you
use the app. To give it its own window, choose "Install Gharbook" in the Chrome or Edge address bar.

## Your data

Everything is in the `data` folder: `gharbook.db` (records), `files` (your documents, readable names) and
`backups` (one copy a day). It is not encrypted and git ignores it.

- **Back up:** Settings > Download full backup. Keep the zip on another drive.
- **Move to another computer:** copy this whole folder, or restore the zip in Settings there.
- **Reminders:** the app cannot remind you while closed. On the calendar page, tick the dates you want and add them to your
  calendar app (phone), or export them as a file (computer).

## On an Android phone

The phone app works on its own, offline. It needs Android 14 or newer. It has no internet permission, and its records
are separate from the ones on this computer. To move them, download a full backup on one and restore it on the other:
restoring replaces what is there. Removing the app removes its records unless you choose to keep them.

**Home screen widgets:** next exam, today, calendar, quick add, study timer, revision and job search. Add them from
Settings > Home screen widgets, or press and hold the home screen. What you tick off on a widget is kept and written to
your records the next time any part of the app opens. The drawing is in `android/java/app/gharbook/Widgets.java`, what
they show in `shared/widgets.ts`, and the pop-up windows in `src/sheet.tsx`.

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

To add a field, add one line in `shared/schema.ts`. Forms, lists, search, validation and CSV pick it up.
Exam facts and upload sizes are in `shared/library.ts`, each with its source. Update them every cycle.

See [docs/PLAN.md](docs/PLAN.md) for the design and [docs/RESEARCH.md](docs/RESEARCH.md) for the sources.
