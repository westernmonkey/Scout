export interface ParsedResume {
  text: string;
  skills: string[];
  education: Array<{ school: string; degree: string; major: string; startDate: string; endDate: string }>;
  workHistory: Array<{ company: string; title: string; startDate: string; endDate: string; description: string }>;
}

export async function parseResumeBuffer(buf: Buffer, fileName: string): Promise<ParsedResume> {
  let text = "";
  if (fileName.toLowerCase().endsWith(".pdf")) {
    try {
      const pdf = await import("pdf-parse");
      const parsed = await pdf.default(buf);
      text = parsed.text || "";
    } catch {
      text = buf.toString("utf8");
    }
  } else {
    text = buf.toString("utf8");
  }

  return {
    text: text.trim(),
    skills: extractSkills(text),
    education: extractEducation(text),
    workHistory: extractWorkHistory(text),
  };
}

function extractSkills(text: string): string[] {
  const section = text.match(/skills?:?\s*([\s\S]{0,400})/i)?.[1] ?? "";
  return section
    .split(/[,•\n|]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1 && s.length < 40)
    .slice(0, 20);
}

function extractEducation(text: string): ParsedResume["education"] {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const edu: ParsedResume["education"] = [];
  for (const line of lines) {
    if (/university|college|school|b\.?s\.?|m\.?s\.?|bachelor|master/i.test(line)) {
      edu.push({
        school: line.slice(0, 80),
        degree: "",
        major: "",
        startDate: "",
        endDate: "",
      });
    }
  }
  return edu.slice(0, 5);
}

function extractWorkHistory(text: string): ParsedResume["workHistory"] {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const jobs: ParsedResume["workHistory"] = [];
  for (const line of lines) {
    if (/\bintern\b|\bengineer\b|\bdeveloper\b|\banalyst\b/i.test(line) && line.length < 100) {
      jobs.push({
        company: "",
        title: line.slice(0, 80),
        startDate: "",
        endDate: "",
        description: "",
      });
    }
  }
  return jobs.slice(0, 8);
}
