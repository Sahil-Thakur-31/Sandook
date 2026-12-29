# Gharbook: plan

One private place for everything a home has to remember: what you own, what must be paid, what expires,
who to call, and the papers for all of it. Runs on your own computer and Android phone. No account, no cloud.

Written 29 December 2026 after reading Pathbook's code. "New" below means Pathbook has nothing like it.

## What it must do well

1. **Tell you before it costs you.** Insurance, warranty, bills and servicing show up early enough to act.
2. **Find any paper in seconds.** For example the fridge bill, while the repair person is on the phone.
3. **Remember what happened.** Who repaired it, what it cost, and when.

If a feature serves none of these three, it stays out.

## Principles

- **Only a title is required.** Photograph the bill now, fill in the rest later.
- **One tap to finish.** "Paid" or "Serviced" saves the record and sets the next date.
- **Never guess.** Unknown dates stay empty. Amounts that change each month are asked for, not predicted.
- **Rules carry a source.** Any built-in fact, such as how long a certificate is valid, has a link and the date checked.
- **Files stay usable without the app.** Normal files in a normal folder, plus a zip backup.

## Separate app, not a Pathbook section

Pathbook is about you. Gharbook is about the household, and parts of it will be shared with family. Keeping them apart
means nobody receives your exam and job records by accident. Start from a copy of Pathbook's code, not a shared library:
two apps with different needs would keep breaking each other through one.

## What it holds

| Group | Record | Main fields | Comes in |
|---|---|---|---|
| Home | **Thing** (fridge, phone, purifier) | Brand, model, serial number, bought on, price, shop, room, warranty until, extended warranty until | Phase 1 |
| | **Vehicle** | Registration number, fuel, bought on, odometer, insurance, PUC and other expiry dates | Phase 1 |
| | **Service** (inside a thing or vehicle) | Date, what was done, cost, by whom, odometer, next due | Phase 1 |
| Money | **Bill** (electricity, rent, school fee, subscription) | Consumer number, repeats every, next due, usual amount, auto-pay | Phase 1 |
| | **Payment** (inside a bill or policy) | Date, amount, reference | Phase 1 |
| | **Policy** (health, life, vehicle, home) | Insurer, policy number, who or what is covered, sum insured, premium, renewal date, claim phone | Phase 1 |
| | **Claim** (inside a policy) | Claim number, status, amount asked, amount received | Phase 3 |
| People | **Person** | Name, relation, date of birth, blood group, allergies | Phase 1 (basic) |
| | **Health record** | Person, date, doctor, reason, follow-up date | Phase 3 |
| | **Medicine** | Person, dose, started, runs out on | Phase 3 |
| | **Contact** | Plumber, electrician, doctor, agent; what they did before | Phase 1 |
| Vault | **Document** | File, type, number, valid until, where the original is kept | Phase 1 |

Documents link to any record, so one bill can belong to the fridge, its warranty and a claim.

## Main screens

- **Today**: late and due soon first, then the next 30 days, then "worth tidying" (a thing with no bill, a policy with no paper).
- **Add**: photo, bill, service, or anything else.
- **Home, Money, People, Vault**: one list each, with search across everything.
- **A thing's page**: warranty status, papers, service history, total spent on it, and a call button for whoever fixed it last.
- **Calendar**, and from Phase 3 **Spending** and an **Emergency page** (policies, blood groups, doctors), printable for the fridge door.

## What Pathbook gives, and what is new

| Part | State |
|---|---|
| Storage, change history, trash, daily backups, restore (`server/store.ts`) | Copy, rename |
| Form, list, validation and search built from the schema (`shared/schema.ts`, `src/form.tsx`) | Copy the engine, write new record types |
| Files, previews, document slots (`src/files.tsx`) | Copy |
| Phone build and offline phone backend (`scripts/phone.ts`, `src/phone/`) | Copy, new app ID and signing key |
| Calendar and Today alerts (`shared/logic.ts`) | Keep the structure; rewrite the rules, which are about exams and jobs |
| Record pages, widgets, charts, navigation, icons | Rewrite most of the content; keep the look and small components |
| Exams, syllabus, grades, resume, photo resizing | Remove |
| **Repeating dates** | New |
| **Real phone notifications** | New: Pathbook cannot remind you while closed |
| **Camera capture, app lock** | New |
| **Merging records between phones** | New: Pathbook's restore replaces everything |

