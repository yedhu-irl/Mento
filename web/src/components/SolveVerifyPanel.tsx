import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  FileText,
  KeyRound,
  Lightbulb,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from "lucide-react";
import { api } from "../api";
import type {
  DailyProblem,
  ErrorNotebookItem,
  FeynmanResult,
  PracticeDifficulty,
  PracticeFrequency,
  Profile,
  Subject,
  Submission,
} from "../types";
import { KatexBlock, RichMathText } from "./KatexBlock";

interface SolveVerifyPanelProps {
  profile: Profile;
  hasApiKeyOrDemo: boolean;
  subjects: Subject[];
  selectedSubjectId: string | null;
  errors: ErrorNotebookItem[];
  compactOverview?: boolean;
  onRefreshAfterGrade: () => Promise<void>;
  onReviewError: (errorId: string, recalled: boolean) => Promise<void>;
  onConfigurePractice: (payload: {
    practice_enabled: boolean;
    practice_frequency: PracticeFrequency;
    practice_questions_count: number;
    practice_difficulty: PracticeDifficulty;
    daily_reminder_time?: string | null;
  }) => Promise<void>;
  onOpenProfile: () => void;
  onOpenFullStudio?: () => void;
}

export function SolveVerifyPanel({
  profile,
  hasApiKeyOrDemo,
  subjects,
  selectedSubjectId,
  errors,
  compactOverview = false,
  onRefreshAfterGrade,
  onReviewError,
  onConfigurePractice,
  onOpenProfile,
  onOpenFullStudio,
}: SolveVerifyPanelProps) {
  const [subjectId, setSubjectId] = useState<string>(
    selectedSubjectId ?? subjects[0]?.id ?? ""
  );
  const [lowEnergy, setLowEnergy] = useState(false);

  const activeSubject = subjects.find((s) => s.id === subjectId) ?? subjects[0];
  const [problem, setProblem] = useState<DailyProblem | null>(null);
  const [loadingProblem, setLoadingProblem] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [cfgOpen, setCfgOpen] = useState(false);
  const [cfgFreq, setCfgFreq] = useState<PracticeFrequency>(profile.practice_frequency);
  const [cfgCount, setCfgCount] = useState<number>(profile.practice_questions_count || 2);
  const [cfgDiff, setCfgDiff] = useState<PracticeDifficulty>(profile.practice_difficulty || "adaptive");
  const [cfgReminder, setCfgReminder] = useState<string>(
    profile.daily_reminder_time ? profile.daily_reminder_time.slice(0, 5) : "19:30"
  );
  const [cfgSaving, setCfgSaving] = useState(false);

  const [capturedImageUrl, setCapturedImageUrl] = useState<string | null>(null);
  const [webcamActive, setWebcamActive] = useState(false);
  const [webcamNotice, setWebcamNotice] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [showVerifyGate, setShowVerifyGate] = useState(false);
  const [ocrRawLatex, setOcrRawLatex] = useState("");
  const [editableLatex, setEditableLatex] = useState("");
  const [busy, setBusy] = useState(false);
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [unlockedHints, setUnlockedHints] = useState<Record<number, string>>({});

  const [feynmanInput, setFeynmanInput] = useState("");
  const [feynmanResult, setFeynmanResult] = useState<FeynmanResult | null>(null);
  const [dueOnly, setDueOnly] = useState(false);

  useEffect(() => {
    if (selectedSubjectId && subjects.some((s) => s.id === selectedSubjectId)) {
      setSubjectId(selectedSubjectId);
    } else if (!subjectId && subjects.length > 0) {
      setSubjectId(subjects[0].id);
    }
  }, [selectedSubjectId, subjects, subjectId]);

  const loadProblem = useCallback(async () => {
    if (!activeSubject || !profile.practice_enabled || !hasApiKeyOrDemo) {
      setProblem(null);
      return;
    }
    setLoadingProblem(true);
    setErrorMsg(null);
    setCapturedImageUrl(null);
    setShowVerifyGate(false);
    setOcrRawLatex("");
    setEditableLatex("");
    setSubmission(null);
    setUnlockedHints({});
    setFeynmanInput("");
    setFeynmanResult(null);
    try {
      const p = await api.getDailyProblem(activeSubject, lowEnergy, profile.practice_difficulty);
      setProblem(p);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load problem.");
    } finally {
      setLoadingProblem(false);
    }
  }, [activeSubject?.id, lowEnergy, profile.practice_enabled, profile.practice_difficulty, hasApiKeyOrDemo]);

  async function handleSaveSchedule(e: React.FormEvent) {
    e.preventDefault();
    setCfgSaving(true);
    setErrorMsg(null);
    try {
      await onConfigurePractice({
        practice_enabled: true,
        practice_frequency: cfgFreq,
        practice_questions_count: cfgCount,
        practice_difficulty: cfgDiff,
        daily_reminder_time: cfgReminder ? `${cfgReminder}:00` : null,
      });
      setCfgOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save practice schedule.");
    } finally {
      setCfgSaving(false);
    }
  }

  useEffect(() => {
    void loadProblem();
  }, [loadProblem]);

  function stopWebcam() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setWebcamActive(false);
  }

  async function startWebcam() {
    setWebcamNotice(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setWebcamActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      });
    } catch {
      setWebcamNotice("Camera unavailable in this browser session. Upload a photo or use Sample OCR.");
    }
  }

  async function captureWebcamFrame() {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 400;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setCapturedImageUrl(canvas.toDataURL("image/jpeg"));
    stopWebcam();
    canvas.toBlob((blob) => {
      if (blob) void runOcrUpload(blob);
    }, "image/jpeg");
  }

  async function handleImageUpload(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      setCapturedImageUrl(typeof reader.result === "string" ? reader.result : null);
    };
    reader.readAsDataURL(file);
    await runOcrUpload(file);
  }

  async function runOcrUpload(fileOrBlob: File | Blob) {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await api.extractOcr(fileOrBlob);
      setOcrRawLatex(res.latex);
      setEditableLatex(res.latex);
      setShowVerifyGate(true);
      setSubmission(null);
      setFeynmanResult(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "OCR failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmAndGrade(event: React.FormEvent) {
    event.preventDefault();
    if (!problem || !editableLatex.trim()) return;

    setBusy(true);
    setErrorMsg(null);
    try {
      const result = await api.gradeVerifiedSolution({
        subject_id: problem.subject_id,
        concept_tag: problem.topic_name ?? "General",
        problem_prompt: problem.question_text,
        ocr_raw_latex: ocrRawLatex,
        verified_latex: editableLatex,
      });
      setSubmission(result);
      if (!result.is_correct) {
        setUnlockedHints({ 1: result.feedback.socratic_hint });
      } else {
        setUnlockedHints({});
      }
      await onRefreshAfterGrade();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Grading failed.");
    } finally {
      setBusy(false);
    }
  }

  function handleUnlockHint(level: 2 | 3) {
    if (!submission) return;
    const text =
      level === 2
        ? submission.feedback.socratic_hint
        : submission.feedback.full_solution_latex;
    setUnlockedHints((prev) => ({ ...prev, [level]: text }));
    setSubmission((prev) =>
      prev ? { ...prev, hint_level_used: Math.max(prev.hint_level_used, level) } : prev
    );
  }

  async function handleEvaluateFeynman() {
    if (!problem || feynmanInput.trim().length < 3) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await api.evaluateFeynman({
        subject_id: problem.subject_id,
        concept_tag: problem.topic_name ?? "General",
        feynman_prompt: submission?.feedback.feynman_prompt ?? problem.feynman_prompt,
        student_explanation: feynmanInput,
      });
      setFeynmanResult(res);
      if (res.passed) {
        await onRefreshAfterGrade();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Feynman check failed.");
    } finally {
      setBusy(false);
    }
  }

  const visibleErrors = dueOnly
    ? errors.filter((e) => !e.resolved && e.next_review_date <= "2026-12-14")
    : errors;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section className="panel" aria-label="Daily problem and verification">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              {compactOverview
                ? "Scheduled Adaptive Practice"
                : "Practice Queue, OCR LaTeX Verify & Feynman Tutor"}
            </h2>
            <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
              {profile.practice_enabled
                ? `${profile.practice_frequency.toUpperCase()} · ${profile.practice_questions_count} question(s) · ${profile.practice_difficulty} difficulty`
                : "No practice schedule active yet — set your pace, frequency, and difficulty below."}
            </p>
          </div>
          <div className="header-actions">
            {subjects.length > 0 && (
              <select
                aria-label="Problem subject"
                className="select"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
              >
                {subjects.map((subj) => (
                  <option key={subj.id} value={subj.id}>
                    {subj.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              className={`btn btn-sm ${cfgOpen || !profile.practice_enabled ? "btn-primary" : ""}`}
              onClick={() => setCfgOpen((v) => !v)}
            >
              <SlidersHorizontal size={13} />
              {profile.practice_enabled ? "Edit Schedule" : "Configure Questions"}
            </button>

            {profile.practice_enabled && (
              <>
                <button
                  type="button"
                  aria-pressed={lowEnergy}
                  className={`low-energy-toggle ${lowEnergy ? "is-active" : ""}`}
                  onClick={() => setLowEnergy((prev) => !prev)}
                >
                  <ShieldCheck size={14} />
                  5-Min Low Energy
                </button>

                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={loadingProblem || !hasApiKeyOrDemo}
                  onClick={() => void loadProblem()}
                >
                  <RefreshCw size={13} />
                  New Problem
                </button>
              </>
            )}

            {compactOverview && onOpenFullStudio && (
              <button type="button" className="btn btn-sm" onClick={onOpenFullStudio}>
                Open Full Studio
              </button>
            )}
          </div>
        </div>

        <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {errorMsg && (
            <div className="banner banner-error" style={{ marginBottom: 0 }}>
              <span>{errorMsg}</span>
              {errorMsg.toLowerCase().includes("api key") && (
                <button type="button" className="btn btn-sm" onClick={onOpenProfile}>
                  Add Key in Profile
                </button>
              )}
            </div>
          )}

          {(cfgOpen || !profile.practice_enabled) && (
            <form onSubmit={handleSaveSchedule} className="problem-box" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <strong style={{ fontSize: 13.5 }}>
                  {profile.practice_enabled
                    ? "Update Your Practice Schedule"
                    : "Start Adaptive Practice When Ready"}
                </strong>
                <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                  Questions adapt dynamically to your diagnostic gaps, mastery score, and due SRS topics.
                </p>
              </div>
              <div className="form-grid">
                <div className="field-group">
                  <label className="field-label" htmlFor="sched-freq">
                    Schedule frequency
                  </label>
                  <select
                    id="sched-freq"
                    className="select input-sm"
                    value={cfgFreq}
                    onChange={(e) => setCfgFreq(e.target.value as PracticeFrequency)}
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="sched-count">
                    Questions per session
                  </label>
                  <input
                    id="sched-count"
                    type="number"
                    min={1}
                    max={10}
                    className="input input-sm mono-num"
                    value={cfgCount}
                    onChange={(e) => setCfgCount(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="sched-diff">
                    Difficulty calibration
                  </label>
                  <select
                    id="sched-diff"
                    className="select input-sm"
                    value={cfgDiff}
                    onChange={(e) => setCfgDiff(e.target.value as PracticeDifficulty)}
                  >
                    <option value="adaptive">Adaptive (Matches your grasp)</option>
                    <option value="easy">Foundational / Easy</option>
                    <option value="medium">Intermediate</option>
                    <option value="hard">Challenge / Exam-Level</option>
                  </select>
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="sched-time">
                    Reminder time
                  </label>
                  <input
                    id="sched-time"
                    type="time"
                    className="input input-sm"
                    value={cfgReminder}
                    onChange={(e) => setCfgReminder(e.target.value)}
                  />
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                {profile.practice_enabled && (
                  <button type="button" className="btn btn-sm" onClick={() => setCfgOpen(false)}>
                    Cancel
                  </button>
                )}
                <button type="submit" className="btn btn-sm btn-primary" disabled={cfgSaving}>
                  <Check size={13} />
                  {cfgSaving ? "Saving..." : profile.practice_enabled ? "Save Schedule" : "Activate Question Queue"}
                </button>
              </div>
            </form>
          )}

          {profile.practice_enabled && !hasApiKeyOrDemo && (
            <div className="banner banner-notice" style={{ marginBottom: 0 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <KeyRound size={14} />
                Add your personal Gemini API key in Profile to generate adaptive questions and grade solutions.
              </span>
              <button type="button" className="btn btn-sm btn-primary" onClick={onOpenProfile}>
                Add API Key
              </button>
            </div>
          )}

          {!profile.practice_enabled ? null : !hasApiKeyOrDemo ? null : loadingProblem && !problem ? (
            <div style={{ height: 96 }} />
          ) : problem ? (
            <div className="problem-box">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="color-dot" style={{ backgroundColor: problem.subject_color_hex }} />
                  <span style={{ fontWeight: 600 }}>{problem.subject_name}</span>
                  {problem.topic_name && <span className="status-tag">{problem.topic_name}</span>}
                  {problem.citation && (
                    <span className="status-tag">
                      <FileText size={11} style={{ marginRight: 4 }} />
                      {problem.citation}
                    </span>
                  )}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span className="status-tag mono-num">Difficulty {problem.difficulty}/5</span>
                  <span className="status-tag">{problem.status}</span>
                </div>
              </div>

              <p style={{ margin: "10px 0 6px", fontSize: 14.5, color: "var(--text-primary)", fontWeight: 500 }}>
                <RichMathText text={problem.question_text} />
              </p>

              {problem.question_latex && (
                <div className="latex-preview">
                  <KatexBlock latex={problem.question_latex} />
                </div>
              )}
            </div>
          ) : (
            <div className="empty-state">Create a subject first to fetch daily problems.</div>
          )}

          {profile.practice_enabled && hasApiKeyOrDemo && (
          <>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <label className="btn btn-sm" style={{ cursor: "pointer" }}>
                <Upload size={13} />
                <span>Upload Handwriting Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImageUpload(f);
                  }}
                />
              </label>

              <button
                type="button"
                className="btn btn-sm"
                onClick={webcamActive ? stopWebcam : () => void startWebcam()}
              >
                <Camera size={13} />
                <span>{webcamActive ? "Close Camera" : "Use Camera"}</span>
              </button>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setEditableLatex("3x - 2 = 19 => x = 6");
                  setShowVerifyGate(true);
                }}
              >
                Type / Edit LaTeX
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={busy}
                onClick={() => void runOcrUpload(new Blob(["sample-work"], { type: "image/jpeg" }))}
              >
                <Sparkles size={13} />
                {busy ? "Running OCR..." : "Scan Sample Handwriting (OCR)"}
              </button>
            </div>
          </div>

          {webcamNotice && (
            <div className="banner banner-notice" style={{ marginBottom: 0 }}>
              <span>{webcamNotice}</span>
            </div>
          )}

          {webcamActive && (
            <div className="problem-box" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <video ref={videoRef} autoPlay playsInline style={{ width: "100%", maxHeight: 260, borderRadius: 6, background: "#000" }} />
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="btn btn-sm" onClick={stopWebcam}>
                  Cancel
                </button>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => void captureWebcamFrame()}>
                  Capture &amp; Run OCR
                </button>
              </div>
            </div>
          )}

          {capturedImageUrl && (
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <img
                src={capturedImageUrl}
                alt="Handwritten solution"
                style={{ width: 96, height: 64, objectFit: "cover", borderRadius: 6, border: "1px solid var(--border-hairline)" }}
              />
              <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                Handwriting captured. Verify the extracted LaTeX below before grading.
              </span>
            </div>
          )}

          {(showVerifyGate || editableLatex.length > 0) && (
            <form onSubmit={handleConfirmAndGrade} className="feedback-box">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                <strong style={{ fontSize: 13.5 }}>
                  Verify Extracted LaTeX (Edit if OCR misread anything, then press Yes)
                </strong>
                <span className="status-tag">Human-in-the-loop check</span>
              </div>

              <div className="latex-preview" style={{ marginTop: 0 }}>
                <KatexBlock latex={editableLatex} />
              </div>

              <textarea
                rows={3}
                className="textarea mono-num"
                placeholder="Edit extracted LaTeX or type your steps (one step per line)..."
                value={editableLatex}
                onChange={(e) => setEditableLatex(e.target.value)}
              />

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busy || !problem || !editableLatex.trim()}
                >
                  <Check size={14} />
                  {busy ? "Checking..." : "Yes, Check My Solution"}
                </button>
              </div>
            </form>
          )}

          {submission && (
            <div className="feedback-box">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {submission.is_correct ? (
                    <CheckCircle2 size={18} color="var(--accent-green)" />
                  ) : (
                    <AlertCircle size={18} color="var(--accent-amber)" />
                  )}
                  <strong style={{ fontSize: 14 }}>
                    {submission.is_correct ? "Verified Correct" : "Needs Another Look"}
                  </strong>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span className="status-tag">Verified Input</span>
                  {submission.feedback.mistake_type && (
                    <span className="status-tag">{submission.feedback.mistake_type}</span>
                  )}
                </div>
              </div>

              <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
                {submission.feedback.sympy_note} {submission.feedback.encouragement}
              </p>

              {submission.feedback.transcribed_steps.length > 0 && (
                <div className="steps-list">
                  {submission.feedback.transcribed_steps.map((step, idx) => {
                    const isDivergent = submission.feedback.divergent_step_index === idx;
                    return (
                      <div key={idx} className={`step-row ${isDivergent ? "is-divergent" : ""}`}>
                        <span className="mono-num" style={{ color: "var(--text-muted)" }}>
                          Step {idx + 1}
                        </span>
                        <code className="mono-num" style={{ flex: 1 }}>
                          {step}
                        </code>
                        {isDivergent && (
                          <span className="intensity-badge is-low-energy">Diverges here</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {!submission.is_correct && (
                <div className="hint-ladder">
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 600, fontSize: 13 }}>
                      <Lightbulb size={15} color="var(--accent-amber)" />
                      Progressive Socratic Hint Ladder
                    </span>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={submission.hint_level_used >= 2}
                        onClick={() => handleUnlockHint(2)}
                      >
                        Unlock Hint (2)
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={submission.hint_level_used >= 3}
                        onClick={() => handleUnlockHint(3)}
                      >
                        Show Full Solution (3)
                      </button>
                    </div>
                  </div>

                  {([1, 2, 3] as const).map((lvl) =>
                    unlockedHints[lvl] ? (
                      <div key={lvl} className="hint-card">
                        <span className="mono-num" style={{ fontWeight: 600, fontSize: 12 }}>
                          {lvl === 1 ? "Hint 1 · Nudge" : lvl === 2 ? "Hint 2 · Guidance" : "Level 3 · Full Solution"}
                        </span>
                        {lvl === 3 ? (
                          <div className="latex-preview" style={{ marginTop: 6 }}>
                            <KatexBlock latex={unlockedHints[lvl]} />
                          </div>
                        ) : (
                          <p style={{ margin: "4px 0 0", fontSize: 13 }}>
                            <RichMathText text={unlockedHints[lvl]} />
                          </p>
                        )}
                      </div>
                    ) : null
                  )}
                </div>
              )}

              <div className="hint-ladder">
                <strong style={{ fontSize: 13 }}>Feynman Teach-Back Check</strong>
                <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
                  <RichMathText text={submission.feedback.feynman_prompt} />
                </p>
                <textarea
                  rows={2}
                  className="textarea"
                  placeholder="Explain the core idea simply in your own words..."
                  value={feynmanInput}
                  onChange={(e) => setFeynmanInput(e.target.value)}
                />
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    disabled={busy || feynmanInput.trim().length < 3}
                    onClick={() => void handleEvaluateFeynman()}
                  >
                    {busy ? "Evaluating..." : "Verify Understanding"}
                  </button>
                </div>

                {feynmanResult && (
                  <div className="hint-card">
                    <span
                      className="mono-num"
                      style={{
                        fontWeight: 600,
                        fontSize: 12,
                        color: feynmanResult.passed ? "var(--accent-green)" : "#92400e",
                      }}
                    >
                      {feynmanResult.passed
                        ? `Concept Mastered · Clarity ${feynmanResult.clarity_score}/5`
                        : `Keep Refining · Clarity ${feynmanResult.clarity_score}/5`}
                    </span>
                    {feynmanResult.detected_gaps.length > 0 && (
                      <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--danger)" }}>
                        {feynmanResult.detected_gaps.join(" ")}
                      </p>
                    )}
                    <p style={{ margin: "4px 0 0", fontSize: 13 }}>
                      <RichMathText text={feynmanResult.follow_up_question} />
                    </p>
                    <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
                      Takeaway: <RichMathText text={feynmanResult.refined_takeaway} />
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
          </>
          )}
        </div>
      </section>

      {!compactOverview && (
      <section className="panel" aria-label="Error notebook and spaced repetition">
        <div className="panel-header">
          <h2 className="panel-title">Error Notebook &amp; Spaced Repetition (1 / 3 / 7d)</h2>
          <div className="segmented">
            <button
              type="button"
              className={`segmented-btn ${!dueOnly ? "is-active" : ""}`}
              onClick={() => setDueOnly(false)}
            >
              All ({errors.length})
            </button>
            <button
              type="button"
              className={`segmented-btn ${dueOnly ? "is-active" : ""}`}
              onClick={() => setDueOnly(true)}
            >
              Due Today
            </button>
          </div>
        </div>

        {visibleErrors.length === 0 ? (
          <div className="empty-state">
            <p style={{ margin: 0 }}>No mistakes match this filter.</p>
          </div>
        ) : (
          <div>
            {visibleErrors.map((err) => {
              const stageLabel =
                err.srs_stage === 0
                  ? "1d interval"
                  : err.srs_stage === 1
                  ? "3d interval"
                  : err.srs_stage === 2
                  ? "7d interval"
                  : "Mastered";
              return (
                <div key={err.id} className="activity-row">
                  <div className="activity-left">
                    <span className="color-dot" style={{ backgroundColor: err.subject_color_hex }} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 500, fontSize: 13.5 }}>
                        {err.subject_name} · {err.concept_tag}
                      </div>
                      <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                        {err.summary}
                      </div>
                      <div className="tabular-nums" style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 2 }}>
                        {stageLabel} · Next {err.next_review_date}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span className="status-tag">{err.mistake_type}</span>
                    {!err.resolved && (
                      <>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => void onReviewError(err.id, true)}
                        >
                          <Check size={12} />
                          Recalled
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => void onReviewError(err.id, false)}
                        >
                          <RotateCcw size={12} />
                          1d
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      )}
    </div>
  );
}
