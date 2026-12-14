import { useEffect, useState } from "react";
import { Bell, Check, Eye, EyeOff, KeyRound, RotateCcw, SlidersHorizontal, Trash2 } from "lucide-react";
import type { PracticeDifficulty, PracticeFrequency, Profile } from "../types";

interface ProfilePanelProps {
  profile: Profile;
  onSave: (payload: {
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
  }) => Promise<void>;
  onRestartOnboarding: () => void;
}

export function ProfilePanel({ profile, onSave, onRestartOnboarding }: ProfilePanelProps) {
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [academicStatus, setAcademicStatus] = useState(profile.academic_status);
  const [studyingFocus, setStudyingFocus] = useState(profile.studying_focus);
  const [reminderTime, setReminderTime] = useState(
    profile.daily_reminder_time ? profile.daily_reminder_time.slice(0, 5) : "19:30"
  );

  const [apiKeyDraft, setApiKeyDraft] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);

  const [practiceEnabled, setPracticeEnabled] = useState(profile.practice_enabled);
  const [practiceFreq, setPracticeFreq] = useState<PracticeFrequency>(profile.practice_frequency);
  const [practiceCount, setPracticeCount] = useState(profile.practice_questions_count);
  const [practiceDifficulty, setPracticeDifficulty] = useState<PracticeDifficulty>(profile.practice_difficulty);

  const [busy, setBusy] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setName(profile.name);
    setEmail(profile.email);
    setAcademicStatus(profile.academic_status);
    setStudyingFocus(profile.studying_focus);
    setReminderTime(profile.daily_reminder_time ? profile.daily_reminder_time.slice(0, 5) : "");
    setPracticeEnabled(profile.practice_enabled);
    setPracticeFreq(profile.practice_frequency);
    setPracticeCount(profile.practice_questions_count);
    setPracticeDifficulty(profile.practice_difficulty);
  }, [profile]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setSavedNotice(null);
    try {
      await onSave({
        name: name.trim(),
        email: email.trim(),
        academic_status: academicStatus.trim(),
        studying_focus: studyingFocus.trim(),
        daily_reminder_time: reminderTime ? `${reminderTime}:00` : null,
        gemini_api_key: apiKeyDraft.trim() || undefined,
        practice_enabled: practiceEnabled,
        practice_frequency: practiceFreq,
        practice_questions_count: practiceCount,
        practice_difficulty: practiceDifficulty,
      });
      setApiKeyDraft("");
      setSavedNotice("Profile, personal Gemini API key, and practice preferences saved.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setBusy(false);
    }
  }

  async function handleClearKey() {
    setBusy(true);
    setErrorMsg(null);
    setSavedNotice(null);
    try {
      await onSave({ clear_api_key: true });
      setApiKeyDraft("");
      setSavedNotice("Personal Gemini API key removed from this account.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not remove API key.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 720 }}>
      <section className="panel" aria-label="Student workspace settings">
        <div className="panel-header">
          <h2 className="panel-title">Student Profile, AI API Key &amp; Schedule</h2>
          <button type="button" className="btn btn-sm" onClick={onRestartOnboarding}>
            <RotateCcw size={13} />
            Restart Onboarding
          </button>
        </div>

        <form className="panel-body" onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {errorMsg && (
            <div className="banner banner-error" style={{ marginBottom: 0 }}>
              <span>{errorMsg}</span>
            </div>
          )}

          {savedNotice && (
            <div className="banner banner-notice" style={{ marginBottom: 0 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Check size={14} />
                {savedNotice}
              </span>
            </div>
          )}

          <div className="form-grid">
            <div className="field-group">
              <label className="field-label" htmlFor="profile-name">
                Student name
              </label>
              <input id="profile-name" className="input" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="profile-email">
                Workspace email
              </label>
              <input
                id="profile-email"
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="form-grid">
            <div className="field-group">
              <label className="field-label" htmlFor="profile-status">
                Academic status
              </label>
              <input
                id="profile-status"
                className="input"
                value={academicStatus}
                onChange={(e) => setAcademicStatus(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="profile-focus">
                What you are studying
              </label>
              <input
                id="profile-focus"
                className="input"
                value={studyingFocus}
                onChange={(e) => setStudyingFocus(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="problem-box" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 600, fontSize: 13.5 }}>
                <KeyRound size={15} />
                Personal Gemini API Key
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span className="status-tag mono-num">
                  {profile.has_api_key ? `Active (${profile.api_key_masked})` : "Not configured"}
                </span>
                {profile.has_api_key && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={busy}
                    onClick={() => void handleClearKey()}
                  >
                    <Trash2 size={12} />
                    Remove
                  </button>
                )}
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="profile-api-key">
                {profile.has_api_key ? "Replace Gemini API key" : "Enter your Gemini API key"}
              </label>
              <div className="input-toggle-wrap">
                <input
                  id="profile-api-key"
                  type={showApiKey ? "text" : "password"}
                  className="input mono-num"
                  placeholder="AIzaSy..."
                  value={apiKeyDraft}
                  onChange={(e) => setApiKeyDraft(e.target.value)}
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
                Security policy: Mento never falls back to a shared default API key for real accounts. Only your saved key runs AI requests.
              </span>
            </div>
          </div>

          <div className="problem-box" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 600, fontSize: 13.5 }}>
                <SlidersHorizontal size={15} />
                Adaptive Practice Queue Settings
              </span>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={practiceEnabled}
                  onChange={(e) => setPracticeEnabled(e.target.checked)}
                />
                Enable Scheduled Questions on Overview
              </label>
            </div>

            <div className="form-grid">
              <div className="field-group">
                <label className="field-label" htmlFor="profile-freq">
                  Frequency
                </label>
                <select
                  id="profile-freq"
                  className="select"
                  value={practiceFreq}
                  onChange={(e) => setPracticeFreq(e.target.value as PracticeFrequency)}
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="profile-qcount">
                  Questions per session
                </label>
                <input
                  id="profile-qcount"
                  type="number"
                  min={1}
                  max={10}
                  className="input mono-num"
                  value={practiceCount}
                  onChange={(e) => setPracticeCount(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="field-group">
                <label className="field-label" htmlFor="profile-diff">
                  Difficulty calibration
                </label>
                <select
                  id="profile-diff"
                  className="select"
                  value={practiceDifficulty}
                  onChange={(e) => setPracticeDifficulty(e.target.value as PracticeDifficulty)}
                >
                  <option value="adaptive">Adaptive (Matches your current grasp)</option>
                  <option value="easy">Foundational / Easy</option>
                  <option value="medium">Intermediate / Standard</option>
                  <option value="hard">Challenge / Exam-Level</option>
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="profile-reminder">
                  Daily study reminder time
                </label>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Bell size={15} color="var(--text-muted)" />
                  <input
                    id="profile-reminder"
                    type="time"
                    className="input"
                    style={{ flex: 1 }}
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Saving..." : "Save Profile & Settings"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
