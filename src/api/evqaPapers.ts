/** The Workbench's papers API (/api/evqa/papers, backend/webapp/evqa_papers_api.py): the dataset's paper.md files. */
import { useQuery } from "@tanstack/react-query"

import { getJson } from "./client"

export type PaperListItem = { id: string; title: string }
/** text: paper.md as it is; offsets into it count Unicode code points (Python string offsets). */
export type PaperText = { id: string; title: string; text: string }

const key = (...parts: string[]) => ["evqa", "papers", ...parts]

export const usePaperList = (domain: string) => useQuery({ queryKey: key(domain), enabled: !!domain,
  queryFn: ({ signal }) => getJson<PaperListItem[]>(`/api/evqa/papers/${domain}`, undefined, signal) })
export const usePaper = (domain: string, paper: string) => useQuery({ queryKey: key(domain, paper),
  enabled: !!domain && !!paper,
  queryFn: ({ signal }) => getJson<PaperText>(`/api/evqa/papers/${domain}/${encodeURIComponent(paper)}`, undefined, signal) })
