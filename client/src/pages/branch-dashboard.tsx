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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  Trash2,
  Package,
  Plus,
  Edit,
  Search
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

interface Product {
  id: string;
  shopId: string;
  branchId?: string;
  name: string;
  description?: string;
  barcode?: string;
  category?: string;
  costPrice?: string;
  sellingPrice: string;
  stockQuantity: number;
  lowStockThreshold: number;
  isActive: boolean;
  createdAt: string;
}

interface ProductFormData {
  name: string;
  description: string;
  barcode: string;
  category: string;
  costPrice: string;
  sellingPrice: string;
  stockQuantity: string;
  lowStockThreshold: string;
}

const productCategories = [
  'Food & Beverages', 'Electronics', 'Clothing', 'Health & Beauty', 
  'Home & Garden', 'Sports & Outdoors', 'Books & Media', 'Other'
];

export default function BranchDashboard() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [period, setPeriod] = useState("30");
  const [activeTab, setActiveTab] = useState("analytics");
  const [isProductDialogOpen, setIsProductDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [productFormData, setProductFormData] = useState<ProductFormData>({
    name: "",
    description: "",
    barcode: "",
    category: "Other",
    costPrice: "",
    sellingPrice: "",
    stockQuantity: "0",
    lowStockThreshold: "10"
  });
  const { toast } = useToast();
  
  // Get branch ID from URL parameters
  const branchId = new URLSearchParams(window.location.search).get('id');
  
  if (!branchId) {
    setLocation('/branches');
    return null;
  }

  // Fetch branch products
  const { data: branchProducts = [], isLoading: productsLoading } = useQuery({
    queryKey: [`/api/branches/${branchId}/products`],
    enabled: !!branchId && user?.role === 'branch_manager'
  });

  // Create product mutation
  const createProductMutation = useMutation({
    mutationFn: (product: any) => apiRequest("POST", `/api/branches/${branchId}/products`, product).then(res => res.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/branches/${branchId}/products`] });
      setIsProductDialogOpen(false);
      setProductFormData({
        name: "",
        description: "",
        barcode: "",
        category: "Other",
        costPrice: "",
        sellingPrice: "",
        stockQuantity: "0",
        lowStockThreshold: "10"
      });
      toast({
        title: "Success",
        description: "Product created successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create product",
        variant: "destructive",
      });
    },
  });

  // Delete product mutation
  const deleteProductMutation = useMutation({
    mutationFn: (productId: string) => apiRequest("DELETE", `/api/branches/${branchId}/products/${productId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/branches/${branchId}/products`] });
      toast({
        title: "Success",
        description: "Product deleted successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete product",
        variant: "destructive",
      });
    },
  });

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

          {/* Tab Navigation */}
          <div className="border-b border-gray-200 dark:border-gray-700">
            <nav className="-mb-px flex space-x-8">
              <button
                onClick={() => setActiveTab("analytics")}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === "analytics"
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}
                data-testid="tab-analytics"
              >
                <Activity className="h-4 w-4 inline mr-2" />
                Analytics
              </button>
              {user?.role === 'branch_manager' && (
                <button
                  onClick={() => setActiveTab("products")}
                  className={`py-2 px-1 border-b-2 font-medium text-sm ${
                    activeTab === "products"
                      ? "border-blue-500 text-blue-600"
                      : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                  }`}
                  data-testid="tab-products"
                >
                  <Package className="h-4 w-4 inline mr-2" />
                  Products
                </button>
              )}
            </nav>
          </div>

          {/* Tab Content */}
          {activeTab === "analytics" && (
            <div className="space-y-6">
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
          )}

          {/* Products Tab */}
          {activeTab === "products" && user?.role === 'branch_manager' && (
            <div className="space-y-6">
              {/* Products Header */}
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold">Branch Products</h2>
                  <p className="text-muted-foreground">Manage products specific to this branch</p>
                </div>
                <Dialog open={isProductDialogOpen} onOpenChange={setIsProductDialogOpen}>
                  <DialogTrigger asChild>
                    <Button data-testid="button-add-product">
                      <Plus className="h-4 w-4 mr-2" />
                      Add Product
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-2xl">
                    <DialogHeader>
                      <DialogTitle>Add New Product</DialogTitle>
                      <DialogDescription>
                        Add a new product to your branch inventory
                      </DialogDescription>
                    </DialogHeader>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        createProductMutation.mutate(productFormData);
                      }}
                      className="space-y-4"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <Label htmlFor="name">Product Name *</Label>
                          <Input
                            id="name"
                            value={productFormData.name}
                            onChange={(e) => setProductFormData({ ...productFormData, name: e.target.value })}
                            required
                            data-testid="input-product-name"
                          />
                        </div>
                        <div>
                          <Label htmlFor="category">Category</Label>
                          <Select
                            value={productFormData.category}
                            onValueChange={(value) => setProductFormData({ ...productFormData, category: value })}
                          >
                            <SelectTrigger data-testid="select-product-category">
                              <SelectValue placeholder="Select category" />
                            </SelectTrigger>
                            <SelectContent>
                              {productCategories.map((category) => (
                                <SelectItem key={category} value={category}>
                                  {category}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label htmlFor="costPrice">Cost Price</Label>
                          <Input
                            id="costPrice"
                            type="number"
                            step="0.01"
                            value={productFormData.costPrice}
                            onChange={(e) => setProductFormData({ ...productFormData, costPrice: e.target.value })}
                            data-testid="input-cost-price"
                          />
                        </div>
                        <div>
                          <Label htmlFor="sellingPrice">Selling Price *</Label>
                          <Input
                            id="sellingPrice"
                            type="number"
                            step="0.01"
                            value={productFormData.sellingPrice}
                            onChange={(e) => setProductFormData({ ...productFormData, sellingPrice: e.target.value })}
                            required
                            data-testid="input-selling-price"
                          />
                        </div>
                        <div>
                          <Label htmlFor="stockQuantity">Stock Quantity</Label>
                          <Input
                            id="stockQuantity"
                            type="number"
                            value={productFormData.stockQuantity}
                            onChange={(e) => setProductFormData({ ...productFormData, stockQuantity: e.target.value })}
                            data-testid="input-stock-quantity"
                          />
                        </div>
                        <div>
                          <Label htmlFor="lowStockThreshold">Low Stock Alert</Label>
                          <Input
                            id="lowStockThreshold"
                            type="number"
                            value={productFormData.lowStockThreshold}
                            onChange={(e) => setProductFormData({ ...productFormData, lowStockThreshold: e.target.value })}
                            data-testid="input-low-stock-threshold"
                          />
                        </div>
                        <div>
                          <Label htmlFor="barcode">Barcode</Label>
                          <Input
                            id="barcode"
                            value={productFormData.barcode}
                            onChange={(e) => setProductFormData({ ...productFormData, barcode: e.target.value })}
                            data-testid="input-barcode"
                          />
                        </div>
                      </div>
                      <div>
                        <Label htmlFor="description">Description</Label>
                        <Input
                          id="description"
                          value={productFormData.description}
                          onChange={(e) => setProductFormData({ ...productFormData, description: e.target.value })}
                          data-testid="input-description"
                        />
                      </div>
                      <div className="flex justify-end space-x-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setIsProductDialogOpen(false)}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="submit"
                          disabled={createProductMutation.isPending}
                          data-testid="button-save-product"
                        >
                          {createProductMutation.isPending ? "Adding..." : "Add Product"}
                        </Button>
                      </div>
                    </form>
                  </DialogContent>
                </Dialog>
              </div>

              {/* Products List */}
              {productsLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[...Array(6)].map((_, i) => (
                    <div key={i} className="h-48 bg-gray-200 rounded animate-pulse"></div>
                  ))}
                </div>
              ) : branchProducts.length === 0 ? (
                <Card>
                  <CardContent className="flex flex-col items-center justify-center py-12">
                    <Package className="h-12 w-12 text-gray-400 mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-2">No products yet</h3>
                    <p className="text-gray-500 text-center mb-4">
                      Start building your branch inventory by adding your first product.
                    </p>
                    <Button onClick={() => setIsProductDialogOpen(true)}>
                      <Plus className="h-4 w-4 mr-2" />
                      Add Your First Product
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {branchProducts.map((product: Product) => (
                    <Card key={product.id} className="hover:shadow-md transition-shadow">
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <CardTitle className="text-lg truncate" data-testid={`product-name-${product.id}`}>
                              {product.name}
                            </CardTitle>
                            {product.category && (
                              <Badge variant="secondary" className="mt-1">
                                {product.category}
                              </Badge>
                            )}
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => deleteProductMutation.mutate(product.id)}
                            disabled={deleteProductMutation.isPending}
                            data-testid={`button-delete-product-${product.id}`}
                          >
                            <Trash2 className="h-4 w-4 text-red-500" />
                          </Button>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-3">
                          <div className="flex justify-between">
                            <span className="text-sm text-gray-600">Selling Price:</span>
                            <span className="font-medium">${product.sellingPrice}</span>
                          </div>
                          {product.costPrice && (
                            <div className="flex justify-between">
                              <span className="text-sm text-gray-600">Cost Price:</span>
                              <span className="text-sm">${product.costPrice}</span>
                            </div>
                          )}
                          <div className="flex justify-between">
                            <span className="text-sm text-gray-600">Stock:</span>
                            <span className={`font-medium ${
                              product.stockQuantity <= product.lowStockThreshold 
                                ? 'text-red-600' 
                                : 'text-green-600'
                            }`}>
                              {product.stockQuantity} units
                            </span>
                          </div>
                          {product.stockQuantity <= product.lowStockThreshold && (
                            <div className="flex items-center text-red-600 text-sm">
                              <AlertTriangle className="h-4 w-4 mr-1" />
                              Low stock alert
                            </div>
                          )}
                          {product.description && (
                            <p className="text-sm text-gray-600 truncate">
                              {product.description}
                            </p>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}