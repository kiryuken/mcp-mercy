import { readFileSync } from "node:fs";
import { z } from "zod";

const files = { global: "global", abstract: "abstract", chapter_1: "chapter-01" };
const sections = Object.keys(files);
export const writingSections = sections.filter((section) => section !== "global");
export const unsupportedWritingSection = "Bagian belum didukung. Gunakan abstract atau chapter_1.";
const ruleId = z.string().regex(/^[A-Z0-9]+-\d{3}$/);
const appliesTo = z.array(z.enum(writingSections)).min(1);
const ruleSchema = z.strictObject({
  id: ruleId,
  name: z.string().min(1),
  description: z.string().min(1),
  status: z.enum(["recorded", "approved", "proposed", "deprecated"]),
  severity: z.enum(["mandatory", "advisory"]),
  validation: z.enum(["programmatic", "semantic", "hybrid"]),
  source: z.string().min(1),
  appliesTo,
  review: z.string().min(1).optional(),
});
const fileSchema = z.strictObject({
  section: z.enum(sections),
  rulesetVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  rules: z.array(ruleSchema).min(1),
  aliases: z.array(z.strictObject({ id: ruleId, ruleId, appliesTo })),
});

export function loadWritingAsset(path, read = readFileSync) {
  try {
    const asset = read(new URL(path, import.meta.url), "utf8");
    if (!asset.trim()) throw new Error("asset kosong");
    return asset;
  } catch (cause) {
    throw new Error(`Asset Academic Writing tidak dapat dimuat (${path}).`, { cause });
  }
}

export function loadRuleset(read) {
  const groups = Object.entries(files).map(([section, file]) => {
    const asset = loadWritingAsset(`./rules/${file}.json`, read);
    try {
      const group = fileSchema.parse(JSON.parse(asset));
      if (group.section !== section) throw new Error("cakupan file tidak sesuai");
      return group;
    } catch (cause) {
      throw new Error(`Ruleset Academic Writing tidak valid (${file}.json).`, { cause });
    }
  });
  const [{ rulesetVersion }] = groups;
  const rules = new Map();
  const aliases = new Map();

  for (const group of groups) {
    if (group.rulesetVersion !== rulesetVersion) throw new Error("Versi ruleset tidak konsisten.");
    for (const rule of group.rules) {
      if (rules.has(rule.id)) throw new Error(`ID aturan ganda: ${rule.id}.`);
      if (
        group.section !== "global" &&
        rule.appliesTo.some((section) => section !== group.section)
      ) {
        throw new Error(`Cakupan aturan ${rule.id} tidak sesuai dengan file aturan.`);
      }
      if (rule.status === "proposed" && rule.severity !== "advisory") {
        throw new Error(`Aturan usulan ${rule.id} harus bersifat advisory.`);
      }
      if (rule.validation !== "programmatic" && !rule.review) {
        throw new Error(`Rubrik semantik untuk ${rule.id} wajib diisi.`);
      }
      rules.set(rule.id, rule);
    }
  }
  const globalIds = new Set(groups[0].rules.map(({ id }) => id));
  for (const group of groups) {
    for (const alias of group.aliases) {
      if (rules.has(alias.id) || aliases.has(alias.id))
        throw new Error(`ID aturan ganda: ${alias.id}.`);
      const target = rules.get(alias.ruleId);
      if (
        !globalIds.has(alias.ruleId) ||
        alias.appliesTo.some(
          (section) => section !== group.section || !target.appliesTo.includes(section),
        )
      ) {
        throw new Error(`Rujukan alias ${alias.id} tidak sesuai: ${alias.ruleId}.`);
      }
      aliases.set(alias.id, alias);
    }
  }
  return { rulesetVersion, rules: [...rules.values()], aliases: [...aliases.values()] };
}

export function writingRules({ section, includeProposed = false }) {
  if (!writingSections.includes(section)) throw new Error(unsupportedWritingSection);
  const { rulesetVersion, rules, aliases } = loadRuleset();
  const scoped = rules.filter((rule) => rule.appliesTo.includes(section));
  const active = scoped.filter((rule) => ["recorded", "approved"].includes(rule.status));
  const candidates = includeProposed ? scoped.filter((rule) => rule.status === "proposed") : [];
  const visibleIds = new Set([...active, ...candidates].map(({ id }) => id));
  return {
    section,
    rulesetVersion,
    active,
    candidates,
    aliases: aliases.filter(
      (alias) => alias.appliesTo.includes(section) && visibleIds.has(alias.ruleId),
    ),
  };
}
