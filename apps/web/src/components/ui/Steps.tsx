import { Check } from "lucide-react";
import type { ReactNode } from "react";

export interface Step {
  name: string;
  help?: ReactNode;
  action?: ReactNode;
}

/** `dt-steps`: done (ok check), current (vault border on vault-soft), next. */
export function Steps({ steps, current, label }: { steps: Step[]; current: number; label?: string }) {
  return (
    <ol className="dt-steps" aria-label={label}>
      {steps.map((step, i) => {
        const state = i < current ? "done" : i === current ? "current" : "next";
        return (
          <li
            key={step.name}
            className={state === "next" ? "dt-step" : `dt-step is-${state}`}
            aria-current={state === "current" ? "step" : undefined}
          >
            <span className="dt-step-mark">
              {state === "done" ? (
                <>
                  <Check className="dt-icon" aria-hidden />
                  <span className="ui-sr-only">Done:</span>
                </>
              ) : (
                i + 1
              )}
            </span>
            <div>
              <div className="dt-step-name">{step.name}</div>
              {step.help && <div className="dt-step-help">{step.help}</div>}
            </div>
            {step.action}
          </li>
        );
      })}
    </ol>
  );
}
