import assert from "node:assert/strict";
import test from "node:test";
import { writingValidate } from "../src/writing/index.mjs";

const finding = (result, id) => result.findings.find(({ ruleId }) => ruleId === id);
const programmatic = (result, id) => finding(result, id).components.programmatic;
const abstract = (content, options) =>
  writingValidate({
    section: "abstract",
    researchStage: "proposal",
    isComplete: true,
    content,
    ...options,
  });
const chapter = (content, options) =>
  writingValidate({
    section: "chapter_1",
    isComplete: true,
    content,
    ...options,
  });

const manuscript = `# BAB I — PENDAHULUAN

Bab ini mengantar pembahasan.

## 1.1 Identifikasi Permasalahan

1. Masalah satu.
   - Rincian pertama.
2. Masalah dua.
3. Masalah tiga.

## 1.2 Pertanyaan Penelitian

- Bagaimana masalah satu?
- Bagaimana masalah dua?
- Bagaimana masalah tiga?
`;

test("unformatted glossary terms are reported on their original Markdown line", () => {
  const report = abstract(
    "\n# Abstrak\n\nRiset ini menggunakan\nmachine learning dan *deep learning*.\n",
  );
  const italics = programmatic(report, "GLB-001");
  assert.equal(italics.status, "fail");
  assert.deepEqual(italics.violations, [{ line: 5 }]);
  assert.equal(report.status, "violations_found");
});

test("CommonMark emphasis accepts nested emphasis and excludes code, but bold alone is insufficient", () => {
  const content =
    "***machine learning***, _deep learning_, dan `research questions`.\n\n```text\nmachine learning\n```";
  const report = abstract(content);
  assert.equal(programmatic(report, "GLB-001").status, "pass");
  assert.equal(finding(report, "GLB-001").status, "needs_review");
  assert.equal(programmatic(abstract("**machine learning**"), "GLB-001").status, "fail");
  assert.equal(programmatic(abstract("*machine* learning"), "GLB-001").status, "fail");
});

test("terminology in quoted and referenced text is flagged for review while prose is checked", () => {
  const report = abstract(
    [
      "Tulisan ini menilai kecerdasan artifisial.",
      "> Kajian kecerdasan buatan",
      "Sumber “kecerdasan buatan” dikutip di [kajian kecerdasan buatan](https://example.com).",
      "Istilah <em>kecerdasan buatan</em> berasal dari sumber.",
      "## Referensi",
      "Contoh Kecerdasan Buatan.",
      "## Draf",
      "Penggunaan kecerdasan buatan dalam penelitian.",
    ].join("\n\n"),
  );
  const terminology = programmatic(report, "GLB-002");
  assert.deepEqual(
    terminology.protectedLocations,
    [3, 5, 5, 7, 11].map((line) => ({ line })),
  );
  assert.deepEqual(terminology.violations, [{ line: 15 }]);
  assert.equal(terminology.status, "fail");
  assert.equal(programmatic(abstract('"Kecerdasan Buatan"'), "GLB-002").status, "needs_review");
});

test("English abstract skips the Indonesian glossary and terminology checks", () => {
  const report = abstract("Machine learning is used in this study.", {
    structuredData: { language: "en" },
  });
  assert.equal(finding(report, "GLB-001").status, "not_applicable");
  assert.equal(finding(report, "GLB-002").status, "not_applicable");
  assert.equal(report.status, "review_required");
});

test("the semantic abstract checks remain pending and candidate rules do not decide the gate", () => {
  const report = abstract("Hal tersebut merupakan masalah dalam penelitian ini.");
  const clarity = finding(report, "ABS-001");
  assert.equal(clarity.status, "needs_review");
  assert.equal(finding(report, "ABS-002").status, "needs_review");
  assert.match(clarity.components.semantic.suggestion, /lokasi/);
  assert.equal(finding(report, "ABS-004").severity, "advisory");
  assert.equal(
    report.findings.some(({ ruleId }) => ruleId === "GLB-006"),
    false,
  );
  assert.equal(
    Object.values(report.summary).reduce((sum, count) => sum + count),
    report.findings.length,
  );
  assert.equal(report.status, "review_required");

  const withAdvisoryGap = chapter(manuscript);
  assert.equal(finding(withAdvisoryGap, "CH1-008").status, "not_evaluated");
  assert.equal(withAdvisoryGap.status, "review_required");
});

test("final checks mark missing research data without claiming that content corroborates results", () => {
  const report = abstract("Hasil ditampilkan dalam pembahasan.", { researchStage: "final" });
  assert.deepEqual(report.missingContext, ["results", "conclusion"]);
  assert.equal(report.status, "incomplete");
  const complete = abstract("Hasil tersedia untuk tinjauan.", {
    researchStage: "final",
    structuredData: { results: "Hasil pengguna", conclusion: "Kesimpulan pengguna" },
  });
  assert.equal(complete.status, "review_required");
  assert.deepEqual(abstract("Draf.", { researchStage: undefined }).missingContext, [
    "researchStage",
  ]);
});

