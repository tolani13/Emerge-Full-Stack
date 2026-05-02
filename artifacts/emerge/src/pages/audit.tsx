import { useState } from "react";
import { Link } from "wouter";
import {
  useListAuditEvents,
  getListAuditEventsQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SectionHeader, LoadingState, EmptyState } from "@/components/shared";
import { ClipboardList, ExternalLink, ChevronDown, ChevronRight, Search, X } from "lucide-react";

// ─── Config ───────────────────────────────────────────────────────────────────

const EVENT_COLORS: Record<string, string> = {
  "object.created":        "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  "object.updated":        "text-blue-400 bg-blue-500/10 border-blue-500/20",
  "object.status_changed": "text-blue-400 bg-blue-500/10 border-blue-500/20",
  "object.deleted":        "text-red-400 bg-red-500/10 border-red-500/20",
  "link.created":          "text-violet-400 bg-violet-500/10 border-violet-500/20",
  "link.deleted":          "text-orange-400 bg-orange-500/10 border-orange-500/20",
  "action.submitted":      "text-amber-400 bg-amber-500/10 border-amber-500/20",
  "action.approved":       "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  "action.rejected":       "text-red-400 bg-red-500/10 border-red-500/20",
  "action.executed":       "text-cyan-400 bg-cyan-500/10 border-cyan-500/20",
  "action.failed":         "text-orange-400 bg-orange-500/10 border-orange-500/20",
  "import.completed":      "text-teal-400 bg-teal-500/10 border-teal-500/20",
  "seed.completed":        "text-teal-400 bg-teal-500/10 border-teal-500/20",
};

const EVENT_TYPE_OPTIONS = [
  { value: "all",                    label: "All Event Types" },
  { value: "object.created",         label: "Object Created" },
  { value: "object.updated",         label: "Object Updated" },
  { value: "object.status_changed",  label: "Status Changed" },
  { value: "object.deleted",         label: "Object Deleted" },
  { value: "link.created",           label: "Link Created" },
  { value: "link.deleted",           label: "Link Deleted" },
  { value: "action.submitted",       label: "Action Submitted" },
  { value: "action.approved",        label: "Action Approved" },
  { value: "action.rejected",        label: "Action Rejected" },
  { value: "action.executed",        label: "Action Executed" },
  { value: "action.failed",          label: "Action Failed" },
  { value: "import.completed",       label: "Import Completed" },
];

const PAGE_SIZE = 50;

