import { useEffect, useMemo, useRef, useState } from "react";
import type { EducationEntry, UserProfile, WorkHistoryEntry } from "../../core/profile";
import type { QueuePreferences } from "../../core/types";
import { DEFAULT_QUEUE_PREFERENCES } from "../../core/messages";
import {
  DEGREES,
  DISCIPLINES,
  MONTHS,
  gpaOptions,
  joinIsoMonth,
  matchDegreeOption,
  matchDisciplineOption,
  normalizeSchool,
  splitIsoMonth,
  yearOptions,
} from "../../core/education-options";
import { sendMessage } from "../shared/messaging";
import { exportProfileJson, importProfileJson, saveResumeFile } from "../../background/storage";
import { parseResumeFile } from "../pdf";
import { Button, Card, Spinner, Toast } from "../shared/components";
import {
  IconBriefcase,
  IconFile,
  IconGraduation,
  IconQueue,
  IconSparkles,
  IconUser,
} from "../shared/icons";
import "./options.css";

const SECTIONS = [
  { id: "personal", label: "Personal", icon: IconUser },
  { id: "work", label: "Work auth", icon: IconBriefcase },
  { id: "education", label: "Education", icon: IconGraduation },
  { id: "experience", label: "Experience", icon: IconBriefcase },
  { id: "resume", label: "Resume", icon: IconFile },
  { id: "skills", label: "Skills", icon: IconSparkles },
  { id: "queue", label: "Queue", icon: IconQueue },
] as const;

const GPA_OPTIONS = gpaOptions();
const YEAR_OPTIONS = yearOptions();

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="opt-field">
      <span>{label}</span>
      <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
  allowEmpty = true,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<string | { value: string; label: string }>;
  allowEmpty?: boolean;
}) {
  return (
    <label className="opt-field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {allowEmpty && <option value="">Select…</option>}
        {options.map((opt) => {
          const v = typeof opt === "string" ? opt : opt.value;
          const labelText = typeof opt === "string" ? opt : opt.label;
          return (
            <option key={v} value={v}>
              {labelText}
            </option>
          );
        })}
      </select>
    </label>
  );
}

