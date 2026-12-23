import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps, ReactNode } from "react";
import { ActivityIndicator, Pressable } from "react-native";
import { usePalette } from "@/lib/palette";
import { cn } from "@/lib/utils";
import { TextClassContext } from "./text";

// From React Native Reusables, with Dev Tower's sizes and colours. 44pt high for touch.
const buttonVariants = cva("min-h-11 flex-row items-center justify-center gap-2 rounded-md border px-4", {
  variants: {
    variant: {
      default: "border-accent bg-accent active:opacity-80",
      outline: "border-line-control bg-transparent active:opacity-60",
      ghost: "border-transparent bg-transparent active:opacity-60",
      danger: "border-danger bg-danger active:opacity-80",
      // On a red strip.
      onDanger: "border-on-danger bg-transparent active:opacity-60",
    },
  },
  defaultVariants: { variant: "default" },
});

const buttonTextVariants = cva("text-sub", {
  variants: { variant: { default: "text-on-accent", outline: "text-ink", ghost: "text-accent", danger: "text-on-danger", onDanger: "text-on-danger" } },
  defaultVariants: { variant: "default" },
});

const SPINNER = { default: "on-accent", outline: "ink", ghost: "accent", danger: "on-danger", onDanger: "on-danger" } as const;

type Props = Omit<ComponentProps<typeof Pressable>, "children"> & VariantProps<typeof buttonVariants> & { busy?: boolean; children: ReactNode };

export function Button({ className, variant, disabled, busy, children, ...props }: Props) {
  const palette = usePalette();
  const off = !!disabled || !!busy;
  return (
    <TextClassContext.Provider value={buttonTextVariants({ variant })}>
      <Pressable
        role="button"
        accessibilityState={{ disabled: off, busy: !!busy }}
        disabled={off}
        className={cn(buttonVariants({ variant }), off && "opacity-50", className)}
        {...props}
      >
        {busy ? <ActivityIndicator size="small" color={palette[SPINNER[variant ?? "default"]]} /> : null}
        {children}
      </Pressable>
    </TextClassContext.Provider>
  );
}
