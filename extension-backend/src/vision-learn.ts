interface FieldPattern {
  questionPattern: string;
  answerValue: string;
  fieldType: "text" | "select" | "checkbox" | "radio";
  confidence: number;
  source: "vision-learned";
  learnedAt: string;
}

interface VisionAnalysisResult {
  fields: Array<{
    label: string;
    type: string;
    currentValue: string;
    suggestedValue: string;
    reason: string;
  }>;
  patterns: FieldPattern[];
}

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || "";
const DAILY_LIMIT = 50;
const RATE_FILE = "/tmp/simplify-learn-rate.json";

interface RateData {
  date: string;
  count: number;
}

function getRateData(): RateData {
  try {
    const fs = require("fs");
    if (fs.existsSync(RATE_FILE)) {
      return JSON.parse(fs.readFileSync(RATE_FILE, "utf8"));
    }
  } catch {}
  return { date: "", count: 0 };
}

function incrementRate(): { allowed: boolean; remaining: number } {
  const fs = require("fs");
  const today = new Date().toISOString().slice(0, 10);
  let data = getRateData();

  if (data.date !== today) {
    data = { date: today, count: 0 };
  }

  if (data.count >= DAILY_LIMIT) {
    return { allowed: false, remaining: 0 };
  }

  data.count++;
  fs.writeFileSync(RATE_FILE, JSON.stringify(data));
  return { allowed: true, remaining: DAILY_LIMIT - data.count };
}

export function getRemainingRequests(): number {
  const today = new Date().toISOString().slice(0, 10);
  const data = getRateData();
  if (data.date !== today) return DAILY_LIMIT;
  return Math.max(0, DAILY_LIMIT - data.count);
}

export async function analyzeScreenshot(
  imageBase64: string,
  context: { profileSummary: string; failedFields?: string[] },
): Promise<VisionAnalysisResult> {
  if (!OPENROUTER_API_KEY) {
    throw new Error("OPENROUTER_API_KEY not configured. Set it in your environment.");
  }

  const rate = incrementRate();
  if (!rate.allowed) {
    throw new Error(`Daily limit reached (${DAILY_LIMIT}/day). Resets at midnight UTC. Try again tomorrow.`);
  }

  const systemPrompt = `You are analyzing a job application form screenshot to help auto-fill it correctly.

Given:
- A screenshot of a form section
- User profile summary: ${context.profileSummary}
${context.failedFields?.length ? `- Fields that failed to fill: ${context.failedFields.join(", ")}` : ""}

Extract each visible form field and determine:
1. The field label/question text
2. The field type (text input, dropdown/select, checkbox, radio)
3. What value should be filled based on the user profile
4. A regex-friendly pattern to match this question in the future

Return JSON in this exact format:
{
  "fields": [
    {
      "label": "exact question text",
      "type": "text|select|checkbox|radio",
      "currentValue": "what's currently filled or 'empty'",
      "suggestedValue": "correct value to fill",
      "reason": "brief explanation"
    }
  ],
  "patterns": [
    {
      "questionPattern": "regex pattern to match this question",
      "answerValue": "the answer to use",
      "fieldType": "text|select|checkbox|radio",
      "confidence": 0.95
    }
  ]
}

Focus on:
- Demographic questions (gender, race, veteran, disability)
- Work authorization status
- Legal/compliance dropdowns
- Any unfilled required fields`;

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://simplify-clone.local",
      "X-Title": "Simplify Clone",
    },
    body: JSON.stringify({
      model: "openai/gpt-4o",
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: [
            { type: "text", text: "Analyze this form screenshot and extract fill patterns:" },
            { type: "image_url", image_url: { url: `data:image/png;base64,${imageBase64}` } },
          ],
        },
      ],
      max_tokens: 2000,
      temperature: 0.1,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenRouter API error: ${res.status} ${err}`);
  }

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content || "";

  const jsonMatch = content.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("Failed to parse vision response as JSON");
  }

  const parsed = JSON.parse(jsonMatch[0]) as VisionAnalysisResult;

  parsed.patterns = parsed.patterns.map((p) => ({
    ...p,
    source: "vision-learned" as const,
    learnedAt: new Date().toISOString(),
  }));

  return { ...parsed, remaining: rate.remaining } as VisionAnalysisResult;
}

export async function analyzeTextDescription(
  description: string,
  context: { profileSummary: string },
): Promise<VisionAnalysisResult> {
  if (!OPENROUTER_API_KEY) {
    throw new Error("OPENROUTER_API_KEY not configured");
  }

  const rate = incrementRate();
  if (!rate.allowed) {
    throw new Error(`Daily limit reached (${DAILY_LIMIT}/day). Resets at midnight UTC. Try again tomorrow.`);
  }

  const systemPrompt = `You help create fill patterns for job application forms.

User profile: ${context.profileSummary}

Given a description of form fields that failed to fill, generate patterns to handle them.

Return JSON:
{
  "fields": [
    {
      "label": "question text",
      "type": "text|select|checkbox|radio",
      "currentValue": "empty or wrong value",
      "suggestedValue": "correct value",
      "reason": "why this is correct"
    }
  ],
  "patterns": [
    {
      "questionPattern": "regex pattern",
      "answerValue": "answer",
      "fieldType": "text|select|checkbox|radio",
      "confidence": 0.9
    }
  ]
}`;

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://simplify-clone.local",
      "X-Title": "Simplify Clone",
    },
    body: JSON.stringify({
      model: "openai/gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: description },
      ],
      max_tokens: 1500,
      temperature: 0.1,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenRouter API error: ${res.status} ${err}`);
  }

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content || "";

  const jsonMatch = content.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("Failed to parse response as JSON");
  }

  const parsed = JSON.parse(jsonMatch[0]) as VisionAnalysisResult;

  parsed.patterns = parsed.patterns.map((p) => ({
    ...p,
    source: "vision-learned" as const,
    learnedAt: new Date().toISOString(),
  }));

  return { ...parsed, remaining: rate.remaining } as VisionAnalysisResult;
}
