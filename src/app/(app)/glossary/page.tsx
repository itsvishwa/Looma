import { glossaryEntries } from "@/lib/glossary";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Money words explained" };

export default function GlossaryPage() {
  const entries = glossaryEntries();
  return (
    <div className="fade-in">
      <PageHeader title="Money words explained" subtitle="Plain English, no jargon. Tap any (?) in Looma to see these in context." />
      <div className="flex flex-col gap-3">
        {entries.map(([id, e]) => (
          <Card key={id} id={id} className="scroll-mt-6">
            <h2 className="font-semibold">{e.term}</h2>
            <p className="mt-1 leading-relaxed text-ink/90">{e.short}</p>
            {e.example && <p className="mt-2 rounded-xl bg-surface-2 px-3 py-2 text-sm leading-relaxed text-ink/80">{e.example}</p>}
            {e.tip && <p className="mt-2 text-sm text-muted">💡 {e.tip}</p>}
          </Card>
        ))}
      </div>
    </div>
  );
}
