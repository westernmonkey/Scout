import { describe, expect, it } from "vitest";
import { buildMatches } from "../src/core/matcher";
import { emptyProfile } from "../src/core/profile";
import type { DetectedField } from "../src/core/types";
import fixture from "./fixtures/greenhouse-fields.json";

describe("greenhouse fixture", () => {
  it("autofills first name and email", () => {
    const profile = emptyProfile();
    profile.personal.firstName = "Alex";
    profile.personal.email = "alex@example.com";
    const fields = fixture as DetectedField[];
    const { matched } = buildMatches(fields, profile);
    const keys = matched.map((m) => m.profileKey);
    expect(keys).toContain("firstName");
    expect(keys).toContain("email");
  });
});
