// Editable examples for one activity. A tool or subscription name alone never
// identifies a billable model, a token count or a customer's actual API traffic.

import {
  mentionedModel,
  resolveModel,
  type Application,
  type ExtractedRow,
  type Task,
} from "@infarence/engine";
import { readCount } from "./display";

// These are worked examples, not telemetry. For scale, 1,000 tokens can be roughly
// 600–800 English words. Code, included files and reasoning can vary considerably.
// https://ai.google.dev/gemini-api/docs/tokens
export const profiles = [
  { title: "Quick coding fixes", task: "Code generation", unit: "session", calls: 4, tokens: 4000 },
  { title: "Building features", task: "Code generation", unit: "session", calls: 10, tokens: 8000 },
  {
    title: "Debugging and refactoring",
    task: "Code generation",
    unit: "session",
    calls: 15,
    tokens: 16000,
  },
  {
    title: "Autonomous coding agent",
    task: "Agentic / multi-step",
    unit: "session",
    calls: 30,
    tokens: 24000,
  },
  { title: "Chat or customer support", task: "Chat", unit: "chat", calls: 3, tokens: 1000 },
  {
    title: "Summarizing documents",
    task: "Summarisation",
    unit: "document",
    calls: 1,
    tokens: 5000,
  },
  {
    title: "Tagging or extracting data",
    task: "Classification / extraction",
    unit: "item",
    calls: 1,
    tokens: 500,
  },
  {
    title: "Answering questions from documents",
    task: "RAG / Q&A",
    unit: "question",
    calls: 1,
    tokens: 2500,
  },
] as const;

export type Profile = (typeof profiles)[number];

const [fixes, features, debugging, agent, support, summaries, extraction, questions] = profiles;

// Prefer specific task cues over the editor name. Only use AI task hints when the
// visitor explicitly asked for a draft. No inferred price or volume enters a profile.
function activity(text: string, task?: Task | null) {
  if (/\b(autocomplete|small fixes|quick fixes)\b/.test(text)) {
    return fixes;
  }
  if (/\b(autonomous|agentic)\b/.test(text)) {
    return agent;
  }
  if (/\b(debug\w*|refactor\w*)\b/.test(text)) {
    return debugging;
  }
  if (/\b(summari[sz]\w*|summaries)\b/.test(text)) {
    return summaries;
  }
  if (/\b(support|chatbot|chats?)\b/.test(text)) {
    return support;
  }
  if (/\b(tagging|classification|extract\w*)\b/.test(text)) {
    return extraction;
  }
  if (/\b(rag|study assistant|questions?)\b/.test(text)) {
    return questions;
  }
  if (/\b(antigravity|cursor|coding|programming|code)\b/.test(text)) {
    return features;
  }
  if (task === "Code generation") {
    return features;
  }
  return profiles.find((profile) => profile.task === task);
}

// Match durations independently of model versions and quantities. Keep enough
// precision to recover whole minutes when calculating calls (e.g. 20 minutes).
function sessionHours(text: string) {
  const words = "one two three four five six seven eight nine ten eleven twelve".split(" ");
  // A range has no single duration. Ask for a representative value instead.
  if (/\d+\s*(?:to|[-–])\s*\d+\s*(?:minutes?|mins?|hours?|hrs?|h|m)\b/.test(text)) {
    return null;
  }
  const normalized = text
    .replace(/\bhalf (?:an? )?hour\b/g, "30 minutes")
    .replace(/(\d)h(?=\d)/g, "$1h ")
    .replace(/(^|\s)\.(\d+)/g, "$10.$2");
  const pattern =
    /(?<![\d.,-])\b(\d+(?:\.\d+)?|[a-z]+(?=[ -]))[ -]?(hours?|hrs?|h|minutes?|mins?|m)\b/g;
  const durations = Array.from(normalized.matchAll(pattern));
  if (!durations.length) {
    return "";
  }
  const values = durations.map((match) => {
    const raw = match[1]!;
    const value = raw === "an" ? 1 : words.indexOf(raw) + 1 || Number(raw);
    return { value, minutes: match[2]!.startsWith("m") };
  });
  const first = values[0]!;
  const second = values[1];
  if (second) {
    const between = normalized.slice(
      durations[0]!.index + durations[0]![0].length,
      durations[1]!.index,
    );
    if (
      values.length !== 2 ||
      first.minutes ||
      !second.minutes ||
      !/^\s*(?:and)?\s*$/.test(between)
    ) {
      return null;
    }
  }
  const hours = first.minutes ? first.value / 60 : first.value + (second?.value ?? 0) / 60;
  return Number.isFinite(hours) ? String(Number(hours.toFixed(6))) : null;
}

// Person counts multiply only explicitly individual activity. When the relationship
// is unclear, leave the volume empty until the visitor chooses the basis and count.
function activityBasis(text: string, audience: string) {
  const individual =
    /\b(?:per|each|every) (?:user|person|customer|student)\b|\b(?:users|people|students|customers)\s*,?\s*each\b|\b(?:chats?|questions?) (?:each(?! (?:day|month|week))|apiece)\b|\b(?:month|week|day|monthly|weekly|daily) each\b/.test(
      text,
    );
  const aggregate =
    /\b(?:across|for|among|between) (?:all )?[\d,]+ (?:users|people|students|customers)\b|\b(?:in total|altogether|combined chats|total chats|total questions)\b/.test(
      text,
    );
  if (individual && !aggregate) {
    return "person";
  }
  if (!individual && (aggregate || !audience)) {
    return "total";
  }
  return "confirm";
}

