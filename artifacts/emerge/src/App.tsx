import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";

import { Layout } from "@/components/layout";

// Pages
import Dashboard from "@/pages/dashboard";
import Entities from "@/pages/entities";
import EntityDetail from "@/pages/entity-detail";
import Graph from "@/pages/graph";
import Relationships from "@/pages/relationships";
import Risks from "@/pages/risks";
import ActionCenter from "@/pages/actions";
import AuditLog from "@/pages/audit";
import PipelinePage from "@/pages/pipeline";
import SettingsPage from "@/pages/settings";
import ExecutiveBriefing from "@/pages/briefing";
import About from "@/pages/about";
import IntelligenceLab from "@/pages/intelligence";
import ObjectExplorer from "@/pages/explorer";
import GovernanceCenter from "@/pages/governance";
import WorkflowStudio from "@/pages/workflow-studio";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/entities" component={Entities} />
        <Route path="/entities/:id" component={EntityDetail} />
        <Route path="/graph" component={Graph} />
        <Route path="/relationships" component={Relationships} />
        <Route path="/pipeline" component={PipelinePage} />
        <Route path="/risks" component={Risks} />
        <Route path="/actions" component={ActionCenter} />
        <Route path="/audit" component={AuditLog} />
        <Route path="/briefing" component={ExecutiveBriefing} />
        <Route path="/settings" component={SettingsPage} />
        <Route path="/intelligence" component={IntelligenceLab} />
        <Route path="/explorer" component={ObjectExplorer} />
        <Route path="/governance" component={GovernanceCenter} />
        <Route path="/workflow-studio" component={WorkflowStudio} />
        <Route path="/about" component={About} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
