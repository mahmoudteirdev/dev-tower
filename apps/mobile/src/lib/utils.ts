import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Without this, our own sizes look like colours to it, and text-title would lose to text-ink.
const twMerge = extendTailwindMerge({ extend: { classGroups: { "font-size": [{ text: ["title", "sub", "body", "label", "code"] }] } } });

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
