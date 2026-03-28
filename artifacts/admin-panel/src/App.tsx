import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { getAuthToken } from "@/lib/utils";
import NotFound from "@/pages/not-found";

import Login from "@/pages/login";
import Dashboard from "@/pages/dashboard";
import Products from "@/pages/products";
import Orders from "@/pages/orders";
import Appearance from "@/pages/appearance";
import Customers from "@/pages/customers";
import SyncPage from "@/pages/sync";
import Categories from "@/pages/categories";
import Coupons from "@/pages/coupons";
import Banners from "@/pages/banners";
import Notifications from "@/pages/notifications";
import Shipping from "@/pages/shipping";
import Payments from "@/pages/payments";
import Settings from "@/pages/settings";
import ProfitCalculator from "@/pages/profit-calculator";
import Stealth from "@/pages/stealth";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const [location, setLocation] = useLocation();
  const isAuthenticated = !!getAuthToken();

  if (!isAuthenticated) {
    setLocation("/login");
    return null;
  }

  return (
    <AdminLayout>
      <Component />
    </AdminLayout>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      
      <Route path="/">
        <ProtectedRoute component={Dashboard} />
      </Route>
      <Route path="/products">
        <ProtectedRoute component={Products} />
      </Route>
      <Route path="/orders">
        <ProtectedRoute component={Orders} />
      </Route>
      <Route path="/appearance">
        <ProtectedRoute component={Appearance} />
      </Route>
      <Route path="/customers">
        <ProtectedRoute component={Customers} />
      </Route>
      <Route path="/sync">
        <ProtectedRoute component={SyncPage} />
      </Route>
      <Route path="/categories">
        <ProtectedRoute component={Categories} />
      </Route>
      <Route path="/coupons">
        <ProtectedRoute component={Coupons} />
      </Route>
      <Route path="/banners">
        <ProtectedRoute component={Banners} />
      </Route>
      <Route path="/notifications">
        <ProtectedRoute component={Notifications} />
      </Route>
      <Route path="/shipping">
        <ProtectedRoute component={Shipping} />
      </Route>
      <Route path="/payments">
        <ProtectedRoute component={Payments} />
      </Route>
      <Route path="/settings">
        <ProtectedRoute component={Settings} />
      </Route>
      <Route path="/profit-calculator">
        <ProtectedRoute component={ProfitCalculator} />
      </Route>
      <Route path="/stealth">
        <ProtectedRoute component={Stealth} />
      </Route>

      <Route component={NotFound} />
    </Switch>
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
