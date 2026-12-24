import { useEffect, useId, useRef, useState } from "react";
import { addDays, addMonths, differenceInCalendarDays, format, getDaysInMonth, isSameMonth, startOfMonth, startOfWeek } from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { cn } from "../../utils/cn";
import { utcToZoned } from "./logic";
import { ClockTimePicker } from "./ClockTimePicker";
import styles from "./DateTimePicker.module.css";

/**
 * Wall-clock values are "yyyy-MM-ddTHH:mm" strings in the announcement's zone,
 * exactly what the old datetime-local input produced. The picker only edits that
 * string; converting it to UTC stays in the form model.
 */
interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  timezone: string;
  zoneLabel: string;
  /** Days before this "yyyy-MM-dd" cannot be picked. */
  minDate?: string;
  /** "HH:mm" used when a day is picked before any time. */
  defaultTime: string;
  error?: boolean;
}

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const pad = (n: number) => String(n).padStart(2, "0");

/** A calendar day as a local Date; only its y/m/d are ever read. */
const dayOf = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const ymdOf = (d: Date) => format(d, "yyyy-MM-dd");

function split(value: string) {
  if (!value) return null;
  const [date, time = "00:00"] = value.split("T");
  const [h, m] = time.split(":").map(Number);
  return { date, hour24: h, minute: m };
}

/** "Fri, 01 Jan 2027" and "12:00 AM" for a wall-clock value. */
function describeLocal(value: string): { date: string; time: string } | null {
  const v = split(value);
  if (!v) return null;
  const h12 = v.hour24 % 12 === 0 ? 12 : v.hour24 % 12;
  return { date: format(dayOf(v.date), "EEE, dd MMM yyyy"), time: `${pad(h12)}:${pad(v.minute)} ${v.hour24 < 12 ? "AM" : "PM"}` };
}

export function DateTimePicker({ label, value, onChange, timezone, zoneLabel, minDate, defaultTime, error }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const today = utcToZoned(new Date().toISOString(), timezone).slice(0, 10);
  const current = split(value);
  const [month, setMonth] = useState(() => startOfMonth(dayOf(current?.date ?? minDate ?? today)));
  // Edits happen on a draft: Apply writes it to the field, Cancel drops it.
  const [dh, dm] = defaultTime.split(":").map(Number);
  const [draft, setDraft] = useState({ date: current?.date ?? null as string | null, hour24: current?.hour24 ?? dh, minute: current?.minute ?? dm });
  const [timeValid, setTimeValid] = useState(true);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  function openPanel() {
    setDraft({ date: current?.date ?? null, hour24: current?.hour24 ?? dh, minute: current?.minute ?? dm });
    setTimeValid(true);
    // Opening shows the month of the chosen day.
    setMonth(startOfMonth(dayOf(current?.date ?? minDate ?? today)));
    setOpen(true);
  }
  // A time applied before a day lands on the first day that can be picked.
  const firstPickable = minDate && minDate > today ? minDate : today;
  function apply() {
    onChange(`${draft.date ?? firstPickable}T${pad(draft.hour24)}:${pad(draft.minute)}`);
    close();
  }

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && (setOpen(false), trigger.current?.focus());
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const first = startOfWeek(month, { weekStartsOn: 1 });
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  const weeks = Math.ceil((differenceInCalendarDays(month, first) + getDaysInMonth(month)) / 7);
  const prevDisabled = !!minDate && ymdOf(addDays(month, -1)) < minDate;
  const shown = describeLocal(value);

  return (
    <div className={styles.root} ref={root}>
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={cn(styles.trigger, open && styles.triggerOpen, error && styles.triggerError)}
        onClick={() => (open ? setOpen(false) : openPanel())}
      >
        <span className={styles.part}>
          <CalendarDays size={16} aria-hidden="true" className={styles.icon} />
          <span className={shown ? styles.value : styles.placeholder}>{shown?.date ?? "Select date"}</span>
        </span>
        <span className={styles.divider} aria-hidden="true" />
        <span className={styles.part}>
          <Clock size={16} aria-hidden="true" className={styles.icon} />
          <span className={shown ? styles.value : styles.placeholder}>{shown?.time ?? "Select time"}</span>
        </span>
        <span className={styles.zone}>{zoneLabel}</span>
      </button>

      {open && (
        <div id={panelId} role="dialog" aria-label={`${label} picker`} className={styles.panel}>
          <div className={styles.calendar}>
            <div className={styles.monthBar}>
              <button type="button" className={styles.nav} aria-label="Previous month" disabled={prevDisabled} onClick={() => setMonth((m) => addMonths(m, -1))}>
                <ChevronLeft size={16} />
              </button>
              <span className={styles.monthLabel} aria-live="polite">{format(month, "MMMM yyyy")}</span>
              <button type="button" className={styles.nav} aria-label="Next month" onClick={() => setMonth((m) => addMonths(m, 1))}>
                <ChevronRight size={16} />
              </button>
            </div>
            <div className={styles.grid} role="grid" aria-label={format(month, "MMMM yyyy")}>
              {WEEKDAYS.map((w) => <span key={w} className={styles.weekday} role="columnheader">{w}</span>)}
              {days.slice(0, weeks * 7).map((d) => {
                const ymd = ymdOf(d);
                const selected = draft.date === ymd;
                const disabled = !!minDate && ymd < minDate;
                return (
                  <button
                    key={ymd}
                    type="button"
                    role="gridcell"
                    aria-label={format(d, "EEEE, d MMMM yyyy")}
                    aria-selected={selected}
                    aria-current={ymd === today ? "date" : undefined}
                    disabled={disabled}
                    className={cn(styles.day, !isSameMonth(d, month) && styles.outside, ymd === today && styles.today, selected && styles.selected)}
                    onClick={() => setDraft((d) => ({ ...d, date: ymd }))}
                  >
                    {d.getDate()}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.time}>
            <p className={styles.timeHeading}>
              <Clock size={14} aria-hidden="true" /> Time <span className={styles.zoneSmall}>{zoneLabel}</span>
            </p>
            <ClockTimePicker hour24={draft.hour24} minute={draft.minute} onChange={(hour24, minute) => setDraft((d) => ({ ...d, hour24, minute }))} onValidity={setTimeValid} />
          </div>

          <div className={styles.footer}>
            <Button size="sm" variant="ghost" className={styles.clear} onClick={() => { onChange(""); close(); }}>Clear</Button>
            <Button size="sm" variant="secondary" onClick={close}>Cancel</Button>
            <Button size="sm" variant="primary" disabled={!timeValid} onClick={apply}>Apply</Button>
          </div>
        </div>
      )}
    </div>
  );
}
