// Mode cards: lab and Combine suggestions, Stalled badge, ones-digit miss check.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const htmlSource = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");

function makeEl() {
  return {
    style: {}, textContent: "", innerHTML: "", className: "", disabled: false,
    classList: { add() {}, remove() {} },
    children: [],
    appendChild(c) { this.children.push(c); }, removeChild() {}, setAttribute() {}, getAttribute() { return null; }
  };
}

function loadApp() {
  const code = htmlSource.match(/<script>([\s\S]*?)<\/script>/)[1];
  const store = {};
  const els = {};
  const sandbox = {
    console,
    localStorage: {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; }
    },
    document: {
      addEventListener: () => {},
      querySelectorAll: () => [],
      getElementById: (id) => els[id] || (els[id] = makeEl()),
      createElement: () => makeEl(),
      body: { appendChild() {}, removeChild() {} }
    },
    navigator: {},
    window: {},
    setInterval: () => 0, clearInterval: () => {},
    setTimeout: () => 0, clearTimeout: () => {},
    Date, Math, JSON
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  sandbox.__els = els;
  return sandbox;
}

const app = loadApp();

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("  ok - " + name); }
  catch (e) { failed++; console.log("  FAIL - " + name); console.log("    " + e.message); }
}

let seq = 0;
const T0 = Date.UTC(2026, 0, 1);
// Rounds for mode/difficulty with the given accuracies, oldest first.
function rounds(mode, difficulty, accs, extra) {
  return accs.map((acc) => Object.assign({
    timestamp: new Date(T0 + (seq++) * 60000).toISOString(), mode, difficulty, round_seconds: 300,
    asked: 100, correct: acc, accuracy: acc, avg_time_ms: 2000,
    round_id: "r" + seq, drill: false, legacy: false
  }, extra || {}));
}


// Rendered card HTML per v1 mode, in SETTINGS.modes order.
function cards(rs, qs) {
  const a = loadApp();
  a.saveRounds(rs);
  a.saveQuestions(qs || []);
  a.renderDashboard();
  const out = {};
  a.__els["mode-cards"].children.forEach((c, i) => { out[a.SETTINGS.modes[i]] = c.innerHTML; });
  return out;
}
function combineQs(n, correct) {
  const out = [];
  for (let i = 0; i < n; i++) out.push({ timestamp: new Date(T0 + i * 1000).toISOString(), round_id: "c", mode: "mullab",
    difficulty: "combine", question: "360 + 48 = ?", correct_answer: 408, user_answer: i < correct ? 408 : 418,
    correct: i < correct, skipped: false, latency_ms: 2000, tags: ["combine:x6"] });
  return out;
}
// add advanced and mul intermediate both at Advance.
function bothAdvance() {
  return [].concat(rounds("add", "advanced", [100, 100, 100]), rounds("mul", "intermediate", [100, 100, 100]));
}

console.log("Mode cards");

