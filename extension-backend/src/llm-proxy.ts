export interface SuggestInput {
  question: string;
  company: string;
  jobDescription: string;
  resumeText: string;
}

export async function suggestAnswer(input: SuggestInput): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY;
  const model = process.env.LLM_MODEL || "openai/gpt-4o-mini";

  if (!apiKey) {
    return draftLocalAnswer(input);
  }

  const prompt = `You are helping a job applicant answer one application question.
Keep the answer concise (2-4 sentences), specific, and honest.
Do not invent credentials.

Company: ${input.company}
Question: ${input.question}
Job description excerpt:
${input.jobDescription.slice(0, 2500)}

Resume excerpt:
${input.resumeText.slice(0, 2500)}

Write only the answer text.`;

  const baseUrl = process.env.OPENROUTER_API_KEY
    ? "https://openrouter.ai/api/v1/chat/completions"
    : "https://api.openai.com/v1/chat/completions";

  const res = await fetch(baseUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      ...(process.env.OPENROUTER_API_KEY ? { "HTTP-Referer": "http://localhost" } : {}),
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.4,
      max_tokens: 220,
    }),
  });

  if (!res.ok) {
    return draftLocalAnswer(input);
  }

  const data = await res.json() as { choices?: Array<{ message?: { content?: string } }> };
  const text = data.choices?.[0]?.message?.content?.trim();
  return text || draftLocalAnswer(input);
}

function draftLocalAnswer(_input: SuggestInput): string {
  return "Set OPENROUTER_API_KEY in extension-backend/.env for essay suggestions.";
}
