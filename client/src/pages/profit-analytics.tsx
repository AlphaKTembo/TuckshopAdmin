import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { TrendingUp, TrendingDown, DollarSign, Receipt, PieChart, Calendar } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface ProfitAnalytics {
  period: string;
  totalRevenue: number;
  totalExpenses: number;
  grossProfit: number;
  netProfit: number;
  profitMargin: number;
  expensesByCategory: Record<string, number>;
  transactionCount: number;
  expenseCount: number;
}

const periodOptions = [
  { value: 'week', label: 'Last Week' },
  { value: 'month', label: 'Last Month' },
  { value: 'year', label: 'Last Year' }
];

const categoryColors: Record<string, string> = {
  rent: 'bg-red-100 text-red-800',
  utilities: 'bg-blue-100 text-blue-800',
  inventory: 'bg-green-100 text-green-800',
  salaries: 'bg-purple-100 text-purple-800',
  marketing: 'bg-orange-100 text-orange-800',
  maintenance: 'bg-yellow-100 text-yellow-800',
  transport: 'bg-indigo-100 text-indigo-800',
  supplies: 'bg-pink-100 text-pink-800',
  other: 'bg-gray-100 text-gray-800'
};

export default function ProfitAnalytics() {
  const { user } = useAuth();
  const [selectedPeriod, setSelectedPeriod] = useState('month');

  // Fetch user's shops to get shopId
  const { data: shopsResponse } = useQuery({
    queryKey: ["/api/shops"],
  });

  const shops = (shopsResponse as any)?.shops || [];
  const shopId = user?.role === 'shop_owner' && shops.length > 0 ? shops[0].id : '';

  // Fetch profit analytics
  const { data: profitData, isLoading } = useQuery<ProfitAnalytics>({
    queryKey: ["/api/analytics/profit", { shopId, period: selectedPeriod }],
    enabled: !!shopId
  });

  if (!shopId) {
    return (
      <div className="p-6">
        <div className="text-center">
          <h2 className="text-2xl font-bold">No Shop Access</h2>
          <p className="text-muted-foreground">You need to have a shop to view profit analytics.</p>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-24 bg-muted rounded-lg animate-pulse" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {[...Array(2)].map((_, i) => (
              <div key={i} className="h-64 bg-muted rounded-lg animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  const profit = profitData || {
    period: selectedPeriod,
    totalRevenue: 0,
    totalExpenses: 0,
    grossProfit: 0,
    netProfit: 0,
    profitMargin: 0,
    expensesByCategory: {},
    transactionCount: 0,
    expenseCount: 0
  };

  const expenseEntries = Object.entries(profit.expensesByCategory).sort(([,a], [,b]) => b - a);

  return (
    <div className="h-screen overflow-hidden flex flex-col">
      {/* Header */}
      <div className="p-6 border-b bg-background">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Profit Analytics</h1>
            <p className="text-muted-foreground">Track your business profitability and expense breakdown</p>
          </div>
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="px-3 py-2 border rounded-md"
            data-testid="select-period"
          >
            {periodOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-6">
        <div className="space-y-6">
          {/* Key Metrics */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center space-x-2">
                  <DollarSign className="w-8 h-8 text-green-600" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Total Revenue</p>
                    <p className="text-2xl font-bold text-green-600">${profit.totalRevenue.toFixed(2)}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center space-x-2">
                  <Receipt className="w-8 h-8 text-red-600" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Total Expenses</p>
                    <p className="text-2xl font-bold text-red-600">${profit.totalExpenses.toFixed(2)}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center space-x-2">
                  {profit.netProfit >= 0 ? (
                    <TrendingUp className="w-8 h-8 text-green-600" />
                  ) : (
                    <TrendingDown className="w-8 h-8 text-red-600" />
                  )}
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Net Profit</p>
                    <p className={`text-2xl font-bold ${profit.netProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      ${profit.netProfit.toFixed(2)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center space-x-2">
                  <PieChart className="w-8 h-8 text-blue-600" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Profit Margin</p>
                    <p className={`text-2xl font-bold ${profit.profitMargin >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {profit.profitMargin.toFixed(1)}%
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Profit Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Profit Breakdown</CardTitle>
                <CardDescription>Revenue vs expenses for {periodOptions.find(p => p.value === selectedPeriod)?.label.toLowerCase()}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex justify-between items-center p-3 bg-green-50 rounded-lg">
                    <span className="font-medium">Revenue</span>
                    <span className="font-bold text-green-600">${profit.totalRevenue.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between items-center p-3 bg-blue-50 rounded-lg">
                    <span className="font-medium">Gross Profit (Est.)</span>
                    <span className="font-bold text-blue-600">${profit.grossProfit.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between items-center p-3 bg-red-50 rounded-lg">
                    <span className="font-medium">Total Expenses</span>
                    <span className="font-bold text-red-600">-${profit.totalExpenses.toFixed(2)}</span>
                  </div>
                  <div className="border-t pt-3">
                    <div className={`flex justify-between items-center p-3 rounded-lg ${profit.netProfit >= 0 ? 'bg-green-100' : 'bg-red-100'}`}>
                      <span className="font-semibold">Net Profit</span>
                      <span className={`font-bold text-lg ${profit.netProfit >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                        ${profit.netProfit.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Expense Categories</CardTitle>
                <CardDescription>Breakdown of expenses by category</CardDescription>
              </CardHeader>
              <CardContent>
                {expenseEntries.length === 0 ? (
                  <div className="text-center py-8">
                    <Receipt className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                    <p className="text-muted-foreground">No expenses recorded for this period</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {expenseEntries.map(([category, amount]) => (
                      <div key={category} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                        <div className="flex items-center space-x-2">
                          <Badge className={categoryColors[category] || categoryColors.other}>
                            {category.charAt(0).toUpperCase() + category.slice(1)}
                          </Badge>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold">${amount.toFixed(2)}</p>
                          <p className="text-xs text-muted-foreground">
                            {profit.totalExpenses > 0 ? ((amount / profit.totalExpenses) * 100).toFixed(1) : 0}% of total
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Summary Stats */}
          <Card>
            <CardHeader>
              <CardTitle>Activity Summary</CardTitle>
              <CardDescription>Transaction and expense activity for {periodOptions.find(p => p.value === selectedPeriod)?.label.toLowerCase()}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="text-center">
                  <div className="text-3xl font-bold text-blue-600">{profit.transactionCount}</div>
                  <p className="text-sm text-muted-foreground">Sales Transactions</p>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold text-red-600">{profit.expenseCount}</div>
                  <p className="text-sm text-muted-foreground">Expense Entries</p>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold text-green-600">
                    {profit.transactionCount > 0 ? (profit.totalRevenue / profit.transactionCount).toFixed(2) : '0.00'}
                  </div>
                  <p className="text-sm text-muted-foreground">Average Sale Value</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}