test("BAB I requires prose between chapter and subchapter headings on complete drafts", () => {
  const accepted = chapter(manuscript);
  const bridging = finding(accepted, "GLB-006");
  assert.deepEqual(bridging.aliases, ["CH1-001"]);
  assert.equal(bridging.components.programmatic.status, "pass");
  assert.equal(bridging.status, "needs_review");
  assert.deepEqual(bridging.components.programmatic.location, { line: 3 });

  const withOnlyQuote = manuscript.replace("Bab ini mengantar pembahasan.", "> Kutipan.");
  assert.equal(finding(chapter(withOnlyQuote), "GLB-006").status, "fail");
  assert.equal(
    finding(chapter(withOnlyQuote, { isComplete: false }), "GLB-006").status,
    "not_evaluated",
  );
  assert.equal(
    finding(chapter("## Latar Belakang\n\nCuplikan."), "GLB-006").status,
    "not_evaluated",
  );
  assert.equal(
    accepted.findings.some(({ ruleId }) => ruleId === "CH1-001"),
    false,
  );
});

test("counts compare top-level list items in the manuscript and never mark substance as passing", () => {
  const equal = chapter(`${manuscript}\n# BAB II\n\n## Pertanyaan Penelitian\n\n- Abaikan?`);
  const count = programmatic(equal, "CH1-004");
  assert.equal(count.status, "pass");
  assert.equal(count.scope, "draft");
  assert.deepEqual(count.draftCounts, { problems: 3, researchQuestions: 3 });
  assert.equal(finding(equal, "CH1-005").status, "needs_review");
  assert.equal(finding(equal, "GLB-005").status, "needs_review");
  const mismatch = chapter(manuscript.replace("- Bagaimana masalah tiga?\n", ""));
  assert.equal(programmatic(mismatch, "CH1-004").status, "fail");
  assert.equal(mismatch.status, "violations_found");
});

test("the count marks excerpts and ambiguous layouts unevaluated without complete structured lists", () => {
  for (const content of [
    manuscript,
    "# BAB I\n\n## Identifikasi Masalah\n\n1. A\n\n### Rincian\n\n- B",
    "## Identifikasi Masalah\n\n1. `\n\n2.\n\n## Rumusan Masalah\n\n1. Pernyataan.",
  ]) {
    const result = chapter(content, { isComplete: false });
    assert.equal(programmatic(result, "CH1-004").status, "not_evaluated");
    assert.equal(result.status, "incomplete");
  }
  const duplicate = chapter(`${manuscript}\n## 1.3 Pertanyaan Penelitian\n\n- Duplikat?`);
  assert.equal(programmatic(duplicate, "CH1-004").status, "not_evaluated");
  const rumusan = chapter(manuscript.replace("Pertanyaan Penelitian", "Rumusan Masalah"));
  assert.equal(programmatic(rumusan, "CH1-004").status, "pass");
  const statement = chapter(
    manuscript
      .replace("Pertanyaan Penelitian", "Rumusan Masalah")
      .replace("Bagaimana masalah tiga?", "Pernyataan."),
  );
  assert.equal(programmatic(statement, "CH1-004").status, "not_evaluated");
  assert.equal(
    programmatic(chapter(manuscript.replace("BAB I ", "BAB II ")), "CH1-004").status,
    "not_evaluated",
  );
});

test("structured-only counts apply to supplied data and never pass the draft gate", () => {
  const structuredData = {
    problems: [{ id: "P1", text: "Masalah satu." }],
    researchQuestions: [{ id: "RQ1", text: "Bagaimana masalah satu?" }],
  };
  const report = chapter("# BAB I\n\nCuplikan tanpa daftar.", { structuredData });
  assert.equal(programmatic(report, "CH1-004").status, "pass");
  assert.equal(programmatic(report, "CH1-004").scope, "structured_data");
  assert.equal(report.status, "incomplete");

  const check = programmatic(
    chapter(manuscript, {
      structuredData: {
        problems: ["Masalah tiga.", "MASALAH DUa", "**Masalah satu.**"].map((text, index) => ({
          id: `P${index}`,
          text,
        })),
      },
    }),
    "CH1-004",
  );
  assert.equal(check.status, "pass");
  assert.equal(check.scope, "draft");
});

test("conflicting structured lists require reconciliation even when cardinality matches", () => {
  const report = chapter(manuscript, {
    structuredData: {
      problems: ["Masalah satu.", "Masalah berbeda.", "Masalah tiga."].map((text, index) => ({
        id: `P${index}`,
        text,
      })),
    },
  });
  const check = programmatic(report, "CH1-004");
  assert.deepEqual(check.conflicts, ["problems"]);
  assert.equal(check.status, "not_evaluated");
  assert.match(check.message, /Rekonsiliasi/);
  assert.equal(report.status, "incomplete");
});

test("citation markers are located while evaluating evidence stays with the client", () => {
  const report = chapter(
    manuscript.replace("Bab ini mengantar pembahasan.", "Sumber membahas konteks (Penulis, 2025)."),
  );
  const citations = finding(report, "CH1-008");
  assert.equal(citations.components.programmatic.status, "pass");
  assert.deepEqual(citations.components.programmatic.locations, [{ line: 3 }]);
  assert.equal(citations.status, "needs_review");
});

test("location list is capped without dropping the total number of glossary violations", () => {
  const report = abstract("machine learning. ".repeat(40));
  const terms = programmatic(report, "GLB-001");
  assert.equal(terms.violations.length, 20);
  assert.equal(terms.totalViolations, 40);
});

test("the bridging check skips inline code and defers raw HTML to manual review", () => {
  const withCode = manuscript.replace("Bab ini mengantar pembahasan.", "`intro()`");
  assert.equal(finding(chapter(withCode), "GLB-006").status, "fail");
  const withHtml = manuscript.replace("Bab ini mengantar pembahasan.", "<p>Pengantar.</p>");
  assert.equal(finding(chapter(withHtml), "GLB-006").status, "not_evaluated");
});
