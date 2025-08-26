import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Sidebar } from "@/components/layout/sidebar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { 
  DollarSign,
  TrendingUp,
  ShoppingCart,
  CreditCard,
  Calendar,
  Target,
  AlertCircle,
  CheckCircle
} from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";

interface ShopMetrics {
  totalSales: string;
  todaySales: string;
  monthlyTarget: string;
  targetProgress: number;
  creditUsed: string;
  creditLimit: string;
  pendingPayments: string;
  transactionCount: number;
}

export default function ShopDashboard() {
  const { user } = useAuth();
  const [period, setPeriod] = useState("7");

  const { data: metrics, isLoading: metricsLoading } = useQuery<ShopMetrics>({
    queryKey: ['/api/shop/metrics'],
    queryFn: async () => {
      const response = await fetch('/api/shop/metrics', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch metrics');
      return response.json();
    }
  });

  const { data: salesData, isLoading: salesLoading } = useQuery({
    queryKey: ['/api/shop/sales', period],
    queryFn: async () => {
      const response = await fetch(`/api/shop/sales?days=${period}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch sales data');
      return response.json();
    }
  });

  const { data: recentTransactions, isLoading: transactionsLoading } = useQuery({
    queryKey: ['/api/shop/transactions/recent'],
    queryFn: async () => {
      const response = await fetch('/api/shop/transactions/recent?limit=5', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch transactions');
      return response.json();
    }
  });

  const { data: loanStatus } = useQuery({
    queryKey: ['/api/shop/loan-status'],
    queryFn: async () => {
      const response = await fetch('/api/shop/loan-status', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch loan status');
      return response.json();
    }
  });

  const creditUtilization = metrics ? (parseFloat(metrics.creditUsed) / parseFloat(metrics.creditLimit)) * 100 : 0;
  const targetProgress = metrics?.targetProgress || 0;

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="border-b bg-background px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-foreground">My Business Dashboard</h1>
              <p className="text-muted-foreground">Welcome back, {user?.firstName || user?.username}</p>
            </div>
            <div className="flex items-center gap-4">
              <Select value={period} onValueChange={setPeriod}>
                <SelectTrigger className="w-[180px]" data-testid="select-period">
                  <SelectValue placeholder="Select period" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7">Last 7 days</SelectItem>
                  <SelectItem value="30">Last 30 days</SelectItem>
                  <SelectItem value="90">Last 3 months</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-auto p-6">
          {/* Key Metrics */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Today's Sales</CardTitle>
                <DollarSign className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold" data-testid="today-sales">
                  {metricsLoading ? "..." : formatCurrency(metrics?.todaySales || "0")}
                </div>
                <p className="text-xs text-muted-foreground">Since opening</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Sales</CardTitle>
                <TrendingUp className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold" data-testid="total-sales">
                  {metricsLoading ? "..." : formatCurrency(metrics?.totalSales || "0")}
                </div>
                <p className="text-xs text-muted-foreground">All time</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Transactions</CardTitle>
                <ShoppingCart className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold" data-testid="transaction-count">
                  {metricsLoading ? "..." : metrics?.transactionCount || 0}
                </div>
                <p className="text-xs text-muted-foreground">This period</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Available Credit</CardTitle>
                <CreditCard className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold" data-testid="available-credit">
                  {metricsLoading ? "..." : formatCurrency(
                    (parseFloat(metrics?.creditLimit || "0") - parseFloat(metrics?.creditUsed || "0")).toString()
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {formatCurrency(metrics?.creditUsed || "0")} / {formatCurrency(metrics?.creditLimit || "0")} used
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Progress Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Target className="w-5 h-5" />
                  Monthly Target Progress
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex justify-between text-sm">
                    <span>Target: {formatCurrency(metrics?.monthlyTarget || "0")}</span>
                    <span>{targetProgress}%</span>
                  </div>
                  <Progress value={targetProgress} className="h-2" />
                  <div className="text-sm text-muted-foreground">
                    {targetProgress >= 100 ? (
                      <div className="flex items-center gap-2 text-green-600">
                        <CheckCircle className="w-4 h-4" />
                        Target achieved! Great work!
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4" />
                        {Math.ceil((100 - targetProgress) / 3.33)} days remaining this month
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="w-5 h-5" />
                  Credit Utilization
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex justify-between text-sm">
                    <span>Used: {formatCurrency(metrics?.creditUsed || "0")}</span>
                    <span>{Math.round(creditUtilization)}%</span>
                  </div>
                  <Progress 
                    value={creditUtilization} 
                    className={`h-2 ${creditUtilization > 80 ? 'bg-red-100' : 'bg-gray-100'}`}
                  />
                  <div className="text-sm text-muted-foreground">
                    {creditUtilization > 80 ? (
                      <div className="flex items-center gap-2 text-orange-600">
                        <AlertCircle className="w-4 h-4" />
                        High utilization - consider payment
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-green-600">
                        <CheckCircle className="w-4 h-4" />
                        Healthy credit usage
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <Tabs defaultValue="sales" className="space-y-6">
            <TabsList>
              <TabsTrigger value="sales">Sales Trends</TabsTrigger>
              <TabsTrigger value="transactions">Recent Activity</TabsTrigger>
              {loanStatus && <TabsTrigger value="loans">Loan Status</TabsTrigger>}
            </TabsList>

            <TabsContent value="sales">
              <Card>
                <CardHeader>
                  <CardTitle>Sales Performance</CardTitle>
                </CardHeader>
                <CardContent>
                  {salesLoading ? (
                    <div className="h-[300px] flex items-center justify-center">
                      <div className="text-muted-foreground">Loading sales data...</div>
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height={300}>
                      <LineChart data={salesData || []}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="date" />
                        <YAxis />
                        <Tooltip 
                          formatter={(value) => [formatCurrency(value as string), 'Sales']}
                        />
                        <Line 
                          type="monotone" 
                          dataKey="sales" 
                          stroke="hsl(var(--primary))" 
                          strokeWidth={2}
                          dot={{ fill: "hsl(var(--primary))" }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="transactions">
              <Card>
                <CardHeader>
                  <CardTitle>Recent Transactions</CardTitle>
                </CardHeader>
                <CardContent>
                  {transactionsLoading ? (
                    <div className="space-y-4">
                      {Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className="flex items-center justify-between p-4 border rounded">
                          <div className="space-y-2">
                            <div className="h-4 w-24 bg-muted rounded animate-pulse"></div>
                            <div className="h-3 w-16 bg-muted rounded animate-pulse"></div>
                          </div>
                          <div className="h-4 w-16 bg-muted rounded animate-pulse"></div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {recentTransactions?.transactions?.map((transaction: any) => (
                        <div key={transaction.id} className="flex items-center justify-between p-4 border rounded">
                          <div>
                            <div className="font-medium">{transaction.description || transaction.type}</div>
                            <div className="text-sm text-muted-foreground">
                              {formatDate(transaction.createdAt)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant={
                              transaction.status === 'completed' ? 'default' :
                              transaction.status === 'pending' ? 'secondary' :
                              'destructive'
                            }>
                              {transaction.status}
                            </Badge>
                            <span className="font-medium">
                              {formatCurrency(transaction.amount)}
                            </span>
                          </div>
                        </div>
                      ))}
                      {(!recentTransactions?.transactions || recentTransactions.transactions.length === 0) && (
                        <div className="text-center py-8 text-muted-foreground">
                          No recent transactions found
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {loanStatus && (
              <TabsContent value="loans">
                <Card>
                  <CardHeader>
                    <CardTitle>Loan Information</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <h3 className="font-medium mb-2">Current Loan Status</h3>
                        <Badge variant={
                          loanStatus.status === 'repaying' ? 'default' :
                          loanStatus.status === 'completed' ? 'secondary' :
                          'destructive'
                        }>
                          {loanStatus.status}
                        </Badge>
                      </div>
                      <div>
                        <h3 className="font-medium mb-2">Outstanding Balance</h3>
                        <p className="text-2xl font-bold">
                          {formatCurrency(loanStatus.outstandingBalance || "0")}
                        </p>
                      </div>
                      {loanStatus.nextPaymentDate && (
                        <div>
                          <h3 className="font-medium mb-2">Next Payment Due</h3>
                          <p className="text-lg">
                            {formatDate(loanStatus.nextPaymentDate)}
                          </p>
                        </div>
                      )}
                      <div>
                        <h3 className="font-medium mb-2">Credit Score</h3>
                        <p className="text-2xl font-bold text-green-600">
                          {loanStatus.creditScore || 'N/A'}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            )}
          </Tabs>
        </main>
      </div>
    </div>
  );
}