import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Sidebar } from "@/components/layout/sidebar";
import { Header } from "@/components/layout/header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TransactionTable } from "@/components/transactions/transaction-table";
import { 
  CreditCard, 
  DollarSign, 
  TrendingUp, 
  Clock,
  Search,
  Filter,
  Download,
  Smartphone
} from "lucide-react";

interface Transaction {
  id: string;
  shopId: string;
  type: 'sale' | 'airtime' | 'data' | 'mobile_money';
  amount: string;
  commission: string;
  paymentMethod: 'cash' | 'mobile_money' | 'card' | 'credit';
  mobileOperator?: string;
  customerPhone?: string;
  reference?: string;
  description?: string;
  status: 'pending' | 'completed' | 'failed' | 'refunded';
  createdAt: string;
  completedAt?: string;
}

const statusColors = {
  'pending': 'bg-accent/10 text-accent',
  'completed': 'bg-secondary/10 text-secondary',
  'failed': 'bg-destructive/10 text-destructive',
  'refunded': 'bg-muted/10 text-muted-foreground'
};

const typeColors = {
  'sale': 'bg-primary/10 text-primary',
  'airtime': 'bg-orange-100 text-orange-700',
  'data': 'bg-purple-100 text-purple-700',
  'mobile_money': 'bg-green-100 text-green-700'
};

export default function Transactions() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<string>("all");
  
  const limit = 20;

  const { data: transactionsData, isLoading } = useQuery({
    queryKey: ['/api/transactions', page, typeFilter, statusFilter, paymentMethodFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.append('page', page.toString());
      params.append('limit', limit.toString());
      
      if (typeFilter !== 'all') params.append('type', typeFilter);
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (paymentMethodFilter !== 'all') params.append('paymentMethod', paymentMethodFilter);
      
      const response = await fetch(`/api/transactions?${params.toString()}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch transactions');
      return response.json();
    }
  });

  if (!user) {
    return <div>Loading...</div>;
  }

  const transactions = transactionsData?.transactions || [];
  const totalTransactions = transactionsData?.total || 0;
  const totalPages = Math.ceil(totalTransactions / limit);

  // Calculate summary metrics
  const completedTransactions = transactions.filter((t: Transaction) => t.status === 'completed');
  const totalRevenue = completedTransactions.reduce((sum: number, t: Transaction) => 
    sum + Number(t.amount), 0
  );
  const totalCommission = completedTransactions.reduce((sum: number, t: Transaction) => 
    sum + Number(t.commission || 0), 0
  );
  const pendingTransactions = transactions.filter((t: Transaction) => t.status === 'pending').length;
  const failedTransactions = transactions.filter((t: Transaction) => t.status === 'failed').length;

  const handleExport = () => {
    // Create CSV content
    const headers = ['Date', 'Reference', 'Type', 'Amount', 'Commission', 'Payment Method', 'Mobile Operator', 'Customer Phone', 'Status', 'Description'];
    
    const csvContent = [
      headers.join(','),
      ...transactions.map((transaction: Transaction) => [
        new Date(transaction.createdAt).toLocaleDateString(),
        transaction.reference || transaction.id.slice(-8),
        transaction.type,
        transaction.amount,
        transaction.commission || '0',
        transaction.paymentMethod.replace('_', ' '),
        transaction.mobileOperator || '',
        transaction.customerPhone || '',
        transaction.status,
        transaction.description || ''
      ].map(field => `"${field}"`).join(','))
    ].join('\n');

    // Create and download file
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `transactions-${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      
      <main className="flex-1 overflow-y-auto">
        <Header
          title="Transaction Management"
          description={`Monitor and manage ${totalTransactions} transactions across all shops`}
        />
        
        <div className="flex-1 overflow-y-auto p-6">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center space-x-2">
                  <DollarSign className="w-5 h-5 text-primary" />
                  <span className="text-sm font-medium text-muted-foreground">Total Revenue</span>
                </div>
                <p className="text-2xl font-bold text-foreground mt-2" data-testid="total-revenue">
                  ${totalRevenue.toFixed(2)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center space-x-2">
                  <TrendingUp className="w-5 h-5 text-secondary" />
                  <span className="text-sm font-medium text-muted-foreground">Commission</span>
                </div>
                <p className="text-2xl font-bold text-secondary mt-2" data-testid="total-commission">
                  ${totalCommission.toFixed(2)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center space-x-2">
                  <Clock className="w-5 h-5 text-accent" />
                  <span className="text-sm font-medium text-muted-foreground">Pending</span>
                </div>
                <p className="text-2xl font-bold text-accent mt-2" data-testid="pending-transactions">
                  {pendingTransactions}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center space-x-2">
                  <CreditCard className="w-5 h-5 text-primary" />
                  <span className="text-sm font-medium text-muted-foreground">Failed</span>
                </div>
                <p className="text-2xl font-bold text-destructive mt-2" data-testid="failed-transactions">
                  {failedTransactions}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Filters and Search */}
          <Card className="mb-6">
            <CardHeader>
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center space-y-4 sm:space-y-0">
                <CardTitle className="flex items-center">
                  <Filter className="w-5 h-5 mr-2" />
                  Filters & Search
                </CardTitle>
                <Button 
                  onClick={handleExport}
                  variant="outline"
                  data-testid="button-export-transactions"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Export
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Search transactions..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-10"
                    data-testid="input-search-transactions"
                  />
                </div>

                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger data-testid="select-transaction-type">
                    <SelectValue placeholder="Transaction Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="sale">Sales</SelectItem>
                    <SelectItem value="airtime">Airtime</SelectItem>
                    <SelectItem value="data">Data</SelectItem>
                    <SelectItem value="mobile_money">Mobile Money</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger data-testid="select-transaction-status">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="failed">Failed</SelectItem>
                    <SelectItem value="refunded">Refunded</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={paymentMethodFilter} onValueChange={setPaymentMethodFilter}>
                  <SelectTrigger data-testid="select-payment-method">
                    <SelectValue placeholder="Payment Method" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Methods</SelectItem>
                    <SelectItem value="cash">Cash</SelectItem>
                    <SelectItem value="mobile_money">Mobile Money</SelectItem>
                    <SelectItem value="card">Card</SelectItem>
                    <SelectItem value="credit">Credit</SelectItem>
                  </SelectContent>
                </Select>

                <Button
                  onClick={() => {
                    setSearch("");
                    setTypeFilter("all");
                    setStatusFilter("all");
                    setPaymentMethodFilter("all");
                    setPage(1);
                  }}
                  variant="outline"
                  data-testid="button-clear-filters"
                >
                  Clear Filters
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Transactions Table */}
          <Card>
            <CardHeader>
              <CardTitle>Transaction History</CardTitle>
            </CardHeader>
            <CardContent>
              <TransactionTable 
                transactions={transactions}
                isLoading={isLoading}
                currentPage={page}
                totalPages={totalPages}
                onPageChange={setPage}
              />
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
