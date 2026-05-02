import { useSeedDemoData } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { AlertTriangle, Database, Upload, FileText } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function ImportPage() {
  const seedMutation = useSeedDemoData();
  const { toast } = useToast();

  const handleSeed = () => {
    seedMutation.mutate(undefined, {
      onSuccess: (res) => {
        toast({ 
          title: "Demo data seeded successfully", 
          description: `Generated objects and relationships for evaluation.`
        });
      },
      onError: (err) => {
        toast({ title: "Error seeding data", description: String(err), variant: "destructive" });
      }
    });
  };

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight">Data Import & Generation</h2>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="border-primary/20 bg-primary/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="w-5 h-5 text-primary" />
              Seed Demo Environment
            </CardTitle>
            <CardDescription>
              Populate the foundry with realistic sample manufacturing data, including facilities, machines, processes, and interconnected risks.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Alert className="mb-6 bg-background/50 border-primary/20">
              <AlertTriangle className="h-4 w-4 text-primary" />
              <AlertTitle>Notice</AlertTitle>
              <AlertDescription className="text-xs text-muted-foreground">
                This will inject synthetic data into the active environment. It does not delete existing data.
              </AlertDescription>
            </Alert>
            <Button 
              onClick={handleSeed} 
              disabled={seedMutation.isPending} 
              className="w-full font-mono font-bold"
              size="lg"
              data-testid="btn-seed-data"
            >
              {seedMutation.isPending ? "INJECTING SYNDATA..." : "INITIALIZE DEMO DATA"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-muted-foreground" />
              CSV Bulk Import
            </CardTitle>
            <CardDescription>
              Import bulk objects from tabular data. Requires strict schema alignment.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="border-2 border-dashed border-border rounded-lg p-12 text-center hover:bg-muted/30 transition-colors cursor-pointer group">
              <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-4 group-hover:text-primary transition-colors" />
              <p className="text-sm font-medium">Click to select or drag and drop a CSV file</p>
              <p className="text-xs text-muted-foreground mt-2 font-mono">max 50mb</p>
            </div>
            
            <div className="mt-6">
              <Button variant="outline" className="w-full" disabled>
                Review Mapping & Import
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
