import { useEffect, useState } from "react";
import type { EducationEntry, UserProfile, WorkHistoryEntry } from "@shared/field-schema";
import { sendMessage } from "../lib/messaging";
import { exportProfileJson, importProfileJson } from "../lib/storage";
import { parseResume } from "../lib/api";

function Field({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label>
      {label}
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
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    sendMessage("GET_PROFILE").then((out) => setProfile(out.profile)).catch((e) => setErr(String(e)));
  }, []);

  if (!profile) return <div className="wrap">Loading profile…</div>;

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
    setErr(""); setMsg("");
    await sendMessage("SAVE_PROFILE", { profile });
    setMsg("Profile saved locally.");
  }

  async function doExport() {
    const json = await exportProfileJson();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "simplify-profile.json";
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
    setErr(""); setMsg("Parsing resume…");
    try {
      const parsed = await parseResume(file);
      setProfile({
        ...profile!,
        schemaVersion: profile!.schemaVersion,
        resume: { fileName: file.name, parsedText: parsed.text, parsedAt: new Date().toISOString() },
        skills: [...new Set([...profile!.skills, ...parsed.skills])],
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
          startDate: w.startDate,
          endDate: w.endDate,
          description: w.description,
          current: false,
        })),
      });
      setMsg("Resume parsed. Review extracted fields before applying.");
    } catch (e) {
      setErr(String(e));
    }
  }

  return (
    <div className="wrap">
      <h1>Profile</h1>
      <div className="sub">Stored locally in chrome.storage. EEO fields are opt-in.</div>
      <div className="grid">
        <div className="card">
          <h2>Personal</h2>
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
        <div className="card">
          <h2>Work authorization</h2>
          <Field label="Authorized to work" value={profile.workAuthorization.authorized} onChange={(v) => updateWork("authorized", v)} />
          <Field label="Requires sponsorship" value={profile.workAuthorization.requiresSponsorship} onChange={(v) => updateWork("requiresSponsorship", v)} />
          <Field label="Willing to relocate" value={profile.workAuthorization.willingToRelocate} onChange={(v) => updateWork("willingToRelocate", v)} />
          <Field label="Start date" value={profile.workAuthorization.startDate} onChange={(v) => updateWork("startDate", v)} />
          <Field label="Salary expectation" value={profile.workAuthorization.salaryExpectation} onChange={(v) => updateWork("salaryExpectation", v)} />
          <label>
            <input
              type="checkbox"
              checked={profile.eeo.enabled}
              onChange={(e) => setProfile({ ...profile, eeo: { ...profile.eeo, enabled: e.target.checked } })}
            />{" "}
            Include voluntary EEO self-ID answers
          </label>
          {profile.eeo.enabled && (
            <>
              <Field label="Race/Ethnicity" value={profile.eeo.raceEthnicity} onChange={(v) => setProfile({ ...profile, eeo: { ...profile.eeo, raceEthnicity: v } })} />
              <Field label="Gender" value={profile.eeo.gender} onChange={(v) => setProfile({ ...profile, eeo: { ...profile.eeo, gender: v } })} />
              <Field label="Pronouns" value={profile.eeo.pronouns} onChange={(v) => setProfile({ ...profile, eeo: { ...profile.eeo, pronouns: v } })} />
              <Field label="Veteran status" value={profile.eeo.veteranStatus} onChange={(v) => setProfile({ ...profile, eeo: { ...profile.eeo, veteranStatus: v } })} />
              <Field label="Disability status" value={profile.eeo.disabilityStatus} onChange={(v) => setProfile({ ...profile, eeo: { ...profile.eeo, disabilityStatus: v } })} />
            </>
          )}
        </div>
        <div className="card">
          <h2>Education</h2>
          <div className="note">Used to fill School, Degree, Discipline/Major and start/end dates. Use full names (e.g. "Bachelor's Degree", "Computer Science").</div>
          {profile.education.map((edu, i) => (
            <div key={edu.id} className="subcard">
              <Field label="School" value={edu.school} onChange={(v) => updateEducation(i, "school", v)} placeholder="University of Wisconsin - Madison" />
              <Field label="Degree" value={edu.degree} onChange={(v) => updateEducation(i, "degree", v)} placeholder="Bachelor's Degree" />
              <Field label="Discipline / Major" value={edu.major} onChange={(v) => updateEducation(i, "major", v)} placeholder="Computer Science" />
              <Field label="GPA (optional)" value={edu.gpa} onChange={(v) => updateEducation(i, "gpa", v)} />
              <Field label="Start (YYYY-MM)" value={edu.startDate} onChange={(v) => updateEducation(i, "startDate", v)} placeholder="2025-09" />
              <Field label="End (YYYY-MM)" value={edu.endDate} onChange={(v) => updateEducation(i, "endDate", v)} placeholder="2028-05" />
              <button onClick={() => setProfile({ ...profile, education: profile.education.filter((_, j) => j !== i) })}>Remove</button>
            </div>
          ))}
          <div className="row">
            <button onClick={() => setProfile({ ...profile, education: [...profile.education, emptyEducation()] })}>Add education</button>
            <button onClick={() => setProfile({ ...profile, education: [emptyEducation()] })}>Reset to 1 blank entry</button>
          </div>
        </div>
        <div className="card">
          <h2>Experience</h2>
          <div className="note">Used to fill work-history questions on applications.</div>
          {profile.workHistory.map((work, i) => (
            <div key={work.id} className="subcard">
              <Field label="Company" value={work.company} onChange={(v) => updateWorkEntry(i, "company", v)} placeholder="Linkit" />
              <Field label="Title" value={work.title} onChange={(v) => updateWorkEntry(i, "title", v)} placeholder="Product Lead" />
              <Field label="Location" value={work.location} onChange={(v) => updateWorkEntry(i, "location", v)} placeholder="Dubai" />
              <Field label="Start (YYYY-MM)" value={work.startDate} onChange={(v) => updateWorkEntry(i, "startDate", v)} placeholder="2026-05" />
              <Field label="End (YYYY-MM)" value={work.endDate} onChange={(v) => updateWorkEntry(i, "endDate", v)} placeholder="2026-06" />
              <label>
                Description
                <textarea value={work.description} onChange={(e) => updateWorkEntry(i, "description", e.target.value)} />
              </label>
              <label className="inline">
                <input type="checkbox" checked={work.current} onChange={(e) => updateWorkEntry(i, "current", e.target.checked)} /> I currently work here
              </label>
              <button onClick={() => setProfile({ ...profile, workHistory: profile.workHistory.filter((_, j) => j !== i) })}>Remove</button>
            </div>
          ))}
          <div className="row">
            <button onClick={() => setProfile({ ...profile, workHistory: [...profile.workHistory, emptyWork()] })}>Add experience</button>
            <button onClick={() => setProfile({ ...profile, workHistory: [emptyWork()] })}>Reset to 1 blank entry</button>
          </div>
        </div>
        <div className="card">
          <h2>Resume</h2>
          <input type="file" accept=".pdf,.txt,.doc,.docx" onChange={(e) => e.target.files?.[0] && onResume(e.target.files[0])} />
          <div className="note">{profile.resume.fileName || "No resume uploaded"}</div>
          <textarea value={profile.resume.parsedText.slice(0, 1200)} readOnly />
        </div>
        <div className="card">
          <h2>Skills</h2>
          <textarea
            value={profile.skills.join(", ")}
            onChange={(e) => setProfile({ ...profile, skills: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
          />
          <div className="note">LLM suggestions for essay questions are shown in popup review flow and never auto-submitted.</div>
        </div>
      </div>
      <div className="row">
        <button className="primary" onClick={save}>Save profile</button>
        <button onClick={doExport}>Export JSON</button>
        <label className="button">
          Import JSON
          <input hidden type="file" accept="application/json" onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        </label>
      </div>
      {msg && <div className="ok">{msg}</div>}
      {err && <div className="err">{err}</div>}
    </div>
  );
}
