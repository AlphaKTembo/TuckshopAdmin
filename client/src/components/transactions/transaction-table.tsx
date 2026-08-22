import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { 
  ChevronLeft, 
  ChevronRight,
  CreditCard,
  Smartphone,
  Banknote,
  DollarSign,
  Eye,
  Copy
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

interface TransactionTableProps {
  transactions: Transaction[];
  isLoading: boolean;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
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

const paymentMethodIcons = {
  'cash': Banknote,
  'mobile_money': Smartphone,
  'card': CreditCard,
  'credit': DollarSign
};

export function TransactionTable({ 
  transactions, 
  isLoading, 
  currentPage, 
  totalPages, 
  onPageChange 
}: TransactionTableProps) {
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatCurrency = (amount: string) => {
    return `$${Number(amount).toFixed(2)}`;
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Reference</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Payment Method</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {Array.from({ length: 10 }).map((_, i) => (
              <TableRow key={i}>
                <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                <TableCell><Skeleton className="h-6 w-16" /></TableCell>
                <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                <TableCell><Skeleton className="h-6 w-20" /></TableCell>
                <TableCell><Skeleton className="h-6 w-20" /></TableCell>
                <TableCell><Skeleton className="h-8 w-16" /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }

  if (transactions.length === 0) {
    return (
      <div className="text-center py-12">
        <CreditCard className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-foreground mb-2">No Transactions Found</h3>
        <p className="text-muted-foreground">
          No transactions match your current filters.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Reference</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Amount</TableHead>
            <TableHead>Payment Method</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {transactions.map((transaction) => {
            const PaymentIcon = paymentMethodIcons[transaction.paymentMethod];
            
            return (
              <TableRow key={transaction.id}>
                <TableCell className="text-sm text-muted-foreground">
                  {formatDate(transaction.createdAt)}
                </TableCell>
                
                <TableCell className="font-mono text-sm" data-testid={`transaction-reference-${transaction.id}`}>
                  {transaction.reference || transaction.id.slice(-8)}
                </TableCell>
                
                <TableCell>
                  <Badge 
                    className={typeColors[transaction.type]}
                    data-testid={`transaction-type-${transaction.id}`}
                  >
                    {transaction.type}
                  </Badge>
                </TableCell>
                
                <TableCell className="font-semibold" data-testid={`transaction-amount-${transaction.id}`}>
                  {formatCurrency(transaction.amount)}
                  {Number(transaction.commission || 0) > 0 && (
                    <div className="text-xs text-muted-foreground">
                      +{formatCurrency(transaction.commission)} comm.
                    </div>
                  )}
                </TableCell>
                
                <TableCell>
                  <div className="flex items-center space-x-2">
                    <PaymentIcon className="w-4 h-4 text-muted-foreground" />
                    <span className="text-sm capitalize">
                      {transaction.paymentMethod.replace('_', ' ')}
                    </span>
                    {transaction.mobileOperator && (
                      <Badge variant="outline" className="text-xs">
                        {transaction.mobileOperator.replace('_', ' ')}
                      </Badge>
                    )}
                  </div>
                </TableCell>
                
                <TableCell>
                  <Badge 
                    className={statusColors[transaction.status]}
                    data-testid={`transaction-status-${transaction.id}`}
                  >
                    {transaction.status}
                  </Badge>
                </TableCell>
                
                <TableCell>
                  <div className="flex space-x-1">
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button 
                          size="sm" 
                          variant="outline"
                          data-testid={`button-view-transaction-${transaction.id}`}
                        >
                          <Eye className="w-4 h-4" />
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-md">
                        <DialogHeader>
                          <DialogTitle>Transaction Details</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4">
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <label className="text-sm font-medium text-muted-foreground">Transaction ID</label>
                              <p className="font-mono text-sm">{transaction.id}</p>
                            </div>
                            <div>
                              <label className="text-sm font-medium text-muted-foreground">Reference</label>
                              <p className="font-mono text-sm">{transaction.reference || 'N/A'}</p>
                            </div>
                          </div>
                          
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <label className="text-sm font-medium text-muted-foreground">Type</label>
                              <Badge className={typeColors[transaction.type]}>
                                {transaction.type}
                              </Badge>
                            </div>
                            <div>
                              <label className="text-sm font-medium text-muted-foreground">Status</label>
                              <Badge className={statusColors[transaction.status]}>
                                {transaction.status}
                              </Badge>
                            </div>
                          </div>
                          
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <label className="text-sm font-medium text-muted-foreground">Amount</label>
                              <p className="font-semibold">{formatCurrency(transaction.amount)}</p>
                            </div>
                            <div>
                              <label className="text-sm font-medium text-muted-foreground">Commission</label>
                              <p className="font-semibold">{formatCurrency(transaction.commission || '0')}</p>
                            </div>
                          </div>
                          
                          <div>
                            <label className="text-sm font-medium text-muted-foreground">Payment Method</label>
                            <div className="flex items-center space-x-2 mt-1">
                              <PaymentIcon className="w-4 h-4 text-muted-foreground" />
                              <span className="capitalize">{transaction.paymentMethod.replace('_', ' ')}</span>
                              {transaction.mobileOperator && (
                                <Badge variant="outline" className="text-xs">
                                  {transaction.mobileOperator.replace('_', ' ')}
                                </Badge>
                              )}
                            </div>
                          </div>
                          
                          {transaction.customerPhone && (
                            <div>
                              <label className="text-sm font-medium text-muted-foreground">Customer Phone</label>
                              <p className="font-mono text-sm">{transaction.customerPhone}</p>
                            </div>
                          )}
                          
                          {transaction.description && (
                            <div>
                              <label className="text-sm font-medium text-muted-foreground">Description</label>
                              <p className="text-sm">{transaction.description}</p>
                            </div>
                          )}
                          
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <label className="text-sm font-medium text-muted-foreground">Created</label>
                              <p className="text-sm">{formatDate(transaction.createdAt)}</p>
                            </div>
                            {transaction.completedAt && (
                              <div>
                                <label className="text-sm font-medium text-muted-foreground">Completed</label>
                                <p className="text-sm">{formatDate(transaction.completedAt)}</p>
                              </div>
                            )}
                          </div>
                        </div>
                      </DialogContent>
                    </Dialog>
                    {transaction.reference && (
                      <Button 
                        size="sm" 
                        variant="outline"
                        onClick={() => {
                          // Copy reference to clipboard and show toast
                          navigator.clipboard.writeText(transaction.reference!).then(() => {
                            // You could add a toast notification here if you have a toast system
                            console.log('Reference copied to clipboard:', transaction.reference);
                          }).catch(() => {
                            // Fallback for older browsers
                            const textArea = document.createElement('textarea');
                            textArea.value = transaction.reference!;
                            document.body.appendChild(textArea);
                            textArea.select();
                            document.execCommand('copy');
                            document.body.removeChild(textArea);
                            console.log('Reference copied to clipboard (fallback):', transaction.reference);
                          });
                        }}
                        title="Copy reference to clipboard"
                        data-testid={`button-external-transaction-${transaction.id}`}
                      >
                        <Copy className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Page {currentPage} of {totalPages}
          </p>
          <div className="flex space-x-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(currentPage - 1)}
              disabled={currentPage === 1}
              data-testid="button-prev-page"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(currentPage + 1)}
              disabled={currentPage === totalPages}
              data-testid="button-next-page"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
