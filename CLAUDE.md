# CLAUDE.md

Mental math practice app: the original Python terminal game plus a mobile PWA port for Android (Pixel 9 Pro), hosted on GitHub Pages.

## Layout
- `mental_math_game.py`, `config.json`, `pct_stage.json`, `README.md`, `30_day_bootcamp.md`: original app and reference docs. DO NOT modify, move, or delete.
- `progress.csv`: personal legacy data. Gitignored. Never commit, never edit.
- `docs/`: the phone app, served by GitHub Pages. `index.html`, `manifest.json`, `sw.js`, `icon-192.png`, `icon-512.png`, `.nojekyll` (disables Jekyll processing on GitHub Pages).
- `tests/`: Node test scripts. Not deployed.

## Hard rules
- No frameworks, bundlers, or npm dependencies in `docs/`. Single `index.html` with inline CSS and JS.
- Relative paths only. The app runs under a GitHub Pages subpath.
- All tunable values live in one `SETTINGS` object at the top of the script.
- Bump `CACHE_VERSION` in `sw.js` on every change to `docs/`, or phones keep serving the old version.
- Input is the on-screen keypad only. Never open the system keyboard.
- Run every test in `tests/` with node before each commit. Fix failures first.
- One logical change per commit, clear message.
- Repo is public: no personal data, names, or real progress numbers in code, tests, fixtures, or commits.
- When a spec decision changes, update this file in the same commit as the code.
- All localStorage keys use the `mma_` prefix. Never write unprefixed keys.
- Displayed app version lives in `SETTINGS.appVersion`. Bump it (and `CACHE_VERSION`) on user-visible changes.

## Commands
- Local preview: `python -m http.server 8000 -d docs` then open http://localhost:8000
- Tests: `node tests/<file>.js` for each file in `tests/`
- Deploy: `git push origin main` (Pages serves `/docs` on `main`)

## Updates
- Every change to `docs/`: bump `CACHE_VERSION` in `sw.js`. User-visible changes also bump `SETTINGS.appVersion`. Changing `sw.js` bytes is what makes the browser install a new worker.
- `sw.js`:
  - Install precaches the app shell and does NOT call `skipWaiting()`; the new worker waits.
  - A `{type: "SKIP_WAITING"}` message makes the waiting worker call `skipWaiting()`.
  - Activate deletes every cache except the current `mental-math-<CACHE_VERSION>`, then `clients.claim()`.
  - Fetch: navigation requests and `index.html` are network-first with cache fallback (online launches always get the latest HTML); icons, manifest, and other files are cache-first.