// Keep fractional monthly conversions visible for review instead of silently
// dropping low-frequency activity. A bare number of users is never a call count.
function frequency(text: string, unit: Profile["unit"], perPerson: boolean) {
  const count =
    /(?<![.\d,-])\b([\d,]+)\s+(?:total |combined )?(sessions?|chats?|documents?|pdfs?|items?|tickets?|questions?)(?:\s+(?:per (?:user|person|customer|student)|each|apiece|in total))?\s*(?:(?:every|each|per|a)\s+|\/\s*)?(day|daily|week|weekly|month|monthly)\b/g;
  const matches = Array.from(text.matchAll(count));
  if (matches.length === 1 && !/\b(not|never|except)\b/.test(text)) {
    const [, raw, noun, period] = matches[0]!;
    const actual = noun!.replace(/s$/, "").replace("pdf", "document").replace("ticket", "item");
    const quantity = readCount(raw!);
    if (actual === unit && quantity && Number.isSafeInteger(quantity)) {
      const annual = period!.startsWith("week") ? 52 : period!.startsWith("d") ? 365 : 12;
      const average = (quantity * annual) / 12;
      return {
        units: Number.isInteger(average) ? String(average) : "",
        note:
          "That averages " +
          average.toLocaleString("en-US", { maximumFractionDigits: 2 }) +
          (perPerson ? " per person" : "") +
          " per month. Choose a representative month.",
      };
    }
  }
  if (unit === "session" && !matches.length && !/\b(not|never|or|except)\b/.test(text)) {
    if (/\bweekdays?\b/.test(text)) {
      return { units: "22", note: "Assuming one session each weekday in a 22-workday month." };
    }
    if (/\b(daily|every day|each day|per day)\b/.test(text)) {
      return { units: "30", note: "Assuming one session a day in a 30-day month." };
    }
  }
  return { units: "", note: "" };
}

// Use only the named catalog choice, never the original prompt, in saved reports.
// Multiple editors need an explicit choice before a migration can be recommended.
export function suggestedApplication(text: string): Application {
  const antigravity = /\bantigravity\b/i.test(text);
  const cursor = /\bcursor\b/i.test(text);
  if (antigravity && cursor) {
    return "Other app";
  }
  if (antigravity) {
    return "Antigravity";
  }
  if (cursor) {
    return "Cursor";
  }
  return "Direct API";
}

// Attach a token number to its own unit. A monthly session count elsewhere
// in the sentence says nothing about the scope of the tokens.
function tokenUsage(text: string, unit: Profile["unit"]) {
  const matches = Array.from(
    text.matchAll(/(?<![.\d,-])\b([\d,]+)\s+(?:(?:combined|total|monthly) )?tokens?\b/g),
  );
  const match = matches[0];
  if (!match && !/\d[\d,.]*\s*(?:[km]\s*)?(?:[a-z]+ )?tokens?\b/.test(text)) {
    return { total: "", basis: "unit" as const };
  }
  const unclear = { total: "", basis: "unit" as const, confirm: true };
  if (!match || matches.length !== 1 || /\b(?:input|output) tokens?\b/.test(text)) {
    return unclear;
  }
  const total = match[1]!;
  const before = text
    .slice(0, match.index)
    .split(/[.!?;]/)
    .at(-1)!;
  const after = text.slice(match.index + match[0].length);
  const scope = after.match(
    /^\s*(?:in total |combined |total )?(?:per |each |every |a |\/\s*)(?:api )?(request|call|month|session|chat|item|document|question)\b/,
  )?.[1];
  if (scope === "call" || scope === "request") {
    return { total, basis: "call" as const };
  }
  if (scope === unit) {
    return { total, basis: "unit" as const };
  }
  if (scope === "month" || /monthly/.test(match[0]) || /^\s+monthly\b/.test(after)) {
    return { total, basis: "month" as const };
  }
  if (scope) {
    return unclear;
  }

  const context = before
    .match(
      /\b(?:one|each|a|per|every|1) (?:coding |api )?(session|chat|item|document|question|request|call|month)\b/g,
    )
    ?.at(-1);
  if (context?.endsWith(unit)) {
    return { total, basis: "unit" as const };
  }
  if (context && /(?:call|request)$/.test(context)) {
    return { total, basis: "call" as const };
  }
  if (/\bmonthly(?: total)?\s*(?:of|is|:)?\s*$/.test(before)) {
    return { total, basis: "month" as const };
  }
  return unclear;
}

export function suggestUsage(description: string, row?: ExtractedRow) {
  const text = description.toLowerCase();
  const suggested = activity(text, row?.task);
  const profile = suggested ?? features;
  const model = row ? resolveModel(row.provider ?? "", row.model ?? "") : mentionedModel(text);
  const audiences = Array.from(
    text.matchAll(/(?<![.\d,-])\b([\d,]+)\s+(?:customers|users|students|people)\b/g),
  );
  const audience = audiences.length === 1 ? audiences[0]![1]! : "";
  const interactive = profile.unit === "chat" || profile.unit === "question";
  const basis = activityBasis(text, audience);
  const frequencyHint = frequency(text, profile.unit, interactive && basis === "person");
  const ambiguous =
    interactive && Boolean(frequencyHint.note) && (basis === "confirm" || audiences.length > 1);
  const tokens = tokenUsage(text, profile.unit);
  return {
    profile,
    suggested: Boolean(suggested),
    model,
    hours: sessionHours(text),
    audience,
    byPerson: basis === "person" || (!!audience && !frequencyHint.note),
    units: ambiguous ? "" : frequencyHint.units,
    note: ambiguous
      ? "Is this count per person or for everyone? Choose the basis above and enter the monthly count."
      : frequencyHint.note,
    total: tokens.total,
    tokenBasis: tokens.basis,
    confirmTokens: "confirm" in tokens,
    application: suggestedApplication(text),
    googleCloud: /\b(google cloud|gcp|vertex ai)\b/.test(text),
  };
}
