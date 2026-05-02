import { useState } from "react";
import { useListActions, getListActionsQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { ArrowRight, Database, GitMerge, FileEdit, Trash2, ShieldAlert } from "lucide-react";

export default function Actions() {
  const [actionFilter, setActionFilter] = useState<string>("all");
  const [page, setPage] = useState(0);
  const limit = 50;

  const { data: actionsData, isLoading } = useListActions(
    { 
      actionType: actionFilter !== "all" ? actionFilter : undefined,
      limit,
      offset: page * limit
    }, 
    { query: { queryKey: getListActionsQueryKey({ 
      actionType: actionFilter !== "all" ? actionFilter : undefined,
      limit,
      offset: page * limit
    }) } }
  );

  // Fallback to empty array if actions is paginated or direct array
  // Assuming the API returns an array directly based on the schemas, but often lists return { items, total }. Let's assume array based on schema review.
  const actions = Array.isArray(actionsData) ? actionsData : [];

  const getActionIcon = (type: string) => {
    switch (type) {
      case 'create': return <Database className="w-4 h-4 text-emerald-500" />;
      case 'update': return <FileEdit className="w-4 h-4 text-primary" />;
      case 'delete': return <Trash2 className="w-4 h-4 text-destructive" />;
      case 'link': return <GitMerge className="w-4 h-4 text-primary" />;
      case 'unlink': return <GitMerge className="w-4 h-4 text-warning" />;
      case 'status_change': return <ShieldAlert className="w-4 h-4 text-warning" />;
      default: return <Database className="w-4 h-4 text-muted-foreground" />;
    }
  };

  const getActionColor = (type: string) => {
    switch (type) {
      case 'create': return "text-emerald-500 bg-emerald-500/10 border-emerald-500/20";
      case 'delete': return "text-destructive bg-destructive/10 border-destructive/20";
      case 'status_change': return "text-warning bg-warning/10 border-warning/20";
      default: return "text-primary bg-primary/10 border-primary/20";
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold tracking-tight">Action Center</h2>
        <div className="flex items-center gap-4">
          <Select value={actionFilter} onValueChange={setActionFilter}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Action type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Actions</SelectItem>
              <SelectItem value="create">Create</SelectItem>
              <SelectItem value="update">Update</SelectItem>
              <SelectItem value="delete">Delete</SelectItem>
              <SelectItem value="link">Link</SelectItem>
              <SelectItem value="status_change">Status Change</SelectItem>
              <SelectItem value="import">Import</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-4 border-b border-border">
          <CardTitle>System Audit Log</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-4">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : actions.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground">
              No actions found.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {actions.map(action => (
                <div key={action.id} className="p-4 hover:bg-muted/30 transition-colors flex gap-4">
                  <div className="mt-1">
                    {getActionIcon(action.actionType)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          {action.description}
                        </p>
                        <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                          <span className={`px-1.5 py-0.5 rounded font-mono border ${getActionColor(action.actionType)}`}>
                            {action.actionType.toUpperCase()}
                          </span>
                          {action.objectId && (
                            <>
                              <span>•</span>
                              <Link href={`/entities/${action.objectId}`} className="hover:underline text-primary hover:text-primary/80">
                                {action.objectName || `Object #${action.objectId}`}
                              </Link>
                              {action.objectType && <span className="font-mono text-[10px]">({action.objectType})</span>}
                            </>
                          )}
                        </div>
                      </div>
                      <div className="text-right text-xs whitespace-nowrap">
                        <div className="text-foreground">{new Date(action.createdAt).toLocaleString()}</div>
                        <div className="text-muted-foreground font-mono mt-1">{action.actor}</div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      
      <div className="flex justify-between items-center pt-2">
        <Button 
          variant="outline" 
          disabled={page === 0} 
          onClick={() => setPage(p => p - 1)}
        >
          Previous
        </Button>
        <span className="text-sm font-mono text-muted-foreground">Page {page + 1}</span>
        <Button 
          variant="outline" 
          disabled={actions.length < limit} 
          onClick={() => setPage(p => p + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
