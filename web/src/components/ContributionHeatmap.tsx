import { useEffect, useMemo, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import type { GraphCell, GraphResponse, Subject } from "../types";

interface ContributionHeatmapProps {
  graph: GraphResponse | null;
  subjects: Subject[];
  selectedSubjectId: string | null;
  days: number;
  loading: boolean;
  onSelectSubject: (subjectId: string | null) => void;
  onChangeDays: (days: number) => void;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [22, 163, 74];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

function tintHex(hex: string, strength: number): string {
  const [r, g, b] = hexToRgb(hex);
  const mix = (channel: number) => Math.round(255 - (255 - channel) * strength);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

function intensityColor(accentColor: string, level: number): string {
  switch (level) {
    case 1:
      return tintHex(accentColor, 0.24);
    case 2:
      return tintHex(accentColor, 0.48);
    case 3:
      return tintHex(accentColor, 0.74);
    case 4:
      return accentColor;
    default:
      return "#f4f4f5";
  }
}

function formatReadableDate(iso: string): string {
  const parsed = new Date(`${iso}T00:00:00`);
  return parsed.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function ContributionHeatmap({
  graph,
  subjects,
  selectedSubjectId,
  days,
  loading,
  onSelectSubject,
  onChangeDays,
}: ContributionHeatmapProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const cellRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (!graph?.cells.length) return;
    setSelectedDate((prev) => {
      if (prev && graph.cells.some((c) => c.date === prev)) return prev;
      return graph.cells[graph.cells.length - 1].date;
    });
  }, [graph]);

  const { weeks, monthLabels } = useMemo(() => {
    if (!graph || graph.cells.length === 0) {
      return { weeks: [] as (GraphCell | null)[][], monthLabels: [] as string[] };
    }

    const firstDate = new Date(`${graph.cells[0].date}T00:00:00`);
    const leadingEmpty = firstDate.getDay();
    const padded: (GraphCell | null)[] = [
      ...Array.from({ length: leadingEmpty }, () => null),
      ...graph.cells,
    ];

    while (padded.length % 7 !== 0) {
      padded.push(null);
    }

    const groupedWeeks: (GraphCell | null)[][] = [];
    for (let i = 0; i < padded.length; i += 7) {
      groupedWeeks.push(padded.slice(i, i + 7));
    }

    let lastMonth = "";
    const labels = groupedWeeks.map((week) => {
      const firstReal = week.find((cell) => cell !== null);
      if (!firstReal) return "";
      const month = new Date(`${firstReal.date}T00:00:00`).toLocaleDateString(undefined, {
        month: "short",
      });
      if (month !== lastMonth) {
        lastMonth = month;
        return month;
      }
      return "";
    });

    return { weeks: groupedWeeks, monthLabels: labels };
  }, [graph]);

  const selectedCell = useMemo(() => {
    if (!graph || !selectedDate) return null;
    return graph.cells.find((c) => c.date === selectedDate) ?? null;
  }, [graph, selectedDate]);

  function handleCellKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    cellDate: string
  ) {
    if (!graph?.cells.length) return;
    const index = graph.cells.findIndex((c) => c.date === cellDate);
    if (index === -1) return;

    let nextIndex: number | null = null;
    switch (event.key) {
      case "ArrowRight":
        nextIndex = Math.min(graph.cells.length - 1, index + 7);
        break;
      case "ArrowLeft":
        nextIndex = Math.max(0, index - 7);
        break;
      case "ArrowDown":
        nextIndex = Math.min(graph.cells.length - 1, index + 1);
        break;
      case "ArrowUp":
        nextIndex = Math.max(0, index - 1);
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = graph.cells.length - 1;
        break;
      default:
        return;
    }

    if (nextIndex !== null && nextIndex !== index) {
      event.preventDefault();
      const targetDate = graph.cells[nextIndex].date;
      setSelectedDate(targetDate);
      cellRefs.current[targetDate]?.focus();
    }
  }

  const accentColor = graph?.accent_color ?? "#16A34A";
  const isYear = days > 140;
  const graphSubjects = subjects.filter((s) => s.graph_enabled);

  return (
    <section className="panel" aria-label="Study contribution heatmap">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Study Consistency</h2>
        </div>

        <div className="header-actions">
          <div className="segmented" role="group" aria-label="Heatmap timeframe">
            <button
              type="button"
              className={`segmented-btn ${days === 112 ? "is-active" : ""}`}
              onClick={() => onChangeDays(112)}
            >
              16 weeks
            </button>
            <button
              type="button"
              className={`segmented-btn ${days === 364 ? "is-active" : ""}`}
              onClick={() => onChangeDays(364)}
            >
              52 weeks
            </button>
          </div>
        </div>
      </div>

      <div className="panel-body">
        <div className="chip-strip" role="tablist" aria-label="Filter heatmap by subject">
          <button
            type="button"
            role="tab"
            aria-selected={selectedSubjectId === null}
            className={`filter-chip ${selectedSubjectId === null ? "is-active" : ""}`}
            onClick={() => onSelectSubject(null)}
          >
            <span className="color-dot" style={{ backgroundColor: "#16A34A" }} />
            All Subjects
          </button>

          {graphSubjects.map((subject) => {
            const active = selectedSubjectId === subject.id;
            return (
              <button
                key={subject.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`filter-chip ${active ? "is-active" : ""}`}
                onClick={() => onSelectSubject(subject.id)}
              >
                <span className="color-dot" style={{ backgroundColor: subject.color_hex }} />
                {subject.name}
              </button>
            );
          })}
        </div>

        {loading && !graph ? (
          <div style={{ height: 156 }} />
        ) : (
          <>
            <div className={`heatmap-layout ${isYear ? "is-year" : ""}`}>
              <div className="heatmap-scroll">
                <div className={`heatmap-frame ${isYear ? "is-year" : ""}`}>
                  <div className="heatmap-months" aria-hidden="true">
                    {monthLabels.map((label, idx) => (
                      <span key={idx}>{label}</span>
                    ))}
                  </div>

                  <div className="heatmap-body">
                    <div className="heatmap-weekdays" aria-hidden="true">
                      <span />
                      <span>Mon</span>
                      <span />
                      <span>Wed</span>
                      <span />
                      <span>Fri</span>
                      <span />
                    </div>

                    <div className="heatmap-grid" role="grid" aria-label="Daily activity squares">
                      {weeks.map((week, wIdx) => (
                        <div key={wIdx} className="heatmap-week" role="row">
                          {week.map((cell, dIdx) => {
                            if (!cell) {
                              return (
                                <span
                                  key={`empty-${wIdx}-${dIdx}`}
                                  className="heatmap-cell is-outside"
                                  aria-hidden="true"
                                />
                              );
                            }

                            const isSelected = selectedDate === cell.date;
                            const label = cell.is_low_energy_save
                              ? `${formatReadableDate(cell.date)}: 5-minute low-energy check-in`
                              : `${formatReadableDate(cell.date)}: ${cell.problems_solved} problems solved (intensity ${cell.intensity_level})`;

                            return (
                              <button
                                key={cell.date}
                                ref={(el) => {
                                  cellRefs.current[cell.date] = el;
                                }}
                                type="button"
                                role="gridcell"
                                tabIndex={isSelected ? 0 : -1}
                                aria-label={label}
                                aria-selected={isSelected}
                                title={label}
                                className={`heatmap-cell ${isSelected ? "is-selected" : ""} ${
                                  cell.is_low_energy_save ? "is-low-energy" : ""
                                }`}
                                style={{
                                  backgroundColor: intensityColor(
                                    accentColor,
                                    cell.intensity_level
                                  ),
                                }}
                                onClick={() => setSelectedDate(cell.date)}
                                onKeyDown={(e) => handleCellKeyDown(e, cell.date)}
                              />
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {!isYear && (
                <aside className="day-inspector" aria-label="Selected day details">
                  <div className="day-inspector-header">
                    <span className="day-inspector-date tabular-nums">
                      {selectedCell ? formatReadableDate(selectedCell.date) : "Select a day"}
                    </span>
                    <span className="mono-num day-inspector-level">
                      {selectedCell ? `L${selectedCell.intensity_level}` : ""}
                    </span>
                  </div>

                  {selectedCell ? (
                    <div className="day-inspector-body">
                      {selectedCell.is_low_energy_save ? (
                        <div className="day-inspector-status is-low-energy">
                          <ShieldCheck size={14} />
                          <span>5-minute low-energy save preserved streak</span>
                        </div>
                      ) : selectedCell.problems_solved > 0 ? (
                        <div className="day-inspector-status">
                          <strong className="mono-num">{selectedCell.problems_solved}</strong>
                          <span>
                            problem{selectedCell.problems_solved === 1 ? "" : "s"} solved
                          </span>
                        </div>
                      ) : (
                        <div className="day-inspector-status is-empty">
                          No study activity logged on this day.
                        </div>
                      )}

                      {selectedCell.subjects.length > 0 && (
                        <div className="selected-day-badges">
                          {selectedCell.subjects.map((sub) => (
                            <span key={sub.subject_id} className="day-subject-tag">
                              <span
                                className="color-dot"
                                style={{ backgroundColor: sub.color_hex }}
                              />
                              <span>{sub.name}</span>
                              <span className="mono-num">
                                {sub.problems_solved > 0 ? `${sub.problems_solved}` : "5m"}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="day-inspector-hint">
                        Use arrow keys to inspect adjacent days.
                      </div>
                    </div>
                  ) : null}
                </aside>
              )}
            </div>

            <div className="heatmap-footer">
              <div className="selected-day-bar">
                {isYear && selectedCell ? (
                  <>
                    <span className="tabular-nums">
                      <strong>{formatReadableDate(selectedCell.date)}</strong>
                      {" — "}
                      {selectedCell.is_low_energy_save ? (
                        <span style={{ color: "#92400e", fontWeight: 500 }}>
                          <ShieldCheck
                            size={13}
                            style={{ verticalAlign: "-2px", marginRight: 4 }}
                          />
                          5-minute low-energy save
                        </span>
                      ) : selectedCell.problems_solved > 0 ? (
                        `${selectedCell.problems_solved} problem${
                          selectedCell.problems_solved === 1 ? "" : "s"
                        } solved`
                      ) : (
                        "No study activity logged"
                      )}
                    </span>

                    {selectedCell.subjects.length > 0 && (
                      <div className="selected-day-badges">
                        {selectedCell.subjects.map((sub) => (
                          <span key={sub.subject_id} className="day-subject-tag">
                            <span
                              className="color-dot"
                              style={{ backgroundColor: sub.color_hex }}
                            />
                            {sub.name}
                            <span className="mono-num">
                              {sub.problems_solved > 0 ? `${sub.problems_solved}` : "5m"}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <span className="tabular-nums">
                    {graph
                      ? `${graph.summary.active_days} active days in ${graph.days}-day window`
                      : ""}
                  </span>
                )}
              </div>

              <div className="heatmap-legend" aria-label="Intensity scale">
                <span>Less</span>
                {[0, 1, 2, 3, 4].map((level) => (
                  <span
                    key={level}
                    className="legend-square"
                    style={{ backgroundColor: intensityColor(accentColor, level) }}
                    title={`Level ${level}`}
                  />
                ))}
                <span>More</span>
                <span
                  style={{
                    marginLeft: 8,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                  }}
                >
                  <span
                    className="legend-square is-low-energy"
                    style={{ backgroundColor: intensityColor(accentColor, 1) }}
                    aria-hidden="true"
                  />
                  <span>5m save</span>
                </span>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
