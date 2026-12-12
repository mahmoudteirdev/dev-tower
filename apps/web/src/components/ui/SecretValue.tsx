"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Badge, type EnvName } from "./Badge";

const MASK = "••••••••••";

export interface SecretValueProps {
  /** The env key, e.g. STRIPE_SECRET_KEY. */
  name: string;
  env?: EnvName;
  /** Only set after step-up. Hold it in state only, never in lists, toasts or logs. */
  value?: string | null;
  /** Epoch ms when the value re-masks. Start the 30s from when the value arrived, not when it was asked for. */
  revealedUntil?: number | null;
  /** Clear `value` here: the component never keeps it. */
  onExpire?: () => void;
  /** `missing`: the key has no value in this env. `failed`: decryption failed. */
  status?: "missing" | "failed";
  actions?: ReactNode;
}

function secondsLeft(until: number) {
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}

/** `dt-secret`: key, masked well, actions. Revealed values show a vault countdown; nothing animates. */
export function SecretValue({ name, env, value, revealedUntil, onExpire, status, actions }: SecretValueProps) {
  const revealing = value != null && revealedUntil != null;
  const [left, setLeft] = useState(() => (revealing ? secondsLeft(revealedUntil) : 0));
  const [announce, setAnnounce] = useState("");
  const [wasRevealing, setWasRevealing] = useState(revealing);

  // Announce the reveal (it always follows a step-up) and, once, the re-mask;
  // never every second of the countdown.
  if (revealing !== wasRevealing) {
    setWasRevealing(revealing);
    setAnnounce(revealing ? "Verified. You can reveal for 30 seconds." : "Value hidden again");
  }

  useEffect(() => {
    if (!revealing) return;
    const tick = () => {
      const s = secondsLeft(revealedUntil);
      setLeft(s);
      if (s === 0) onExpire?.();
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [revealing, revealedUntil, onExpire]);

  const shown = revealing && left > 0;
  const text =
    status === "missing" ? "— not set"
    : status === "failed" ? "Decrypt failed"
    : shown ? value
    : MASK;

  return (
    <div className={env ? "dt-secret has-env" : "dt-secret"}>
      <span className="dt-secret-key" title={name} dir="ltr">
        {name}
      </span>
      {env && <Badge env={env} />}
      <div
        className={shown ? "dt-secret-value is-revealed" : "dt-secret-value"}
        style={status === "failed" ? { color: "var(--danger)" } : undefined}
        dir="ltr"
      >
        {shown ? <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{text}</span> : text}
        {shown && <span className="dt-secret-timer">{left} s</span>}
      </div>
      <div className="dt-secret-actions">{actions}</div>
      <span className="ui-sr-only" aria-live="polite">
        {announce}
      </span>
    </div>
  );
}
