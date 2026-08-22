import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Sidebar } from "@/components/layout/sidebar";
import { Header } from "@/components/layout/header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Area, AreaChart } from "recharts";
import { 
  TrendingUp,
  DollarSign,
  Store,
  Banknote,
  Users,
  Calendar,
  BarChart3,
  PieChart as PieChartIcon
} from "lucide-react";

const COLORS = {
  primary: 'hsl(var(--primary))',
  secondary: 'hsl(var(--secondary))',
  accent: 'hsl(var(--accent))',
  destructive: 'hsl(var(--destructive))',
  muted: 'hsl(var(--muted-foreground))'
};

const PIE_COLORS = ['#2563eb', '#059669', '#dc2626', '#7c3aed', '#ea580c'];

/** Shape returned by /api/analytics/transaction-types and /payment-methods. */
interface BreakdownSlice {
  name: string;
  value: number;
  count: number;
}

export default function Analytics() {
  const { user } = useAuth();
  const [period, setPeriod] = useState("30");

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

  const { data: revenueData, isLoading: revenueLoading } = useQuery({
    queryKey: ['/api/dashboard/revenue', period],
    queryFn: async () => {
      const response = await fetch(`/api/dashboard/revenue?days=${period}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch revenue data');
      return response.json();
    }
  });

  const { data: topShops, isLoading: topShopsLoading } = useQuery({
    queryKey: ['/api/dashboard/top-shops'],
    queryFn: async () => {
      const response = await fetch('/api/dashboard/top-shops?limit=10', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch top shops');
      return response.json();
    }
  });

  const { data: transactionTypes, isLoading: transactionTypesLoading } = useQuery<BreakdownSlice[]>({
    queryKey: ['/api/analytics/transaction-types'],
    queryFn: async () => {
      const response = await fetch('/api/analytics/transaction-types', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) return [];
      return response.json();
    }
  });

  const { data: paymentMethods, isLoading: paymentMethodsLoading } = useQuery<BreakdownSlice[]>({
    queryKey: ['/api/analytics/payment-methods'],
    queryFn: async () => {
      const response = await fetch('/api/analytics/payment-methods', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) return [];
      return response.json();
    }
  });

  const { data: loanStatusData, isLoading: loanStatusLoading } = useQuery({
    queryKey: ['/api/analytics/loan-status'],
    queryFn: async () => {
      const response = await fetch('/api/analytics/loan-status', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) return [];
      return response.json();
    }
  });

  const { data: growthData, isLoading: growthLoading } = useQuery({
    queryKey: ['/api/analytics/growth-rate'],
    queryFn: async () => {
      const response = await fetch('/api/analytics/growth-rate', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) return { growthRate: 0 };
      return response.json();
    }
  });

  if (!user) {
    return <div>Loading...</div>;
  }

  // Process revenue data for charts
  const chartData = revenueData?.map((item: any) => ({
    date: new Date(item.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    revenue: Number(item.revenue),
    transactions: item.transactions
  })) || [];

  // Process real data for charts
  const transactionTypeData = (transactionTypes || []).map((item, index) => ({
    ...item,
    color: PIE_COLORS[index % PIE_COLORS.length]
  }));

  const paymentMethodData = (paymentMethods || []).map((item, index) => ({
    ...item,
    color: PIE_COLORS[index % PIE_COLORS.length]
  }));

  const loanStatusChartData = loanStatusData || [];

  const topShopsData = topShops?.slice(0, 8).map((item: any) => ({
    name: item.shop.name.length > 15 ? item.shop.name.slice(0, 12) + '...' : item.shop.name,
    revenue: Number(item.revenue),
    transactions: item.transactions
  })) || [];

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      
      <main className="flex-1 overflow-y-auto">
        <Header
          title="Analytics & Reports"
          description="Comprehensive business intelligence and performance metrics"
        />
        
        <div className="flex-1 overflow-auto p-6">
          {/* Key Metrics */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            {metricsLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <Card key={i}>
                  <CardContent className="p-6">
                    <Skeleton className="h-8 w-16 mb-2" />
                    <Skeleton className="h-4 w-20" />
                  </CardContent>
                </Card>
              ))
            ) : (
              <>
                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center space-x-2 mb-2">
                      <Store className="w-5 h-5 text-primary" />
                      <span className="text-sm font-medium text-muted-foreground">Total Shops</span>
                    </div>
                    <p className="text-3xl font-bold text-foreground" data-testid="analytics-total-shops">
                      {metrics?.totalShops || 0}
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center space-x-2 mb-2">
                      <DollarSign className="w-5 h-5 text-secondary" />
                      <span className="text-sm font-medium text-muted-foreground">Total Revenue</span>
                    </div>
                    <p className="text-3xl font-bold text-secondary" data-testid="analytics-total-revenue">
                      ${metrics?.totalRevenue || '0'}
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center space-x-2 mb-2">
                      <Banknote className="w-5 h-5 text-accent" />
                      <span className="text-sm font-medium text-muted-foreground">Loans Disbursed</span>
                    </div>
                    <p className="text-3xl font-bold text-accent" data-testid="analytics-total-loans">
                      ${metrics?.totalLoans || '0'}
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center space-x-2 mb-2">
                      <TrendingUp className="w-5 h-5 text-primary" />
                      <span className="text-sm font-medium text-muted-foreground">Growth Rate</span>
                    </div>
                    <p className="text-3xl font-bold text-primary" data-testid="analytics-growth-rate">
                      {growthLoading ? '...' : `${growthData?.growthRate >= 0 ? '+' : ''}${growthData?.growthRate || 0}%`}
                    </p>
                  </CardContent>
                </Card>
              </>
            )}
          </div>

          {/* Revenue Trend */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
            <Card className="lg:col-span-2">
              <CardHeader>
                <div className="flex justify-between items-center">
                  <CardTitle className="flex items-center">
                    <TrendingUp className="w-5 h-5 mr-2" />
                    Revenue Trend
                  </CardTitle>
                  <Select value={period} onValueChange={setPeriod}>
                    <SelectTrigger className="w-32" data-testid="select-analytics-period">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="7">Last 7 days</SelectItem>
                      <SelectItem value="30">Last 30 days</SelectItem>
                      <SelectItem value="90">Last 90 days</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardHeader>
              <CardContent>
                {revenueLoading ? (
                  <Skeleton className="h-[300px] w-full" />
                ) : (
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis 
                          dataKey="date" 
                          stroke="hsl(var(--muted-foreground))"
                          fontSize={12}
                        />
                        <YAxis 
                          stroke="hsl(var(--muted-foreground))"
                          fontSize={12}
                          tickFormatter={(value) => `$${value}`}
                        />
                        <Tooltip 
                          formatter={(value: number) => [`$${value.toFixed(2)}`, 'Revenue']}
                          labelStyle={{ color: 'hsl(var(--foreground))' }}
                          contentStyle={{
                            backgroundColor: 'hsl(var(--card))',
                            border: '1px solid hsl(var(--border))',
                            borderRadius: '8px'
                          }}
                        />
                        <Area 
                          type="monotone" 
                          dataKey="revenue" 
                          stroke={COLORS.primary}
                          fill={COLORS.primary}
                          fillOpacity={0.1}
                          strokeWidth={3}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Transaction Types */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <PieChartIcon className="w-5 h-5 mr-2" />
                  Transaction Types
                </CardTitle>
              </CardHeader>
              <CardContent>
                {transactionTypesLoading ? (
                  <Skeleton className="h-[300px] w-full" />
                ) : (
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={transactionTypeData}
                          cx="50%"
                          cy="50%"
                          outerRadius={80}
                          dataKey="value"
                          label={({ name, value }) => `${name}: ${value}%`}
                          labelLine={false}
                        >
                          {transactionTypeData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2 mt-4">
                  {transactionTypeData.map((item, index) => (
                    <div key={index} className="flex items-center text-sm">
                      <div 
                        className="w-3 h-3 rounded-full mr-2" 
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-muted-foreground">{item.name}: {item.value}%</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Top Performing Shops & Loan Status */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <BarChart3 className="w-5 h-5 mr-2" />
                  Top Performing Shops
                </CardTitle>
              </CardHeader>
              <CardContent>
                {topShopsLoading ? (
                  <Skeleton className="h-[300px] w-full" />
                ) : (
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={topShopsData} layout="horizontal">
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis 
                          type="number"
                          stroke="hsl(var(--muted-foreground))"
                          fontSize={12}
                          tickFormatter={(value) => `$${value}`}
                        />
                        <YAxis 
                          type="category"
                          dataKey="name" 
                          stroke="hsl(var(--muted-foreground))"
                          fontSize={10}
                          width={80}
                        />
                        <Tooltip 
                          formatter={(value: number) => [`$${value.toFixed(2)}`, 'Revenue']}
                          labelStyle={{ color: 'hsl(var(--foreground))' }}
                          contentStyle={{
                            backgroundColor: 'hsl(var(--card))',
                            border: '1px solid hsl(var(--border))',
                            borderRadius: '8px'
                          }}
                        />
                        <Bar 
                          dataKey="revenue" 
                          fill={COLORS.primary}
                          radius={[0, 4, 4, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Banknote className="w-5 h-5 mr-2" />
                  Loan Status Distribution
                </CardTitle>
              </CardHeader>
              <CardContent>
                {loanStatusLoading ? (
                  <Skeleton className="h-[300px] w-full" />
                ) : (
                  <>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={loanStatusChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                          <XAxis 
                            dataKey="status" 
                            stroke="hsl(var(--muted-foreground))"
                            fontSize={12}
                          />
                          <YAxis 
                            stroke="hsl(var(--muted-foreground))"
                            fontSize={12}
                            tickFormatter={(value) => `$${value / 1000}K`}
                          />
                          <Tooltip 
                            formatter={(value: number, name: string) => [
                              name === 'amount' ? `$${value.toLocaleString()}` : value,
                              name === 'amount' ? 'Amount' : 'Count'
                            ]}
                            labelStyle={{ color: 'hsl(var(--foreground))' }}
                            contentStyle={{
                              backgroundColor: 'hsl(var(--card))',
                              border: '1px solid hsl(var(--border))',
                              borderRadius: '8px'
                            }}
                          />
                          <Bar 
                            dataKey="amount" 
                            fill={COLORS.secondary}
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="mt-4 space-y-2">
                      {loanStatusChartData.map((item: any, index: number) => (
                        <div key={index} className="flex justify-between text-sm">
                          <span className="text-muted-foreground">{item.status}:</span>
                          <span className="font-semibold">
                            {item.count} loans (${item.amount.toLocaleString()})
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Payment Methods */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Users className="w-5 h-5 mr-2" />
                Payment Method Distribution
              </CardTitle>
            </CardHeader>
            <CardContent>
              {paymentMethodsLoading ? (
                <Skeleton className="h-[250px] w-full" />
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="h-[250px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={paymentMethodData}
                          cx="50%"
                          cy="50%"
                          outerRadius={80}
                          dataKey="value"
                          label={({ name, value }) => `${value}%`}
                        >
                          {paymentMethodData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value) => [`${value}%`, 'Usage']} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex flex-col justify-center space-y-4">
                    {paymentMethodData.map((item, index) => (
                      <div key={index} className="flex items-center justify-between">
                        <div className="flex items-center">
                          <div 
                            className="w-4 h-4 rounded mr-3" 
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="font-medium">{item.name}</span>
                        </div>
                        <span className="text-lg font-bold text-foreground">
                          {item.value}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
