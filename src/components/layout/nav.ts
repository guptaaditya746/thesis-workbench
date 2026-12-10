/**
 * The pages of the app, in sidebar order. "Benchmark" is the current system (paperfactory.kgbench collections and
 * their evaluation). "Older corpus" are the pages of the earlier number-only corpus (webis100 / grow50): they show
 * data only where that corpus still exists on disk.
 */
import {
  BarChart3Icon, FilePlus2Icon, FileTextIcon, LibraryIcon, ListChecksIcon, type LucideIcon, MessageSquareTextIcon, ScaleIcon,
} from "lucide-react"

export interface NavItem { to: string; label: string; hint: string; icon: LucideIcon }

export const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "Benchmark",
    items: [
      { to: "/collections", label: "Collections", hint: "Made-up paper collections with their questions and private gold", icon: LibraryIcon },
      { to: "/evaluation", label: "Evaluation", hint: "Answers of N and PaperQA2 side by side, with the scorer's results", icon: ScaleIcon },
    ],
  },
  {
    group: "Research agent",
    items: [
      { to: "/ask", label: "Ask", hint: "Ask a question, see the answer and its evidence", icon: MessageSquareTextIcon },
    ],
  },
  {
    group: "Older corpus",
    items: [
      { to: "/papers", label: "Papers", hint: "Older corpus: papers and their planted numbers", icon: FileTextIcon },
      { to: "/questions", label: "Questions", hint: "Older corpus: question sets with their answer keys", icon: ListChecksIcon },
      { to: "/scores", label: "Scores", hint: "Older corpus: test results of the number questions", icon: BarChart3Icon },
      { to: "/new-papers", label: "New papers", hint: "Older generator: request three new papers with your own questions", icon: FilePlus2Icon },
    ],
  },
]
