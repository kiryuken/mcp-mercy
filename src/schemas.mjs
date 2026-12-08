import { z } from "zod";
import { COLLECTIONS } from "./config.mjs";
import { unsupportedWritingSection, writingSections } from "./writing/rules.mjs";

const collection = z.enum(Object.keys(COLLECTIONS));
const id = z.string().regex(/^\d{1,30}$/, "ID harus berisi 1 sampai 30 digit.");
const text = z.string().trim().min(1).max(2000);
export const catalogFieldsSchema = z.object({ collection });
export const catalogSearchSchema = z.object({
  collection,
  filters: z.record(z.string().min(1).max(100), z.string().max(2000)).default({}),
  limit: z.number().int().min(1).max(100).default(50),
});
export const catalogItemSchema = z.object({
  collection: z.enum(["tugas_akhir", "buku"]),
  id,
});
export const repositorySearchSchema = z.object({
  query: text,
  page: z.number().int().min(0).max(500).default(0),
  limit: z.number().int().min(1).max(50).default(20),
});
export const repositoryItemSchema = z.object({ eprintId: id });
export const pdfReadSchema = z
  .object({
    url: z.url().max(4096),
    page: z.number().int().min(1).max(100000).default(1),
    pageOffset: z.number().int().min(0).default(0),
    maxPages: z.number().int().min(1).max(20).default(5),
    maxChars: z.number().int().min(1).max(80000).default(20000),
  })
  .strict();
export const oaiSchema = z
  .object({
    verb: z.enum([
      "Identify",
      "ListSets",
      "ListMetadataFormats",
      "ListRecords",
      "ListIdentifiers",
      "GetRecord",
    ]),
    metadataPrefix: text.optional(),
    set: text.optional(),
    from: z.iso.datetime({ precision: 0 }).or(z.iso.date()).optional(),
    until: z.iso.datetime({ precision: 0 }).or(z.iso.date()).optional(),
    identifier: text.optional(),
    resumptionToken: text.optional(),
    limit: z.number().int().min(1).max(500).default(10),
  })
  .strict();

export function validateOai(params) {
  const parsed = oaiSchema.parse(params);
  const { verb, resumptionToken, metadataPrefix, identifier, from, until } = parsed;
  const allowed = {
    Identify: [],
    ListSets: ["resumptionToken"],
    ListMetadataFormats: ["identifier"],
    GetRecord: ["identifier", "metadataPrefix"],
    ListRecords: ["metadataPrefix", "set", "from", "until", "resumptionToken"],
    ListIdentifiers: ["metadataPrefix", "set", "from", "until", "resumptionToken"],
  }[verb];
  for (const key of Object.keys(parsed)) {
    if (!["verb", "limit"].includes(key) && parsed[key] !== undefined && !allowed.includes(key)) {
      throw new Error(`${key} tidak didukung untuk ${verb}.`);
    }
  }
  if (resumptionToken) {
    if (
      Object.entries(parsed).some(
        ([key, value]) =>
          !["verb", "limit", "resumptionToken"].includes(key) && value !== undefined,
      )
    ) {
      throw new Error(
        "resumptionToken tidak boleh digabung dengan parameter OAI lain selain verb.",
      );
    }
  } else if (["ListRecords", "ListIdentifiers", "GetRecord"].includes(verb) && !metadataPrefix) {
    throw new Error(`${verb} memerlukan metadataPrefix, misalnya oai_dc.`);
  }
  if (verb === "GetRecord" && !identifier) throw new Error("GetRecord memerlukan identifier.");
  if (from && until && (from.length !== until.length || from > until)) {
    throw new Error("Rentang from/until harus berurutan dan memakai presisi tanggal yang sama.");
  }
  return parsed;
}

const writingSection = z.enum(writingSections, {
  error: unsupportedWritingSection,
});
const researchStage = z.enum(["proposal", "final"]).optional();
const writingLanguage = z.enum(["id", "en"]).default("id");
const writingDetail = z.string().trim().min(1).max(10000);
const writingItems = z
  .array(z.strictObject({ id: z.string().trim().min(1).max(100), text }))
  .max(100)
  .refine(
    (items) => new Set(items.map(({ id }) => id)).size === items.length,
    "ID item dalam satu daftar harus unik.",
  );
const draftContent = z
  .string()
  .max(100000)
  .refine((value) => value.trim().length > 0, "Isi Markdown wajib diisi.");
const writingContext = z.strictObject({
  title: text.optional(),
  topic: text.optional(),
  language: writingLanguage,
  phenomenon: writingDetail.optional(),
  problem: writingDetail.optional(),
  problems: writingItems.optional(),
  researchQuestions: writingItems.optional(),
  objectives: writingDetail.optional(),
  method: writingDetail.optional(),
  data: writingDetail.optional(),
  results: writingDetail.optional(),
  conclusion: writingDetail.optional(),
  sources: z.array(text).max(50).optional(),
  previousDraft: draftContent.optional(),
  chapterStructure: z.array(z.string().trim().min(1).max(150)).min(1).max(30).optional(),
});
export const writingRulesSchema = z.strictObject({
  section: writingSection,
  includeProposed: z.boolean().default(false),
});
export const writingStructureSchema = z.strictObject({
  section: writingSection,
  researchStage,
  context: writingContext.optional(),
});
export const writingWorkflowSchema = writingStructureSchema.extend({
  mode: z.enum(["draft", "review", "revise"]),
  revisionLimit: z.number().int().min(1).max(10).default(3),
  outputFormat: z.enum(["markdown", "docx"]).optional(),
});
export const writingValidateSchema = z.strictObject({
  section: writingSection,
  content: draftContent,
  researchStage,
  isComplete: z.boolean().default(false),
  structuredData: z
    .strictObject({
      language: writingLanguage,
      problems: writingItems.optional(),
      researchQuestions: writingItems.optional(),
      results: writingDetail.optional(),
      conclusion: writingDetail.optional(),
    })
    .optional(),
});

export {
  writingDocumentConstraintsSchema,
  writingValidateDocumentSchema,
} from "./writing/document/constraints.mjs";
