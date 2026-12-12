const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const htmlSource = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");

function loadApp() {
  const html = htmlSource;
  const match = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!match) throw new Error("Could not find inline script in docs/index.html");
  const code = match[1];

  const store = {};
  const fakeLocalStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  };

  const sandbox = {
    console,
    localStorage: fakeLocalStorage,
    document: {
      addEventListener: () => {},
      querySelectorAll: () => [],
      createElement: () => ({ style: {}, classList: { add() {}, remove() {} } }),
      body: { appendChild() {}, removeChild() {} }
    },
    navigator: {},
    window: {},
    Date,
    Math,
    JSON
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return sandbox;
}

const app = loadApp();

let passed = 0, failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log("  ok - " + name);
  } catch (e) {
    failed++;
    console.log("  FAIL - " + name);
    console.log("    " + e.message);
  }
}

function repeatCheck(fn, n) {
  for (let i = 0; i < n; i++) fn();
}

console.log("Generators: range checks");

test("add beginner stays in 0-20", () => {
  repeatCheck(() => {
    const q = app.genAdd("beginner");
    const [a, b] = q.question.split(" + ").map(Number);
    assert.ok(a >= 0 && a <= 20, "a in range");
    assert.ok(b >= 0 && b <= 20, "b in range");
    assert.strictEqual(q.answer, a + b);
  }, 500);
});

test("add intermediate stays in 0-100 with filler removed", () => {
  repeatCheck(() => {
    const q = app.genAdd("intermediate");
    const [a, b] = q.question.split(" + ").map(Number);
    assert.ok(a >= 10 && a <= 100, "a >= 10: " + q.question);
    assert.ok(b >= 10 && b <= 100, "b >= 10: " + q.question);
    assert.ok(!(a % 10 === 0 && b % 10 === 0), "both multiples of 10: " + q.question);
  }, 2000);
});

test("add advanced stays in 100-999", () => {
  repeatCheck(() => {
    const q = app.genAdd("advanced");
    const [a, b] = q.question.split(" + ").map(Number);
    assert.ok(a >= 100 && a <= 999);
    assert.ok(b >= 100 && b <= 999);
  }, 500);
});

test("sub beginner: a>=b, both 0-20", () => {
  repeatCheck(() => {
    const q = app.genSub("beginner");
    const [a, b] = q.question.split(" - ").map(Number);
    assert.ok(a >= 0 && a <= 20 && b >= 0 && b <= 20);
    assert.ok(a >= b);
    assert.strictEqual(q.answer, a - b);
  }, 500);
});

test("sub intermediate: a>=b, both 0-100, filler removed", () => {
  repeatCheck(() => {
    const q = app.genSub("intermediate");
    const [a, b] = q.question.split(" - ").map(Number);
    assert.ok(a <= 100 && b >= 10, q.question);
    assert.ok(a >= b);
    assert.ok(b !== 0);
    assert.ok(!(a % 10 === 0 && b % 10 === 0), "both multiples of 10: " + q.question);
  }, 2000);
});

test("beginner and advanced add/sub are not filler-filtered", () => {
  assert.strictEqual(app.isFiller("add", "beginner", 3, 0), false);
  assert.strictEqual(app.isFiller("sub", "advanced", 300, 200), false);
  assert.strictEqual(app.isFiller("add", "intermediate", 30, 40), true);
  assert.strictEqual(app.isFiller("sub", "intermediate", 45, 7), true);
});

test("sub advanced: a>=b, both 100-999", () => {
  repeatCheck(() => {
    const q = app.genSub("advanced");
    const [a, b] = q.question.split(" - ").map(Number);
    assert.ok(a >= 100 && a <= 999 && b >= 100 && b <= 999);
    assert.ok(a >= b);
  }, 500);
});

test("mul beginner: a,b in 1-12", () => {
  repeatCheck(() => {
    const q = app.genMul("beginner");
    const [a, b] = q.question.split(" × ").map(Number);
    assert.ok(a >= 1 && a <= 12 && b >= 1 && b <= 12);
    assert.strictEqual(q.answer, a * b);
  }, 500);
});

test("mul intermediate: a in 10-99, b in 2-9", () => {
  repeatCheck(() => {
    const q = app.genMul("intermediate");
    const [a, b] = q.question.split(" × ").map(Number);
    assert.ok(a >= 10 && a <= 99);
    assert.ok(b >= 2 && b <= 9);
  }, 500);
});

test("mul advanced: a,b in 10-99", () => {
  repeatCheck(() => {
    const q = app.genMul("advanced");
    const [a, b] = q.question.split(" × ").map(Number);
    assert.ok(a >= 10 && a <= 99 && b >= 10 && b <= 99);
  }, 500);
});

