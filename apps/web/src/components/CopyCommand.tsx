"use client";

import { TerminalWindow } from "@phosphor-icons/react/dist/ssr";
import { useState } from "react";
import { Button, type ButtonProps } from "@/components/ui";

/** "Copy `dt scan`": copies a CLI command; the label says "Copied" for 2 s. Without a label it's just "Copy", next to the command itself. */
export function CopyCommand({ command, label, size }: { command: string; label?: string; size?: ButtonProps["size"] }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(command);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Button size={size} icon={<TerminalWindow className="dt-icon" aria-hidden />} onClick={copy} title={command} aria-label={label ? undefined : `Copy ${command}`}>
      <span aria-live="polite">
        {copied ? "Copied" : label ? <>Copy <code className="t-codesm">{label}</code></> : "Copy"}
      </span>
    </Button>
  );
}
