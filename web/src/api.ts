import type {
  ActivityLogItem,
  DailyProblem,
  DiagnosticQuestion,
  ErrorNotebookItem,
  FeynmanResult,
  GraphResponse,
  PracticeCadence,
  PracticeDifficulty,
  PracticeFrequency,
  Profile,
  RoadmapMilestone,
  RoadmapResource,
  RoadmapSubtopic,
  StudyPlanStepDraft,
  Subject,
  Submission,
} from "./types";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000/api/v1";
const TOKEN_KEY = "mento_jwt_token";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (!(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const resp = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!resp.ok) {
    if (resp.status === 401 && !path.startsWith("/auth/login")) {
      setStoredToken(null);
    }
    let detail = `Request failed (${resp.status})`;
    try {
      const errJson = (await resp.json()) as { detail?: string };
      if (errJson.detail) detail = errJson.detail;
    } catch {
      // ignore non-json error body
    }
    throw new Error(detail);
  }
  if (resp.status === 204) return undefined as T;
  return (await resp.json()) as T;
}

interface BackendUser {
  id: number;
  email: string;
  full_name: string;
  education_level: string;
  studying_focus: string;
  daily_reminder_time: string | null;
  has_api_key: boolean;
  api_key_masked: string | null;
  practice_enabled: boolean;
  practice_frequency: PracticeFrequency;
  practice_questions_count: number;
  practice_difficulty: PracticeDifficulty;
}

interface BackendSubject {
  id: number;
  name: string;
  level_note: string;
  color_hex: string;
  exam_date: string | null;
  cadence_frequency: PracticeFrequency;
  cadence_questions_count: number;
  practice_difficulty: PracticeDifficulty;
  reminder_enabled: boolean;
  reminder_hour: number;
  reminder_minute: number;
  graph_enabled: boolean;
  diagnostic_completed: boolean;
  diagnostic_weak_topics: string[];
  topics: { id: number; name: string; mastery_score: number }[];
  materials: { id: number; filename: string; chunk_count: number }[];
  roadmap: {
    id: number;
    subject_id: number;
    phase_label: string;
    title: string;
    topic: string;
    target_window: string;
    priority: "foundation_gap" | "weak_spot" | "core" | "review";
    why_needed: string;
    subtopics: RoadmapSubtopic[];
    resources: RoadmapResource[];
    done: boolean;
    feynman_verified: boolean;
  }[];
}

function mapUser(u: BackendUser): Profile {
  return {
    id: String(u.id),
    name: u.full_name,
    email: u.email,
    academic_status: u.education_level,
    studying_focus: u.studying_focus,
    daily_reminder_time: u.daily_reminder_time,
    has_api_key: Boolean(u.has_api_key),
    api_key_masked: u.api_key_masked ?? null,
    practice_enabled: Boolean(u.practice_enabled),
    practice_frequency: u.practice_frequency ?? "daily",
    practice_questions_count: u.practice_questions_count ?? 2,
    practice_difficulty: u.practice_difficulty ?? "adaptive",
  };
}

function mapSubject(s: BackendSubject): Subject {
  const avg = s.topics.length
    ? Math.round(s.topics.reduce((a, t) => a + t.mastery_score, 0) / s.topics.length)
    : 30;
  const hh = String(s.reminder_hour).padStart(2, "0");
  const mm = String(s.reminder_minute).padStart(2, "0");
  return {
    id: String(s.id),
    name: s.name,
    syllabus_summary: s.level_note,
    color_hex: s.color_hex,
    exam_date: s.exam_date,
    cadence: {
      frequency: s.cadence_frequency,
      questions_count: s.cadence_questions_count,
      difficulty: s.practice_difficulty ?? "adaptive",
      reminder_enabled: s.reminder_enabled,
      reminder_time: `${hh}:${mm}`,
    },
    graph_enabled: s.graph_enabled,
    mastery_avg: avg,
    topic_count: s.topics.length,
    topics: s.topics.map((t) => ({ id: String(t.id), name: t.name, mastery_score: t.mastery_score })),
    materials: s.materials.map((m) => ({
      id: String(m.id),
      filename: m.filename,
      chunk_count: m.chunk_count,
      excerpt: `Indexed into Hybrid RAG (${m.chunk_count} chunks).`,
    })),
    diagnostic_completed: s.diagnostic_completed,
    diagnostic_weak_topics: s.diagnostic_weak_topics,
    study_plan_draft: [],
    roadmap: s.roadmap.map((r) => ({
      id: String(r.id),
      phase_label: r.phase_label || "Phase 1",
      title: r.title,
      topic: r.topic,
      target_window: r.target_window,
      priority: r.priority,
      why_needed: r.why_needed || "",
      subtopics: r.subtopics ?? [],
      resources: r.resources ?? [],
      done: r.done,
      feynman_verified: r.feynman_verified,
    })),
  };
}

