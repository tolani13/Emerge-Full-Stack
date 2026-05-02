import { useState, useRef, useEffect, useMemo } from "react";
import { useParams, Link } from "wouter";
import { 
  useGetObject, 
  getGetObjectQueryKey, 
  useUpdateObject, 
  useDeleteObject,
  useListObjectTypes,
  getListObjectTypesQueryKey
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Edit, Trash2, Link as LinkIcon, Activity, AlertTriangle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { 
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useQueryClient } from "@tanstack/react-query";

export default function EntityDetail() {
  const params = useParams();
  const id = Number(params.id);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: entity, isLoading } = useGetObject(id, {
    query: { enabled: !!id, queryKey: getGetObjectQueryKey(id) }
  });

  const { data: types } = useListObjectTypes({
    query: { queryKey: getListObjectTypesQueryKey() }
  });

  const deleteMutation = useDeleteObject();

  const handleDelete = () => {
    deleteMutation.mutate({ id }, {
      onSuccess: () => {
        toast({ title: "Entity deleted" });
        window.location.href = "/entities"; // Using wouter Link would be better but this works for full page replacement
      },
      onError: (err) => {
        toast({ title: "Failed to delete entity", variant: "destructive" });
      }
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-1/4" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!entity) return <div className="p-8 text-center text-muted-foreground">Entity not found.</div>;

  const typeInfo = types?.find(t => t.key === entity.typeKey);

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
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href="/entities">
            <ArrowLeft className="w-4 h-4" />
          </Link>
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h2 className="text-3xl font-bold tracking-tight">{entity.name}</h2>
            <Badge variant="outline" className={getStatusColor(entity.status)}>
              {entity.status.toUpperCase()}
            </Badge>
          </div>
          <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground">
            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: typeInfo?.color || 'var(--primary)' }} />
            <span className="font-mono">{entity.typeKey}</span>
            <span>•</span>
            <span>ID: {entity.id}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" data-testid="btn-edit-entity">
            <Edit className="w-4 h-4 mr-2" /> Edit
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" data-testid="btn-delete-entity">
                <Trash2 className="w-4 h-4 mr-2" /> Delete
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                <AlertDialogDescription>
                  This action cannot be undone. This will permanently delete the entity
                  "{entity.name}" and all its links.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Overview</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <h4 className="text-sm font-medium text-muted-foreground mb-1">Description</h4>
                <p className="text-foreground">{entity.description || "No description provided."}</p>
              </div>
              
              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-border">
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-1">Owner</h4>
                  <p className="font-mono">{entity.owner || "Unassigned"}</p>
                </div>
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-1">Risk Score</h4>
                  <div className="flex items-center gap-2">
                    <span className={`text-2xl font-bold font-mono ${entity.riskScore !== undefined && entity.riskScore > 70 ? 'text-destructive' : entity.riskScore !== undefined && entity.riskScore > 30 ? 'text-warning' : 'text-emerald-500'}`}>
                      {entity.riskScore ?? "N/A"}
                    </span>
                    {entity.riskScore !== undefined && entity.riskScore > 70 && (
                      <AlertTriangle className="w-5 h-5 text-destructive" />
                    )}
                  </div>
                </div>
              </div>

              {entity.tags && entity.tags.length > 0 && (
                <div className="pt-4 border-t border-border">
                  <h4 className="text-sm font-medium text-muted-foreground mb-2">Tags</h4>
                  <div className="flex flex-wrap gap-2">
                    {entity.tags.map(tag => (
                      <Badge key={tag} variant="secondary" className="font-mono text-xs">{tag}</Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Properties</CardTitle>
            </CardHeader>
            <CardContent>
              {Object.keys(entity.properties || {}).length === 0 ? (
                <p className="text-sm text-muted-foreground">No properties defined.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
                  {Object.entries(entity.properties || {}).map(([key, value]) => (
                    <div key={key}>
                      <h4 className="text-sm font-medium text-muted-foreground mb-1">{key}</h4>
                      <p className="font-mono text-sm bg-muted/50 p-2 rounded border border-border">
                        {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Tabs defaultValue="links" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="links">
                <LinkIcon className="w-4 h-4 mr-2" /> Links
              </TabsTrigger>
              <TabsTrigger value="history">
                <Activity className="w-4 h-4 mr-2" /> History
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value="links" className="mt-4">
              <Card>
                <CardHeader className="py-4">
                  <CardTitle className="text-base">Inbound Links ({entity.inboundLinks?.length || 0})</CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <div className="space-y-3">
                    {entity.inboundLinks?.map(link => (
                      <div key={`in-${link.id}`} className="text-sm border border-border rounded p-3 bg-muted/30">
                        <div className="text-muted-foreground mb-1 text-xs">From: <span className="font-mono text-primary">{link.linkTypeKey}</span></div>
                        <Link href={`/entities/${link.fromObjectId}`} className="font-medium hover:underline flex items-center gap-2">
                          <ArrowLeft className="w-3 h-3" />
                          {link.fromObject?.name || `Object #${link.fromObjectId}`}
                        </Link>
                      </div>
                    ))}
                    {(!entity.inboundLinks || entity.inboundLinks.length === 0) && (
                      <p className="text-xs text-muted-foreground text-center py-2">No inbound links</p>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card className="mt-4">
                <CardHeader className="py-4">
                  <CardTitle className="text-base">Outbound Links ({entity.outboundLinks?.length || 0})</CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <div className="space-y-3">
                    {entity.outboundLinks?.map(link => (
                      <div key={`out-${link.id}`} className="text-sm border border-border rounded p-3 bg-muted/30">
                        <div className="text-muted-foreground mb-1 text-xs">To: <span className="font-mono text-primary">{link.linkTypeKey}</span></div>
                        <Link href={`/entities/${link.toObjectId}`} className="font-medium hover:underline flex items-center gap-2">
                          {link.toObject?.name || `Object #${link.toObjectId}`}
                          <ArrowLeft className="w-3 h-3 rotate-180" />
                        </Link>
                      </div>
                    ))}
                    {(!entity.outboundLinks || entity.outboundLinks.length === 0) && (
                      <p className="text-xs text-muted-foreground text-center py-2">No outbound links</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="history" className="mt-4">
              <Card>
                <CardContent className="p-0">
                  <div className="divide-y divide-border">
                    {entity.recentActions?.map(action => (
                      <div key={action.id} className="p-4 text-sm">
                        <div className="flex justify-between mb-1">
                          <span className="font-mono text-primary">{action.actionType}</span>
                          <span className="text-muted-foreground text-xs">{new Date(action.createdAt).toLocaleDateString()}</span>
                        </div>
                        <p>{action.description}</p>
                        <p className="text-xs text-muted-foreground mt-2">Actor: {action.actor}</p>
                      </div>
                    ))}
                    {(!entity.recentActions || entity.recentActions.length === 0) && (
                      <p className="text-sm text-muted-foreground text-center py-8">No recent history</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
