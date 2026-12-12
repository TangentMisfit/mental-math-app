// v1.7.0: in-app self-test, round length, Mul Lab Combine, plan stage, miss review.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const htmlSource = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");

function makeEl() {
  return {
    style: {}, textContent: "", innerHTML: "", className: "", disabled: false,
    classList: { add() {}, remove() {} },
    appendChild() {}, removeChild() {}, setAttribute() {}, getAttribute() { return null; }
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


console.log("In-app self-test (?selftest=1)");

test("runSelfTest passes every check", () => {
  const r = app.runSelfTest();
  assert.strictEqual(r.failed, 0, Array.from(r.lines).join("\n"));
  assert.ok(r.passed >= 9);
});

console.log("Round length");

test("default 180 s; options 120/180/300; stored under mma_round_seconds", () => {
  const a = loadApp();
  assert.strictEqual(a.getRoundSeconds(), 180);
  a.setRoundSeconds(120);
  assert.strictEqual(a.localStorage.getItem("mma_round_seconds"), "120");
  assert.strictEqual(a.getRoundSeconds(), 120);
  a.setRoundSeconds(999); // ignored
  assert.strictEqual(a.getRoundSeconds(), 120);
  a.localStorage.setItem("mma_round_seconds", "45");
  assert.strictEqual(a.getRoundSeconds(), 180, "invalid stored value falls back to 180");
});

["normal", "drill", "lab"].forEach((kind) => {
  test(kind + " round uses the setting and logs it in round_seconds", () => {
    const a = loadApp();
    a.setRoundSeconds(300);
    const t0 = Date.now();
    if (kind === "lab") a.startRound("mullab", "combine", false);
    else a.startRound("add", "intermediate", kind === "drill");
    assert.strictEqual(a.round.roundSeconds, 300);
    assert.ok(a.round.endsAt - t0 >= 299000 && a.round.endsAt - t0 <= 301000);
    a.round.answerBuffer = String(a.round.current.answer);
    a.submitAnswer();
    a.endRound();
    assert.strictEqual(a.getRounds()[0].round_seconds, 300);
    assert.ok(a.roundsToCSV(a.getRounds()).split("\n")[1].split(",")[3] === "300");
  });
});

console.log("Mul Lab Combine");

test("combine round is logged as mullab/combine, sublab=false, never in a gate", () => {
  const a = loadApp();
  a.startRound("mullab", "combine", false);
  assert.strictEqual(a.round.gateBefore, null);
  const q = a.round.current;
  assert.ok(/^\d+ \+ \d+$/.test(q.question), q.question);
  assert.ok(/^combine:x[3-9]$/.test(q.tags[0]), q.tags[0]);
  a.round.answerBuffer = String(q.answer + 100);
  a.submitAnswer();
  a.endRound();
  const r = a.getRounds()[0];
  assert.strictEqual(r.mode, "mullab");
  assert.strictEqual(r.difficulty, "combine");
  assert.strictEqual(r.sublab, false);
  assert.strictEqual(a.getQuestions()[0].question, q.question + " = ?");
  assert.strictEqual(a.getQualifyingRounds(a.getRounds(), "mullab", "combine").length, 0);
  assert.ok(/Avg .* vs ref 3000ms/.test(a.__els["sum-speed-ref"].textContent), a.__els["sum-speed-ref"].textContent);
});

test("Combine is in the Mul Lab stage picker", () => {
  assert.deepStrictEqual(Array.from(app.SETTINGS.mulLab.drills), ["facts", "combine"]);
  assert.strictEqual(app.SETTINGS.mulLab.drillLabels.combine, "Combine");
});

test("combine: d = 2 and d = 5 never qualify; d 3, 4, 6-9 all reachable", () => {
  const ds = {};
  for (let i = 0; i < 3000; i++) ds[app.genMulCombine().tags[0]] = true;
  assert.deepStrictEqual(Object.keys(ds).sort(), ["combine:x3", "combine:x4", "combine:x6", "combine:x7", "combine:x8", "combine:x9"]);
});

console.log("Plan: Mul Lab stage");

function mulRounds(accs, mode, difficulty, prefix) {
  return accs.map((acc, i) => ({ timestamp: new Date(Date.UTC(2026, 0, 1) + i * 60000).toISOString(), mode: mode || "mul",
    difficulty: difficulty || "intermediate", asked: 100, correct: acc, accuracy: acc, avg_time_ms: 3000,
    round_id: (prefix || "mm") + i, drill: false, legacy: false }));
}

test("mul below 90%: extra is Mul Lab > Combine while mul intermediate is not at Advance", () => {
  const plan = app.buildPlan(mulRounds([70, 75, 81]), []);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(plan.labs)), [{ lab: "mullab", forMode: "mul", stage: "combine" }]);
});

test("Facts kept when its last-3-round pooled accuracy is < 95%", () => {
  const facts = mulRounds([100, 100, 100, 80], "mullab", "facts", "f"); // last 3: 100/100/80 = 93.3%
  const plan = app.buildPlan(mulRounds([70, 75, 81]).concat(facts), []);
  assert.strictEqual(plan.labs[0].stage, "facts");
  const good = mulRounds([80, 96, 95, 97], "mullab", "facts", "g"); // last 3: 96%
  assert.strictEqual(app.buildPlan(mulRounds([70, 75, 81]).concat(good), []).labs[0].stage, "combine");
});

