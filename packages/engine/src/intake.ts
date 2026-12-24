// Validates AI draft fields and grounds each workload in the text before manual review.

import { z } from "zod";
import { flashAliases, models, resolveModel } from "./catalog.ts";
import { tasks, preferences } from "./quality.ts";
import { rowFields } from "./workloads.ts";

// These are the only attributes the extractor can infer. Billing decisions never cross this boundary.
export const inferable = [
  "name",
  "provider",
  "task",
  "preference",
  "requests",
  "inputTokens",
  "outputTokens",
  "prefix",
  "delay",
] as const;

export const descriptionSchema = z.strictObject({
  description: z
    .string()
    .max(4000)
    .refine((text) => text.trim().length > 0),
});

// Every key is required for strict structured output. Unknown values must be explicit nulls.
const fields = rowFields.shape;
const extractionRow = z
  .strictObject({
    name: fields.name,
    provider: z.enum([...new Set(models.map((model) => model.provider))]).nullable(),
    model: z.enum([...models.map((model) => model.id), ...flashAliases]).nullable(),
    modelMention: z.string().min(1).max(120).nullable(),
    task: z.enum(tasks).nullable(),
    preference: z.enum(preferences).nullable(),
    requests: fields.monthlyRequests.nullable(),
    period: z.enum(["month", "week", "day", "year", "unknown"]),
    inputTokens: fields.inputTokens.nullable(),
    outputTokens: fields.outputTokens.nullable(),
    prefix: fields.prefix.nullable(),
    delay: fields.delay.nullable(),
    inferred: z.array(z.enum(inferable)).max(inferable.length),
  })
  .superRefine((row, ctx) => {
    // Reject mismatched hosts and made-up exact identities. Free-form mentions are review hints only.
    if (row.model && (!row.provider || !resolveModel(row.provider, row.model))) {
      ctx.addIssue({
        code: "custom",
        path: ["model"],
        message: "Unsupported model and provider pair.",
      });
    }
    if (
      new Set(row.inferred).size !== row.inferred.length ||
      row.inferred.some((key) => row[key] === null)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["inferred"],
        message: "Only mark populated fields once.",
      });
    }
  });

export const extractionSchema = z.strictObject({ rows: z.array(extractionRow).min(1).max(8) });

export type Extraction = z.infer<typeof extractionSchema>;
export type ExtractedRow = Extraction["rows"][number];

// Check the clause containing this occurrence. A contrast can reject one model while
// affirming another in the same sentence, regardless of which model comes first.
function isNegatedMention(before: string, after: string) {
  const clause = before.split(/[,;]|\b(?:but|however|whereas|yet)\b/).at(-1)!;
  if (
    /\b(?:not|never|no\s+longer|without|except|excluding|instead\s+of|rather\s+than|neither|nor)\b|n['’]t\b/.test(
      clause,
    )
  ) {
    return true;
  }
  // Only negate use of the model here. "Is not hosted by" concerns the host instead.
  const passive =
    /^["'’”)]*\s+(?:(?:is|was|has|had)\s+(?:not|never|no longer)|(?:is|was|has|had)n['’]t|no longer)\s+/.exec(
      after,
    );
  if (!passive) {
    return false;
  }
  return /^(?:been\s+)?(?:used|in use|selected|deployed|running|active|our (?:current )?model|the (?:current )?model)\b/.test(
    after.slice(passive[0].length),
  );
}

// Require a whole model phrase and withhold conflicting mentions for manual review.
function hasAffirmedMention(text: string, name: string) {
  let found = false;
  for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + name.length)) {
    const before = text.slice(0, at);
    const after = text.slice(at + name.length);
    if (/[\p{L}\p{N}_./-]$/u.test(before)) {
      continue;
    }
    if (/^(?:[\p{L}\p{N}_/-]|\.[\p{L}\p{N}]|\s+(?:class|family|equivalent|like)\b)/u.test(after)) {
      continue;
    }
    if (isNegatedMention(before, after)) {
      return false;
    }
    found = true;
  }
  return found;
}

// Match whole words in workload names. Do not let "tags" match an unrelated word or model ID.
function normalizedWords(text: string) {
  return " " + (text.match(/[\p{L}\p{N}]+/gu) ?? []).join(" ") + " ";
}

