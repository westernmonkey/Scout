import { useEffect, useRef, useState } from "react";
import type { EducationEntry, UserProfile, WorkHistoryEntry } from "@shared/field-schema";
import type { ScoutSettings } from "@shared/messages";
import { sendMessage } from "../lib/messaging";
import { DEFAULT_SCOUT_SETTINGS, exportProfileJson, importProfileJson, saveResumeFile } from "../lib/storage";
import { parseResume, checkBackendHealth } from "../lib/api";
import { Button, Card, Spinner, Toast } from "../ui/components";
import {
  IconBriefcase,
  IconFile,
  IconGraduation,
  IconQueue,
  IconSparkles,
  IconUser,
} from "../ui/icons";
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

function Field({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className="opt-field">
      <span>{label}</span>
      <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function emptyEducation(): EducationEntry {
  return { id: `edu-${crypto.randomUUID()}`, school: "", degree: "", major: "", gpa: "", startDate: "", endDate: "" };
}

function emptyWork(): WorkHistoryEntry {
  return { id: `work-${crypto.randomUUID()}`, company: "", title: "", location: "", startDate: "", endDate: "", description: "", current: false };
}

export function OptionsApp() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<ScoutSettings>(DEFAULT_SCOUT_SETTINGS);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [activeSection, setActiveSection] = useState<string>("personal");
  const [saving, setSaving] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [backendOk, setBackendOk] = useState<boolean | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    Promise.all([sendMessage("GET_PROFILE"), sendMessage("GET_SETTINGS")])
      .then(([profileOut, settingsOut]) => {
        setProfile(profileOut.profile);
        setSettings(settingsOut.settings);
      })
      .catch((e) => setErr(String(e)));
    checkBackendHealth().then((h) => setBackendOk(h.ok)).catch(() => setBackendOk(false));
  }, []);

  if (!profile) {
    return (
      <div className="opt-loading">
        <Spinner size={28} />
        <p>Loading profile…</p>
      </div>
    );
  }

  async function updateSetting<K extends keyof ScoutSettings>(key: K, value: ScoutSettings[K]) {
    const next = { ...settings, [key]: value };
    setSettings(next);
    try {
      await sendMessage("SAVE_SETTINGS", { settings: next });
      setMsg("Queue settings saved.");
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

  function updateWorkEntry(index: number, key: keyof WorkHistoryEntry, value: string | boolean) {
    const workHistory = profile!.workHistory.map((w, i) => (i === index ? { ...w, [key]: value } : w));
    setProfile({ ...profile!, workHistory });
  }

  async function save() {
    setErr(""); setMsg(""); setSaving(true);
    try {
      await sendMessage("SAVE_PROFILE", { profile });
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
    setErr(""); setMsg("Saving resume locally…");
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

      setMsg("Resume saved locally. Parsing profile details…");
      const parsed = await parseResume(file);
      const nextProfile: UserProfile = {
        ...withResume,
        schemaVersion: withResume.schemaVersion,
        resume: { fileName: file.name, parsedText: parsed.text, parsedAt: uploadedAt },
        skills: [...new Set([...withResume.skills, ...parsed.skills])],
        education: parsed.education.map((e, i) => ({
          id: `edu-${i}`,
          school: e.school,
          degree: e.degree,
          major: e.major,
          gpa: "",
          startDate: e.startDate,
          endDate: e.endDate,
        })),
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
      setMsg("Resume saved locally and ready to auto-attach. Review extracted fields if needed.");
    } catch (e) {
      setErr(
        fileSaved
          ? `Resume is saved and ready to auto-attach, but parsing failed: ${String(e)}`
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
        <h1>Scout Profile</h1>
        <p>Stored locally in chrome.storage. EEO fields are opt-in.</p>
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
              <Icon size={15} /> {label}
            </button>
          ))}
        </nav>

        <main className="opt-main">
          <Card className="opt-section" id="personal">
            <h2><IconUser size={16} /> Personal</h2>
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
            <h2><IconBriefcase size={16} /> Work authorization</h2>
            <div className="opt-grid">
              <Field label="Authorized to work" value={profile.workAuthorization.authorized} onChange={(v) => updateWork("authorized", v)} />
              <Field label="Requires sponsorship" value={profile.workAuthorization.requiresSponsorship} onChange={(v) => updateWork("requiresSponsorship", v)} />
              <Field label="Willing to relocate" value={profile.workAuthorization.willingToRelocate} onChange={(v) => updateWork("willingToRelocate", v)} />
              <Field label="How did you hear" value={profile.workAuthorization.howDidYouHear} onChange={(v) => updateWork("howDidYouHear", v)} placeholder="Company website" />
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
            <h2><IconGraduation size={16} /> Education</h2>
            <p className="opt-note">Used to fill School, Degree, Discipline/Major and start/end dates.</p>
            {profile.education.map((edu, i) => (
              <div key={edu.id} className="opt-subcard">
                <Field label="School" value={edu.school} onChange={(v) => updateEducation(i, "school", v)} placeholder="University of Wisconsin - Madison" />
                <Field label="Degree" value={edu.degree} onChange={(v) => updateEducation(i, "degree", v)} placeholder="Bachelor's Degree" />
                <Field label="Discipline / Major" value={edu.major} onChange={(v) => updateEducation(i, "major", v)} placeholder="Computer Science" />
                <Field label="GPA (optional)" value={edu.gpa} onChange={(v) => updateEducation(i, "gpa", v)} />
                <div className="opt-grid">
                  <Field label="Start (YYYY-MM)" value={edu.startDate} onChange={(v) => updateEducation(i, "startDate", v)} placeholder="2025-09" />
                  <Field label="End (YYYY-MM)" value={edu.endDate} onChange={(v) => updateEducation(i, "endDate", v)} placeholder="2028-05" />
                </div>
                <Button variant="danger" onClick={() => setProfile({ ...profile, education: profile.education.filter((_, j) => j !== i) })}>Remove</Button>
              </div>
            ))}
            <div className="opt-row">
              <Button onClick={() => setProfile({ ...profile, education: [...profile.education, emptyEducation()] })}>Add education</Button>
              <Button variant="ghost" onClick={() => setProfile({ ...profile, education: [emptyEducation()] })}>Reset to 1 blank entry</Button>
            </div>
          </Card>

          <Card className="opt-section" id="experience">
            <h2><IconBriefcase size={16} /> Experience</h2>
            <p className="opt-note">Used to fill work-history questions on applications.</p>
            {profile.workHistory.map((work, i) => (
              <div key={work.id} className="opt-subcard">
                <div className="opt-grid">
                  <Field label="Company" value={work.company} onChange={(v) => updateWorkEntry(i, "company", v)} placeholder="Linkit" />
                  <Field label="Title" value={work.title} onChange={(v) => updateWorkEntry(i, "title", v)} placeholder="Product Lead" />
                </div>
                <Field label="Location" value={work.location} onChange={(v) => updateWorkEntry(i, "location", v)} placeholder="Dubai" />
                <div className="opt-grid">
                  <Field label="Start (YYYY-MM)" value={work.startDate} onChange={(v) => updateWorkEntry(i, "startDate", v)} placeholder="2026-05" />
                  <Field label="End (YYYY-MM)" value={work.endDate} onChange={(v) => updateWorkEntry(i, "endDate", v)} placeholder="2026-06" />
                </div>
                <label className="opt-field">
                  <span>Description</span>
                  <textarea value={work.description} onChange={(e) => updateWorkEntry(i, "description", e.target.value)} />
                </label>
                <label className="opt-check">
                  <input type="checkbox" checked={work.current} onChange={(e) => updateWorkEntry(i, "current", e.target.checked)} />
                  I currently work here
                </label>
                <Button variant="danger" onClick={() => setProfile({ ...profile, workHistory: profile.workHistory.filter((_, j) => j !== i) })}>Remove</Button>
              </div>
            ))}
            <div className="opt-row">
              <Button onClick={() => setProfile({ ...profile, workHistory: [...profile.workHistory, emptyWork()] })}>Add experience</Button>
              <Button variant="ghost" onClick={() => setProfile({ ...profile, workHistory: [emptyWork()] })}>Reset to 1 blank entry</Button>
            </div>
          </Card>

          <Card className="opt-section" id="resume">
            <h2><IconFile size={16} /> Resume</h2>
            <p className="opt-note opt-backend-status">
              <span className={`opt-backend-dot ${backendOk === null ? "checking" : backendOk ? "on" : "off"}`} />
              {backendOk === null && "Checking parser backend…"}
              {backendOk === true && "Parser backend connected — PDF and DOC supported."}
              {backendOk === false && "Parser backend offline — start it for PDF/DOC: cd extension-backend && npm run dev"}
            </p>
            <div
              className={`opt-dropzone ${dragOver ? "opt-dropzone--over" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
            >
              <IconFile size={24} />
              <p>{profile.resume.fileName || "Drop resume here or click to upload"}</p>
              <span>{profile.resume.fileName ? "Saved locally • auto-attaches during Start fill" : "PDF, TXT, DOC, DOCX"}</span>
            </div>
            <input ref={fileInputRef} hidden type="file" accept=".pdf,.txt,.doc,.docx" onChange={(e) => e.target.files?.[0] && onResume(e.target.files[0])} />
            <label className="opt-field">
              <span>Parsed text preview</span>
              <textarea value={profile.resume.parsedText.slice(0, 1200)} readOnly />
            </label>
          </Card>

          <Card className="opt-section" id="skills">
            <h2><IconSparkles size={16} /> Skills</h2>
            <label className="opt-field">
              <span>Comma-separated skills</span>
              <textarea
                value={profile.skills.join(", ")}
                onChange={(e) => setProfile({ ...profile, skills: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
              />
            </label>
            <p className="opt-note">LLM suggestions for essay questions are shown in popup review flow and never auto-submitted.</p>
          </Card>

          <Card className="opt-section" id="queue">
            <h2><IconQueue size={16} /> Queue filters</h2>
            <p className="opt-note">
              All specialty filters are off by default. Intern-title and PhD filters always apply when you build a queue.
              Rebuild the queue after changing these options.
            </p>
            <label className="opt-check">
              <input
                type="checkbox"
                checked={settings.healthcareFilterEnabled}
                onChange={(e) => updateSetting("healthcareFilterEnabled", e.target.checked)}
              />
              Prefer healthcare / clinical AI roles
            </label>
            <label className="opt-check">
              <input
                type="checkbox"
                checked={settings.fintechExcludeEnabled}
                onChange={(e) => updateSetting("fintechExcludeEnabled", e.target.checked)}
              />
              Exclude fintech / quant / non-healthtech data roles
            </label>
            <label className="opt-check">
              <input
                type="checkbox"
                checked={settings.targetCompanyBiasEnabled}
                onChange={(e) => updateSetting("targetCompanyBiasEnabled", e.target.checked)}
              />
              Bias sort toward curated healthtech companies
            </label>
            <label className="opt-check">
              <input
                type="checkbox"
                checked={settings.usOnlyFilterEnabled}
                onChange={(e) => updateSetting("usOnlyFilterEnabled", e.target.checked)}
              />
              US / remote-US listings only
            </label>
          </Card>
        </main>
      </div>

      <div className="opt-savebar">
        <Button variant="primary" onClick={save} loading={saving}>Save profile</Button>
        <Button onClick={doExport}>Export JSON</Button>
        <label className="opt-import">
          Import JSON
          <input hidden type="file" accept="application/json" onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        </label>
      </div>

      {msg && <div className="opt-flash opt-flash--ok"><Toast message={msg} tone="success" /></div>}
      {err && <div className="opt-flash opt-flash--err"><Toast message={err} tone="error" /></div>}
    </div>
  );
}
