export interface MeterProps {
  label: string;
  value: number;
  max: number;
  /** Shown on the right, e.g. "9 of 10 projects". Defaults to "value / max". */
  valueText?: string;
}

/** Usage meter: `role="meter"`, turns `warn` at 90% or more. */
export function Meter({ label, value, max, valueText }: MeterProps) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const text = valueText ?? `${value} / ${max}`;
  return (
    <div className="ui-col" style={{ gap: 6 }}>
      <div className="ui-row" style={{ justifyContent: "space-between" }}>
        <span className="t-sm">{label}</span>
        <span className="t-codesm c-muted">{text}</span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuetext={text}
        className={pct >= 90 ? "dt-meter is-warn" : "dt-meter"}
      >
        <div className="dt-meter-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
