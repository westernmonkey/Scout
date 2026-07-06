import type { ParsedResume } from "../../extension-shared/src/resume-parser.js";
import { parseResumeText } from "../../extension-shared/src/resume-parser.js";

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

  return parseResumeText(text);
}

export type { ParsedResume };
