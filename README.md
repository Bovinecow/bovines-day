# Bovine’s Day

A personal executive-functioning app: when you're stuck, it hands you one tiny next step.
Installable on Android (PWA), works offline, syncs between phone and computer through Supabase.
Free to run: GitHub Pages hosting + Supabase free tier. No paid APIs.

## Status: Phase 1 (core)

- Tasks with category (chore / fun / growth), life area, friction (easy / meh / dread), honest time, tiny first step
- One-time, repeating (every N days after last done **or** set weekdays), and "someday" ideas
- Day preference (any / weekdays / weekends), partial-progress tasks, big-project counters ("12 of 30")
- Today view: what's due (overdue first, easiest first), done today, and fun/growth ideas, so it's never empty
- Tasks view with filters; add / edit / delete
- Offline-first (IndexedDB) with Supabase sync and email sign-in (magic link or 6-digit code)
- Light / dark / system theme, optional dark-in-the-evening; "new day starts at" setting (default 4am)
- Seed data from the spec (chains, anchors and subtasks arrive in Phase 3)
- **Not needed**: marks a repeating task as not needing doing yet; restarts its schedule with no
  credit and no penalty. After 3 in a row, the task suggests a less frequent schedule.
- Completion feel: particle burst, synthesized chime (no audio files), vibration, a combo that rises
  in pitch when you finish things back-to-back, and a "List cleared!" moment. Sound can be turned off.

## Phase 2 (doing)

- **What should I do?** Optional feeling tap (low / okay / good), then three picks: easiest to start,
  most overdue, quickest. Low → gentle and short; weekdays lighter; weekends and "good" allow bigger.
  Fills with fun/growth ideas, or built-in tiny steps, so it's never a dead end. Each request is logged.
- **Nah** re-rolls (default 3), then **What's in the way?**: editable barriers, each with a fix,
  optional timer buttons (nap 20/90, phone away 10), "the single smallest thing", or a linked task.
- **Start Mode**: the tiny first step in big type and a 2-minute timer (screen stays on). When it ends,
  stopping counts as a win; **One more round?** earns bonus credit (used by rewards in Phase 4).
- **Push to tomorrow** with a visible push count; at the limit (default 3) it must **shrink** (break into
  pieces, start the first one now, "Next piece" leads on) or be deleted.
- **Week view**: the next 7 days with predicted repeats. Drag the handle (or tap) to move a task to any
  day; moving later counts as a push, and past the limit you're offered "Shrink it".
- Settings: timer length, re-roll limit, push limit, barriers editor.

## Phase 3 (chains)

- **Chains tab**: each routine is drawn as a skill tree. Done-today steps light up, the next step pulses, and the rest stay dim.
- **Node kinds**: ◆ anchor (something that already happens, e.g. Coffee), ⚡ trigger (a moment, e.g. "Finished cooking"), ★ task (one of your tasks), • step (a small action).
- **Branches**: add two steps under the same one, e.g. "Protein shake" → Fold laundry *or* Shower.
- **Levels**: every step levels up with the days you do it (I at 1 day, II at 5, III at 15, IV at 30, V at 60, VI at 100).
- **The next link shows up in three places**: on Today ("Keep your chains going", plus "Tap when it happens" chips for anchors and triggers), in a card right after you finish a step, and as "Next in your routine" in the What-should-I-do picks (for task steps).
- **Start Mode** works on chain steps too, and ends with "Next: …" for the next link.
- **Parts (checklists)**: tasks can have parts (Vacuum: rooms; Bathroom: sink, toilet…). Ticking the last part completes the task, and a progress bar shows "2 of 5".
- Starter chains: Morning, After work → Gym, Laundry, Shower, After cooking, After eating. Edit them in the Chains tab.

## Phase 4 (motivation)

- **A good day**: 1 chore + 1 fun + 1 growth by default (Settings → A good day). Today shows the three slots filling up; "Did some" counts, "Not needed" doesn't.
- **Streak** of good days, shown on Today (🔥) and in Rewards. **1 freeze per week** covers a missed day automatically. A freeze spent on a streak that breaks anyway is given back.
- **Reward jars** (points toward any treat): pick the categories or tasks that fill each jar, the points per thing done, and the target. "Did some" earns half, and "One more round" adds a bonus of half. **Pushing to tomorrow takes back half a completion** (never below zero, and Undo refunds it). A full jar shows a big **Unlocked!** screen, and Rewards keeps the history.
- Starter jars: New gym gear (from Gym), Takeout night (chores), Shopping trip (growth).
- **Unlockable themes and bursts**: Forest (3-day streak), Star bursts (25 things done), Ocean (7-day streak), Lavender (first jar unlocked), Heart bursts (10 good days), Berry (14-day streak), Rainbow bursts (100 things done), Midnight gold (30-day streak). All of these are worked out from your history, so they can't drift between devices.

