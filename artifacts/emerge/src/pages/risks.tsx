import { Link } from "wouter";
import { useGetRiskSummary, getGetRiskSummaryQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, TrendingUp, Link as LinkIcon, ShieldAlert } from "lucide-react";

export default function Risks() {
  const { data: summary, isLoading } = useGetRiskSummary({
    query: { queryKey: getGetRiskSummaryQueryKey() }
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (!summary) return null;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold tracking-tight">Risk Review</h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-6">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-sm font-medium text-destructive">High Risk Entities</p>
                <p className="text-4xl font-bold font-mono mt-2 text-destructive">{summary.highRiskCount}</p>
              </div>
              <AlertTriangle className="w-8 h-8 text-destructive/50" />
            </div>
          </CardContent>
        </Card>
        
        <Card className="border-warning/50 bg-warning/5">
          <CardContent className="p-6">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-sm font-medium text-warning">Medium Risk Entities</p>
                <p className="text-4xl font-bold font-mono mt-2 text-warning">{summary.mediumRiskCount}</p>
              </div>
              <ShieldAlert className="w-8 h-8 text-warning/50" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Low Risk Entities</p>
                <p className="text-4xl font-bold font-mono mt-2">{summary.lowRiskCount}</p>
              </div>
              <TrendingUp className="w-8 h-8 text-muted-foreground/50" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-destructive/20">
          <CardHeader>
            <CardTitle className="text-destructive flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              Critical Objects
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {summary.criticalObjects.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground text-center">No critical objects found.</p>
            ) : (
              <div className="divide-y divide-border">
                {summary.criticalObjects.map(obj => (
                  <div key={obj.id} className="p-4 flex justify-between items-center hover:bg-muted/50">
                    <div>
                      <Link href={`/entities/${obj.id}`} className="font-semibold hover:underline">
                        {obj.name}
                      </Link>
                      <div className="text-xs text-muted-foreground font-mono mt-1">{obj.typeKey}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-xl font-bold font-mono text-destructive">{obj.riskScore}</div>
                      <div className="text-xs text-muted-foreground mt-1">Risk Score</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Risk by Type</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {summary.riskByType.map(type => (
                  <div key={type.typeKey} className="flex items-center justify-between">
                    <div>
                      <div className="font-medium">{type.label}</div>
                      <div className="text-xs text-muted-foreground font-mono">{type.count} objects</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-32 h-2 bg-muted rounded-full overflow-hidden">
                        <div 
                          className={`h-full ${type.avgRiskScore > 60 ? 'bg-destructive' : type.avgRiskScore > 30 ? 'bg-warning' : 'bg-primary'}`} 
                          style={{ width: `${Math.min(100, Math.max(0, type.avgRiskScore))}%` }}
                        />
                      </div>
                      <div className="w-8 text-right font-mono text-sm">{Math.round(type.avgRiskScore)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <LinkIcon className="w-5 h-5 text-warning" />
                Missing Links Detection
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
               {summary.missingLinks.length === 0 ? (
                <p className="p-6 text-sm text-muted-foreground text-center">No missing links detected.</p>
              ) : (
                <div className="divide-y divide-border">
                  {summary.missingLinks.map((item, i) => (
                    <div key={i} className="p-4 text-sm hover:bg-muted/50">
                      <div className="flex gap-2 mb-1">
                        <Link href={`/entities/${item.objectId}`} className="font-medium hover:underline text-primary">
                          {item.objectName}
                        </Link>
                        <Badge variant="outline" className="font-mono text-[10px]">{item.typeKey}</Badge>
                      </div>
                      <p className="text-muted-foreground">{item.issue}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
