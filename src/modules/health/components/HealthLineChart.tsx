import { useMemo, useState } from 'react';
import { Card, cn } from '@/components/ui/primitives';
import { formatDateLongPtBr, type ChartDataPoint } from '../utils';

interface HealthLineChartProps {
  title: string;
  subtitle?: string;
  points: ChartDataPoint[];
  unitSuffix: string;
  strokeColor: string;
  fillColor: string;
  formatTick: (value: number) => string;
  emptyMessage: string;
  referenceLine?: { value: number; label: string };
}

export function HealthLineChart({
  title,
  subtitle,
  points,
  unitSuffix,
  strokeColor,
  fillColor,
  formatTick,
  emptyMessage,
  referenceLine,
}: HealthLineChartProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const chart = useMemo(() => {
    if (points.length === 0) return null;

    const width = 680;
    const height = 240;
    const padLeft = 52;
    const padRight = 20;
    const padTop = 20;
    const padBottom = 34;
    const innerW = width - padLeft - padRight;
    const innerH = height - padTop - padBottom;

    const values = points.map((p) => p.value);
    const average = values.reduce((a, b) => a + b, 0) / values.length;

    let minVal = Math.min(...values);
    let maxVal = Math.max(...values);
    if (referenceLine) {
      minVal = Math.min(minVal, referenceLine.value);
      maxVal = Math.max(maxVal, referenceLine.value);
    }

    const spread = maxVal - minVal;
    const padding = spread === 0 ? Math.max(1, maxVal * 0.05) : spread * 0.16;
    const domainMin = Math.max(0, minVal - padding);
    const domainMax = maxVal + padding;
    const domainRange = domainMax - domainMin || 1;

    const xOf = (index: number) =>
      points.length === 1
        ? padLeft + innerW / 2
        : padLeft + (index / (points.length - 1)) * innerW;

    const yOf = (val: number) =>
      padTop + innerH - ((val - domainMin) / domainRange) * innerH;

    const coords = points.map((point, index) => ({
      ...point,
      x: xOf(index),
      y: yOf(point.value),
    }));

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');

    const areaPath =
      coords.length >= 2
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
            padTop + innerH
          ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + innerH).toFixed(
            1,
          )} Z`
        : '';

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const value = domainMin + t * domainRange;
      return { value, y: yOf(value) };
    });

    const maxXLabels = 6;
    const step = Math.max(1, Math.ceil(coords.length / maxXLabels));
    const xTicks = coords.filter(
      (_, idx) => idx === 0 || idx === coords.length - 1 || idx % step === 0,
    );

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      innerW,
      innerH,
      coords,
      linePath,
      areaPath,
      yTicks,
      xTicks,
      average,
      averageY: yOf(average),
      refY: referenceLine ? yOf(referenceLine.value) : null,
      minVal: Math.min(...values),
      maxVal: Math.max(...values),
    };
  }, [points, referenceLine]);

  const activePoint =
    chart && selectedIndex != null && chart.coords[selectedIndex]
      ? chart.coords[selectedIndex]
      : chart
        ? chart.coords[chart.coords.length - 1]
        : null;

  return (
    <Card className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            {title}
          </h3>
          {subtitle ? (
            <p className="text-xs text-[var(--text-muted)]">{subtitle}</p>
          ) : null}
        </div>

        {activePoint ? (
          <div className="sm:text-right">
            <p className="text-lg font-semibold font-tabular text-[var(--text-primary)] leading-none">
              {activePoint.displayValue}
            </p>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {formatDateLongPtBr(activePoint.date)}
              {activePoint.secondary ? ` · ${activePoint.secondary}` : ''}
            </p>
          </div>
        ) : null}
      </div>

      {!chart || points.length < 1 ? (
        <div className="py-12 text-center text-sm text-[var(--text-secondary)]">
          {emptyMessage}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chart.width} ${chart.height}`}
              role="img"
              aria-label={`Gráfico de ${title}`}
              className="w-full min-w-[320px] h-auto select-none"
            >
              {/* Horizontal grid lines & Y labels */}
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
                    {formatTick(tick.value)}
                  </text>
                </g>
              ))}

              {/* Reference line */}
              {referenceLine && chart.refY != null ? (
                <g>
                  <line
                    x1={chart.padLeft}
                    x2={chart.width - chart.padRight}
                    y1={chart.refY}
                    y2={chart.refY}
                    stroke="var(--text-muted)"
                    strokeDasharray="4 4"
                    strokeWidth="1.2"
                    opacity="0.7"
                  />
                  <text
                    x={chart.width - chart.padRight}
                    y={chart.refY - 5}
                    textAnchor="end"
                    fontSize="10"
                    fill="var(--text-muted)"
                  >
                    {referenceLine.label}
                  </text>
                </g>
              ) : null}

              {/* Average dashed line when >= 2 points */}
              {chart.coords.length >= 2 ? (
                <line
                  x1={chart.padLeft}
                  x2={chart.width - chart.padRight}
                  y1={chart.averageY}
                  y2={chart.averageY}
                  stroke={strokeColor}
                  strokeDasharray="3 5"
                  strokeWidth="1.2"
                  opacity="0.55"
                />
              ) : null}

              {/* Area fill */}
              {chart.areaPath ? (
                <path d={chart.areaPath} fill={fillColor} opacity="0.22" />
              ) : null}

              {/* Line path */}
              {chart.coords.length >= 2 ? (
                <path
                  d={chart.linePath}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}

              {/* X labels */}
              {chart.xTicks.map((tick) => (
                <text
                  key={tick.date}
                  x={tick.x}
                  y={chart.height - 10}
                  textAnchor="middle"
                  fontSize="11"
                  fill="var(--text-muted)"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {tick.label}
                </text>
              ))}

              {/* Interactive dots */}
              {chart.coords.map((coord, idx) => {
                const isSelected = activePoint?.date === coord.date;
                return (
                  <g
                    key={coord.date}
                    className="cursor-pointer"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => setSelectedIndex(idx)}
                  >
                    <circle cx={coord.x} cy={coord.y} r="14" fill="transparent" />
                    <circle
                      cx={coord.x}
                      cy={coord.y}
                      r={isSelected ? 5.5 : 3.5}
                      fill={isSelected ? strokeColor : 'var(--surface-card)'}
                      stroke={strokeColor}
                      strokeWidth="2.2"
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="pt-3 border-t border-[var(--border-subtle)] grid grid-cols-3 gap-3 text-xs">
            <div>
              <p className="text-[var(--text-muted)]">Mínimo</p>
              <p className="font-semibold font-tabular text-[var(--text-primary)] mt-0.5">
                {formatTick(chart.minVal)} {unitSuffix}
              </p>
            </div>
            <div>
              <p className="text-[var(--text-muted)]">Média</p>
              <p className="font-semibold font-tabular text-[var(--text-primary)] mt-0.5">
                {formatTick(chart.average)} {unitSuffix}
              </p>
            </div>
            <div>
              <p className="text-[var(--text-muted)]">Máximo</p>
              <p className="font-semibold font-tabular text-[var(--text-primary)] mt-0.5">
                {formatTick(chart.maxVal)} {unitSuffix}
              </p>
            </div>
          </div>

          {points.length === 1 ? (
            <p className={cn('text-xs text-[var(--text-muted)]')}>
              Adicione mais um dia com registro para visualizar a linha de evolução.
            </p>
          ) : null}
        </div>
      )}
    </Card>
  );
}
