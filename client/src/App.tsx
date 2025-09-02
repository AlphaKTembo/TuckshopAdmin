import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "./hooks/use-auth";
import Dashboard from "@/pages/dashboard";
import ShopDashboard from "@/pages/shop-dashboard";
import Shops from "@/pages/shops";
import Branches from "@/pages/branches";
import BranchDashboard from "@/pages/branch-dashboard";
import Loans from "@/pages/loans";
import ShopLoans from "@/pages/shop-loans";
import CohortManagement from "@/pages/cohort-management";
import Transactions from "@/pages/transactions";
import AirtimeData from "@/pages/airtime-data";
import Expenses from "@/pages/expenses";
import Products from "@/pages/products";
import Users from "@/pages/users";
import Analytics from "@/pages/analytics";
import Settings from "@/pages/settings";
import Login from "@/pages/login";
import NotFound from "@/pages/not-found";

function ProtectedRoute({ component: Component, adminOnly = false }: { component: React.ComponentType; adminOnly?: boolean }) {
  const { user, isLoading } = useAuth();
  
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="text-center">
          <div className="w-16 h-16 bg-primary rounded-2xl flex items-center justify-center mx-auto mb-4">
            <div className="w-8 h-8 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin"></div>
          </div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }
  
  if (!user) {
    return <Login />;
  }

  // If admin-only route and user is not admin, redirect to shop dashboard
  if (adminOnly && user.role !== 'admin') {
    return <ShopDashboard />;
  }
  
  return <Component />;
}

function DashboardRoute() {
  const { user } = useAuth();
  
  if (user?.role === 'admin') {
    return <Dashboard />;
  } else {
    return <ShopDashboard />;
  }
}

function LoansRoute() {
  const { user } = useAuth();
  
  if (user?.role === 'admin') {
    return <Loans />;
  } else {
    return <ShopLoans />;
  }
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/" component={() => <ProtectedRoute component={DashboardRoute} />} />
      <Route path="/shops" component={() => <ProtectedRoute component={Shops} adminOnly={true} />} />
      <Route path="/branches" component={() => <ProtectedRoute component={Branches} />} />
      <Route path="/branch-dashboard" component={() => <ProtectedRoute component={BranchDashboard} />} />
      <Route path="/loans" component={() => <ProtectedRoute component={LoansRoute} />} />
      <Route path="/transactions" component={() => <ProtectedRoute component={Transactions} />} />
      <Route path="/airtime-data" component={() => <ProtectedRoute component={AirtimeData} />} />
      <Route path="/expenses" component={() => <ProtectedRoute component={Expenses} />} />
      <Route path="/products" component={() => <ProtectedRoute component={Products} />} />
      <Route path="/users" component={() => <ProtectedRoute component={Users} adminOnly={true} />} />
      <Route path="/analytics" component={() => <ProtectedRoute component={Analytics} adminOnly={true} />} />
      <Route path="/cohort-management" component={() => <ProtectedRoute component={CohortManagement} adminOnly={true} />} />
      <Route path="/settings" component={() => <ProtectedRoute component={Settings} adminOnly={true} />} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
