import { Chat } from "@/components/chat";
export default async function Search({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const { mode } = await searchParams;
  return <Chat key={mode} mode={mode} />;
}
