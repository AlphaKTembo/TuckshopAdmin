import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { Smartphone, Wifi, Plus, RefreshCw, DollarSign, TrendingUp } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Sidebar } from "@/components/layout/sidebar";

interface AirtimeTransaction {
  id: string;
  shopId: string;
  type: 'airtime' | 'data';
  amount: string;
  commission: string;
  customerPhone: string;
  mobileOperator: string;
  status: string;
  createdAt: string;
  completedAt?: string;
  shop: {
    name: string;
  };
}

interface AirtimeStats {
  totalAirtimeSales: string;
  totalDataSales: string;
  totalCommission: string;
  transactionCount: number;
  topOperator: string;
}

export default function AirtimeData() {
  const { toast } = useToast();
  const [selectedOperator, setSelectedOperator] = useState("");
  const [amount, setAmount] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [transactionType, setTransactionType] = useState<'airtime' | 'data'>('airtime');

  const { data: stats, isLoading: statsLoading } = useQuery<AirtimeStats>({
    queryKey: ['/api/airtime/stats'],
    queryFn: async () => {
      const response = await fetch('/api/airtime/stats', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) {
        throw new Error('Failed to fetch airtime stats');
      }
      return response.json();
    }
  });

  const { data: transactions, isLoading: transactionsLoading } = useQuery<{ transactions: AirtimeTransaction[] }>({
    queryKey: ['/api/transactions', 'airtime_data'],
    queryFn: async () => {
      const response = await fetch('/api/transactions?type=airtime,data');
      return response.json();
    }
  });

  const processTransactionMutation = useMutation({
    mutationFn: async (data: {
      type: 'airtime' | 'data';
      amount: string;
      customerPhone: string;
      mobileOperator: string;
    }) => {
      return apiRequest('POST', '/api/transactions', {
          ...data,
          paymentMethod: 'mobile_money',
          shopId: 'demo-shop-id', // This would come from context in real app
        });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/transactions'] });
      queryClient.invalidateQueries({ queryKey: ['/api/airtime/stats'] });
      toast({
        title: "Transaction Processed",
        description: `${transactionType} transaction completed successfully.`
      });
      // Reset form
      setAmount("");
      setCustomerPhone("");
      setSelectedOperator("");
    },
    onError: (error: any) => {
      toast({
        title: "Transaction Failed",
        description: error.message || "Failed to process transaction",
        variant: "destructive"
      });
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOperator || !amount || !customerPhone) {
      toast({
        title: "Missing Information",
        description: "Please fill in all required fields",
        variant: "destructive"
      });
      return;
    }

    processTransactionMutation.mutate({
      type: transactionType,
      amount,
      customerPhone,
      mobileOperator: selectedOperator
    });
  };

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="border-b bg-background px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-foreground">Airtime & Data</h1>
              <p className="text-muted-foreground">Manage airtime and data bundle sales</p>
            </div>
            <Button onClick={() => queryClient.invalidateQueries({ queryKey: ['/api/transactions'] })}>
              <RefreshCw className="w-4 h-4 mr-2" />
              Refresh
            </Button>
          </div>
        </header>

        <main className="flex-1 overflow-auto p-6">
          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Airtime Sales</CardTitle>
                <Smartphone className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {statsLoading ? "..." : formatCurrency(stats?.totalAirtimeSales || "0")}
                </div>
                <p className="text-xs text-muted-foreground">This month</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Data Sales</CardTitle>
                <Wifi className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {statsLoading ? "..." : formatCurrency(stats?.totalDataSales || "0")}
                </div>
                <p className="text-xs text-muted-foreground">This month</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Commission</CardTitle>
                <DollarSign className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {statsLoading ? "..." : formatCurrency(stats?.totalCommission || "0")}
                </div>
                <p className="text-xs text-muted-foreground">Earned this month</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Transactions</CardTitle>
                <TrendingUp className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {statsLoading ? "..." : stats?.transactionCount || 0}
                </div>
                <p className="text-xs text-muted-foreground">Total this month</p>
              </CardContent>
            </Card>
          </div>

          <Tabs defaultValue="process" className="space-y-6">
            <TabsList>
              <TabsTrigger value="process">Process Transaction</TabsTrigger>
              <TabsTrigger value="history">Transaction History</TabsTrigger>
            </TabsList>

            <TabsContent value="process">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Plus className="w-5 h-5" />
                    New Transaction
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Transaction Type</label>
                        <Select value={transactionType} onValueChange={(value: 'airtime' | 'data') => setTransactionType(value)}>
                          <SelectTrigger data-testid="select-transaction-type">
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="airtime">Airtime</SelectItem>
                            <SelectItem value="data">Data Bundle</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <label className="text-sm font-medium">Mobile Operator</label>
                        <Select value={selectedOperator} onValueChange={setSelectedOperator}>
                          <SelectTrigger data-testid="select-operator">
                            <SelectValue placeholder="Select operator" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="ecocash">EcoCash</SelectItem>
                            <SelectItem value="onemoney">OneMoney</SelectItem>
                            <SelectItem value="airtel_money">Airtel Money</SelectItem>
                            <SelectItem value="mtn_mobile_money">MTN Mobile Money</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <label className="text-sm font-medium">Amount ($)</label>
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="Enter amount"
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                          data-testid="input-amount"
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="text-sm font-medium">Customer Phone</label>
                        <Input
                          placeholder="+263771234567"
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          data-testid="input-customer-phone"
                        />
                      </div>
                    </div>

                    <Button 
                      type="submit" 
                      className="w-full"
                      disabled={processTransactionMutation.isPending}
                      data-testid="button-process-transaction"
                    >
                      {processTransactionMutation.isPending ? "Processing..." : `Process ${transactionType === 'airtime' ? 'Airtime' : 'Data'} Transaction`}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="history">
              <Card>
                <CardHeader>
                  <CardTitle>Recent Transactions</CardTitle>
                </CardHeader>
                <CardContent>
                  {transactionsLoading ? (
                    <div className="text-center py-8">Loading transactions...</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Type</TableHead>
                            <TableHead>Amount</TableHead>
                            <TableHead>Customer</TableHead>
                            <TableHead>Operator</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Date</TableHead>
                            <TableHead>Commission</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {transactions?.transactions?.filter(t => t.type === 'airtime' || t.type === 'data').map((transaction) => (
                            <TableRow key={transaction.id}>
                              <TableCell>
                                <Badge variant={transaction.type === 'airtime' ? 'default' : 'secondary'}>
                                  {transaction.type === 'airtime' ? 'Airtime' : 'Data'}
                                </Badge>
                              </TableCell>
                              <TableCell className="font-medium">
                                {formatCurrency(transaction.amount)}
                              </TableCell>
                              <TableCell>{transaction.customerPhone}</TableCell>
                              <TableCell className="capitalize">
                                {transaction.mobileOperator?.replace('_', ' ')}
                              </TableCell>
                              <TableCell>
                                <Badge variant={
                                  transaction.status === 'completed' ? 'default' :
                                  transaction.status === 'pending' ? 'secondary' :
                                  'destructive'
                                }>
                                  {transaction.status}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                {formatDate(transaction.createdAt)}
                              </TableCell>
                              <TableCell className="text-green-600">
                                {formatCurrency(transaction.commission)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                      
                      {transactions?.transactions?.filter(t => t.type === 'airtime' || t.type === 'data').length === 0 && (
                        <div className="text-center py-8 text-muted-foreground">
                          No airtime or data transactions found
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </main>
      </div>
    </div>
  );
}