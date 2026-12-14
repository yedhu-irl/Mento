import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { api } from "../api";
import type { Profile, Subject } from "../types";

interface PendingSubjectDraft {
  localId: string;
  name: string;
  syllabus: string;
  colorHex: string;
  topics: string[];
  pdfFile?: File;
}

const PALETTE = ["#2563EB", "#0D9488", "#7C3AED", "#EA580C", "#16A34A", "#E11D48", "#0284C7", "#CA8A04"];

interface OnboardingWizardProps {
  initialProfile: Profile;
  onAuthenticated: (profile: Profile, subjects: Subject[]) => void;
  onQuickDemoLogin: () => Promise<void>;
}

export function OnboardingWizard({
  initialProfile,
  onAuthenticated,
  onQuickDemoLogin,
}: OnboardingWizardProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [isSignInMode, setIsSignInMode] = useState(false);

  const [name, setName] = useState(initialProfile.name);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [academicStatus, setAcademicStatus] = useState(initialProfile.academic_status);
  const [studyingFocus, setStudyingFocus] = useState(initialProfile.studying_focus);

  const [mode, setMode] = useState<"curriculum" | "subject">("subject");
  const [curriculumText, setCurriculumText] = useState(
    "Calculus: Chain Rule, Implicit Differentiation, Integration by Parts\nPhysics: Vertical Kinematics, Conservation of Energy"
  );
  const [curriculumFile, setCurriculumFile] = useState<File | undefined>(undefined);
  const [extractedSubjects, setExtractedSubjects] = useState<PendingSubjectDraft[]>([]);

  const [subjectName, setSubjectName] = useState("");
  const [subjectSyllabus, setSubjectSyllabus] = useState("");
  const [subjectPdfFile, setSubjectPdfFile] = useState<File | undefined>(undefined);
  const [addedSubjects, setAddedSubjects] = useState<PendingSubjectDraft[]>([
    {
      localId: "init_calc",
      name: "Calculus",
      syllabus: "Chain Rule, Implicit Differentiation, Integrals",
      colorHex: PALETTE[0],
      topics: ["Chain Rule", "Implicit Diff", "Integrals"],
    },
  ]);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleAccountStep(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      if (isSignInMode) {
        let prof = await api.login(email.trim(), password);
        if (geminiApiKey.trim()) {
          prof = await api.updateProfile({ gemini_api_key: geminiApiKey.trim() });
        }
        const subs = await api.listSubjects();
        onAuthenticated(prof, subs);
        return;
      }
      await api.register({
        email: email.trim(),
        password,
        full_name: name.trim(),
        education_level: academicStatus.trim(),
        studying_focus: studyingFocus.trim(),
        gemini_api_key: geminiApiKey.trim() || undefined,
      });
      setStep(2);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSplitCurriculum() {
    setErrorMsg(null);
    setBusy(true);
    try {
      const items = await api.splitCurriculum(curriculumText, curriculumFile);
      setExtractedSubjects(
        items.map((item, idx) => ({
          localId: `ext_${idx}_${Date.now()}`,
          name: item.name,
          syllabus: item.syllabus_summary,
          colorHex: PALETTE[idx % PALETTE.length],
          topics: item.topics,
          pdfFile: curriculumFile,
        }))
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to split curriculum.");
    } finally {
      setBusy(false);
    }
  }

  function handleAddSubject() {
    if (!subjectName.trim()) return;
    const topics = subjectSyllabus
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 5);
    setAddedSubjects((prev) => [
      ...prev,
      {
        localId: `sub_${Date.now()}`,
        name: subjectName.trim(),
        syllabus: subjectSyllabus.trim() || "Core syllabus topics",
        colorHex: PALETTE[prev.length % PALETTE.length],
        topics: topics.length ? topics : ["Core Concepts", "Practice"],
        pdfFile: subjectPdfFile,
      },
    ]);
    setSubjectName("");
    setSubjectSyllabus("");
    setSubjectPdfFile(undefined);
  }

  async function handleFinishOnboarding() {
    setErrorMsg(null);
    setBusy(true);
    try {
      let drafts = mode === "curriculum" ? extractedSubjects : addedSubjects;
      if (mode === "curriculum" && drafts.length === 0) {
        const items = await api.splitCurriculum(curriculumText, curriculumFile);
        drafts = items.map((item, idx) => ({
          localId: `ext_${idx}_${Date.now()}`,
          name: item.name,
          syllabus: item.syllabus_summary,
          colorHex: PALETTE[idx % PALETTE.length],
          topics: item.topics,
          pdfFile: curriculumFile,
        }));
      }

      for (const draft of drafts) {
        const created = await api.createSubject({
          name: draft.name,
          level_note: draft.syllabus,
          color_hex: draft.colorHex,
          exam_date: null,
          cadence: {
            frequency: "daily",
            questions_count: 2,
            reminder_enabled: true,
            reminder_time: "19:30",
          },
          graph_enabled: true,
          initial_topics: draft.topics,
        });
        if (draft.pdfFile) {
          await api.uploadMaterial(created.id, draft.pdfFile);
        }
      }

      const [prof, subs] = await Promise.all([api.me(), api.listSubjects()]);
      onAuthenticated(prof, subs);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save subjects.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="wizard-shell">
      <div className="wizard-card">
        {errorMsg && (
          <div className="banner banner-error" role="alert" style={{ marginBottom: 14 }}>
            <span>{errorMsg}</span>
          </div>
        )}

        {step === 1 ? (
          <section className="auth-split-grid" aria-label="Sign in or register">
            <aside className="auth-aside">
              <div>
                <div className="brand-lockup" style={{ marginBottom: 18 }}>
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect width="24" height="24" rx="6" fill="#18181B" />
                    <rect x="5" y="5" width="5" height="5" rx="1.2" fill="#FFFFFF" />
                    <rect x="14" y="5" width="5" height="5" rx="1.2" fill="#4ADE80" />
                    <rect x="5" y="14" width="5" height="5" rx="1.2" fill="#A1A1AA" />
                    <rect x="14" y="14" width="5" height="5" rx="1.2" fill="#FFFFFF" />
                  </svg>
                  <div>
                    <span className="brand-name" style={{ fontSize: 17 }}>
                      Mento
                    </span>
                    <span className="workspace-pill" style={{ marginLeft: 8 }}>
                      Study Ledger
                    </span>
                  </div>
                </div>

                <h1 style={{ fontSize: 21, fontWeight: 600, letterSpacing: "-0.02em", margin: "0 0 8px" }}>
                  Your adaptive AI mentor grounded in your syllabus.
                </h1>
                <p style={{ fontSize: 13, color: "var(--text-secondary)", margin: "0 0 18px", lineHeight: 1.55 }}>
                  Diagnose prerequisite gaps, build detailed multi-phase roadmaps, and verify true mastery with Feynman teach-backs.
                </p>

                <div className="auth-feature-list">
                  <div className="auth-feature-item">
                    <KeyRound size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>
                      <strong>Bring your own Gemini API key:</strong> stored strictly for your account; no shared server keys are used.
                    </span>
                  </div>
                  <div className="auth-feature-item">
                    <Layers size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>
                      <strong>Prerequisite Diagnostic &amp; Roadmap:</strong> pinpoints missing foundations before chapter study.
                    </span>
                  </div>
                  <div className="auth-feature-item">
                    <Sparkles size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>
                      <strong>Zero-noise Practice Queue:</strong> set Daily, Weekly, or Monthly problems tailored to your grasp.
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ paddingTop: 14, borderTop: "1px solid var(--border-hairline)" }}>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>
                  Exploring UI first without an API key?
                </div>
                <button
                  type="button"
                  className="btn"
                  style={{ width: "100%" }}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setErrorMsg(null);
                    try {
                      await onQuickDemoLogin();
                    } catch (err) {
                      setErrorMsg(err instanceof Error ? err.message : "Demo login failed.");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {busy ? "Loading Demo..." : "Skip to Demo Workspace"}
                </button>
              </div>
            </aside>

            <div className="auth-main">
              <div className="segmented-tabs" role="tablist" aria-label="Account mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isSignInMode}
                  className={`segmented-tab ${!isSignInMode ? "is-active" : ""}`}
                  onClick={() => {
                    setIsSignInMode(false);
                    setErrorMsg(null);
                  }}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSignInMode}
                  className={`segmented-tab ${isSignInMode ? "is-active" : ""}`}
                  onClick={() => {
                    setIsSignInMode(true);
                    setErrorMsg(null);
                  }}
                >
                  Sign In
                </button>
              </div>

              <div>
                <h2 style={{ fontSize: 17, fontWeight: 600, margin: 0 }}>
                  {isSignInMode ? "Sign in to your workspace" : "Step 1 of 2 · Student Profile & AI Key"}
                </h2>
                <p style={{ fontSize: 12.5, color: "var(--text-muted)", margin: "4px 0 0" }}>
                  {isSignInMode
                    ? "Optionally paste a Gemini API key to attach or update it on login."
                    : "Configure your student identity and personal Gemini API key to unlock adaptive AI."}
                </p>
              </div>

              <form onSubmit={handleAccountStep} style={{ display: "flex", flexDirection: "column", gap: 13 }}>
                <div className="form-grid">
                  <div className="field-group">
                    <label className="field-label" htmlFor="onb-email">
                      Email
                    </label>
                    <input
                      id="onb-email"
                      type="email"
                      className="input"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@mento.study"
                      required
                    />
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="onb-pass">
                      Password (min 6 chars)
                    </label>
                    <div className="input-toggle-wrap">
                      <input
                        id="onb-pass"
                        type={showPassword ? "text" : "password"}
                        minLength={6}
                        className="input"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        className="input-toggle-btn"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        onClick={() => setShowPassword((v) => !v)}
                      >
                        {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>
                </div>

                {!isSignInMode && (
                  <>
                    <div className="form-grid">
                      <div className="field-group">
                        <label className="field-label" htmlFor="onb-name">
                          Your name
                        </label>
                        <input
                          id="onb-name"
                          className="input"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          required
                        />
                      </div>

                      <div className="field-group">
                        <label className="field-label" htmlFor="onb-status">
                          Academic status
                        </label>
                        <select
                          id="onb-status"
                          className="select"
                          value={academicStatus}
                          onChange={(e) => setAcademicStatus(e.target.value)}
                        >
                          <option value="High School">High School</option>
                          <option value="Grade 12 STEM">Grade 12 STEM / Competitive Prep</option>
                          <option value="Undergraduate University">Undergraduate University</option>
                          <option value="Graduate / Research">Graduate / Research</option>
                          <option value="Self-Learner">Self-Learner</option>
                        </select>
                      </div>
                    </div>

                    <div className="field-group">
                      <label className="field-label" htmlFor="onb-focus">
                        What are you studying right now?
                      </label>
                      <input
                        id="onb-focus"
                        className="input"
                        value={studyingFocus}
                        onChange={(e) => setStudyingFocus(e.target.value)}
                        required
                      />
                    </div>
                  </>
                )}

                <div className="field-group">
                  <label className="field-label" htmlFor="onb-api-key">
                    Personal Gemini API Key {isSignInMode ? "(optional)" : "(required for AI features)"}
                  </label>
                  <div className="input-toggle-wrap">
                    <input
                      id="onb-api-key"
                      type={showApiKey ? "text" : "password"}
                      className="input mono-num"
                      value={geminiApiKey}
                      onChange={(e) => setGeminiApiKey(e.target.value)}
                      placeholder="AIzaSy..."
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      className="input-toggle-btn"
                      aria-label={showApiKey ? "Hide API key" : "Show API key"}
                      onClick={() => setShowApiKey((v) => !v)}
                    >
                      {showApiKey ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                  <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                    Only your personal key is used for AI diagnostic, roadmap, OCR, and tutoring calls. You can edit or remove it anytime in Profile.
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 4 }}>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={busy || !email.trim() || password.length < 6}
                  >
                    {busy ? "Connecting..." : isSignInMode ? "Sign In" : "Continue to Subjects"}
                    <ArrowRight size={14} />
                  </button>
                </div>
              </form>
            </div>
          </section>
        ) : (
          <section className="panel" aria-label="Curriculum or subject-wise setup">
            <div className="panel-header">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span className="workspace-pill">Step 2 of 2</span>
                <h1 className="panel-title" style={{ fontSize: 17 }}>
                  How should Mento set up your subjects?
                </h1>
              </div>
              <button type="button" className="btn btn-sm" onClick={() => setStep(1)}>
                Back
              </button>
            </div>

            <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div className="mode-grid">
                <button
                  type="button"
                  className={`mode-card ${mode === "subject" ? "is-selected" : ""}`}
                  onClick={() => setMode("subject")}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
                    <BookOpen size={16} />
                    Subject-Wise Setup
                  </div>
                  <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                    Add each subject individually with its syllabus text or PDF, then click Done.
                  </span>
                </button>

                <button
                  type="button"
                  className={`mode-card ${mode === "curriculum" ? "is-selected" : ""}`}
                  onClick={() => setMode("curriculum")}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
                    <Layers size={16} />
                    Entire Curriculum
                  </div>
                  <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                    Paste your full curriculum or upload one master syllabus PDF—AI splits it into subjects.
                  </span>
                </button>
              </div>

              {mode === "curriculum" ? (
                <div className="problem-box" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div className="field-group">
                    <label className="field-label" htmlFor="full-curriculum-text">
                      Paste or type complete curriculum
                    </label>
                    <textarea
                      id="full-curriculum-text"
                      rows={4}
                      className="textarea"
                      value={curriculumText}
                      onChange={(e) => setCurriculumText(e.target.value)}
                    />
                  </div>

                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                    <label className="btn btn-sm" style={{ cursor: "pointer" }}>
                      <Upload size={13} />
                      <span>{curriculumFile?.name ?? "Upload Full Syllabus PDF"}</span>
                      <input
                        type="file"
                        accept=".pdf,.txt,.md"
                        style={{ display: "none" }}
                        onChange={(e) => setCurriculumFile(e.target.files?.[0])}
                      />
                    </label>

                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={busy}
                      onClick={() => void handleSplitCurriculum()}
                    >
                      <Sparkles size={13} />
                      {busy ? "Extracting..." : "Extract Subjects with AI"}
                    </button>
                  </div>

                  {extractedSubjects.length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
                      <span className="field-label">Extracted Subjects ({extractedSubjects.length})</span>
                      {extractedSubjects.map((sub) => (
                        <div key={sub.localId} className="step-row">
                          <span className="color-dot" style={{ backgroundColor: sub.colorHex }} />
                          <strong style={{ fontSize: 13 }}>{sub.name}</strong>
                          <span style={{ fontSize: 12, color: "var(--text-secondary)", flex: 1 }}>
                            {sub.topics.join(", ")}
                          </span>
                          <button
                            type="button"
                            className="rail-icon-btn"
                            onClick={() =>
                              setExtractedSubjects((prev) => prev.filter((s) => s.localId !== sub.localId))
                            }
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="problem-box" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div className="form-grid">
                    <div className="field-group">
                      <label className="field-label" htmlFor="subj-name-onb">
                        Subject name
                      </label>
                      <input
                        id="subj-name-onb"
                        className="input input-sm"
                        placeholder="e.g. Physics"
                        value={subjectName}
                        onChange={(e) => setSubjectName(e.target.value)}
                      />
                    </div>

                    <div className="field-group">
                      <label className="field-label" htmlFor="subj-syl-onb">
                        Syllabus topics (comma-separated)
                      </label>
                      <input
                        id="subj-syl-onb"
                        className="input input-sm"
                        placeholder="Kinematics, Energy Conservation"
                        value={subjectSyllabus}
                        onChange={(e) => setSubjectSyllabus(e.target.value)}
                      />
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                    <label className="btn btn-sm" style={{ cursor: "pointer" }}>
                      <Upload size={13} />
                      <span>{subjectPdfFile?.name ?? "Attach Subject Syllabus PDF"}</span>
                      <input
                        type="file"
                        accept=".pdf,.txt,.md"
                        style={{ display: "none" }}
                        onChange={(e) => setSubjectPdfFile(e.target.files?.[0])}
                      />
                    </label>

                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={!subjectName.trim()}
                      onClick={handleAddSubject}
                    >
                      <Plus size={13} />
                      Add Subject
                    </button>
                  </div>

                  {addedSubjects.length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
                      <span className="field-label">Subjects Added ({addedSubjects.length})</span>
                      {addedSubjects.map((sub) => (
                        <div key={sub.localId} className="step-row">
                          <span className="color-dot" style={{ backgroundColor: sub.colorHex }} />
                          <strong style={{ fontSize: 13 }}>{sub.name}</strong>
                          <span style={{ fontSize: 12, color: "var(--text-secondary)", flex: 1 }}>
                            {sub.syllabus}
                          </span>
                          {sub.pdfFile && (
                            <span className="status-tag">
                              <FileText size={10} style={{ marginRight: 3 }} />
                              {sub.pdfFile.name}
                            </span>
                          )}
                          <button
                            type="button"
                            className="rail-icon-btn"
                            onClick={() =>
                              setAddedSubjects((prev) => prev.filter((s) => s.localId !== sub.localId))
                            }
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || (mode === "subject" && addedSubjects.length === 0)}
                  onClick={() => void handleFinishOnboarding()}
                >
                  <Check size={14} />
                  {busy ? "Saving..." : "Done — Enter Workspace"}
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
