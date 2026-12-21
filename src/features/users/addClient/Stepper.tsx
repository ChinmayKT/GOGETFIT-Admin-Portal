import { Check } from "lucide-react";
import { cn } from "../../../utils/cn";
import styles from "./AddClientPage.module.css";

interface StepperProps {
  steps: readonly string[];
  step: number;
  reachable: (step: number) => boolean;
  onSelect: (step: number) => void;
}

export function Stepper({ steps, step, reachable, onSelect }: StepperProps) {
  return (
    <ol className={styles.stepper} aria-label="Progress">
      {steps.map((label, i) => {
        const done = i < step;
        const current = i === step;
        return (
          <li key={label} className={styles.stepItem}>
            <button
              type="button"
              className={cn(styles.stepButton, current && styles.stepCurrent, done && styles.stepDone)}
              aria-current={current ? "step" : undefined}
              disabled={!reachable(i)}
              onClick={() => onSelect(i)}
            >
              <span className={styles.stepDot}>{done ? <Check size={12} strokeWidth={3} /> : i + 1}</span>
              <span>{label}</span>
            </button>
            {i < steps.length - 1 && <span className={cn(styles.stepLine, done && styles.stepLineDone)} aria-hidden="true" />}
          </li>
        );
      })}
    </ol>
  );
}
