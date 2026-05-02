import { useState } from "react";
import { 
  useListObjects, 
  getListObjectsQueryKey, 
  useListObjectTypes, 
  getListObjectTypesQueryKey 
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Link } from "wouter";
import { Search, Filter } from "lucide-react";
import { useDebounce } from "@/hooks/use-debounce";

export default function Entities() {
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const { data: types } = useListObjectTypes({
    query: { queryKey: getListObjectTypesQueryKey() }
  });

  const { data, isLoading } = useListObjects(
    { 
      search: debouncedSearch || undefined, 
      type: typeFilter !== "all" ? typeFilter : undefined,
      status: statusFilter !== "all" ? statusFilter : undefined
    }, 
    { query: { queryKey: getListObjectsQueryKey({ 
      search: debouncedSearch || undefined,
      type: typeFilter !== "all" ? typeFilter : undefined,
      status: statusFilter !== "all" ? statusFilter : undefined
    }) } }
  );

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active": return "bg-emerald-500/10 text-emerald-500 border-emerald-500/20";
      case "warning": return "bg-warning/10 text-warning border-warning/20";
      case "critical": return "bg-destructive/10 text-destructive border-destructive/20";
      case "inactive": return "bg-muted text-muted-foreground border-border";
      case "archived": return "bg-secondary text-secondary-foreground border-border";
      default: return "bg-primary/10 text-primary border-primary/20";
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold tracking-tight">Entity Registry</h2>
      </div>

      <Card>
        <CardHeader className="pb-4 border-b border-border">
          <div className="flex flex-col sm:flex-row gap-4 justify-between items-center">
            <div className="relative w-full sm:w-96">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search entities..."
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                data-testid="input-search-entities"
              />
            </div>
            <div className="flex w-full sm:w-auto gap-4 items-center">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-[180px]" data-testid="select-type-filter">
                  <SelectValue placeholder="Filter by type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  {types?.map(t => (
                    <SelectItem key={t.slug} value={t.slug}>
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: t.color ?? undefined }} />
                        {t.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[180px]" data-testid="select-status-filter">
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="warning">Warning</SelectItem>
                  <SelectItem value="critical">Critical</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="archived">Archived</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-4">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : !data || data.objects.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground">
              No entities found matching your criteria.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {data.objects.map(obj => {
                const typeInfo = types?.find(t => t.slug === obj.typeKey);
                return (
                  <div key={obj.id} className="p-4 hover:bg-muted/50 transition-colors flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-1">
                        <Link href={`/entities/${obj.id}`} className="font-semibold text-lg hover:underline text-foreground truncate" data-testid={`link-entity-${obj.id}`}>
                          {obj.name}
                        </Link>
                        <Badge variant="outline" className={getStatusColor(obj.status)}>
                          {obj.status.toUpperCase()}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-3 text-sm text-muted-foreground">
                        <div className="flex items-center gap-1.5">
                          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: typeInfo?.color || 'var(--primary)' }} />
                          <span className="font-mono">{obj.typeKey}</span>
                        </div>
                        {obj.owner && (
                          <>
                            <span>•</span>
                            <span>Owner: {obj.owner}</span>
                          </>
                        )}
                        <span>•</span>
                        <span>Links: {obj.linkCount}</span>
                        {obj.riskScore !== undefined && (
                          <>
                            <span>•</span>
                            <span className={obj.riskScore > 70 ? 'text-destructive' : obj.riskScore > 30 ? 'text-warning' : 'text-emerald-500'}>
                              Risk: {obj.riskScore}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
