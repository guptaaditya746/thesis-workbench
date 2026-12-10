/**
 * The pages of the app, in sidebar order: the way the work goes. Make a collection from an idea, look at it, let
 * the two systems answer its questions, compare the scored answers.
 */
import { LibraryIcon, type LucideIcon, PlayIcon, ScaleIcon, SparklesIcon } from "lucide-react"

export interface NavItem { to: string; label: string; hint: string; icon: LucideIcon }

export const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "Benchmark",
    items: [
      { to: "/generate", label: "Generate", hint: "Make papers, questions and gold from a research idea, and watch it happen", icon: SparklesIcon },
      { to: "/collections", label: "Collections", hint: "Made-up paper collections with their questions and private gold", icon: LibraryIcon },
    ],
  },
  {
    group: "Answering systems",
    items: [
      { to: "/run", label: "Run systems", hint: "Let N and PaperQA2 answer the questions, and watch them work", icon: PlayIcon },
      { to: "/evaluation", label: "Evaluation", hint: "Answers of N and PaperQA2 side by side, with the scorer's results", icon: ScaleIcon },
    ],
  },
]
