export type PracticeFrequency = "daily" | "weekly" | "monthly";
export type PracticeDifficulty = "adaptive" | "easy" | "medium" | "hard";

export interface Profile {
  id: string;
  name: string;
  email: string;
  academic_status: string;
  studying_focus: string;
  daily_reminder_time: string | null;
  has_api_key: boolean;
  api_key_masked: string | null;
  practice_enabled: boolean;
  practice_frequency: PracticeFrequency;
  practice_questions_count: number;
  practice_difficulty: PracticeDifficulty;
}

export interface Topic {
  id: string;
  name: string;
  mastery_score: number;
}

export interface MaterialItem {
  id: string;
  filename: string;
  chunk_count: number;
  excerpt: string;
}

export interface DiagnosticQuestion {
  id: string;
  topic: string;
  category: "prerequisite" | "core_concept";
  why_it_matters: string;
  question: string;
  options: string[];
  correct_index: number;
}

export interface RoadmapSubtopic {
  title: string;
  done: boolean;
}

export interface StudyPlanStepDraft {
  id: string;
  phase_label: string;
  title: string;
  topic: string;
  target_window: string;
  priority: "foundation_gap" | "weak_spot" | "core" | "review";
  why_needed: string;
  subtopics: RoadmapSubtopic[];
}

export interface RoadmapResource {
  title: string;
  kind: "youtube" | "article" | "exercise";
  url: string;
  note?: string;
}

export interface RoadmapMilestone {
  id: string;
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
}

export interface PracticeCadence {
  frequency: PracticeFrequency;
  questions_count: number;
  difficulty?: PracticeDifficulty;
  reminder_enabled: boolean;
  reminder_time: string;
}

export interface Subject {
  id: string;
  name: string;
  syllabus_summary: string;
  color_hex: string;
  exam_date: string | null;
  cadence: PracticeCadence;
  graph_enabled: boolean;
  mastery_avg: number;
  topic_count: number;
  topics: Topic[];
  materials: MaterialItem[];
  diagnostic_completed: boolean;
  diagnostic_weak_topics: string[];
  study_plan_draft: StudyPlanStepDraft[];
  roadmap: RoadmapMilestone[];
}

export interface GraphCellSubject {
  subject_id: string;
  name: string;
  color_hex: string;
  problems_solved: number;
  is_low_energy_save: boolean;
}

export interface GraphCell {
  date: string;
  problems_solved: number;
  intensity_level: 0 | 1 | 2 | 3 | 4;
  is_low_energy_save: boolean;
  subjects: GraphCellSubject[];
}

export interface GraphSummary {
  current_streak: number;
  longest_streak: number;
  total_problems: number;
  active_days: number;
  low_energy_saves: number;
  this_week_problems: number;
}

export interface GraphResponse {
  days: number;
  accent_color: string;
  cells: GraphCell[];
  summary: GraphSummary;
}

export interface ActivityLogItem {
  id: string;
  subject_id: string;
  subject_name: string;
  subject_color_hex: string;
  activity_date: string;
  problems_solved: number;
  is_low_energy_save: boolean;
  intensity_level: number;
}

export interface DailyProblem {
  id: string;
  subject_id: string;
  subject_name: string;
  subject_color_hex: string;
  topic_name: string | null;
  difficulty: number;
  status: string;
  question_text: string;
  question_latex: string | null;
  citation?: string;
  material_excerpt?: string;
  sample_handwriting_latex: string;
  expected_pattern: string;
  hint_2: string;
  full_solution_latex: string;
  feynman_prompt: string;
}

export interface SubmissionFeedback {
  encouragement: string;
  sympy_note: string;
  mistake_type: string | null;
  socratic_hint: string;
  transcribed_steps: string[];
  divergent_step_index: number | null;
  feynman_prompt: string;
  full_solution_latex: string;
}

export interface Submission {
  id: string;
  is_correct: boolean;
  sympy_verified: boolean;
  hint_level_used: number;
  feedback: SubmissionFeedback;
}

export interface FeynmanResult {
  passed: boolean;
  clarity_score: number;
  detected_gaps: string[];
  follow_up_question: string;
  refined_takeaway: string;
}

export interface ErrorNotebookItem {
  id: string;
  subject_id: string;
  subject_name: string;
  subject_color_hex: string;
  concept_tag: string;
  mistake_type: string;
  summary: string;
  srs_stage: 0 | 1 | 2 | 3; // 0: 1d, 1: 3d, 2: 7d, 3: mastered
  next_review_date: string;
  resolved: boolean;
}
