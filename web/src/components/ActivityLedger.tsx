import { ShieldCheck } from "lucide-react";
import type { ActivityLogItem } from "../types";

interface ActivityLedgerProps {
  items: ActivityLogItem[];
  loading: boolean;
  filteredSubjectName: string | null;
}

function formatRelativeDay(iso: string): string {
  const today = new Date("2026-12-14T00:00:00");
  const target = new Date(`${iso}T00:00:00`);
  const diffDays = Math.round((today.getTime() - target.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return target.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function ActivityLedger({
  items,
  loading,
  filteredSubjectName,
}: ActivityLedgerProps) {
  return (
    <section className="panel" aria-label="Recent study activity">
      <div className="panel-header">
        <h2 className="panel-title">
          {filteredSubjectName ? `${filteredSubjectName} Activity` : "Recent Activity"}
        </h2>
        <span className="mono-num" style={{ fontSize: 12, color: "var(--text-muted)" }}>
          {items.length} entries
        </span>
      </div>

      {loading && items.length === 0 ? (
        <div className="panel-body" />
      ) : items.length === 0 ? (
        <div className="empty-state">
          <p style={{ margin: 0, fontWeight: 500, color: "var(--text-primary)" }}>
            No logged sessions yet
          </p>
          <p style={{ margin: 0, fontSize: 13 }}>
            Use the Log Study bar above to record solved problems or a 5-minute check-in.
          </p>
        </div>
      ) : (
        <div>
          {items.map((item) => (
            <div key={item.id} className="activity-row">
              <div className="activity-left">
                <span
                  className="color-dot"
                  style={{ backgroundColor: item.subject_color_hex }}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 500, fontSize: 13.5, color: "var(--text-primary)" }}>
                    {item.subject_name}
                  </div>
                  <div className="tabular-nums" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    {formatRelativeDay(item.activity_date)} · {item.activity_date}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {item.is_low_energy_save ? (
                  <span className="intensity-badge is-low-energy">
                    <ShieldCheck size={11} style={{ verticalAlign: "-1px", marginRight: 4 }} />
                    5m save
                  </span>
                ) : (
                  <span className="tabular-nums" style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                    {item.problems_solved} problem{item.problems_solved === 1 ? "" : "s"}
                  </span>
                )}
                <span className="intensity-badge">L{item.intensity_level}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