test("div beginner: divisor 2-12, quotient 2-12, clean division", () => {
  repeatCheck(() => {
    const q = app.genDiv("beginner");
    const [dividend, divisor] = q.question.split(" ÷ ").map(Number);
    assert.ok(divisor >= 2 && divisor <= 12);
    assert.ok(q.answer >= 2 && q.answer <= 12);
    assert.strictEqual(dividend, divisor * q.answer);
  }, 500);
});

test("div intermediate: divisor 3-12, quotient 13-40 (changed from Python)", () => {
  repeatCheck(() => {
    const q = app.genDiv("intermediate");
    const [dividend, divisor] = q.question.split(" ÷ ").map(Number);
    assert.ok(divisor >= 3 && divisor <= 12);
    assert.ok(q.answer >= 13 && q.answer <= 40);
    assert.strictEqual(dividend, divisor * q.answer);
  }, 500);
});

test("div advanced: divisor 2-19, quotient 5-99", () => {
  repeatCheck(() => {
    const q = app.genDiv("advanced");
    const [dividend, divisor] = q.question.split(" ÷ ").map(Number);
    assert.ok(divisor >= 2 && divisor <= 19);
    assert.ok(q.answer >= 5 && q.answer <= 99);
    assert.strictEqual(dividend, divisor * q.answer);
  }, 500);
});

console.log("Tags: known examples");

function tagOf(arr) { return JSON.stringify(arr); }

test("add positional carry: spec examples", () => {
  assert.strictEqual(tagOf(app.tagsForAdd(174, 463)), tagOf(["carry:tens"]));
  assert.strictEqual(tagOf(app.tagsForAdd(938, 698)), tagOf(["carry:ones+tens+hundreds"]));
  assert.strictEqual(tagOf(app.tagsForAdd(757, 151)), tagOf(["carry:tens"]));
});
test("add positional carry: none, chained carry counted where it happens", () => {
  assert.strictEqual(tagOf(app.tagsForAdd(12, 3)), tagOf(["carry:none"]));
  // 95 + 5: ones 10 -> carry; tens 9+0+1 = 10 -> chained carry in tens
  assert.strictEqual(tagOf(app.tagsForAdd(95, 5)), tagOf(["carry:ones+tens"]));
  // 450 + 560: tens 5+6 carry, hundreds 4+5+1 carry
  assert.strictEqual(tagOf(app.tagsForAdd(450, 560)), tagOf(["carry:tens+hundreds"]));
  assert.strictEqual(tagOf(app.tagsForAdd(15, 8)), tagOf(["carry:ones"]));
});
test("sub positional borrow", () => {
  assert.strictEqual(tagOf(app.tagsForSub(8, 3)), tagOf(["borrow:none", "borrow0"]));
  assert.strictEqual(tagOf(app.tagsForSub(32, 15)), tagOf(["borrow:ones", "borrow1"]));
  assert.strictEqual(tagOf(app.tagsForSub(300, 199)), tagOf(["borrow:ones+tens", "borrow2"]));
  assert.strictEqual(tagOf(app.tagsForSub(512, 371)), tagOf(["borrow:tens", "borrow1"]));
  // 403 - 197: ones 3<7 borrow; tens 0-1 < 9 borrow; hundreds 4-1 >= 1
  assert.strictEqual(tagOf(app.tagsForSub(403, 197)), tagOf(["borrow:ones+tens", "borrow2"]));
});
test("tagsForRow recomputes add/sub/mul tags from question text, ignoring stored tags", () => {
  assert.strictEqual(tagOf(app.tagsForRow({ mode: "add", question: "174 + 463 = ?", tags: ["carry:1"] })), tagOf(["carry:tens"]));
  assert.strictEqual(tagOf(app.tagsForRow({ mode: "sub", question: "32 - 15 = ?", tags: ["borrow:1"] })), tagOf(["borrow:ones", "borrow1"]));
  assert.strictEqual(tagOf(app.tagsForRow({ mode: "mul", question: "87 × 6 = ?", tags: ["x6", "carry:2+"] })), tagOf(["x6", "carry:ones+tens"]));
  assert.strictEqual(tagOf(app.tagsForRow({ mode: "div", question: "84 ÷ 7 = ?", tags: ["div7"] })), tagOf(["div7"]));
});
test("gate tag stats use recomputed tags, stored rows untouched", () => {
  const q = { round_id: "rA", mode: "add", question: "174 + 463 = ?", correct: true, skipped: false, latency_ms: 1000, tags: ["carry:1"] };
  const stats = app.computeTagStats([q]);
  assert.deepStrictEqual(Array.from(stats.map((t) => t.tag)), ["carry:tens"]);
  assert.deepStrictEqual(Array.from(q.tags), ["carry:1"]);
});