## Phase 5 (reflection)

- **How was today?** Five faces, one tap, shown on Today from the evening (7pm by default) until the day ends. Tap the same face again to clear it. Missed a night? Tap that day in the look-back.
- **Week → Look back**: the last 7 days (‹ › for earlier weeks). It shows a day strip with your face, chore/fun/growth dots and gold good days, plus good days, things done, fun and growth, and your average rating. **What you did** is grouped by life area, with the meaningful areas first, and **Wins** lists routines finished and jars unlocked.
- **Week in review** card on Today every Sunday (Settings → Looking back) opens the look-back.
- **Insights** (plain counting over all your history):
  - which mixes of chore, fun and growth line up with your best-rated days;
  - your best and hardest weekdays, and when chores get done;
  - what helps you start: start rate, by feeling, "Nah"s, the pick you start most, and the most common thing in the way;
  - routines finished in the last 30 days, and the tasks you push most.

  Each one says what data it still needs until there's enough.

## Work days, energy forks, quick add (after Phase 5)

- **Work days vs no-work days**: you work Mon–Fri by default (Settings → Work days); weekends never count. Today shows 💼 Work day / 🌿 No work today, which you can tap to switch for holidays and sick days. Week lets you mark days ahead.
- **Days without work mean more time**:
  - "What should I do?" offers bigger chores.
  - "Best on" is now Work days / No-work days.
  - They have their own good-day recipe (default 2 chore + 1 fun + 1 growth).
- **Routines per day type**: each chain runs on any day, on work days only, or on no-work days only. Only today's routines show on Today and in the picks. Starters:
  - "Work morning" and "After work → Gym" (work days);
  - a new **No-work morning**: Wake up → Coffee → **fork**: Eat breakfast (low / okay energy) or Pre-workout → pickup → Gym → Protein shake (good energy).
- **Energy at the fork**: give each path of a branch an energy level, and the app asks "Energy right now?" there (in the next-step card and in Start Mode), then shows the path that fits.
- **Quick add** on Today: type and press Enter. It understands `tomorrow`, weekday names (`friday`, `on monday`), `someday`, `fun` / `growth` / `chore`, `15m` / `1h`, `#area` and `#dread`. Each recognised word shows as a chip you can tap to keep it in the title instead.

## Roadmap decisions (agreed after Phase 1)

- **Phase 2** adds a week/calendar view where tasks can be dragged to any day, alongside
  "What should I do?", Start Mode, "What's in the way?" and push-to-tomorrow.
- **Phase 3** shows each chain/routine as a skill-tree-style map: steps are nodes that light up as
  they're completed, with the next node glowing.

## Why it matters

Each life area has a few reasons (Settings → Why it matters) and each task can have its own
(task editor). One reason shows on the pick cards, in Start Mode (tap it for another) and on the
task; they rotate daily, mixing the task's own reasons with its area's. Starter reasons are
suggestions kept in code (`src/lib/why.ts`) until you write your own.

## Ideas parked (design later)

- **PACE plans** (the military acronym: Primary, Alternate, Contingency, Emergency): fallback versions of a bigger
  task, so there's always a way to get a little of it done. E.g. Gym: P full workout, A 20 minutes at home,
  C a walk, E five squats. Open questions: who writes the four levels, how a fallback counts (streak, jars,
  schedule), and when the app offers the next one down. This is not about energy tiers.
- **Events**, e.g. *Apartment Refresh*: a session where you go around tidying and doing the things
  that have become invisible. Open questions: triggered by a schedule, by you, or by the app
  noticing neglect? A fixed checklist, an open "sweep" by room, or a mix? Time-boxed? How it
  scores (big bonus at the end?) and how it shows in the Week view. Likely built on top of Phase 3
  chains, since an event is a one-off run of steps.

## Develop

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # scheduling rules
npm run build
```

Without a `.env.production` (or `.env.local`) the app runs fully local, with no sync.

## One-time setup (summary)

1. **GitHub**: create a public repo named `bovines-day`, push this code, then
   *Settings → Pages → Source: GitHub Actions*. Every push to `main` deploys to
   `https://<username>.github.io/bovines-day/`.
2. **Supabase**: create a project (free). In *SQL Editor*, run `supabase/schema.sql`.
3. In *Authentication → URL Configuration*, set **Site URL** and add a **Redirect URL** of
   `https://<username>.github.io/bovines-day/`.
