// docs: https://openrouter.ai/docs/api-reference/chat-completion
import { AI, LIMITS } from "../config";
import { getOpenRouterKey } from "./storage";

export async function suggestAnswer(input: {
  question: string;
  company: string;
  jobDescription: string;
  resumeText: string;
}): Promise<{ suggestion: string; cached: boolean; questionHash: string }> {
  const apiKey = await getOpenRouterKey();
  if (!apiKey) {
    return {
      suggestion: "Add your OpenRouter API key in Profile → Optional AI to enable essay suggestions.",
      cached: false,
      questionHash: "",
    };
  }

  const prompt = `You are helping a job applicant answer one application question.
Keep the answer concise (2-4 sentences), specific, and honest.
Do not invent credentials.

Company: ${input.company}
Question: ${input.question}
Job description excerpt:
${input.jobDescription.slice(0, LIMITS.aiPromptExcerpt)}

Resume excerpt:
${input.resumeText.slice(0, LIMITS.aiPromptExcerpt)}

Write only the answer text.`;

  const res = await fetch(AI.openRouterUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      "HTTP-Referer": "https://scout.local",
      "X-Title": "Scout",
    },
    body: JSON.stringify({
      model: AI.defaultModel,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.4,
      max_tokens: LIMITS.aiMaxTokens,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenRouter error: ${res.status} ${err}`);
  }

  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = data.choices?.[0]?.message?.content?.trim() || "";
  return { suggestion: text, cached: false, questionHash: "" };
}