test("mul tags single-digit operand tag (x7)", () => {
  const tags = app.tagsForMul(23, 7);
  assert.ok(tags.indexOf("x7") !== -1, "expected x7 tag, got " + tags.join(","));
});
test("mul tags no single-digit tag when both multi-digit", () => {
  const tags = app.tagsForMul(23, 45);
  assert.ok(!tags.some((t) => /^x\d+$/.test(t)), "unexpected single-digit tag: " + tags.join(","));
});
test("mul positional carries across partial products", () => {
  // 23x5 = 115 carries in ones and tens; 23x4 shifted carries in tens; 115 + 920 carries in hundreds
  assert.strictEqual(JSON.stringify(app.tagsForMul(23, 45)), JSON.stringify(["carry:ones+tens+hundreds"]));
  assert.strictEqual(JSON.stringify(app.tagsForMul(87, 6)), JSON.stringify(["x6", "carry:ones+tens"]));
  assert.strictEqual(JSON.stringify(app.tagsForMul(6, 87)), JSON.stringify(["x6", "carry:ones+tens"]));
  assert.strictEqual(JSON.stringify(app.tagsForMul(21, 3)), JSON.stringify(["x3", "carry:none"]));
});

test("div tag matches divisor", () => {
  assert.strictEqual(JSON.stringify(app.tagsForDiv(7)), JSON.stringify(["div7"]));
});

console.log("No repeated question text within a round");

test("generateUnique avoids repeats", () => {
  const seen = {};
  const seenSet = { has: (q) => !!seen[q] };
  const questions = [];
  for (let i = 0; i < 30; i++) {
    const q = app.generateUnique("div", "beginner", seenSet, null);
    seen[q.question] = true;
    questions.push(q.question);
  }
  const unique = new Set(questions);
  // div beginner has 11*11=121 possible combos, so 30 draws should stay unique
  assert.strictEqual(unique.size, questions.length);
});

console.log("Gate logic: sample round data");

function makeRound(overrides) {
  return Object.assign({
    timestamp: new Date().toISOString(),
    mode: "add",
    difficulty: "intermediate",
    round_seconds: 300,
    asked: 20,
    correct: 20,
    accuracy: 100,
    avg_time_ms: 2000,
    round_id: "r" + Math.random(),
    drill: false,
    legacy: false
  }, overrides);
}

// Consistent asked/correct/accuracy.
function mr(asked, correct, overrides) {
  return makeRound(Object.assign({ asked, correct, accuracy: Math.round(correct / asked * 1000) / 10 }, overrides || {}));
}
// Distinct descending timestamps: first entry is newest.
function ordered(list) {
  const base = Date.UTC(2026, 0, 1);
  return list.map((r, i) => Object.assign(r, { timestamp: new Date(base - i * 60000).toISOString() }));
}

test("Calibrating when fewer than 3 counted rounds", () => {
  const rounds = [makeRound({}), makeRound({})];
  const gate = app.computeGate("add", "intermediate", rounds, []);
  assert.strictEqual(gate.status, "Calibrating");
  assert.strictEqual(gate.label, "Calibrating (2/3, 40/60 q)");
});

test("rounds below 8 answered do not count; 8 does", () => {
  const rounds = [makeRound({ asked: 5 }), makeRound({ asked: 7 }), makeRound({ asked: 3 })];
  assert.strictEqual(app.computeGate("add", "intermediate", rounds, []).window.length, 0);
  assert.strictEqual(app.SETTINGS.gate.minAnswered, 8);
  assert.strictEqual(app.getQualifyingRounds([mr(8, 8)], "add", "intermediate").length, 1);
});

test("Calibrating when the window holds < 60 answered", () => {
  const rounds = ordered([mr(10, 10), mr(10, 10), mr(10, 10), mr(10, 10), mr(10, 10)]);
  const gate = app.computeGate("add", "intermediate", rounds, []);
  assert.strictEqual(gate.status, "Calibrating");
  assert.strictEqual(gate.window.length, 5);
  assert.strictEqual(gate.windowAnswered, 50);
});

test("window walks back to >= 60 q, min 3, max 6 rounds, newest first", () => {
  const r17 = ordered(Array.from({ length: 8 }, () => mr(17, 17)));
  const w = app.getQualifyingRounds(r17, "add", "intermediate");
  assert.strictEqual(w.length, 4);
  assert.strictEqual(w[0], r17[0]);
  assert.strictEqual(app.getQualifyingRounds(ordered([mr(80, 80), mr(80, 80), mr(80, 80), mr(80, 80)]), "add", "intermediate").length, 3);
  assert.strictEqual(app.getQualifyingRounds(ordered(Array.from({ length: 9 }, () => mr(9, 9))), "add", "intermediate").length, 6);
});