function SchoolPicker({
  value,
  schools,
  onChange,
}: {
  value: string;
  schools: string[];
  onChange: (v: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pinned = value ? [value] : [];
    const pool = schools.filter((s) => normalizeSchool(s) !== normalizeSchool(value));
    const matched = q
      ? pool.filter((s) => s.toLowerCase().includes(q)).slice(0, 40)
      : pool.slice(0, 40);
    return [...pinned, ...matched];
  }, [query, schools, value]);

  return (
    <div className="opt-field opt-school-picker" ref={rootRef}>
      <span>School</span>
      <input
        value={open ? query : value}
        placeholder={value || "Search schools…"}
        onFocus={() => {
          setQuery("");
          setOpen(true);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
      />
      {open && (
        <ul className="opt-school-list">
          {filtered.length === 0 && <li className="opt-school-empty">No matches</li>}
          {filtered.map((school) => (
            <li key={school}>
              <button
                type="button"
                className={normalizeSchool(school) === normalizeSchool(value) ? "on" : ""}
                onClick={() => {
                  onChange(school);
                  setQuery("");
                  setOpen(false);
                }}
              >
                {school}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function emptyEducation(): EducationEntry {
  return {
    id: `edu-${crypto.randomUUID()}`,
    school: "",
    degree: "",
    major: "",
    gpa: "",
    startDate: "",
    endDate: "",
  };
}

function emptyWork(): WorkHistoryEntry {
  return {
    id: `work-${crypto.randomUUID()}`,
    company: "",
    title: "",
    location: "",
    startDate: "",
    endDate: "",
    description: "",
    current: false,
  };
}

function linesToList(text: string): string[] {
  return text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

function mapParsedEducation(
  parsed: Array<{ school: string; degree: string; major: string; gpa: string; startDate: string; endDate: string }>,
  schools: string[],
): EducationEntry[] {
  return parsed.map((e, i) => {
    const schoolKey = normalizeSchool(e.school);
    const matchedSchool =
      schools.find((s) => normalizeSchool(s) === schoolKey) ?? e.school;
    return {
      id: `edu-${i}`,
      school: matchedSchool,
      degree: matchDegreeOption(e.degree) || e.degree,
      major: matchDisciplineOption(e.major) || e.major,
      gpa: e.gpa,
      startDate: e.startDate,
      endDate: e.endDate,
    };
  });
}

export function OptionsApp() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<QueuePreferences>(DEFAULT_QUEUE_PREFERENCES);
  const [openRouterKey, setOpenRouterKey] = useState("");
  const [schools, setSchools] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [activeSection, setActiveSection] = useState("personal");
  const [saving, setSaving] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    Promise.all([
      sendMessage("GET_PROFILE"),
      sendMessage("GET_SETTINGS"),
      sendMessage("GET_OPENROUTER_KEY"),
      sendMessage("GET_SCHOOLS").catch(() => ({ schools: [] as string[] })),
    ])
      .then(([profileOut, settingsOut, keyOut, schoolsOut]) => {
        setProfile(profileOut.profile);
        setSettings(settingsOut.settings);
        setOpenRouterKey(keyOut.key);
        setSchools(schoolsOut.schools);
      })
      .catch((e) => setErr(String(e)));
  }, []);

  if (!profile) {
    return (
      <div className="opt-loading">
        <Spinner size={28} />
        <p>Loading profile…</p>
      </div>
    );
  }

  async function saveSettings(next: QueuePreferences) {
    setSettings(next);
    try {
      await sendMessage("SAVE_SETTINGS", { settings: next });
      setMsg("Queue preferences saved.");
      setErr("");
    } catch (e) {
      setErr(String(e));
    }
  }

  function scrollToSection(id: string) {
    setActiveSection(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function updatePersonal(key: keyof UserProfile["personal"], value: string) {
    setProfile({ ...profile!, personal: { ...profile!.personal, [key]: value } });
  }

  function updateWork(key: keyof UserProfile["workAuthorization"], value: string) {
    setProfile({ ...profile!, workAuthorization: { ...profile!.workAuthorization, [key]: value } });
  }

  function updateEducation(index: number, key: keyof EducationEntry, value: string) {
    const education = profile!.education.map((e, i) => (i === index ? { ...e, [key]: value } : e));
    setProfile({ ...profile!, education });
  }

  function updateEduDate(index: number, which: "startDate" | "endDate", part: "year" | "month", value: string) {
    const current = splitIsoMonth(profile!.education[index]?.[which] ?? "");
    const next = part === "year" ? joinIsoMonth(value, current.month) : joinIsoMonth(current.year, value);
    updateEducation(index, which, next);
  }

  function updateWorkEntry(index: number, key: keyof WorkHistoryEntry, value: string | boolean) {
    const workHistory = profile!.workHistory.map((w, i) => (i === index ? { ...w, [key]: value } : w));
    setProfile({ ...profile!, workHistory });
  }

  async function save() {
    setErr("");
    setMsg("");
    setSaving(true);
    try {
      await sendMessage("SAVE_PROFILE", { profile });
      await sendMessage("SAVE_OPENROUTER_KEY", { key: openRouterKey });
      setMsg("Profile saved locally.");
    } catch (e) {
      setErr(String(e));
    } finally {
      setSaving(false);
    }
  }

  async function doExport() {
    const json = await exportProfileJson();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "scout-profile.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function doImport(file: File) {
    const text = await file.text();
    const imported = await importProfileJson(text);
    setProfile(imported);
    setMsg("Profile imported.");
  }

  async function onResume(file: File) {
    setErr("");
    setMsg("Saving resume locally…");
    let fileSaved = false;
    try {
      await saveResumeFile(file);
      fileSaved = true;
      const uploadedAt = new Date().toISOString();
      const withResume: UserProfile = {
        ...profile!,
        resume: { fileName: file.name, parsedText: "", parsedAt: uploadedAt },
      };
      setProfile(withResume);
      await sendMessage("SAVE_PROFILE", { profile: withResume });

      setMsg("Resume saved. Parsing…");
      const parsed = await parseResumeFile(file);
      let schoolList = schools;
      if (!schoolList.length) {
        try {
          const out = await sendMessage("GET_SCHOOLS");
          schoolList = out.schools;
          setSchools(schoolList);
        } catch {
          /* offline: pin resume school only */
        }
      }
      const nextProfile: UserProfile = {
        ...withResume,
        resume: { fileName: file.name, parsedText: parsed.text, parsedAt: uploadedAt },
        skills: [...new Set([...withResume.skills, ...parsed.skills])],
        education: mapParsedEducation(parsed.education, schoolList),
        workHistory: parsed.workHistory.map((w, i) => ({
          id: `work-${i}`,
          company: w.company,
          title: w.title,
          location: "",
          startDate: w.startDate,
          endDate: w.endDate,
          description: w.description,
          current: false,
        })),
      };
      setProfile(nextProfile);
      await sendMessage("SAVE_PROFILE", { profile: nextProfile });
      setMsg("Resume saved and parsed. Review education pickers if needed.");
    } catch (e) {
      setErr(
        fileSaved
          ? `Resume is saved for auto-attach, but parsing failed: ${String(e)}`
          : String(e),
      );
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) onResume(file);
  }

  return (
    <div className="opt-page">
      <header className="opt-header">
        <div className="opt-header-brand">
          <span className="opt-mascot" aria-hidden="true" />
          <div>
            <h1>Scout</h1>
            <p>Profile stored locally. Education uses pickers so ATS fills match.</p>
          </div>
        </div>
      </header>

      <div className="opt-layout">
        <nav className="opt-nav">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={activeSection === id ? "on" : ""}
              onClick={() => scrollToSection(id)}
            >
              <span className="opt-nav-chip">
                <Icon size={15} />
              </span>
              {label}
            </button>
          ))}
        </nav>

        <main className="opt-main">
          <Card className="opt-section" id="personal">
            <h2>
              <span className="opt-section-chip">
                <IconUser size={16} />
              </span>
              Personal
            </h2>
            <div className="opt-grid">
              <Field label="First name" value={profile.personal.firstName} onChange={(v) => updatePersonal("firstName", v)} />
              <Field label="Last name" value={profile.personal.lastName} onChange={(v) => updatePersonal("lastName", v)} />
              <Field label="Email" value={profile.personal.email} onChange={(v) => updatePersonal("email", v)} />
              <Field label="Phone" value={profile.personal.phone} onChange={(v) => updatePersonal("phone", v)} />
              <Field label="Address Line 1" value={profile.personal.addressLine1} onChange={(v) => updatePersonal("addressLine1", v)} />
              <Field label="Address Line 2" value={profile.personal.addressLine2} onChange={(v) => updatePersonal("addressLine2", v)} />
              <Field label="City" value={profile.personal.city} onChange={(v) => updatePersonal("city", v)} />
              <Field label="State" value={profile.personal.state} onChange={(v) => updatePersonal("state", v)} />
              <Field label="Zip Code" value={profile.personal.zip} onChange={(v) => updatePersonal("zip", v)} />
              <Field label="Country" value={profile.personal.country} onChange={(v) => updatePersonal("country", v)} />
              <Field label="Date of Birth" value={profile.personal.dateOfBirth} onChange={(v) => updatePersonal("dateOfBirth", v)} />
              <Field label="Age Range" value={profile.personal.ageRange} onChange={(v) => updatePersonal("ageRange", v)} />
              <Field label="LinkedIn" value={profile.personal.linkedin} onChange={(v) => updatePersonal("linkedin", v)} />
              <Field label="Website" value={profile.personal.website} onChange={(v) => updatePersonal("website", v)} />
            </div>
          </Card>

          <Card className="opt-section" id="work">
            <h2>
              <span className="opt-section-chip">
                <IconBriefcase size={16} />
              </span>
              Work authorization
            </h2>
            <div className="opt-grid">
              <Field label="Authorized to work" value={profile.workAuthorization.authorized} onChange={(v) => updateWork("authorized", v)} />
              <Field label="Requires sponsorship" value={profile.workAuthorization.requiresSponsorship} onChange={(v) => updateWork("requiresSponsorship", v)} />
              <Field label="Willing to relocate" value={profile.workAuthorization.willingToRelocate} onChange={(v) => updateWork("willingToRelocate", v)} />
              <Field label="How did you hear" value={profile.workAuthorization.howDidYouHear} onChange={(v) => updateWork("howDidYouHear", v)} />
              <Field label="Start date" value={profile.workAuthorization.startDate} onChange={(v) => updateWork("startDate", v)} />
              <Field label="Salary expectation" value={profile.workAuthorization.salaryExpectation} onChange={(v) => updateWork("salaryExpectation", v)} />
            </div>
            <label className="opt-check">
              <input
                type="checkbox"
                checked={profile.eeo.enabled}
                onChange={(e) => setProfile({ ...profile, eeo: { ...profile.eeo, enabled: e.target.checked } })}
              />
              Include voluntary EEO self-ID answers
            </label>
            <div className={`opt-eeo ${profile.eeo.enabled ? "opt-eeo--open" : ""}`}>
              {profile.eeo.enabled && (
                <div className="opt-grid">
                  <Field label="Race/Ethnicity" value={profile.eeo.raceEthnicity} onChange={(v) => setProfile({ ...profile, eeo: { ...profile.eeo, raceEthnicity: v } })} />
                  <Field label="Gender" value={profile.eeo.gender} onChange={(v) => setProfile({ ...profile, eeo: { ...profile.eeo, gender: v } })} />
                  <Field label="Pronouns" value={profile.eeo.pronouns} onChange={(v) => setProfile({ ...profile, eeo: { ...profile.eeo, pronouns: v } })} />
                  <Field label="Veteran status" value={profile.eeo.veteranStatus} onChange={(v) => setProfile({ ...profile, eeo: { ...profile.eeo, veteranStatus: v } })} />
                  <Field label="Disability status" value={profile.eeo.disabilityStatus} onChange={(v) => setProfile({ ...profile, eeo: { ...profile.eeo, disabilityStatus: v } })} />
                </div>
              )}
            </div>
          </Card>

          <Card className="opt-section" id="education">
            <h2>
              <span className="opt-section-chip">
                <IconGraduation size={16} />
              </span>
              Education
            </h2>
            <p className="opt-note">
              Parsed from your resume, then confirmed with pickers — no free typing for school, degree, or major.
            </p>
            {profile.education.map((edu, i) => {
              const start = splitIsoMonth(edu.startDate);
              const end = splitIsoMonth(edu.endDate);
              const schoolOptions = edu.school && !schools.some((s) => normalizeSchool(s) === normalizeSchool(edu.school))
                ? [edu.school, ...schools]
                : schools;
              return (
                <div key={edu.id} className="opt-subcard">
                  <SchoolPicker
                    value={edu.school}
                    schools={schoolOptions}
                    onChange={(v) => updateEducation(i, "school", v)}
                  />
                  <div className="opt-grid">
                    <SelectField
                      label="Degree"
                      value={edu.degree}
                      onChange={(v) => updateEducation(i, "degree", v)}
                      options={[...DEGREES]}
                    />
                    <SelectField
                      label="Discipline / Major"
                      value={edu.major}
                      onChange={(v) => updateEducation(i, "major", v)}
                      options={[...DISCIPLINES]}
                    />
                    <SelectField
                      label="GPA"
                      value={edu.gpa}
                      onChange={(v) => updateEducation(i, "gpa", v)}
                      options={GPA_OPTIONS}
                    />
                  </div>
                  <div className="opt-grid">
                    <SelectField
                      label="Start month"
                      value={start.month}
                      onChange={(v) => updateEduDate(i, "startDate", "month", v)}
                      options={[...MONTHS]}
                    />
                    <SelectField
                      label="Start year"
                      value={start.year}
                      onChange={(v) => updateEduDate(i, "startDate", "year", v)}
                      options={YEAR_OPTIONS}
                    />
                    <SelectField
                      label="End month"
                      value={end.month}
                      onChange={(v) => updateEduDate(i, "endDate", "month", v)}
                      options={[...MONTHS]}
                    />
                    <SelectField
                      label="End year"
                      value={end.year}
                      onChange={(v) => updateEduDate(i, "endDate", "year", v)}
                      options={YEAR_OPTIONS}
                    />
                  </div>
                  <Button variant="danger" onClick={() => setProfile({ ...profile, education: profile.education.filter((_, j) => j !== i) })}>
                    Remove
                  </Button>
                </div>
              );
            })}
            <div className="opt-row">
              <Button onClick={() => setProfile({ ...profile, education: [...profile.education, emptyEducation()] })}>Add education</Button>
              <Button variant="ghost" onClick={() => setProfile({ ...profile, education: [emptyEducation()] })}>
                Reset to 1 blank entry
              </Button>
            </div>
          </Card>

          <Card className="opt-section" id="experience">
            <h2>
              <span className="opt-section-chip">
                <IconBriefcase size={16} />
              </span>
              Experience
            </h2>
            {profile.workHistory.map((work, i) => (
              <div key={work.id} className="opt-subcard">
                <div className="opt-grid">
                  <Field label="Company" value={work.company} onChange={(v) => updateWorkEntry(i, "company", v)} />
                  <Field label="Title" value={work.title} onChange={(v) => updateWorkEntry(i, "title", v)} />
                </div>
                <Field label="Location" value={work.location} onChange={(v) => updateWorkEntry(i, "location", v)} />
                <div className="opt-grid">
                  <Field label="Start (YYYY-MM)" value={work.startDate} onChange={(v) => updateWorkEntry(i, "startDate", v)} />
                  <Field label="End (YYYY-MM)" value={work.endDate} onChange={(v) => updateWorkEntry(i, "endDate", v)} />
                </div>
                <label className="opt-field">
                  <span>Description</span>
                  <textarea value={work.description} onChange={(e) => updateWorkEntry(i, "description", e.target.value)} />
                </label>
                <label className="opt-check">
                  <input type="checkbox" checked={work.current} onChange={(e) => updateWorkEntry(i, "current", e.target.checked)} />
                  I currently work here
                </label>
                <Button variant="danger" onClick={() => setProfile({ ...profile, workHistory: profile.workHistory.filter((_, j) => j !== i) })}>
                  Remove
                </Button>
              </div>
            ))}
            <div className="opt-row">
              <Button onClick={() => setProfile({ ...profile, workHistory: [...profile.workHistory, emptyWork()] })}>Add experience</Button>
              <Button variant="ghost" onClick={() => setProfile({ ...profile, workHistory: [emptyWork()] })}>
                Reset to 1 blank entry
              </Button>
            </div>
          </Card>

          <Card className="opt-section" id="resume">
            <h2>
              <span className="opt-section-chip">
                <IconFile size={16} />
              </span>
              Resume
            </h2>
            <p className="opt-note">PDF and TXT/MD are parsed in the browser. DOC/DOCX are not supported.</p>
            <div
              className={`opt-dropzone ${dragOver ? "opt-dropzone--over" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
            >
              <IconFile size={24} />
              <p>{profile.resume.fileName || "Drop resume here or click to upload"}</p>
              <span>{profile.resume.fileName ? "Saved locally · auto-attaches during Start fill" : "PDF, TXT, MD"}</span>
            </div>
            <input
              ref={fileInputRef}
              hidden
              type="file"
              accept=".pdf,.txt,.md,.text"
              onChange={(e) => e.target.files?.[0] && onResume(e.target.files[0])}
            />
            <label className="opt-field">
              <span>Parsed text preview</span>
              <textarea value={profile.resume.parsedText.slice(0, 1200)} readOnly />
            </label>
          </Card>

          <Card className="opt-section" id="skills">
            <h2>
              <span className="opt-section-chip">
                <IconSparkles size={16} />
              </span>
              Skills & optional AI
            </h2>
            <label className="opt-field">
              <span>Comma-separated skills</span>
              <textarea
                value={profile.skills.join(", ")}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    skills: e.target.value
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
            </label>
            <Field
              label="OpenRouter API key (optional)"
              value={openRouterKey}
              onChange={setOpenRouterKey}
              placeholder="sk-or-…"
            />
            <p className="opt-note">
              Used only for essay suggestions, with your key, from your browser. Leave blank to disable.
            </p>
          </Card>

          <Card className="opt-section" id="queue">
            <h2>
              <span className="opt-section-chip">
                <IconQueue size={16} />
              </span>
              Queue preferences
            </h2>
            <p className="opt-note">
              Empty keywords keep all internship titles from SimplifyJobs and Jobright feeds. Rebuild after changing these.
            </p>
            <label className="opt-field">
              <span>Include keywords (one per line)</span>
              <textarea
                value={settings.includeKeywords.join("\n")}
                onChange={(e) => saveSettings({ ...settings, includeKeywords: linesToList(e.target.value) })}
                placeholder={"product\nsoftware"}
              />
            </label>
            <label className="opt-field">
              <span>Exclude keywords (one per line)</span>
              <textarea
                value={settings.excludeKeywords.join("\n")}
                onChange={(e) => saveSettings({ ...settings, excludeKeywords: linesToList(e.target.value) })}
                placeholder={"quant\nfintech"}
              />
            </label>
            <label className="opt-check">
              <input
                type="checkbox"
                checked={settings.usOnly}
                onChange={(e) => saveSettings({ ...settings, usOnly: e.target.checked })}
              />
              US / remote-US listings only
            </label>
          </Card>
        </main>
      </div>

      <div className="opt-savebar">
        <Button variant="primary" onClick={save} loading={saving}>
          Save profile
        </Button>
        <Button onClick={doExport}>Export JSON</Button>
        <label className="opt-import">
          Import JSON
          <input hidden type="file" accept="application/json" onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        </label>
      </div>

      {msg && (
        <div className="opt-flash opt-flash--ok">
          <Toast message={msg} tone="success" />
        </div>
      )}
      {err && (
        <div className="opt-flash opt-flash--err">
          <Toast message={err} tone="error" />
        </div>
      )}
    </div>
  );
}
