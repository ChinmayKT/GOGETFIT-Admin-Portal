import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cn } from "../../utils/cn";
import styles from "./ClockTimePicker.module.css";

/**
 * Analog clock plus typed hour/minute fields for a 24-hour value. The clock and
 * the fields edit the same value, so each follows the other at once. Typed
 * text that is not a valid time is reported through onValidity, not applied.
 */
interface Props {
  hour24: number;
  minute: number;
  onChange: (hour24: number, minute: number) => void;
  onValidity: (valid: boolean) => void;
}

const pad = (n: number) => String(n).padStart(2, "0");
const HOUR_MARKS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTE_MARKS = Array.from({ length: 12 }, (_, i) => i * 5);
const SIZE = 216;
const C = SIZE / 2;
const R = 82;

/** Position of a mark at `step` of 12 around the face, 12 o'clock first. */
const at = (step: number, radius = R) => {
  const a = (step / 12) * 2 * Math.PI;
  return { x: C + radius * Math.sin(a), y: C - radius * Math.cos(a) };
};

export function ClockTimePicker({ hour24, minute, onChange, onValidity }: Props) {
  const [mode, setMode] = useState<"hour" | "minute">("hour");
  const isPm = hour24 >= 12;
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  // Typed text: kept apart from the value while it is being edited.
  const [hourText, setHourText] = useState<string | null>(null);
  const [minuteText, setMinuteText] = useState<string | null>(null);
  const face = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const to24 = (h12: number, pm: boolean) => (h12 % 12) + (pm ? 12 : 0);
  const setHour12 = (h: number) => onChange(to24(h, isPm), minute);
  const setMinute = (m: number) => onChange(hour24, m);

  const hourError = hourText !== null && !/^(0?[1-9]|1[0-2])$/.test(hourText) ? "Hour must be 1-12" : null;
  const minuteError = minuteText !== null && !/^[0-5]?\d$/.test(minuteText) ? "Minute must be 0-59" : null;

  function typeHour(text: string) {
    const t = text.replace(/\D/g, "").slice(0, 2);
    setHourText(t);
    const ok = /^(0?[1-9]|1[0-2])$/.test(t);
    onValidity(ok && !minuteError);
    if (ok) { setMode("hour"); setHour12(Number(t)); }
  }
  function typeMinute(text: string) {
    const t = text.replace(/\D/g, "").slice(0, 2);
    setMinuteText(t);
    const ok = /^[0-5]?\d$/.test(t) && t !== "";
    onValidity(ok && !hourError);
    if (ok) { setMode("minute"); setMinute(Number(t)); }
  }
  /** Leaving a valid field shows it padded again ("9" becomes "09"). */
  const settle = (which: "hour" | "minute") => {
    if (which === "hour" && !hourError) setHourText(null);
    if (which === "minute" && !minuteError) setMinuteText(null);
  };
  const step = (which: "hour" | "minute") => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const d = e.key === "ArrowUp" ? 1 : -1;
    if (which === "hour") { setHourText(null); setHour12(((hour12 - 1 + d + 12) % 12) + 1); }
    else { setMinuteText(null); setMinute((minute + d + 60) % 60); }
    // The other field may still hold bad text.
    onValidity(which === "hour" ? !minuteError : !hourError);
  };

  /** A click or drag on the face picks the value under the pointer. */
  function pickAt(e: PointerEvent<HTMLDivElement>, finish: boolean) {
    const box = face.current?.getBoundingClientRect();
    if (!box || !box.width) return;
    const dx = e.clientX - (box.left + box.width / 2);
    const dy = e.clientY - (box.top + box.height / 2);
    const turn = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    if (mode === "hour") {
      const h = Math.round(turn / 30) % 12 || 12;
      setHourText(null);
      setHour12(h);
      if (finish) setMode("minute");
    } else {
      setMinuteText(null);
      setMinute(Math.round(turn / 6) % 60);
    }
    onValidity(mode === "hour" ? !minuteError : !hourError);
  }

  const handStep = mode === "hour" ? hour12 % 12 : minute / 5;
  const tip = at(handStep, R - 26);
  // Arrowhead: point just short of the number, base on the hand.
  const a = (handStep / 12) * 2 * Math.PI;
  const [px, py] = [Math.cos(a), Math.sin(a)];
  const point = at(handStep, R - 16);
  const arrow = `${point.x},${point.y} ${tip.x + 5 * px},${tip.y + 5 * py} ${tip.x - 5 * px},${tip.y - 5 * py}`;
  const marks = mode === "hour" ? HOUR_MARKS : MINUTE_MARKS;

  return (
    <div className={styles.root}>
      <div className={styles.header} data-testid="clock-header">
        <button type="button" className={cn(styles.headPart, mode === "hour" && styles.headOn)} aria-label="Select hour on clock" aria-pressed={mode === "hour"} onClick={() => setMode("hour")}>
          {pad(hour12)}
        </button>
        <span className={styles.colon}>:</span>
        <button type="button" className={cn(styles.headPart, mode === "minute" && styles.headOn)} aria-label="Select minute on clock" aria-pressed={mode === "minute"} onClick={() => setMode("minute")}>
          {pad(minute)}
        </button>
        <div className={styles.period} role="radiogroup" aria-label="AM or PM">
          {[false, true].map((pm) => (
            <button key={String(pm)} type="button" role="radio" aria-checked={isPm === pm} className={cn(styles.periodBtn, isPm === pm && styles.periodOn)} onClick={() => onChange(to24(hour12, pm), minute)}>
              {pm ? "PM" : "AM"}
            </button>
          ))}
        </div>
      </div>

      <div
        ref={face}
        className={styles.face}
        style={{ width: SIZE, height: SIZE }}
        role="listbox"
        aria-label={mode === "hour" ? "Clock hours" : "Clock minutes"}
        onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture?.(e.pointerId); pickAt(e, false); }}
        onPointerMove={(e) => dragging.current && pickAt(e, false)}
        onPointerUp={(e) => { if (dragging.current) pickAt(e, true); dragging.current = false; }}
      >
        <svg className={styles.hand} width={SIZE} height={SIZE} aria-hidden="true">
          <line x1={C} y1={C} x2={tip.x} y2={tip.y} />
          <circle cx={C} cy={C} r={3.5} />
          {/* An arrowhead pointing at the number, not a disc over it. */}
          <polygon className={styles.arrow} points={arrow} />
        </svg>
        <div key={mode} className={styles.marks}>
          {marks.map((n, i) => {
            const p = at(i);
            const selected = mode === "hour" ? n === hour12 : n === minute;
            return (
              <button
                key={n}
                type="button"
                role="option"
                aria-selected={selected}
                aria-label={mode === "hour" ? `${n} o'clock` : `${pad(n)} minutes`}
                className={cn(styles.mark, selected && styles.markOn)}
                style={{ left: p.x, top: p.y }}
                // The face handles the pointer; this keeps keyboard and clicks working.
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  if (mode === "hour") { setHourText(null); setHour12(n); setMode("minute"); }
                  else { setMinuteText(null); setMinute(n); }
                  onValidity(mode === "hour" ? !minuteError : !hourError);
                }}
              >
                {mode === "hour" ? n : pad(n)}
              </button>
            );
          })}
        </div>
      </div>

      <div className={styles.manual}>
        <label className={styles.inputBox}>
          <span>Hour</span>
          <input aria-label="Hour" inputMode="numeric" maxLength={2} value={hourText ?? pad(hour12)} aria-invalid={!!hourError} className={cn(hourError && styles.invalid)}
            onFocus={(e) => { setMode("hour"); e.target.select(); }} onChange={(e) => typeHour(e.target.value)} onBlur={() => settle("hour")} onKeyDown={step("hour")} />
        </label>
        <span className={styles.colonSmall}>:</span>
        <label className={styles.inputBox}>
          <span>Minute</span>
          <input aria-label="Minute" inputMode="numeric" maxLength={2} value={minuteText ?? pad(minute)} aria-invalid={!!minuteError} className={cn(minuteError && styles.invalid)}
            onFocus={(e) => { setMode("minute"); e.target.select(); }} onChange={(e) => typeMinute(e.target.value)} onBlur={() => settle("minute")} onKeyDown={step("minute")} />
        </label>
      </div>
      {(hourError || minuteError) && <p className={styles.error} role="alert">{hourError ?? minuteError}</p>}
    </div>
  );
}
