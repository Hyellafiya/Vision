import Svg, { Circle, Path } from "react-native-svg";
import { useTheme } from "@/lib/theme";

// Same icon paths as the web app.
const PATHS = {
  menu: "M4 7h16M4 12h16M4 17h16",
  plus: "M12 5v14M5 12h14",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4",
  think: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z",
  research: "M4 19V5M4 19h16M8 15l3-4 3 2 5-6",
  code: "m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14",
  write: "M4 20h4L19 9l-4-4L4 16v4ZM13 7l4 4",
  data: "M5 20v-6M12 20V4M19 20v-9",
  compass: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM15.5 8.5l-2 5-5 2 2-5 5-2Z",
  folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z",
  book: "M5 4h9a5 5 0 0 1 5 5v11H8a3 3 0 0 1-3-3V4ZM5 17a3 3 0 0 1 3-3h11",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  compare: "M8 4v16M16 4v16M3 8h5M16 16h5",
  settings: "M4 8h10M18 8h2M4 16h2M10 16h10M16 6v4M8 14v4",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19",
  clip: "m20 11-8.5 8.5a5 5 0 0 1-7-7L13 4a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4L14.5 7",
  mic: "M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3ZM5 11a7 7 0 0 0 14 0M12 18v3",
  up: "M12 19V5M6 11l6-6 6 6",
  copy: "M9 9h10v11H9zM5 15V4h10",
  share: "M12 15V3M8 7l4-4 4 4M5 12v8h14v-8",
  save: "M6 4h12v17l-6-4-6 4V4Z",
  retry: "M20 12a8 8 0 1 1-2.5-5.8M20 3v5h-5",
  panel: "M4 5h16v14H4zM14 5v14",
  down: "M12 4v12M7 11l5 5 5-5M5 20h14",
  close: "M6 6l12 12M18 6 6 18",
  chevron: "m7 10 5 5 5-5",
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const { c } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={PATHS[name]} stroke={color ?? c.mute} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function Mark({ size = 24 }: { size?: number }) {
  const { c } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <Path d="M3 16Q16 2 29 16Q16 30 3 16Z" stroke={c.cyan} strokeWidth={2.4} strokeLinejoin="round" />
      <Circle cx={16} cy={16} r={4.5} fill={c.violet} />
    </Svg>
  );
}
