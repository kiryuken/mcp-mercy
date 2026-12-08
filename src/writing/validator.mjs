import { fromMarkdown } from "mdast-util-from-markdown";
import { chapterFrom, inlineBlock, proseBlocks, sectionList, textOf } from "./markdown.mjs";
import { writingRules } from "./rules.mjs";

const foreignTerms =
  /(?<![\p{L}\p{N}_])(?:artificial\s+intelligence|deep\s+learning|machine\s+learning|natural\s+language\s+processing|research\s+questions?)(?![\p{L}\p{N}_])/giu;
const terminology =
  /(?<![\p{L}\p{N}_])(?:kecerdasan\s+buatan|intel[ei]gensi\s+buatan)(?![\p{L}\p{N}_])/giu;
const directQuotes = /“[^“”\n]*”|‘[^‘’\n]*’|"[^"\n]*"|(?<![\p{L}\p{N}])'[^'\n]*'(?![\p{L}\p{N}])/gu;
const citationMarker =
  /\[(?:\^[^[\]\n]{1,80}|\d{1,6}(?:\s*[,–-]\s*\d{1,6})*)\]|\([^()\n]{0,150}(?:\p{L}|\.)[, ]\s*(?:19|20)\d{2}[a-z]?(?:[,;][^()\n]{0,80})?\)/u;
const maxLocations = 20;

function checkTerms(blocks, pattern, requireItalics) {
  const violations = [];
  const protectedLocations = [];
  let totalViolations = 0;
  let totalProtected = 0;
  for (const block of blocks) {
    const quotes = [...block.text.matchAll(directQuotes)];
    let quoteIndex = 0;
    let pieceIndex = 0;
    for (const match of block.text.matchAll(pattern)) {
      const start = match.index;
      const end = start + match[0].length;
      while (
        quotes[quoteIndex] &&
        quotes[quoteIndex].index + quotes[quoteIndex][0].length <= start
      ) {
        quoteIndex++;
      }
      while (block.pieces[pieceIndex].end <= start) pieceIndex++;
      let italic = true;
      let protectedText =
        block.protectedText ||
        block.hasHtml ||
        Boolean(quotes[quoteIndex] && quotes[quoteIndex].index < end);

      for (
        let index = pieceIndex;
        index < block.pieces.length && block.pieces[index].start < end;
        index++
      ) {
        const piece = block.pieces[index];
        if (block.text.slice(Math.max(start, piece.start), Math.min(end, piece.end)).trim()) {
          italic &&= piece.italic;
          protectedText ||= piece.protectedText;
        }
      }

      if (requireItalics && italic) continue;
      if (protectedText) totalProtected++;
      else totalViolations++;
      const locations = protectedText ? protectedLocations : violations;
      if (locations.length >= maxLocations) continue;
      const first = block.pieces[pieceIndex];
      const position = first.position;
      const line = Math.min(
        position.end.line,
        position.start.line + block.text.slice(first.start, start).split("\n").length - 1,
      );
      locations.push({ line });
    }
  }
  return {
    status: totalViolations ? "fail" : totalProtected ? "needs_review" : "pass",
    message: totalViolations
      ? requireItalics
        ? "Ada istilah glosarium yang belum dicetak miring."
        : "Ada varian terminologi dalam prosa. Gunakan kecerdasan artifisial."
      : totalProtected
        ? "Periksa istilah dalam konteks kutipan, judul sumber, tautan, atau HTML."
        : "Pemeriksaan terbatas pada istilah terdaftar dan penekanan Markdown yang dikenali.",
    violations,
    protectedLocations,
    totalViolations,
    totalProtected,
  };
}

