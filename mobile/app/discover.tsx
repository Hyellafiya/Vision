import { router } from "expo-router";
import { useState } from "react";
import { ScrollView } from "react-native";
import { host, open } from "@/components/Markdown";
import { Screen } from "@/components/Shell";
import { Button, Card, Chip, Input, State, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useApi } from "@/lib/useApi";

const CATEGORIES = ["technology", "business", "science", "education", "world affairs", "politics", "sports", "research", "innovation"];

export default function Discover() {
  const { email } = useAuth();
  const [topic, setTopic] = useState("technology");
  const [draft, setDraft] = useState("");
  const [site, setSite] = useState("");
  const [source, setSource] = useState("");
  const news = useApi<any>(`/news?q=${encodeURIComponent(topic)}&source=${encodeURIComponent(source)}`);
  return (
    <Screen title="Discover" intro="Current coverage from the past week, retrieved live.">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
        {CATEGORIES.map((x) => <Chip key={x} title={x[0].toUpperCase() + x.slice(1)} active={topic === x} onPress={() => setTopic(x)} />)}
      </ScrollView>
      {email && <>
        <Input placeholder="Search a topic" value={draft} onChangeText={setDraft} />
        <Input placeholder="Source site (optional)" autoCapitalize="none" value={site} onChangeText={setSite} />
        <Button title="Search news" onPress={() => { setTopic(draft.trim() || topic); setSource(site.trim()); }} />
      </>}
      <State loading={news.loading} error={news.error} empty={news.data && !news.data.articles.length && "No recent articles found."}>
        {news.data?.articles.map((a: any, i: number) => (
          <Card key={a.url}>
            <T size={12} mute>{host(a.url)}{a.published ? ` · ${a.published}` : ""}</T>
            <T w="800" size={i ? 16 : 21} accessibilityRole="link" onPress={() => open(a.url)}>{a.title}</T>
            <T size={14} mute numberOfLines={i ? 3 : 6}>{a.snippet}</T>
            <Button ghost title={email ? "Ask Vision" : "Sign up to ask about this"}
              onPress={() => email ? router.push({ pathname: "/", params: { mode: "learning", draft: `Summarize this article: ${a.url}` } }) : router.push("/register")} />
          </Card>
        ))}
      </State>
    </Screen>
  );
}
