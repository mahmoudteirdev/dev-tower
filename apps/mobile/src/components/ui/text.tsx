import { cva, type VariantProps } from "class-variance-authority";
import { createContext, useContext, type ComponentProps } from "react";
import { Text as RNText } from "react-native";
import { cn } from "@/lib/utils";

// From React Native Reusables, with Dev Tower's sizes and colours.
const textVariants = cva("text-ink", {
  variants: {
    variant: {
      default: "text-body",
      title: "text-title",
      muted: "text-sm text-ink-muted",
    },
  },
  defaultVariants: { variant: "default" },
});

/** Lets a Button colour the text inside it. */
export const TextClassContext = createContext<string | undefined>(undefined);

export function Text({ className, variant, ...props }: ComponentProps<typeof RNText> & VariantProps<typeof textVariants>) {
  const inherited = useContext(TextClassContext);
  return <RNText className={cn(textVariants({ variant }), inherited, className)} role={variant === "title" ? "heading" : undefined} {...props} />;
}
