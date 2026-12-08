import { z } from "zod";

const label = z.string().trim().min(1).max(200);
const rgb = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Gunakan warna RGB #RRGGBB.")
  .toUpperCase();
const millimeters = z.number().min(0).max(2000);
const dimension = millimeters.positive();
const points = z.number().min(0).max(1000);
const fontSize = points.positive();
const indent = z.number().min(-2000).max(2000);
const count = z.number().int().min(0).max(1000000);
const level = z.number().int().min(1).max(9);
const alignment = z.enum(["left", "center", "right", "justify"]);
const edgeAlignment = z.enum(["left", "center", "right", "inside", "outside"]);
const numbering = z.enum(["none", "sequential", "chapter_based"]);
const captionPosition = z.enum(["above", "below"]);
const borderType = z.enum(["none", "single", "double", "dotted", "dashed"]);
const sourcePolicy = z.enum(["required", "when_available", "optional", "omit"]);
const flag = z.boolean();

function properties(shape) {
  return z
    .strictObject(shape)
    .partial()
    .refine((value) => Object.keys(value).length > 0, "Isi minimal satu properti.");
}

const lineSpacing = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("multiple"), value: z.number().min(0.1).max(20) }),
  z.strictObject({ mode: z.enum(["exact", "at_least"]), value: fontSize }),
]);
const style = properties({
  name: label,
  fontFamily: label,
  fontSize,
  fontColor: rgb,
  bold: flag,
  italic: flag,
  underline: flag,
  alignment,
  lineSpacing,
  spacingBefore: points,
  spacingAfter: points,
  firstLineIndentation: indent,
  outlineLevel: level,
  keepWithNext: flag,
  keepLinesTogether: flag,
  pageBreakBefore: flag,
});
const tabStop = z.strictObject({
  position: millimeters,
  alignment: z.enum(["left", "center", "right", "decimal", "bar"]),
  leader: z.enum(["none", "dots", "dashes", "line"]).optional(),
});

const field = (label, value, note) => ({ label, value, ...(note ? { note } : {}) });
const number = (label, value, unit, note) => ({
  ...field(label, value, note),
  unit,
  numeric: true,
});
const toggle = (label, note) => field(label, flag, note);

