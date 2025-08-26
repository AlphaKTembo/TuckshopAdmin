import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useState } from "react";
import { ChartLine } from "lucide-react";

export function RevenueChart() {
  const [period, setPeriod] = useState("30");

  const { data: revenueData, isLoading } = useQuery({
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

  if (isLoading) {
    return (
      <div className="lg:col-span-2 bg-card rounded-lg border border-border p-6">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-foreground">Revenue Trends</h3>
          <Skeleton className="h-8 w-32" />
        </div>
        <Skeleton className="h-[300px] w-full" />
      </div>
    );
  }

  const formatCurrency = (value: number) => `$${value.toFixed(0)}`;
  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  // Calculate summary stats
  const totalRevenue = revenueData?.reduce((sum: number, item: any) => sum + Number(item.revenue), 0) || 0;
  const avgRevenue = revenueData?.length ? totalRevenue / revenueData.length : 0;
  const totalTransactions = revenueData?.reduce((sum: number, item: any) => sum + item.transactions, 0) || 0;

  const chartData = revenueData?.map((item: any) => ({
    date: formatDate(item.date),
    revenue: Number(item.revenue),
    transactions: item.transactions
  })) || [];

  return (
    <div className="lg:col-span-2 bg-card rounded-lg border border-border p-6">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-semibold text-foreground">Revenue Trends</h3>
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger className="w-32" data-testid="select-revenue-period">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">Last 7 days</SelectItem>
            <SelectItem value="30">Last 30 days</SelectItem>
            <SelectItem value="90">Last 90 days</SelectItem>
            <SelectItem value="365">Last year</SelectItem>
          </SelectContent>
        </Select>
      </div>
      
      {chartData.length > 0 ? (
        <>
          <div className="h-[300px] mb-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis 
                  dataKey="date" 
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                />
                <YAxis 
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  tickFormatter={formatCurrency}
                />
                <Tooltip 
                  formatter={(value: number, name: string) => [
                    name === 'revenue' ? formatCurrency(value) : value,
                    name === 'revenue' ? 'Revenue' : 'Transactions'
                  ]}
                  labelStyle={{ color: 'hsl(var(--foreground))' }}
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px'
                  }}
                />
                <Line 
                  type="monotone" 
                  dataKey="revenue" 
                  stroke="hsl(var(--primary))"
                  strokeWidth={3}
                  dot={{ fill: 'hsl(var(--primary))', strokeWidth: 2, r: 4 }}
                  activeDot={{ r: 6, stroke: 'hsl(var(--primary))' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          
          <div className="grid grid-cols-3 gap-4 text-center">
            <div>
              <p className="text-2xl font-bold text-secondary" data-testid="revenue-total">
                ${totalRevenue.toFixed(2)}
              </p>
              <p className="text-sm text-muted-foreground">Total Revenue</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-accent" data-testid="revenue-average">
                ${avgRevenue.toFixed(2)}
              </p>
              <p className="text-sm text-muted-foreground">Avg Daily</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-primary" data-testid="transactions-total">
                {totalTransactions}
              </p>
              <p className="text-sm text-muted-foreground">Transactions</p>
            </div>
          </div>
        </>
      ) : (
        <div className="chart-container rounded-lg mb-4 flex items-center justify-center text-primary-foreground">
          <div className="text-center">
            <ChartLine className="w-16 h-16 mb-4 mx-auto" />
            <p className="text-lg font-medium">No Revenue Data</p>
            <p className="text-sm opacity-80">Start processing transactions to see trends</p>
          </div>
        </div>
      )}
    </div>
  );
}
