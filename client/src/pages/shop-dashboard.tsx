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
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Area, AreaChart } from "recharts";
import { 
  DollarSign,
  TrendingUp,
  ShoppingCart,
  CreditCard,
  Calendar,
  Target,
  AlertCircle,
  CheckCircle,
  Users,
  Package,
  Clock,
  Star,
  TrendingDown,
  Activity,
  BarChart3,
  PieChart as PieChartIcon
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
  averageOrderValue: string;
  customerCount: number;
  repeatCustomerRate: number;
  topSellingHour: string;
}

interface TopProduct {
  id: string;
  name: string;
  sales: string;
  quantity: number;
  category: string;
}

interface CustomerInsight {
  totalCustomers: number;
  newCustomers: number;
  returningCustomers: number;
  averageSpend: string;
}

interface HourlyData {
  hour: string;
  sales: number;
  transactions: number;
}

interface PaymentMethodData {
  method: string;
  value: number;
  percentage: number;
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

  const { data: topProducts } = useQuery<{ products: TopProduct[] }>({
    queryKey: ['/api/shop/top-products', period],
    queryFn: async () => {
      const response = await fetch(`/api/shop/top-products?days=${period}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch top products');
      return response.json();
    }
  });

  const { data: customerInsights } = useQuery<CustomerInsight>({
    queryKey: ['/api/shop/customer-insights', period],
    queryFn: async () => {
      const response = await fetch(`/api/shop/customer-insights?days=${period}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch customer insights');
      return response.json();
    }
  });

  const { data: hourlyData } = useQuery<HourlyData[]>({
    queryKey: ['/api/shop/hourly-sales'],
    queryFn: async () => {
      const response = await fetch('/api/shop/hourly-sales', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch hourly data');
      return response.json();
    }
  });

  const { data: paymentMethods } = useQuery<PaymentMethodData[]>({
    queryKey: ['/api/shop/payment-methods', period],
    queryFn: async () => {
      const response = await fetch(`/api/shop/payment-methods?days=${period}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch payment methods');
      return response.json();
    }
  });

  const creditUtilization = metrics ? (parseFloat(metrics.creditUsed) / parseFloat(metrics.creditLimit)) * 100 : 0;
  const targetProgress = metrics?.targetProgress || 0;
  
  const CHART_COLORS = ['#2563eb', '#059669', '#dc2626', '#7c3aed', '#ea580c'];
  const getGrowthColor = (value: number) => value >= 0 ? 'text-green-600' : 'text-red-600';
  const getGrowthIcon = (value: number) => value >= 0 ? TrendingUp : TrendingDown;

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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4 mb-6">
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
                <CardTitle className="text-sm font-medium">Avg Order</CardTitle>
                <ShoppingCart className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold" data-testid="avg-order">
                  {metricsLoading ? "..." : formatCurrency(metrics?.averageOrderValue || "0")}
                </div>
                <p className="text-xs text-muted-foreground">Per transaction</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Customers</CardTitle>
                <Users className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold" data-testid="customer-count">
                  {metricsLoading ? "..." : metrics?.customerCount || 0}
                </div>
                <p className="text-xs text-muted-foreground">This period</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Peak Hour</CardTitle>
                <Clock className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold" data-testid="peak-hour">
                  {metricsLoading ? "..." : metrics?.topSellingHour || "N/A"}
                </div>
                <p className="text-xs text-muted-foreground">Busiest time</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Repeat Rate</CardTitle>
                <Star className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold" data-testid="repeat-rate">
                  {metricsLoading ? "..." : `${metrics?.repeatCustomerRate || 0}%`}
                </div>
                <p className="text-xs text-muted-foreground">Customer loyalty</p>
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
            <TabsList className="grid w-full grid-cols-6">
              <TabsTrigger value="sales">Sales Trends</TabsTrigger>
              <TabsTrigger value="products">Top Products</TabsTrigger>
              <TabsTrigger value="customers">Customers</TabsTrigger>
              <TabsTrigger value="insights">Business Insights</TabsTrigger>
              <TabsTrigger value="transactions">Recent Activity</TabsTrigger>
              {loanStatus && <TabsTrigger value="loans">Loan Status</TabsTrigger>}
            </TabsList>

            <TabsContent value="sales">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Activity className="w-5 h-5" />
                      Sales Performance
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {salesLoading ? (
                      <div className="h-[300px] flex items-center justify-center">
                        <div className="text-muted-foreground">Loading sales data...</div>
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height={300}>
                        <AreaChart data={salesData || []}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="date" />
                          <YAxis />
                          <Tooltip 
                            formatter={(value) => [formatCurrency(value as string), 'Sales']}
                          />
                          <Area 
                            type="monotone" 
                            dataKey="sales" 
                            stroke="hsl(var(--primary))" 
                            fill="hsl(var(--primary))"
                            fillOpacity={0.1}
                            strokeWidth={2}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <BarChart3 className="w-5 h-5" />
                      Hourly Sales Pattern
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={hourlyData || []}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="hour" />
                        <YAxis />
                        <Tooltip 
                          formatter={(value, name) => [
                            name === 'sales' ? formatCurrency(value as string) : value,
                            name === 'sales' ? 'Sales' : 'Transactions'
                          ]}
                        />
                        <Bar dataKey="sales" fill="hsl(var(--primary))" />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="products">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Package className="w-5 h-5" />
                      Best Selling Products
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {topProducts?.products?.map((product, index) => (
                        <div key={product.id} className="flex items-center justify-between p-3 border rounded">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center">
                              <span className="text-sm font-bold text-primary">{index + 1}</span>
                            </div>
                            <div>
                              <div className="font-medium">{product.name}</div>
                              <div className="text-sm text-muted-foreground">{product.category}</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-medium">{formatCurrency(product.sales)}</div>
                            <div className="text-sm text-muted-foreground">{product.quantity} sold</div>
                          </div>
                        </div>
                      ))}
                      {(!topProducts?.products || topProducts.products.length === 0) && (
                        <div className="text-center py-8 text-muted-foreground">
                          No product data available
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <PieChartIcon className="w-5 h-5" />
                      Payment Methods
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={300}>
                      <PieChart>
                        <Pie
                          data={paymentMethods || []}
                          cx="50%"
                          cy="50%"
                          outerRadius={80}
                          dataKey="value"
                          label={({ name, percentage }) => `${name} ${percentage}%`}
                        >
                          {(paymentMethods || []).map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value) => [formatCurrency(value as string), 'Amount']} />
                      </PieChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="customers">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Customer Overview</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex justify-between">
                      <span>Total Customers</span>
                      <span className="font-bold">{customerInsights?.totalCustomers || 0}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>New Customers</span>
                      <span className="font-bold text-green-600">{customerInsights?.newCustomers || 0}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Returning Customers</span>
                      <span className="font-bold text-blue-600">{customerInsights?.returningCustomers || 0}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Average Spend</span>
                      <span className="font-bold">{formatCurrency(customerInsights?.averageSpend || "0")}</span>
                    </div>
                  </CardContent>
                </Card>

                <Card className="lg:col-span-2">
                  <CardHeader>
                    <CardTitle>Customer Insights</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="text-center p-4 bg-green-50 rounded-lg">
                        <div className="text-2xl font-bold text-green-600">
                          {Math.round(((customerInsights?.returningCustomers || 0) / (customerInsights?.totalCustomers || 1)) * 100)}%
                        </div>
                        <div className="text-sm text-muted-foreground">Customer Retention</div>
                      </div>
                      <div className="text-center p-4 bg-blue-50 rounded-lg">
                        <div className="text-2xl font-bold text-blue-600">
                          {Math.round(((customerInsights?.newCustomers || 0) / (customerInsights?.totalCustomers || 1)) * 100)}%
                        </div>
                        <div className="text-sm text-muted-foreground">New Customer Rate</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="insights">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Business Performance</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
                      <div className="flex items-center gap-2">
                        <CheckCircle className="w-5 h-5 text-green-600" />
                        <span>Average Order Value</span>
                      </div>
                      <span className="font-bold text-green-600">
                        {formatCurrency(metrics?.averageOrderValue || "0")}
                      </span>
                    </div>
                    
                    <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
                      <div className="flex items-center gap-2">
                        <Users className="w-5 h-5 text-blue-600" />
                        <span>Customer Retention</span>
                      </div>
                      <span className="font-bold text-blue-600">
                        {metrics?.repeatCustomerRate || 0}%
                      </span>
                    </div>
                    
                    <div className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
                      <div className="flex items-center gap-2">
                        <Clock className="w-5 h-5 text-purple-600" />
                        <span>Peak Business Hour</span>
                      </div>
                      <span className="font-bold text-purple-600">
                        {metrics?.topSellingHour || "N/A"}
                      </span>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Quick Actions</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <Button className="w-full justify-start" variant="outline">
                      <Package className="w-4 h-4 mr-2" />
                      Add New Product
                    </Button>
                    <Button className="w-full justify-start" variant="outline">
                      <DollarSign className="w-4 h-4 mr-2" />
                      Record Cash Sale
                    </Button>
                    <Button className="w-full justify-start" variant="outline">
                      <CreditCard className="w-4 h-4 mr-2" />
                      Process Mobile Payment
                    </Button>
                    <Button className="w-full justify-start" variant="outline">
                      <Users className="w-4 h-4 mr-2" />
                      Customer Loyalty Program
                    </Button>
                  </CardContent>
                </Card>
              </div>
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