import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Sidebar } from "@/components/layout/sidebar";
import { Header } from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { formatCurrency } from "@/lib/utils";
import { 
  Banknote, 
  Clock, 
  CheckCircle, 
  AlertTriangle,
  Calendar,
  TrendingUp,
  Plus,
  Calculator,
  DollarSign,
  Target,
  CreditCard
} from "lucide-react";

// Loan Calculator Component for Shop Owners
function LoanCalculator({ loanEligibility }: { loanEligibility: LoanEligibility }) {
  const [loanAmount, setLoanAmount] = useState<number>(0);
  const selectedTermMonths = 1; // Fixed to 1 month

  const maxAmount = Number(loanEligibility.maxAmount);
  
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
        <Label className="text-sm font-medium">Loan Amount ($)</Label>
        <Input
          type="number"
          step="0.01"
          min="0"
          max={maxAmount}
          value={loanAmount || ''}
          onChange={handleAmountChange}
          placeholder="Enter amount"
          className="mt-1"
        />
        <div className="text-xs text-muted-foreground mt-1">
          Maximum: {formatCurrency(maxAmount.toString())} (75% of your last 2 weeks sales)
        </div>
      </div>

      <div>
        <Label className="text-sm font-medium">Repayment Period</Label>
        <div className="flex items-center h-10 px-3 py-2 text-sm border border-input bg-background rounded-md mt-1">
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
  'pending': 'bg-yellow-100 text-yellow-800',
  'approved': 'bg-blue-100 text-blue-800',
  'disbursed': 'bg-green-100 text-green-800',
  'repaying': 'bg-purple-100 text-purple-800',
  'completed': 'bg-green-100 text-green-800',
  'defaulted': 'bg-red-100 text-red-800'
};

const statusLabels = {
  'pending': 'Under Review',
  'approved': 'Approved',
  'disbursed': 'Received',
  'repaying': 'Repaying',
  'completed': 'Completed',
  'defaulted': 'Overdue'
};