test("drill, legacy, and lab rounds never enter the window", () => {
  const rounds = ordered([mr(20, 0, { drill: true }), mr(20, 0, { legacy: true }), mr(20, 0, { sublab: true }),
    mr(20, 20), mr(20, 20), mr(20, 20)]);
  const gate = app.computeGate("add", "intermediate", rounds, []);
  assert.strictEqual(gate.status, "Advance");
  assert.strictEqual(gate.pooledAccuracy, 100);
});

test("SPEED_CEILING_MULT is 1.5; speed targets unchanged", () => {
  assert.strictEqual(app.SETTINGS.SPEED_CEILING_MULT, 1.5);
  assert.strictEqual(JSON.stringify(app.SETTINGS.speedTargetMs), JSON.stringify({
    add: { beginner: 3000, intermediate: 4500, advanced: 7000 },
    sub: { beginner: 3000, intermediate: 4500, advanced: 7000 },
    mul: { beginner: 3000, intermediate: 5000, advanced: 15000 },
    div: { beginner: 3000, intermediate: 5000, advanced: 7000 }
  }));
  assert.strictEqual(app.speedCeilingMs("add", "intermediate"), 6750);
});

test("Advance: pooled >= 95%, no round < 88%, window avg latency <= target x 1.5", () => {
  // pooled 57/60 = 95%; rounds 100/95/90; avg 6000ms is over goal but under ceiling
  const rounds = ordered([mr(20, 20, { avg_time_ms: 6000 }), mr(20, 19, { avg_time_ms: 6000 }), mr(20, 18, { avg_time_ms: 6000 })]);
  const gate = app.computeGate("add", "intermediate", rounds, []);
  assert.strictEqual(gate.status, "Advance");
  assert.strictEqual(gate.avgLatency, 6000);
});

test("Advance at exactly the ceiling", () => {
  const rounds = [makeRound({ avg_time_ms: 6750 }), makeRound({ avg_time_ms: 6750 }), makeRound({ avg_time_ms: 6750 })];
  assert.strictEqual(app.computeGate("add", "intermediate", rounds, []).status, "Advance");
});

test("Hold with speed reason when accuracy passes but latency is over the ceiling", () => {
  const rounds = [makeRound({ avg_time_ms: 7000 }), makeRound({ avg_time_ms: 7000 }), makeRound({ avg_time_ms: 7000 })];
  const gate = app.computeGate("add", "intermediate", rounds, []);
  assert.strictEqual(gate.status, "Hold");
  assert.strictEqual(gate.reason, "Accuracy passing; speed above ceiling");
});

test("Hold: pooled 93.3% -> 'need 95%'", () => {
  const gate = app.computeGate("add", "intermediate", ordered([mr(20, 19), mr(20, 19), mr(20, 18)]), []);
  assert.strictEqual(gate.status, "Hold");
  assert.strictEqual(gate.reason, "Pooled 93.3%; need 95%");
});

test("Hold: pooled 96% with a round at 85% -> 'one round below 88%'", () => {
  const gate = app.computeGate("add", "intermediate", ordered([mr(40, 40), mr(40, 39), mr(20, 17)]), []);
  assert.strictEqual(gate.status, "Hold");
  assert.strictEqual(gate.reason, "Pooled 96%; one round below 88%");
});

test("Drill: pooled < 90%", () => {
  const gate = app.computeGate("add", "intermediate", ordered([mr(40, 36), mr(40, 35), mr(20, 18)]), []);
  assert.strictEqual(gate.status, "Drill");
  assert.strictEqual(gate.reason, "Pooled 89%; below 90%");
});

test("Drill: a single window round < 75% even with pooled >= 95%, checked before Advance", () => {
  const gate = app.computeGate("add", "intermediate", ordered([mr(100, 100), mr(100, 100), mr(10, 7)]), []);
  assert.ok(gate.pooledAccuracy >= 95);
  assert.strictEqual(gate.status, "Drill");
});

test("Drill: a tag with >= 8 attempts and miss rate >= 20%; 7 attempts not enough", () => {
  const rounds = ordered([mr(20, 19, { round_id: "rA" }), mr(20, 19, { round_id: "rB" }), mr(20, 19, { round_id: "rC" })]);
  const qs = (n, misses) => Array.from({ length: n }, (_, i) => ({ round_id: ["rA", "rB", "rC"][i % 3], mode: "div",
    difficulty: "intermediate", correct: i >= misses, skipped: false, latency_ms: 1000, tags: ["div7"] }));
  const g8 = app.computeGate("add", "intermediate", rounds, qs(10, 2));
  assert.strictEqual(g8.status, "Drill");
  assert.deepStrictEqual(Array.from(g8.drillTags, (t) => t.tag), ["div7"]);
  assert.notStrictEqual(app.computeGate("add", "intermediate", rounds, qs(7, 2)).status, "Drill");
  assert.notStrictEqual(app.computeGate("add", "intermediate", rounds, qs(10, 1)).status, "Drill");
});

