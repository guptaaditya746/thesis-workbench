/** The corpus select of the Papers and Questions pages (the state is hooks/use-corpus.ts). */
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"

export function CorpusPicker({ value, corpora, onChange }: {
  value: string
  corpora: { id: string; papers: number }[]
  onChange: (id: string) => void
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Corpus</span>
      <NativeSelect size="sm" value={value} onChange={(e) => onChange(e.target.value)} disabled={corpora.length === 0}>
        {corpora.map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.id} ({c.papers} papers)</NativeSelectOption>)}
      </NativeSelect>
    </label>
  )
}
