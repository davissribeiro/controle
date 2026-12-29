import { useMemo, useState } from 'react';
import { Card } from '@/components/ui/primitives';
import { formatCurrencyBrl } from '../utils';
import { formatSignedCurrencyBrl } from '../settlementsUtils';
import type { MonthlyExpensePoint, NetWorthPoint } from '../statsUtils';

function formatCompactMoney(val: number): string {
  if (val >= 1_000_000) {
    return `${(val / 1_000_000).toFixed(1).replace('.', ',')}M`;
  }
  if (val >= 1000) {
    return `${(val / 1000).toFixed(val >= 10_000 ? 0 : 1).replace('.', ',')}k`;
  }
  return String(Math.round(val));
}

export function MonthlyExpenseBarChart({
  points,
  selectedMonth,
  onSelectMonth,
}: {
  points: MonthlyExpensePoint[];
  selectedMonth?: string;
  onSelectMonth?: (month: string) => void;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chart = useMemo(() => {
    const width = 680;
    const height = 230;
    const padLeft = 48;
    const padRight = 16;
    const padTop = 20;
    const padBottom = 34;
    const innerW = width - padLeft - padRight;
    const innerH = height - padTop - padBottom;

    const maxVal = Math.max(...points.map((p) => p.total), 10);
    const domainMax = maxVal * 1.15;
    const nonZero = points.filter((p) => p.total > 0);
    const avg =
      nonZero.length > 0
        ? nonZero.reduce((sum, p) => sum + p.total, 0) / nonZero.length
        : 0;

    const slotW = innerW / Math.max(1, points.length);
    const barW = Math.min(44, Math.max(14, slotW * 0.6));

    const bars = points.map((pt, idx) => {
      const h = (pt.total / domainMax) * innerH;
      const x = padLeft + idx * slotW + (slotW - barW) / 2;
      const y = padTop + innerH - h;
      return {
        ...pt,
        x,
        y,
        w: barW,
        h: Math.max(pt.total > 0 ? 3 : 0, h),
        cx: padLeft + idx * slotW + slotW / 2,
      };
    });

    const yTicks = [0, 0.5, 1].map((t) => ({
      value: domainMax * t,
      y: padTop + innerH - t * innerH,
    }));

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      innerH,
      bars,
      yTicks,
      avg,
      avgY: padTop + innerH - (avg / domainMax) * innerH,
    };
  }, [points]);

  const activeBar =
    hoveredIdx != null && chart.bars[hoveredIdx]
      ? chart.bars[hoveredIdx]
      : chart.bars.find((b) => b.month === selectedMonth) ??
        chart.bars[chart.bars.length - 1];

  return (
    <Card className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Evolução mensal de gastos
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Toque ou passe o mouse em um mês para comparar os valores
          </p>
        </div>

        {activeBar ? (
          <div className="sm:text-right">
            <p className="text-lg font-semibold font-tabular text-[var(--text-primary)] leading-none">
              {formatCurrencyBrl(activeBar.total)}
            </p>
            <p className="text-xs text-[var(--text-muted)] mt-1 font-tabular">
              {activeBar.label} · {activeBar.count}{' '}
              {activeBar.count === 1 ? 'item' : 'itens'}
              {activeBar.deltaFromPrev != null
                ? ` · ${formatSignedCurrencyBrl(activeBar.deltaFromPrev)}`
                : ''}
            </p>
          </div>
        ) : null}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${chart.width} ${chart.height}`}
          role="img"
          aria-label="Gráfico de evolução mensal de gastos"
          className="w-full min-w-[320px] h-auto select-none"
        >
          {chart.yTicks.map((tick, idx) => (
            <g key={idx}>
              <line
                x1={chart.padLeft}
                x2={chart.width - chart.padRight}
                y1={tick.y}
                y2={tick.y}
                stroke="var(--border-subtle)"
                strokeWidth="1"
              />
              <text
                x={chart.padLeft - 8}
                y={tick.y + 4}
                textAnchor="end"
                fontSize="11"
                fill="var(--text-muted)"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {formatCompactMoney(tick.value)}
              </text>
            </g>
          ))}

          {chart.avg > 0 ? (
            <line
              x1={chart.padLeft}
              x2={chart.width - chart.padRight}
              y1={chart.avgY}
              y2={chart.avgY}
              stroke="#d97706"
              strokeDasharray="4 4"
              strokeWidth="1.2"
              opacity="0.65"
            />
          ) : null}

          {chart.bars.map((bar, idx) => {
            const isHighlighted = activeBar?.month === bar.month;
            return (
              <g
                key={bar.month}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => {
                  setHoveredIdx(idx);
                  onSelectMonth?.(bar.month);
                }}
              >
                <rect
                  x={bar.cx - 24}
                  y={chart.padTop}
                  width={48}
                  height={chart.innerH + 28}
                  fill="transparent"
                />
                <rect
                  x={bar.x}
                  y={bar.y}
                  width={bar.w}
                  height={bar.h}
                  rx="6"
                  fill={isHighlighted ? '#d97706' : '#f59e0b'}
                  opacity={bar.total === 0 ? 0.15 : isHighlighted ? 1 : 0.7}
                />
                <text
                  x={bar.cx}
                  y={chart.height - 10}
                  textAnchor="middle"
                  fontSize="10.5"
                  fill={isHighlighted ? 'var(--text-primary)' : 'var(--text-muted)'}
                  fontWeight={isHighlighted ? '600' : '400'}
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {bar.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </Card>
  );
}

export function NetWorthLineChart({ points }: { points: NetWorthPoint[] }) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const chart = useMemo(() => {
    if (points.length === 0) return null;
    const width = 680;
    const height = 220;
    const padLeft = 52;
    const padRight = 20;
    const padTop = 20;
    const padBottom = 34;
    const innerW = width - padLeft - padRight;
    const innerH = height - padTop - padBottom;

    const values = points.map((p) => p.total);
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const spread = maxVal - minVal;
    const pad = spread === 0 ? Math.max(100, maxVal * 0.08) : spread * 0.16;
    const domainMin = Math.max(0, minVal - pad);
    const domainMax = maxVal + pad;
    const range = domainMax - domainMin || 1;

    const xOf = (i: number) =>
      points.length === 1
        ? padLeft + innerW / 2
        : padLeft + (i / (points.length - 1)) * innerW;
    const yOf = (v: number) => padTop + innerH - ((v - domainMin) / range) * innerH;

    const coords = points.map((p, i) => ({
      ...p,
      x: xOf(i),
      y: yOf(p.total),
    }));

    const linePath = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const areaPath =
      coords.length >= 2
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
            padTop + innerH
          ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + innerH).toFixed(
            1,
          )} Z`
        : '';

    const yTicks = [0, 0.5, 1].map((t) => {
      const value = domainMin + t * range;
      return { value, y: yOf(value) };
    });

    return { width, height, padLeft, padRight, coords, linePath, areaPath, yTicks };
  }, [points]);

  if (!chart) {
    return (
      <p className="text-sm text-[var(--text-secondary)] py-6 text-center">
        Nenhum snapshot de patrimônio registrado neste período.
      </p>
    );
  }

  const active =
    selectedIdx != null && chart.coords[selectedIdx]
      ? chart.coords[selectedIdx]
      : chart.coords[chart.coords.length - 1];

  const formatUsd = (v: number) =>
    new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'USD',
    }).format(v);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <p className="text-2xl font-semibold font-tabular text-[var(--text-primary)]">
            {active.total > 0 || active.totalUsd === 0
              ? formatCurrencyBrl(active.total)
              : formatUsd(active.totalUsd)}
          </p>
          {active.total > 0 && active.totalUsd > 0 ? (
            <span className="text-sm font-semibold font-tabular text-sky-700 dark:text-sky-300">
              + {formatUsd(active.totalUsd)}
            </span>
          ) : null}
        </div>
        <p className="text-xs text-[var(--text-muted)] font-tabular">
          Referência: {active.label}
        </p>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${chart.width} ${chart.height}`}
          role="img"
          aria-label="Gráfico de evolução do patrimônio"
          className="w-full min-w-[320px] h-auto select-none"
        >
          {chart.yTicks.map((tick, idx) => (
            <g key={idx}>
              <line
                x1={chart.padLeft}
                x2={chart.width - chart.padRight}
                y1={tick.y}
                y2={tick.y}
                stroke="var(--border-subtle)"
                strokeWidth="1"
              />
              <text
                x={chart.padLeft - 8}
                y={tick.y + 4}
                textAnchor="end"
                fontSize="11"
                fill="var(--text-muted)"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {formatCompactMoney(tick.value)}
              </text>
            </g>
          ))}

          {chart.areaPath ? (
            <path d={chart.areaPath} fill="#10b981" opacity="0.2" />
          ) : null}
          {chart.coords.length >= 2 ? (
            <path
              d={chart.linePath}
              fill="none"
              stroke="#059669"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}

          {chart.coords.map((coord, idx) => {
            const isSelected = active.month === coord.month;
            return (
              <g
                key={coord.month}
                className="cursor-pointer"
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={() => setSelectedIdx(idx)}
              >
                <circle cx={coord.x} cy={coord.y} r="14" fill="transparent" />
                <circle
                  cx={coord.x}
                  cy={coord.y}
                  r={isSelected ? 5.5 : 3.5}
                  fill={isSelected ? '#059669' : 'var(--surface-card)'}
                  stroke="#059669"
                  strokeWidth="2.2"
                />
                <text
                  x={coord.x}
                  y={chart.height - 10}
                  textAnchor="middle"
                  fontSize="10.5"
                  fill="var(--text-muted)"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {coord.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {active.groups.length > 0 ? (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 pt-2 border-t border-[var(--border-subtle)]">
          {active.groups.map((g) => (
            <div
              key={g.group}
              className="rounded-xl bg-[var(--surface-canvas)] border border-[var(--border-subtle)] px-3 py-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)] font-medium">
                  {g.group}
                </span>
                {g.total > 0 ? (
                  <span className="font-tabular text-[var(--text-muted)]">
                    {g.percent}%
                  </span>
                ) : null}
              </div>
              <p className="font-semibold font-tabular text-[var(--text-primary)] mt-0.5">
                {g.total > 0 || g.totalUsd === 0
                  ? formatCurrencyBrl(g.total)
                  : formatUsd(g.totalUsd)}
              </p>
              {g.total > 0 && g.totalUsd > 0 ? (
                <p className="text-[11px] font-tabular text-sky-700 dark:text-sky-300">
                  + {formatUsd(g.totalUsd)}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