test("Today's plan is gone", () => {
  const a = loadApp();
  ["buildPlan", "buildTodaysPlan", "mulLabPlanStage", "practiceRounds"].forEach((f) => assert.strictEqual(typeof a[f], "undefined", f));
  assert.strictEqual(a.SETTINGS.plan, undefined);
  assert.ok(!/plan-card|plan-list|btn-build-plan|Today's plan|Maintenance/.test(htmlSource));
});

test("Sub Lab suggested when the last 3 counted sub rounds pool below 90%", () => {
  assert.ok(cards(rounds("sub", "intermediate", [96, 96, 80, 88, 88])).sub.includes("Suggested: Sub Lab"));
  assert.ok(!cards(rounds("sub", "intermediate", [80, 80, 80, 92, 90, 89])).sub.includes("Suggested: Sub Lab"), "last 3 pool 90.3%");
  assert.ok(!cards([]).sub.includes("Suggested: Sub Lab"), "no counted rounds");
  // drill, legacy, and lab rounds are not counted rounds
  const rs = [].concat(rounds("sub", "intermediate", [96, 96, 96]), rounds("sub", "intermediate", [50], { drill: true }),
    rounds("sub", "intermediate", [50], { legacy: true }), rounds("sublab", "complement", [50], { sublab: true }));
  assert.ok(!cards(rs).sub.includes("Suggested: Sub Lab"));
});

test("Mul Lab suggested on the mul card only, by the same rule", () => {
  const c = cards(rounds("mul", "intermediate", [70, 75, 81]));
  assert.ok(c.mul.includes("Suggested: Mul Lab"));
  ["add", "sub", "div"].forEach((m) => assert.ok(!/Suggested: (Sub|Mul) Lab/.test(c[m]), m));
});

test("Combine suggested on add and mul cards when a target is not Advance and Combine < 95% over 60", () => {
  const c = cards([], []);
  assert.ok(c.add.includes("Suggested: Combine") && c.mul.includes("Suggested: Combine"), "fewer than 60 answers counts as met");
  assert.ok(!c.sub.includes("Suggested: Combine") && !c.div.includes("Suggested: Combine"));
  const a = loadApp();
  const holdMul = rounds("add", "advanced", [100, 100, 100]).concat(rounds("mul", "intermediate", [93, 93, 93]));
  assert.ok(a.combineSuggested(holdMul, combineQs(60, 56)), "93% over 60");
  assert.ok(!a.combineSuggested(holdMul, combineQs(60, 57)), "95% over 60");
  assert.ok(a.combineSuggested(holdMul, combineQs(59, 59)), "59 answers");
  // only the most recent 60 count; skipped answers are not answers
  const old = combineQs(20, 0).map((q) => Object.assign(q, { timestamp: new Date(T0 - 1e7).toISOString() }));
  const skipped = combineQs(10, 0).map((q) => Object.assign(q, { skipped: true }));
  assert.ok(!a.combineSuggested(holdMul, old.concat(combineQs(60, 60), skipped)));
  // facts answers are not Combine answers
  const facts = combineQs(60, 60).map((q) => Object.assign(q, { difficulty: "facts" }));
  assert.ok(a.combineSuggested(holdMul, facts));
  assert.ok(!a.combineSuggested(bothAdvance(), []), "both Advance");
  const b = cards(bothAdvance(), []);
  assert.ok(!b.add.includes("Suggested: Combine") && !b.mul.includes("Suggested: Combine"));
});

test("stalled mode shows a Stalled badge; Advance never stalls", () => {
  const rs = rounds("add", "intermediate", [88, 87, 88, 86, 88, 87, 88, 86, 87, 88, 86, 88]);
  assert.ok(cards(rs).add.includes('<span class="badge stalled">Stalled</span>'));
  assert.ok(!cards(rounds("add", "intermediate", [88, 88, 88, 88, 88, 92, 92, 92, 92, 92])).add.includes("Stalled"));
});

test("stall rule: >= 10 rounds, last 5 vs previous 5 by >= 2.0 pts, not Advance", () => {
  const g = { status: "Hold" };
  assert.ok(!app.isStalled(rounds("add", "advanced", [80, 80, 80, 80, 80, 80, 80, 80, 80]), "add", "advanced", g), "9 rounds: not enough");
  assert.ok(app.isStalled(rounds("add", "advanced", [80, 80, 80, 80, 80, 81, 82, 81, 82, 81]), "add", "advanced", g), "+1.4 pts: stalled");
  assert.ok(!app.isStalled(rounds("add", "advanced", [80, 80, 80, 80, 80, 82, 82, 82, 82, 82]), "add", "advanced", g), "+2.0 pts: improving");
  assert.ok(!app.isStalled(rounds("add", "advanced", [80, 80, 80, 80, 80, 80, 80, 80, 80, 80]), "add", "advanced", { status: "Advance" }), "Advance: never stalled");
  const mixed = [].concat(
    rounds("add", "advanced", [50, 50, 50]),
    rounds("add", "advanced", [80, 80, 80, 80, 80]),
    rounds("add", "advanced", [90, 90, 90, 90, 90]),
    rounds("add", "advanced", [10, 10], { drill: true }),
    rounds("add", "advanced", [10, 10, 10], { legacy: true }),
    rounds("sublab", "complement", [10, 10, 10], { sublab: true })
  );
  assert.ok(!app.isStalled(mixed, "add", "advanced", g), "last 5 avg 90 vs previous 5 avg 80");
});

console.log("Ones-digit check");

test("sub: shown only when the ones digit would have caught the miss", () => {
  assert.strictEqual(app.onesCheckLine("sub", "854 - 566 = ?", 298), "", "298 + 566 = 864: ones digit agrees");
  assert.strictEqual(app.onesCheckLine("sub", "854 - 566 = ?", 289), "Check: 289 + 566 ends in 5, 854 ends in 4.");
  assert.strictEqual(app.onesCheckLine("sub", "854 - 566 = ?", 388), "", "tens slip: ones digit agrees");
  assert.strictEqual(app.onesCheckLine("sub", "85 - 37 = ?", 47), "Check: 47 + 37 ends in 4, 85 ends in 5.");
});

test("div: shown only when the ones digit would have caught the miss", () => {
  assert.strictEqual(app.onesCheckLine("div", "444 ÷ 12 = ?", 36), "Check: 36 × 12 ends in 2, 444 ends in 4.");
  assert.strictEqual(app.onesCheckLine("div", "444 ÷ 12 = ?", 47), "", "47 × 12 = 564: ones digit agrees");
});

test("other modes, labs, and non-numeric answers get no check", () => {
  assert.strictEqual(app.onesCheckLine("add", "47 + 38 = ?", 84), "");
  assert.strictEqual(app.onesCheckLine("mul", "68 × 6 = ?", 407), "");
  assert.strictEqual(app.onesCheckLine("sublab", "100 - 37 = ?", 64), "");
  assert.strictEqual(app.onesCheckLine("mullab", "360 + 48 = ?", 407), "");
  assert.strictEqual(app.onesCheckLine("sub", "854 - 566 = ?", ""), "");
});

test("results screen miss review shows the check line under the breakdown", () => {
  const a = loadApp();
  a.startRound("sub", "intermediate", false);
  const cur = a.round.current;
  a.round.answerBuffer = String(cur.answer + 1);
  a.submitAnswer();
  a.endRound();
  const rows = a.__els["sum-misses"].children;
  assert.strictEqual(rows.length, 1);
  const m = /^(\d+) - (\d+)$/.exec(cur.question);
  const u = cur.answer + 1, b = Number(m[2]), aa = Number(m[1]);
  assert.ok(rows[0].innerHTML.includes("Check: " + u + " + " + b + " ends in " + ((u + b) % 10) + ", " + aa + " ends in " + (aa % 10) + "."), rows[0].innerHTML);
  assert.strictEqual(a.getQuestions()[0].error_type, undefined, "nothing new stored");
});

console.log("\n" + passed + " passed, " + failed + " failed");
if (failed > 0) process.exit(1);
