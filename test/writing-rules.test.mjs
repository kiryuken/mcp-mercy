import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadRuleset, loadWritingAsset, writingRules } from "../src/writing/rules.mjs";

test("writing rules merge global and section rules deterministically", () => {
  const baseline = writingRules({ section: "abstract" });
  assert.equal(baseline.rulesetVersion, "1.0.0");
  assert.deepEqual(
    baseline.active.map(({ id }) => id),
    ["GLB-001", "GLB-002", "GLB-004", "GLB-005", "ABS-001", "ABS-002"],
  );
  assert.deepEqual(baseline.candidates, []);
  assert.deepEqual(baseline.aliases, []);

  const chapter = writingRules({ section: "chapter_1", includeProposed: true });
  assert.ok(chapter.active.some(({ id }) => id === "GLB-006"));
  assert.deepEqual(
    chapter.aliases.map(({ id, ruleId }) => [id, ruleId]),
    [
      ["CH1-001", "GLB-006"],
      ["CH1-002", "GLB-004"],
      ["CH1-003", "GLB-005"],
    ],
  );
  assert.ok(chapter.active.every(({ id }) => !chapter.aliases.some((alias) => alias.id === id)));
  assert.ok(
    chapter.candidates.every(
      ({ status, severity }) => status === "proposed" && severity === "advisory",
    ),
  );
});

function modifyAsset(filename, change) {
  return (url) => {
    const value = readFileSync(url, "utf8");
    if (!url.pathname.endsWith(`/${filename}.json`)) return value;
    const group = JSON.parse(value);
    change(group);
    return JSON.stringify(group);
  };
}

for (const [name, file, change, message] of [
  [
    "invalid rule",
    "global",
    (group) => {
      group.rules[0].status = "unknown";
    },
    /Ruleset.*tidak valid/,
  ],
  [
    "wrong file scope",
    "abstract",
    (group) => {
      group.section = "chapter_1";
    },
    /Ruleset.*tidak valid/,
  ],
  [
    "version conflict",
    "abstract",
    (group) => {
      group.rulesetVersion = "2.0.0";
    },
    /Versi ruleset tidak konsisten/,
  ],
  [
    "duplicate ID",
    "abstract",
    (group) => {
      group.rules[0].id = "GLB-001";
    },
    /ID aturan ganda/,
  ],
  [
    "invalid alias",
    "chapter-01",
    (group) => {
      group.aliases[0].ruleId = "ABS-001";
    },
    /Rujukan alias/,
  ],
  [
    "duplicate alias",
    "chapter-01",
    (group) => {
      group.aliases[1].id = "CH1-001";
    },
    /ID aturan ganda/,
  ],
  [
    "wrong rule scope",
    "chapter-01",
    (group) => {
      group.rules[0].appliesTo.push("abstract");
    },
    /Cakupan aturan/,
  ],
  [
    "missing review rubric",
    "abstract",
    (group) => {
      delete group.rules[0].review;
    },
    /Rubrik semantik/,
  ],
  [
    "mandatory proposed rule",
    "abstract",
    (group) => {
      group.rules.at(-1).severity = "mandatory";
    },
    /harus bersifat advisory/,
  ],
]) {
  test(`ruleset reports ${name} explicitly`, () => {
    assert.throws(() => loadRuleset(modifyAsset(file, change)), message);
  });
}

test("missing and empty assets fail explicitly", () => {
  assert.throws(() => loadWritingAsset("./templates/absent.md"), /Asset.*absent\.md/);
  assert.throws(() => loadRuleset(() => "\n"), /Asset.*global\.json/);
});

test("the rules engine rejects sections outside the supported scope", () => {
  assert.throws(() => writingRules({ section: "chapter_2" }), /Bagian belum didukung/);
});
