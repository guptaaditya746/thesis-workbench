/** The frame of every page: a sidebar with the pages, a header (sidebar switch, where you are, theme) and the page. */
import { FlaskConicalIcon } from "lucide-react"
import { Suspense } from "react"
import { Link, Outlet, useLocation } from "react-router"

import { TableSkeleton } from "@/components/states"
import { Separator } from "@/components/ui/separator"
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInset,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarRail, SidebarTrigger,
} from "@/components/ui/sidebar"

import { NAV } from "./nav"
import { ThemeToggle } from "./ThemeToggle"

const isActive = (pathname: string, to: string) => pathname === to || pathname.startsWith(`${to}/`)

export function AppLayout() {
  const { pathname } = useLocation()
  const here = NAV.flatMap((g) => g.items).find((i) => isActive(pathname, i.to))
  return (
    <SidebarProvider>
      <a href="#main" className="sr-only rounded-md bg-background px-3 py-2 text-sm font-medium shadow focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50">Skip to content</a>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" asChild tooltip="Evidence QA">
                <Link to="/collections">
                  <span className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <FlaskConicalIcon className="size-4" />
                  </span>
                  <span className="grid flex-1 text-left leading-tight">
                    <span className="truncate text-sm font-semibold">Evidence QA</span>
                    <span className="truncate text-xs text-muted-foreground">Thesis research agent</span>
                  </span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          <nav aria-label="Pages">
            {NAV.map((group) => (
              <SidebarGroup key={group.group}>
                <SidebarGroupLabel>{group.group}</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {group.items.map(({ to, label, icon: Icon }) => (
                      <SidebarMenuItem key={to}>
                        <SidebarMenuButton asChild isActive={isActive(pathname, to)} tooltip={label}>
                          <Link to={to} aria-current={isActive(pathname, to) ? "page" : undefined}>
                            <Icon />
                            <span>{label}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ))}
          </nav>
        </SidebarContent>
        <SidebarFooter>
          <p className="px-2 pb-1 text-xs leading-snug text-muted-foreground group-data-[collapsible=icon]:hidden">
            All papers are made up by code. Model: claude-haiku-5-5.
          </p>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-10 flex h-12 shrink-0 items-center gap-2 border-b bg-background px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
          <div className="min-w-0 flex-1 truncate text-sm">
            <span className="font-medium">{here?.label ?? "Evidence QA"}</span>
            {here && <span className="ml-2 hidden text-muted-foreground lg:inline">{here.hint}</span>}
          </div>
          <ThemeToggle />
        </header>
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 p-4 outline-none md:p-6">
          <Suspense fallback={<TableSkeleton />}>
            <Outlet />
          </Suspense>
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
