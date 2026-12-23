import type { Icon as PhosphorIcon, IconProps } from "phosphor-react-native";
import { cssInterop } from "nativewind";
import { useContext } from "react";
import { Platform } from "react-native";
import { cn } from "@/lib/utils";
import { TextClassContext } from "./text";

function IconImpl({ as: As, ...props }: IconProps & { as: PhosphorIcon; className?: string }) {
  return <As {...props} />;
}

// On the phone a text-* class becomes the icon's color prop. The web keeps it as CSS, so the icon asks for currentColor there.
cssInterop(IconImpl, { className: { target: "style", nativeStyleToProp: { color: "color" } } });

/** A Phosphor icon in the colour of the text around it. */
export function Icon({ className, size = 20, ...props }: IconProps & { as: PhosphorIcon; className?: string }) {
  const inherited = useContext(TextClassContext);
  return <IconImpl className={cn("text-ink", inherited, className)} size={size} color={Platform.select({ web: "currentColor" })} {...props} />;
}