4. Optional, for signing in from the installed app: in *Authentication → Emails → Magic Link*, add
   `Your code: {{ .Token }}` to the template, so you can type the code instead of tapping the link.
5. Put the project URL and publishable (anon) key in `.env.production` (see `.env.example`). Both are
   safe to publish; Row Level Security keeps the data private to your login.
6. After signing in once, you can turn off *Allow new users to sign up* in
   *Authentication → Sign In / Providers*, so nobody else can create an account.

Note: free Supabase projects pause after about a week with no activity. Daily use keeps it awake;
if it pauses, press *Restore* in the Supabase dashboard (no data is lost).

## How sync works

All data lives in IndexedDB on each device. Every change is stamped with a time and marked "dirty".
When online and signed in, dirty records are pushed to one `records` table (newest copy wins), then
anything changed on the server since the last pull is fetched. Starter tasks have fixed ids, so each
device seeds the same rows and nothing duplicates.

## Icons

`scripts/icon.svg` is the source; regenerate PNGs with `node scripts/make-icons.mjs` (needs Playwright).

## Phase 6: voice and someday nudges

**Voice.** Tap the mic in the quick-add bar on Today, or the round mic button on the other tabs, and speak:

| Say | What happens |
|---|---|
| "What's next?" / "What should I do?" | Opens What should I do |
| "Done with laundry" | Ticks it off (works for routine steps too) |
| "Push dishes" / "Push dishes to Friday" | Pushes to tomorrow, or plans it for that day |
| "Add vacuum to tomorrow" | Adds a to-do (smart words work, e.g. "someday", "fun", "15 min") |
| "Start gym" / "Start timer" | Opens Start mode |

If it isn't sure which task you meant, it shows the closest matches to tap. In the quick-add bar, anything that isn't a command is typed into the bar for you to check. Voice uses the browser's own speech recognition (free, Chrome on Android and desktop). It needs an internet connection; the rest of the app works offline.

**Someday nudges.** When a fun or growth idea hasn't been done for a while (7 days by default; Settings → Someday ideas), Today shows one gentle card for it, and What should I do may offer it as "Haven't done in a while". On busy work-day mornings the card waits until the evening.

**Notifications** were left out on purpose. They can be added later.

## Later today, "I did…", auto chains

- **Later today.** Tap a task → Later today. It moves to a Later today group (free, not a push). Do it now brings it back.
- **I did…** Under the quick-add bar on Today, tap Chore, Fun or Growth and type what you did. Pick a match to tick it off, or press Enter: a close match is ticked off, otherwise it's saved as a new idea in that category and ticked off. It counts toward the good-day recipe like anything else.
- **Auto chains.** When you finish the same things in the same order on 3 different days in two weeks, the app makes them into a chain (marked ✨ Auto) and tells you, with Undo. Any gap within the day counts, and other things can come in between. Delete or undo one and it won't be made again. Settings → Auto chains changes the days, goes back to a strict "within N minutes" rule, or turns it off.

## Look

The main look is **Slate** (cool grey-blue with indigo). The original warm **Sunrise** look is a starter theme in Rewards → Unlocks; tap it to switch back. Earned themes (Forest, Ocean, …) change the accent on top of either.

## Google Calendar and Google Tasks

Settings → Google → Connect. Read only, straight from the browser (no server, no secret; the client ID in `src/lib/google.ts` is public).

- Calendar events show in Plan and under Coming up. They're cached on this device only and never synced to Supabase.
- New Google Tasks (e.g. "Hey Google, add milk to my tasks" through Gemini) become one-time to-dos. The first time you choose which old ones to bring over. Finishing one here doesn't tick it in Google.
- Google's permission lasts an hour. After that, tap **Update** on Today or Plan to renew it (a quick trip to Google's page and back; no pop-up, since those hang in the installed Android app).
- Google Cloud project "Bovines Day": Calendar and Tasks APIs on, testing mode with a test user, web client with origin `https://bovinecow.github.io` and redirect URI `https://bovinecow.github.io/bovines-day/` (exact, with the last slash).

## Parts and the calendar

- **Parts take turns.** A repeating task with parts (Vacuum, Clean bathroom) can count one part as enough for the day. The most neglected part comes first, with how long ago it was done. Tap a task → Split into parts to pick from ready-made parts or add your own.
- **How?** Short built-in cleaning guides (`src/lib/howto.ts`), offline, matched by the part's name.
- **Plan tab.** Week, Month and Look back. Month shows events and how many to-dos land each day. Events can have prep to-dos ("3 days before") that move when the event moves. Today shows events in the next week.
