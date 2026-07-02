import cors from "cors";
import express from "express";
import multer from "multer";
import { getCachedAnswer, setCachedAnswer } from "./cache.js";
import { suggestAnswer } from "./llm-proxy.js";
import { parseResumeBuffer } from "./resume-parser.js";

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });
const PORT = Number(process.env.PORT || 8787);

app.use(cors({ origin: true }));
app.use(express.json({ limit: "2mb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "simplify-clone-backend" });
});

app.post("/suggest-answer", async (req, res) => {
  const { question, company, jobDescription = "", resumeText = "" } = req.body ?? {};
  if (!question || typeof question !== "string") {
    res.status(400).json({ error: "question required" });
    return;
  }
  const co = typeof company === "string" ? company : "";
  const cached = getCachedAnswer(question, co);
  if (cached) {
    res.json({ suggestion: cached.answer, cached: true, questionHash: cached.questionHash });
    return;
  }
  const suggestion = await suggestAnswer({ question, company: co, jobDescription, resumeText });
  const entry = setCachedAnswer(question, co, suggestion);
  res.json({ suggestion, cached: false, questionHash: entry.questionHash });
});

app.get("/cache", (req, res) => {
  const question = String(req.query.question || "");
  const company = String(req.query.company || "");
  const cached = question ? getCachedAnswer(question, company) : null;
  res.json({ cached });
});

app.post("/parse-resume", upload.single("resume"), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: "resume file required" });
    return;
  }
  const parsed = await parseResumeBuffer(req.file.buffer, req.file.originalname);
  res.json(parsed);
});

app.listen(PORT, () => {
  console.log(`extension-backend listening on http://127.0.0.1:${PORT}`);
});