test("slow tag (avg latency >= 1.5x target) is speed focus, not Drill", () => {
  const rounds = [
    makeRound({ round_id: "rA", accuracy: 96 }),
    makeRound({ round_id: "rB", accuracy: 96 }),
    makeRound({ round_id: "rC", accuracy: 96 })
  ];
  const questions = [];
  ["rA", "rB", "rC"].forEach((rid) => {
    for (let i = 0; i < 3; i++) {
      questions.push({
        round_id: rid, mode: "add", difficulty: "intermediate",
        correct: true, skipped: false, latency_ms: 7000, tags: ["carry:1"]
      });
    }
  });
  // add intermediate target 4500ms, 1.5x = 6750ms; 7000 exceeds it
  const gate = app.computeGate("add", "intermediate", rounds, questions);
  assert.notStrictEqual(gate.status, "Drill");
  assert.strictEqual(gate.status, "Advance"); // rounds avg 2000ms, all 96%
  assert.deepStrictEqual(Array.from(gate.speedFocus, (t) => t.tag), ["carry:1"]);
});

test("speed focus needs >= 3 attempts", () => {
  const rounds = [
    makeRound({ round_id: "rA" }), makeRound({ round_id: "rB" }), makeRound({ round_id: "rC" })
  ];
  const questions = ["rA", "rB"].map((rid) => ({
    round_id: rid, correct: true, skipped: false, latency_ms: 9000, tags: ["carry:1"]
  }));
  assert.strictEqual(app.computeGate("add", "intermediate", rounds, questions).speedFocus.length, 0);
});

test("skipped questions excluded from tag stats", () => {
  const rounds = [
    makeRound({ round_id: "rA", accuracy: 96 }),
    makeRound({ round_id: "rB", accuracy: 96 }),
    makeRound({ round_id: "rC", accuracy: 96 })
  ];
  const questions = [];
  ["rA", "rB", "rC"].forEach((rid) => {
    questions.push({ round_id: rid, correct: false, skipped: true, latency_ms: null, tags: ["carry:1"] });
    questions.push({ round_id: rid, correct: true, skipped: false, latency_ms: 1000, tags: ["carry:1"] });
  });
  const gate = app.computeGate("add", "intermediate", rounds, questions);
  const tagStat = gate.tagStats.find((t) => t.tag === "carry:1");
  assert.strictEqual(tagStat.attempts, 3, "skipped questions should not count as attempts");
});

test("weakestTags ranks by miss rate then latency, respects min attempts", () => {
  const tagStats = [
    { tag: "a", attempts: 2, misses: 2, missRate: 1, avgLatency: 100 }, // excluded, <3 attempts
    { tag: "b", attempts: 5, misses: 1, missRate: 0.2, avgLatency: 3000 },
    { tag: "c", attempts: 5, misses: 2, missRate: 0.4, avgLatency: 1000 }
  ];
  const weak = app.weakestTags(tagStats, 2);
  assert.deepStrictEqual(weak.map((t) => t.tag), ["c", "b"]);
});

test("Drill status unlocks nothing; Advance sets sticky unlock flag", () => {
  const rounds = [
    makeRound({ mode: "div", difficulty: "intermediate", accuracy: 100, avg_time_ms: 2000 }),
    makeRound({ mode: "div", difficulty: "intermediate", accuracy: 96, avg_time_ms: 2000 }),
    makeRound({ mode: "div", difficulty: "intermediate", accuracy: 95, avg_time_ms: 2000 })
  ];
  const unlocked = app.refreshUnlocks(rounds, []);
  assert.strictEqual(unlocked.div, true);
  assert.strictEqual(app.currentLevel("div", unlocked), "advanced");
});

console.log("Drill tag selection");

function hq(question, correct, latency, extra) {
  return Object.assign({ mode: "add", difficulty: "intermediate", question: question + " = ?", correct, skipped: false, latency_ms: latency }, extra || {});
}

// 10 rounds of 20 q: carry:tens (52 + 61) 40 tries, carry:none (12 + 13) 160 tries.
function drillHistory(tensMisses, noneMisses) {
  const rounds = ordered(Array.from({ length: 10 }, (_, i) => mr(20, 20, { round_id: "h" + i, drill: i % 2 === 0 })));
  const qs = [];
  rounds.forEach((r, i) => {
    for (let k = 0; k < 4; k++) qs.push(hq("52 + 61", !(i * 4 + k < tensMisses), 1000, { round_id: r.round_id }));
    for (let k = 0; k < 16; k++) qs.push(hq("12 + 13", !(i * 16 + k < noneMisses), 1000, { round_id: r.round_id }));
  });
  return { rounds, qs };
}