- Page (`setupServiceWorker` in `index.html`):
  - Registers `sw.js` with `{updateViaCache: "none"}` and calls `registration.update()` on load and whenever the page becomes visible.
  - When `registration.waiting` exists, or a new worker reaches `installed` while a controller exists, the home screen shows a banner: "Update ready (vX.Y.Z). Tap to reload." The version is read from the new `index.html` (`appVersion`); if it can't be read, "Update ready. Tap to reload."
  - Never shown or applied during an active round: an update found mid-round is queued and the banner appears when the round ends.
  - Tap posts `SKIP_WAITING` to the waiting worker. On `controllerchange` the page reloads once, and only after a tap (so a first install's `clients.claim()` never reloads).
- Stored data and `mma_` localStorage keys are untouched by updates.

## Scope
- v1 modes: add, sub, mul, div.
- pct, scale, mixed, ratios: show "coming soon." No generators.
- Do not invent pct or scale generators. Their original definitions exist outside this repo.

## Generators
Match the Python file unless noted. Inclusive ranges, operands drawn independently.

| Mode | beginner | intermediate | advanced |
|---|---|---|---|
| add | a, b: 0-20 | a, b: 0-100 | a, b: 100-999 |
| sub | a, b: 0-20, swap so a >= b | a, b: 0-100, swap | a, b: 100-999, swap |
| mul | a, b: 1-12 | a: 10-99, b: 2-9 | a, b: 10-99 |
| div | divisor 2-12, quotient 2-12 | divisor 3-12, quotient 13-40 (**changed from Python**) | divisor 2-19, quotient 5-99 |

- Intermediate add/sub filler filter (keeps the 0-100 range, after the sub swap): reject when either operand < 10, the second operand is 0, or both operands are multiples of 10. Beginner and advanced are unfiltered.
- Division: dividend = divisor × quotient, displayed as `dividend ÷ divisor`. Always clean.
- No repeated question text within a round.

## Rounds
- Round length is ROUND_SECONDS (`getRoundSeconds()`): 120, 180, or 300 s, chosen in Settings as "Round length" and stored in `mma_round_seconds` (the spec named `mm_round_seconds`; the `mma_` prefix rule wins). Default 180. Before v1.7.0 the length was a fixed 300 s and nothing was stored, so a missing or invalid stored value means 180; once the user picks a value in Settings it is kept. Normal, drill, and lab rounds all use it; `round_seconds` in the round log records the value used. Legacy import still falls back to 300 when a row has no round_seconds.
- Visible countdown, ends at 0 even mid-question.
- Skip: logged with `skipped=true`; excluded from asked, correct, and latency. Does not end the round.
- Empty submit does nothing.
- Answered lock: once a question's final answer is accepted, every further submit, skip, and keypad press is ignored until the next question is displayed; Submit, Skip, and the scaffold Steps button are disabled during the feedback pause. Applies to normal, drill, and all Sub Lab rounds, including scaffold single-input and stepped questions (stepped step 1 clears the input and moves to step 2; the lock applies at step 2). A round ending during the pause never logs the question again, and a pending feedback timer never advances a different round.
- Duplicate check (read-only): `findLikelyDuplicates(questions)` flags rows with the same round_id, question, and user answer within 2 s of an earlier match. `node tests/dup_check.js <questions.csv>` reports counts per mode/difficulty. Never modifies stored data.

## Levels
- All four modes start at intermediate. Beginner shows as complete but stays playable.
- Advanced is locked per mode until that mode's intermediate gate returns Advance.
- Advanced unlock is sticky: once a mode's intermediate gate returns Advance, advanced stays unlocked even if later rounds drop the gate.

## Data (localStorage)
- Round log: `timestamp, mode, difficulty, round_seconds, asked, correct, accuracy, avg_time_ms, round_id, drill, legacy, stage, sublab`
- Question log: `timestamp, round_id, mode, difficulty, question, correct_answer, user_answer, correct, skipped, latency_ms, tags, drill, len_mismatch, sublab, step1_answer, step1_expected, step2_answer, stepped`. Export adds a computed `error_type` column after `stepped`.
- `len_mismatch`: true when the answer is wrong AND the user's answer has a different digit count than the correct answer (likely typo). Always false for skipped rows. Scoring unchanged: still a wrong answer. Rows logged before this column existed have it computed on export.
- `sublab`: true for Sub Lab rounds/questions. Missing on older rows; exported as `false`.
- `step1_answer`, `step1_expected`, `step2_answer`: Sub Lab scaffold questions only; blank otherwise. Single-input scaffold questions fill only `step1_expected`.
- `stepped`: scaffold questions only; true when the Steps button was used for that question. Blank for non-scaffold rows and rows logged before this column existed.
- `error_type` (diagnostic, all modes and labs): computed from each logged row on read, never stored, so it covers all history with no migration. diff = `user_answer - correct_answer`; `slip_ones` if 1 <= |diff| <= 9; `slip_tens` if |diff| is a multiple of 10 in 10-90; `slip_hundreds` if |diff| is a multiple of 100 in 100-900; `other` otherwise (including non-numeric answers); blank for correct or skipped rows. It is NOT a tag: never used by gates, weakest tags, speed focus, or drill tag selection.
  - Results screen (normal, drill, and lab rounds): with >= 2 misses, shows "Most misses: <type> (n of m)". Ties go to the first of slip_ones, slip_tens, slip_hundreds, other.
  - Mode card: "Miss types" breakdown over the gate window rounds plus non-legacy drill rounds of the same mode+difficulty logged at or after the oldest window round (hidden when the window is empty).
- New columns are always appended at the end of the CSV so older column positions never move.

## Tags (computed at generation)
Positional carry/borrow: list the columns that produce a carry (add) or need a borrow (sub), lowest first, joined with `+`, using `ones`, `tens`, `hundreds` (`thousands`, `tenthousands` for mul). None = `carry:none` / `borrow:none`. Work column by column including the incoming carry/borrow; a chained carry counts in the column where it happens.
- add: e.g. 174+463 → `carry:tens`; 938+698 → `carry:ones+tens+hundreds`; 757+151 → `carry:tens`; 95+5 → `carry:ones+tens`; 12+13 → `carry:none`
- sub: e.g. 32-15 → `borrow:ones`; 512-371 → `borrow:tens`; 300-199 → `borrow:ones+tens`; 8-3 → `borrow:none`
- sub borrow count: every sub question also gets `borrow0`, `borrow1`, `borrow2`, or `borrow3+` = number of column borrows in standard right-to-left subtraction (same columns as the positional tag). e.g. 742-386 → `borrow2`; 865-123 → `borrow0`; 702-358 → `borrow2`; 540-217 → `borrow1`. Participates in gates (Drill tag rule: >= 8 attempts), weakest tags (>= 3 attempts), and drill tag selection (>= 15 attempts) like any tag. `borrow3+` is unreachable with current generators.
- mul: `x<d>` when one operand is single-digit (e.g. `x7`), plus a positional `carry:` tag over absolute answer columns where a carry happens in any partial product or in summing them (multi-digit operand is the multiplicand). e.g. 87×6 → `x6`, `carry:ones+tens`; 23×45 → `carry:ones+tens+hundreds`
- div: `div<divisor>` (e.g. `div7`)
- Reachable tags: add intermediate `carry:none|ones|tens|ones+tens`; add advanced all 8 combos of ones/tens/hundreds plus none; sub intermediate `borrow:none|ones|ones+tens` (the last only with 100 as minuend), and `borrow0|1|2` likewise; sub advanced `borrow0|1|2`.
- History: wherever tag stats are computed (gates, weakest tags, drill tag selection), add/sub/mul tags are recomputed from the question text, not read from the stored `tags`. Stored rows are never rewritten.

## Gates (per mode + difficulty, pooled)
**Counted round**: `drill=false`, `legacy=false`, not a lab round, and >= 8 answered.

**Window** (`buildWindow`): walk back through counted rounds for the mode+difficulty, newest first, adding rounds until the window holds >= 60 answered questions. Minimum 3 rounds, maximum 6.

Accuracy is the primary gate. Speed is a loose ceiling on Advance plus a non-blocking signal.

`SPEED_CEILING_MULT = 1.5` (in `SETTINGS`). Advance ceiling = speed target × `SPEED_CEILING_MULT`. Thresholds live in `SETTINGS.gate`.

Evaluate in this order; first match wins:
1. **Calibrating**: fewer than 3 counted rounds OR window total answered < 60. Display "Calibrating (n/3, q/60 q)".
2. **Drill** (accuracy only, checked before Advance), any of:
   a. pooled window accuracy (total correct / total answered) < 90%
   b. any single window round < 75%
   c. any tag in the window with >= 8 attempts and miss rate >= 20% (these are the gate's `drillTags`)
   Latency never triggers Drill.
3. **Advance**, all of: pooled window accuracy >= 95%; no single window round < 88%; window avg latency (weighted by questions answered) <= speed target × `SPEED_CEILING_MULT`. Unlocks the next difficulty.
4. **Hold**: everything else. Reason shows pooled accuracy and the first blocker: "Pooled 93.4%; need 95%", "Pooled 96%; one round below 88%", or "Accuracy passing; speed above ceiling". Drill reasons: "Pooled 89%; below 90%", "Pooled X%; a round below 75%", "Tag <tag>: X% miss over n tries".

Round accuracy is computed from `correct / asked`.

**Speed focus** (non-blocking signal): any tag with >= 3 attempts in the same window and avg latency >= 1.5× speed target. Shown on the dashboard card. Never changes gate status.

Speed targets are goals, not gates. Displayed as avg vs goal plus the advance ceiling, e.g. "4.9s / goal 4.5s · ceiling 6.8s".

Speed targets (ms):

| Mode | beginner | intermediate | advanced |
|---|---|---|---|
| add | 3000 | 4500 | 7000 |
| sub | 3000 | 4500 | 7000 |
| mul | 3000 | 5000 | 15000 |
| div | 3000 | 5000 | 7000 |

Weakest tags (dashboard): rank by miss rate, tiebreak by avg latency, minimum 3 attempts, over the window.

## Features
- **Home dashboard**: one card per mode showing level, gate status (with Drill/Hold reason), a "Stalled" badge (see Mode card suggestions), pooled window accuracy with the window question count (e.g. "92.5% over 74 q"), avg time vs goal and ceiling, top 2 weakest tags, speed-focus tags, and any "Suggested:" lines.
- **Mode card suggestions** (`SETTINGS.suggest`; display only, the card's buttons work as before; all computed at the mode's current difficulty):
  - **Stalled** (`isStalled`): >= 10 counted rounds, the pooled (question-weighted) accuracy of the last 5 counted rounds is not at least 2.0 points above that of the 5 before those, and the gate is not Advance. Shows a "Stalled" badge.
  - **Lab** (`labSuggested`): "Suggested: Sub Lab" on the sub card and "Suggested: Mul Lab" on the mul card when the pooled accuracy of that mode's last 3 counted rounds is below 90%. No counted rounds -> no suggestion.
  - **Combine** (`combineSuggested`): "Suggested: Combine" on the add and mul cards when (add advanced OR mul intermediate is not at Advance) AND accuracy over the most recent 60 answered (non-skipped) Mul Lab Combine questions is below 95%. Fewer than 60 Combine answers counts as below.
- **Settings** (home card): "Round length" 2 / 3 / 5 min (see ROUND_SECONDS).
- **Weak-spot round** (modes in Drill), logged `drill=true`. Drill tag selection (`SETTINGS.drill`):
  - History: the last 10 rounds of the same mode+difficulty that are counted rounds or drill rounds (no legacy, no labs), and their answered (non-skipped) questions.
  - Weak tag: >= 15 attempts, miss rate >= 10%, and miss rate >= 1.5× the overall miss rate across those 10 rounds. Ordered by miss rate, worst first.
  - If no tag is weak, fall back to the tags that triggered gate rule 2c; if none, the round is the normal generator mix.
  - 60% of questions (exactly 3 of every 5 slots) target a weak tag, round-robin across the weak tags: rejection-sample the normal generator until the question has that tag (cap 200 tries, then any unseen problem). The other 40% come from the normal generator.
- **End-of-round summary**: asked, correct, accuracy, avg time, speed vs goal and ceiling, gate status before and after (with pooled accuracy, window question count, and reason), every miss, 3 slowest correct answers.
- **Miss review** (all modes, drill, and labs): each missed question shows the question, your answer, the correct answer, and a breakdown line (`missBreakdown`, display only, parsed from the question text; no data or CSV changes):
  - add: column partials, e.g. "437 + 386: 700 + 110 + 13 = 823" (zero partials dropped).
  - sub: two steps, e.g. "854 - 566: 854 - 500 = 354, 354 - 66 = 288" (take off the leading place of the subtrahend, then the rest).
  - mul: tens partial + ones partial, e.g. "68 × 6: 360 + 48 = 408"; with a 2-digit second factor the split is on that factor ("47 × 36: 1410 + 282 = 1692").
  - div: check, e.g. "444 ÷ 12: 37 × 12 = 444".
  - Mul Lab combine: column view, e.g. "360 + 48: 60 + 48 = 108, so 300 + 108 = 408".
  - Other labs (Sub Lab, Mul Lab facts): no breakdown line; the correct answer only.
  - Ones-digit check (`onesCheckLine`; modes sub and div only, not labs): one extra line, only when the check would have caught the miss, with real numbers. sub `a - b`, answer u: if (u + b) mod 10 != a mod 10, "Check: u + b ends in X, a ends in Y." div `a ÷ d`: if (u × d) mod 10 != a mod 10, "Check: u × d ends in X, a ends in Y." Display only: no CSV, gate, drill, or error_type change.
- **Self-test**: open the app with `?selftest=1`; `runSelfTest()` logs results to the console. Synthetic data only, never touches stored data. Checks window building (17-q rounds stop at >= 60 q; min 3, max 6 rounds), gate outcomes (pooled 92.5% -> not Advance; pooled 96% with a round at 85% -> Hold; pooled 89% -> Drill), the mode-card Combine suggestion (add adv Hold + mul Advance with fewer than 60 Combine answers -> suggested; both Advance -> not; add adv Hold with the last 60 Combine answers at 57/60 (95%) -> not, 56/60 (93%) -> suggested), and 500 Combine samples. `tests/selftest.js` runs it under node.
- Dark mode via `prefers-color-scheme`.

## Sub Lab (v1.x)
Practice-only subtraction sub-skill drills, opened from the Sub Lab button on the Subtraction card. Purpose: reduce working-memory load in 3-digit subtraction by drilling rounding the subtrahend and adjusting.

- Logged to the normal round and question logs with mode `sublab`, difficulty = drill id, `sublab=true`, `drill=false`. Full per-question data, so it appears in CSV export.
- **Excluded from gate windows, stall counts, the lab suggestion, and drill tag selection**, like legacy rows: `getQualifyingRounds` rejects `sublab` rows and any lab mode (`isLabMode`), and mode `sublab` is not in `SETTINGS.modes`, so no gate, unlock, or dashboard card is ever computed for it. `countedRounds` (stall, lab suggestion) and drill tag selection (`drillHistoryRounds`) also skip `sublab` and lab-mode rows.
- **Mode card suggestion**: the Subtraction card shows "Suggested: Sub Lab" when the pooled accuracy of sub's last 3 counted rounds at its current difficulty is below 90% (`labSuggested`; none with no counted rounds). Display only.
- Same round length (ROUND_SECONDS), timer, skip, and empty-submit behavior as normal rounds. No repeated question text within a round.
- Sub Lab screen (the shared lab screen, `view-lab`): one card per drill with last round's accuracy and avg latency, plus the flash duration setting.
- Results: asked, correct, accuracy, avg latency vs the display-only speed reference, worst tag by miss rate (min 3 attempts), misses, 3 slowest. No gate status.
- Speed references are display only, never used by a gate.

| id | Generator | Tags | Speed ref |
|---|---|---|---|
| `complement` | 50/50: `100 - n`, n 11-99; or `1000 - n`, n 101-999. Multiples of 10 excluded. | `comp100` / `comp1000` | 2500 ms comp100, 4000 ms comp1000 |
| `scaffold` | a 400-999, b 101..(a-50), b not a multiple of 10. Final answer first; optional Steps (see below). | `round_hundred` or `round_ten`, plus borrow-count tag of `a - r` | none |
| `nearround` | a 300-999, b 100-999, distance from b up to the next hundred above it is 1-30 (b mod 100 in 70-99), a - b >= 10. Single input. | borrow-count tag of `a - b`, `near_hundred` | 7000 ms |
| `flash` | sub/advanced generator. Problem visible for the flash duration, then shown as `? - ? = ?`; input stays live; latency from first display. Duration 1500/2000/3000 ms, default 2000, stored in `mma_flash_ms`. | borrow-count tag of `a - b`, `flash` | none |

Scaffold rounding rule: r = next hundred above b if (r - b) <= 30, else r = next ten above b. adj = r - b.
- Final-answer-first: each question shows `a - b = ?` and the hint `Round b up to r`, with one input for the final answer (a - b). Graded like a normal question. Latency = display to final submit. Logged `stepped=false`, `step1_expected` = a - r, `step1_answer` and `step2_answer` blank.
- Optional Steps: a small Steps button under the input switches that question only to the two-input flow: `a - b` at top, input 1 `a - r = ?`, input 2 `+ adj = ?` (adj shown). Correct only if both inputs are correct. Latency = display to second submit. Logged `stepped=true`, `user_answer` = `step2_answer` = second input, `step1_answer` = first input, `step1_expected` = a - r. The next question returns to single input.
- Miss feedback: the feedback area shows the user's answer vs the correct answer plus the worked breakdown `a - r = X, + adj = final` with real numbers. The feedback pause is 2500 ms for scaffold misses (`SETTINGS.subLab.scaffoldMissDelayMs`); all other feedback keeps the normal pause. No extra input.
- `question` = `a - b = ?`. A skip records `stepped` and whatever step 1 had.

## Labs (shared mechanism)
- `LABS` registry in `index.html` maps each lab mode to its v1 mode, `SETTINGS` config, and intro text. `isLabMode(mode)` is true for `sublab` and `mullab`.
- Lab modes are never in `SETTINGS.modes`. Lab rounds get no gate before/after, show the lab results block (speed refs, worst tag), and return to the lab screen.
- The logged `sublab` field keeps its meaning (true only for Sub Lab). Mul Lab rows log `sublab=false` and are identified by mode `mullab`. No new CSV columns.
- Speed reference keys: `all`, a tag, or `!tag` (answers without that tag). Display only.

## Mul Lab (v1.x)
Practice-only multiplication drills, opened from the Mul Lab button on the Multiplication card (the mul card shows "Suggested: Mul Lab" when the pooled accuracy of mul's last 3 counted rounds at its current difficulty is below 90%; the add and mul cards show "Suggested: Combine" when add advanced or mul intermediate is not at Advance AND the last 60 answered Combine questions are below 95%, fewer than 60 counting as below; display only, see Mode card suggestions). Stages (the lab screen's stage picker): **Facts** and **Combine**.

- Logged to the normal round and question logs with mode `mullab`, difficulty = stage id (`facts` or `combine`), `sublab=false`, `drill=false`.
- **Excluded from gate windows, stall counts, and drill tag selection**, like Sub Lab: `getQualifyingRounds` and `countedRounds` reject lab modes via `isLabMode`; `drillHistoryRounds` skips lab rows; `mullab` is not in `SETTINGS.modes`, so `computeGate`, `refreshUnlocks`, and `renderDashboard` never evaluate it (its Combine answers feed only the Combine suggestion); `startRound`/`endRound` compute no gate for lab rounds.
- Same round length (ROUND_SECONDS), timer, skip, empty-submit, and answered-lock behavior as normal rounds. Unique question text within a round until the distinct questions run out (~80 facts); after that the existing `generateUnique` fallback allows a repeat.
- **Facts** (`SETTINGS.mulLab.facts`). Purpose: fix x6-x9 and tens-fact misses (e.g. 60 × 7 answered 560). Generator, 50/50:
  - Single-digit fact: `a × b`, a 6-9, b 2-9, factors shown in random order.
  - Tens fact: `(a*10) × b`, a 2-9, b 6-9 (e.g. `60 × 7`, `40 × 8`).
- Tags: `fact_x6`..`fact_x9` by the 6-9 factor (the larger when both are 6-9; for tens facts, b), plus `tensfact` for tens facts.
- Facts speed references (display only, never a gate): 2000 ms single-digit facts, 3000 ms tens facts.
- **Combine** (`SETTINGS.mulLab.combine`). Purpose: train the step where a mul problem's tens partial and ones partial are added and the sum crosses a hundred (main source of mul intermediate and add advanced misses).
  - Question `A + B = ?`, A = t·d·10 (t 1-9, d 2-9, e.g. 360, 280, 640), B = o·d (o 2-9, the SAME d, e.g. 48, 28), and (A % 100) + B >= 100; pairs that don't cross 100 are rejected and regenerated. No multiplication shown. d = 2 and d = 5 can never cross, so reachable d is 3, 4, 6-9.
  - Tag `combine:x<d>` (e.g. `combine:x8`). Speed reference 4000 ms (display only). Excluded from gates like other labs.
- Results: asked, correct, accuracy, avg latency vs the references, worst tag by miss rate (min 3 attempts), most common error type, misses (with the miss review), 3 slowest. No gate status.

## Import / export
- **Import CSV** (legacy `progress.csv`):
  - `mult-beginner` with difficulty `n/a` maps to `mul` / `beginner`
  - Accept 8, 9, or 10 columns; 10th column is the pct stage name, store in `stage`
  - Skip rows with `asked < 5`
  - Dedupe on `timestamp + mode + difficulty`
  - Set `legacy=true`: visible in history, never counts toward gates
- **Export**: two separate buttons, Export rounds.csv and Export questions.csv, each triggering exactly one download (Android Chrome blocks back-to-back downloads).
  - rounds.csv columns, in order: `timestamp, mode, difficulty, round_seconds, asked, correct, accuracy, avg_time_ms, round_id, drill, legacy, stage, sublab`.
  - questions.csv columns, in order: `timestamp, round_id, mode, difficulty, question, correct_answer, user_answer, correct, skipped, latency_ms, tags, drill, len_mismatch, sublab, step1_answer, step1_expected, step2_answer, stepped, error_type` (tags joined with `|`, as stored; `error_type` is the last column, computed on export).
  - Any new column is appended at the end.

## Known Python bugs (reference only; do not fix the .py)
- Empty input ends the round.
- Timer only checked between questions.
- `save_meta_event()` is called but undefined.

## Changelog
- **v1.7.0**: PWA update flow (network-first HTML, update banner, no reload mid-round). Round length setting (120/180/300 s, default 180) used by all rounds and logged in `round_seconds`. Pooled gates: counted rounds need >= 8 answered, window grows to >= 60 questions (3-6 rounds), Drill/Advance on pooled accuracy plus per-round floors (75% / 88%) and a tag rule (>= 8 attempts, >= 20% miss); mode card shows "X% over N q"; stall rule uses question-weighted pooled accuracy of counted rounds. Drill tag selection from the last 10 rounds (weak tag: >= 15 attempts, >= 10% miss, >= 1.5× overall miss rate), 60% targeted round-robin. Mul Lab Combine stage, and the plan's Mul Lab extra picks Combine or Facts. End-of-round miss review with a per-mode breakdown line. `?selftest=1` console self-test. No CSV column changes.
- **v1.7.1**: Version bump only for the label: commit 11f71ce shipped the v1.7.0 features under the already-used v1.7.0 label (the PWA update release), so phones on it saw no version change; v1.7.1 makes the header and update banner show the new version. Today's plan Mul Lab extra now appears whenever add advanced or mul intermediate is not at Advance, independent of the planned rounds and mul's pooled accuracy (at most one; none when both are at Advance). Stage choice unchanged. Self-test covers the new trigger.
- **v1.7.2**: Today's plan removed (UI, button, `buildPlan`, plan labels, `SETTINGS.plan`). Its lab and Combine suggestions and the Stalled badge now live on the mode cards (`SETTINGS.suggest`); the lab suggestion uses the last 3 counted rounds, Combine uses the last 60 Combine answers. Miss review adds a ones-digit check line for sub and div. Mul Lab Combine speed reference 3000 ms -> 4000 ms (display only). Self-test checks the Combine suggestion instead of the plan extra. No CSV, gate, or storage changes.
