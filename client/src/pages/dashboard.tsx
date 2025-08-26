import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Sidebar } from "@/components/layout/sidebar";
import { Header } from "@/components/layout/header";
import { MetricsCard } from "@/components/metrics/metrics-card";
import { RevenueChart } from "@/components/charts/revenue-chart";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Store, 
  DollarSign, 
  CreditCard, 
  AlertTriangle,
  Plus,
  Check,
  Download,
  Settings,
  Clock,
  CheckCircle,
  TriangleAlert
} from "lucide-react";
import { useState } from "react";

export default function Dashboard() {
  const { user } = useAuth();
  const [showOnboardDialog, setShowOnboardDialog] = useState(false);

  const { data: metrics, isLoading: metricsLoading } = useQuery({
    queryKey: ['/api/dashboard/metrics'],
    queryFn: async () => {
      const response = await fetch('/api/dashboard/metrics', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch metrics');
      return response.json();
    }
  });

  if (!user) {
    return <div>Loading...</div>;
  }

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      
      <main className="flex-1 overflow-hidden lg:ml-0">
        <Header
          title="Dashboard Overview"
          description="Monitor system performance and financial metrics"
          actionButton={{
            label: "New Shop",
            onClick: () => setShowOnboardDialog(true)
          }}
        />
        
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {/* Metrics Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            {metricsLoading ? (
              <>
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="bg-card rounded-lg border border-border p-6">
                    <div className="flex items-center justify-between mb-4">
                      <Skeleton className="w-12 h-12 rounded-lg" />
                      <Skeleton className="w-16 h-6 rounded-full" />
                    </div>
                    <Skeleton className="h-8 w-20 mb-1" />
                    <Skeleton className="h-4 w-24" />
                  </div>
                ))}
              </>
            ) : (
              <>
                <MetricsCard
                  title="Active Shops"
                  value={metrics?.activeShops || 0}
                  description="Total Active Shops"
                  icon={Store}
                  trend={{
                    value: "12.5%",
                    isPositive: true
                  }}
                />
                <MetricsCard
                  title="Total Loans"
                  value={`$${metrics?.totalLoans || '0'}`}
                  description="Total Loans Disbursed"
                  icon={DollarSign}
                  trend={{
                    value: "8.3%",
                    isPositive: true
                  }}
                />
                <MetricsCard
                  title="Monthly Transactions"
                  value={metrics?.monthlyTransactions || 0}
                  description="This Month's Transactions"
                  icon={CreditCard}
                  trend={{
                    value: "15.7%",
                    isPositive: true
                  }}
                />
                <MetricsCard
                  title="Default Rate"
                  value={`${metrics?.defaultRate || '0'}%`}
                  description="Current Default Rate"
                  icon={AlertTriangle}
                  trend={{
                    value: "2.1%",
                    isPositive: false
                  }}
                />
              </>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
            {/* Revenue Chart */}
            <RevenueChart />

            {/* Quick Actions */}
            <div className="bg-card rounded-lg border border-border p-6">
              <h3 className="text-lg font-semibold text-foreground mb-6">Quick Actions</h3>
              <div className="space-y-4">
                <Button 
                  className="w-full" 
                  data-testid="button-onboard-shop"
                  onClick={() => setShowOnboardDialog(true)}
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Onboard New Shop
                </Button>
                <Button 
                  variant="outline" 
                  className="w-full bg-secondary text-secondary-foreground hover:bg-secondary/90"
                  data-testid="button-approve-loans"
                >
                  <Check className="w-4 h-4 mr-2" />
                  Approve Pending Loans
                </Button>
                <Button 
                  variant="outline" 
                  className="w-full bg-accent text-accent-foreground hover:bg-accent/90"
                  data-testid="button-export-reports"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Export Reports
                </Button>
                <Button 
                  variant="outline" 
                  className="w-full"
                  data-testid="button-system-settings"
                >
                  <Settings className="w-4 h-4 mr-2" />
                  System Settings
                </Button>
              </div>

              <div className="mt-6 pt-6 border-t border-border">
                <h4 className="text-sm font-medium text-foreground mb-4">System Status</h4>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">API Health</span>
                    <span className="flex items-center text-sm text-secondary">
                      <div className="w-2 h-2 bg-secondary rounded-full mr-2"></div>
                      Online
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Mobile Money</span>
                    <span className="flex items-center text-sm text-secondary">
                      <div className="w-2 h-2 bg-secondary rounded-full mr-2"></div>
                      Connected
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Loan Engine</span>
                    <span className="flex items-center text-sm text-accent">
                      <div className="w-2 h-2 bg-accent rounded-full mr-2"></div>
                      Processing
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Recent Shops */}
            <div className="bg-card rounded-lg border border-border p-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-semibold text-foreground">Recent Shop Registrations</h3>
                <a href="#" className="text-sm text-primary hover:text-primary/80">View All</a>
              </div>
              
              <div className="space-y-4">
                <div className="flex items-center justify-between p-3 border border-border rounded-md">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
                      <Store className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">Mama Ngozi's Shop</p>
                      <p className="text-sm text-muted-foreground">Lagos, Nigeria</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium text-foreground">Today</p>
                    <span className="text-xs bg-accent/10 text-accent px-2 py-1 rounded-full">
                      Pending KYC
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 border border-border rounded-md">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 bg-secondary/10 rounded-full flex items-center justify-center">
                      <Store className="w-5 h-5 text-secondary" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">Quick Mart 24/7</p>
                      <p className="text-sm text-muted-foreground">Accra, Ghana</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium text-foreground">Yesterday</p>
                    <span className="text-xs bg-secondary/10 text-secondary px-2 py-1 rounded-full">
                      Active
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 border border-border rounded-md">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
                      <Store className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">Sunrise General Store</p>
                      <p className="text-sm text-muted-foreground">Nairobi, Kenya</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium text-foreground">2 days ago</p>
                    <span className="text-xs bg-secondary/10 text-secondary px-2 py-1 rounded-full">
                      Active
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Loan Management */}
            <div className="bg-card rounded-lg border border-border p-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-semibold text-foreground">Loan Management</h3>
                <a href="#" className="text-sm text-primary hover:text-primary/80">Manage All</a>
              </div>
              
              <div className="space-y-4">
                <div className="bg-accent/5 border border-accent/20 rounded-md p-4">
                  <div className="flex items-start space-x-3">
                    <div className="w-8 h-8 bg-accent/10 rounded-full flex items-center justify-center mt-1">
                      <Clock className="w-4 h-4 text-accent" />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium text-foreground">12 Pending Loan Applications</p>
                      <p className="text-sm text-muted-foreground">Requires approval within 24 hours</p>
                      <Button
                        size="sm"
                        className="mt-2 bg-accent text-accent-foreground hover:bg-accent/90"
                        data-testid="button-review-applications"
                      >
                        Review Applications
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="bg-secondary/5 border border-secondary/20 rounded-md p-4">
                  <div className="flex items-start space-x-3">
                    <div className="w-8 h-8 bg-secondary/10 rounded-full flex items-center justify-center mt-1">
                      <CheckCircle className="w-4 h-4 text-secondary" />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium text-foreground">$45,200 Repaid Today</p>
                      <p className="text-sm text-muted-foreground">23 successful auto-deductions</p>
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-2 bg-secondary text-secondary-foreground hover:bg-secondary/90"
                        data-testid="button-view-repayments"
                      >
                        View Details
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="bg-destructive/5 border border-destructive/20 rounded-md p-4">
                  <div className="flex items-start space-x-3">
                    <div className="w-8 h-8 bg-destructive/10 rounded-full flex items-center justify-center mt-1">
                      <TriangleAlert className="w-4 h-4 text-destructive" />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium text-foreground">3 Overdue Loans</p>
                      <p className="text-sm text-muted-foreground">Require immediate attention</p>
                      <Button
                        size="sm"
                        variant="destructive"
                        className="mt-2"
                        data-testid="button-take-action"
                      >
                        Take Action
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
