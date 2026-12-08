import assert from "node:assert/strict";
import test from "node:test";
import {
  writingDocumentConstraints,
  writingDocumentConstraintsSchema,
  writingValidateDocument,
  writingValidateDocumentSchema,
} from "../src/writing/document/constraints.mjs";

function validate(profile, observed) {
  return writingValidateDocument(writingValidateDocumentSchema.parse({ profile, observed }));
}

test("DOCX catalog publishes all checklist groups and uses an empty profile by default", () => {
  const catalog = writingDocumentConstraints(writingDocumentConstraintsSchema.parse({}));
  assert.equal(catalog.format, "docx");
  assert.equal(catalog.constraintsVersion, "1.0.0");
  assert.equal(catalog.totalConstraints, 116);
  assert.deepEqual(catalog.profile, {});
  assert.equal(catalog.configuredCount, 0);
  assert.deepEqual(
    Object.fromEntries(catalog.categories.map(({ id, items }) => [id, items.length])),
    {
      pageSetup: 13,
      typography: 12,
      paragraphFormatting: 13,
      headingStructure: 8,
      abstractFormatting: 8,
      headerFooterPagination: 10,
      tableFormatting: 12,
      figureFormatting: 9,
      citationReferences: 7,
      automaticElements: 8,
      qualityAssurance: 16,
    },
  );

  const scoped = writingDocumentConstraints({
    category: "pageSetup",
    profile: { document: { pageSetup: { topMargin: 30 } } },
  });
  assert.deepEqual(
    scoped.categories.map(({ id }) => id),
    ["pageSetup"],
  );
  assert.equal(scoped.configuredCount, 1);
  assert.deepEqual(scoped.categories[0].items.find(({ key }) => key === "orientation").allowed, [
    "portrait",
    "landscape",
  ]);
  const width = scoped.categories[0].items.find(({ key }) => key === "pageWidth");
  assert.equal(width.valueType, "number");
  assert.equal(width.unit, "mm");
  assert.equal(width.allowsRange, true);
  assert.equal(scoped.categories[0].observedSchema.properties.pageWidth.type, "number");
  assert.equal(scoped.categories[0].profileSchema.properties.pageWidth.anyOf.length, 2);
});

test("validates exact values, ranges and partial styles from all eleven constraint groups", () => {
  const profile = {
    document: {
      pageSetup: {
        paperSize: "A4",
        orientation: "portrait",
        mirrorMargins: false,
        sectionBreaks: ["next_page"],
      },
      typography: { fontSize: 12, fontColor: "#1c282a", proofingLanguage: "id-ID" },
      paragraphFormatting: {
        alignment: "justify",
        lineSpacing: { mode: "multiple", value: 1.5 },
        tabStops: [{ position: 5, alignment: "left" }],
      },
      headingStructure: {
        heading1: { fontSize: 14, bold: true, outlineLevel: 1 },
        bridgingParagraph: true,
      },
      abstractFormatting: { wordCount: { min: 150, max: 250 }, keywordsCount: { max: 5 } },
      headerFooterPagination: { footerPosition: "center", automaticPageFields: true },
      tableFormatting: {
        cellPadding: { top: 2 },
        captionPosition: "above",
        repeatHeaderRows: true,
      },
      figureFormatting: {
        maximumImageWidth: { max: 160 },
        resolution: { min: 300 },
        altText: true,
      },
      citationReferences: { doiAndUrl: { doi: "when_available" }, citationReferenceMatching: true },
      automaticElements: { tableOfContents: true, hyperlinks: true },
      qualityAssurance: {
        unexpectedBlankPages: 0,
        trackedChangesAndComments: { trackedChanges: 0, comments: 0 },
        docxIntegrity: true,
      },
    },
  };
  const observed = structuredClone(profile);
  observed.document.typography.fontColor = "#1C282A";
  Object.assign(observed.document.headingStructure.heading1, { name: "Heading 1" });
  Object.assign(observed.document.abstractFormatting, { wordCount: 250, keywordsCount: 3 });
  Object.assign(observed.document.figureFormatting, { maximumImageWidth: 160, resolution: 300 });
  observed.document.citationReferences.doiAndUrl.url = "optional";
  const result = validate(profile, observed);
  assert.equal(result.status, "pass");
  assert.equal(result.assessment, "observed_values");
  assert.deepEqual(
    new Set(result.findings.map(({ category }) => category)),
    new Set(Object.keys(profile.document)),
  );
  assert.equal(result.summary.pass, 29);
  assert.equal(result.summary.fail, 0);
  assert.equal(result.summary.not_evaluated, 0);
});