test("no Mul Lab extra when add advanced and mul intermediate are both at Advance", () => {
  const rounds = mulRounds([100, 100, 100], "add", "advanced", "aa").concat(mulRounds([100, 100, 100], "mul", "intermediate", "mi"));
  assert.strictEqual(app.mulLabPlanStage(rounds, []), null);
  assert.strictEqual(app.buildPlan(rounds, []).labs.filter((l) => l.lab === "mullab").length, 0);
  assert.strictEqual(app.mulLabPlanStage(rounds.slice(0, 3), []), "combine");
});

test("Mul Lab extra shown even when mul is not in the plan or is at/above 90%", () => {
  // mul intermediate Hold at 93% pooled; add advanced has no rounds (Calibrating)
  const plan = app.buildPlan(mulRounds([93, 93, 93]), []);
  assert.strictEqual(plan.labs.filter((l) => l.lab === "mullab").length, 1);
  // no rounds at all: mul is planned only as Start, extra still offered once
  const empty = app.buildPlan([], []);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(empty.labs)), [{ lab: "mullab", forMode: "mul", stage: "combine" }]);
});

console.log("Stall rule");

test("stall compares question-weighted pooled accuracy of last 5 vs prior 5 counted rounds", () => {
  const specs = [[100, 80], [100, 80], [100, 80], [100, 80], [100, 80], // prior 5: 80%
    [10, 9], [10, 9], [10, 9], [10, 9], [200, 160]];                     // last 5: mean 88%, pooled 81.7%
  const rounds = specs.map(([asked, correct], i) => ({ timestamp: new Date(Date.UTC(2026, 0, 1) + i * 60000).toISOString(),
    mode: "add", difficulty: "advanced", asked, correct, accuracy: correct / asked * 100, avg_time_ms: 3000,
    round_id: "s" + i, drill: false, legacy: false }));
  assert.ok(app.isStalled(rounds, "add", "advanced", { status: "Hold" }), "pooled gain 1.7 pts < 2.0");
  rounds[9].correct = 180; // pooled last 5 = 216/240 = 90%
  assert.ok(!app.isStalled(rounds, "add", "advanced", { status: "Hold" }));
  // drill rounds are not counted rounds
  const withDrill = rounds.map((r, i) => Object.assign({}, r, { drill: i === 0 }));
  assert.ok(!app.isStalled(withDrill, "add", "advanced", { status: "Hold" }), "only 9 counted rounds");
});

console.log("Miss review breakdowns");

test("breakdown lines per mode", () => {
  const cases = [
    ["add", "advanced", "437 + 386 = ?", "437 + 386: 700 + 110 + 13 = 823"],
    ["add", "intermediate", "47 + 38 = ?", "47 + 38: 70 + 15 = 85"],
    ["sub", "advanced", "854 - 566 = ?", "854 - 566: 854 - 500 = 354, 354 - 66 = 288"],
    ["sub", "intermediate", "85 - 37 = ?", "85 - 37: 85 - 30 = 55, 55 - 7 = 48"],
    ["mul", "intermediate", "68 × 6 = ?", "68 × 6: 360 + 48 = 408"],
    ["mul", "advanced", "47 × 36 = ?", "47 × 36: 1410 + 282 = 1692"],
    ["div", "intermediate", "444 ÷ 12 = ?", "444 ÷ 12: 37 × 12 = 444"],
    ["mullab", "combine", "360 + 48 = ?", "360 + 48: 60 + 48 = 108, so 300 + 108 = 408"],
    ["mullab", "facts", "7 × 8 = ?", ""],
    ["sublab", "complement", "100 - 37 = ?", ""],
    ["sublab", "flash", "854 - 566 = ?", ""]
  ];
  cases.forEach(([m, d, q, want]) => assert.strictEqual(app.missBreakdown(m, d, q), want, m + " " + q));
});

test("every generated add/sub/mul/div question gets a breakdown that ends in the answer", () => {
  ["add", "sub", "mul", "div"].forEach((m) => ["beginner", "intermediate", "advanced"].forEach((d) => {
    for (let i = 0; i < 300; i++) {
      const q = app.generate(m, d);
      const b = app.missBreakdown(m, d, q.question + " = ?");
      const last = Number(b.split(" = ").pop());
      if (m === "div") assert.ok(b.endsWith(" = " + q.question.split(" ")[0]), b);
      else assert.strictEqual(last, q.answer, b);
    }
  }));
});

test("summary miss rows carry the breakdown line", () => {
  const a = loadApp();
  const rows = [];
  a.document.createElement = () => { const e = { style: {}, classList: { add() {}, remove() {} }, appendChild() {} }; rows.push(e); return e; };
  a.startRound("mul", "intermediate", false);
  const q = a.round.current;
  a.round.answerBuffer = String(q.answer + 10);
  a.submitAnswer();
  a.endRound();
  const html = rows.map((e) => e.innerHTML || "").join("\n");
  assert.ok(html.indexOf('class="miss-break">' + a.missBreakdown("mul", "intermediate", q.question + " = ?") + "<") !== -1, html);
});

console.log("\n" + passed + " passed, " + failed + " failed");
if (failed > 0) process.exit(1);
