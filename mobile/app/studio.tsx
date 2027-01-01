import { router } from "expo-router";
import { View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Screen } from "@/components/Shell";
import { Card, T } from "@/components/ui";
import { useTheme } from "@/lib/theme";

const TOOLS: [string, string, IconName, string][] = [
  ["AI Writer", "writing", "write", "Articles, reports and editing."], ["AI Coder", "coding", "code", "Generate, debug and explain code."],
  ["AI Analyst", "data", "data", "Statistics and charts from CSV or XLSX."], ["AI Summarizer", "summarize", "clip", "Summarise files and web pages."],
  ["AI Translator", "translation", "compass", "Detects language and keeps context."], ["AI Explainer", "learning", "think", "Step-by-step explanations."],
  ["Document Assistant", "documents", "book", "Question and compare documents."], ["Browser Assistant", "summarize", "search", "Analyse up to 3 web addresses."],
];

export default function Studio() {
  const { c } = useTheme();
  return (
    <Screen title="Studio" intro="Pick a tool. The Vision Router chooses a suitable model for it.">
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 }}>
        {TOOLS.map(([name, mode, icon, about]) => (
          <Card key={name} onPress={() => router.push({ pathname: "/", params: { mode } })} style={{ width: "48.5%" }}>
            <View style={{ width: 40, height: 40, borderRadius: 16, backgroundColor: c.hover, alignItems: "center", justifyContent: "center" }}><Icon name={icon} color={c.cyan} /></View>
            <T w="800">{name}</T><T size={13} mute>{about}</T>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
