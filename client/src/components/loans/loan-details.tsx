import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { 
  Calendar,
  DollarSign,
  TrendingUp,
  Clock,
  CheckCircle,
  Store,
  User,
  Percent
} from "lucide-react";

interface Loan {
  id: string;
  shopId: string;
  amount: string;
  interestRate: string;
  termDays: number;
  status: 'pending' | 'approved' | 'disbursed' | 'repaying' | 'completed' | 'defaulted';
  applicationDate: string;
  approvalDate?: string;
  disbursementDate?: string;
  dueDate?: string;
  repaidAmount: string;
  totalAmount: string;
  riskScore?: string;
}

interface LoanRepayment {
  id: string;
  amount: string;
  repaymentDate: string;
  method: string;
  reference?: string;
}

interface LoanDetailsProps {
  loan: Loan;
  onClose: () => void;
}

const statusColors = {
  'pending': 'bg-accent/10 text-accent',
  'approved': 'bg-secondary/10 text-secondary',
  'disbursed': 'bg-primary/10 text-primary',
  'repaying': 'bg-blue-100 text-blue-700',
  'completed': 'bg-green-100 text-green-700',
  'defaulted': 'bg-destructive/10 text-destructive'
};

export function LoanDetails({ loan }: LoanDetailsProps) {
  const { data: shop, isLoading: shopLoading } = useQuery({
    queryKey: ['/api/shops', loan.shopId],
    queryFn: async () => {
      const response = await fetch(`/api/shops/${loan.shopId}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch shop');
      return response.json();
    }
  });

  const { data: repayments, isLoading: repaymentsLoading } = useQuery({
    queryKey: ['/api/loans', loan.id, 'repayments'],
    queryFn: async () => {
      // Note: This endpoint would need to be implemented in the backend
      try {
        const response = await fetch(`/api/loans/${loan.id}/repayments`, {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
          }
        });
        if (!response.ok) return [];
        return response.json();
      } catch {
        return [];
      }
    }
  });

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const formatCurrency = (amount: string | number) => {
    return `$${Number(amount).toFixed(2)}`;
  };

  const repaymentProgress = (Number(loan.repaidAmount) / Number(loan.totalAmount)) * 100;

  return (
    <div className="space-y-6">
      {/* Loan Summary */}
      <Card>
        <CardHeader>
          <div className="flex justify-between items-start">
            <div>
              <CardTitle className="text-2xl" data-testid="loan-details-amount">
                {formatCurrency(loan.amount)}
              </CardTitle>
              <p className="text-muted-foreground">Loan Application</p>
            </div>
            <Badge className={statusColors[loan.status]} data-testid="loan-details-status">
              {loan.status.charAt(0).toUpperCase() + loan.status.slice(1)}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-1">
              <div className="flex items-center text-sm text-muted-foreground">
                <Percent className="w-4 h-4 mr-1" />
                Interest Rate
              </div>
              <p className="text-lg font-semibold">
                {(Number(loan.interestRate) * 100).toFixed(1)}% APR
              </p>
            </div>
            <div className="space-y-1">
              <div className="flex items-center text-sm text-muted-foreground">
                <Calendar className="w-4 h-4 mr-1" />
                Term
              </div>
              <p className="text-lg font-semibold">{loan.termDays} days</p>
            </div>
            <div className="space-y-1">
              <div className="flex items-center text-sm text-muted-foreground">
                <DollarSign className="w-4 h-4 mr-1" />
                Total Amount
              </div>
              <p className="text-lg font-semibold">{formatCurrency(loan.totalAmount)}</p>
            </div>
          </div>

          {loan.riskScore && (
            <div className="mt-4">
              <div className="flex items-center text-sm text-muted-foreground mb-2">
                <TrendingUp className="w-4 h-4 mr-1" />
                Risk Score
              </div>
              <div className="flex items-center space-x-2">
                <div className="w-full bg-muted rounded-full h-2">
                  <div 
                    className="bg-primary h-2 rounded-full" 
                    style={{ width: `${Number(loan.riskScore)}%` }}
                  />
                </div>
                <span className="font-semibold">{Number(loan.riskScore).toFixed(0)}/100</span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Shop Information */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <Store className="w-5 h-5 mr-2" />
            Shop Information
          </CardTitle>
        </CardHeader>
        <CardContent>
          {shopLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          ) : shop ? (
            <div>
              <h4 className="font-semibold" data-testid="shop-name">{shop.name}</h4>
              <p className="text-muted-foreground text-sm">{shop.city}, {shop.country}</p>
              <div className="grid grid-cols-2 gap-4 mt-4">
                <div>
                  <span className="text-sm text-muted-foreground">Total Sales:</span>
                  <p className="font-semibold">{formatCurrency(shop.totalSales || 0)}</p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground">Status:</span>
                  <p className="font-semibold capitalize">{shop.status?.replace('_', ' ')}</p>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground">Shop information not available</p>
          )}
        </CardContent>
      </Card>

      {/* Timeline */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <Clock className="w-5 h-5 mr-2" />
            Timeline
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="relative">
            {/* Timeline vertical line */}
            <div className="absolute left-1 top-2 bottom-2 w-0.5 bg-border"></div>
            
            <div className="space-y-6">
              <div className="flex items-start space-x-4 relative">
                <div className="w-3 h-3 bg-primary rounded-full mt-1 relative z-10 border-2 border-background"></div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium">Application Submitted</p>
                  <p className="text-sm text-muted-foreground">
                    {formatDate(loan.applicationDate)}
                  </p>
                </div>
              </div>
              
              {loan.approvalDate && (
                <div className="flex items-start space-x-4 relative">
                  <div className="w-3 h-3 bg-secondary rounded-full mt-1 relative z-10 border-2 border-background"></div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium">Loan Approved</p>
                    <p className="text-sm text-muted-foreground">
                      {formatDate(loan.approvalDate)}
                    </p>
                  </div>
                </div>
              )}
              
              {loan.disbursementDate && (
                <div className="flex items-start space-x-4 relative">
                  <div className="w-3 h-3 bg-accent rounded-full mt-1 relative z-10 border-2 border-background"></div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium">Loan Disbursed</p>
                    <p className="text-sm text-muted-foreground">
                      {formatDate(loan.disbursementDate)}
                    </p>
                  </div>
                </div>
              )}
              
              {loan.dueDate && (
                <div className="flex items-start space-x-4 relative">
                  <div className={`w-3 h-3 rounded-full mt-1 relative z-10 border-2 border-background ${
                    loan.status === 'completed' ? 'bg-green-500' : 'bg-muted'
                  }`}></div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium">Due Date</p>
                    <p className="text-sm text-muted-foreground">
                      {formatDate(loan.dueDate)}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Repayment Progress */}
      {loan.status === 'repaying' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <CheckCircle className="w-5 h-5 mr-2" />
              Repayment Progress
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-sm mb-2">
                  <span>Progress</span>
                  <span>{repaymentProgress.toFixed(1)}%</span>
                </div>
                <div className="w-full bg-muted rounded-full h-3">
                  <div 
                    className="bg-secondary h-3 rounded-full" 
                    style={{ width: `${repaymentProgress}%` }}
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-sm text-muted-foreground">Repaid:</span>
                  <p className="text-lg font-semibold text-secondary">
                    {formatCurrency(loan.repaidAmount)}
                  </p>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground">Remaining:</span>
                  <p className="text-lg font-semibold text-accent">
                    {formatCurrency(Number(loan.totalAmount) - Number(loan.repaidAmount))}
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Repayment History */}
      {repayments && repayments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Repayment History</CardTitle>
          </CardHeader>
          <CardContent>
            {repaymentsLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {repayments.map((repayment: LoanRepayment, index: number) => (
                  <div key={repayment.id}>
                    <div className="flex justify-between items-center">
                      <div>
                        <p className="font-medium">{formatCurrency(repayment.amount)}</p>
                        <p className="text-sm text-muted-foreground">
                          {formatDate(repayment.repaymentDate)} • {repayment.method}
                        </p>
                      </div>
                      {repayment.reference && (
                        <p className="text-sm text-muted-foreground">{repayment.reference}</p>
                      )}
                    </div>
                    {index < repayments.length - 1 && <Separator className="mt-3" />}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
