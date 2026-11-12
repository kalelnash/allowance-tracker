import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES } from "./categories.js";

const WIDTH = 720;
const HEIGHT = 380;
const PAD_LEFT = 56;
const PAD_RIGHT = 120;
const PAD_TOP = 12;
const PAD_BOTTOM = 30;
const CHART_HEIGHT = HEIGHT - PAD_TOP - PAD_BOTTOM;
const BASELINE = PAD_TOP + CHART_HEIGHT;
const ANIMATION_MS = 750;

function toSmoothPath(points) {
  if (points.length < 2) return "";

  let path = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    path += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
  }
  return path;
}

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

function ExpenseChart({ expenses }) {
  const [activeIndex, setActiveIndex] = useState(null);
  const [hoveredCategory, setHoveredCategory] = useState(null);
  const [pinnedCategory, setPinnedCategory] = useState(null);
  const svgRef = useRef(null);
  const pulseRefs = useRef([]);

  const chartWidth = WIDTH - PAD_LEFT - PAD_RIGHT;

  // One cumulative series per category. Every expense index produces a
  // snapshot of all four running totals, so the lines share the same x-axis.
  const { series, axisMax, step, legend } = useMemo(() => {
    const running = Object.fromEntries(
      CATEGORIES.map((category) => [category.name, 0]),
    );
    const snapshots = expenses.map((expense) => {
      if (expense.category in running) {
        running[expense.category] += expense.amount;
      }
      return { ...running };
    });

    const maxTotal = Math.max(1, ...Object.values(running));
    const step = niceStep(maxTotal / 5);
    const axisMax = Math.max(step, Math.ceil(maxTotal / step) * step);
    const xFor = (index) =>
      expenses.length <= 1
        ? PAD_LEFT + chartWidth / 2
        : PAD_LEFT + (index / (expenses.length - 1)) * chartWidth;
    const yFor = (value) =>
      PAD_TOP + CHART_HEIGHT - (value / axisMax) * CHART_HEIGHT;

    const series = CATEGORIES.map((category) => ({
      ...category,
      points: snapshots.map((snapshot, index) => ({
        x: xFor(index),
        y: yFor(snapshot[category.name]),
        total: snapshot[category.name],
        index,
      })),
    }));

    const legend = CATEGORIES.map((category) => ({
      name: category.name,
      color: category.color,
      total: running[category.name],
    })).sort((a, b) => b.total - a.total);

    return { series, axisMax, step, legend };
  }, [expenses, chartWidth]);

  // Points tween from the previous positions (or the baseline for new ones)
  // on every data change, so all lines morph in real time.
  const [renderSeries, setRenderSeries] = useState(() =>
    series.map((s) => ({
      ...s,
      points: s.points.map((point) => ({ ...point, y: BASELINE })),
    })),
  );
  const previousSeries = useRef([]);

  useEffect(() => {
    const from = previousSeries.current;
    const start = performance.now();
    let frame;

    const tick = (now) => {
      const t = Math.min(1, (now - start) / ANIMATION_MS);
      const eased = easeOutCubic(t);

      setRenderSeries(
        series.map((s, seriesIndex) => ({
          ...s,
          points: s.points.map((point, pointIndex) => {
            const origin = from[seriesIndex]?.points?.[pointIndex];
            const startX = origin ? origin.x : point.x;
            const startY = origin ? origin.y : BASELINE;
            return {
              ...point,
              x: startX + (point.x - startX) * eased,
              y: startY + (point.y - startY) * eased,
            };
          }),
        })),
      );

      if (t < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        previousSeries.current = series;
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [series]);

  const yFor = (value) =>
    PAD_TOP + CHART_HEIGHT - (value / axisMax) * CHART_HEIGHT;

  const yTicks = [];
  for (let value = 0; value <= axisMax + step / 2; value += step) {
    const rounded = Math.round(value * 100) / 100;
    yTicks.push({ value: rounded, y: yFor(rounded) });
  }

  // Hit-testing only needs one series — all share the same x per index.
  const hitPoints = renderSeries[0]?.points ?? [];

  function handlePointerMove(event) {
    if (!hitPoints.length) return;
    const svg = svgRef.current;
    if (!svg) return;

    const rect = svg.getBoundingClientRect();
    // Account for preserveAspectRatio letterboxing so hover stays accurate.
    const scale = Math.min(rect.width / WIDTH, rect.height / HEIGHT);
    const offsetX = (rect.width - WIDTH * scale) / 2;
    const x = (event.clientX - rect.left - offsetX) / scale;

    let nearest = 0;
    let nearestDistance = Infinity;
    hitPoints.forEach((point, index) => {
      const distance = Math.abs(point.x - x);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = index;
      }
    });
    setActiveIndex(nearest);
  }

  const hasAnyLine = renderSeries.some((s) => s.points.length > 1);
  const activePoint =
    activeIndex !== null ? hitPoints[activeIndex] : null;
  const tooltipLeft = activePoint ? (activePoint.x / WIDTH) * 100 : 0;
  const clampedTooltipLeft = Math.min(Math.max(tooltipLeft, 14), 80);
  const tooltipRows = activeIndex !== null
    ? renderSeries
        .map((s) => ({
          name: s.name,
          color: s.color,
          total: s.points[activeIndex]?.total ?? 0,
        }))
        .filter((row) => row.total > 0)
        .sort((a, b) => b.total - a.total)
    : [];

  // Right-margin labels: each line's name and latest total, colored to
  // match, nudged apart vertically so labels never collide.
  const endLabels = renderSeries
    .map((s) => {
      const last = s.points[s.points.length - 1];
      if (!last || s.points.length < 2) return null;
      return { name: s.name, color: s.color, total: last.total, y: last.y };
    })
    .filter(Boolean)
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < endLabels.length; i += 1) {
    if (endLabels[i].y - endLabels[i - 1].y < 15) {
      endLabels[i].y = endLabels[i - 1].y + 15;
    }
  }
  const labelOverflow =
    endLabels.length > 0
      ? endLabels[endLabels.length - 1].y - (BASELINE - 8)
      : 0;
  if (labelOverflow > 0) {
    endLabels.forEach((label) => {
      label.y = Math.max(PAD_TOP + 4, label.y - labelOverflow);
    });
  }

  // One rAF loop drives a pulse dot along every visible line, phase-offset
  // so they don't travel in sync.
  useEffect(() => {
    if (!hasAnyLine) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const svg = svgRef.current;
    if (!svg) return;
    const paths = Array.from(svg.querySelectorAll(".chartLine"));
    const pulses = pulseRefs.current.filter(Boolean);
    if (!paths.length || !pulses.length) return;

    const DURATION = 7000;
    const start = performance.now();
    let frame;

    const tick = (now) => {
      paths.forEach((path, index) => {
        const pulse = pulses[index];
        if (!pulse) return;
        const phase = (index * 1.7) % 1;
        const t = (((now - start) / DURATION + phase) % 1);
        const point = path.getPointAtLength(t * path.getTotalLength());
        pulse.setAttribute("cx", point.x);
        pulse.setAttribute("cy", point.y);
      });
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [hasAnyLine]);

  const activeCategory = hoveredCategory ?? pinnedCategory;
  const isDimmed = (name) =>
    activeCategory !== null && activeCategory !== name;

  return (
    <section
      className="spendingChart card"
      aria-labelledby="spending-chart-title"
    >
      <div className="spendingChartHeading">
        <div>
          <span className="cardEyebrow">01 — Analytics</span>
          <h2 id="spending-chart-title">Spending by category</h2>
          <p>Cumulative spend per category, in the order you logged it.</p>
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
        {renderSeries.every((s) => s.points.length === 0) ? (
          <p className="chartEmpty">
            Add your first expense to see the trend lines.
          </p>
        ) : (
          <svg
            ref={svgRef}
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="lineChart"
            role="img"
            aria-label={`Cumulative spending by category across ${expenses.length} expenses`}
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setActiveIndex(null)}
          >
            <defs>
              {renderSeries.map((s) => (
                <radialGradient
                  key={s.name}
                  id={`sphere-${s.name.toLowerCase()}`}
                  cx="35%"
                  cy="30%"
                  r="80%"
                >
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
                  <stop offset="45%" stopColor={s.color} />
                  <stop offset="100%" stopColor={s.color} stopOpacity="0.45" />
                </radialGradient>
              ))}
            </defs>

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

            {renderSeries.map((s, seriesIndex) => {
              const dimmed = isDimmed(s.name);
              const path = toSmoothPath(s.points);
              const lastPoint = s.points[s.points.length - 1];
              const lineVisible = s.points.length > 1;
              const isTopCategory = legend[0]?.name === s.name;

              return (
                <g
                  key={s.name}
                  className="seriesGroup"
                  style={{ opacity: dimmed ? 0.15 : 1 }}
                >
                  {lineVisible && (
                    <path
                      d={path}
                      fill="none"
                      className="chartLineDepth"
                      stroke={s.color}
                      strokeWidth={isTopCategory ? 4.6 : 3.8}
                      transform="translate(5 5)"
                    />
                  )}
                  {lineVisible && (
                    <path
                      d={path}
                      fill="none"
                      className="chartLine"
                      stroke={s.color}
                      strokeWidth={isTopCategory ? 3 : 2.2}
                    />
                  )}
                  {lineVisible && (
                    <circle
                      ref={(el) => {
                        pulseRefs.current[seriesIndex] = el;
                      }}
                      className="chartPulse"
                      r="4"
                      fill={`url(#sphere-${s.name.toLowerCase()})`}
                      cx={s.points[0].x}
                      cy={s.points[0].y}
                    />
                  )}
                  {lastPoint && (
                    <circle
                      cx={lastPoint.x}
                      cy={lastPoint.y}
                      r={isTopCategory ? 5.5 : 4.5}
                      className="chartEndDot"
                      fill={`url(#sphere-${s.name.toLowerCase()})`}
                    />
                  )}
                </g>
              );
            })}

            {endLabels.map((label) => (
              <text
                key={label.name}
                x={WIDTH - PAD_RIGHT + 8}
                y={label.y + 3.5}
                className="chartEndLabel"
                style={{ fill: label.color }}
              >
                {label.name} {formatPeso(label.total)}
              </text>
            ))}

            {activePoint && (
              <g className="chartGuide">
                <line
                  x1={activePoint.x}
                  x2={activePoint.x}
                  y1={PAD_TOP}
                  y2={BASELINE}
                  className="chartGuideLine"
                />
                {renderSeries.map((s) => {
                  const point = s.points[activeIndex];
                  if (!point) return null;
                  return (
                    <circle
                      key={s.name}
                      cx={point.x}
                      cy={point.y}
                      r="4.5"
                      className="chartGuideDot"
                      style={{ fill: s.color }}
                    />
                  );
                })}
              </g>
            )}

            <text x={PAD_LEFT} y={HEIGHT - 12} className="chartAxisLabel">
              First
            </text>
            <text
              x={WIDTH - PAD_RIGHT}
              y={HEIGHT - 12}
              textAnchor="end"
              className="chartAxisLabel"
            >
              Latest
            </text>
          </svg>
        )}

        {activePoint && (
            <div
              className="chartTooltip"
              style={{ left: `${clampedTooltipLeft}%` }}
            >
              <strong>{expenses[activeIndex]?.name ?? "Expense"}</strong>
              <ul className="tooltipRows">
                {tooltipRows.map((row) => (
                  <li key={row.name}>
                    <span
                      className="legendDot"
                      style={{ backgroundColor: row.color }}
                    />
                    {row.name}
                    <span className="tooltipValue">
                      ₱{row.total.toFixed(0)}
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
