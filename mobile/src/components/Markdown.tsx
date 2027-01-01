import { Linking, ScrollView, View } from "react-native";
import { parse, type Span } from "@/lib/md";
import { useTheme } from "@/lib/theme";
import { Button, T } from "./ui";

export type Source = { n: number; title: string; url: string; snippet?: string; published?: string | null };
export const host = (url: string) => (url.match(/^https?:\/\/(?:www\.)?([^/?#]+)/)?.[1] ?? url);
export const open = (url: string) => { if (/^https?:\/\//.test(url)) Linking.openURL(url).catch(() => {}); };

function Chart({ source }: { source: string }) {
  const { c } = useTheme();
  try {
    const d = JSON.parse(source);
    const max = Math.max(...d.values.map((v: number) => Math.abs(v)), 1);
    return (
      <View style={{ gap: 6 }}>
        <T w="800">{String(d.title)}</T>
        {d.labels.map((label: string, i: number) => (
          <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <T size={12} numberOfLines={1} style={{ width: 90 }}>{String(label)}</T>
            <View style={{ height: 10, borderRadius: 5, backgroundColor: c.cyan, width: `${(Math.abs(d.values[i]) / max) * 45}%` }} />
            <T size={12}>{String(d.values[i])}</T>
          </View>
        ))}
      </View>
    );
  } catch { return <T>{source}</T>; }
}

export function Markdown({ text, sources = [], onCanvas }: { text: string; sources?: Source[]; onCanvas?: (code: string, lang: string) => void }) {
  const { c } = useTheme();
  const inline = (spans: Span[]) => spans.map((s, i) => {
    if (s.cite !== undefined) {
      const src = sources.find((x) => x.n === s.cite);
      return src ? <T key={i} w="800" size={11} accessibilityRole="link" accessibilityLabel={`Source ${s.cite}`} onPress={() => open(src.url)} style={{ backgroundColor: c.hover }}>{` ${s.cite} `}</T> : `[${s.cite}]`;
    }
    if (s.link) return <T key={i} color={c.blue} accessibilityRole="link" onPress={() => open(s.link!)}>{s.text}</T>;
    if (s.bold) return <T key={i} w="800">{s.text}</T>;
    if (s.code) return <T key={i} size={14} style={{ fontFamily: "monospace", backgroundColor: c.hover }}>{s.text}</T>;
    return s.text;
  });
  return (
    <View style={{ gap: 10 }}>
      {parse(text).map((b, i) => {
        if (b.type === "code") return b.lang === "chart" ? <Chart key={i} source={b.text} /> : (
          <View key={i} style={{ borderWidth: 1, borderColor: c.line, backgroundColor: c.side, borderRadius: 16, padding: 12, gap: 8 }}>
            <ScrollView horizontal><T size={13} selectable style={{ fontFamily: "monospace" }}>{b.text}</T></ScrollView>
            {onCanvas && b.lang !== "table" && <Button ghost title="Open in canvas" onPress={() => onCanvas(b.text, b.lang)} />}
          </View>
        );
        if (b.type === "li") return (
          <View key={i} style={{ flexDirection: "row", gap: 8, paddingLeft: 4 }}>
            <T size={16}>{b.marker}</T><T size={16} selectable style={{ flex: 1 }}>{inline(b.spans)}</T>
          </View>
        );
        return <T key={i} selectable w={b.type === "h" ? "800" : "400"} size={b.type === "h" ? 18 : 16}>{inline(b.spans)}</T>;
      })}
    </View>
  );
}