test("weak tag: >= 15 attempts, miss rate >= 10%, and >= 1.5x overall miss rate", () => {
  const h = drillHistory(8, 0); // tens 20% vs overall 4%
  assert.deepStrictEqual(Array.from(app.drillWeakTags(h.rounds, h.qs, "add", "intermediate")), ["carry:tens"]);
  const lowAbs = drillHistory(3, 0); // tens 7.5%: below 10%
  assert.strictEqual(app.drillWeakTags(lowAbs.rounds, lowAbs.qs, "add", "intermediate").length, 0);
  const flat = drillHistory(6, 24); // tens 15%, none 15%, overall 15%: not 1.5x
  assert.strictEqual(app.drillWeakTags(flat.rounds, flat.qs, "add", "intermediate").length, 0);
});

test("weak tags need >= 15 attempts", () => {
  const h = drillHistory(8, 0);
  const few = h.qs.filter((q) => q.question !== "52 + 61 = ?" || Number(q.round_id.slice(1)) < 3).slice(0);
  // 12 carry:tens attempts left, 8 misses
  assert.strictEqual(app.drillWeakTags(h.rounds, few, "add", "intermediate").length, 0);
});

test("drill history uses last 10 counted + drill rounds, no legacy or labs", () => {
  const h = drillHistory(0, 0);
  const old = ordered(Array.from({ length: 11 }, (_, i) => mr(20, 0, { round_id: "o" + i }))).slice(10);
  old[0].timestamp = "2020-01-01T00:00:00.000Z";
  const extra = [mr(20, 0, { round_id: "L", legacy: true }), mr(20, 0, { round_id: "S", sublab: true })];
  const bad = ["o10", "L", "S"].flatMap((rid) => Array.from({ length: 20 }, () => hq("52 + 61", false, 1000, { round_id: rid })));
  const rounds = h.rounds.concat(old, extra);
  assert.strictEqual(app.drillHistoryRounds(rounds, "add", "intermediate").length, 10);
  assert.strictEqual(app.drillWeakTags(rounds, h.qs.concat(bad), "add", "intermediate").length, 0);
});

test("drill targets fall back to the gate's Drill tags, else the normal mix", () => {
  const gate = { drillTags: [{ tag: "carry:ones" }] };
  assert.deepStrictEqual(Array.from(app.drillTargetTags([], [], "add", "intermediate", gate)), ["carry:ones"]);
  assert.strictEqual(app.drillTargetTags([], [], "add", "intermediate", { drillTags: [] }).length, 0);
  const h = drillHistory(8, 0);
  assert.deepStrictEqual(Array.from(app.drillTargetTags(h.rounds, h.qs, "add", "intermediate", gate)), ["carry:tens"]);
});

test("60% of drill slots are targeted (3 of every 5)", () => {
  let n = 0;
  for (let i = 0; i < 100; i++) if (app.isTargetedDrillSlot(i)) n++;
  assert.strictEqual(n, 60);
  let five = 0;
  for (let i = 0; i < 5; i++) if (app.isTargetedDrillSlot(i)) five++;
  assert.strictEqual(five, 3);
});

test("generateUnique with target tag returns a matching question", () => {
  const seenSet = { has: () => false };
  for (let i = 0; i < 50; i++) {
    const q = app.generateUnique("add", "advanced", seenSet, "carry:ones+tens+hundreds");
    assert.ok(q.tags.indexOf("carry:ones+tens+hundreds") !== -1, q.question);
  }
});

console.log("len_mismatch typing-error flag");

test("lenMismatch: wrong with different digit count only", () => {
  assert.strictEqual(app.lenMismatch(false, "1135", "135"), true);
  assert.strictEqual(app.lenMismatch(false, "136", "135"), false);
  assert.strictEqual(app.lenMismatch(true, "135", "135"), false);
  assert.strictEqual(app.lenMismatch(false, "13", 135), true);
});

test("questions.csv keeps len_mismatch as the 13th column (later columns are appended after it)", () => {
  const csv = app.questionsToCSV([
    { question: "52 + 61 = ?", correct_answer: 113, user_answer: "1113", correct: false, skipped: false, tags: ["carry:tens"], len_mismatch: true },
    { question: "52 + 61 = ?", correct_answer: 113, user_answer: "", correct: false, skipped: true, tags: ["carry:tens"] }
  ]);
  const lines = csv.split("\n");
  const header = lines[0].split(",");
  assert.strictEqual(header[12], "len_mismatch");
  assert.strictEqual(lines[1].split(",")[12], "true");
  assert.strictEqual(lines[2].split(",")[12], "false", "skipped rows are never len_mismatch");
});

