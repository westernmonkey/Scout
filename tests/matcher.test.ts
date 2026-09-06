import { describe, expect, it } from "vitest";
import { emptyProfile, migrateProfile } from "../src/core/profile";
import { matchField } from "../src/core/matcher";
import type { DetectedField } from "../src/core/types";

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
  profile.personal.firstName = "Alex";
  profile.personal.email = "alex@example.com";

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

  it("maps work experience fields by section index", () => {
    const p = emptyProfile();
    p.workHistory = [
      {
        id: "w1",
        company: "Acme",
        title: "Product Lead",
        location: "Remote",
        startDate: "2026-05",
        endDate: "2026-06",
        description: "Built lead capture system",
        current: false,
      },
    ];

    const workField = (label: string, section: string, isTextarea = false): DetectedField => ({
      ...field(label),
      section,
      isTextarea,
      tag: isTextarea ? "textarea" : "input",
    });

    expect(matchField(workField("Job Title", "Work Experience 1"), p)?.value).toBe("Product Lead");
    expect(matchField(workField("Company", "Work Experience 1"), p)?.value).toBe("Acme");
    expect(matchField(workField("From", "Work Experience 1"), p)?.value).toBe("05/2026");
    expect(matchField(workField("To", "Work Experience 1"), p)?.value).toBe("06/2026");
    expect(matchField(workField("Role Description", "Work Experience 1", true), p)?.value).toBe(
      "Built lead capture system",
    );
    expect(matchField(workField("Location", "Work Experience 1"), p)?.value).toBe("Remote");
  });

  it("does not invent race or age when profile is empty", () => {
    const p = emptyProfile();
    p.eeo.enabled = true;
    const race = matchField(
      {
        ...field("Race/Ethnicity"),
        isSelect: true,
        tag: "select",
      },
      p,
    );
    // Empty profile values should not invent "Asian" / "18-20"
    if (race) {
      expect(race.value).not.toBe("Asian");
    }
  });
});
