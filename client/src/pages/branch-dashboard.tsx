import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Sidebar } from "@/components/layout/sidebar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { 
  DollarSign,
  TrendingUp,
  ShoppingCart,
  Target,
  Calendar,
  MapPin,
  Users,
  Activity,
  Clock,
  Banknote,
  ArrowLeft,
  TrendingDown,
  AlertTriangle,
  Trash2
} from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useLocation } from "wouter";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface BranchAnalytics {
  branchId: string;
  branchName: string;
  totalRevenue: number;
  monthlyRevenue: number;
  monthlyTarget: number;
  targetProgress: number;
  totalTransactions: number;
  status: string;
  lastUpdated: string;
}

interface BranchDetails {
  id: string;
  name: string;
  description?: string;
  address: string;
  city: string;
  country: string;
  phone?: string;
  monthlyTarget: number;
  status: 'active' | 'inactive' | 'suspended';
  createdAt: string;
}

interface SalesData {
  date: string;
  sales: number;
  transactions: number;
}

export default function BranchDashboard() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [period, setPeriod] = useState("30");
  const { toast } = useToast();
  
  // Get branch ID from URL parameters
  const branchId = new URLSearchParams(window.location.search).get('id');
  
  if (!branchId) {
    setLocation('/branches');
    return null;
  }

  // Delete branch mutation
  const deleteBranchMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest(`/api/branches/${id}`, {
        method: "DELETE"
      });
    },
    onSuccess: () => {
      toast({ title: "Branch deleted successfully" });
      queryClient.invalidateQueries({ queryKey: ["/api/branches"] });
      queryClient.invalidateQueries({ queryKey: ["/api/branches/count"] });
      setLocation("/branches");
    },
    onError: (error: any) => {
      toast({ 
        title: "Failed to delete branch", 
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const { data: branchDetails, isLoading: detailsLoading } = useQuery<BranchDetails>({
    queryKey: ['/api/branches', branchId],
    queryFn: async () => {
      const response = await fetch(`/api/branches/${branchId}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch branch details');
      return response.json();
    }
  });

  const { data: analytics, isLoading: analyticsLoading } = useQuery<BranchAnalytics>({
    queryKey: ['/api/branches', branchId, 'analytics'],
    queryFn: async () => {
      const response = await fetch(`/api/branches/${branchId}/analytics`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch branch analytics');
      return response.json();
    }
  });

  const { data: salesData, isLoading: salesLoading } = useQuery<SalesData[]>({
    queryKey: ['/api/branches', branchId, 'sales', period],
    queryFn: async () => {
      const response = await fetch(`/api/branches/${branchId}/sales?days=${period}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch sales data');
      return response.json();
    }
  });

  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'active': return 'bg-green-100 text-green-800 border-green-200';
      case 'inactive': return 'bg-gray-100 text-gray-800 border-gray-200';
      case 'suspended': return 'bg-red-100 text-red-800 border-red-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getProgressColor = (progress: number) => {
    if (progress >= 90) return 'bg-green-500';
    if (progress >= 70) return 'bg-yellow-500';
    return 'bg-red-500';
  };

  if (detailsLoading) {
    return (
      <div className="flex min-h-screen bg-gray-50 dark:bg-gray-900">
        <Sidebar />
        <div className="flex-1 p-6">
          <div className="animate-pulse space-y-6">
            <div className="h-8 bg-gray-200 rounded w-1/3"></div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="h-32 bg-gray-200 rounded"></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-gray-50 dark:bg-gray-900">
      <Sidebar />
      <div className="flex-1 p-6">
        <div className="container mx-auto space-y-6">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <Button 
                variant="outline" 
                size="sm"
                onClick={() => setLocation('/branches')}
                data-testid="button-back-to-branches"
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Branches
              </Button>
              <div>
                <h1 className="text-3xl font-bold tracking-tight" data-testid="branch-name">
                  {branchDetails?.name || 'Branch Dashboard'}
                </h1>
                <div className="flex items-center space-x-4 mt-2">
                  <div className="flex items-center text-gray-600">
                    <MapPin className="h-4 w-4 mr-1" />
                    <span>{branchDetails?.city}, {branchDetails?.country}</span>
                  </div>
                  <Badge className={getStatusColor(branchDetails?.status || 'inactive')}>
                    {branchDetails?.status}
                  </Badge>
                </div>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <Select value={period} onValueChange={setPeriod}>
                <SelectTrigger className="w-[180px]" data-testid="select-period">
                  <SelectValue placeholder="Select period" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7">Last 7 days</SelectItem>
                  <SelectItem value="30">Last 30 days</SelectItem>
                  <SelectItem value="90">Last 3 months</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Key Metrics */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Monthly Revenue</CardTitle>
                <DollarSign className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold" data-testid="monthly-revenue">
                  {analyticsLoading ? "..." : formatCurrency(analytics?.monthlyRevenue?.toString() || "0")}
                </div>
                <p className="text-xs text-muted-foreground">This month</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
                <TrendingUp className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold" data-testid="total-revenue">
                  {analyticsLoading ? "..." : formatCurrency(analytics?.totalRevenue?.toString() || "0")}
                </div>
                <p className="text-xs text-muted-foreground">All time</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Transactions</CardTitle>
                <ShoppingCart className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold" data-testid="total-transactions">
                  {analyticsLoading ? "..." : analytics?.totalTransactions || 0}
                </div>
                <p className="text-xs text-muted-foreground">Total count</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Monthly Target</CardTitle>
                <Target className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold" data-testid="monthly-target">
                  {analyticsLoading ? "..." : formatCurrency(analytics?.monthlyTarget?.toString() || "0")}
                </div>
                <p className="text-xs text-muted-foreground">Goal for this month</p>
              </CardContent>
            </Card>
          </div>

          {/* Target Progress */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Target className="h-5 w-5" />
                Monthly Target Progress
              </CardTitle>
              <CardDescription>
                Track progress toward monthly sales goal
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Current Progress</span>
                <span className="text-sm text-muted-foreground">
                  {analyticsLoading ? "..." : `${Math.round(analytics?.targetProgress || 0)}%`}
                </span>
              </div>
              <Progress 
                value={analytics?.targetProgress || 0} 
                className="h-3"
                data-testid="target-progress"
              />
              <div className="flex justify-between text-sm text-muted-foreground">
                <span>
                  {analyticsLoading ? "..." : formatCurrency(analytics?.monthlyRevenue?.toString() || "0")} achieved
                </span>
                <span>
                  {analyticsLoading ? "..." : formatCurrency(analytics?.monthlyTarget?.toString() || "0")} target
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Sales Chart */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-5 w-5" />
                Sales Trend
              </CardTitle>
              <CardDescription>
                Daily sales performance over the selected period
              </CardDescription>
            </CardHeader>
            <CardContent>
              {salesLoading ? (
                <div className="h-80 flex items-center justify-center">
                  <div className="text-muted-foreground">Loading chart...</div>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={salesData || []}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip 
                      formatter={(value, name) => [
                        name === 'sales' ? formatCurrency(value.toString()) : value,
                        name === 'sales' ? 'Sales' : 'Transactions'
                      ]}
                    />
                    <Line 
                      type="monotone" 
                      dataKey="sales" 
                      stroke="#2563eb" 
                      strokeWidth={2}
                      name="sales"
                    />
                    <Line 
                      type="monotone" 
                      dataKey="transactions" 
                      stroke="#059669" 
                      strokeWidth={2}
                      name="transactions"
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          {/* Branch Information */}
          <Card>
            <CardHeader>
              <CardTitle>Branch Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-gray-600">Address</label>
                  <p className="text-sm">{branchDetails?.address}</p>
                </div>
                {branchDetails?.phone && (
                  <div>
                    <label className="text-sm font-medium text-gray-600">Phone</label>
                    <p className="text-sm">{branchDetails.phone}</p>
                  </div>
                )}
                <div>
                  <label className="text-sm font-medium text-gray-600">Created</label>
                  <p className="text-sm">{branchDetails?.createdAt ? formatDate(branchDetails.createdAt) : 'N/A'}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-600">Status</label>
                  <Badge className={`${getStatusColor(branchDetails?.status || 'inactive')} mt-1`}>
                    {branchDetails?.status}
                  </Badge>
                </div>
              </div>
              {branchDetails?.description && (
                <div>
                  <label className="text-sm font-medium text-gray-600">Description</label>
                  <p className="text-sm mt-1">{branchDetails.description}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Danger Zone */}
          <Card className="border-red-200">
            <CardHeader>
              <CardTitle className="text-red-600 flex items-center gap-2">
                <AlertTriangle className="h-5 w-5" />
                Danger Zone
              </CardTitle>
              <CardDescription>
                Irreversible actions that will permanently affect this branch
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="font-medium text-red-800 mb-1">Delete Branch</h4>
                    <p className="text-sm text-red-700">
                      Permanently delete this branch and all associated data. This action cannot be undone.
                    </p>
                  </div>
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button 
                        variant="destructive"
                        size="sm"
                        className="ml-4"
                        data-testid="button-delete-branch"
                      >
                        <Trash2 className="h-4 w-4 mr-1" />
                        Delete Branch
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-md">
                      <DialogHeader>
                        <DialogTitle className="text-red-600">Delete Branch</DialogTitle>
                        <DialogDescription>
                          This action cannot be undone. This will permanently delete the branch and all associated data.
                        </DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4">
                        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                          <h4 className="font-medium text-red-800 mb-2">You are about to delete:</h4>
                          <div className="text-sm text-red-700">
                            <p><strong>Branch:</strong> {branchDetails?.name}</p>
                            <p><strong>Location:</strong> {branchDetails?.city}, {branchDetails?.country}</p>
                            <p><strong>Status:</strong> {branchDetails?.status}</p>
                          </div>
                        </div>
                        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                          <div className="flex items-center">
                            <svg className="w-5 h-5 text-yellow-600 mr-2" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                            </svg>
                            <span className="text-sm text-yellow-800">
                              All branch data, transactions, and analytics will be permanently lost.
                            </span>
                          </div>
                        </div>
                        <div className="flex justify-end gap-3 pt-4">
                          <DialogTrigger asChild>
                            <Button variant="outline">Cancel</Button>
                          </DialogTrigger>
                          <Button 
                            variant="destructive"
                            onClick={() => {
                              deleteBranchMutation.mutate(branchId);
                            }}
                            disabled={deleteBranchMutation.isPending}
                            data-testid="button-confirm-delete-branch"
                          >
                            {deleteBranchMutation.isPending ? "Deleting..." : "Delete Branch"}
                          </Button>
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}