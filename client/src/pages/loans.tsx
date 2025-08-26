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
import { LoanDetails } from "@/components/loans/loan-details";
import { useToast } from "@/hooks/use-toast";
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
  TrendingUp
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

  const { data: loansData, isLoading } = useQuery({
    queryKey: ['/api/loans', statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') {
        params.append('status', statusFilter);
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
      
      <main className="flex-1 overflow-hidden">
        <Header
          title="Loan Management"
          description={`Manage ${totalLoans} loan applications and monitor repayments`}
        />
        
        <div className="flex-1 overflow-y-auto p-6">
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

          {/* Filters */}
          <div className="flex justify-between items-center mb-6">
            <div className="flex items-center space-x-4">
              <label className="text-sm font-medium text-foreground">Filter by Status:</label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40" data-testid="select-loan-status-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Loans</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="disbursed">Disbursed</SelectItem>
                  <SelectItem value="repaying">Repaying</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="defaulted">Defaulted</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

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
                <p className="text-muted-foreground text-center">
                  {statusFilter === 'all' 
                    ? "No loan applications have been submitted yet." 
                    : `No loans found with status: ${statusFilter}`
                  }
                </p>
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
    </div>
  );
}
