import { describe, expect, it } from "vitest";
import { emptyProfile, migrateProfile } from "../src/field-schema";
import { matchField } from "../src/matcher";
import type { DetectedField } from "../src/types";

describe("profile migration", () => {
  it("fills defaults for partial profile", () => {
    const p = migrateProfile({ personal: { email: "a@b.com" } } as never);
    expect(p.personal.email).toBe("a@b.com");
    expect(p.personal.firstName).toBe("");
    expect(p.schemaVersion).toBe(1);
  });
});

describe("matcher", () => {
  const profile = emptyProfile();
  profile.personal.firstName = "Stavan";
  profile.personal.email = "stavan@example.com";

  const field = (label: string): DetectedField => ({
    id: "f1",
    selector: "#f1",
    tag: "input",
    inputType: "text",
    label,
    placeholder: "",
    autocomplete: "",
    section: "",
    name: "",
    ariaLabel: "",
    required: false,
    isFile: false,
    isTextarea: false,
    isSelect: false,
    isCustomDropdown: false,
  });

  it("matches first name with high confidence", () => {
    const m = matchField(field("First Name"), profile);
    expect(m?.profileKey).toBe("firstName");
    expect(m?.bucket).toBe("autofill");
    expect(m!.confidence).toBeGreaterThan(0.7);
  });

  it("skips unknown fields", () => {
    const m = matchField(field("Favorite pizza topping"), profile);
    expect(m).toBeNull();
  });
});
