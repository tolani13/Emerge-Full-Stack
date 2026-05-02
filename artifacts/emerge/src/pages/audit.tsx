import { useState } from "react";
import { Link } from "wouter";
import {
  useListAuditEvents,
  getListAuditEventsQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SectionHeader, LoadingState, EmptyState } from "@/components/shared";
import { ClipboardList, ExternalLink } from "lucide-react";

const EVENT_COLORS: Record<string, string> = {
  "object.created":    "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  "object.updated":    "text-blue-400 bg-blue-500/10 border-blue-500/20",
  "object.deleted":    "text-red-400 bg-red-500/10 border-red-500/20",
  "link.created":      "text-violet-400 bg-violet-500/10 border-violet-500/20",
  "link.deleted":      "text-orange-400 bg-orange-500/10 border-orange-500/20",
  "action.completed":  "text-cyan-400 bg-cyan-500/10 border-cyan-500/20",
  "import.completed":  "text-teal-400 bg-teal-500/10 border-teal-500/20",
  "seed.completed":    "text-teal-400 bg-teal-500/10 border-teal-500/20",
};

const EVENT_TYPE_OPTIONS = [
  { value: "all",               label: "All Event Types" },
  { value: "object.created",    label: "Object Created" },
  { value: "object.updated",    label: "Object Updated" },
  { value: "object.deleted",    label: "Object Deleted" },
  { value: "link.created",      label: "Link Created" },
  { value: "link.deleted",      label: "Link Deleted" },
  { value: "action.completed",  label: "Action Completed" },
  { value: "import.completed",  label: "Import Completed" },
];

const PAGE_SIZE = 50;

export default function AuditLog() {
  const [page, setPage] = useState(0);
  const [eventTypeFilter, setEventTypeFilter] = useState("all");

  const { data: events, isLoading } = useListAuditEvents(
    {
      eventType: eventTypeFilter !== "all" ? eventTypeFilter : undefined,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
    },
    {
      query: {
        queryKey: getListAuditEventsQueryKey({
          eventType: eventTypeFilter !== "all" ? eventTypeFilter : undefined,
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE,
        }),
      },
    }
  );

  const rows = Array.isArray(events) ? events : [];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Audit Log"
        subtitle="Append-only record of all platform events across objects, links, imports, and workflow actions."
      >
        <Select value={eventTypeFilter} onValueChange={(v) => { setEventTypeFilter(v); setPage(0); }}>
          <SelectTrigger className="w-[200px] h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EVENT_TYPE_OPTIONS.map(o => (
              <SelectItem key={o.value} value={o.value} className="text-xs">{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SectionHeader>

      <Card>
        <CardHeader className="py-3 px-5 border-b border-border flex flex-row items-center justify-between">
          <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">
            {rows.length > 0 ? `${rows.length} events` : "Audit Trail"}
          </CardTitle>
          <Badge variant="outline" className="font-mono text-[10px]">
            Page {page + 1}
          </Badge>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <LoadingState rows={6} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<ClipboardList className="w-8 h-8" />}
              title="No audit events"
              description="Events will appear here as objects, links, and imports are created."
            />
          ) : (
            <div className="divide-y divide-border">
              {rows.map((event) => {
                const colorClass = EVENT_COLORS[event.eventType] ?? "text-slate-400 bg-slate-500/10 border-slate-500/20";
                return (
                  <div key={event.id} className="flex gap-4 px-5 py-3 hover:bg-white/2 transition-colors">
                    {/* Event type */}
                    <div className="shrink-0 pt-0.5">
                      <Badge variant="outline" className={`font-mono text-[9px] uppercase tracking-wider ${colorClass}`}>
                        {event.eventType}
                      </Badge>
                    </div>

                    {/* Summary + meta */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-foreground leading-snug">{event.summary}</p>
                      <div className="flex items-center gap-3 mt-1 text-[10px] font-mono text-muted-foreground">
                        {event.actor && <span>actor: {event.actor}</span>}
                        {event.objectId && (
                          <Link
                            href={`/entities/${event.objectId}`}
                            className="flex items-center gap-1 text-primary hover:underline"
                          >
                            obj:{event.objectId}
                            <ExternalLink className="w-2.5 h-2.5" />
                          </Link>
                        )}
                        {event.linkId && <span>link:{event.linkId}</span>}
                      </div>
                    </div>

                    {/* Timestamp */}
                    <div className="shrink-0 text-right text-[10px] font-mono text-muted-foreground">
                      <div>{new Date(event.createdAt).toLocaleDateString()}</div>
                      <div className="text-muted-foreground/60">{new Date(event.createdAt).toLocaleTimeString()}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center justify-between">
        <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(p => p - 1)}>
          Previous
        </Button>
        <span className="text-xs font-mono text-muted-foreground">Page {page + 1}</span>
        <Button variant="outline" size="sm" disabled={rows.length < PAGE_SIZE} onClick={() => setPage(p => p + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}