// Match the same grouped count and workload units for passage selection and period checking.
function requestQuantities(text: string) {
  return Array.from(
    text.matchAll(
      /\b(\d{1,3}(?:,\d{3})+|\d+)\s+(?:(daily|weekly|monthly|annual|yearly)\s+)?(?:requests?|calls?|chats?|tickets?|queries|messages?)\b/g,
    ),
    (match) => ({
      count: Number(match[1]!.replaceAll(",", "")),
      prefix: match[2],
      end: match.index + match[0].length,
    }),
  );
}

// A stated unit overrides even a confident provider response. Map both "daily chats" and
// "chats every day" to the original period before computing any monthly average.
const periodByWord: Record<string, ExtractedRow["period"]> = {
  day: "day",
  daily: "day",
  week: "week",
  weekly: "week",
  month: "month",
  monthly: "month",
  year: "year",
  yearly: "year",
  annual: "year",
  annually: "year",
};

function statedPeriod(text: string, row: ExtractedRow): ExtractedRow["period"] {
  if (row.requests === null) {
    return row.period;
  }
  const source = text.toLowerCase();
  const quantities = requestQuantities(source);
  if (!quantities.length) {
    return row.period;
  }
  // A second, different volume cannot supply or erase the unit on this exact count.
  const matches = quantities.filter((quantity) => quantity.count === row.requests);
  const match = matches[0];
  if (!match || matches.length !== 1) {
    return "unknown";
  }
  const suffix = source.slice(match.end);
  const unit =
    /^(?:(?:\s+(?:every|each|per|a)\s+|\s*\/\s*)(day|week|month|year)|\s+(daily|weekly|monthly|yearly|annually))\b/.exec(
      suffix,
    );
  const before = periodByWord[match.prefix ?? ""];
  const after = periodByWord[unit?.[1] ?? unit?.[2] ?? ""];

  // Never guess between alternative or contradictory units, even if the AI picked one.
  if (before && after && before !== after) {
    return "unknown";
  }
  if ((before || after) && /^\s*(?:or\b|\/)/.test(suffix.slice(unit?.[0].length ?? 0))) {
    return "unknown";
  }
  return before ?? after ?? row.period;
}

// Keep a row unresolved if two different passages could explain the same extracted fields.
function findPassage(row: ExtractedRow, rows: ExtractedRow[], passages: string[]) {
  const name = normalizedWords(row.name.toLowerCase());
  const mentionsName = (passage: string) =>
    Boolean(name.trim()) && normalizedWords(passage).includes(name);

  // Only a single workload can safely use a separate sentence for its model and volume.
  if (rows.length === 1 && row.modelMention) {
    const named = passages.filter(mentionsName);
    if (named.length === 1) {
      return named[0];
    }

    const mention = row.modelMention.toLowerCase();
    const quoted = passages.filter((passage) => passage.includes(mention));
    return quoted.length === 1 ? quoted[0] : undefined;
  }

  // A guessed count or one shared with another workload is not independent evidence.
  const countIsDistinct =
    row.requests !== null &&
    !row.inferred.includes("requests") &&
    rows.filter((other) => other.requests === row.requests).length === 1;

  const matches = passages.filter((passage) => {
    if (mentionsName(passage)) {
      return true;
    }
    if (!countIsDistinct) {
      return false;
    }
    return requestQuantities(passage).some((quantity) => quantity.count === row.requests);
  });

  return matches.length === 1 ? matches[0] : undefined;
}

// Align claims by evidence, never by provider response order. Splitting at punctuation
// followed by whitespace protects model versions and comma-grouped request counts.
function workloadPassages(rows: ExtractedRow[], description: string) {
  const passages = description
    .toLowerCase()
    .split(/(?:[;\r\n]+|[.!?]\s+)/)
    .map((passage) => passage.trim())
    .filter(Boolean);

  if (passages.length < rows.length) {
    return [];
  }
  if (passages.length === 1) {
    return passages;
  }

  // Two rows claiming one passage cannot borrow each other's model.
  const claims = rows.map((row) => findPassage(row, rows, passages));
  return claims.map((passage) => {
    const owners = claims.filter((other) => other === passage);
    return owners.length === 1 ? passage : undefined;
  });
}

