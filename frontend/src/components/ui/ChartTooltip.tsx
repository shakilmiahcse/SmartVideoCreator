import React from 'react';

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number | string; color?: string }>;
  label?: string;
  isLight: boolean;
  unit?: string;
  valueLabel?: string;
}

export const ChartTooltip: React.FC<ChartTooltipProps> = ({
  active,
  payload,
  label,
  isLight,
  unit = '',
  valueLabel,
}) => {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0];
  const rawVal = item.value;
  const formatted =
    typeof rawVal === 'number' ? rawVal.toLocaleString() : String(rawVal ?? '');

  return (
    <div
      style={{
        backgroundColor: isLight ? '#FFFFFF' : '#0F1524',
        border: `1px solid ${isLight ? '#CBD5E1' : '#2D3B55'}`,
        color: isLight ? '#0F172A' : '#F8FAFC',
        boxShadow: isLight
          ? '0 10px 25px -5px rgba(15, 23, 42, 0.14)'
          : '0 12px 28px -5px rgba(0, 0, 0, 0.65)',
      }}
      className="rounded-xl px-3.5 py-2.5 text-xs"
    >
      <div
        style={{ color: isLight ? '#475569' : '#94A3B8' }}
        className="font-bold text-[11px]"
      >
        {label}
      </div>
      <div className="mt-1 flex items-center gap-2">
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: isLight ? '#65A30D' : '#C8FF00' }}
        />
        <span style={{ color: isLight ? '#334155' : '#CBD5E1' }} className="capitalize">
          {valueLabel || item.name || 'Value'}:
        </span>
        <span
          style={{ color: isLight ? '#0F172A' : '#C8FF00' }}
          className="font-mono font-extrabold"
        >
          {formatted}
          {unit}
        </span>
      </div>
    </div>
  );
};
