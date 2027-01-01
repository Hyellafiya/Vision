import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";

// Same tokens as the web app's globals.css.
const dark = { bg: "#0a0e1a", side: "#0e1424", panel: "#141b30", hover: "#1b2440", line: "#26304d", ink: "#e9ecf6",
  mute: "#99a3bd", blue: "#7aa2ff", violet: "#a78bfa", cyan: "#4fd8e6", danger: "#ff7a90", tint: "#2a2548" };
const light: typeof dark = { bg: "#fbfbfd", side: "#f1f3f9", panel: "#ffffff", hover: "#e8ecf6", line: "#dde2ef", ink: "#151b2d",
  mute: "#576080", blue: "#2756cc", violet: "#6b3fd4", cyan: "#0a7889", danger: "#b4233d", tint: "#e6defa" };
export type Colors = typeof dark;

const Theme = createContext({ c: dark, isDark: true, toggle: () => {} });
export const useTheme = () => useContext(Theme);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [choice, setChoice] = useState<string | null>(null);
  useEffect(() => { AsyncStorage.getItem("theme").then(setChoice).catch(() => {}); }, []);
  const isDark = (choice ?? system ?? "dark") !== "light"; // follows the phone until toggled; navy if unknown
  const toggle = () => {
    const next = isDark ? "light" : "dark";
    setChoice(next);
    AsyncStorage.setItem("theme", next).catch(() => {});
  };
  return <Theme.Provider value={{ c: isDark ? dark : light, isDark, toggle }}>{children}</Theme.Provider>;
}