console.log("error_type (diagnostic)");

test("error_type cases", () => {
  const et = (c, u) => app.errorType(false, false, String(u), c);
  assert.strictEqual(et(1003, 993), "slip_tens");
  assert.strictEqual(et(847, 947), "slip_hundreds");
  assert.strictEqual(et(414, 416), "slip_ones");
  assert.strictEqual(et(79, 779), "slip_hundreds");
  assert.strictEqual(et(371, 369), "slip_ones");
  assert.strictEqual(et(147, 177), "slip_tens");
  // 192 vs 262 is |diff| 70, a multiple of 10 in 10-90, so the rule gives slip_tens.
  assert.strictEqual(et(192, 262), "slip_tens");
  assert.strictEqual(et(192, 265), "other");   // 73
  assert.strictEqual(et(100, 1100), "other");  // 1000: beyond hundreds
  assert.strictEqual(et(420, 560), "other");   // 140: not a multiple of 100
  assert.strictEqual(et(5, ""), "other");
});

test("error_type is blank for correct and skipped answers", () => {
  assert.strictEqual(app.errorType(true, false, "12", 12), "");
  assert.strictEqual(app.errorType(false, true, "", 12), "");
});

test("questions.csv appends error_type as the last column, computed for old rows", () => {
  const csv = app.questionsToCSV([
    { question: "60 × 7 = ?", correct_answer: 420, user_answer: "560", correct: false, skipped: false, tags: [] },
    { question: "52 + 61 = ?", correct_answer: 113, user_answer: "113", correct: true, skipped: false, tags: [] },
    { question: "52 + 61 = ?", correct_answer: 113, user_answer: "", correct: false, skipped: true, tags: [] },
    { question: "500 + 503 = ?", correct_answer: 1003, user_answer: "993", correct: false, skipped: false, tags: [] }
  ]);
  const lines = csv.split("\n");
  const header = lines[0].split(",");
  assert.strictEqual(header[header.length - 1], "error_type");
  assert.strictEqual(header[header.length - 2], "stepped");
  assert.ok(lines[1].endsWith(",other"), lines[1]);
  assert.ok(lines[2].endsWith(","), lines[2]);
  assert.ok(lines[3].endsWith(","), lines[3]);
  assert.ok(lines[4].endsWith(",slip_tens"), lines[4]);
  lines.forEach((l) => assert.strictEqual(l.split(",").length, header.length));
});

test("error_type is not a gate tag: a round of slips does not add tags", () => {
  const rounds = [makeRound({ round_id: "rA" }), makeRound({ round_id: "rB" }), makeRound({ round_id: "rC" })];
  const questions = ["rA", "rB", "rC"].map((rid) => ({
    round_id: rid, mode: "add", difficulty: "intermediate", question: "52 + 61 = ?", correct_answer: 113,
    user_answer: "123", correct: true, skipped: false, latency_ms: 1000, tags: []
  }));
  const gate = app.computeGate("add", "intermediate", rounds, questions);
  assert.ok(gate.tagStats.every((t) => app.ERROR_TYPES.indexOf(t.tag) === -1));
});

test("topErrorType and breakdown text", () => {
  const c = app.errorTypeCounts([
    { correct: false, skipped: false, user_answer: "993", correct_answer: 1003 },
    { correct: false, skipped: false, user_answer: "123", correct_answer: 113 },
    { correct: false, skipped: false, user_answer: "947", correct_answer: 847 },
    { correct: true, skipped: false, user_answer: "5", correct_answer: 5 }
  ]);
  assert.strictEqual(c.total, 3);
  assert.strictEqual(app.topErrorType(c), "slip_tens");
  assert.strictEqual(app.errorTypeBreakdownText(c), "slip_tens 2, slip_hundreds 1");
});

test("mode card breakdown covers window rounds plus drill rounds since the window started", () => {
  const t0 = Date.now();
  const iso = (ms) => new Date(t0 + ms).toISOString();
  const win = [makeRound({ round_id: "w1", timestamp: iso(1000) }), makeRound({ round_id: "w2", timestamp: iso(2000) })];
  const rounds = win.concat([
    makeRound({ round_id: "d_old", drill: true, timestamp: iso(0) }),
    makeRound({ round_id: "d_new", drill: true, timestamp: iso(1500) }),
    makeRound({ round_id: "d_other", drill: true, difficulty: "advanced", timestamp: iso(1500) })
  ]);
  const ids = app.errorBreakdownRounds(rounds, "add", "intermediate", win).map((r) => r.round_id);
  assert.deepStrictEqual(Array.from(ids), ["w1", "w2", "d_new"]);
});

