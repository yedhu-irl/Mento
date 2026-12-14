import { useState } from "react";
import {
  BookOpen,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  HelpCircle,
  KeyRound,
  Lightbulb,
  PlayCircle,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Youtube,
} from "lucide-react";
import { api } from "../api";
import type {
  DiagnosticQuestion,
  FeynmanResult,
  RoadmapMilestone,
  RoadmapResource,
  RoadmapSubtopic,
  StudyPlanStepDraft,
  Subject,
} from "../types";

interface RoadmapPlanPanelProps {
  subjects: Subject[];
  selectedSubjectId: string | null;
  hasApiKeyOrDemo: boolean;
  onSelectSubject: (subjectId: string) => void;
  onUploadMaterial: (subjectId: string, file: File) => Promise<void>;
  onRefreshWorkspace: () => Promise<void>;
  onOpenProfile: () => void;
}

export function RoadmapPlanPanel({
  subjects,
  selectedSubjectId,
  hasApiKeyOrDemo,
  onSelectSubject,
  onUploadMaterial,
  onRefreshWorkspace,
  onOpenProfile,
}: RoadmapPlanPanelProps) {
  const activeSubject = subjects.find((s) => s.id === selectedSubjectId) ?? subjects[0];

  const [diagActive, setDiagActive] = useState(false);
  const [diagQuestions, setDiagQuestions] = useState<DiagnosticQuestion[]>([]);
  const [diagAnswers, setDiagAnswers] = useState<Record<string, number | "unknown">>({});
  const [editingDraft, setEditingDraft] = useState<StudyPlanStepDraft[] | null>(null);
  const [draftResources, setDraftResources] = useState<Record<string, RoadmapResource[]>>({});
  const [weakTopicsCaptured, setWeakTopicsCaptured] = useState<string[]>([]);
  const [newStepTitle, setNewStepTitle] = useState("");
  const [newStepWindow, setNewStepWindow] = useState("Days 10-12");

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [feynmanMilestoneId, setFeynmanMilestoneId] = useState<string | null>(null);
  const [feynmanText, setFeynmanText] = useState("");
  const [feynmanEval, setFeynmanEval] = useState<FeynmanResult | null>(null);

  if (!activeSubject) {
    return (
      <section className="panel">
        <div className="empty-state">Create a subject first to generate a study plan and roadmap.</div>
      </section>
    );
  }

  async function startAiPlanFlow() {
    setErrorMsg(null);
    setBusy(true);
    try {
      const questions = await api.generateDiagnostic(activeSubject.id);
      setDiagQuestions(questions);
      setDiagAnswers({});
      setDiagActive(true);
      setEditingDraft(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load diagnostic questions.");
    } finally {
      setBusy(false);
    }
  }

  async function finishDiagnostic(skipped: boolean) {
    setErrorMsg(null);
    setBusy(true);
    try {
      const weakTopics: string[] = [];
      const strongTopics: string[] = [];
      if (!skipped) {
        for (const q of diagQuestions) {
          const chosen = diagAnswers[q.id];
          if (chosen === undefined || chosen === "unknown" || chosen !== q.correct_index) {
            weakTopics.push(q.topic);
          } else {
            strongTopics.push(q.topic);
          }
        }
        await api.submitDiagnostic(
          activeSubject.id,
          Array.from(new Set(weakTopics)),
          Array.from(new Set(strongTopics))
        );
      }
      const uniqueWeak = Array.from(new Set(weakTopics));
      const { draft, stepsWithResources } = await api.generatePlanDraft(
        activeSubject.id,
        uniqueWeak,
        skipped
      );
      const resMap: Record<string, RoadmapResource[]> = {};
      draft.forEach((d, idx) => {
        resMap[d.topic] = stepsWithResources[idx]?.resources ?? [];
      });
      setWeakTopicsCaptured(uniqueWeak);
      setDraftResources(resMap);
      setDiagActive(false);
      setEditingDraft(draft);
      await onRefreshWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not generate study plan.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmPlanToRoadmap() {
    if (!editingDraft) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const steps = editingDraft.map((s) => ({
        phase_label: s.phase_label,
        title: s.title,
        topic: s.topic,
        target_window: s.target_window,
        priority: s.priority,
        why_needed: s.why_needed,
        subtopics: s.subtopics,
        resources: draftResources[s.topic] ?? [
          {
            title: `YouTube Walkthrough: ${s.topic}`,
            kind: "youtube" as const,
            url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${activeSubject.name} ${s.topic}`)}`,
            note: "Video walkthrough",
          },
        ],
      }));
      await api.saveRoadmap(activeSubject.id, weakTopicsCaptured, steps);
      setEditingDraft(null);
      await onRefreshWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save roadmap.");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleSubtopic(milestone: RoadmapMilestone, subIdx: number) {
    const updated: RoadmapSubtopic[] = milestone.subtopics.map((st, idx) =>
      idx === subIdx ? { ...st, done: !st.done } : st
    );
    await api.updateMilestone(milestone.id, { subtopics: updated });
    await onRefreshWorkspace();
  }

  async function handleToggleDone(milestone: RoadmapMilestone) {
    await api.updateMilestone(milestone.id, { done: !milestone.done });
    await onRefreshWorkspace();
  }

  async function handleCheckFeynman(milestone: RoadmapMilestone) {
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await api.evaluateFeynman({
        subject_id: activeSubject.id,
        concept_tag: milestone.topic,
        feynman_prompt: `Explain ${milestone.topic} simply in plain language.`,
        student_explanation: feynmanText,
      });
      setFeynmanEval(res);
      if (res.passed) {
        await api.updateMilestone(milestone.id, { feynman_verified: true, done: true });
        await onRefreshWorkspace();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Feynman check failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section className="panel" aria-label="Subject study plan and resources">
        <div className="panel-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="color-dot" style={{ backgroundColor: activeSubject.color_hex }} />
            <h2 className="panel-title">{activeSubject.name} — Study Plan &amp; Roadmap</h2>
          </div>

          <div className="header-actions">
            <select
              aria-label="Select subject for roadmap"
              className="select"
              value={activeSubject.id}
              onChange={(e) => {
                setDiagActive(false);
                setEditingDraft(null);
                setFeynmanMilestoneId(null);
                onSelectSubject(e.target.value);
              }}
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <label className="btn btn-sm" style={{ cursor: "pointer" }}>
              <Upload size={13} />
              <span>Upload Notes / PDF</span>
              <input
                type="file"
                accept=".pdf,.txt,.md"
                style={{ display: "none" }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void onUploadMaterial(activeSubject.id, f);
                }}
              />
            </label>

            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={busy}
              onClick={() => void startAiPlanFlow()}
            >
              <Sparkles size={13} />
              {busy ? "Working..." : "AI Study Plan"}
            </button>
          </div>
        </div>

        <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {!hasApiKeyOrDemo && (
            <div className="banner banner-notice" style={{ marginBottom: 0 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <KeyRound size={14} />
                Add your personal Gemini API key in Profile to generate diagnostics and detailed roadmaps.
              </span>
              <button type="button" className="btn btn-sm btn-primary" onClick={onOpenProfile}>
                Open Profile
              </button>
            </div>
          )}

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

          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
            <span style={{ fontSize: 12.5, color: "var(--text-secondary)", marginRight: 4 }}>
              RAG Resources:
            </span>
            {activeSubject.materials.length === 0 ? (
              <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                No PDFs uploaded yet—upload notes or click AI Study Plan directly.
              </span>
            ) : (
              activeSubject.materials.map((m) => (
                <span key={m.id} className="topic-pill">
                  <FileText size={11} />
                  <span>{m.filename}</span>
                  <span className="mono-num" style={{ color: "var(--text-muted)" }}>
                    {m.chunk_count}c
                  </span>
                </span>
              ))
            )}
          </div>

          {diagActive && (
            <div className="feedback-box" style={{ gap: 14 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                <div>
                  <strong style={{ fontSize: 14 }}>
                    Prerequisite &amp; Chapter Foundation Check ({diagQuestions.length} Questions · {activeSubject.name})
                  </strong>
                  <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                    Probes prerequisite foundations plus syllabus chapters so your roadmap targets real weak spots (syncs heatmap).
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={busy}
                  onClick={() => void finishDiagnostic(true)}
                >
                  Skip to Plan
                </button>
              </div>

              {diagQuestions.map((q, idx) => (
                <div key={q.id} className="hint-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                    <span className="status-tag">
                      {q.category === "prerequisite" ? "Prerequisite Check" : "Chapter Concept"} · {q.topic}
                    </span>
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 500 }}>
                    <span className="mono-num" style={{ color: "var(--text-muted)", marginRight: 6 }}>
                      Q{idx + 1}.
                    </span>
                    {q.question}
                  </div>
                  {q.why_it_matters && (
                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{q.why_it_matters}</div>
                  )}
                  <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                    {q.options.map((opt, optIdx) => {
                      const selected = diagAnswers[q.id] === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          className={`mcq-option ${selected ? "is-selected" : ""}`}
                          onClick={() =>
                            setDiagAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                          }
                        >
                          <span className="mono-num" style={{ color: "var(--text-muted)" }}>
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      className={`mcq-option ${diagAnswers[q.id] === "unknown" ? "is-selected" : ""}`}
                      onClick={() =>
                        setDiagAnswers((prev) => ({ ...prev, [q.id]: "unknown" }))
                      }
                    >
                      <HelpCircle size={13} color="var(--accent-amber)" />
                      <span>I don&apos;t know this yet</span>
                    </button>
                  </div>
                </div>
              ))}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={busy}
                  onClick={() => void finishDiagnostic(true)}
                >
                  Skip Diagnostic
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => void finishDiagnostic(false)}
                >
                  <Sparkles size={14} />
                  {busy ? "Building Plan..." : "Generate Personalized Study Plan"}
                </button>
              </div>
            </div>
          )}

          {editingDraft && (
            <div className="feedback-box" style={{ gap: 12 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                <div>
                  <strong style={{ fontSize: 14 }}>Review &amp; Edit Study Plan Draft</strong>
                  <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                    Tweak any step or pace before saving your interactive roadmap.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || editingDraft.length === 0}
                  onClick={() => void confirmPlanToRoadmap()}
                >
                  <Check size={14} />
                  {busy ? "Saving..." : "Done Plan — Build Roadmap"}
                </button>
              </div>

              {editingDraft.map((step) => (
                <div key={step.id} className="step-row" style={{ flexWrap: "wrap", alignItems: "flex-start" }}>
                  <div style={{ flex: "2 1 260px", display: "flex", flexDirection: "column", gap: 4 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span className="status-tag">{step.phase_label}</span>
                      {(step.priority === "weak_spot" || step.priority === "foundation_gap") && (
                        <span className="intensity-badge is-low-energy">
                          {step.priority === "foundation_gap" ? "Foundation Gap" : "Weak Spot"}
                        </span>
                      )}
                    </div>
                    <input
                      className="input input-sm"
                      value={step.title}
                      onChange={(e) =>
                        setEditingDraft((prev) =>
                          prev?.map((s) => (s.id === step.id ? { ...s, title: e.target.value } : s)) ?? null
                        )
                      }
                    />
                    {step.subtopics.length > 0 && (
                      <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                        Subtopics: {step.subtopics.map((st) => st.title).join(" · ")}
                      </span>
                    )}
                  </div>
                  <input
                    className="input input-sm mono-num"
                    style={{ width: 110 }}
                    value={step.target_window}
                    onChange={(e) =>
                      setEditingDraft((prev) =>
                        prev?.map((s) =>
                          s.id === step.id ? { ...s, target_window: e.target.value } : s
                        ) ?? null
                      )
                    }
                  />
                  <button
                    type="button"
                    className="rail-icon-btn"
                    onClick={() =>
                      setEditingDraft((prev) => prev?.filter((s) => s.id !== step.id) ?? null)
                    }
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input
                  className="input input-sm"
                  style={{ flex: 1, minWidth: 180 }}
                  placeholder="Add another milestone..."
                  value={newStepTitle}
                  onChange={(e) => setNewStepTitle(e.target.value)}
                />
                <input
                  className="input input-sm mono-num"
                  style={{ width: 110 }}
                  value={newStepWindow}
                  onChange={(e) => setNewStepWindow(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!newStepTitle.trim()}
                  onClick={() => {
                    setEditingDraft((prev) => [
                      ...(prev ?? []),
                      {
                        id: `custom_${Date.now()}`,
                        phase_label: "Phase 2 · Core Chapter Mastery",
                        title: newStepTitle.trim(),
                        topic: newStepTitle.trim(),
                        target_window: newStepWindow.trim() || "Flexible",
                        priority: "core",
                        why_needed: "Custom student milestone.",
                        subtopics: [{ title: `Review core examples for ${newStepTitle.trim()}`, done: false }],
                      },
                    ]);
                    setNewStepTitle("");
                  }}
                >
                  <Plus size={13} />
                  Add Step
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="panel" aria-label="Interactive subject roadmap">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              {activeSubject.name} Detailed Learning Roadmap
            </h2>
            {activeSubject.diagnostic_weak_topics.length > 0 && (
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                Foundation gaps prioritized: {activeSubject.diagnostic_weak_topics.join(", ")}
              </div>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span className="mono-num" style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {activeSubject.roadmap.filter((r) => r.done).length}/{activeSubject.roadmap.length} milestones
            </span>
          </div>
        </div>

        {activeSubject.roadmap.length === 0 ? (
          <div className="empty-state">
            <p style={{ margin: 0, fontWeight: 500, color: "var(--text-primary)" }}>
              No roadmap generated for {activeSubject.name} yet
            </p>
            <p style={{ margin: 0, fontSize: 13 }}>
              Upload notes/PDF or click <strong>AI Study Plan</strong> to run the prerequisite check and build a detailed phase-by-phase roadmap.
            </p>
          </div>
        ) : (
          <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {Array.from(
              activeSubject.roadmap.reduce((acc, m) => {
                const key = m.phase_label || "Phase 1";
                const list = acc.get(key) ?? [];
                list.push(m);
                acc.set(key, list);
                return acc;
              }, new Map<string, RoadmapMilestone[]>())
            ).map(([phaseName, phaseMilestones]) => {
              const phaseDone = phaseMilestones.filter((m) => m.done).length;
              const phasePct = Math.round((phaseDone / phaseMilestones.length) * 100);
              return (
                <div key={phaseName} className="roadmap-phase-group">
                  <div className="roadmap-phase-header">
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <strong style={{ fontSize: 13.5 }}>{phaseName}</strong>
                      <span className="status-tag mono-num">
                        {phaseDone}/{phaseMilestones.length} done
                      </span>
                    </div>
                    <div style={{ width: 120 }} className="mastery-track" aria-hidden="true">
                      <div
                        className="mastery-fill"
                        style={{ width: `${phasePct}%`, backgroundColor: activeSubject.color_hex }}
                      />
                    </div>
                  </div>

                  <div className="roadmap-timeline">
                    {phaseMilestones.map((milestone) => {
                      const isFeynmanOpen = feynmanMilestoneId === milestone.id;
                      const isGap = milestone.priority === "weak_spot" || milestone.priority === "foundation_gap";
                      return (
                        <div
                          key={milestone.id}
                          className={`roadmap-node ${milestone.done ? "is-done" : ""} ${isGap ? "is-gap" : ""}`}
                        >
                          <span className="roadmap-node-dot" aria-hidden="true" />
                          <div className="subject-row-top">
                            <div className="subject-title-group" style={{ flexWrap: "wrap" }}>
                              {milestone.done ? (
                                <CheckCircle2 size={16} color="var(--accent-green)" />
                              ) : (
                                <BookOpen size={15} color="var(--text-muted)" />
                              )}
                              <span
                                className="subject-name"
                                style={{
                                  textDecoration: milestone.done ? "line-through" : "none",
                                  color: milestone.done ? "var(--text-muted)" : "var(--text-primary)",
                                }}
                              >
                                {milestone.title}
                              </span>
                              <span className="status-tag mono-num">{milestone.target_window}</span>
                              {isGap && (
                                <span className="intensity-badge is-low-energy">
                                  {milestone.priority === "foundation_gap" ? "Foundation Repair" : "Weak Spot"}
                                </span>
                              )}
                              {milestone.feynman_verified && (
                                <span className="status-tag" style={{ color: "var(--accent-green)" }}>
                                  Feynman Verified
                                </span>
                              )}
                            </div>

                            <div className="header-actions" style={{ gap: 6 }}>
                              <button
                                type="button"
                                className={`btn btn-sm ${milestone.done ? "" : "btn-primary"}`}
                                onClick={() => void handleToggleDone(milestone)}
                              >
                                <Check size={12} />
                                {milestone.done ? "Completed" : "Mark Done"}
                              </button>

                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => {
                                  setFeynmanMilestoneId(isFeynmanOpen ? null : milestone.id);
                                  setFeynmanText("");
                                  setFeynmanEval(null);
                                }}
                              >
                                <Lightbulb size={12} />
                                Verify with Feynman
                              </button>
                            </div>
                          </div>

                          {milestone.why_needed && (
                            <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)" }}>
                              {milestone.why_needed}
                            </p>
                          )}

                          {milestone.subtopics.length > 0 && (
                            <div className="subtopic-checklist">
                              {milestone.subtopics.map((st, sIdx) => (
                                <label key={sIdx} className="subtopic-check-item">
                                  <input
                                    type="checkbox"
                                    checked={st.done}
                                    onChange={() => void handleToggleSubtopic(milestone, sIdx)}
                                  />
                                  <span
                                    style={{
                                      textDecoration: st.done ? "line-through" : "none",
                                      color: st.done ? "var(--text-muted)" : "var(--text-primary)",
                                    }}
                                  >
                                    {st.title}
                                  </span>
                                </label>
                              ))}
                            </div>
                          )}

                          <div className="topic-chips">
                            {milestone.resources.map((res, rIdx) => (
                              <a
                                key={rIdx}
                                href={res.url}
                                target="_blank"
                                rel="noreferrer"
                                className="resource-link-pill"
                                title={res.note || res.title}
                              >
                                {res.kind === "youtube" ? (
                                  <Youtube size={12} color="#dc2626" />
                                ) : res.kind === "exercise" ? (
                                  <PlayCircle size={12} color="var(--accent-green)" />
                                ) : (
                                  <ExternalLink size={11} />
                                )}
                                <span>{res.title}</span>
                              </a>
                            ))}
                          </div>

                          {isFeynmanOpen && (
                            <div className="feedback-box" style={{ marginTop: 4 }}>
                              <strong style={{ fontSize: 13 }}>
                                Feynman Check: Explain &ldquo;{milestone.topic}&rdquo; in plain language
                              </strong>
                              <textarea
                                rows={2}
                                className="textarea"
                                placeholder="Teach this concept simply as if explaining to a beginner..."
                                value={feynmanText}
                                onChange={(e) => setFeynmanText(e.target.value)}
                              />
                              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  onClick={() => setFeynmanMilestoneId(null)}
                                >
                                  Close
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-primary"
                                  disabled={busy || feynmanText.trim().length < 3}
                                  onClick={() => void handleCheckFeynman(milestone)}
                                >
                                  {busy ? "Checking..." : "Verify & Mark Mastered"}
                                </button>
                              </div>

                              {feynmanEval && (
                                <div className="hint-card">
                                  <span
                                    className="mono-num"
                                    style={{
                                      fontWeight: 600,
                                      fontSize: 12,
                                      color: feynmanEval.passed ? "var(--accent-green)" : "#92400e",
                                    }}
                                  >
                                    {feynmanEval.passed
                                      ? `Milestone Mastered · Clarity ${feynmanEval.clarity_score}/5 (+heatmap boost)`
                                      : `Keep Refining · Clarity ${feynmanEval.clarity_score}/5`}
                                  </span>
                                  {feynmanEval.detected_gaps.length > 0 && (
                                    <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--danger)" }}>
                                      {feynmanEval.detected_gaps.join(" ")}
                                    </p>
                                  )}
                                  <p style={{ margin: "4px 0 0", fontSize: 13 }}>
                                    {feynmanEval.follow_up_question}
                                  </p>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
