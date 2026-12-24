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

// Only accept a duration with an explicit hour unit. A model version, number of
// customers or token count cannot supply session length.
function sessionHours(text: string) {
  const numbers = [
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
  ];
  const durations = Array.from(text.matchAll(/\b(\d+(?:\.\d+)?|[a-z]+)[ -]?(?:hours?|hrs?)\b/g));
  if (durations.length !== 1) {
    return "";
  }
  const value = durations[0]![1]!;
  const spelled = numbers.indexOf(value);
  return spelled >= 0 ? String(spelled + 1) : /^\d/.test(value) ? value : "";
}

// Keep fractional monthly conversions visible for review instead of silently
// dropping low-frequency activity. A bare number of users is never a call count.
function frequency(text: string, unit: Profile["unit"]) {
  const count =
    /(?<![.\d,-])\b([\d,]+)\s+(sessions?|chats?|documents?|pdfs?|items?|tickets?|questions?)\s+(?:(?:every|each|per|a)\s+)?(day|daily|week|weekly|month|monthly)\b/g;
  const matches = Array.from(text.matchAll(count));
  if (matches.length === 1) {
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

// A combined total is meaningful only for a single activity. Never reinterpret
// separate input/output figures, API call counts or monthly usage as a session total.
export function suggestUsage(description: string, row?: ExtractedRow) {
  const text = description.toLowerCase();
  const suggested = activity(text, row?.task);
  const profile = suggested ?? features;
  const model = row ? resolveModel(row.provider ?? "", row.model ?? "") : mentionedModel(text);
  const tokens = Array.from(
    text.matchAll(/(?<![.\d,-])\b([\d,]+)\s+(?:combined |total )?tokens?\b/g),
  );
  const audiences = Array.from(
    text.matchAll(/(?<![.\d,-])\b([\d,]+)\s+(?:customers|users|students|people)\b/g),
  );
  const scoped = /\b(?:one|each|a|per|every|1) (?:coding )?session\b/.test(text);
  const combined = /\b(combined|total|altogether)\b/.test(text);
  const known =
    profile.unit === "session" &&
    scoped &&
    combined &&
    tokens.length === 1 &&
    !/\b(monthly|per month|per call|per request)\b/.test(text);
  return {
    profile,
    suggested: Boolean(suggested),
    model,
    hours: sessionHours(text),
    audience: audiences.length === 1 ? audiences[0]![1]! : "",
    ...frequency(text, profile.unit),
    total: known ? tokens[0]![1]! : "",
    application: suggestedApplication(text),
    googleCloud: /\b(google cloud|gcp|vertex ai)\b/.test(text),
  };
}
