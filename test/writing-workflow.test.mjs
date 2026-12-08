import assert from "node:assert/strict";
import test from "node:test";
import { writingStructure, writingWorkflow } from "../src/writing/index.mjs";

test("abstract structure offers both templates when stage is unknown", () => {
  const result = writingStructure({ section: "abstract" });
  assert.deepEqual(
    result.templates.map(({ researchStage }) => researchStage),
    ["proposal", "final"],
  );
  assert.match(result.templates[0].markdown, /metode yang direncanakan/);
  assert.doesNotMatch(result.templates[0].markdown, /laporkan hasil/i);
  assert.match(result.templates[1].markdown, /kesimpulan/);
  assert.equal(result.confirmationStatus, "proposed");
  assert.ok(result.context.missing.includes("researchStage"));
  assert.ok(result.settingsToConfirm.includes("Batas kata"));
});

test("chapter structure exposes the supplied outline and keeps a sample bridging paragraph", () => {
  const result = writingStructure({
    section: "chapter_1",
    context: {
      chapterStructure: ["Latar Penelitian", "Rumusan Masalah"],
      title: "Evaluasi penelitian",
      phenomenon: "Konteks fenomena",
      problem: "Contoh masalah",
      researchQuestions: [{ id: "RQ1", text: "Apa masalahnya?" }],
    },
  });
  assert.deepEqual(result.userStructure, ["Latar Penelitian", "Rumusan Masalah"]);
  assert.deepEqual(result.context.missing, []);
  assert.match(result.templates[0].markdown, /^# BAB I.*\n\n\[Perkenalkan/m);
  assert.equal(result.confirmationStatus, "proposed");
});

test("proposal workflow gives instructions before drafting and accepts missing empirical results", () => {
  const result = writingWorkflow({ section: "abstract", mode: "draft", researchStage: "proposal" });
  assert.equal(result.steps[0].tool, "writing_rules");
  assert.match(result.steps[3].sectionInstruction, /belum diperoleh/);
  assert.equal(result.context.missing.includes("results"), false);
  assert.ok(result.steps.some((step) => step.tool === "writing_validate"));
  assert.ok(result.evidence.captureIfAvailable.includes("sha256"));
  assert.equal(result.qualityGate.revisionLimit, 3);
  assert.match(
    result.semanticRubric.find(({ ruleId }) => ruleId === "ABS-002").review,
    /lokasi dan alasan/,
  );
});

test("final workflow asks for results and conclusion until supplied", () => {
  const input = { section: "abstract", mode: "review", researchStage: "final" };
  const missing = writingWorkflow(input);
  assert.ok(missing.context.missing.includes("results"));
  assert.ok(missing.context.missing.includes("conclusion"));
  const supplied = writingWorkflow({
    ...input,
    context: {
      phenomenon: "Konteks",
      problems: [{ id: "P1", text: "Masalah" }],
      objectives: "Tujuan",
      method: "Metode",
      results: "Hasil yang tersedia",
      conclusion: "Kesimpulan yang didukung",
    },
  });
  assert.deepEqual(supplied.context.missing, []);
  assert.match(supplied.steps[3].action, /laporkan/i);
});

test("chapter revision workflow guides evidence retrieval and respects its revision limit", () => {
  const result = writingWorkflow({ section: "chapter_1", mode: "revise", revisionLimit: 2 });
  assert.ok(result.steps[2].tools.includes("pdf_read"));
  assert.match(result.steps[3].sectionInstruction, /pengantar bab/);
  assert.match(result.steps[3].action, /pertahankan fakta/i);
  assert.equal(
    result.semanticRubric.some(({ ruleId }) => ruleId === "CH1-004"),
    false,
  );
  assert.equal(result.qualityGate.revisionLimit, 2);
  assert.match(result.qualityGate.readyWhen, /saran tidak memblokir/);
});

test("abstract workflow without a stage asks for confirmation and connects the chapter", () => {
  const result = writingWorkflow({ section: "abstract", mode: "draft" });
  assert.match(result.steps[3].sectionInstruction, /Konfirmasi.*BAB I/);
});

test("DOCX workflow loads layout requirements, validates the document, and requests a direct Word file", () => {
  const { outputFormat, steps, deliverable } = writingWorkflow({
    section: "chapter_1",
    mode: "draft",
    outputFormat: "docx",
  });
  assert.equal(outputFormat, "docx");
  assert.equal(steps[0].tool, "writing_rules");
  assert.equal(steps[2].tool, "writing_document_constraints");
  assert.ok(steps.findIndex(({ tool }) => tool === "writing_validate") > 2);
  assert.equal(steps.at(-1).tool, "writing_validate_document");
  assert.match(steps.at(-1).action, /hasil render/);
  assert.match(steps.at(-1).action, /serahkan file \.docx/);
  assert.deepEqual(deliverable, {
    type: "file",
    extension: ".docx",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
});