export const categories = {
  pageSetup: {
    label: "Page Setup",
    fields: {
      paperSize: field("Paper size", label, "Nama ukuran kertas, misalnya A4 atau Letter."),
      pageWidth: number("Page width", dimension, "mm"),
      pageHeight: number("Page height", dimension, "mm"),
      orientation: field("Orientation", z.enum(["portrait", "landscape"])),
      topMargin: number("Top margin", millimeters, "mm"),
      bottomMargin: number("Bottom margin", millimeters, "mm"),
      leftMargin: number("Left margin", millimeters, "mm"),
      rightMargin: number("Right margin", millimeters, "mm"),
      gutterMargin: number("Gutter margin", millimeters, "mm"),
      mirrorMargins: toggle("Mirror margins"),
      columnCount: number("Column count", z.number().int().min(1).max(45), "count"),
      columnSpacing: number("Column spacing", millimeters, "mm"),
      sectionBreaks: field(
        "Section breaks",
        z
          .array(z.enum(["next_page", "continuous", "even_page", "odd_page", "next_column"]))
          .max(100),
        "Jenis pemisah bagian sesuai urutan kemunculan.",
      ),
    },
  },
  typography: {
    label: "Typography",
    fields: {
      fontFamily: field("Font family", label),
      fontSize: number("Font size", fontSize, "pt"),
      fontColor: field("Font color", rgb),
      bold: toggle("Bold"),
      italic: toggle("Italic"),
      underline: toggle("Underline"),
      capitalization: field(
        "Capitalization",
        z.enum([
          "as_written",
          "uppercase",
          "lowercase",
          "title_case",
          "sentence_case",
          "small_caps",
        ]),
      ),
      characterSpacing: number("Character spacing", z.number().min(-1000).max(1000), "pt"),
      characterScale: number("Character scale", z.number().int().min(1).max(600), "percent"),
      superscript: toggle("Superscript"),
      subscript: toggle("Subscript"),
      proofingLanguage: field(
        "Proofing language",
        z
          .string()
          .regex(/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/)
          .max(64),
        "Tag bahasa, misalnya id-ID.",
      ),
    },
  },
  paragraphFormatting: {
    label: "Paragraph Formatting",
    fields: {
      alignment: field("Alignment", alignment),
      lineSpacing: field(
        "Line spacing",
        lineSpacing,
        "Gunakan mode multiple untuk kelipatan baris. Nilai exact dan at_least memakai pt.",
      ),
      spacingBefore: number("Spacing before", points, "pt"),
      spacingAfter: number("Spacing after", points, "pt"),
      firstLineIndentation: number("First-line indentation", indent, "mm"),
      leftRightIndentation: field(
        "Left & right indentation",
        properties({ left: indent, right: indent }),
        "Nilai desimal dalam mm.",
      ),
      hangingIndentation: number("Hanging indentation", millimeters, "mm"),
      tabStops: field(
        "Tab stops",
        z.array(tabStop).max(32),
        "Urutkan berdasarkan posisi dalam mm dari margin kiri.",
      ),
      widowOrphanControl: toggle("Widow/orphan control"),
      keepWithNext: toggle("Keep with next"),
      keepLinesTogether: toggle("Keep lines together"),
      pageBreakBefore: toggle("Page break before"),
      hyphenation: toggle("Hyphenation"),
    },
  },
  headingStructure: {
    label: "Heading & Structure",
    fields: {
      heading1: field("Heading 1", style),
      heading2: field("Heading 2", style),
      heading3: field("Heading 3", style),
      headingHierarchy: toggle(
        "Heading hierarchy",
        "Amati apakah urutan heading memakai tingkat yang sesuai tanpa loncatan.",
      ),
      multilevelNumbering: toggle("Multilevel numbering"),
      outlineLevel: number("Outline level", level, "count", "Tingkat 1–9."),
      chapterPageBreaks: toggle(
        "Chapter page breaks",
        "Amati apakah setiap bab yang diperiksa dimulai pada halaman baru.",
      ),
      bridgingParagraph: toggle(
        "Bridging paragraph",
        "Paragraf pengantar berada setelah judul bab dan sebelum subbab pertama.",
      ),
    },
  },
  abstractFormatting: {
    label: "Abstract Formatting",
    fields: {
      titleStyle: field("Abstract title style", style),
      bodyStyle: field("Abstract body style", style),
      wordCount: number(
        "Abstract word count",
        count,
        "count",
        "Hitung isi abstrak untuk satu bahasa. Judul dan kata kunci dikeluarkan.",
      ),
      paragraphCount: number("Paragraph count", count, "count", "Hitung paragraf isi abstrak."),
      keywordsCount: number(
        "Keywords count",
        count,
        "count",
        "Satu frasa kata kunci dihitung sebagai satu entri.",
      ),
      keywordsStyle: field("Keywords style", style),
      bilingualAbstracts: toggle("Bilingual abstracts"),
      separateAbstractPages: toggle("Separate abstract pages"),
    },
  },
  headerFooterPagination: {
    label: "Header, Footer & Pagination",
    fields: {
      headerPosition: field("Header position", edgeAlignment),
      footerPosition: field("Footer position", edgeAlignment),
      headerDistance: number("Header distance", millimeters, "mm", "Jarak dari tepi atas."),
      footerDistance: number("Footer distance", millimeters, "mm", "Jarak dari tepi bawah."),
      romanPageNumbers: toggle("Roman page numbers"),
      arabicPageNumbers: toggle("Arabic page numbers"),
      differentFirstPage: toggle("Different first page"),
      oddEvenPages: toggle(
        "Odd and even pages",
        "Header atau footer berbeda pada halaman ganjil dan genap.",
      ),
      pageNumberRestart: number(
        "Page number restart",
        count,
        "count",
        "Nomor awal pada bagian yang memulai ulang penomoran.",
      ),
      automaticPageFields: toggle(
        "Automatic page fields",
        "Amati field Word PAGE untuk nomor halaman.",
      ),
    },
  },
  tableFormatting: {
    label: "Table Formatting",
    fields: {
      alignment: field("Table alignment", edgeAlignment),
      width: number(
        "Table width",
        dimension,
        "mm",
        "Lebar tampilan tabel. Konversi lebar relatif menggunakan lebar area yang ditempati.",
      ),
      borders: field(
        "Table borders",
        properties({ outside: borderType, inside: borderType, color: rgb, width: points }),
        "Lebar garis dalam pt.",
      ),
      cellPadding: field(
        "Cell padding",
        properties({
          top: millimeters,
          bottom: millimeters,
          left: millimeters,
          right: millimeters,
        }),
        "Nilai dalam mm.",
      ),
      cellAlignment: field(
        "Cell alignment",
        properties({ horizontal: alignment, vertical: z.enum(["top", "center", "bottom"]) }),
      ),
      fontSize: number("Table font size", fontSize, "pt"),
      lineSpacing: field("Table line spacing", lineSpacing),
      captionPosition: field("Caption position", captionPosition),
      numbering: field("Table numbering", numbering),
      repeatHeaderRows: toggle("Repeat header rows"),
      source: toggle("Table source", "Amati keberadaan atribusi sumber tabel."),
      rowSplitting: toggle("Row splitting", "Baris tabel boleh berlanjut ke halaman berikutnya."),
    },
  },
  figureFormatting: {
    label: "Figure Formatting",
    fields: {
      alignment: field("Image alignment", edgeAlignment),
      aspectRatio: number(
        "Aspect ratio",
        z.number().positive().max(1000),
        "ratio",
        "Lebar dibagi tinggi.",
      ),
      resolution: number(
        "Image resolution",
        z.number().int().min(1).max(100000),
        "dpi",
        "Resolusi efektif pada ukuran tampil.",
      ),
      maximumImageWidth: number(
        "Maximum image width",
        dimension,
        "mm",
        "Laporkan lebar terbesar dalam lingkup yang diperiksa. Gunakan max sebagai batas.",
      ),
      textWrapping: field(
        "Text wrapping",
        z.enum([
          "inline",
          "square",
          "tight",
          "through",
          "top_bottom",
          "behind_text",
          "in_front_of_text",
        ]),
      ),
      caption: toggle("Figure caption"),
      numbering: field("Figure numbering", numbering),
      source: toggle("Figure source", "Amati keberadaan atribusi sumber gambar."),
      altText: toggle("Alt text"),
    },
  },
  citationReferences: {
    label: "Citation & References",
    fields: {
      citationStyle: field("Citation style", label, "Nama gaya sitasi, misalnya APA 7."),
      bibliographyFont: field(
        "Bibliography font",
        properties({ family: label, size: fontSize }),
        "Ukuran font dalam pt.",
      ),
      hangingIndent: number("Hanging indent", millimeters, "mm"),
      referenceOrdering: field(
        "Reference ordering",
        z.enum(["alphabetical", "citation_order", "chronological", "manual"]),
      ),
      doiAndUrl: field("DOI & URL", properties({ doi: sourcePolicy, url: sourcePolicy })),
      citationReferenceMatching: toggle(
        "Citation-reference matching",
        "Amati kecocokan sitasi dalam teks dengan entri daftar pustaka.",
      ),
      referenceCompleteness: toggle(
        "Reference completeness",
        "Periksa kelengkapan unsur sesuai gaya sitasi dan jenis sumber.",
      ),
    },
  },
  automaticElements: {
    label: "Automatic Document Elements",
    fields: {
      tableOfContents: toggle("Table of contents"),
      listOfFigures: toggle("List of figures"),
      listOfTables: toggle("List of tables"),
      listOfAppendices: toggle("List of appendices"),
      captionFields: toggle("Caption fields", "Amati field penomoran Word untuk caption."),
      crossReferences: toggle("Cross-references", "Amati referensi silang otomatis di dokumen."),
      automaticFieldUpdates: toggle(
        "Automatic field updates",
        "Amati apakah dokumen meminta pembaruan field ketika dibuka.",
      ),
      hyperlinks: toggle("Hyperlinks"),
    },
  },
  qualityAssurance: {
    label: "Document Quality Assurance",
    fields: {
      styleConsistency: toggle("Style consistency", "Laporkan hasil pemeriksaan keseragaman gaya."),
      unexpectedFonts: number(
        "Unexpected fonts",
        count,
        "count",
        "Jumlah jenis font yang tidak diharapkan.",
      ),
      incorrectMargins: number(
        "Incorrect margin values",
        count,
        "count",
        "Jumlah bagian dengan margin yang tidak sesuai.",
      ),
      incorrectLineSpacing: number(
        "Incorrect line spacing",
        count,
        "count",
        "Jumlah paragraf dengan spasi baris yang tidak sesuai.",
      ),
      emptyParagraphs: number("Empty paragraphs", count, "count"),
      duplicateSpaces: number(
        "Duplicate spaces",
        count,
        "count",
        "Jumlah kemunculan spasi ganda yang tidak disengaja.",
      ),
      brokenNumbering: number("Broken numbering", count, "count"),
      brokenReferences: number("Broken references", count, "count"),
      contentOutsideMargins: number(
        "Content outside margins",
        count,
        "count",
        "Jumlah halaman bermasalah dari hasil render.",
      ),
      unexpectedBlankPages: number(
        "Unexpected blank pages",
        count,
        "count",
        "Jumlah halaman kosong yang tidak direncanakan dari hasil render.",
      ),
      missingFigureCaptions: number("Missing figure captions", count, "count"),
      missingTableCaptions: number("Missing table captions", count, "count"),
      trackedChangesAndComments: field(
        "Tracked changes and comments",
        properties({ trackedChanges: count, comments: count }),
        "Jumlah revisi terlacak dan komentar yang masih tersimpan.",
      ),
      documentMetadata: field(
        "Document metadata",
        properties({
          title: label,
          author: label,
          subject: label,
          description: label,
          keywords: z.array(label).max(50),
        }),
      ),
      docxIntegrity: toggle(
        "DOCX integrity",
        "Laporkan hasil pemeriksaan kemasan DOCX dan bagian yang wajib ada.",
      ),
      renderedPageInspection: toggle(
        "Rendered page inspection",
        "Laporkan apakah setiap halaman hasil render telah ditinjau.",
      ),
    },
  },
};