// Remove the model phrase before checking the host. The "DeepSeek" in a Flash display name
// identifies the model creator and is not independent evidence of a direct API bill.
function hasExplicitHost(text: string, mention: string | undefined, provider: string) {
  // Also mask names if the extractor omitted the quotation or supplied a shortened phrase.
  for (const model of models) {
    text = text.replaceAll(model.name.toLowerCase(), " model ");
  }
  const context = normalizedWords(mention ? text.replaceAll(mention, " model ") : text);
  if (/\b(?:not|never|either|or|maybe|possibly|unsure|instead|versus|vs|without)\b/.test(context)) {
    return false;
  }
  const host = provider.toLowerCase();
  if (
    models.some(
      (model) =>
        model.provider !== provider &&
        context.includes(normalizedWords(model.provider.toLowerCase())),
    )
  ) {
    return false;
  }
  // Prefer asking the user over treating an incidental provider mention as a hosting statement.
  const before = ["via", "on", "through", "from", "hosted by", "provider", "direct", "using"];
  const after = ["api", "s api", "direct", "hosts", "hosted"];
  return (
    before.some((cue) => context.includes(" " + cue + " " + host + " ")) ||
    after.some((cue) => context.includes(" " + host + " " + cue + " "))
  );
}

// Accept a model only when the passage affirms an exact display name, ID or approved alias.
// A shared display name still needs independent evidence of which provider sent the bill.
function verifiedIdentity(row: ExtractedRow, passage: string) {
  const model = row.model && row.provider ? resolveModel(row.provider, row.model) : null;
  const mention = row.modelMention?.toLowerCase();
  const quoted = mention && hasAffirmedMention(passage, mention);
  const exact =
    quoted &&
    model &&
    [model.name, model.id, row.model].some((name) => name?.toLowerCase() === mention);
  const sharedName = models.some(
    (candidate) => candidate.provider !== row.provider && candidate.name.toLowerCase() === mention,
  );

  // A provider can stand alone when no model was supplied. A contradictory model
  // invalidates the pair, including any inference marker for the rejected provider.
  let provider: string | null = null;
  if (row.provider && passage && (exact || !row.model)) {
    if ((exact && !sharedName) || hasExplicitHost(passage, mention, row.provider)) {
      provider = row.provider;
    }
  }

  return {
    provider,
    inferred: provider ? row.inferred : row.inferred.filter((field) => field !== "provider"),
    model: exact && provider ? row.model : null,
    modelMention: quoted ? row.modelMention : null,
  };
}

/**
 * Validate an untrusted provider answer or tab cache entry against its original description.
 * Invalid shapes throw. Ambiguous identities stay empty for the human review step.
 */
export function validateExtraction(raw: unknown, description: string): Extraction {
  const { rows } = extractionSchema.parse(raw);
  const passages = workloadPassages(rows, description);

  const verified = rows.map((row, index) => {
    const passage = passages[index] ?? "";
    const volumeSource = rows.length === 1 ? description : passage;

    return {
      ...row,
      period: statedPeriod(volumeSource, row),
      ...verifiedIdentity(row, passage),
    };
  });

  return { rows: verified };
}

// Retain the original count and period. A fractional average is only a review hint.
export function monthlyAverage(row: ExtractedRow) {
  if (row.requests === null || row.period === "unknown") {
    return null;
  }
  const periodsPerYear = { month: 12, week: 52, day: 365, year: 1 };
  return (row.requests * periodsPerYear[row.period]) / 12;
}

// The calculator repeats a whole monthly count twelve times. Never round the user's volume.
export function monthlyVolume(row: ExtractedRow) {
  const average = monthlyAverage(row);
  return Number.isInteger(average) ? average : null;
}

// A single-activity guide can suggest an unambiguous catalog name offline. Reuse the
// AI validator's phrase boundaries and negation checks. Never pick a host by array order.
export function mentionedModel(description: string) {
  const text = description.toLowerCase();
  const matches = models.filter((model) =>
    [model.id, model.name].some((name) => hasAffirmedMention(text, name.toLowerCase())),
  );
  return matches.length === 1 ? matches[0] : undefined;
}
