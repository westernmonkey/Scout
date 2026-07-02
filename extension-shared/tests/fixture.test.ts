import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { emptyProfile } from "../src/field-schema";
import { buildMatches } from "../src/matcher";
import type { DetectedField } from "../src/types";

const fixturePath = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures/greenhouse-fields.json");

describe("greenhouse fixture", () => {
  it("autofills canonical identity fields", () => {
    const fields = JSON.parse(readFileSync(fixturePath, "utf8")) as DetectedField[];
    const profile = emptyProfile();
    profile.personal.firstName = "Stavan";
    profile.personal.email = "stavan@uw.edu";
    const { matched } = buildMatches(fields, profile);
    expect(matched.length).toBeGreaterThanOrEqual(2);
    expect(matched.some((m) => m.profileKey === "firstName")).toBe(true);
    expect(matched.some((m) => m.profileKey === "email")).toBe(true);
  });
});
