import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Sidebar } from "@/components/layout/sidebar";
import { Header } from "@/components/layout/header";
import { MetricsCard } from "@/components/metrics/metrics-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
  TriangleAlert,
  Banknote,
  Users,
  TrendingUp,
  Calculator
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

  const { data: loansData, isLoading: loansLoading } = useQuery({
    queryKey: ['/api/loans'],
    queryFn: async () => {
      const response = await fetch('/api/loans', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch loans');
      return response.json();
    }
  });

  if (!user) {
    return <div>Loading...</div>;
  }

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      
      <main className="flex-1 overflow-y-auto lg:ml-0">
        <Header
          title="Loan Management Dashboard"
          description="Monitor loan applications, approvals, and repayments"
          actionButton={{
            label: "Process Loans",
            onClick: () => window.location.href = '/loans'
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
                  title="Total Shops"
                  value={metrics?.totalShops || 0}
                  description="Registered on Platform"
                  icon={Store}
                  trend={{
                    value: "12.5%",
                    isPositive: true
                  }}
                />
                <MetricsCard
                  title="Pending Loans"
                  value={loansData?.loans?.filter((l: any) => l.status === 'pending')?.length || 0}
                  description="Awaiting Approval"
                  icon={Clock}
                  trend={{
                    value: "8.3%",
                    isPositive: false
                  }}
                />
                <MetricsCard
                  title="Active Loans"
                  value={loansData?.loans?.filter((l: any) => ['approved', 'disbursed', 'repaying'].includes(l.status))?.length || 0}
                  description="Currently Outstanding"
                  icon={Banknote}
                  trend={{
                    value: "15.7%",
                    isPositive: true
                  }}
                />
                <MetricsCard
                  title="Default Rate"
                  value={`${((loansData?.loans?.filter((l: any) => l.status === 'defaulted')?.length || 0) / (loansData?.loans?.length || 1) * 100).toFixed(1)}%`}
                  description="Loan Default Rate"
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
            {/* Loan Status Overview */}
            <Card className="col-span-2">
              <CardHeader>
                <CardTitle>Loan Status Overview</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="text-center p-4 bg-yellow-50 rounded-lg">
                    <div className="text-2xl font-bold text-yellow-600">
                      {loansData?.loans?.filter((l: any) => l.status === 'pending')?.length || 0}
                    </div>
                    <div className="text-sm text-yellow-700">Pending</div>
                  </div>
                  <div className="text-center p-4 bg-blue-50 rounded-lg">
                    <div className="text-2xl font-bold text-blue-600">
                      {loansData?.loans?.filter((l: any) => l.status === 'approved')?.length || 0}
                    </div>
                    <div className="text-sm text-blue-700">Approved</div>
                  </div>
                  <div className="text-center p-4 bg-green-50 rounded-lg">
                    <div className="text-2xl font-bold text-green-600">
                      {loansData?.loans?.filter((l: any) => l.status === 'disbursed')?.length || 0}
                    </div>
                    <div className="text-sm text-green-700">Disbursed</div>
                  </div>
                  <div className="text-center p-4 bg-red-50 rounded-lg">
                    <div className="text-2xl font-bold text-red-600">
                      {loansData?.loans?.filter((l: any) => l.status === 'defaulted')?.length || 0}
                    </div>
                    <div className="text-sm text-red-700">Defaulted</div>
                  </div>
                </div>
                <div className="mt-6">
                  <h4 className="font-medium mb-3">Total Loan Portfolio</h4>
                  <div className="text-3xl font-bold text-primary">
                    ${loansData?.loans?.reduce((sum: number, loan: any) => sum + Number(loan.amount || 0), 0)?.toLocaleString() || '0'}
                  </div>
                  <div className="text-sm text-muted-foreground">Total disbursed amount</div>
                </div>
              </CardContent>
            </Card>

            {/* Quick Actions */}
            <div className="bg-card rounded-lg border border-border p-6">
              <h3 className="text-lg font-semibold text-foreground mb-6">Quick Actions</h3>
              <div className="space-y-4">
                <Button 
                  className="w-full" 
                  data-testid="button-review-loans"
                  onClick={() => window.location.href = '/loans'}
                >
                  <Clock className="w-4 h-4 mr-2" />
                  Review Loan Applications
                </Button>
                <Button 
                  variant="outline" 
                  className="w-full bg-secondary text-secondary-foreground hover:bg-secondary/90"
                  data-testid="button-approve-loans"
                  onClick={() => window.location.href = '/loans?status=pending'}
                >
                  <Check className="w-4 h-4 mr-2" />
                  Approve Pending Loans
                </Button>
                <Button 
                  variant="outline" 
                  className="w-full bg-green-50 text-green-700 hover:bg-green-100"
                  data-testid="button-disburse-loans"
                  onClick={() => window.location.href = '/loans?status=approved'}
                >
                  <DollarSign className="w-4 h-4 mr-2" />
                  Disburse Approved Loans
                </Button>
                <Button 
                  variant="outline" 
                  className="w-full"
                  data-testid="button-manage-shops"
                  onClick={() => window.location.href = '/shops'}
                >
                  <Store className="w-4 h-4 mr-2" />
                  Manage Shops
                </Button>
              </div>

              <div className="mt-6 pt-6 border-t border-border">
                <h4 className="text-sm font-medium text-foreground mb-4">Loan Engine Status</h4>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Risk Assessment</span>
                    <span className="flex items-center text-sm text-secondary">
                      <div className="w-2 h-2 bg-secondary rounded-full mr-2"></div>
                      Active
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Auto-Repayment</span>
                    <span className="flex items-center text-sm text-secondary">
                      <div className="w-2 h-2 bg-secondary rounded-full mr-2"></div>
                      Processing
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Collection Engine</span>
                    <span className="flex items-center text-sm text-accent">
                      <div className="w-2 h-2 bg-accent rounded-full mr-2"></div>
                      Running
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Recent Loan Applications */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Recent Loan Applications</CardTitle>
                  <Button variant="ghost" size="sm" onClick={() => window.location.href = '/loans'}>
                    View All
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {loansData?.loans?.slice(0, 3)?.map((loan: any) => (
                    <div key={loan.id} className="flex items-center justify-between p-3 border border-border rounded-md">
                      <div className="flex items-center space-x-3">
                        <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
                          <Banknote className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                          <p className="font-medium text-foreground">${Number(loan.amount).toLocaleString()}</p>
                          <p className="text-sm text-muted-foreground">Shop ID: {loan.shopId.slice(0, 8)}...</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-medium text-foreground">
                          {new Date(loan.applicationDate).toLocaleDateString()}
                        </p>
                        <Badge variant={loan.status === 'pending' ? 'destructive' : loan.status === 'approved' ? 'default' : 'secondary'}>
                          {loan.status}
                        </Badge>
                      </div>
                    </div>
                  )) || (
                    <div className="text-center text-muted-foreground py-8">
                      No recent loan applications
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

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
                      <p className="font-medium text-foreground">{loansData?.loans?.filter((l: any) => l.status === 'pending')?.length || 0} Pending Loan Applications</p>
                      <p className="text-sm text-muted-foreground">Requires approval within 24 hours</p>
                      <Button
                        size="sm"
                        className="mt-2 bg-accent text-accent-foreground hover:bg-accent/90"
                        data-testid="button-review-applications"
                        onClick={() => window.location.href = '/loans?status=pending'}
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
                      <p className="font-medium text-foreground">${loansData?.loans?.reduce((sum: number, loan: any) => sum + Number(loan.repaidAmount || 0), 0)?.toLocaleString() || '0'} Total Repaid</p>
                      <p className="text-sm text-muted-foreground">{loansData?.loans?.filter((l: any) => l.status === 'repaying')?.length || 0} loans currently repaying</p>
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-2 bg-secondary text-secondary-foreground hover:bg-secondary/90"
                        data-testid="button-view-repayments"
                        onClick={() => window.location.href = '/loans?status=repaying'}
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
                      <p className="font-medium text-foreground">{loansData?.loans?.filter((l: any) => l.status === 'defaulted')?.length || 0} Overdue Loans</p>
                      <p className="text-sm text-muted-foreground">Require immediate attention</p>
                      <Button
                        size="sm"
                        variant="destructive"
                        className="mt-2"
                        data-testid="button-take-action"
                        onClick={() => window.location.href = '/loans?status=defaulted'}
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
