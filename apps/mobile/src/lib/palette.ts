import { devTowerTokens } from "@dev-tower/design-tokens";
import { useColorScheme } from "react-native";

/** The current theme's colours, for the few props that take a colour instead of a class. */
export function usePalette() {
  return devTowerTokens.color[useColorScheme() === "dark" ? "dark" : "light"];
}
