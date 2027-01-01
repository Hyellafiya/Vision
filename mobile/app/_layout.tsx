import { Manrope_400Regular, Manrope_600SemiBold, Manrope_800ExtraBold, useFonts } from "@expo-google-fonts/manrope";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Consent } from "@/components/Consent";
import { ShellProvider } from "@/components/Shell";
import { AuthProvider } from "@/lib/auth";
import { ThemeProvider, useTheme } from "@/lib/theme";

function App() {
  const { c, isDark } = useTheme();
  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <Consent>
        <ShellProvider><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} /></ShellProvider>
      </Consent>
    </>
  );
}

export default function Root() {
  const [loaded, error] = useFonts({ Manrope_400Regular, Manrope_600SemiBold, Manrope_800ExtraBold });
  if (!loaded && !error) return null;
  return <SafeAreaProvider><ThemeProvider><AuthProvider><App /></AuthProvider></ThemeProvider></SafeAreaProvider>;
}
