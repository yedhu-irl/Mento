import { useState } from "react";
import { Bell, Calendar, Check, Compass, FileText, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import type { PracticeCadence, PracticeFrequency, Subject } from "../types";

const SUBJECT_PALETTE = [
  "#2563EB",
  "#0D9488",
  "#7C3AED",
  "#EA580C",
  "#16A34A",
  "#E11D48",
  "#0284C7",
  "#CA8A04",
];

interface SubjectManagerProps {
  subjects: Subject[];
  onCreateSubject: (payload: {
    name: string;
    color_hex: string;
    exam_date: string | null;
    cadence: PracticeCadence;
    graph_enabled: boolean;
    initial_topics: string[];
  }) => void;
  onUpdateSubject: (
    subjectId: string,
    payload: {
      name: string;
      color_hex: string;
      exam_date: string | null;
      cadence: PracticeCadence;
      graph_enabled: boolean;
    }
  ) => void;
  onDeleteSubject: (subjectId: string) => void;
  onAddTopic: (subjectId: string, name: string) => void;
  onUploadMaterial: (subjectId: string, file: File) => void;
  onUpdateCadence: (subjectId: string, cadence: PracticeCadence) => void;
  onToggleGraph: (subjectId: string) => void;
  onFilterSubject: (subjectId: string) => void;
  onOpenRoadmap: (subjectId: string) => void;
}

function formatExamCountdown(examDate: string | null): string | null {
  if (!examDate) return null;
  const today = new Date("2026-12-14T00:00:00");
  const target = new Date(`${examDate}T00:00:00`);
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return `Exam ${Math.abs(diffDays)}d ago`;
  if (diffDays === 0) return "Exam today";
  return `${diffDays}d to exam`;
}

export function SubjectManager({
  subjects,
  onCreateSubject,
  onUpdateSubject,
  onDeleteSubject,
  onAddTopic,
  onUploadMaterial,
  onUpdateCadence,
  onToggleGraph,
  onFilterSubject,
  onOpenRoadmap,
}: SubjectManagerProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [colorHex, setColorHex] = useState(SUBJECT_PALETTE[0]);
  const [examDate, setExamDate] = useState("");
  const [frequency, setFrequency] = useState<PracticeFrequency>("daily");
  const [questionsCount, setQuestionsCount] = useState(2);
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [reminderTime, setReminderTime] = useState("19:30");
  const [graphEnabled, setGraphEnabled] = useState(true);
  const [topicsInput, setTopicsInput] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState(SUBJECT_PALETTE[0]);
  const [editExamDate, setEditExamDate] = useState("");
  const [editCadence, setEditCadence] = useState<PracticeCadence>({
    frequency: "daily",
    questions_count: 2,
    reminder_enabled: true,
    reminder_time: "19:30",
  });
  const [editGraphEnabled, setEditGraphEnabled] = useState(true);

  const [topicDrafts, setTopicDrafts] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  function handleCreateSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setFormError("Enter a subject name.");
      return;
    }
    setFormError(null);
    const initialTopics = topicsInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    onCreateSubject({
      name: name.trim(),
      color_hex: colorHex,
      exam_date: examDate || null,
      cadence: {
        frequency,
        questions_count: questionsCount,
        reminder_enabled: reminderEnabled,
        reminder_time: reminderTime,
      },
      graph_enabled: graphEnabled,
      initial_topics: initialTopics,
    });
    setName("");
    setExamDate("");
    setTopicsInput("");
    setShowCreate(false);
  }

  function startEdit(subject: Subject) {
    setEditingId(subject.id);
    setEditName(subject.name);
    setEditColor(subject.color_hex);
    setEditExamDate(subject.exam_date ?? "");
    setEditCadence(subject.cadence);
    setEditGraphEnabled(subject.graph_enabled);
    setConfirmDeleteId(null);
  }

  function handleSaveEdit(subjectId: string) {
    if (!editName.trim()) return;
    onUpdateSubject(subjectId, {
      name: editName.trim(),
      color_hex: editColor,
      exam_date: editExamDate || null,
      cadence: editCadence,
      graph_enabled: editGraphEnabled,
    });
    setEditingId(null);
  }

  function handleAddTopicSubmit(subjectId: string, event: React.FormEvent) {
    event.preventDefault();
    const draft = (topicDrafts[subjectId] ?? "").trim();
    if (!draft) return;
    onAddTopic(subjectId, draft);
    setTopicDrafts((prev) => ({ ...prev, [subjectId]: "" }));
  }

  return (
    <section className="panel" aria-label="Subjects and topic mastery">
      <div className="panel-header">
        <h2 className="panel-title">Subjects &amp; Mastery</h2>
        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={() => setShowCreate((open) => !open)}
        >
          {showCreate ? <X size={14} /> : <Plus size={14} />}
          {showCreate ? "Close" : "New Subject"}
        </button>
      </div>

      {showCreate && (
        <form className="inline-drawer" onSubmit={handleCreateSubmit}>
          <div className="form-grid">
            <div className="field-group">
              <label className="field-label" htmlFor="new-subject-name">
                Subject name
              </label>
              <input
                id="new-subject-name"
                className="input input-sm"
                placeholder="e.g. Linear Algebra"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="new-subject-cadence">
                Practice Cadence &amp; Questions
              </label>
              <div style={{ display: "flex", gap: 6 }}>
                <select
                  id="new-subject-cadence"
                  className="select input-sm"
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as PracticeFrequency)}
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={10}
                  className="input input-sm mono-num"
                  style={{ width: 64 }}
                  value={questionsCount}
                  onChange={(e) => setQuestionsCount(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                />
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="new-subject-reminder">
                Reminder time
              </label>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <input
                  id="new-subject-reminder"
                  type="time"
                  className="input input-sm"
                  style={{ flex: 1 }}
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                />
                <button
                  type="button"
                  className={`btn btn-sm ${reminderEnabled ? "btn-primary" : ""}`}
                  onClick={() => setReminderEnabled((v) => !v)}
                >
                  {reminderEnabled ? "On" : "Off"}
                </button>
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="new-subject-topics">
                Starter topics (comma-separated)
              </label>
              <input
                id="new-subject-topics"
                className="input input-sm"
                placeholder="Eigenvalues, Orthogonality"
                value={topicsInput}
                onChange={(e) => setTopicsInput(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <div className="field-group">
              <span className="field-label">Theme color</span>
              <div className="color-swatches">
                {SUBJECT_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Select color ${hex}`}
                    className={`swatch-btn ${colorHex === hex ? "is-selected" : ""}`}
                    style={{ backgroundColor: hex }}
                    onClick={() => setColorHex(hex)}
                  />
                ))}
              </div>
            </div>

            <button
              type="button"
              className={`btn btn-sm ${graphEnabled ? "btn-primary" : ""}`}
              onClick={() => setGraphEnabled((v) => !v)}
            >
              {graphEnabled ? "Subject Heatmap: Enabled" : "Subject Heatmap: Hidden"}
            </button>
          </div>

          {formError && (
            <div className="banner banner-error" style={{ marginBottom: 0 }}>
              <span>{formError}</span>
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button type="button" className="btn btn-sm" onClick={() => setShowCreate(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-sm btn-primary">
              Create Subject
            </button>
          </div>
        </form>
      )}

      {subjects.length === 0 ? (
        <div className="empty-state">
          <p style={{ margin: 0, fontWeight: 500, color: "var(--text-primary)" }}>
            No subjects added yet
          </p>
          <p style={{ margin: 0, fontSize: 13 }}>
            Create your first subject to start tracking mastery and heatmaps.
          </p>
        </div>
      ) : (
        <div className="subject-list">
          {subjects.map((subject) => {
            const isEditing = editingId === subject.id;
            const countdown = formatExamCountdown(subject.exam_date);

            return (
              <div key={subject.id} className="subject-row">
                {isEditing ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <div className="form-grid">
                      <input
                        className="input input-sm"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                      />
                      <select
                        className="select input-sm"
                        value={editCadence.frequency}
                        onChange={(e) =>
                          setEditCadence((c) => ({ ...c, frequency: e.target.value as PracticeFrequency }))
                        }
                      >
                        <option value="daily">Daily</option>
                        <option value="weekly">Weekly</option>
                        <option value="monthly">Monthly</option>
                      </select>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        className="input input-sm mono-num"
                        value={editCadence.questions_count}
                        onChange={(e) =>
                          setEditCadence((c) => ({
                            ...c,
                            questions_count: Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                          }))
                        }
                      />
                      <input
                        type="time"
                        className="input input-sm"
                        value={editCadence.reminder_time}
                        onChange={(e) =>
                          setEditCadence((c) => ({ ...c, reminder_time: e.target.value }))
                        }
                      />
                    </div>
                    <div className="color-swatches">
                      {SUBJECT_PALETTE.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          className={`swatch-btn ${editColor === hex ? "is-selected" : ""}`}
                          style={{ backgroundColor: hex }}
                          onClick={() => setEditColor(hex)}
                        />
                      ))}
                    </div>
                    <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                      <button type="button" className="btn btn-sm" onClick={() => setEditingId(null)}>
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => handleSaveEdit(subject.id)}
                      >
                        <Check size={13} />
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="subject-row-top">
                      <div className="subject-title-group">
                        <span className="color-dot" style={{ backgroundColor: subject.color_hex }} />
                        <button
                          type="button"
                          onClick={() => onFilterSubject(subject.id)}
                          style={{
                            border: "none",
                            background: "transparent",
                            padding: 0,
                            cursor: "pointer",
                            textAlign: "left",
                          }}
                          className="subject-name"
                          title="Filter heatmap to this subject"
                        >
                          {subject.name}
                        </button>
                        <span className="mono-num" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                          {subject.mastery_avg}%
                        </span>
                      </div>

                      <div className="header-actions" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => onOpenRoadmap(subject.id)}
                          title="Open AI Study Plan & Roadmap"
                        >
                          <Compass size={12} />
                          {subject.roadmap.length > 0 ? "Roadmap" : "AI Plan"}
                        </button>

                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            onUpdateCadence(subject.id, {
                              ...subject.cadence,
                              reminder_enabled: !subject.cadence.reminder_enabled,
                            })
                          }
                          title="Toggle daily/weekly reminder"
                        >
                          <Bell size={12} />
                          <span className="tabular-nums">
                            {subject.cadence.questions_count}/
                            {subject.cadence.frequency === "monthly"
                              ? "mo"
                              : subject.cadence.frequency === "weekly"
                              ? "wk"
                              : "day"}{" "}
                            · {subject.cadence.reminder_enabled ? subject.cadence.reminder_time : "Off"}
                          </span>
                        </button>

                        <button
                          type="button"
                          className={`btn btn-sm ${subject.graph_enabled ? "" : "btn-danger"}`}
                          onClick={() => onToggleGraph(subject.id)}
                        >
                          {subject.graph_enabled ? "Graph On" : "Graph Off"}
                        </button>

                        <label className="btn btn-sm" style={{ cursor: "pointer" }} title="Upload subject PDF or notes into RAG">
                          <Upload size={12} />
                          <span>Notes</span>
                          <input
                            type="file"
                            accept=".pdf,.txt,.md"
                            style={{ display: "none" }}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) onUploadMaterial(subject.id, file);
                            }}
                          />
                        </label>

                        <button
                          type="button"
                          className="rail-icon-btn"
                          aria-label={`Edit ${subject.name}`}
                          onClick={() => startEdit(subject)}
                        >
                          <Pencil size={13} />
                        </button>

                        {confirmDeleteId === subject.id ? (
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            onClick={() => onDeleteSubject(subject.id)}
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="rail-icon-btn"
                            aria-label={`Delete ${subject.name}`}
                            onClick={() => setConfirmDeleteId(subject.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mastery-track" aria-hidden="true">
                      <div
                        className="mastery-fill"
                        style={{
                          width: `${subject.mastery_avg}%`,
                          backgroundColor: subject.color_hex,
                        }}
                      />
                    </div>

                    <div className="subject-meta">
                      <span className="tabular-nums">{subject.topic_count} topics</span>
                      <span className="tabular-nums">
                        <FileText size={11} style={{ verticalAlign: "-1px", marginRight: 3 }} />
                        {subject.materials.length} RAG doc{subject.materials.length === 1 ? "" : "s"}
                      </span>
                      <span className="tabular-nums">
                        {subject.roadmap.length > 0
                          ? `Roadmap ${subject.roadmap.filter((r) => r.done).length}/${subject.roadmap.length}`
                          : "No AI plan yet"}
                      </span>
                      {countdown && (
                        <span className="tabular-nums" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <Calendar size={11} />
                          {countdown}
                        </span>
                      )}
                    </div>

                    {(subject.topics.length > 0 || subject.materials.length > 0) && (
                      <div className="topic-chips">
                        {subject.topics.map((topic) => (
                          <span key={topic.id} className="topic-pill">
                            <span>{topic.name}</span>
                            <span className="mono-num" style={{ color: "var(--text-muted)" }}>
                              {topic.mastery_score}%
                            </span>
                          </span>
                        ))}
                        {subject.materials.map((mat) => (
                          <span key={mat.id} className="topic-pill" title={mat.excerpt}>
                            <FileText size={11} />
                            <span>{mat.filename}</span>
                            <span className="mono-num" style={{ color: "var(--text-muted)" }}>
                              {mat.chunk_count}c
                            </span>
                          </span>
                        ))}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => handleAddTopicSubmit(subject.id, e)}
                      style={{ display: "flex", gap: 6, marginTop: 2 }}
                    >
                      <input
                        className="input input-sm"
                        style={{ flex: 1 }}
                        placeholder={`Add topic to ${subject.name}...`}
                        value={topicDrafts[subject.id] ?? ""}
                        onChange={(e) =>
                          setTopicDrafts((prev) => ({ ...prev, [subject.id]: e.target.value }))
                        }
                      />
                      <button type="submit" className="btn btn-sm">
                        Add Topic
                      </button>
                    </form>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
