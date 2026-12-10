/**
 * Routes. Every page sits inside the app frame (sidebar + header, components/layout/AppLayout.tsx); `/` leads to
 * the collections of the current generator. The pages of the older corpus (papers, questions, scores, new papers)
 * keep their addresses. Pages load lazily, so the charts (recharts) and the Markdown reader stay out of the first bundle
 * until needed.
 */
import { lazy } from "react"
import { Navigate, type RouteObject } from "react-router"

import { AppLayout } from "@/components/layout/AppLayout"

import { RouteError } from "./RouteError"

const CollectionsPage = lazy(() => import("@/pages/collections/CollectionsPage"))
const CollectionPage = lazy(() => import("@/pages/collections/CollectionPage"))
const EvaluationPage = lazy(() => import("@/pages/evaluation/EvaluationPage"))
const CollectionEvaluationPage = lazy(() => import("@/pages/evaluation/CollectionEvaluationPage"))
const PapersPage = lazy(() => import("@/pages/papers/PapersPage"))
const PaperPage = lazy(() => import("@/pages/papers/PaperPage"))
const QuestionsPage = lazy(() => import("@/pages/questions/QuestionsPage"))
const AskPage = lazy(() => import("@/pages/ask/AskPage"))
const ScoresPage = lazy(() => import("@/pages/scores/ScoresPage"))
const NewPapersPage = lazy(() => import("@/pages/new-papers/NewPapersPage"))
const NotFoundPage = lazy(() => import("@/pages/NotFoundPage"))

export const routes: RouteObject[] = [
  {
    path: "/",
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Navigate to="/collections" replace /> },
      { path: "collections", element: <CollectionsPage /> },
      { path: "collections/:run", element: <CollectionPage /> },
      { path: "evaluation", element: <EvaluationPage /> },
      { path: "evaluation/:run", element: <CollectionEvaluationPage /> },
      { path: "papers", element: <PapersPage /> },
      { path: "papers/:corpus/:paper", element: <PaperPage /> },
      { path: "questions", element: <QuestionsPage /> },
      { path: "ask", element: <AskPage /> },
      { path: "scores", element: <ScoresPage /> },
      { path: "new-papers", element: <NewPapersPage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]
