import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import CoOwnersPage from "@/pages/CoOwnersPage";
import SieImportPage from "@/pages/SieImportPage";
import AdjustmentsPage from "@/pages/AdjustmentsPage";
import ProcessingPage from "@/pages/ProcessingPage";
import ReviewPage from "@/pages/ReviewPage";
import SruExportPage from "@/pages/SruExportPage";
import SruMappingPage from "@/pages/SruMappingPage";
import TaxRatesPage from "@/pages/TaxRatesPage";
import AppHeader from "@/components/layout/AppHeader";
import Sidebar from "@/components/layout/Sidebar";

function Router() {
  return (
    <Switch>
      <Route path="/" component={CoOwnersPage} />
      <Route path="/co-owners" component={CoOwnersPage} />
      <Route path="/sie-import" component={SieImportPage} />
      <Route path="/adjustments" component={AdjustmentsPage} />
      <Route path="/processing" component={ProcessingPage} />
      <Route path="/review" component={ReviewPage} />
      <Route path="/sru-export" component={SruExportPage} />
      <Route path="/sru-mapping" component={SruMappingPage} />
      <Route path="/tax-rates" component={TaxRatesPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <div className="min-h-screen bg-background">
          <AppHeader />
          <div className="flex min-h-screen">
            <Sidebar />
            <main className="flex-1 p-6">
              <Router />
            </main>
          </div>
        </div>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
