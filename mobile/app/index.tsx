import { useLocalSearchParams } from "expo-router";
import { Chat } from "@/components/Chat";

export default function Home() {
  const { t, mode, draft } = useLocalSearchParams<{ t?: string; mode?: string; draft?: string }>();
  return <Chat key={`${t}-${mode}-${draft}`} initialMode={mode} draft={draft} />;
}
