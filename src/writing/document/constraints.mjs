import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { categories } from "./fields.mjs";

const constraintsVersion = "1.0.0";
const categoryNames = Object.keys(categories);
const sectionId = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/);

function constraintValue({ value, numeric }) {
  if (!numeric) return value;
  const range = z
    .strictObject({ min: value.optional(), max: value.optional() })
    .refine(
      ({ min, max }) =>
        (min !== undefined || max !== undefined) &&
        (min === undefined || max === undefined || min <= max),
      "Rentang harus berisi min atau max, dan min tidak boleh melampaui max.",
    );
  return z.union([value, range]);
}

function settingsSchema(forProfile) {
  const groups = Object.entries(categories).map(([name, { fields }]) => {
    const values = Object.entries(fields).map(([key, field]) => [
      key,
      (forProfile ? constraintValue(field) : field.value)
        .describe(
          [field.label, field.unit && `(${field.unit})`, field.note].filter(Boolean).join(" "),
        )
        .optional(),
    ]);
    return [name, z.strictObject(Object.fromEntries(values)).optional()];
  });
  return z.strictObject(Object.fromEntries(groups));
}

function documentInput(settings) {
  return z.strictObject({
    document: settings.optional(),
    sections: z
      .record(sectionId, settings)
      .refine(
        (sections) => Object.keys(sections).length <= 30,
        "Maksimal 30 bagian dokumen per panggilan.",
      )
      .optional(),
  });
}

const profileSettings = settingsSchema(true);
const observedSettings = settingsSchema(false);
// Keep tools/list compact. The category lookup exposes the full schema on demand.
const envelope = documentInput(
  z.partialRecord(z.enum(categoryNames), z.record(z.string(), z.unknown())),
);
const profileSchema = envelope.pipe(documentInput(profileSettings));
const observedSchema = envelope.pipe(documentInput(observedSettings));

export const writingDocumentConstraintsSchema = z.strictObject({
  category: z.enum(categoryNames).optional(),
  profile: profileSchema
    .describe("Profil dokumen. Lihat skema field melalui parameter category.")
    .optional(),
});

export const writingValidateDocumentSchema = z.strictObject({
  profile: profileSchema.describe("Profil dari writing_document_constraints."),
  observed: observedSchema.describe(
    "Nilai hasil pengamatan. Ambil skema kategori melalui writing_document_constraints.",
  ),
});

function configuredFields(profile) {
  return [
    { settings: profile.document ?? {} },
    ...Object.entries(profile.sections ?? {}).map(([sectionId, settings]) => ({
      sectionId,
      settings,
    })),
  ].flatMap(({ sectionId, settings }) =>
    Object.entries(settings).flatMap(([category, fields]) =>
      Object.entries(fields).map(([key, expected]) => ({
        category,
        key,
        expected,
        ...(sectionId ? { sectionId } : {}),
      })),
    ),
  );
}

const catalog = Object.entries(categories).map(([id, { label, fields }]) => ({
  id,
  label,
  items: Object.entries(fields).map(([key, definition]) => {
    const schema = z.toJSONSchema(definition.value, { target: "draft-7" });
    return {
      key,
      label: definition.label,
      valueType: schema.type ?? "object",
      ...(definition.unit ? { unit: definition.unit } : {}),
      ...(definition.note ? { note: definition.note } : {}),
      ...(definition.numeric ? { allowsRange: true } : {}),
      ...(schema.enum ? { allowed: schema.enum } : {}),
      ...(schema.items?.enum ? { allowedItems: schema.items.enum } : {}),
      ...(schema.properties ? { properties: Object.keys(schema.properties) } : {}),
    };
  }),
}));

export function writingDocumentConstraints({ category, profile = {} }) {
  const selected = category
    ? catalog
        .filter(({ id }) => id === category)
        .map((group) => ({
          ...group,
          profileSchema: z.toJSONSchema(profileSettings.shape[category], {
            target: "draft-7",
            io: "input",
          }),
          observedSchema: z.toJSONSchema(observedSettings.shape[category], {
            target: "draft-7",
            io: "input",
          }),
        }))
    : catalog;
  return {
    format: "docx",
    constraintsVersion,
    categories: selected,
    totalConstraints: catalog.reduce((count, { items }) => count + items.length, 0),
    profile,
    configuredCount: configuredFields(profile).length,
  };
}

function compare(expected, actual) {
  if (actual === undefined) return "not_evaluated";
  if (typeof expected !== "object" || Array.isArray(expected)) {
    return isDeepStrictEqual(expected, actual) ? "pass" : "fail";
  }
  if (typeof actual === "number") {
    const { min, max } = expected;
    return (min === undefined || actual >= min) && (max === undefined || actual <= max)
      ? "pass"
      : "fail";
  }
  const statuses = Object.entries(expected).map(([key, value]) => compare(value, actual[key]));
  if (statuses.includes("fail")) return "fail";
  if (statuses.includes("not_evaluated")) return "not_evaluated";
  return "pass";
}

export function writingValidateDocument({ profile, observed }) {
  const sections = new Map(Object.entries(observed.sections ?? {}));
  const findings = configuredFields(profile).map((constraint) => {
    const { category, key, expected, sectionId } = constraint;
    const settings = sectionId ? sections.get(sectionId) : observed.document;
    const actual = settings?.[category]?.[key];
    const { unit } = categories[category].fields[key];
    return {
      ...constraint,
      status: compare(expected, actual),
      ...(actual === undefined ? {} : { actual }),
      ...(unit ? { unit } : {}),
    };
  });

  const summary = { pass: 0, fail: 0, not_evaluated: 0 };
  for (const finding of findings) summary[finding.status]++;
  let status = "pass";
  if (findings.length === 0) status = "not_configured";
  else if (summary.fail) status = "fail";
  else if (summary.not_evaluated) status = "incomplete";

  return {
    format: "docx",
    constraintsVersion,
    assessment: "observed_values",
    status,
    findings,
    summary,
  };
}
