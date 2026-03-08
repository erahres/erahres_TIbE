import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/hooks/use-auth";
import { ProtectedRoute } from "@/lib/protected-route";
import NotFound from "@/pages/not-found";
import AuthPage from "@/pages/AuthPage";
import ForgotPasswordPage from "@/pages/ForgotPasswordPage";
import ResetPasswordPage from "@/pages/ResetPasswordPage";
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
import AiAdvisor from "@/components/ai/AiAdvisor";

function Router() {
  return (
    <Switch>
      <Route path="/auth" component={AuthPage} />
      <Route path="/forgot-password" component={ForgotPasswordPage} />
      <Route path="/reset-password" component={ResetPasswordPage} />
      <ProtectedRoute path="/" component={CoOwnersPage} />
      <ProtectedRoute path="/co-owners" component={CoOwnersPage} />
      <ProtectedRoute path="/sie-import" component={SieImportPage} />
      <ProtectedRoute path="/adjustments" component={AdjustmentsPage} />
      <ProtectedRoute path="/processing" component={ProcessingPage} />
      <ProtectedRoute path="/review" component={ReviewPage} />
      <ProtectedRoute path="/sru-export" component={SruExportPage} />
      <ProtectedRoute path="/sru-mapping" component={SruMappingPage} />
      <ProtectedRoute path="/tax-rates" component={TaxRatesPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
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
          <AiAdvisor />
          <Toaster />
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
