import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { Pressable } from "react-native";
import { cn } from "@/lib/utils";
import { TextClassContext } from "./text";

// From React Native Reusables, with Dev Tower's sizes and colours. 44pt high for touch.
const buttonVariants = cva("min-h-11 flex-row items-center justify-center gap-2 rounded-md border px-4", {
  variants: {
    variant: {
      default: "border-accent bg-accent active:opacity-80",
      outline: "border-line-control bg-transparent active:bg-surface",
    },
  },
  defaultVariants: { variant: "default" },
});

const buttonTextVariants = cva("text-sub", {
  variants: { variant: { default: "text-on-accent", outline: "text-ink" } },
  defaultVariants: { variant: "default" },
});

export function Button({ className, variant, disabled, ...props }: ComponentProps<typeof Pressable> & VariantProps<typeof buttonVariants>) {
  return (
    <TextClassContext.Provider value={buttonTextVariants({ variant })}>
      <Pressable role="button" disabled={disabled} className={cn(buttonVariants({ variant }), disabled && "opacity-50", className)} {...props} />
    </TextClassContext.Provider>
  );
}
