import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES } from "./categories.js";

const WIDTH = 720;
const HEIGHT = 380;
const PAD_LEFT = 56;
const PAD_RIGHT = 28;
const PAD_TOP = 12;
const PAD_BOTTOM = 30;
const CHART_HEIGHT = HEIGHT - PAD_TOP - PAD_BOTTOM;
const BASELINE = PAD_TOP + CHART_HEIGHT;
const ANIMATION_MS = 750;

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

// Round a raw tick step up to a "nice" number (1, 2, or 5 × 10^n) so the
// y-axis shows clean values like ₱0, ₱100, ₱200 instead of ₱111, ₱223.
function niceStep(raw) {
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return nice * mag;
}

function formatPeso(value) {
  if (value >= 1000) {
    return `₱${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`;
  }
  return Number.isInteger(value) ? `₱${value}` : `₱${value.toFixed(2)}`;
}

function formatDay(date) {
  const today = new Date();
  const isToday =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();
  if (isToday) return "Today";
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function dayKey(id) {
  const date = new Date(id);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function ExpenseChart({ expenses }) {
  const [activeDay, setActiveDay] = useState(null);
  const [hoveredCategory, setHoveredCategory] = useState(null);
  const [pinnedCategory, setPinnedCategory] = useState(null);
  const svgRef = useRef(null);

  const chartWidth = WIDTH - PAD_LEFT - PAD_RIGHT;

  // Group expenses into days (expense.id is a Date.now() timestamp), then
  // split each day's total into per-category segments for stacked bars.
  const { dayBars, axisMax, step, legend } = useMemo(() => {
    const byDay = new Map();
    expenses.forEach((expense) => {
      const key = dayKey(expense.id);
      if (!byDay.has(key)) {
        byDay.set(key, {
          key,
          date: new Date(expense.id),
          totals: Object.fromEntries(
            CATEGORIES.map((category) => [category.name, 0]),
          ),
          total: 0,
        });
      }
      const day = byDay.get(key);
      if (expense.category in day.totals) {
        day.totals[expense.category] += expense.amount;
      } else {
        day.totals.Others += expense.amount;
      }
      day.total += expense.amount;
    });

    const days = [...byDay.values()].sort((a, b) =>
      a.key < b.key ? -1 : 1,
    );
    const maxTotal = Math.max(1, ...days.map((day) => day.total));
    const step = niceStep(maxTotal / 5);
    const axisMax = Math.max(step, Math.ceil(maxTotal / step) * step);
    const yFor = (value) =>
      PAD_TOP + CHART_HEIGHT - (value / axisMax) * CHART_HEIGHT;

    const count = days.length;
    const band = count > 0 ? chartWidth / count : chartWidth;
    const barWidth = Math.min(band * 0.62, 72);

    const dayBars = days.map((day, index) => {
      const x = PAD_LEFT + index * band + (band - barWidth) / 2;
      let cumulative = 0;
      const segments = CATEGORIES.map((category) => {
        const value = day.totals[category.name] ?? 0;
        const top = yFor(cumulative + value);
        const height = yFor(cumulative) - top;
        cumulative += value;
        return { ...category, value, height };
      }).filter((segment) => segment.value > 0);
      return { ...day, x, barWidth, segments };
    });

    const running = Object.fromEntries(
      CATEGORIES.map((category) => [category.name, 0]),
    );
    expenses.forEach((expense) => {
      if (expense.category in running) {
        running[expense.category] += expense.amount;
      } else {
        running.Others += expense.amount;
      }
    });
    const legend = CATEGORIES.map((category) => ({
      name: category.name,
      color: category.color,
      total: running[category.name],
    })).sort((a, b) => b.total - a.total);

    return { dayBars, axisMax, step, legend };
  }, [expenses, chartWidth]);

  // Segment heights tween from their previous values on every data change,
  // so bars grow/shrink smoothly as expenses are added or removed.
  const [renderBars, setRenderBars] = useState(() =>
    dayBars.map((day) => ({
      ...day,
      segments: day.segments.map((segment) => ({ ...segment, height: 0 })),
    })),
  );
  const previousBars = useRef([]);

  useEffect(() => {
    const from = new Map();
    previousBars.current.forEach((day) => {
      day.segments.forEach((segment) => {
        from.set(`${day.key}|${segment.name}`, segment.height);
      });
    });
    const start = performance.now();
    let frame;

    const tick = (now) => {
      const t = Math.min(1, (now - start) / ANIMATION_MS);
      const eased = easeOutCubic(t);

      setRenderBars(
        dayBars.map((day) => ({
          ...day,
          segments: day.segments.map((segment) => {
            const origin = from.get(`${day.key}|${segment.name}`) ?? 0;
            return {
              ...segment,
              height: origin + (segment.height - origin) * eased,
            };
          }),
        })),
      );

      if (t < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        previousBars.current = dayBars;
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [dayBars]);

  const yFor = (value) =>
    PAD_TOP + CHART_HEIGHT - (value / axisMax) * CHART_HEIGHT;

  const yTicks = [];
  for (let value = 0; value <= axisMax + step / 2; value += step) {
    const rounded = Math.round(value * 100) / 100;
    yTicks.push({ value: rounded, y: yFor(rounded) });
  }

  function handlePointerMove(event) {
    if (!dayBars.length) return;
    const svg = svgRef.current;
    if (!svg) return;

    const rect = svg.getBoundingClientRect();
    // Account for preserveAspectRatio letterboxing so hover stays accurate.
    const scale = Math.min(rect.width / WIDTH, rect.height / HEIGHT);
    const offsetX = (rect.width - WIDTH * scale) / 2;
    const x = (event.clientX - rect.left - offsetX) / scale;

    let nearest = 0;
    let nearestDistance = Infinity;
    dayBars.forEach((day, index) => {
      const center = day.x + day.barWidth / 2;
      const distance = Math.abs(center - x);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = index;
      }
    });
    setActiveDay(nearest);
  }

  const activeBar = activeDay !== null ? dayBars[activeDay] : null;
  const tooltipLeft = activeBar
    ? ((activeBar.x + activeBar.barWidth / 2) / WIDTH) * 100
    : 0;
  const clampedTooltipLeft = Math.min(Math.max(tooltipLeft, 14), 80);

  const activeCategory = hoveredCategory ?? pinnedCategory;
  const isDimmed = (name) =>
    activeCategory !== null && activeCategory !== name;

  // Label every day when there are few; otherwise just the ends and middle.
  const xLabelIndexes =
    dayBars.length <= 8
      ? dayBars.map((_, index) => index)
      : [0, Math.floor((dayBars.length - 1) / 2), dayBars.length - 1];

  return (
    <section
      className="spendingChart card"
      aria-labelledby="spending-chart-title"
    >
      <div className="spendingChartHeading">
        <div>
          <span className="cardEyebrow">01 — Analytics</span>
          <h2 id="spending-chart-title">Daily spending</h2>
          <p>Total spent per day, stacked by category.</p>
        </div>
        <span className="chartPeriod">
          <span className="liveDot" />
          Live
        </span>
      </div>

      <ul className="chartLegend" aria-label="Category totals">
        {legend.map((item) => (
          <li key={item.name}>
            <button
              type="button"
              className={`legendChip${activeCategory === item.name ? " active" : ""}`}
              aria-pressed={pinnedCategory === item.name}
              onMouseEnter={() => setHoveredCategory(item.name)}
              onMouseLeave={() => setHoveredCategory(null)}
              onFocus={() => setHoveredCategory(item.name)}
              onBlur={() => setHoveredCategory(null)}
              onClick={() =>
                setPinnedCategory((current) =>
                  current === item.name ? null : item.name,
                )
              }
            >
              <span
                className="legendDot"
                style={{ backgroundColor: item.color }}
              />
              {item.name}
              <strong>₱{item.total.toFixed(0)}</strong>
            </button>
          </li>
        ))}
      </ul>

      <div className="lineChartWrap">
        {dayBars.length === 0 ? (
          <p className="chartEmpty">
            Add your first expense to see your daily spending.
          </p>
        ) : (
          <svg
            ref={svgRef}
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="lineChart"
            role="img"
            aria-label={`Daily spending across ${dayBars.length} day${dayBars.length === 1 ? "" : "s"}`}
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setActiveDay(null)}
          >
            {yTicks.map((tick) => (
              <g key={tick.y}>
                <line
                  x1={PAD_LEFT}
                  x2={WIDTH - PAD_RIGHT}
                  y1={tick.y}
                  y2={tick.y}
                  className="chartGridLine"
                />
                <text
                  x={PAD_LEFT - 10}
                  y={tick.y + 4}
                  textAnchor="end"
                  className="chartAxisLabel"
                >
                  {formatPeso(tick.value)}
                </text>
              </g>
            ))}

            {renderBars.map((day) => (
              <g key={day.key}>
                {day.segments.map((segment, segmentIndex) => {
                  const isTop = segmentIndex === day.segments.length - 1;
                  const belowHeight = day.segments
                    .slice(0, segmentIndex)
                    .reduce((sum, s) => sum + s.height, 0);
                  const y = BASELINE - belowHeight - segment.height;
                  return (
                    <rect
                      key={segment.name}
                      x={day.x}
                      y={y}
                      width={day.barWidth}
                      height={Math.max(0, segment.height)}
                      rx={isTop ? 4 : 0}
                      fill={segment.color}
                      opacity={isDimmed(segment.name) ? 0.15 : 0.9}
                    />
                  );
                })}
              </g>
            ))}

            {xLabelIndexes.map((index) => {
              const day = dayBars[index];
              const labelX = day.x + day.barWidth / 2;
              const anchor =
                index === 0
                  ? "start"
                  : index === dayBars.length - 1
                    ? "end"
                    : "middle";
              return (
                <text
                  key={day.key}
                  x={anchor === "start" ? PAD_LEFT : anchor === "end" ? WIDTH - PAD_RIGHT : labelX}
                  y={HEIGHT - 12}
                  textAnchor={anchor}
                  className="chartAxisLabel"
                >
                  {formatDay(day.date)}
                </text>
              );
            })}

            {activeBar && (
              <g className="chartGuide">
                <line
                  x1={activeBar.x + activeBar.barWidth / 2}
                  x2={activeBar.x + activeBar.barWidth / 2}
                  y1={PAD_TOP}
                  y2={BASELINE}
                  className="chartGuideLine"
                />
                {activeBar.segments.map((segment) => {
                  const belowHeight = activeBar.segments
                    .slice(0, activeBar.segments.indexOf(segment))
                    .reduce((sum, s) => sum + s.height, 0);
                  return (
                    <circle
                      key={segment.name}
                      cx={activeBar.x + activeBar.barWidth / 2}
                      cy={BASELINE - belowHeight - segment.height / 2}
                      r="4"
                      className="chartGuideDot"
                      style={{ fill: segment.color }}
                    />
                  );
                })}
              </g>
            )}
          </svg>
        )}

        {activeBar && (
          <div
            className="chartTooltip"
            style={{ left: `${clampedTooltipLeft}%` }}
          >
            <strong>
              {formatDay(activeBar.date)} · ₱{activeBar.total.toFixed(2)}
            </strong>
            <ul className="tooltipRows">
              {activeBar.segments
                .map((segment) => ({
                  name: segment.name,
                  color: segment.color,
                  value: segment.value,
                }))
                .sort((a, b) => b.value - a.value)
                .map((row) => (
                  <li key={row.name}>
                    <span
                      className="legendDot"
                      style={{ backgroundColor: row.color }}
                    />
                    {row.name}
                    <span className="tooltipValue">
                      ₱{row.value.toFixed(0)}
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

export default ExpenseChart;