function fmt(d: string) {
  return new Date(d).toLocaleString(undefined, {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
}

// ─── Event Row ────────────────────────────────────────────────────────────────

function EventRow({ event }: { event: any }) {
  const [expanded, setExpanded] = useState(false);
  const colorClass = EVENT_COLORS[event.eventType] ?? "text-slate-400 bg-slate-500/10 border-slate-500/20";
  const hasBefore = event.beforeJson && Object.keys(event.beforeJson).length > 0;
  const hasAfter  = event.afterJson  && Object.keys(event.afterJson).length > 0;
  const hasPayload = hasBefore || hasAfter;

  return (
    <div className="border-b border-border last:border-0">
      <div
        className={`flex gap-3 px-5 py-3 hover:bg-white/[0.02] transition-colors ${hasPayload ? "cursor-pointer" : ""}`}
        onClick={() => hasPayload && setExpanded((v) => !v)}
      >
        {/* Expand indicator */}
        {hasPayload ? (
          <div className="shrink-0 pt-1 text-muted-foreground">
            {expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          </div>
        ) : (
          <div className="shrink-0 w-3" />
        )}

        {/* Event type badge */}
        <div className="shrink-0 pt-0.5 w-40">
          <Badge variant="outline" className={`font-mono text-[9px] uppercase tracking-wider ${colorClass}`}>
            {event.eventType}
          </Badge>
        </div>

        {/* Summary + meta */}
        <div className="flex-1 min-w-0">
          <p className="text-sm text-foreground leading-snug">{event.summary}</p>
          <div className="flex items-center gap-3 mt-1 text-[10px] font-mono text-muted-foreground flex-wrap">
            {event.actor && <span>actor: {event.actor}</span>}
            {event.objectId && (
              <Link
                href={`/entities/${event.objectId}`}
                className="flex items-center gap-1 text-primary hover:underline"
                onClick={(e) => e.stopPropagation()}
              >
                obj:{event.objectId}
                <ExternalLink className="w-2.5 h-2.5" />
              </Link>
            )}
            {event.linkId && <span>link:{event.linkId}</span>}
            {event.actionId && (
              <Link
                href="/actions"
                className="flex items-center gap-1 text-primary hover:underline"
                onClick={(e) => e.stopPropagation()}
              >
                action:{event.actionId}
              </Link>
            )}
          </div>
        </div>

        {/* Timestamp */}
        <div className="shrink-0 text-right text-[10px] font-mono text-muted-foreground whitespace-nowrap">
          {fmt(event.createdAt)}
        </div>
      </div>

      {/* Before/after JSON */}
      {expanded && hasPayload && (
        <div className="px-5 pb-4 ml-6 grid grid-cols-2 gap-3">
          {hasBefore && (
            <div>
              <p className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground mb-1">Before</p>
              <pre className="text-[10px] font-mono bg-black/30 border border-border rounded p-2 overflow-auto max-h-28 text-red-300/70">
                {JSON.stringify(event.beforeJson, null, 2)}
              </pre>
            </div>
          )}
          {hasAfter && (
            <div>
              <p className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground mb-1">After</p>
              <pre className="text-[10px] font-mono bg-black/30 border border-border rounded p-2 overflow-auto max-h-28 text-emerald-300/70">
                {JSON.stringify(event.afterJson, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function AuditLog() {
  const [page, setPage] = useState(0);
  const [eventTypeFilter, setEventTypeFilter] = useState("all");
  const [actorFilter, setActorFilter]         = useState("");
  const [dateFrom, setDateFrom]               = useState("");
  const [dateTo, setDateTo]                   = useState("");

  const hasFilters = eventTypeFilter !== "all" || actorFilter || dateFrom || dateTo;

  const clearFilters = () => {
    setEventTypeFilter("all");
    setActorFilter("");
    setDateFrom("");
    setDateTo("");
    setPage(0);
  };

  const queryParams = {
    eventType: eventTypeFilter !== "all" ? eventTypeFilter : undefined,
    actor:     actorFilter || undefined,
    dateFrom:  dateFrom || undefined,
    dateTo:    dateTo || undefined,
    limit:     PAGE_SIZE,
    offset:    page * PAGE_SIZE,
  };

  const { data: events, isLoading } = useListAuditEvents(queryParams, {
    query: { queryKey: getListAuditEventsQueryKey(queryParams) },
  });

  const rows = Array.isArray(events) ? events : [];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Audit Log"
        subtitle="Append-only record of all platform events — objects, links, imports, and workflow actions."
      />

      {/* Filter bar */}
      <Card className="border-border">
        <CardContent className="p-4">
          <div className="flex items-end gap-3 flex-wrap">
            <div className="space-y-1">
              <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Event Type</p>
              <Select value={eventTypeFilter} onValueChange={(v) => { setEventTypeFilter(v); setPage(0); }}>
                <SelectTrigger className="w-[200px] h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EVENT_TYPE_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value} className="text-xs">{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Actor</p>
              <div className="relative">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground" />
                <Input
                  className="h-8 text-xs pl-7 w-40"
                  placeholder="Filter by actor…"
                  value={actorFilter}
                  onChange={(e) => { setActorFilter(e.target.value); setPage(0); }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">From Date</p>
              <Input
                type="date"
                className="h-8 text-xs w-36"
                value={dateFrom}
                onChange={(e) => { setDateFrom(e.target.value); setPage(0); }}
              />
            </div>

            <div className="space-y-1">
              <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">To Date</p>
              <Input
                type="date"
                className="h-8 text-xs w-36"
                value={dateTo}
                onChange={(e) => { setDateTo(e.target.value); setPage(0); }}
              />
            </div>

            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="h-8 text-xs gap-1.5 text-muted-foreground hover:text-foreground">
                <X className="w-3 h-3" />
                Clear filters
              </Button>
            )}

            <div className="ml-auto text-[10px] font-mono text-muted-foreground self-end pb-1">
              {rows.length} event{rows.length !== 1 ? "s" : ""} · page {page + 1}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Events table */}
      <Card className="border-border">
        <CardHeader className="py-3 px-5 border-b border-border">
          <CardTitle className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <ClipboardList className="w-3.5 h-3.5" />
            Audit Trail
            {hasFilters && <Badge variant="outline" className="text-[9px] text-amber-400 border-amber-500/30">filtered</Badge>}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <LoadingState rows={6} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<ClipboardList className="w-8 h-8" />}
              title="No audit events"
              description={hasFilters ? "No events match the current filters." : "Events appear here as objects, links, and imports are created."}
            />
          ) : (
            <div className="divide-y divide-border">
              {rows.map((event: any) => (
                <EventRow key={event.id} event={event} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center justify-between">
        <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
          Previous
        </Button>
        <span className="text-xs font-mono text-muted-foreground">Page {page + 1}</span>
        <Button variant="outline" size="sm" disabled={rows.length < PAGE_SIZE} onClick={() => setPage((p) => p + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}
