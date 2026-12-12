"use client";

import { SquareTerminal } from "lucide-react";
import { useState } from "react";
import { Button, type ButtonProps } from "@/components/ui";

/** "Copy `dt scan`": copies a CLI command; the label says "Copied" for 2 s. */
export function CopyCommand({ command, label, size }: { command: string; label: string; size?: ButtonProps["size"] }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(command);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Button size={size} icon={<SquareTerminal className="dt-icon" aria-hidden />} onClick={copy} title={command}>
      <span aria-live="polite">
        {copied ? "Copied" : <>Copy <code className="t-codesm">{label}</code></>}
      </span>
    </Button>
  );
}
