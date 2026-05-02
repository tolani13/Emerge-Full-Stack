import { useState } from "react";
import { Link } from "wouter";
import { 
  useListLinks, 
  getListLinksQueryKey,
  useListLinkTypes,
  getListLinkTypesQueryKey
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowRight, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Relationships() {
  const [typeFilter, setTypeFilter] = useState<string>("all");

  const { data: linkTypes } = useListLinkTypes({
    query: { queryKey: getListLinkTypesQueryKey() }
  });

  const { data: links, isLoading } = useListLinks(
    { linkType: typeFilter !== "all" ? typeFilter : undefined }, 
    { query: { queryKey: getListLinksQueryKey({ linkType: typeFilter !== "all" ? typeFilter : undefined }) } }
  );

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold tracking-tight">Relationship Manager</h2>
        <Button data-testid="btn-create-link">Create Link</Button>
      </div>

      <Card>
        <CardHeader className="pb-4 border-b border-border flex flex-row items-center justify-between">
          <CardTitle>All Links</CardTitle>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Filter by type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Relationship Types</SelectItem>
              {linkTypes?.map(t => (
                <SelectItem key={t.key} value={t.key}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-4">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : !links || links.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground">
              No links found matching criteria.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {links.map(link => (
                <div key={link.id} className="p-4 hover:bg-muted/50 transition-colors flex items-center justify-between">
                  <div className="flex items-center gap-4 flex-1">
                    <div className="flex-1 text-right">
                      <Link href={`/entities/${link.fromObjectId}`} className="font-medium hover:underline text-foreground">
                        {link.fromObject?.name || `Object #${link.fromObjectId}`}
                      </Link>
                      <div className="text-xs text-muted-foreground font-mono">
                        {link.fromObject?.typeKey || "unknown"}
                      </div>
                    </div>
                    
                    <div className="flex flex-col items-center px-4">
                      <span className="text-xs font-mono text-primary bg-primary/10 px-2 py-1 rounded">
                        {link.linkTypeKey}
                      </span>
                      <ArrowRight className="w-4 h-4 text-muted-foreground mt-1" />
                    </div>
                    
                    <div className="flex-1 text-left">
                      <Link href={`/entities/${link.toObjectId}`} className="font-medium hover:underline text-foreground">
                        {link.toObject?.name || `Object #${link.toObjectId}`}
                      </Link>
                      <div className="text-xs text-muted-foreground font-mono">
                        {link.toObject?.typeKey || "unknown"}
                      </div>
                    </div>
                  </div>
                  
                  <div className="pl-6">
                    <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
