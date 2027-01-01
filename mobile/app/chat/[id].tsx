import { useLocalSearchParams } from "expo-router";
import { Chat } from "@/components/Chat";
import { Guard } from "@/components/Guard";

export default function Thread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Guard><Chat key={id} conversationId={id} /></Guard>;
}
