/**
 * Routes. Every page sits inside the app frame (sidebar + header, components/layout/AppLayout.tsx); `/` leads to
 * the collections. Pages load lazily, so the Markdown reader stays out of the first bundle until needed.
 */
import { lazy } from "react"
import { Navigate, type RouteObject } from "react-router"

import { AppLayout } from "@/components/layout/AppLayout"

import { RouteError } from "./RouteError"

const CollectionsPage = lazy(() => import("@/pages/collections/CollectionsPage"))
const CollectionPage = lazy(() => import("@/pages/collections/CollectionPage"))
const GeneratePage = lazy(() => import("@/pages/generate/GeneratePage"))
const RunSystemsPage = lazy(() => import("@/pages/run/RunSystemsPage"))
const EvaluationPage = lazy(() => import("@/pages/evaluation/EvaluationPage"))
const CollectionEvaluationPage = lazy(() => import("@/pages/evaluation/CollectionEvaluationPage"))
const NotFoundPage = lazy(() => import("@/pages/NotFoundPage"))

export const routes: RouteObject[] = [
  {
    path: "/",
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Navigate to="/collections" replace /> },
      { path: "generate", element: <GeneratePage /> },
      { path: "collections", element: <CollectionsPage /> },
      { path: "collections/:run", element: <CollectionPage /> },
      { path: "run", element: <RunSystemsPage /> },
      { path: "evaluation", element: <EvaluationPage /> },
      { path: "evaluation/:run", element: <CollectionEvaluationPage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]
