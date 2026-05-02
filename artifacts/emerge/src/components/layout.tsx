import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import {
  Activity,
  AlertTriangle,
  Box,
  GitMerge,
  Globe,
  Settings,
  UploadCloud,
  LayoutDashboard,
} from "lucide-react";

interface LayoutProps {
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/entities", label: "Entity Registry", icon: Box },
  { href: "/graph", label: "Graph Explorer", icon: Globe },
  { href: "/relationships", label: "Relationships", icon: GitMerge },
  { href: "/risks", label: "Risk Review", icon: AlertTriangle },
  { href: "/actions", label: "Action Center", icon: Activity },
  { href: "/import", label: "Import Center", icon: UploadCloud },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Layout({ children }: LayoutProps) {
  const [location] = useLocation();

  return (
    <div className="min-h-screen bg-background text-foreground flex">
      {/* Sidebar */}
      <aside className="w-64 border-r border-border bg-sidebar flex flex-col hidden md:flex">
        <div className="h-14 flex items-center px-4 border-b border-border">
          <div className="flex items-center gap-2 text-primary font-mono font-bold tracking-tight">
            <Box className="w-5 h-5" />
            <span>EMERGENT CHAOS</span>
          </div>
        </div>
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
            
            return (
              <Link key={item.href} href={item.href} className={cn(
                "flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-md transition-colors",
                isActive 
                  ? "bg-primary/10 text-primary" 
                  : "text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent"
              )}>
                <Icon className="w-4 h-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b border-border bg-card/50 backdrop-blur flex items-center px-6 sticky top-0 z-10">
          <h1 className="text-sm font-mono font-medium text-muted-foreground uppercase tracking-wider">
            {NAV_ITEMS.find((item) => location === item.href || (item.href !== "/" && location.startsWith(item.href)))?.label || "Foundry"}
          </h1>
        </header>
        <div className="flex-1 p-6 overflow-y-auto">
          <div className="max-w-6xl mx-auto">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