## The three hard parts

### 1. Repeating dates

A record stores the first due date, the interval and the next due date.

- **Bills and policies** move on from the *due* date, so paying late does not shift the cycle.
- **Servicing** moves on from the date it was *done*.
- A bill due on the 31st falls on the last day of shorter months, then returns to the 31st.
- Two missed months show as two unpaid periods, not one.
- Marking paid can be undone, which puts the old due date back.
- Servicing by distance uses the last odometer reading you entered and says how old that reading is.

This is plain date logic, so it is written first, with tests, before any screen.

### 2. Reminders on the phone

- After each change, the app gives Android a list of coming reminders, much as Pathbook already does for its widgets.
- **One summary each morning** at a time you choose, not one alert per item. Critical items can also alert the evening before.
- Reminders are set again after a restart, an app update or a clock change.
- The app asks for the notification permission only when you turn reminders on. It still has no internet permission.
- Some phone makers stop background work to save battery. Settings gets a "test reminder" button that schedules a real one,
  and this phase is finished only when reminders have worked for a week on your phone.

### 3. Sharing with family

- Step one is a **shared file**: choose what to share, set a passphrase, send it any way you like, and the other phone *merges* it.
- The newest change to each field wins. When both sides changed the same field, the app shows both and lets you choose.
- Anything marked **Only me** never leaves the phone. Health records start as Only me.
- Automatic Wi-Fi sync like Pokemon Rift's comes later, if at all. It needs Android's internet permission, which ends the
  simple promise that the app *cannot* send anything.

Pathbook's permanent delete leaves no trace, so a merge would bring the record back. Gharbook keeps a small "deleted" note
(ID and time only). That note, record IDs, change history and the Only me mark are in from Phase 1, so sharing will not need
a rebuild.

## Phases

Each phase ends with something you can use.

| Phase | What gets built | Finished when |
|---|---|---|
| **0. Clean base** | Commit Pathbook, copy it, rename everything, remove the exam and career parts | Gharbook opens empty beside Pathbook on both PC and phone, neither can touch the other's data, and the tests that still apply pass (all 39 of Pathbook's pass today) |
| **1. Useful core** | Things, vehicles, services, bills, payments, policies, contacts, documents, repeating dates, Today, calendar | You have entered 10 real things and all your bills, and Today is right |
| **2. Phone first** | Morning reminder, bill photo from the camera, app lock, two widgets (due next, quick add) | Reminders arrive for a week with the app closed, including after a restart |
| **3. Whole household** | Health records, medicines, claims, spending, emergency page | The emergency page prints on one sheet |
| **4. Family** | Encrypted share file, merge, choosing between two changes | Two phones edit the same records and both end up the same, with nothing lost |

Use Phase 1 for two weeks before starting Phase 3. What you actually enter should decide what comes next.

## Technical setup

| | |
|---|---|
| Stack | Same as Pathbook: Node 24+, built-in SQLite, React, TypeScript, Vite, and its own small Android wrapper |
| Folder | `Gharbook` |
| App ID | `app.gharbook`, with its **own** signing key |
| Port | 4700 (Pathbook uses 4680 and 4690) |
| Backup | Zip marked `gharbook`, so a Pathbook backup cannot be restored into it by mistake |

Tests to write: repeating dates (month ends, leap years, late payments, undo), alert rules, backup and restore, merging
(same field on both sides, deleted on one side, wrong clock on one phone).

## Risks

| Risk | What we do |
|---|---|
| Typing everything in is tiring, so the app is abandoned | Photo first, only a title required, start with bills and three things |
| Lost phone means lost records | Today asks for a backup when the last one is over 30 days old |
| Records are sensitive and Pathbook's storage is not encrypted | App lock in Phase 2, encrypted share files in Phase 4; a full backup can take a passphrase |
| Reminders fail silently | Test button, plus the calendar export Pathbook already has as a second route |

## Left out on purpose

Bank login or SMS reading, paying bills from the app, passwords and PINs, full card numbers, medical advice,
daily expense tracking, and reading text from bills automatically (worth trying after Phase 2).