function checkBridging(chapter, isComplete) {
  const firstSubheading = chapter.blocks.findIndex((node) => node.type === "heading");
  if (!chapter.heading || firstSubheading < 0) {
    return {
      status: "not_evaluated",
      message: "Judul BAB I dan subbab pertama belum dapat dikenali.",
    };
  }

  const beforeSubheading = chapter.blocks.slice(0, firstSubheading);
  const introduction = beforeSubheading.find(
    (node) => node.type === "paragraph" && /[\p{L}\p{N}]/u.test(inlineBlock(node).text),
  );
  if (introduction) {
    return {
      status: "pass",
      location: { line: introduction.position.start.line },
      message: "Paragraf pengantar ditemukan.",
    };
  }

  if (
    beforeSubheading.some(
      (node) => node.type === "html" && /<(?:p|div|section|article|main)\b/iu.test(node.value),
    )
  ) {
    return {
      status: "not_evaluated",
      location: { line: chapter.heading.position.start.line },
      message: "Pengantar berbentuk HTML perlu diperiksa secara manual.",
    };
  }

  return {
    status: isComplete ? "fail" : "not_evaluated",
    location: { line: chapter.heading.position.start.line },
    message: isComplete
      ? "Tambahkan paragraf pengantar sebelum subbab pertama."
      : "Pengantar belum terlihat pada cuplikan. Periksa BAB I lengkap.",
  };
}

const listTypes = ["problems", "researchQuestions"];

function normalizedList(items) {
  return items
    .map((text) =>
      text
        .normalize("NFC")
        .replace(/\s+/gu, " ")
        .trim()
        .replace(/[.?!]+$/u, "")
        .toLowerCase(),
    )
    .sort();
}

function counts(lists) {
  return Object.fromEntries(
    listTypes.filter((type) => lists[type]).map((type) => [type, lists[type].length]),
  );
}

function checkCounts(blocks, structuredData, isComplete) {
  const sections = Object.fromEntries(listTypes.map((type) => [type, sectionList(blocks, type)]));
  const draft = Object.fromEntries(listTypes.map((type) => [type, sections[type]?.items]));
  const supplied = Object.fromEntries(
    listTypes.map((type) => [
      type,
      structuredData[type]?.map(({ text }) => textOf(fromMarkdown(text))),
    ]),
  );
  const locations = Object.fromEntries(
    listTypes.filter((type) => sections[type]).map((type) => [type, { line: sections[type].line }]),
  );
  const draftCounts = counts(draft);
  const structuredCounts = counts(supplied);
  const conflicts = listTypes.filter(
    (type) =>
      draft[type] &&
      supplied[type] &&
      JSON.stringify(normalizedList(draft[type])) !==
        JSON.stringify(normalizedList(supplied[type])),
  );
  const details = { draftCounts, structuredCounts, locations };
  if (conflicts.length) {
    return {
      ...details,
      conflicts,
      scope: "undetermined",
      status: "not_evaluated",
      message:
        "Daftar pada Markdown dan data terstruktur berbeda. Rekonsiliasi daftar sebelum menilai hitungan.",
    };
  }

  let scope;
  let selected;
  if (isComplete && listTypes.every((type) => draft[type])) {
    scope = "draft";
    selected = draftCounts;
  } else if (listTypes.every((type) => supplied[type])) {
    scope = "structured_data";
    selected = structuredCounts;
  } else {
    return {
      ...details,
      scope: "undetermined",
      status: "not_evaluated",
      message:
        "Kirim dua daftar Markdown yang dapat dikenali pada BAB I lengkap atau berikan kedua daftar terstruktur.",
    };
  }
  const equal = selected.problems === selected.researchQuestions;
  return {
    ...details,
    scope,
    status: equal ? "pass" : "fail",
    message: `${scope === "draft" ? "Pada naskah" : "Hanya pada data terstruktur"}, jumlah masalah dan pertanyaan penelitian ${equal ? "sama" : "berbeda"}.`,
  };
}