console.log("CSV import mapping");

test("mult-beginner / n/a maps to mul / beginner", () => {
  const row = app.parseLegacyRow(["2025-01-01T00:00:00", "mult-beginner", "n/a", "60", "20", "19", "95.0", "3000"]);
  assert.strictEqual(row.mode, "mul");
  assert.strictEqual(row.difficulty, "beginner");
  assert.strictEqual(row.legacy, true);
});

test("rows with asked < 5 are skipped on import", () => {
  const csv = "timestamp,mode,difficulty,round_seconds,asked,correct,accuracy,avg_time_ms\n" +
    "2025-01-01T00:00:00,add,beginner,60,3,3,100.0,2000\n" +
    "2025-01-02T00:00:00,add,beginner,60,10,9,90.0,2500\n";
  const result = app.importLegacyCSV(csv, []);
  assert.strictEqual(result.imported.length, 1);
  assert.strictEqual(result.skipped, 1);
});

test("duplicate timestamp+mode+difficulty is deduped", () => {
  const existing = [{ timestamp: "2025-01-02T00:00:00", mode: "add", difficulty: "beginner" }];
  const csv = "timestamp,mode,difficulty,round_seconds,asked,correct,accuracy,avg_time_ms\n" +
    "2025-01-02T00:00:00,add,beginner,60,10,9,90.0,2500\n";
  const result = app.importLegacyCSV(csv, existing);
  assert.strictEqual(result.imported.length, 0);
  assert.strictEqual(result.skipped, 1);
});

test("10-column row keeps pct stage name", () => {
  const row = app.parseLegacyRow(["2025-01-01T00:00:00", "add", "beginner", "60", "20", "19", "95.0", "3000", "x", "stage4"]);
  assert.strictEqual(row.stage, "stage4");
});

console.log("Storage key namespacing");

test("storage keys use an app-specific prefix, not a generic one", () => {
  assert.ok(app.SETTINGS.storageKeys.rounds.indexOf("mma_") === 0);
  assert.ok(app.SETTINGS.storageKeys.questions.indexOf("mma_") === 0);
  assert.ok(app.SETTINGS.storageKeys.unlocked.indexOf("mma_") === 0);
});

test("migrateLegacyStorageKeys moves old unprefixed data to the new keys", () => {
  const fresh = loadApp();
  fresh.localStorage.setItem("mm_rounds", JSON.stringify([{ mode: "add" }]));
  fresh.localStorage.setItem("mm_questions", JSON.stringify([{ mode: "add" }]));
  fresh.localStorage.setItem("mm_unlocked", JSON.stringify({ add: true }));

  fresh.migrateLegacyStorageKeys();

  assert.strictEqual(fresh.localStorage.getItem("mm_rounds"), null, "old rounds key should be removed");
  assert.strictEqual(fresh.getRounds().length, 1);
  assert.strictEqual(fresh.getQuestions().length, 1);
  assert.strictEqual(fresh.getUnlocked().add, true);
});

test("migration does not overwrite data already present under the new keys", () => {
  const fresh = loadApp();
  fresh.localStorage.setItem("mm_rounds", JSON.stringify([{ mode: "old" }]));
  fresh.saveRounds([{ mode: "new" }]);

  fresh.migrateLegacyStorageKeys();

  assert.strictEqual(fresh.getRounds().length, 1);
  assert.strictEqual(fresh.getRounds()[0].mode, "new");
});

console.log("Export uses two separate buttons (avoids Android Chrome multi-download block)");

test("two distinct export buttons exist, each bound to its own single download", () => {
  assert.ok(/id="btn-export-rounds"/.test(htmlSource), "expected a dedicated rounds export button");
  assert.ok(/id="btn-export-questions"/.test(htmlSource), "expected a dedicated questions export button");
  assert.strictEqual(typeof app.handleExportRounds, "function");
  assert.strictEqual(typeof app.handleExportQuestions, "function");
  assert.strictEqual(app.handleExport, undefined, "combined single-button export handler should be gone");
});

test("handleExportRounds triggers exactly one download, for rounds.csv only", () => {
  const fresh = loadApp();
  const calls = [];
  fresh.triggerDownload = (filename) => calls.push(filename);
  fresh.handleExportRounds();
  assert.deepStrictEqual(calls, ["rounds.csv"]);
});

test("handleExportQuestions triggers exactly one download, for questions.csv only", () => {
  const fresh = loadApp();
  const calls = [];
  fresh.triggerDownload = (filename) => calls.push(filename);
  fresh.handleExportQuestions();
  assert.deepStrictEqual(calls, ["questions.csv"]);
});

console.log("\n" + passed + " passed, " + failed + " failed");
if (failed > 0) process.exit(1);
