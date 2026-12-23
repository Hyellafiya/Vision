import Link from "next/link";
import { Page } from "@/components/ui";

const TOOLS = [
  ["AI Writer", "writing", "Articles, reports, rewriting and editing."],
  ["AI Coder", "coding", "Generate, debug, explain and refactor code."],
  ["AI Analyst", "data", "Attach CSV or XLSX for statistics, tables and charts."],
  ["AI Summarizer", "summarize", "Attach a file or paste a web address."],
  ["AI Translator", "translation", "Detects the language and keeps context."],
  ["AI Explainer", "learning", "Step-by-step explanations."],
  ["Document Assistant", "documents", "Question, extract and compare attached documents."],
  ["Browser Assistant", "summarize", "Paste up to 3 web addresses to analyse or compare them."],
];

export default function Studio() {
  return (
    <Page title="AI Studio" intro="Each tool uses the Vision Router to pick a suitable model.">
      <div className="grid gap-3 sm:grid-cols-2">
        {TOOLS.map(([name, mode, about]) => (
          <Link key={name} href={`/search?mode=${mode}`} className="card">
            <h2 className="font-bold" style={{ color: "var(--ink)" }}>{name}</h2><p className="mute text-sm">{about}</p>
          </Link>
        ))}
      </div>
    </Page>
  );
}
