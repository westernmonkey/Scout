import { describe, expect, it } from "vitest";
import { parseResumeText } from "../src/core/resume-text";

describe("parseResumeText", () => {
  it("extracts skills and education sections", () => {
    const text = `
Jane Doe
jane@example.com

Education
State University
Bachelor of Science in Computer Science
Sep 2022 - May 2026

Experience
Software Engineering Intern
Acme Corp
Jun 2025 - Aug 2025
• Built internal tools

Skills
TypeScript, React, Python
`;
    const parsed = parseResumeText(text);
    expect(parsed.skills.some((s) => /type\s*script/i.test(s))).toBe(true);
    expect(parsed.skills).toEqual(expect.arrayContaining(["React", "Python"]));
    expect(parsed.education.length).toBeGreaterThan(0);
    expect(parsed.education[0]!.school.toLowerCase()).toContain("university");
  });

  it("extracts GPA and UW-Madison school line", () => {
    const text = `
Education
University of Wisconsin-Madison
Bachelor of Science in Data Science, GPA: 3.85/4.0
Sep 2023 - May 2027
`;
    const parsed = parseResumeText(text);
    expect(parsed.education[0]!.school).toMatch(/Wisconsin/i);
    expect(parsed.education[0]!.gpa).toBe("3.85");
    expect(parsed.education[0]!.degree).toBe("Bachelor's Degree");
  });
});