test("section profiles distinguish pagination and report mismatches and missing observations", () => {
  const result = validate(
    {
      document: {
        pageSetup: { topMargin: { min: 29.95, max: 30.05 }, gutterMargin: { min: 1 } },
        qualityAssurance: {
          trackedChangesAndComments: { trackedChanges: 0, comments: 0 },
          renderedPageInspection: true,
        },
      },
      sections: {
        front: { headerFooterPagination: { romanPageNumbers: true, pageNumberRestart: 1 } },
        chapter_1: { headerFooterPagination: { arabicPageNumbers: true, pageNumberRestart: 1 } },
        appendix: { pageSetup: { orientation: "landscape" } },
      },
    },
    {
      document: {
        pageSetup: { topMargin: 30.02, gutterMargin: 0 },
        qualityAssurance: { trackedChangesAndComments: { trackedChanges: 0 } },
      },
      sections: {
        front: { headerFooterPagination: { romanPageNumbers: true, pageNumberRestart: 1 } },
        chapter_1: { headerFooterPagination: { arabicPageNumbers: true, pageNumberRestart: 3 } },
      },
    },
  );
  assert.equal(result.status, "fail");
  assert.deepEqual(result.summary, { pass: 4, fail: 2, not_evaluated: 3 });
  assert.deepEqual(
    result.findings
      .filter(({ status }) => status === "fail")
      .map(({ sectionId, key, actual }) => [sectionId, key, actual]),
    [
      [undefined, "gutterMargin", 0],
      ["chapter_1", "pageNumberRestart", 3],
    ],
  );
  const unknown = result.findings.find(({ key }) => key === "renderedPageInspection");
  assert.equal(unknown.status, "not_evaluated");
  assert.equal(Object.hasOwn(unknown, "actual"), false);
});

test("missing and unconfigured observations cannot be mistaken for a clean DOCX", () => {
  assert.equal(validate({}, {}).status, "not_configured");
  const incomplete = validate(
    { document: { qualityAssurance: { docxIntegrity: true, renderedPageInspection: true } } },
    { document: { qualityAssurance: { docxIntegrity: true } } },
  );
  assert.equal(incomplete.status, "incomplete");
  assert.deepEqual(incomplete.summary, { pass: 1, fail: 0, not_evaluated: 1 });
});

test("ordered section breaks and explicitly observed false values can fail", () => {
  const result = validate(
    {
      document: {
        pageSetup: { sectionBreaks: ["next_page", "continuous"] },
        automaticElements: { hyperlinks: true },
      },
    },
    {
      document: {
        pageSetup: { sectionBreaks: ["continuous", "next_page"] },
        automaticElements: { hyperlinks: false },
      },
    },
  );
  assert.equal(result.status, "fail");
  assert.deepEqual(result.summary, { pass: 0, fail: 2, not_evaluated: 0 });
});

test("schemas reject unsupported groups, invalid units and ranges, and invalid scopes", () => {
  for (const profile of [
    { document: { customGroup: { prop: true } } },
    { document: { pageSetup: { marginTop: 30 } } },
    { document: { typography: { fontSize: "12pt" } } },
    { document: { pageSetup: { topMargin: { min: 30, max: 29 } } } },
    { document: { abstractFormatting: { wordCount: {} } } },
    { document: { pageSetup: { columnCount: 0 } } },
    { document: { typography: { fontColor: "#XYZ" } } },
    { document: { paragraphFormatting: { lineSpacing: { mode: "multiple", value: 80 } } } },
    { sections: { "front matter": {} } },
    {
      sections: Object.fromEntries(
        Array.from({ length: 31 }, (_, index) => [`section${index}`, {}]),
      ),
    },
  ]) {
    assert.equal(writingDocumentConstraintsSchema.safeParse({ profile }).success, false);
  }
  assert.equal(writingDocumentConstraintsSchema.safeParse({ category: "unknown" }).success, false);
  assert.equal(
    writingValidateDocumentSchema.safeParse({
      profile: { document: { abstractFormatting: { wordCount: { min: 120 } } } },
      observed: { document: { abstractFormatting: { wordCount: { min: 120 } } } },
    }).success,
    false,
  );
});
