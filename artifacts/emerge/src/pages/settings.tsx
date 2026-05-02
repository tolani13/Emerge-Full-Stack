import { useListObjectTypes, getListObjectTypesQueryKey, useListLinkTypes, getListLinkTypesQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Box, GitMerge, ArrowRight } from "lucide-react";

export default function SettingsPage() {
  const { data: objectTypes, isLoading: loadingObj } = useListObjectTypes({
    query: { queryKey: getListObjectTypesQueryKey() }
  });

  const { data: linkTypes, isLoading: loadingLinks } = useListLinkTypes({
    query: { queryKey: getListLinkTypesQueryKey() }
  });

  if (loadingObj || loadingLinks) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold tracking-tight">Platform Configuration</h2>
      </div>
      
      <Tabs defaultValue="objects" className="w-full">
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="objects">
            <Box className="w-4 h-4 mr-2" />
            Ontology Objects
          </TabsTrigger>
          <TabsTrigger value="links">
            <GitMerge className="w-4 h-4 mr-2" />
            Link Types
          </TabsTrigger>
        </TabsList>
        
        <TabsContent value="objects" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Object Type Definitions</CardTitle>
              <CardDescription>The foundational entity schemas permitted in the current environment.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {objectTypes?.map(t => (
                  <div key={t.key} className="p-4 border border-border rounded-lg bg-card hover:border-primary/50 transition-colors">
                    <div className="flex items-start gap-4">
                      <div className="w-4 h-4 rounded-full mt-1 shrink-0" style={{ backgroundColor: t.color || 'var(--primary)' }} />
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-start mb-2">
                          <h3 className="font-bold text-lg leading-tight">{t.label}</h3>
                          <Badge variant="outline" className="font-mono text-[10px]">{t.key}</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground mb-4">{t.description}</p>
                        
                        {t.propertySchema && (
                          <div className="bg-muted/30 p-3 rounded text-xs font-mono text-muted-foreground overflow-x-auto">
                            {JSON.stringify(t.propertySchema, null, 2)}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="links" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Link Type Definitions</CardTitle>
              <CardDescription>Permitted relationship vectors between ontology objects.</CardDescription>
            </CardHeader>
            <CardContent>
               <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {linkTypes?.map(t => (
                  <div key={t.key} className="p-4 border border-border rounded-lg bg-card hover:border-primary/50 transition-colors">
                    <div className="flex justify-between items-start mb-2">
                      <h3 className="font-bold text-lg leading-tight">{t.label}</h3>
                      <Badge variant="outline" className="font-mono text-[10px] bg-primary/10 text-primary border-primary/20">{t.key}</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mb-4">{t.description}</p>
                    
                    <div className="flex flex-col gap-2 p-3 bg-muted/30 rounded border border-border/50 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono w-12 text-muted-foreground">FROM:</span>
                        <div className="flex flex-wrap gap-1">
                          {t.fromTypes && t.fromTypes.length > 0 
                            ? t.fromTypes.map(ft => <Badge key={ft} variant="secondary" className="font-mono text-[10px]">{ft}</Badge>)
                            : <span className="text-muted-foreground italic">Any Type</span>
                          }
                        </div>
                      </div>
                      <div className="flex justify-center py-1">
                        <ArrowRight className="w-3 h-3 text-muted-foreground" />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono w-12 text-muted-foreground">TO:</span>
                        <div className="flex flex-wrap gap-1">
                          {t.toTypes && t.toTypes.length > 0 
                            ? t.toTypes.map(tt => <Badge key={tt} variant="secondary" className="font-mono text-[10px]">{tt}</Badge>)
                            : <span className="text-muted-foreground italic">Any Type</span>
                          }
                        </div>
                      </div>
                    </div>
                    
                    <div className="mt-3 text-xs font-mono text-muted-foreground flex justify-end">
                      {t.directed ? 'DIRECTED' : 'UNDIRECTED'}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
