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
      heading: "text-sub",
      // What a strip is about: as bold as a heading, but not one.
      name: "text-sub",
      label: "text-label",
      muted: "text-sm text-ink-muted",
      // Only for things people copy or compare: keys, hashes, times.
      code: "font-mono text-code",
    },
  },
  defaultVariants: { variant: "default" },
});

/** Lets a Button or a red strip colour the text inside it. */
export const TextClassContext = createContext<string | undefined>(undefined);

export function Text({ className, variant, ...props }: ComponentProps<typeof RNText> & VariantProps<typeof textVariants>) {
  const inherited = useContext(TextClassContext);
  const heading = variant === "title" || variant === "heading";
  return <RNText className={cn(textVariants({ variant }), inherited, className)} role={heading ? "heading" : undefined} {...props} />;
}
