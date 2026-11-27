import type { DB } from "../types";
import { conceptById, misconceptionById, concepts } from "../curriculum";
import { activeMisconceptions, effectiveP, stateMap } from "../engine/learner";

/** Provider abstraction — the platform is not tied to one model vendor. */
export interface LLMProvider {
  name: string;
  complete(system: string, user: string, opts?: { maxTokens?: number }): Promise<string>;
}

class AnthropicProvider implements LLMProvider {
  name = "anthropic";
  constructor(private key: string) {}
  async complete(system: string, user: string, opts?: { maxTokens?: number }) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": this.key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: process.env.FAHM_MODEL ?? "claude-sonnet-5-5",
        max_tokens: opts?.maxTokens ?? 600,
        system,
        messages: [{ role: "user", content: user }],
      }),
    });
    if (!res.ok) throw new Error(`LLM error ${res.status}`);
    const data = await res.json();
    return data.content?.[0]?.text ?? "";
  }
}

/** Offline fallback: guides with the curated explanation rather than inventing content. */
class RuleProvider implements LLMProvider {
  name = "rule-based";
  async complete(_system: string, user: string) {
    const m = /CONCEPT_ID=(\S+)/.exec(user);
    const c = m ? concepts.find((x) => x.id === m[1]) : undefined;
    if (!c) return "I can help with the course concepts. Pick a concept below and ask your question, and I will guide you step by step.";
    return `Let's work through **${c.name}** together.\n\n${c.explanations.simple}\n\nTry this — **${c.example.title}**:\n\n\`\`\`\n${c.example.code}\n\`\`\`\n\n${c.example.walkthrough}\n\nIn your own words, what do you think happens if you change one value in the example? (Connect an LLM provider via ANTHROPIC_API_KEY for free-form tutoring.)`;
  }
}

/** Content generation needs a real model; the offline rule-based fallback cannot write questions. */
export const getGenerationProvider = (): LLMProvider | null =>
  process.env.ANTHROPIC_API_KEY ? new AnthropicProvider(process.env.ANTHROPIC_API_KEY) : null;

export const getProvider = (): LLMProvider =>
  process.env.ANTHROPIC_API_KEY ? new AnthropicProvider(process.env.ANTHROPIC_API_KEY) : new RuleProvider();

/** The tutor is grounded in the learner model: mastery, misconceptions and tried explanations. */
export function tutorContext(db: DB, userId: string, conceptId?: string) {
  const states = stateMap(db, userId);
  const mastery = concepts.map((c) => `${c.name}: ${Math.round(effectiveP(states.get(c.id)) * 100)}%`).join("; ");
  const mis = activeMisconceptions(db, userId).map((m) => `${misconceptionById(m.misconceptionId).name} (${m.status})`).join("; ") || "none";
  const shown = db.explanationsShown.filter((e) => e.userId === userId && (!conceptId || e.conceptId === conceptId)).map((e) => `${conceptById(e.conceptId).name}/${e.variant}`).join(", ") || "none";
  const system = [
    "You are Fahm's tutor for introductory Python functions.",
    "Teach, don't just answer: prefer guiding questions and hints; reveal full solutions only if the learner is stuck after hints.",
    "Do not repeat an explanation style that was already tried; try a different one. Keep replies under 180 words and avoid jargon.",
    "If unsure, say so. Never invent facts or sources.",
    `Learner mastery estimates — ${mastery}.`,
    `Active misconceptions — ${mis}.`,
    `Explanations already shown — ${shown}.`,
  ].join("\n");
  return system;
}