export const api = {
  async register(payload: {
    email: string;
    password: string;
    full_name: string;
    education_level: string;
    studying_focus: string;
    gemini_api_key?: string;
  }): Promise<Profile> {
    const res = await request<{ access_token: string; user: BackendUser }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setStoredToken(res.access_token);
    return mapUser(res.user);
  },

  async login(email: string, password: string): Promise<Profile> {
    const res = await request<{ access_token: string; user: BackendUser }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(res.access_token);
    return mapUser(res.user);
  },

  async me(): Promise<Profile> {
    const u = await request<BackendUser>("/auth/me");
    return mapUser(u);
  },

  async updateProfile(payload: {
    name?: string;
    email?: string;
    academic_status?: string;
    studying_focus?: string;
    daily_reminder_time?: string | null;
    gemini_api_key?: string | null;
    clear_api_key?: boolean;
    practice_enabled?: boolean;
    practice_frequency?: PracticeFrequency;
    practice_questions_count?: number;
    practice_difficulty?: PracticeDifficulty;
  }): Promise<Profile> {
    const u = await request<BackendUser>("/auth/profile", {
      method: "PATCH",
      body: JSON.stringify({
        full_name: payload.name,
        email: payload.email,
        education_level: payload.academic_status,
        studying_focus: payload.studying_focus,
        daily_reminder_time: payload.daily_reminder_time,
        gemini_api_key: payload.gemini_api_key,
        clear_api_key: payload.clear_api_key ?? false,
        practice_enabled: payload.practice_enabled,
        practice_frequency: payload.practice_frequency,
        practice_questions_count: payload.practice_questions_count,
        practice_difficulty: payload.practice_difficulty,
      }),
    });
    return mapUser(u);
  },

  async splitCurriculum(rawText: string, file?: File): Promise<
    { name: string; syllabus_summary: string; topics: string[] }[]
  > {
    const form = new FormData();
    form.append("raw_text", rawText);
    if (file) form.append("file", file);
    const res = await request<{
      subjects: { name: string; syllabus_summary: string; topics: string[] }[];
    }>("/curriculum/split", { method: "POST", body: form });
    return res.subjects;
  },

  async listSubjects(): Promise<Subject[]> {
    const list = await request<BackendSubject[]>("/subjects");
    return list.map(mapSubject);
  },

  async createSubject(payload: {
    name: string;
    level_note?: string;
    color_hex: string;
    exam_date: string | null;
    cadence: PracticeCadence;
    graph_enabled: boolean;
    initial_topics: string[];
  }): Promise<Subject> {
    const [hh, mm] = payload.cadence.reminder_time.split(":").map((x) => Number(x) || 0);
    const created = await request<BackendSubject>("/subjects", {
      method: "POST",
      body: JSON.stringify({
        name: payload.name,
        level_note: payload.level_note ?? payload.initial_topics.join(", "),
        color_hex: payload.color_hex,
        exam_date: payload.exam_date,
        cadence_frequency: payload.cadence.frequency,
        cadence_questions_count: payload.cadence.questions_count,
        practice_difficulty: payload.cadence.difficulty ?? "adaptive",
        reminder_enabled: payload.cadence.reminder_enabled,
        reminder_hour: hh,
        reminder_minute: mm,
        graph_enabled: payload.graph_enabled,
        initial_topics: payload.initial_topics,
      }),
    });
    return mapSubject(created);
  },

  async updateSubject(
    subjectId: string,
    payload: {
      name?: string;
      color_hex?: string;
      exam_date?: string | null;
      cadence?: PracticeCadence;
      graph_enabled?: boolean;
    }
  ): Promise<Subject> {
    const body: Record<string, unknown> = {};
    if (payload.name !== undefined) body.name = payload.name;
    if (payload.color_hex !== undefined) body.color_hex = payload.color_hex;
    if (payload.exam_date !== undefined) body.exam_date = payload.exam_date;
    if (payload.graph_enabled !== undefined) body.graph_enabled = payload.graph_enabled;
    if (payload.cadence) {
      const [hh, mm] = payload.cadence.reminder_time.split(":").map((x) => Number(x) || 0);
      body.cadence_frequency = payload.cadence.frequency;
      body.cadence_questions_count = payload.cadence.questions_count;
      if (payload.cadence.difficulty) body.practice_difficulty = payload.cadence.difficulty;
      body.reminder_enabled = payload.cadence.reminder_enabled;
      body.reminder_hour = hh;
      body.reminder_minute = mm;
    }
    const updated = await request<BackendSubject>(`/subjects/${subjectId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
    return mapSubject(updated);
  },

  async deleteSubject(subjectId: string): Promise<void> {
    await request<void>(`/subjects/${subjectId}`, { method: "DELETE" });
  },

  async addTopic(subjectId: string, name: string): Promise<void> {
    await request(`/subjects/${subjectId}/topics`, {
      method: "POST",
      body: JSON.stringify({ name, mastery_score: 30 }),
    });
  },

  async uploadMaterial(subjectId: string, file: File): Promise<void> {
    const form = new FormData();
    form.append("file", file);
    await request(`/subjects/${subjectId}/materials`, { method: "POST", body: form });
  },

  async generateDiagnostic(subjectId: string): Promise<DiagnosticQuestion[]> {
    const res = await request<{
      questions: {
        topic: string;
        category: "prerequisite" | "core_concept";
        why_it_matters: string;
        question: string;
        options: string[];
        correct_index: number;
      }[];
    }>(`/subjects/${subjectId}/diagnostic`, { method: "POST" });
    return res.questions.map((q, idx) => ({
      id: `dq_${idx}`,
      topic: q.topic,
      category: q.category ?? "core_concept",
      why_it_matters: q.why_it_matters ?? "",
      question: q.question,
      options: q.options,
      correct_index: q.correct_index,
    }));
  },

  async submitDiagnostic(subjectId: string, weakTopics: string[], strongTopics: string[]): Promise<Subject> {
    const updated = await request<BackendSubject>(`/subjects/${subjectId}/diagnostic/submit`, {
      method: "POST",
      body: JSON.stringify({ weak_topics: weakTopics, strong_topics: strongTopics }),
    });
    return mapSubject(updated);
  },

  async generatePlanDraft(
    subjectId: string,
    weakTopics: string[],
    skipped: boolean
  ): Promise<{ draft: StudyPlanStepDraft[]; stepsWithResources: RoadmapMilestone[] }> {
    const res = await request<{
      steps: {
        phase_label: string;
        title: string;
        topic: string;
        target_window: string;
        priority: "foundation_gap" | "weak_spot" | "core" | "review";
        why_needed: string;
        subtopics: RoadmapSubtopic[];
        resources: RoadmapResource[];
      }[];
    }>(`/subjects/${subjectId}/plan`, {
      method: "POST",
      body: JSON.stringify({ weak_topics: weakTopics, skipped_diagnostic: skipped }),
    });
    const draft = res.steps.map((s, idx) => ({
      id: `draft_${idx}_${Date.now()}`,
      phase_label: s.phase_label || "Phase 1",
      title: s.title,
      topic: s.topic,
      target_window: s.target_window,
      priority: s.priority,
      why_needed: s.why_needed || "",
      subtopics: s.subtopics ?? [],
    }));
    const stepsWithResources = res.steps.map((s, idx) => ({
      id: `rm_${idx}`,
      phase_label: s.phase_label || "Phase 1",
      title: s.title,
      topic: s.topic,
      target_window: s.target_window,
      priority: s.priority,
      why_needed: s.why_needed || "",
      subtopics: s.subtopics ?? [],
      resources: s.resources ?? [],
      done: false,
      feynman_verified: false,
    }));
    return { draft, stepsWithResources };
  },

  async saveRoadmap(
    subjectId: string,
    weakTopics: string[],
    steps: {
      phase_label: string;
      title: string;
      topic: string;
      target_window: string;
      priority: "foundation_gap" | "weak_spot" | "core" | "review";
      why_needed: string;
      subtopics: RoadmapSubtopic[];
      resources: RoadmapResource[];
    }[]
  ): Promise<Subject> {
    const updated = await request<BackendSubject>(`/subjects/${subjectId}/roadmap`, {
      method: "POST",
      body: JSON.stringify({ weak_topics: weakTopics, steps }),
    });
    return mapSubject(updated);
  },

  async updateMilestone(
    milestoneId: string,
    payload: { done?: boolean; feynman_verified?: boolean; subtopics?: RoadmapSubtopic[] }
  ): Promise<void> {
    await request(`/roadmap/${milestoneId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async getDailyProblem(
    subject: Subject,
    lowEnergy: boolean,
    difficultyOverride?: PracticeDifficulty
  ): Promise<DailyProblem> {
    const q = new URLSearchParams({ subject_id: subject.id });
    if (difficultyOverride) q.set("difficulty", difficultyOverride);
    const res = await request<{
      problem_title: string;
      problem_prompt: string;
      problem_latex: string;
      topic_tag: string;
      difficulty: string;
      citations: string[];
    }>(`/study/daily-problem?${q.toString()}`);
    const freqSuffix =
      subject.cadence.frequency === "monthly"
        ? "mo"
        : subject.cadence.frequency === "weekly"
        ? "wk"
        : "day";
    return {
      id: `prob_${subject.id}_${Date.now()}`,
      subject_id: subject.id,
      subject_name: subject.name,
      subject_color_hex: subject.color_hex,
      topic_name: res.topic_tag,
      difficulty: lowEnergy ? 2 : 3,
      status: lowEnergy ? "5-Min Save" : `${subject.cadence.questions_count}/${freqSuffix} · ${res.difficulty}`,
      question_text: res.problem_prompt,
      question_latex: res.problem_latex,
      citation: res.citations[0],
      sample_handwriting_latex: res.problem_latex,
      expected_pattern: "",
      hint_2: "",
      full_solution_latex: "",
      feynman_prompt: `Explain ${res.topic_tag} in plain everyday language.`,
    };
  },

  async extractOcr(file: File | Blob): Promise<{ latex: string; plain_text: string; confidence: number }> {
    const form = new FormData();
    form.append("image", file, "handwriting.jpg");
    return request("/study/ocr", { method: "POST", body: form });
  },

  async gradeVerifiedSolution(payload: {
    subject_id: string;
    concept_tag: string;
    problem_prompt: string;
    ocr_raw_latex: string;
    verified_latex: string;
  }): Promise<Submission> {
    const res = await request<{
      attempt_id: number;
      is_correct: boolean;
      mistake_type: string;
      pinpointed_step: string;
      socratic_hint: string;
      feynman_prompt: string;
      full_solution_latex: string;
      effort_points: number;
    }>("/study/grade", {
      method: "POST",
      body: JSON.stringify({
        subject_id: Number(payload.subject_id),
        concept_tag: payload.concept_tag,
        problem_prompt: payload.problem_prompt,
        ocr_raw_latex: payload.ocr_raw_latex,
        verified_latex: payload.verified_latex,
      }),
    });
    const lines = payload.verified_latex
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    return {
      id: String(res.attempt_id),
      is_correct: res.is_correct,
      sympy_verified: true,
      hint_level_used: res.is_correct ? 0 : 1,
      feedback: {
        encouragement: res.pinpointed_step,
        sympy_note: res.is_correct ? "Verified accurate." : "Check the highlighted step.",
        mistake_type: res.mistake_type === "none" ? null : res.mistake_type,
        socratic_hint: res.socratic_hint,
        transcribed_steps: lines,
        divergent_step_index: res.is_correct ? null : Math.max(0, lines.length - 1),
        feynman_prompt: res.feynman_prompt,
        full_solution_latex: res.full_solution_latex,
      },
    };
  },

  async evaluateFeynman(payload: {
    subject_id: string;
    concept_tag: string;
    feynman_prompt: string;
    student_explanation: string;
  }): Promise<FeynmanResult> {
    return request<FeynmanResult>("/feynman/evaluate", {
      method: "POST",
      body: JSON.stringify({
        subject_id: Number(payload.subject_id),
        concept_tag: payload.concept_tag,
        feynman_prompt: payload.feynman_prompt,
        student_explanation: payload.student_explanation,
      }),
    });
  },

  async listMistakes(subjects: Subject[]): Promise<ErrorNotebookItem[]> {
    const rows = await request<
      {
        id: number;
        subject_id: number;
        concept_tag: string;
        mistake_type: string;
        summary: string;
        srs_stage: 0 | 1 | 2 | 3;
        next_review_date: string;
        resolved: boolean;
      }[]
    >("/journal/mistakes");
    const byId = new Map(subjects.map((s) => [s.id, s]));
    return rows.map((r) => {
      const subj = byId.get(String(r.subject_id));
      return {
        id: String(r.id),
        subject_id: String(r.subject_id),
        subject_name: subj?.name ?? "Subject",
        subject_color_hex: subj?.color_hex ?? "#2563EB",
        concept_tag: r.concept_tag,
        mistake_type: r.mistake_type,
        summary: r.summary,
        srs_stage: r.srs_stage,
        next_review_date: r.next_review_date,
        resolved: r.resolved,
      };
    });
  },

  async reviewMistake(mistakeId: string, recalled: boolean): Promise<void> {
    await request(`/journal/mistakes/${mistakeId}/review`, {
      method: "POST",
      body: JSON.stringify({ recalled_successfully: recalled }),
    });
  },

  async logActivity(subjectId: string, problemsDelta: number, lowEnergy: boolean): Promise<ActivityLogItem> {
    const res = await request<{
      id: number;
      subject_id: number;
      subject_name: string;
      subject_color_hex: string;
      activity_date: string;
      problems_solved: number;
      is_low_energy_save: boolean;
      intensity_level: number;
    }>("/graph/activity", {
      method: "POST",
      body: JSON.stringify({
        subject_id: Number(subjectId),
        problems_delta: problemsDelta,
        low_energy: lowEnergy,
      }),
    });
    return {
      ...res,
      id: String(res.id),
      subject_id: String(res.subject_id),
    };
  },

  async listActivity(subjectId: string | null): Promise<ActivityLogItem[]> {
    const query = subjectId ? `?subject_id=${subjectId}` : "";
    const rows = await request<
      {
        id: number;
        subject_id: number;
        subject_name: string;
        subject_color_hex: string;
        activity_date: string;
        problems_solved: number;
        is_low_energy_save: boolean;
        intensity_level: number;
      }[]
    >(`/graph/activity${query}`);
    return rows.map((r) => ({ ...r, id: String(r.id), subject_id: String(r.subject_id) }));
  },

  async getHeatmap(subjectId: string | null, days: number): Promise<GraphResponse> {
    const params = new URLSearchParams({ days: String(days) });
    if (subjectId) params.set("subject_id", subjectId);
    const res = await request<{
      accent_color: string;
      total_days: number;
      current_streak: number;
      longest_streak: number;
      total_problems_solved: number;
      active_days: number;
      low_energy_saves: number;
      this_week_problems: number;
      cells: {
        date: string;
        problems_solved: number;
        level: 0 | 1 | 2 | 3 | 4;
        is_low_energy_save: boolean;
        subjects: {
          subject_id: number;
          name: string;
          color_hex: string;
          problems_solved: number;
          is_low_energy_save: boolean;
        }[];
      }[];
    }>(`/graph/heatmap?${params.toString()}`);
    return {
      days: res.total_days,
      accent_color: res.accent_color,
      cells: res.cells.map((c) => ({
        date: c.date,
        problems_solved: c.problems_solved,
        intensity_level: c.level,
        is_low_energy_save: c.is_low_energy_save,
        subjects: c.subjects.map((s) => ({
          subject_id: String(s.subject_id),
          name: s.name,
          color_hex: s.color_hex,
          problems_solved: s.problems_solved,
          is_low_energy_save: s.is_low_energy_save,
        })),
      })),
      summary: {
        current_streak: res.current_streak,
        longest_streak: res.longest_streak,
        total_problems: res.total_problems_solved,
        active_days: res.active_days,
        low_energy_saves: res.low_energy_saves,
        this_week_problems: res.this_week_problems,
      },
    };
  },
};
