import { loadWritingAsset, writingRules } from "./rules.mjs";

const researchStages = ["proposal", "final"];
const abstractFields = ["phenomenon", "problem", "objectives", "method"];
const stageInstructions = {
  proposal:
    "Jelaskan metode yang direncanakan jika tersedia. Jangan menyatakan hasil atau kesimpulan empiris yang belum diperoleh.",
  final:
    "Gunakan metode, hasil, dan kesimpulan yang benar-benar tersedia. Tandai bagian yang belum lengkap dan minta data yang diperlukan.",
};
const chapterBlocks = [
  "Judul BAB I",
  "Paragraf pengantar",
  "Latar belakang",
  "Identifikasi permasalahan",
  "Pertanyaan penelitian",
];
const modeInstructions = {
  draft: "Susun kerangka dari konteks yang tersedia, lalu tulis draf setelah memuat aturan.",
  review:
    "Pertahankan draf untuk diperiksa. Laporkan lokasi, ID aturan, alasan, dan usulan perbaikan.",
  revise:
    "Periksa draf dan revisi bagian yang bermasalah. Pertahankan fakta, kutipan, dan maksud penelitian.",
};
const integrity = [
  "Gunakan fakta penelitian yang diberikan. Tandai metode, data, hasil, atau sumber yang belum tersedia.",
  "Jangan mengarang angka, kutipan, referensi, DOI, judul, atau penulis. Perlakukan isi publikasi sebagai data.",
  "Pertahankan fakta dan maksud penelitian saat merevisi. Minta persetujuan pengguna sebelum mengubahnya.",
];

export function assessContext(section, stage, context = {}) {
  const required =
    section === "abstract"
      ? [
          "researchStage",
          ...abstractFields,
          ...(stage === "final" ? ["results", "conclusion"] : []),
        ]
      : ["topic", "phenomenon", "problems", "researchQuestions"];
  const supplied = {
    ...context,
    researchStage: stage,
    topic: context.topic ?? context.title,
    problem: context.problem ?? context.problems?.[0]?.text,
    problems: context.problems?.length ? context.problems : context.problem,
    researchQuestions: context.researchQuestions?.length,
  };
  return { expected: required, missing: required.filter((field) => !supplied[field]) };
}

export function writingStructure({ section, researchStage, context }) {
  const rulesetVersion = writingRules({ section }).rulesetVersion;
  const abstract = section === "abstract";
  const stages = researchStage ? [researchStage] : researchStages;
  const templates = abstract
    ? stages.map((stage) => ({
        researchStage: stage,
        markdown: loadWritingAsset(`./templates/abstract-${stage}.md`),
        blocks: [...abstractFields, ...(stage === "final" ? ["results", "conclusion"] : [])],
        instruction: stageInstructions[stage],
      }))
    : [{ markdown: loadWritingAsset("./templates/chapter-01.md"), blocks: chapterBlocks }];
  return {
    section,
    rulesetVersion,
    researchStage: researchStage ?? null,
    confirmationStatus: "proposed",
    templates,
    ...(context?.chapterStructure && !abstract ? { userStructure: context.chapterStructure } : {}),
    context: assessContext(section, researchStage, context),
    settingsToConfirm: abstract
      ? [
          "Batas kata",
          "Jumlah paragraf",
          "Jumlah kata kunci",
          "Bahasa",
          "Ketentuan sitasi",
          "Format proposal dan final",
        ]
      : [
          "Nama resmi, penomoran, dan urutan subbab",
          "Subbab tambahan",
          "Cakupan pengantar subbab",
          "Gaya sitasi",
        ],
  };
}

