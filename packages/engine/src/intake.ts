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
    .refine((s) => s.trim().length > 0),
});

// Every key is required for strict structured output. Unknown values must be explicit nulls.
const fields = rowFields.shape;
const extractionRow = z
  .strictObject({
    name: fields.name,
    provider: z.enum([...new Set(models.map((m) => m.provider))]).nullable(),
    model: z.enum([...models.map((m) => m.id), ...flashAliases]).nullable(),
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
function excludedModel(before: string, after: string) {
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
function affirmedModel(text: string, name: string) {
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
    if (excludedModel(before, after)) {
      return false;
    }
    found = true;
  }
  return found;
}

// Match whole words in workload names. Do not let "tags" match an unrelated word or model ID.
function words(text: string) {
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
const periods: Record<string, ExtractedRow["period"]> = {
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
  const before = periods[match.prefix ?? ""];
  const after = periods[unit?.[1] ?? unit?.[2] ?? ""];

  // Never guess between alternative or contradictory units, even if the AI picked one.
  if (before && after && before !== after) {
    return "unknown";
  }
  if ((before || after) && /^\s*(?:or\b|\/)/.test(suffix.slice(unit?.[0].length ?? 0))) {
    return "unknown";
  }
  return before ?? after ?? row.period;
}

// Find a unique sentence, list item or clause using workload evidence independent of the model.
// Keep version numbers and grouped counts intact. Never assume the LLM returned rows in order.
function workloadPassages(rows: ExtractedRow[], description: string) {
  const passages = description
    .toLowerCase()
    .split(/(?:[;\r\n]+|[.!?]\s+)/)
    .map((s) => s.trim())
    .filter(Boolean);
  // When several workloads occupy a single passage, a model could belong to any of them.
  if (passages.length < rows.length) {
    return [];
  }
  if (passages.length === 1) {
    return passages;
  }

  // A literal name or a distinctive volume can establish the passage. Conflicting evidence
  // and two rows claiming the same passage both require a manual identity choice.
  const claims = rows.map((row) => {
    const name = words(row.name.toLowerCase());
    // A single workload can introduce its model in one sentence and its volume in the next.
    // Prefer the named sentence when present. Never use this shortcut between distinct rows.
    if (rows.length === 1 && row.modelMention) {
      const mention = row.modelMention.toLowerCase();
      const named = passages.filter((p) => name.trim() && words(p).includes(name));
      if (named.length === 1) {
        return named[0];
      }
      const quoted = passages.filter((p) => p.includes(mention));
      return quoted.length === 1 ? quoted[0] : undefined;
    }
    const count = row.requests;
    const distinct =
      count !== null &&
      !row.inferred.includes("requests") &&
      rows.filter((other) => other.requests === count).length === 1;
    const matches = passages.filter((passage) => {
      if (name.trim() && words(passage).includes(name)) {
        return true;
      }
      if (!distinct) {
        return false;
      }
      return requestQuantities(passage).some((quantity) => quantity.count === count);
    });
    return matches.length === 1 ? matches[0] : undefined;
  });
  return claims.map((p) => (claims.filter((other) => other === p).length === 1 ? p : undefined));
}

// Remove the model phrase before checking the host. The "DeepSeek" in a Flash display name
// identifies the model creator and is not independent evidence of a direct API bill.
function explicitHost(text: string, mention: string | undefined, provider: string) {
  // Also mask names if the extractor omitted the quotation or supplied a shortened phrase.
  for (const model of models) {
    text = text.replaceAll(model.name.toLowerCase(), " model ");
  }
  const context = words(mention ? text.replaceAll(mention, " model ") : text);
  if (/\b(?:not|never|either|or|maybe|possibly|unsure|instead|versus|vs|without)\b/.test(context)) {
    return false;
  }
  const host = provider.toLowerCase();
  if (
    models.some((m) => m.provider !== provider && context.includes(words(m.provider.toLowerCase())))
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

// Require a literal model reference before accepting a catalog ID. A family name cannot select a SKU.
export function validateExtraction(raw: unknown, description: string): Extraction {
  const extraction = extractionSchema.parse(raw);
  const passages = workloadPassages(extraction.rows, description);
  return {
    rows: extraction.rows.map((row, index) => {
      const text = passages[index] ?? "";
      const model = row.model && row.provider ? resolveModel(row.provider, row.model) : null;
      const mention = row.modelMention?.toLowerCase();
      const quoted = mention && affirmedModel(text, mention);
      const exact =
        quoted &&
        model &&
        [model.name, model.id, row.model].some((name) => name?.toLowerCase() === mention);
      // Unique IDs and direct aliases identify a host. Shared display names require a separate cue.
      const shared = models.some(
        (m) => m.provider !== row.provider && m.name.toLowerCase() === mention,
      );
      const supported =
        row.provider &&
        text &&
        (exact || !row.model) &&
        ((exact && !shared) || explicitHost(text, mention, row.provider));
      // Remove unsupported provider guesses together with their inference markers. The cleaned
      // draft must pass the same schema when the browser reads it from the private cache.
      const provider = supported ? row.provider : null;
      return {
        ...row,
        period: statedPeriod(extraction.rows.length === 1 ? description : text, row),
        provider,
        inferred: provider ? row.inferred : row.inferred.filter((field) => field !== "provider"),
        model: exact && provider ? row.model : null,
        modelMention: quoted ? row.modelMention : null,
      };
    }),
  };
}

// Retain the original count and period. A fractional average is only a review hint.
export function monthlyAverage(row: ExtractedRow) {
  if (row.requests === null || row.period === "unknown") {
    return null;
  }
  const periods = { month: 12, week: 52, day: 365, year: 1 };
  return (row.requests * periods[row.period]) / 12;
}

// The calculator repeats a whole monthly count twelve times. Never round the user's volume.
export function monthlyVolume(row: ExtractedRow) {
  const average = monthlyAverage(row);
  return Number.isInteger(average) ? average : null;
}
