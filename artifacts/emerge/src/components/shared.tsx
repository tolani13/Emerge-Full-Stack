import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, Database, Loader2, ServerCrash } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";

// ── StatusBadge ─────────────────────────────────────────────────────────────
const STATUS_STYLES: Record<string, string> = {
  active:    "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
  warning:   "bg-amber-500/10 text-amber-400 border-amber-500/30",
  critical:  "bg-red-500/10 text-red-400 border-red-500/30",
  down:      "bg-red-900/20 text-red-300 border-red-700/40",
  blocked:   "bg-orange-500/10 text-orange-400 border-orange-500/30",
  delayed:   "bg-amber-700/10 text-amber-300 border-amber-700/30",
  inactive:  "bg-slate-500/10 text-slate-400 border-slate-500/30",
  archived:  "bg-slate-700/10 text-slate-500 border-slate-700/30",
  pending:   "bg-blue-500/10 text-blue-400 border-blue-500/30",
  approved:  "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
  rejected:  "bg-red-500/10 text-red-400 border-red-500/30",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={cn("font-mono text-[10px] uppercase tracking-wider", STATUS_STYLES[status] ?? STATUS_STYLES.inactive)}>
      {status}
    </Badge>
  );
}

// ── PriorityBadge ────────────────────────────────────────────────────────────
const PRIORITY_STYLES: Record<string, string> = {
  critical: "bg-red-500/15 text-red-400 border-red-500/30",
  high:     "bg-orange-500/15 text-orange-400 border-orange-500/30",
  medium:   "bg-amber-500/15 text-amber-400 border-amber-500/30",
  low:      "bg-slate-500/15 text-slate-400 border-slate-500/30",
};

export function PriorityBadge({ priority }: { priority: string | null | undefined }) {
  if (!priority) return null;
  return (
    <Badge variant="outline" className={cn("font-mono text-[10px] uppercase tracking-wider", PRIORITY_STYLES[priority] ?? PRIORITY_STYLES.low)}>
      {priority}
    </Badge>
  );
}

// ── ObjectTypeBadge ──────────────────────────────────────────────────────────
export function ObjectTypeBadge({ typeKey, typeLabel, color }: { typeKey: string; typeLabel?: string; color?: string | null }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color ?? "#64748b" }} />
      {typeLabel ?? typeKey}
    </span>
  );
}

// ── RiskBar ──────────────────────────────────────────────────────────────────
export function RiskScore({ score }: { score: number | null | undefined }) {
  if (score == null) return <span className="text-muted-foreground font-mono text-sm">—</span>;
  const color = score >= 80 ? "text-red-400" : score >= 50 ? "text-amber-400" : "text-emerald-400";
  return <span className={cn("font-mono font-bold text-sm", color)}>{score}</span>;
}

// ── MetricCard ───────────────────────────────────────────────────────────────
interface MetricCardProps {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  trend?: string;
  alert?: boolean;
  warning?: boolean;
  className?: string;
}

export function MetricCard({ label, value, icon, trend, alert, warning, className }: MetricCardProps) {
  return (
    <Card className={cn(
      "relative overflow-hidden",
      alert && "border-red-500/30 bg-red-900/5",
      warning && "border-amber-500/30 bg-amber-900/5",
      className
    )}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">{label}</p>
            <p className={cn(
              "text-3xl font-bold font-mono leading-none",
              alert && "text-red-400",
              warning && !alert && "text-amber-400"
            )}>
              {value}
            </p>
            {trend && <p className="text-xs text-muted-foreground mt-1.5">{trend}</p>}
          </div>
          <div className={cn(
            "p-2 rounded-md shrink-0",
            alert ? "bg-red-500/10 text-red-400" : warning ? "bg-amber-500/10 text-amber-400" : "bg-primary/10 text-primary"
          )}>
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ── EmptyState ───────────────────────────────────────────────────────────────
export function EmptyState({ title = "No data", description, icon }: { title?: string; description?: string; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center gap-3">
      <div className="p-4 bg-muted/30 rounded-full text-muted-foreground">
        {icon ?? <Database className="w-8 h-8" />}
      </div>
      <div>
        <p className="font-medium text-foreground">{title}</p>
        {description && <p className="text-sm text-muted-foreground mt-1">{description}</p>}
      </div>
    </div>
  );
}

// ── LoadingState ─────────────────────────────────────────────────────────────
export function LoadingState({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-6">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-12 w-full" style={{ opacity: 1 - i * 0.15 }} />
      ))}
    </div>
  );
}

// ── ErrorState ───────────────────────────────────────────────────────────────
export function ErrorState({ message = "An error occurred while loading data." }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center gap-3">
      <div className="p-4 bg-destructive/10 rounded-full text-destructive">
        <ServerCrash className="w-8 h-8" />
      </div>
      <div>
        <p className="font-medium text-foreground">Failed to load</p>
        <p className="text-sm text-muted-foreground mt-1">{message}</p>
      </div>
    </div>
  );
}

// ── ConfirmDialog ────────────────────────────────────────────────────────────
interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
}

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel = "Confirm", destructive, onConfirm }: ConfirmDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className={destructive ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : undefined}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ── DetailDrawer ─────────────────────────────────────────────────────────────
interface DetailDrawerProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  children: React.ReactNode;
}

export function DetailDrawer({ open, onOpenChange, title, children }: DetailDrawerProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-[500px] sm:max-w-[500px] overflow-y-auto bg-background border-border">
        <SheetHeader>
          <SheetTitle className="font-mono tracking-tight">{title}</SheetTitle>
        </SheetHeader>
        <div className="mt-6">{children}</div>
      </SheetContent>
    </Sheet>
  );
}

// ── SectionHeader ────────────────────────────────────────────────────────────
export function SectionHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-muted-foreground mt-0.5">{subtitle}</p>}
      </div>
      {children && <div className="flex items-center gap-2 shrink-0">{children}</div>}
    </div>
  );
}