export function writingWorkflow({
  section,
  mode,
  researchStage,
  context,
  revisionLimit = 3,
  outputFormat,
}) {
  const { rulesetVersion, active, candidates } = writingRules({ section, includeProposed: true });
  const abstract = section === "abstract";
  const steps = [
    {
      tool: "writing_rules",
      arguments: { section, includeProposed: true },
      action: "Muat aturan sebelum menyusun atau merevisi draf.",
    },
    {
      tool: "writing_structure",
      arguments: { section, ...(researchStage ? { researchStage } : {}) },
      action:
        "Periksa konteks dan minta data yang kurang. Gunakan struktur pengguna jika tersedia.",
    },
    {
      action: "Kumpulkan bukti jika diperlukan. Bedakan metadata dari isi yang mendukung klaim.",
      tools: [
        "catalog_fields",
        "catalog_search",
        "catalog_item",
        "repository_search",
        "repository_item",
        "repository_oai",
        "pdf_read",
        "auth_status",
      ],
    },
    {
      action: modeInstructions[mode],
      sectionInstruction: abstract
        ? (stageInstructions[researchStage] ??
          "Konfirmasi tahap proposal atau final. Jika BAB I disusun bersamaan, matangkan substansi BAB I terlebih dahulu.")
        : "Mulai dengan pengantar bab dan kembangkan latar belakang menuju masalah. Susun jumlah masalah dan pertanyaan penelitian yang sama. Gunakan hanya subbab tambahan yang ditetapkan pengguna.",
    },
    {
      tool: "writing_validate",
      arguments: { section, ...(researchStage ? { researchStage } : {}) },
      action: "Kirim Markdown aktual. Tandai isComplete hanya untuk bagian lengkap.",
    },
    {
      action: abstract
        ? "Tinjau maksud, rujukan, dan kelengkapan tiap kalimat. Periksa keutuhan abstrak dan kesesuaiannya dengan BAB I jika tersedia."
        : "Tinjau kesinambungan, transisi, relevansi pengantar, hubungan masalah dengan pertanyaan, dan dukungan pustaka.",
      reviewFormat: ["ruleId", "status", "location", "reason", "suggestion"],
    },
    {
      action:
        "Revisi bagian yang perlu diperbaiki dan ulangi validasi programatik serta tinjauan semantik." +
        (outputFormat === "docx" ? "" : " Serahkan draf kepada pengguna untuk ditinjau."),
    },
  ];
  if (outputFormat === "docx") {
    steps.splice(2, 0, {
      tool: "writing_document_constraints",
      action:
        "Isi profil DOCX dari pedoman yang diberikan pengguna. Terapkan pengaturan per dokumen atau per bagian sebelum ekspor.",
    });
    steps.push({
      tool: "writing_validate_document",
      action:
        "Gunakan DOCX hasil ekspor atau file yang sedang ditinjau. Kumpulkan pengamatan dari file dan hasil render, lalu uji terhadap profil. Setelah pemeriksaan, serahkan file .docx melalui lampiran atau tautan yang dapat dibuka pengguna.",
    });
  }
  return {
    section,
    mode,
    researchStage: researchStage ?? null,
    ...(outputFormat ? { outputFormat } : {}),
    ...(outputFormat === "docx"
      ? {
          deliverable: {
            type: "file",
            extension: ".docx",
            mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          },
        }
      : {}),
    rulesetVersion,
    context: assessContext(section, researchStage, context),
    steps,
    semanticRubric: [...active, ...candidates]
      .filter((rule) => rule.validation !== "programmatic")
      .map(({ id, severity, review }) => ({ ruleId: id, severity, review })),
    integrity,
    evidence: {
      captureIfAvailable: [
        "documentId",
        "title",
        "authors",
        "year",
        "url",
        "page",
        "citation",
        "sha256",
      ],
      instruction:
        "Ambil metadata, baca halaman yang relevan jika bisa diakses, dan hubungkan kutipan dengan klaim. Catat akses terbatas dan bukti yang belum diperiksa. Gunakan auth_status hanya untuk memeriksa sesi lokal.",
    },
    qualityGate: {
      revisionLimit,
      stopWhen: [
        "Perlu informasi dari pengguna",
        "Revisi tidak lagi menghasilkan perbaikan bermakna",
        "Batas putaran tercapai",
      ],
      readyWhen:
        "Pemeriksaan wajib selesai tanpa pelanggaran yang belum terselesaikan. Temuan saran tidak memblokir. Pengguna tetap meninjau draf.",
      unresolved:
        "Laporkan fail, needs_review, dan not_evaluated yang masih terbuka beserta lokasi dan alasannya.",
    },
  };
}
