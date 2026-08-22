import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Sidebar } from "@/components/layout/sidebar";
import { Header } from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { LoanDetails } from "@/components/loans/loan-details";
import { useToast } from "@/hooks/use-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { formatCurrency } from "@/lib/utils";
import { 
  Banknote, 
  Clock, 
  CheckCircle, 
  XCircle,
  AlertTriangle,
  Eye,
  Check,
  X,
  DollarSign,
  Calendar,
  TrendingUp,
  Plus,
  Calculator,
  FileText
} from "lucide-react";

// Loan Calculator Component
function LoanCalculator({ loanEligibility }: { loanEligibility: LoanEligibility }) {
  const [loanAmount, setLoanAmount] = useState<number>(0);
  const selectedTermMonths = 1; // Fixed to 1 month

  const maxAmount = Number(loanEligibility.maxAmount);
  const termDays = selectedTermMonths * 30;
  
  // Calculate interest (10% per month)
  const monthlyInterestRate = 10;
  const interest = loanAmount * (monthlyInterestRate / 100) * selectedTermMonths;
  const totalRepayment = loanAmount + interest;
  
  // Calculate daily automatic repayment (10% of daily sales)
  const dailyRepaymentPercentage = 10;
  const averageMonthlySales = Number(loanEligibility.salesHistory.averageMonthlySales);
  const estimatedDailySales = averageMonthlySales / 30; // Convert monthly to daily from real sales data
  const dailyRepaymentAmount = (estimatedDailySales * dailyRepaymentPercentage) / 100;
  const estimatedDaysToRepay = Math.ceil(totalRepayment / dailyRepaymentAmount);

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseFloat(e.target.value) || 0;
    setLoanAmount(Math.min(value, maxAmount)); // Ensure it doesn't exceed max
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="text-sm font-medium">Loan Amount ($)</label>
        <Input
          type="number"
          step="0.01"
          min="0"
          max={maxAmount}
          value={loanAmount || ''}
          onChange={handleAmountChange}
          placeholder="Enter amount"
        />
        <div className="text-xs text-muted-foreground mt-1">
          Maximum: {formatCurrency(maxAmount.toString())} (75% of your last 2 weeks sales)
        </div>
      </div>

      <div>
        <label className="text-sm font-medium">Repayment Period</label>
        <div className="flex items-center h-10 px-3 py-2 text-sm border border-input bg-background rounded-md">
          1 month (30 days)
        </div>
        <div className="text-xs text-muted-foreground mt-1">
          Fixed repayment period for all tuckshop loans
        </div>
      </div>

      {/* Loan Calculation Summary */}
      <div className="bg-blue-50 border border-blue-200 p-4 rounded-lg">
        <h4 className="font-medium text-blue-800 mb-3 flex items-center">
          <Calculator className="w-4 h-4 mr-2" />
          Your Loan Summary
        </h4>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span>Loan Amount:</span>
            <span className="font-semibold">{formatCurrency(loanAmount.toString())}</span>
          </div>
          <div className="flex justify-between">
            <span>Interest ({monthlyInterestRate}% per month):</span>
            <span className="font-semibold">{formatCurrency(interest.toString())}</span>
          </div>
          <div className="flex justify-between border-t pt-2">
            <span className="font-medium">Total to Repay:</span>
            <span className="font-bold text-lg text-blue-700">{formatCurrency(totalRepayment.toString())}</span>
          </div>
        </div>
      </div>

      {/* Repayment Details */}
      <div className="bg-green-50 border border-green-200 p-4 rounded-lg">
        <h4 className="font-medium text-green-800 mb-3 flex items-center">
          <Clock className="w-4 h-4 mr-2" />
          Automatic Repayment Plan
        </h4>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span>Daily Sales (estimated):</span>
            <span>{formatCurrency(estimatedDailySales.toString())}</span>
          </div>
          <div className="flex justify-between">
            <span>Daily Repayment (10% of sales):</span>
            <span className="font-semibold">{formatCurrency(dailyRepaymentAmount.toString())}</span>
          </div>
          <div className="flex justify-between border-t pt-2">
            <span className="font-medium">Estimated Time to Repay:</span>
            <span className="font-bold text-green-700">{estimatedDaysToRepay} days</span>
          </div>
        </div>
        <div className="mt-3 p-2 bg-white rounded text-xs text-gray-600">
          <strong>How it works:</strong> 10% of your daily sales automatically goes toward loan repayment. 
          On days with higher sales, you'll repay faster!
        </div>
      </div>
    </div>
  );
}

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

