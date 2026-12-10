/**
 * The picked corpus (webis100, and grow50 once its papers exist under data/dataset/). The choice lives in the
 * address (`?corpus=`), so a link or a reload keeps it; the first corpus is the default.
 */
import { useQuery } from "@tanstack/react-query"
import { useSearchParams } from "react-router"

import { listCorpora } from "@/api/library"

export function useCorpus() {
  const [params, setParams] = useSearchParams()
  const query = useQuery({ queryKey: ["library", "corpora"], queryFn: ({ signal }) => listCorpora(signal), staleTime: 60_000 })
  const wanted = params.get("corpus")
  const corpus = query.data?.find((c) => c.id === wanted) ?? query.data?.[0]
  const pick = (id: string) => setParams((p) => {
    const next = new URLSearchParams(p)
    next.set("corpus", id)
    for (const key of ["set", "q"]) next.delete(key)       // a question belongs to one corpus
    return next
  }, { replace: true })
  return { query, corpus, corpora: query.data ?? [], pick }
}
