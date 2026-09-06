// docs: https://mozilla.github.io/pdf.js/api/ (getDocument, getPage, getTextContent)
import * as pdfjs from "pdfjs-dist";
import { parseResumeText, type ParsedResume } from "../core/resume-text";

pdfjs.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL("pdf.worker.min.mjs");

async function extractPdfText(file: File): Promise<string> {
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const line = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .filter(Boolean)
      .join(" ");
    pages.push(line);
  }
  return pages.join("\n");
}

export async function parseResumeFile(file: File): Promise<ParsedResume> {
  const name = file.name.toLowerCase();
  let text = "";
  if (name.endsWith(".pdf")) {
    text = await extractPdfText(file);
  } else if (name.endsWith(".txt") || name.endsWith(".md") || name.endsWith(".text")) {
    text = await file.text();
  } else {
    throw new Error("Supported resume formats: PDF, TXT, MD. DOC/DOCX are not supported.");
  }
  return parseResumeText(text);
}