interface LoanEligibility {
  isEligible: boolean;
  maxAmount: string;
  interestRate: number;
  reason: string;
  riskScore: number;
  salesHistory: {
    averageMonthlySales: string;
    salesConsistency: number;
    growthTrend: number;
  };
}

const statusColors = {
  'pending': 'bg-accent/10 text-accent',
  'approved': 'bg-secondary/10 text-secondary',
  'disbursed': 'bg-primary/10 text-primary',
  'repaying': 'bg-blue-100 text-blue-700',
  'completed': 'bg-green-100 text-green-700',
  'defaulted': 'bg-destructive/10 text-destructive'
};

const statusLabels = {
  'pending': 'Pending',
  'approved': 'Approved',
  'disbursed': 'Disbursed',
  'repaying': 'Repaying',
  'completed': 'Completed',
  'defaulted': 'Defaulted'
};

export default function Loans() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedLoan, setSelectedLoan] = useState<Loan | null>(null);
  const [showDetailsDialog, setShowDetailsDialog] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [showApplicationDialog, setShowApplicationDialog] = useState(false);

  const { data: loansData, isLoading } = useQuery({
    queryKey: ['/api/loans', statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') {
        params.append('status', statusFilter);
      }
      
      // For shop owners, get their specific loans
      if (user?.role === 'shop_owner') {
        const response = await fetch('/api/shop/loans', {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
          }
        });
        if (!response.ok) throw new Error('Failed to fetch shop loans');
        return response.json();
      }
      
      const response = await fetch(`/api/loans?${params.toString()}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch loans');
      return response.json();
    }
  });

  const { data: loanEligibility } = useQuery<LoanEligibility>({
    queryKey: ['/api/shop/loan-eligibility'],
    queryFn: async () => {
      const response = await fetch('/api/shop/loan-eligibility', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch loan eligibility');
      return response.json();
    },
    enabled: user?.role === 'shop_owner'
  });

  const approveLoanMutation = useMutation({
    mutationFn: async (loanId: string) => {
      const response = await fetch(`/api/loans/${loanId}/approve`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to approve loan');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/loans'] });
      toast({
        title: "Success",
        description: "Loan approved successfully"
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to approve loan",
        variant: "destructive"
      });
    }
  });

  const disburseLoanMutation = useMutation({
    mutationFn: async (loanId: string) => {
      const response = await fetch(`/api/loans/${loanId}/disburse`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to disburse loan');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/loans'] });
      toast({
        title: "Success",
        description: "Loan disbursed successfully"
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to disburse loan",
        variant: "destructive"
      });
    }
  });

  if (!user) {
    return <div>Loading...</div>;
  }

  const loans = loansData?.loans || [];
  const totalLoans = loansData?.total || 0;

  const pendingLoans = loans.filter((loan: Loan) => loan.status === 'pending').length;
  const activeLoans = loans.filter((loan: Loan) => 
    ['disbursed', 'repaying'].includes(loan.status)
  ).length;
  const completedLoans = loans.filter((loan: Loan) => loan.status === 'completed').length;
  const totalLoanAmount = loans.reduce((sum: number, loan: Loan) => 
    sum + Number(loan.amount), 0
  );

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      
      <main className="flex-1 overflow-y-auto">
        <Header
          title={user?.role === 'admin' ? "Loan Management" : "My Loans"}
          description={user?.role === 'admin' ? `Manage ${totalLoans} loan applications and monitor repayments` : "View and apply for business loans"}
          actionButton={user?.role === 'shop_owner' && loanEligibility?.isEligible ? {
            label: "Apply for Loan",
            onClick: () => setShowApplicationDialog(true)
          } : undefined}
        />
        
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {/* Loan Application Section for Shop Owners */}
          {user?.role === 'shop_owner' && (
            <div className="mb-8">
              {loanEligibility?.isEligible ? (
                <Card className="bg-gradient-to-r from-blue-50 to-green-50 border border-blue-200">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-blue-800">
                      <CheckCircle className="w-6 h-6 text-green-600" />
                      You're Pre-Approved for a Business Loan!
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                      <div className="text-center">
                        <div className="text-2xl font-bold text-blue-600">
                          {formatCurrency(loanEligibility.maxAmount)}
                        </div>
                        <div className="text-sm text-muted-foreground">Maximum Amount</div>
                      </div>
                      <div className="text-center">
                        <div className="text-2xl font-bold text-purple-600">
                          {loanEligibility.interestRate}%
                        </div>
                        <div className="text-sm text-muted-foreground">Interest Rate</div>
                      </div>
                      <div className="text-center">
                        <div className="text-2xl font-bold text-green-600">
                          {loanEligibility.riskScore}/100
                        </div>
                        <div className="text-sm text-muted-foreground">Risk Score</div>
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground mb-4">
                      {loanEligibility.reason}
                    </p>
                    <div className="flex flex-col sm:flex-row gap-3">
                      <Button 
                        onClick={() => setShowApplicationDialog(true)}
                        size="lg"
                        className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                        data-testid="button-apply-loan-main"
                      >
                        <Banknote className="w-5 h-5 mr-2" />
                        Apply for Loan Now
                      </Button>
                      <Button 
                        onClick={() => setShowApplicationDialog(true)}
                        variant="outline"
                        size="lg"
                        className="flex-1 border-blue-300 text-blue-700 hover:bg-blue-50"
                      >
                        <Calculator className="w-5 h-5 mr-2" />
                        Calculate Loan Terms
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <Card className="bg-gradient-to-r from-gray-50 to-yellow-50 border border-gray-200">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-gray-700">
                      <AlertTriangle className="w-6 h-6 text-yellow-600" />
                      Build Your Credit Profile
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground mb-4">
                      {loanEligibility?.reason || 'Build your sales history and improve your business performance to qualify for loans.'}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                      <div className="text-center p-3 bg-white rounded-lg">
                        <TrendingUp className="w-8 h-8 text-blue-500 mx-auto mb-2" />
                        <div className="font-medium">Increase Sales</div>
                        <div className="text-muted-foreground">Build transaction history</div>
                      </div>
                      <div className="text-center p-3 bg-white rounded-lg">
                        <Calendar className="w-8 h-8 text-green-500 mx-auto mb-2" />
                        <div className="font-medium">Stay Consistent</div>
                        <div className="text-muted-foreground">Regular monthly sales</div>
                      </div>
                      <div className="text-center p-3 bg-white rounded-lg">
                        <CheckCircle className="w-8 h-8 text-purple-500 mx-auto mb-2" />
                        <div className="font-medium">Pay On Time</div>
                        <div className="text-muted-foreground">Build credit history</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center space-x-2">
                  <Clock className="w-5 h-5 text-accent" />
                  <span className="text-sm font-medium text-muted-foreground">Pending</span>
                </div>
                <p className="text-2xl font-bold text-accent mt-2" data-testid="pending-loans">
                  {pendingLoans}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center space-x-2">
                  <TrendingUp className="w-5 h-5 text-primary" />
                  <span className="text-sm font-medium text-muted-foreground">Active</span>
                </div>
                <p className="text-2xl font-bold text-primary mt-2" data-testid="active-loans">
                  {activeLoans}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center space-x-2">
                  <CheckCircle className="w-5 h-5 text-secondary" />
                  <span className="text-sm font-medium text-muted-foreground">Completed</span>
                </div>
                <p className="text-2xl font-bold text-secondary mt-2" data-testid="completed-loans">
                  {completedLoans}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center space-x-2">
                  <DollarSign className="w-5 h-5 text-primary" />
                  <span className="text-sm font-medium text-muted-foreground">Total Amount</span>
                </div>
                <p className="text-2xl font-bold text-foreground mt-2" data-testid="total-loan-amount">
                  ${totalLoanAmount.toFixed(2)}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Loan Status Tabs */}
          <Tabs value={statusFilter} onValueChange={setStatusFilter} className="mb-6">
            <TabsList className="grid w-full grid-cols-7">
              <TabsTrigger value="all" data-testid="tab-all-loans">
                All ({loans.length})
              </TabsTrigger>
              <TabsTrigger value="pending" data-testid="tab-pending-loans">
                Pending ({pendingLoans})
              </TabsTrigger>
              <TabsTrigger value="approved" data-testid="tab-approved-loans">
                Approved ({loans.filter((l: Loan) => l.status === 'approved').length})
              </TabsTrigger>
              <TabsTrigger value="disbursed" data-testid="tab-disbursed-loans">
                Disbursed ({loans.filter((l: Loan) => l.status === 'disbursed').length})
              </TabsTrigger>
              <TabsTrigger value="repaying" data-testid="tab-repaying-loans">
                Repaying ({loans.filter((l: Loan) => l.status === 'repaying').length})
              </TabsTrigger>
              <TabsTrigger value="completed" data-testid="tab-completed-loans">
                Completed ({completedLoans})
              </TabsTrigger>
              <TabsTrigger value="defaulted" data-testid="tab-defaulted-loans">
                Defaulted ({loans.filter((l: Loan) => l.status === 'defaulted').length})
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Loans Grid */}
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <Card key={i}>
                  <CardHeader>
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </CardHeader>
                  <CardContent>
                    <Skeleton className="h-20 w-full" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : loans.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Banknote className="w-16 h-16 text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold text-foreground mb-2">No Loans Found</h3>
                <p className="text-muted-foreground text-center mb-6">
                  {statusFilter === 'all' 
                    ? "No loan applications have been submitted yet." 
                    : `No loans found with status: ${statusFilter}`
                  }
                </p>
                {user?.role === 'shop_owner' && loanEligibility?.isEligible && statusFilter === 'all' && (
                  <Button 
                    onClick={() => setShowApplicationDialog(true)}
                    size="lg"
                    className="bg-primary hover:bg-primary/90"
                    data-testid="button-apply-loan-empty-state"
                  >
                    <Plus className="w-5 h-5 mr-2" />
                    Apply for Your First Loan
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {loans.map((loan: Loan) => (
                <Card key={loan.id} className="hover:shadow-md transition-shadow">
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-lg" data-testid={`loan-amount-${loan.id}`}>
                          ${Number(loan.amount).toFixed(2)}
                        </CardTitle>
                        <div className="flex items-center text-sm text-muted-foreground mt-1">
                          <Calendar className="w-4 h-4 mr-1" />
                          {loan.termDays} days
                        </div>
                      </div>
                      <Badge 
                        className={statusColors[loan.status]}
                        data-testid={`loan-status-${loan.id}`}
                      >
                        {statusLabels[loan.status]}
                      </Badge>
                    </div>
                  </CardHeader>
                  
                  <CardContent>
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <span className="text-muted-foreground">Interest Rate:</span>
                          <p className="font-semibold">{(Number(loan.interestRate) * 100).toFixed(1)}%</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Total Amount:</span>
                          <p className="font-semibold">${Number(loan.totalAmount).toFixed(2)}</p>
                        </div>
                      </div>

                      {loan.status === 'repaying' && (
                        <div>
                          <span className="text-muted-foreground text-sm">Repaid:</span>
                          <div className="w-full bg-muted rounded-full h-2 mt-1">
                            <div 
                              className="bg-secondary h-2 rounded-full" 
                              style={{
                                width: `${(Number(loan.repaidAmount) / Number(loan.totalAmount)) * 100}%`
                              }}
                            />
                          </div>
                          <p className="text-sm mt-1">
                            ${Number(loan.repaidAmount).toFixed(2)} of ${Number(loan.totalAmount).toFixed(2)}
                          </p>
                        </div>
                      )}

                      {loan.riskScore && (
                        <div>
                          <span className="text-muted-foreground text-sm">Risk Score:</span>
                          <p className="font-semibold">{Number(loan.riskScore).toFixed(0)}/100</p>
                        </div>
                      )}

                      <div className="flex space-x-2 mt-4">
                        <Button 
                          size="sm" 
                          variant="outline"
                          onClick={() => {
                            setSelectedLoan(loan);
                            setShowDetailsDialog(true);
                          }}
                          data-testid={`button-view-loan-${loan.id}`}
                        >
                          <Eye className="w-4 h-4 mr-1" />
                          Details
                        </Button>
                        
                        {user.role === 'admin' && (
                          <>
                            {loan.status === 'pending' && (
                              <Button 
                                size="sm" 
                                onClick={() => approveLoanMutation.mutate(loan.id)}
                                disabled={approveLoanMutation.isPending}
                                data-testid={`button-approve-loan-${loan.id}`}
                              >
                                <Check className="w-4 h-4 mr-1" />
                                Approve
                              </Button>
                            )}
                            
                            {loan.status === 'approved' && (
                              <Button 
                                size="sm" 
                                onClick={() => disburseLoanMutation.mutate(loan.id)}
                                disabled={disburseLoanMutation.isPending}
                                data-testid={`button-disburse-loan-${loan.id}`}
                              >
                                <DollarSign className="w-4 h-4 mr-1" />
                                Disburse
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Loan Details Dialog */}
      <Dialog open={showDetailsDialog} onOpenChange={setShowDetailsDialog}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Loan Details</DialogTitle>
          </DialogHeader>
          {selectedLoan && (
            <LoanDetails 
              loan={selectedLoan} 
              onClose={() => setShowDetailsDialog(false)}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Loan Application Dialog */}
      <Dialog open={showApplicationDialog} onOpenChange={setShowApplicationDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto mx-4 sm:mx-auto w-[calc(100vw-2rem)] sm:w-auto">
          <DialogHeader>
            <DialogTitle>Apply for Business Loan</DialogTitle>
          </DialogHeader>
          
          {loanEligibility && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Calculator className="w-5 h-5" />
                    Loan Eligibility Assessment
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className={`p-4 rounded-lg ${loanEligibility.isEligible ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
                    <div className="flex items-center gap-2 mb-2">
                      {loanEligibility.isEligible ? (
                        <CheckCircle className="w-5 h-5 text-green-600" />
                      ) : (
                        <AlertTriangle className="w-5 h-5 text-red-600" />
                      )}
                      <span className={`font-medium ${loanEligibility.isEligible ? 'text-green-800' : 'text-red-800'}`}>
                        {loanEligibility.isEligible ? 'Loan Pre-Approved!' : 'Loan Not Available'}
                      </span>
                    </div>
                    <p className={`text-sm ${loanEligibility.isEligible ? 'text-green-700' : 'text-red-700'}`}>
                      {loanEligibility.reason}
                    </p>
                  </div>

                  {loanEligibility.isEligible && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="text-center p-3 bg-blue-50 rounded-lg">
                          <div className="text-2xl font-bold text-blue-600">
                            {formatCurrency(loanEligibility.maxAmount)}
                          </div>
                          <div className="text-sm text-muted-foreground">Maximum Amount</div>
                        </div>
                        <div className="text-center p-3 bg-purple-50 rounded-lg">
                          <div className="text-2xl font-bold text-purple-600">
                            {loanEligibility.interestRate}%
                          </div>
                          <div className="text-sm text-muted-foreground">Interest Rate</div>
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div className="flex justify-between">
                          <span>Risk Score</span>
                          <span className="font-medium">{loanEligibility.riskScore}/100</span>
                        </div>
                        <Progress value={loanEligibility.riskScore} className="h-2" />
                        
                        <div className="text-sm text-muted-foreground">
                          Based on your sales performance and business history
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="pt-4 border-t">
                    <h4 className="font-medium mb-3">Sales Performance Analysis</h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span>Average Monthly Sales</span>
                        <span className="font-medium">{formatCurrency(loanEligibility.salesHistory.averageMonthlySales)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Sales Consistency</span>
                        <span className="font-medium">{loanEligibility.salesHistory.salesConsistency}%</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Growth Trend</span>
                        <span className={`font-medium ${loanEligibility.salesHistory.growthTrend >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                          {loanEligibility.salesHistory.growthTrend >= 0 ? '+' : ''}{loanEligibility.salesHistory.growthTrend}%
                        </span>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="w-5 h-5" />
                    Apply for Business Loan
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {loanEligibility?.isEligible ? (
                    <>
                      <LoanCalculator loanEligibility={loanEligibility} />
                      
                      <div className="space-y-4">
                        <div>
                          <label className="text-sm font-medium">Loan Purpose</label>
                          <Select>
                            <SelectTrigger>
                              <SelectValue placeholder="Select purpose" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="inventory">Inventory Purchase</SelectItem>
                              <SelectItem value="equipment">Equipment & Infrastructure</SelectItem>
                              <SelectItem value="expansion">Business Expansion</SelectItem>
                              <SelectItem value="working-capital">Working Capital</SelectItem>
                              <SelectItem value="other">Other</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <Button className="w-full" data-testid="button-submit-loan">
                          <Banknote className="w-4 h-4 mr-2" />
                          Submit Loan Application
                        </Button>
                      </div>
                    </>
                  ) : (
                    <div className="text-center py-8">
                      <AlertTriangle className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                      <h3 className="text-lg font-medium mb-2">Loan Not Available</h3>
                      <p className="text-muted-foreground mb-4">
                        {loanEligibility?.reason || 'Build your sales history to qualify for business loans.'}
                      </p>
                      <div className="text-sm text-muted-foreground">
                        <p>To improve your eligibility:</p>
                        <ul className="list-disc list-inside mt-2 space-y-1">
                          <li>Maintain consistent monthly sales</li>
                          <li>Increase your average order value</li>
                          <li>Build a longer transaction history</li>
                          <li>Improve customer retention</li>
                        </ul>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