function checkCitations(prose) {
  const markers = prose.filter((block) => !block.protectedText && citationMarker.test(block.text));
  return markers.length
    ? {
        status: "pass",
        locations: markers.slice(0, maxLocations).map(({ line }) => ({ line })),
        message: "Penanda rujukan ditemukan. Periksa dukungan sumber terhadap klaim.",
      }
    : {
        status: "not_evaluated",
        message:
          "Penanda rujukan yang dikenali belum ditemukan. Tinjau keperluan referensi pada klaim.",
      };
}

function findRule(rule, aliases, programmatic) {
  if (!programmatic && rule.validation !== "semantic") {
    throw new Error(`Pemeriksaan programatik untuk ${rule.id} belum terdaftar.`);
  }
  const semantic =
    rule.validation === "programmatic"
      ? undefined
      : {
          status: programmatic?.status === "not_applicable" ? "not_applicable" : "needs_review",
          suggestion: rule.review,
        };
  return {
    ruleId: rule.id,
    aliases: aliases.filter(({ ruleId }) => ruleId === rule.id).map(({ id }) => id),
    severity: rule.severity,
    ruleStatus: rule.status,
    validation: rule.validation,
    status:
      programmatic && programmatic.status !== "pass"
        ? programmatic.status
        : (semantic?.status ?? "pass"),
    message: programmatic?.message ?? rule.description,
    components: {
      ...(programmatic ? { programmatic } : {}),
      ...(semantic ? { semantic } : {}),
    },
  };
}

export function writingValidate({
  section,
  content,
  researchStage,
  isComplete = false,
  structuredData = {},
}) {
  const { active, candidates, aliases, rulesetVersion } = writingRules({
    section,
    includeProposed: true,
  });
  const manuscript = fromMarkdown(content).children;
  const chapter = section === "chapter_1" ? chapterFrom(manuscript) : null;
  const prose = proseBlocks(chapter?.blocks ?? manuscript);
  const language = structuredData.language ?? "id";
  const languageCheck = {
    status: "not_applicable",
    message: "Pemeriksaan istilah ini berlaku untuk prosa berbahasa Indonesia.",
  };
  const checks = {
    "GLB-001": () => (language === "id" ? checkTerms(prose, foreignTerms, true) : languageCheck),
    "GLB-002": () => (language === "id" ? checkTerms(prose, terminology, false) : languageCheck),
    "GLB-006": () => checkBridging(chapter, isComplete),
    "CH1-004": () => checkCounts(chapter.blocks, structuredData, isComplete),
    "CH1-008": () => checkCitations(prose),
  };
  const findings = [...active, ...candidates].map((rule) =>
    findRule(rule, aliases, checks[rule.id]?.()),
  );
  const summary = { pass: 0, fail: 0, needs_review: 0, not_evaluated: 0, not_applicable: 0 };
  for (const finding of findings) summary[finding.status]++;

  const missingContext = [];
  if (section === "abstract") {
    if (!researchStage) missingContext.push("researchStage");
    if (researchStage === "final") {
      for (const field of ["results", "conclusion"]) {
        if (!structuredData[field]) missingContext.push(field);
      }
    }
  }

  const mandatory = findings.filter(({ severity }) => severity === "mandatory");
  const incomplete =
    !isComplete ||
    missingContext.length > 0 ||
    mandatory.some(
      ({ status, components }) =>
        status === "not_evaluated" || components.programmatic?.scope === "structured_data",
    );
  let status = "ready_for_human_review";
  if (mandatory.some((finding) => finding.status === "fail")) status = "violations_found";
  else if (incomplete) status = "incomplete";
  else if (mandatory.some((finding) => finding.status === "needs_review"))
    status = "review_required";
  return {
    section,
    language,
    researchStage: researchStage ?? null,
    isComplete,
    rulesetVersion,
    status,
    findings,
    summary,
    missingContext,
    semanticReview: findings
      .filter(({ components }) => components.semantic?.status === "needs_review")
      .map(({ ruleId, severity, components }) => ({
        ruleId,
        severity,
        suggestion: components.semantic.suggestion,
      })),
  };
}