export default function ShopLoans() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [showApplicationDialog, setShowApplicationDialog] = useState(false);
  const [loanAmount, setLoanAmount] = useState("");
  const [purpose, setPurpose] = useState("");

  const { data: shopLoans, isLoading } = useQuery({
    queryKey: ['/api/shop/loans'],
    queryFn: async () => {
      const response = await fetch('/api/shop/loans', {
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
    }
  });

  const applyLoanMutation = useMutation({
    mutationFn: async (data: { amount: string; purpose: string }) => {
      const response = await fetch('/api/shop/loans/apply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        },
        body: JSON.stringify(data)
      });
      if (!response.ok) throw new Error('Failed to apply for loan');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/shop/loans'] });
      setShowApplicationDialog(false);
      setLoanAmount("");
      setPurpose("");
      toast({
        title: "Application Submitted",
        description: "Your loan application has been submitted for review"
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to submit loan application",
        variant: "destructive"
      });
    }
  });

  if (!user) {
    return <div>Loading...</div>;
  }

  const loans = shopLoans?.loans || [];
  const activeLoans = loans.filter((loan: Loan) => 
    ['disbursed', 'repaying'].includes(loan.status)
  );
  const totalBorrowed = loans.reduce((sum: number, loan: Loan) => 
    sum + Number(loan.amount), 0
  );
  const totalRepaid = loans.reduce((sum: number, loan: Loan) => 
    sum + Number(loan.repaidAmount || 0), 0
  );

  const handleApplyLoan = () => {
    if (!loanAmount || !purpose) {
      toast({
        title: "Error",
        description: "Please fill in all fields",
        variant: "destructive"
      });
      return;
    }
    applyLoanMutation.mutate({ amount: loanAmount, purpose });
  };

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      
      <main className="flex-1 overflow-y-auto">
        <Header
          title="My Business Loans"
          description="Apply for loans and track your repayments"
          actionButton={loanEligibility?.isEligible ? {
            label: "Apply for Loan",
            onClick: () => setShowApplicationDialog(true)
          } : undefined}
        />
        
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {/* Loan Eligibility Section */}
          {loanEligibility && (
            <div className="mb-8">
              {loanEligibility.isEligible ? (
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
                        <div className="text-sm text-muted-foreground">Monthly Interest</div>
                      </div>
                      <div className="text-center">
                        <div className="text-2xl font-bold text-green-600">
                          {loanEligibility.riskScore}/100
                        </div>
                        <div className="text-sm text-muted-foreground">Credit Score</div>
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground mb-4">
                      {loanEligibility.reason}
                    </p>
                    <Button 
                      onClick={() => setShowApplicationDialog(true)}
                      size="lg"
                      className="bg-green-600 hover:bg-green-700 text-white"
                      data-testid="button-apply-loan"
                    >
                      <Banknote className="w-5 h-5 mr-2" />
                      Apply for Loan Now
                    </Button>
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
                      {loanEligibility.reason}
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
                        <Target className="w-8 h-8 text-purple-500 mx-auto mb-2" />
                        <div className="font-medium">Meet Targets</div>
                        <div className="text-muted-foreground">Achieve sales goals</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center space-x-2">
                  <Banknote className="w-5 h-5 text-blue-500" />
                  <span className="text-sm font-medium text-muted-foreground">Total Borrowed</span>
                </div>
                <p className="text-2xl font-bold text-foreground mt-2">
                  ${totalBorrowed.toFixed(2)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center space-x-2">
                  <CheckCircle className="w-5 h-5 text-green-500" />
                  <span className="text-sm font-medium text-muted-foreground">Total Repaid</span>
                </div>
                <p className="text-2xl font-bold text-foreground mt-2">
                  ${totalRepaid.toFixed(2)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center space-x-2">
                  <Clock className="w-5 h-5 text-purple-500" />
                  <span className="text-sm font-medium text-muted-foreground">Active Loans</span>
                </div>
                <p className="text-2xl font-bold text-foreground mt-2">
                  {activeLoans.length}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center space-x-2">
                  <CreditCard className="w-5 h-5 text-orange-500" />
                  <span className="text-sm font-medium text-muted-foreground">Outstanding</span>
                </div>
                <p className="text-2xl font-bold text-foreground mt-2">
                  ${(totalBorrowed - totalRepaid).toFixed(2)}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Loan History */}
          <Card>
            <CardHeader>
              <CardTitle>Your Loan History</CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="text-center py-8">Loading your loans...</div>
              ) : loans.length === 0 ? (
                <div className="text-center py-12">
                  <Banknote className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-foreground mb-2">No Loans Yet</h3>
                  <p className="text-muted-foreground mb-6">
                    You haven't applied for any loans yet. Start building your business with a loan!
                  </p>
                  {loanEligibility?.isEligible && (
                    <Button 
                      onClick={() => setShowApplicationDialog(true)}
                      size="lg"
                      className="bg-primary hover:bg-primary/90"
                    >
                      <Plus className="w-5 h-5 mr-2" />
                      Apply for Your First Loan
                    </Button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {loans.map((loan: Loan) => (
                    <div key={loan.id} className="border border-border rounded-lg p-4">
                      <div className="flex items-start justify-between mb-4">
                        <div>
                          <h3 className="text-lg font-semibold">${Number(loan.amount).toFixed(2)}</h3>
                          <p className="text-sm text-muted-foreground">
                            Applied on {new Date(loan.applicationDate).toLocaleDateString()}
                          </p>
                        </div>
                        <Badge className={statusColors[loan.status]}>
                          {statusLabels[loan.status]}
                        </Badge>
                      </div>
                      
                      {loan.status === 'repaying' && (
                        <div className="space-y-2">
                          <div className="flex justify-between text-sm">
                            <span>Repayment Progress</span>
                            <span>{((Number(loan.repaidAmount) / Number(loan.totalAmount)) * 100).toFixed(1)}%</span>
                          </div>
                          <Progress 
                            value={(Number(loan.repaidAmount) / Number(loan.totalAmount)) * 100}
                            className="w-full"
                          />
                          <div className="flex justify-between text-xs text-muted-foreground">
                            <span>Repaid: ${Number(loan.repaidAmount).toFixed(2)}</span>
                            <span>Total: ${Number(loan.totalAmount).toFixed(2)}</span>
                          </div>
                        </div>
                      )}
                      
                      <div className="grid grid-cols-2 gap-4 mt-4 text-sm">
                        <div>
                          <span className="text-muted-foreground">Interest Rate:</span>
                          <span className="ml-2 font-medium">{loan.interestRate}%</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Term:</span>
                          <span className="ml-2 font-medium">{loan.termDays} days</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>

      {/* Loan Application Dialog */}
      <Dialog open={showApplicationDialog} onOpenChange={setShowApplicationDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Apply for Business Loan</DialogTitle>
          </DialogHeader>
          
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <Label htmlFor="amount">Loan Amount ($)</Label>
                <Input
                  id="amount"
                  type="number"
                  step="0.01"
                  value={loanAmount}
                  onChange={(e) => setLoanAmount(e.target.value)}
                  placeholder="Enter loan amount"
                  max={loanEligibility?.maxAmount}
                />
                <div className="text-xs text-muted-foreground mt-1">
                  Maximum: ${loanEligibility?.maxAmount || '0'}
                </div>
              </div>
              
              <div>
                <Label htmlFor="purpose">Purpose of Loan</Label>
                <Textarea
                  id="purpose"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="Describe how you plan to use this loan..."
                  rows={3}
                />
              </div>
              
              <div className="flex gap-3">
                <Button 
                  onClick={handleApplyLoan}
                  disabled={applyLoanMutation.isPending}
                  className="flex-1"
                >
                  {applyLoanMutation.isPending ? "Submitting..." : "Submit Application"}
                </Button>
                <Button 
                  variant="outline" 
                  onClick={() => setShowApplicationDialog(false)}
                  className="flex-1"
                >
                  Cancel
                </Button>
              </div>
            </div>
            
            <div>
              {loanEligibility && (
                <LoanCalculator loanEligibility={loanEligibility} />
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}