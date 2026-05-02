import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Box,
  Globe,
  GitMerge,
  Database,
  AlertTriangle,
  Activity,
  FileText,
  ClipboardList,
  Settings,
  Info,
  ChevronRight,
  Hexagon,
  Radio,
  Brain,
  Telescope,
  ShieldCheck,
  Workflow,
} from "lucide-react";

interface LayoutProps {
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/",          label: "Command Dashboard",    icon: LayoutDashboard },
  { href: "/graph",     label: "Ontology Graph",        icon: Globe },
  { href: "/entities",  label: "Entity Registry",       icon: Box },
  { href: "/explorer",  label: "Object Explorer",       icon: Telescope },
  { href: "/relationships", label: "Relationship Manager", icon: GitMerge },
  { href: "/pipeline",  label: "Data Pipeline Center",  icon: Database },
  { href: "/risks",     label: "Risk Review",           icon: AlertTriangle },
  { href: "/actions",   label: "Action Center",         icon: Activity },
  { href: "/briefing",     label: "Executive Briefing",    icon: FileText },
  { href: "/audit",        label: "Audit Log",             icon: ClipboardList },
  { href: "/governance",       label: "Governance Center",   icon: ShieldCheck },
  { href: "/workflow-studio",  label: "Workflow Studio",     icon: Workflow },
  { href: "/intelligence",     label: "Intelligence Lab",    icon: Brain },
  { href: "/settings",     label: "Settings",              icon: Settings },
  { href: "/about",        label: "About",                 icon: Info },
];

function isActive(navHref: string, location: string) {
  if (navHref === "/") return location === "/";
  return location === navHref || location.startsWith(navHref + "/");
}

export function Layout({ children }: LayoutProps) {
  const [location] = useLocation();
  const current = NAV_ITEMS.find((item) => isActive(item.href, location));

  return (
    <div className="min-h-screen bg-background text-foreground flex">
      {/* Sidebar */}
      <aside className="w-56 border-r border-border flex flex-col shrink-0 hidden md:flex" style={{ background: "hsl(var(--sidebar-background, var(--background)))" }}>
        {/* Brand */}
        <div className="h-13 flex items-center gap-2.5 px-4 py-3.5 border-b border-border">
          <div className="flex items-center justify-center w-7 h-7 rounded bg-primary/20 text-primary shrink-0">
            <Hexagon className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-bold tracking-[0.12em] text-primary font-mono uppercase leading-none">Emergent Chaos</div>
            <div className="text-[9px] tracking-widest text-muted-foreground font-mono uppercase mt-0.5">Foundry v0.2</div>
          </div>
        </div>

        {/* Env badge */}
        <div className="px-3 pt-3 pb-1">
          <div className="flex items-center gap-1.5 px-2 py-1 rounded border border-emerald-500/20 bg-emerald-500/5 w-fit">
            <Radio className="w-2.5 h-2.5 text-emerald-400" />
            <span className="text-[9px] font-mono tracking-widest uppercase text-emerald-400">Development</span>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-2 py-2 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href, location);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "group flex items-center gap-2.5 px-2.5 py-1.5 text-[12px] font-medium rounded-md transition-all duration-100",
                  active
                    ? "bg-primary/12 text-primary"
                    : "text-muted-foreground hover:text-foreground hover:bg-white/5"
                )}
              >
                <Icon className={cn("w-3.5 h-3.5 shrink-0", active ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} />
                <span className="truncate">{item.label}</span>
                {active && <ChevronRight className="w-3 h-3 ml-auto text-primary/50 shrink-0" />}
              </Link>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="px-3 py-3 border-t border-border">
          <div className="text-[9px] font-mono text-muted-foreground/50 uppercase tracking-widest">
            Apex Metal Works
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="h-13 border-b border-border bg-card/30 backdrop-blur-sm flex items-center gap-4 px-5 sticky top-0 z-10">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground/60">
              {current?.label ?? "Foundry"}
            </span>
          </div>
          <div className="flex-1" />
          <div className="flex items-center gap-3 text-[10px] font-mono text-muted-foreground/40 uppercase tracking-widest">
            <span>Fabrication / Q1-2026</span>
            <span className="w-px h-3 bg-border" />
            <span>Live Operations</span>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-7xl mx-auto p-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
