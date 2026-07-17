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

  it("maps workday work experience fields by section index", () => {
    const p = emptyProfile();
    p.workHistory = [{
      id: "w1",
      company: "Linkit",
      title: "Product Lead",
      location: "Dubai",
      startDate: "2026-05",
      endDate: "2026-06",
      description: "Built lead capture system",
      current: false,
    }];

    const workField = (label: string, section: string, isTextarea = false): DetectedField => ({
      ...field(label),
      section,
      isTextarea,
      tag: isTextarea ? "textarea" : "input",
    });

    expect(matchField(workField("Job Title", "Work Experience 1"), p)?.value).toBe("Product Lead");
    expect(matchField(workField("Company", "Work Experience 1"), p)?.value).toBe("Linkit");
    expect(matchField(workField("From", "Work Experience 1"), p)?.value).toBe("05/2026");
    expect(matchField(workField("To", "Work Experience 1"), p)?.value).toBe("06/2026");
    expect(matchField(workField("Role Description", "Work Experience 1", true), p)?.value).toBe("Built lead capture system");
    expect(matchField(workField("Location", "Work Experience 1"), p)?.value).toBe("Dubai");
  });

  it("maps distinct work history entries to Experience 1 and 2", () => {
    const p = emptyProfile();
    p.workHistory = [
      {
        id: "w1",
        company: "Linkit",
        title: "Product Lead",
        location: "Dubai",
        startDate: "2026-05",
        endDate: "2026-06",
        description: "Fintech work",
        current: false,
      },
      {
        id: "w2",
        company: "Ragsdale Lab",
        title: "Undergraduate Researcher",
        location: "Madison",
        startDate: "2026-01",
        endDate: "2026-05",
        description: "ML research",
        current: false,
      },
    ];

    const workField = (label: string, section: string, experienceIndex?: number): DetectedField => ({
      ...field(label),
      section,
      experienceIndex,
    });

    expect(matchField(workField("Job Title", "Work Experience 1"), p)?.value).toBe("Product Lead");
    expect(matchField(workField("Job Title", "Work Experience 2"), p)?.value).toBe("Undergraduate Researcher");
    expect(matchField(workField("Company", "Work Experience 2"), p)?.value).toBe("Ragsdale Lab");
    expect(matchField(workField("Job Title", "", 1), p)?.value).toBe("Undergraduate Researcher");
    // Bare "Company" must not pull Exp 1 work history; may map to currentCompany review if empty.
    const bareCompany = matchField(field("Company"), p);
    expect(bareCompany?.value).not.toBe("Linkit");
    expect(bareCompany?.reason ?? "").not.toMatch(/work experience mapping/);
  });

  it("maps Greenhouse nested field names like job_application[first_name]", () => {
    const nested: DetectedField = {
      ...field(""),
      name: "job_application[first_name]",
      label: "",
    };
    const m = matchField(nested, profile);
    expect(m?.profileKey).toBe("firstName");
    expect(m?.bucket).toBe("autofill");
    expect(m?.value).toBe("Stavan");
  });

  it("puts empty profile matches into review instead of silent skip", () => {
    const empty = emptyProfile();
    const m = matchField(field("First Name"), empty);
    expect(m?.profileKey).toBe("firstName");
    expect(m?.bucket).toBe("review");
    expect(m?.reason).toMatch(/profile empty/i);
  });

  it("maps legally authorized Yes/No to workAuthorization, not addressLine2 unit", () => {
    const p = emptyProfile();
    p.workAuthorization.authorized = "Yes";
    const dropdown: DetectedField = {
      ...field("Are you legally authorized to work in the United States of America?"),
      isCustomDropdown: true,
      tag: "input",
      inputType: "text",
    };
    const m = matchField(dropdown, p);
    expect(m?.value).toBe("Yes");
    expect(m?.bucket).toBe("autofill");
    expect(["workAuthorization", "custom"]).toContain(m?.profileKey);
  });

  it("does not treat United as address unit", () => {
    const m = matchField(field("Country — United States of America"), profile);
    expect(m?.profileKey).not.toBe("addressLine2");
  });

  it("maps City correctly even when section is Address", () => {
    const p = emptyProfile();
    p.personal.city = "Madison";
    p.personal.addressLine1 = "835 W Dayton St";
    const cityField: DetectedField = {
      ...field("City"),
      section: "Address",
      isCustomDropdown: false,
    };
    const m = matchField(cityField, p);
    expect(m?.profileKey).toBe("city");
    expect(m?.value).toBe("Madison");
  });

  it("answers former-employee questions with No", () => {
    const dropdown: DetectedField = {
      ...field("Have you worked for Veracyte or any of its subsidiaries in the past?"),
      isCustomDropdown: true,
    };
    const m = matchField(dropdown, emptyProfile());
    expect(m?.value).toBe("No");
    expect(m?.bucket).toBe("autofill");
  });

  it("answers how-did-you-hear with company website / careers", () => {
    const p = emptyProfile();
    p.workAuthorization.howDidYouHear = "Company website";
    const dropdown: DetectedField = {
      ...field("How did you hear about us?"),
      isCustomDropdown: true,
    };
    const m = matchField(dropdown, p);
    expect(m?.profileKey === "howDidYouHear" || m?.value === "Company website").toBe(true);
    expect(m?.value).toMatch(/company website|careers/i);
  });

  it("fills Workday company even when name is company--workExperience--N", () => {
    const p = emptyProfile();
    p.workHistory = [{
      id: "w1",
      company: "Linkit - Fintech Company",
      title: "Product Lead",
      location: "Dubai",
      startDate: "2026-05",
      endDate: "2026-06",
      description: "Built lead capture",
      current: false,
    }];
    const company: DetectedField = {
      ...field("Company"),
      section: "Work Experience 1",
      name: "company--workExperience--1",
      ariaLabel: "Company",
    };
    const m = matchField(company, p);
    expect(m?.value).toBe("Linkit - Fintech Company");
  });

  it("infers BD application questions instead of skipping Select One", () => {
    const p = emptyProfile();
    p.workAuthorization.requiresSponsorship = "No";
    const q = (label: string): DetectedField => ({
      ...field(label),
      isCustomDropdown: true,
    });
    expect(matchField(q("Are you willing to submit and complete a background check and drug screen?"), p)?.value).toBe("Yes");
    expect(matchField(q("Do you now or will you in the future need an employer to sponsor you for a visa to work in the country where the job is open?"), p)?.value).toBe("No");
    expect(matchField(q("Have you worked for BD through a third-party agency in the last 12 months?"), p)?.value).toBe("No");
    expect(matchField(q("Have you ever worked for BD directly or for its affiliates, in any location?"), p)?.value).toBe("No");
    expect(matchField(q("Are you at least 18 years of age?"), p)?.value).toBe("Yes");
    expect(matchField(q("please inform BD if you are currently a physician licensed to practice medicine"), p)?.value).toBe("No");
    expect(matchField(q("Please indicate if this is acceptable to you. job offer may be submitted electronically"), p)?.value).toBe("Yes");
    expect(matchField(q("Do you have any agreements with your current or former employer that could potentially prohibit or limit your employment with BD?"), p)?.value).toBe("No");
    expect(matchField(q("Do you currently have an immediate family member or household member employed by BD?"), p)?.value).toBe("No");
    expect(matchField(q("I certify my entire submission is truthful."), p)?.value).toBe("Yes");
  });

  it("maps Paycor employment history sections by ordinal heading", () => {
    const p = emptyProfile();
    p.workHistory = [
      {
        id: "w1",
        company: "Linkit - Fintech Company",
        title: "Product Lead",
        location: "Dubai",
        startDate: "2026-05",
        endDate: "2026-06",
        description: "Built lead capture",
        current: false,
      },
      {
        id: "w2",
        company: "Ragsdale Lab",
        title: "Undergraduate Researcher",
        location: "Madison",
        startDate: "2026-01",
        endDate: "2026-05",
        description: "ML research",
        current: false,
      },
    ];

    const workField = (label: string, section: string): DetectedField => ({
      ...field(label),
      section,
    });

    expect(matchField(workField("Company Name", "Current or Most Recent Employer"), p)?.value).toBe("Linkit - Fintech Company");
    expect(matchField(workField("Title", "2nd Previous Employer"), p)?.value).toBe("Undergraduate Researcher");
    expect(matchField(workField("From (MM/YY)", "Current or Most Recent Employer"), p)?.value).toBe("05/2026");
    expect(
      matchField({ ...workField("Responsibilities and Duties", "2nd Previous Employer"), isTextarea: true, tag: "textarea" }, p)?.value,
    ).toBe("ML research");
  });

  it("answers Paycor general questions from radio-style labels", () => {
    const p = emptyProfile();
    p.workAuthorization.requiresSponsorship = "No";
    p.workAuthorization.howDidYouHear = "Company website";
    const radio = (label: string): DetectedField => ({
      ...field(label),
      inputType: "radio",
      name: "q1",
    });
    expect(matchField(radio("Have you previously filled out an application at this company?"), p)?.value).toBe("No");
    expect(matchField(radio("Are you related to any person currently employed at this company?"), p)?.value).toBe("No");
    expect(matchField(radio("Are you applying for"), p)?.value).toBe("Internship");
    expect(matchField(radio("Will you now or in the future require sponsorship for employment VISA status?"), p)?.value).toBe("No");
  });

  it("maps Paycor college education fields", () => {
    const p = emptyProfile();
    p.education = [{
      id: "e1",
      school: "University of Wisconsin-Madison",
      degree: "Bachelor of Science",
      major: "Computer Science and Statistics",
      gpa: "",
      startDate: "2025-09",
      endDate: "2028-05",
    }];
    const eduField: DetectedField = {
      ...field("Name of College/University"),
      section: "College or University",
    };
    expect(matchField(eduField, p)?.value).toBe("University of Wisconsin-Madison");
    expect(matchField({ ...eduField, label: "Course or Major" }, p)?.value).toBe("Computer Science and Statistics");
  });

  it("maps Greenhouse gender Man -> Male and veteran status", () => {
    const p = emptyProfile();
    p.eeo.enabled = true;
    p.eeo.gender = "Man";
    p.eeo.veteranStatus = "I am not a protected veteran";
    const gender: DetectedField = { ...field("Gender"), isCustomDropdown: true };
    const veteran: DetectedField = { ...field("Veteran Status"), isCustomDropdown: true };
    expect(matchField(gender, p)?.value).toBe("Male");
    expect(matchField(veteran, p)?.value).toMatch(/not a protected veteran/i);
  });

  it("maps Greenhouse Disability Status to full OFCCP option text", () => {
    const p = emptyProfile();
    p.eeo.enabled = true;
    p.eeo.disabilityStatus = "No, I do not have a disability";
    const disability: DetectedField = { ...field("Disability Status"), isCustomDropdown: true };
    expect(matchField(disability, p)?.value).toBe(
      "No, I do not have a disability and have not had one in the past",
    );
  });

  it("maps Greenhouse Location (City) to Madison, Wisconsin, United States", () => {
    const p = emptyProfile();
    p.personal.city = "Madison";
    p.personal.state = "WI";
    p.personal.country = "United States";
    const loc: DetectedField = {
      ...field("Location (City)"),
      isCustomDropdown: true,
    };
    expect(matchField(loc, p)?.value).toBe("Madison, Wisconsin, United States");
  });

  it("maps phone Country dial code to United States +1", () => {
    const p = emptyProfile();
    p.personal.country = "United States";
    const country: DetectedField = {
      ...field("Phone Country"),
      isCustomDropdown: true,
    };
    expect(matchField(country, p)?.value).toMatch(/united states/i);
  });
});
