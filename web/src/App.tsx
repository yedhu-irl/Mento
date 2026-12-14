import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Bell,
  BookMarked,
  Camera,
  Compass,
  History,
  LayoutGrid,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { api, getStoredToken, setStoredToken } from "./api";
import { ActivityLedger } from "./components/ActivityLedger";
import { ContributionHeatmap } from "./components/ContributionHeatmap";
import { OnboardingWizard } from "./components/OnboardingWizard";
import { ProfilePanel } from "./components/ProfilePanel";
import { RoadmapPlanPanel } from "./components/RoadmapPlanPanel";
import { SolveVerifyPanel } from "./components/SolveVerifyPanel";
import { SubjectManager } from "./components/SubjectManager";
import type {
  ActivityLogItem,
  ErrorNotebookItem,
  GraphResponse,
  PracticeCadence,
  PracticeDifficulty,
  PracticeFrequency,
  Profile,
  Subject,
} from "./types";

const INITIAL_PROFILE: Profile = {
  id: "",
  name: "Aarav Rao",
  email: "",
  academic_status: "Grade 12 STEM",
  studying_focus: "Calculus, Physics & Organic Chemistry",
  daily_reminder_time: "19:30:00",
  has_api_key: false,
  api_key_masked: null,
  practice_enabled: false,
  practice_frequency: "daily",
  practice_questions_count: 2,
  practice_difficulty: "adaptive",
};

type NavSection = "overview" | "roadmap" | "solve" | "subjects" | "activity" | "journal" | "profile";

function MentoMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#18181B" />
      <rect x="5" y="5" width="5" height="5" rx="1.2" fill="#FFFFFF" />
      <rect x="14" y="5" width="5" height="5" rx="1.2" fill="#4ADE80" />
      <rect x="5" y="14" width="5" height="5" rx="1.2" fill="#A1A1AA" />
      <rect x="14" y="14" width="5" height="5" rx="1.2" fill="#FFFFFF" />
    </svg>
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "M";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function App() {
  const [booting, setBooting] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(!getStoredToken());
  const [section, setSection] = useState<NavSection>("overview");

  const [profile, setProfile] = useState<Profile>(INITIAL_PROFILE);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [graph, setGraph] = useState<GraphResponse | null>(null);
  const [activities, setActivities] = useState<ActivityLogItem[]>([]);
  const [errors, setErrors] = useState<ErrorNotebookItem[]>([]);

  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [days, setDays] = useState<number>(112);

  // Quick study logger
  const [logSubjectId, setLogSubjectId] = useState<string>("");
  const [logTopicId, setLogTopicId] = useState<string>("");
  const [logProblems, setLogProblems] = useState<number>(2);
  const [lowEnergy, setLowEnergy] = useState<boolean>(false);
  const [logBanner, setLogBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const loadWorkspace = useCallback(
    async (subjectFilter: string | null, windowDays: number) => {
      if (!getStoredToken()) return;
      setErrorBanner(null);
      try {
        const [prof, subs, g, acts] = await Promise.all([
          api.me(),
          api.listSubjects(),
          api.getHeatmap(subjectFilter, windowDays),
          api.listActivity(subjectFilter),
        ]);
        const errs = await api.listMistakes(subs);
        setProfile(prof);
        setSubjects(subs);
        setGraph(g);
        setActivities(acts);
        setErrors(errs);
        setLogSubjectId((prev) => {
          if (subjectFilter && subs.some((s) => s.id === subjectFilter)) return subjectFilter;
          if (prev && subs.some((s) => s.id === prev)) return prev;
          return subs[0]?.id ?? "";
        });
      } catch (err) {
        if (err instanceof Error && !getStoredToken()) {
          setShowOnboarding(true);
          return;
        }
        setErrorBanner(err instanceof Error ? err.message : "Failed to load workspace.");
      }
    },
    []
  );

  useEffect(() => {
    async function init() {
      if (getStoredToken()) {
        try {
          await loadWorkspace(selectedSubjectId, days);
          setShowOnboarding(!getStoredToken());
        } catch {
          setStoredToken(null);
          setShowOnboarding(true);
        }
      }
      setBooting(false);
    }
    void init();
  }, [loadWorkspace, selectedSubjectId, days]);

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) ?? null,
    [subjects, selectedSubjectId]
  );

  const loggerSubject = useMemo(
    () => subjects.find((s) => s.id === logSubjectId) ?? null,
    [subjects, logSubjectId]
  );

  useEffect(() => {
    if (!loggerSubject) {
      setLogTopicId("");
      return;
    }
    if (logTopicId && !loggerSubject.topics.some((t) => t.id === logTopicId)) {
      setLogTopicId("");
    }
  }, [loggerSubject, logTopicId]);

  async function handleQuickDemoLogin() {
    const demoEmail = "demo@mento.study";
    const demoPass = "mento1234";
    try {
      await api.login(demoEmail, demoPass);
    } catch {
      await api.register({
        email: demoEmail,
        password: demoPass,
        full_name: "Aarav Rao",
        education_level: "Grade 12 STEM",
        studying_focus: "Calculus, Physics & Organic Chemistry",
      });
      await api.createSubject({
        name: "Calculus",
        level_note: "Chain Rule, Implicit Differentiation, Integrals",
        color_hex: "#2563EB",
        exam_date: "2027-02-18",
        cadence: { frequency: "daily", questions_count: 2, reminder_enabled: true, reminder_time: "19:30" },
        graph_enabled: true,
        initial_topics: ["Chain Rule", "Implicit Diff", "Integration by Parts"],
      });
      const phys = await api.createSubject({
        name: "Physics",
        level_note: "Kinematics, Conservation of Energy",
        color_hex: "#0D9488",
        exam_date: null,
        cadence: { frequency: "daily", questions_count: 2, reminder_enabled: true, reminder_time: "20:30" },
        graph_enabled: true,
        initial_topics: ["Vertical Kinematics", "Energy Conservation"],
      });
      await api.logActivity(phys.id, 3, false);
    }
    setShowOnboarding(false);
    setSection("overview");
    await loadWorkspace(null, days);
  }

  async function handleLogStudy(event: React.FormEvent) {
    event.preventDefault();
    if (!logSubjectId) return;
    const item = await api.logActivity(logSubjectId, lowEnergy ? 0 : logProblems, lowEnergy);
    setLogBanner(
      item.is_low_energy_save
        ? `Saved 5-minute low-energy check-in for ${item.subject_name}.`
        : `Logged ${item.problems_solved} problem${item.problems_solved === 1 ? "" : "s"} in ${item.subject_name}.`
    );
    await loadWorkspace(selectedSubjectId, days);
  }

  async function handleCreateSubject(payload: {
    name: string;
    color_hex: string;
    exam_date: string | null;
    cadence: PracticeCadence;
    graph_enabled: boolean;
    initial_topics: string[];
  }) {
    const created = await api.createSubject(payload);
    setLogSubjectId(created.id);
    await loadWorkspace(selectedSubjectId, days);
  }

  async function handleUpdateSubject(
    subjectId: string,
    payload: {
      name: string;
      color_hex: string;
      exam_date: string | null;
      cadence: PracticeCadence;
      graph_enabled: boolean;
    }
  ) {
    await api.updateSubject(subjectId, payload);
    await loadWorkspace(selectedSubjectId, days);
  }

  async function handleDeleteSubject(subjectId: string) {
    await api.deleteSubject(subjectId);
    const nextFilter = selectedSubjectId === subjectId ? null : selectedSubjectId;
    setSelectedSubjectId(nextFilter);
    await loadWorkspace(nextFilter, days);
  }

  async function handleAddTopic(subjectId: string, name: string) {
    await api.addTopic(subjectId, name);
    await loadWorkspace(selectedSubjectId, days);
  }

  async function handleUploadMaterial(subjectId: string, file: File) {
    await api.uploadMaterial(subjectId, file);
    setLogBanner(`Indexed ${file.name} into Hybrid RAG memory.`);
    await loadWorkspace(selectedSubjectId, days);
  }

  async function handleUpdateCadence(subjectId: string, cadence: PracticeCadence) {
    await api.updateSubject(subjectId, { cadence });
    await loadWorkspace(selectedSubjectId, days);
  }

  async function handleToggleGraph(subjectId: string) {
    const subj = subjects.find((s) => s.id === subjectId);
    if (!subj) return;
    await api.updateSubject(subjectId, { graph_enabled: !subj.graph_enabled });
    const nextFilter = selectedSubjectId === subjectId ? null : selectedSubjectId;
    setSelectedSubjectId(nextFilter);
    await loadWorkspace(nextFilter, days);
  }

  async function handleReviewError(errorId: string, recalled: boolean) {
    await api.reviewMistake(errorId, recalled);
    await loadWorkspace(selectedSubjectId, days);
  }

  async function handleConfigurePractice(payload: {
    practice_enabled: boolean;
    practice_frequency: PracticeFrequency;
    practice_questions_count: number;
    practice_difficulty: PracticeDifficulty;
    daily_reminder_time?: string | null;
  }) {
    const saved = await api.updateProfile(payload);
    setProfile(saved);
  }

  const hasApiKeyOrDemo =
    profile.has_api_key || profile.email.toLowerCase() === "demo@mento.study";

  if (booting) {
    return (
      <div className="wizard-shell">
        <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>Connecting to Mento backend...</span>
      </div>
    );
  }

  if (showOnboarding) {
    return (
      <OnboardingWizard
        initialProfile={profile}
        onAuthenticated={(prof, subs) => {
          setProfile(prof);
          setSubjects(subs);
          setShowOnboarding(false);
          setSection(subs.some((s) => s.roadmap.length === 0) ? "roadmap" : "overview");
          void loadWorkspace(subs[0]?.id ?? null, days);
        }}
        onQuickDemoLogin={handleQuickDemoLogin}
      />
    );
  }

  const pageTitle = (() => {
    switch (section) {
      case "roadmap":
        return "Study Plan & Roadmap";
      case "solve":
        return "Solve & Verify";
      case "subjects":
        return "Subjects";
      case "activity":
        return "Activity Log";
      case "journal":
        return "Mistake Journal & SRS";
      case "profile":
        return "Student Profile";
      default:
        return activeSubject ? activeSubject.name : "Study Overview";
    }
  })();

  const pageSubtitle = (() => {
    switch (section) {
      case "roadmap":
        return "Upload study resources, take the 6+ question prerequisite & chapter diagnostic (or skip), edit your plan, and follow a multi-phase roadmap with Feynman checks.";
      case "solve":
        return "Practice on your daily or weekly cadence, verify handwritten LaTeX via KaTeX before grading, and check understanding with Socratic hints & Feynman teach-back.";
      case "subjects":
        return "Manage subjects, daily/weekly question cadence, per-subject heatmap toggles, topic mastery, and uploaded PDF/notes.";
      case "activity":
        return "Chronological ledger of solved problems and 5-minute low-energy check-ins.";
      case "journal":
        return "Auto-logged conceptual gaps and calculation slips scheduled on 1, 3, and 7-day spaced repetition intervals.";
      case "profile":
        return "Student academic status, study focus, onboarding wizard, and daily reminder schedule.";
      default:
        return activeSubject
          ? `Filtered to ${activeSubject.name} · ${activeSubject.mastery_avg}% average mastery across ${activeSubject.topic_count} topics.`
          : "Track daily study consistency across subjects, follow personalized AI roadmaps, and verify true understanding.";
    }
  })();

  const navItems: { id: NavSection; label: string; icon: typeof LayoutGrid }[] = [
    { id: "overview", label: "Overview", icon: LayoutGrid },
    { id: "roadmap", label: "Study Plan & Roadmap", icon: Compass },
    { id: "solve", label: "Solve & Verify", icon: Camera },
    { id: "subjects", label: "Subjects", icon: BookMarked },
    { id: "activity", label: "Activity Log", icon: Activity },
    { id: "journal", label: "Mistake Journal", icon: History },
  ];

  const unresolvedCount = errors.filter((e) => !e.resolved).length;

  return (
    <div>
      <header className="mobile-topbar">
        <div className="brand-lockup">
          <MentoMark />
          <span className="brand-name">Mento</span>
          <span className="workspace-pill">Live API</span>
        </div>

        <button
          type="button"
          className={`btn btn-sm ${section === "profile" ? "btn-primary" : ""}`}
          onClick={() => setSection("profile")}
        >
          {profile.name}
        </button>
      </header>

      <nav className="mobile-nav-pills" aria-label="Mobile navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`filter-chip ${active ? "is-active" : ""}`}
              onClick={() => setSection(item.id)}
            >
              <Icon size={13} />
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="app-shell">
        <aside className="sidebar" aria-label="Workspace navigation">
          <div className="sidebar-top">
            <div className="brand-row">
              <div className="brand-lockup">
                <MentoMark />
                <span className="brand-name">Mento</span>
              </div>
              <div style={{ display: "flex", gap: 4 }}>
                <button
                  type="button"
                  className="rail-icon-btn"
                  title="Open Onboarding Wizard"
                  aria-label="Open Onboarding Wizard"
                  onClick={() => setShowOnboarding(true)}
                >
                  <RotateCcw size={13} />
                </button>
                <button
                  type="button"
                  className="rail-icon-btn"
                  title="Sign Out"
                  aria-label="Sign Out"
                  onClick={() => {
                    setStoredToken(null);
                    setSubjects([]);
                    setShowOnboarding(true);
                  }}
                >
                  <LogOut size={13} />
                </button>
              </div>
            </div>

            <nav className="nav-group" aria-label="Primary sections">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`nav-item ${active ? "is-active" : ""}`}
                    onClick={() => setSection(item.id)}
                  >
                    <span className="nav-item-left">
                      <Icon size={16} />
                      <span className="nav-item-label">{item.label}</span>
                    </span>
                    {item.id === "journal" && unresolvedCount > 0 && (
                      <span className="rail-count">{unresolvedCount}</span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div>
              <div className="rail-section-header">
                <span>Subjects</span>
                <button
                  type="button"
                  className="rail-icon-btn"
                  aria-label="Manage subjects"
                  onClick={() => setSection("subjects")}
                >
                  <Plus size={14} />
                </button>
              </div>

              <div className="nav-group">
                <button
                  type="button"
                  className={`nav-item ${selectedSubjectId === null ? "is-active" : ""}`}
                  onClick={() => {
                    setSelectedSubjectId(null);
                    if (section !== "overview" && section !== "activity") {
                      setSection("overview");
                    }
                  }}
                >
                  <span className="nav-item-left">
                    <span className="color-dot" style={{ backgroundColor: "#16A34A" }} />
                    <span className="nav-item-label">All Subjects</span>
                  </span>
                </button>

                {subjects.map((subject) => (
                  <button
                    key={subject.id}
                    type="button"
                    className={`nav-item ${selectedSubjectId === subject.id ? "is-active" : ""}`}
                    onClick={() => {
                      setSelectedSubjectId(subject.id);
                      if (section !== "overview" && section !== "activity" && section !== "roadmap") {
                        setSection("overview");
                      }
                    }}
                  >
                    <span className="nav-item-left">
                      <span className="color-dot" style={{ backgroundColor: subject.color_hex }} />
                      <span className="nav-item-label">{subject.name}</span>
                    </span>
                    <span className="rail-count">{subject.mastery_avg}%</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            className={`profile-footer-btn ${section === "profile" ? "is-active" : ""}`}
            onClick={() => setSection("profile")}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
              <span className="avatar-circle">{getInitials(profile.name)}</span>
              <div className="profile-meta">
                <span className="profile-name">{profile.name}</span>
                <span className="profile-reminder tabular-nums">
                  <Bell size={11} />
                  {profile.academic_status}
                </span>
              </div>
            </div>
          </button>
        </aside>

        <main className="main-content">
          <div className="page-header">
            <div>
              <h1 className="page-title">{pageTitle}</h1>
              <p className="page-subtitle">{pageSubtitle}</p>
            </div>

            <div className="header-actions">
              <span className="workspace-pill">
                <Sparkles size={11} style={{ verticalAlign: "-1px", marginRight: 4 }} />
                {profile.academic_status}
              </span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void loadWorkspace(selectedSubjectId, days)}
              >
                <RefreshCw size={13} />
                Refresh
              </button>
            </div>
          </div>

          {errorBanner && (
            <div className="banner banner-error" role="alert">
              <span>{errorBanner}</span>
              <button type="button" className="btn btn-sm" onClick={() => setErrorBanner(null)}>
                Dismiss
              </button>
            </div>
          )}

          {logBanner && (
            <div className="banner banner-notice" role="status">
              <span>{logBanner}</span>
              <button type="button" className="btn btn-sm" onClick={() => setLogBanner(null)}>
                Dismiss
              </button>
            </div>
          )}

          {(section === "overview" || section === "activity") && (
            <form className="quick-log-bar" onSubmit={handleLogStudy}>
              <div className="quick-log-fields">
                <select
                  aria-label="Study subject"
                  className="select"
                  value={logSubjectId}
                  onChange={(e) => setLogSubjectId(e.target.value)}
                  disabled={subjects.length === 0}
                >
                  {subjects.length === 0 ? (
                    <option value="">Create a subject first</option>
                  ) : (
                    subjects.map((subject) => (
                      <option key={subject.id} value={subject.id}>
                        {subject.name}
                      </option>
                    ))
                  )}
                </select>

                <select
                  aria-label="Study topic (optional)"
                  className="select"
                  value={logTopicId}
                  onChange={(e) => setLogTopicId(e.target.value)}
                  disabled={!loggerSubject || loggerSubject.topics.length === 0}
                >
                  <option value="">General subject session</option>
                  {loggerSubject?.topics.map((topic) => (
                    <option key={topic.id} value={topic.id}>
                      {topic.name} ({topic.mastery_score}%)
                    </option>
                  ))}
                </select>

                {!lowEnergy && (
                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      fontSize: 13,
                      color: "var(--text-secondary)",
                    }}
                  >
                    <span>Problems</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      className="input mono-num"
                      style={{ width: 64 }}
                      value={logProblems}
                      onChange={(e) =>
                        setLogProblems(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                      }
                    />
                  </label>
                )}

                <button
                  type="button"
                  aria-pressed={lowEnergy}
                  className={`low-energy-toggle ${lowEnergy ? "is-active" : ""}`}
                  onClick={() => setLowEnergy((prev) => !prev)}
                >
                  <ShieldCheck size={14} />
                  5-Min Low Energy
                </button>
              </div>

              <button type="submit" className="btn btn-primary" disabled={!logSubjectId}>
                <Plus size={15} />
                {lowEnergy ? "Log 5-Min Save" : "Log Study"}
              </button>
            </form>
          )}

          {section === "overview" && (
            <>
              <div className="metrics-ledger" aria-label="Consistency summary">
                <div className="metric-cell">
                  <span className="metric-label">Current Streak</span>
                  <div className="metric-value-row">
                    <span className="metric-value mono-num">
                      {graph ? `${graph.summary.current_streak}d` : "—"}
                    </span>
                    <span className="metric-note">
                      {graph ? `best ${graph.summary.longest_streak}d` : ""}
                    </span>
                  </div>
                </div>

                <div className="metric-cell">
                  <span className="metric-label">This Week</span>
                  <div className="metric-value-row">
                    <span className="metric-value mono-num">
                      {graph ? graph.summary.this_week_problems : "—"}
                    </span>
                    <span className="metric-note">problems solved</span>
                  </div>
                </div>

                <div className="metric-cell">
                  <span className="metric-label">Problems Solved</span>
                  <div className="metric-value-row">
                    <span className="metric-value mono-num">
                      {graph ? graph.summary.total_problems : "—"}
                    </span>
                    <span className="metric-note">
                      {graph ? `across ${graph.summary.active_days}d` : ""}
                    </span>
                  </div>
                </div>

                <div className="metric-cell">
                  <span className="metric-label">Low-Energy Saves</span>
                  <div className="metric-value-row">
                    <span className="metric-value mono-num">
                      {graph ? graph.summary.low_energy_saves : "—"}
                    </span>
                    <span className="metric-note">5-min streak saves</span>
                  </div>
                </div>
              </div>

              <ContributionHeatmap
                graph={graph}
                subjects={subjects}
                selectedSubjectId={selectedSubjectId}
                days={days}
                loading={false}
                onSelectSubject={setSelectedSubjectId}
                onChangeDays={setDays}
              />

              <SolveVerifyPanel
                profile={profile}
                hasApiKeyOrDemo={hasApiKeyOrDemo}
                subjects={subjects}
                selectedSubjectId={selectedSubjectId}
                errors={errors}
                compactOverview
                onRefreshAfterGrade={() => loadWorkspace(selectedSubjectId, days)}
                onReviewError={handleReviewError}
                onConfigurePractice={handleConfigurePractice}
                onOpenProfile={() => setSection("profile")}
                onOpenFullStudio={() => setSection("solve")}
              />

              <div className="workspace-split">
                <SubjectManager
                  subjects={subjects}
                  onCreateSubject={(p) => void handleCreateSubject(p)}
                  onUpdateSubject={(id, p) => void handleUpdateSubject(id, p)}
                  onDeleteSubject={(id) => void handleDeleteSubject(id)}
                  onAddTopic={(id, n) => void handleAddTopic(id, n)}
                  onUploadMaterial={(id, f) => void handleUploadMaterial(id, f)}
                  onUpdateCadence={(id, c) => void handleUpdateCadence(id, c)}
                  onToggleGraph={(id) => void handleToggleGraph(id)}
                  onFilterSubject={setSelectedSubjectId}
                  onOpenRoadmap={(id) => {
                    setSelectedSubjectId(id);
                    setSection("roadmap");
                  }}
                />

                <ActivityLedger
                  items={activities.slice(0, 10)}
                  loading={false}
                  filteredSubjectName={activeSubject?.name ?? null}
                />
              </div>
            </>
          )}

          {section === "roadmap" && (
            <RoadmapPlanPanel
              subjects={subjects}
              selectedSubjectId={selectedSubjectId}
              hasApiKeyOrDemo={hasApiKeyOrDemo}
              onSelectSubject={(id) => setSelectedSubjectId(id)}
              onUploadMaterial={handleUploadMaterial}
              onRefreshWorkspace={() => loadWorkspace(selectedSubjectId, days)}
              onOpenProfile={() => setSection("profile")}
            />
          )}

          {section === "solve" && (
            <SolveVerifyPanel
              profile={profile}
              hasApiKeyOrDemo={hasApiKeyOrDemo}
              subjects={subjects}
              selectedSubjectId={selectedSubjectId}
              errors={errors}
              onRefreshAfterGrade={() => loadWorkspace(selectedSubjectId, days)}
              onReviewError={handleReviewError}
              onConfigurePractice={handleConfigurePractice}
              onOpenProfile={() => setSection("profile")}
            />
          )}

          {section === "subjects" && (
            <SubjectManager
              subjects={subjects}
              onCreateSubject={(p) => void handleCreateSubject(p)}
              onUpdateSubject={(id, p) => void handleUpdateSubject(id, p)}
              onDeleteSubject={(id) => void handleDeleteSubject(id)}
              onAddTopic={(id, n) => void handleAddTopic(id, n)}
              onUploadMaterial={(id, f) => void handleUploadMaterial(id, f)}
              onUpdateCadence={(id, c) => void handleUpdateCadence(id, c)}
              onToggleGraph={(id) => void handleToggleGraph(id)}
              onFilterSubject={(id) => {
                setSelectedSubjectId(id);
                setSection("overview");
              }}
              onOpenRoadmap={(id) => {
                setSelectedSubjectId(id);
                setSection("roadmap");
              }}
            />
          )}

          {section === "activity" && (
            <ActivityLedger
              items={activities}
              loading={false}
              filteredSubjectName={activeSubject?.name ?? null}
            />
          )}

          {section === "journal" && (
            <section className="panel" aria-label="Mistake journal">
              <div className="panel-header">
                <h2 className="panel-title">Mistake Journal &amp; 1 / 3 / 7d Spaced Repetition</h2>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => setSection("solve")}>
                  Practice Due Concepts
                </button>
              </div>
              {errors.length === 0 ? (
                <div className="empty-state">No mistakes logged yet.</div>
              ) : (
                <div>
                  {errors.map((err) => {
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
                            <div className="tabular-nums" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                              {stageLabel} · Next {err.next_review_date}
                            </div>
                          </div>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span className="status-tag">{err.mistake_type}</span>
                          {!err.resolved && (
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => void handleReviewError(err.id, true)}
                            >
                              Recalled
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              setSelectedSubjectId(err.subject_id);
                              setSection("solve");
                            }}
                          >
                            Practice
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {section === "profile" && (
            <ProfilePanel
              profile={profile}
              onSave={async (updated) => {
                const saved = await api.updateProfile(updated);
                setProfile(saved);
              }}
              onRestartOnboarding={() => setShowOnboarding(true)}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
