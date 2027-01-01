import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState, type ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { PRIVACY_URL, SUPPORT_EMAIL } from "@/lib/config";
import { useTheme } from "@/lib/theme";
import { Mark } from "./Icon";
import { open } from "./Markdown";
import { Button, Card, T } from "./ui";

/** Explicit permission before anything is sent to third-party AI (required by the app stores). */
export function Consent({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  const [agreed, setAgreed] = useState<boolean>();
  useEffect(() => { AsyncStorage.getItem("ai-consent-v1").then((v) => setAgreed(v === "yes")).catch(() => setAgreed(false)); }, []);
  // The navigator must stay mounted (deep links need it), so this covers it instead of replacing it.
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flex: 1 }} aria-hidden={!agreed} importantForAccessibility={agreed ? "auto" : "no-hide-descendants"}>{children}</View>
      {agreed === false && <View accessibilityViewIsModal style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 24, gap: 14 }}>
      <View style={{ alignItems: "center", gap: 8 }}><Mark size={56} /><T w="800" size={26}>Before you start</T></View>
      <Card style={{ gap: 10 }}>
        <T>To answer you, Vision sends your questions, the recent conversation, files you attach and any saved memory to third-party AI providers, which may include OpenAI, Anthropic, Google, DeepSeek, Alibaba (Qwen), Meta models via a host, Mistral, Z.ai and OpenRouter.</T>
        <T>Search questions are also sent to a web search provider. Do not include information you are not allowed to share.</T>
        <T mute size={13}>AI answers can be wrong. You can report any answer from inside the app.{SUPPORT_EMAIL ? ` Contact: ${SUPPORT_EMAIL}.` : ""}</T>
      </Card>
      {PRIVACY_URL ? <Button ghost title="Privacy policy" onPress={() => open(PRIVACY_URL)} /> : null}
      <Button title="I agree" onPress={() => { AsyncStorage.setItem("ai-consent-v1", "yes").catch(() => {}); setAgreed(true); }} />
    </ScrollView>
      </View>}
    </View>
  );
}
