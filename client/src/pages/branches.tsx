import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Sidebar } from "@/components/layout/sidebar";
import { Plus, Building2, MapPin, Phone, Target, Users, TrendingUp, Calendar, DollarSign, ShoppingCart, BarChart3, TrendingDown, Search, Edit, Trash2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";

interface Branch {
  id: string;
  name: string;
  description?: string;
  address: string;
  city: string;
  country: string;
  phone?: string;
  monthlyTarget: number | string; // Handle both types
  status: 'active' | 'inactive' | 'suspended';
  shopId: string;
  managerId?: string;
  createdAt: string;
  updatedAt: string;
}

interface BranchFormData {
  name: string;
  description: string;
  address: string;
  city: string;
  country: string;
  phone: string;
  monthlyTarget: string;
  shopId: string;
}

export default function Branches() {
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState("overview");
  const [formData, setFormData] = useState<BranchFormData>({
    name: "",
    description: "",
    address: "",
    city: "",
    country: "Zimbabwe",
    phone: "",
    monthlyTarget: "5000",
    shopId: ""
  });
  
  const [selectedBranch, setSelectedBranch] = useState<Branch | null>(null);
  const [resetCredentials, setResetCredentials] = useState<{username: string, password: string} | null>(null);
  const [isResettingCredentials, setIsResettingCredentials] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [newBranchCredentials, setNewBranchCredentials] = useState<{username: string, password: string} | null>(null);

  // Fetch branches
  const { data: branches = [], isLoading: branchesLoading } = useQuery({
    queryKey: ["/api/branches"],
  });

  const branchesArray = Array.isArray(branches) ? branches : [];

  // Fetch branch analytics summary
  const { data: branchAnalytics = [], isLoading: analyticsLoading } = useQuery({
    queryKey: ["/api/branches/analytics/summary"],
  });

  // Fetch shops for selection
  const { data: shopsData } = useQuery({
    queryKey: ["/api/shops"],
  });

  const shops = (shopsData as any)?.shops || [];

  // Create branch mutation
  const createMutation = useMutation({
    mutationFn: (data: Partial<Branch>) => apiRequest("POST", "/api/branches", data),
    onSuccess: (response: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/branches"] });
      queryClient.invalidateQueries({ queryKey: ["/api/branches/analytics/summary"] });
      setIsDialogOpen(false);
      setFormData({
        name: "",
        description: "",
        address: "",
        city: "",
        country: "Zimbabwe",
        phone: "",
        monthlyTarget: "5000",
        shopId: ""
      });
      
      // Show credentials if they were generated
      if (response.loginCredentials) {
        setNewBranchCredentials({
          username: response.loginCredentials.username,
          password: response.loginCredentials.password
        });
      }
      
      toast({
        title: "Success",
        description: "Branch created successfully with login credentials",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create branch",
        variant: "destructive",
      });
    },
  });

  // Update branch mutation
  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Branch> }) => 
      apiRequest("PUT", `/api/branches/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/branches"] });
      queryClient.invalidateQueries({ queryKey: ["/api/branches/analytics/summary"] });
      setIsEditDialogOpen(false);
      setSelectedBranch(null);
      toast({
        title: "Success",
        description: "Branch updated successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update branch",
        variant: "destructive",
      });
    },
  });

  // Delete branch mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/branches/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/branches"] });
      queryClient.invalidateQueries({ queryKey: ["/api/branches/analytics/summary"] });
      toast({
        title: "Success",
        description: "Branch deleted successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete branch",
        variant: "destructive",
      });
    },
  });

  // Reset credentials mutation
  const resetCredentialsMutation = useMutation({
    mutationFn: async (branchId: string) => {
      console.log("Making API request to reset credentials...");
      const response = await fetch(`/api/branches/${branchId}/reset-credentials`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      
      console.log("Raw response status:", response.status);
      const responseText = await response.text();
      console.log("Raw response text:", responseText);
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${responseText}`);
      }
      
      const data = JSON.parse(responseText);
      console.log("Parsed response data:", data);
      return data;
    },
    onSuccess: (data: any) => {
      console.log("FULL API RESPONSE:", JSON.stringify(data, null, 2));
      
      // Try multiple ways to extract credentials
      let credentials = null;
      if (data?.credentials) {
        credentials = data.credentials;
        console.log("Found credentials in data.credentials:", credentials);
      } else if (data?.username && data?.password) {
        credentials = { username: data.username, password: data.password };
        console.log("Found credentials directly in data:", credentials);
      } else {
        console.log("NO CREDENTIALS FOUND - Raw data:", data);
        // Show the raw data in alert for debugging
        alert(`DEBUG: Raw API Response:\n${JSON.stringify(data, null, 2)}`);
        return;
      }
      
      console.log("FINAL CREDENTIALS TO SET:", credentials);
      setResetCredentials(credentials);
      queryClient.invalidateQueries({ queryKey: ["/api/branches"] });
      toast({
        title: "✅ New Credentials Generated!",
        description: `Username: ${credentials.username}`,
      });
    },
    onError: (error: any) => {
      console.error("Reset credentials error:", error);
      toast({
        title: "Error", 
        description: error.message || "Failed to reset credentials",
        variant: "destructive",
      });
    }
  });

  const handleResetCredentials = (branchId: string) => {
    console.log("Resetting credentials for branch:", branchId);
    resetCredentialsMutation.mutate(branchId);
  };

  // Effect to show alert when credentials are set
  useEffect(() => {
    if (resetCredentials) {
      console.log("Credentials available, should show dialog:", resetCredentials);
      // Also show a browser alert as backup
      setTimeout(() => {
        if (resetCredentials) {
          alert(`New Credentials Generated!\n\nUsername: ${resetCredentials.username}\nPassword: ${resetCredentials.password}\n\nPlease copy these credentials now!`);
        }
      }, 500);
    }
  }, [resetCredentials]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.name.trim() || !formData.address.trim() || !formData.city.trim()) {
      toast({
        title: "Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }

    const monthlyTarget = parseFloat(formData.monthlyTarget);
    if (isNaN(monthlyTarget) || monthlyTarget <= 0) {
      toast({
        title: "Error",
        description: "Please enter a valid monthly target",
        variant: "destructive",
      });
      return;
    }

    // For business owners, shopId is handled automatically on the backend
    // For admins, shopId is required from the form
    if (user?.role === 'admin' && !formData.shopId) {
      toast({
        title: "Error",
        description: "Shop selection is required",
        variant: "destructive",
      });
      return;
    }

    const branchData: any = {
      name: formData.name.trim(),
      description: formData.description.trim() || undefined,
      address: formData.address.trim(),
      city: formData.city.trim(),
      country: formData.country.trim(),
      phone: formData.phone.trim() || undefined,
      monthlyTarget: monthlyTarget.toString(), // Convert to string as expected by schema
      status: 'active'
    };

    // Only include shopId for admins (business owners have it auto-determined)
    if (user?.role === 'admin') {
      branchData.shopId = formData.shopId;
    }

    createMutation.mutate(branchData);
  };

  const filteredBranches = branchesArray.filter((branch: Branch) =>
    branch.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    branch.city.toLowerCase().includes(searchTerm.toLowerCase()) ||
    branch.address.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-800 hover:bg-green-200';
      case 'inactive':
        return 'bg-gray-100 text-gray-800 hover:bg-gray-200';
      case 'suspended':
        return 'bg-red-100 text-red-800 hover:bg-red-200';
      default:
        return 'bg-gray-100 text-gray-800 hover:bg-gray-200';
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString();
  };

  if (branchesLoading) {
    return (
      <div className="container mx-auto p-6 space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-96 mt-2" />
          </div>
          <Skeleton className="h-10 w-32" />
        </div>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-4 w-full" />
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-gray-50 dark:bg-gray-900">
      <Sidebar />
      <div className="flex-1">
        <div className="container mx-auto p-4 space-y-6 min-h-screen pb-16 overflow-x-hidden" data-testid="branches-page">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight" data-testid="page-title">
            Business Branches
          </h1>
          <p className="text-muted-foreground" data-testid="page-description">
            Manage and monitor all your business branch locations and performance
          </p>
        </div>

        {/* Reset Credentials Dialog */}
        <Dialog open={!!resetCredentials} onOpenChange={() => setResetCredentials(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-green-600">🔑 New Credentials Generated!</DialogTitle>
              <DialogDescription>
                Save these credentials immediately - they won't be shown again!
              </DialogDescription>
            </DialogHeader>
            
            {resetCredentials && (
              <div className="space-y-4">
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs font-medium text-green-700 uppercase tracking-wide">New Username</label>
                      <div className="mt-1 flex items-center justify-between bg-white border border-green-200 rounded px-3 py-2">
                        <span className="font-mono text-sm text-gray-800 select-all">{resetCredentials.username}</span>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            navigator.clipboard.writeText(resetCredentials.username);
                            toast({ title: "Username copied to clipboard!" });
                          }}
                          className="h-8 w-8 p-0 hover:bg-green-100"
                          title="Copy username"
                        >
                          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                          </svg>
                        </Button>
                      </div>
                    </div>
                    
                    <div>
                      <label className="text-xs font-medium text-green-700 uppercase tracking-wide">New Password</label>
                      <div className="mt-1 flex items-center justify-between bg-white border border-green-200 rounded px-3 py-2">
                        <span className="font-mono text-sm text-gray-800 select-all">{resetCredentials.password}</span>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            navigator.clipboard.writeText(resetCredentials.password);
                            toast({ title: "Password copied to clipboard!" });
                          }}
                          className="h-8 w-8 p-0 hover:bg-green-100"
                          title="Copy password"
                        >
                          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                          </svg>
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
                
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                  <p className="text-amber-800 text-sm">
                    ⚠️ <strong>Important:</strong> Save these credentials now! The old credentials are no longer valid and these new ones won't be shown again.
                  </p>
                </div>
                
                <div className="flex justify-end">
                  <Button onClick={() => setResetCredentials(null)}>
                    I've Saved the Credentials
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button data-testid="button-create-branch">
              <Plus className="h-4 w-4 mr-2" />
              Add Branch
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Create New Branch</DialogTitle>
              <DialogDescription>
                Add a new branch location for your business
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4">
                {user?.role === 'admin' && (
                  <div className="space-y-2">
                    <Label htmlFor="shop">Shop *</Label>
                    <select
                      id="shop"
                      value={formData.shopId}
                      onChange={(e) => setFormData({ ...formData, shopId: e.target.value })}
                      className="w-full p-2 border rounded-md"
                      required
                      data-testid="select-shop"
                    >
                      <option value="">Select a shop</option>
                      {shops.map((shop: any) => (
                        <option key={shop.id} value={shop.id}>
                          {shop.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                
                {user?.role === 'business_owner' && shops.length > 0 && (
                  <div className="space-y-2">
                    <Label>Your Business</Label>
                    <div className="w-full p-3 border rounded-md bg-blue-50 border-blue-200 text-blue-800">
                      <div className="flex items-center">
                        <svg className="w-4 h-4 mr-2" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M4 4a2 2 0 00-2 2v8a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2H4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1z" clipRule="evenodd" />
                        </svg>
                        <span className="font-medium">{shops[0].name} - {shops[0].city}</span>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      New branch will be added to your business automatically
                    </p>
                  </div>
                )}
                
                <div className="space-y-2">
                  <Label htmlFor="name">Branch Name *</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g., Downtown Branch"
                    required
                    data-testid="input-branch-name"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Brief description of the branch location"
                  data-testid="input-description"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="address">Address *</Label>
                <Input
                  id="address"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder="Street address"
                  required
                  data-testid="input-address"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="city">City *</Label>
                  <Input
                    id="city"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    placeholder="City"
                    required
                    data-testid="input-city"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="country">Country *</Label>
                  <Input
                    id="country"
                    value={formData.country}
                    onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                    required
                    data-testid="input-country"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone Number</Label>
                  <Input
                    id="phone"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="+263 XX XXX XXXX"
                    data-testid="input-phone"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="monthlyTarget">Monthly Target ($) *</Label>
                  <Input
                    id="monthlyTarget"
                    type="number"
                    value={formData.monthlyTarget}
                    onChange={(e) => setFormData({ ...formData, monthlyTarget: e.target.value })}
                    min="100"
                    step="100"
                    required
                    data-testid="input-monthly-target"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsDialogOpen(false)}
                  data-testid="button-cancel"
                >
                  Cancel
                </Button>
                <Button 
                  type="submit" 
                  disabled={createMutation.isPending}
                  data-testid="button-submit"
                >
                  {createMutation.isPending ? "Creating..." : "Create Branch"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex items-center space-x-2">
        <Input
          placeholder="Search branches..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="max-w-sm"
          data-testid="input-search"
        />
        <Badge variant="secondary" data-testid="branches-count">
          {filteredBranches.length} branch{filteredBranches.length !== 1 ? 'es' : ''}
        </Badge>
      </div>

      {filteredBranches.length === 0 ? (
        <Card className="p-8 text-center" data-testid="empty-state">
          <Building2 className="h-12 w-12 mx-auto text-gray-400 mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            {searchTerm ? 'No branches found' : 'No branches yet'}
          </h3>
          <p className="text-gray-500 mb-4">
            {searchTerm 
              ? 'Try adjusting your search terms'
              : 'Create your first branch to expand your business operations'
            }
          </p>
          {!searchTerm && (
            <Button onClick={() => setIsDialogOpen(true)} data-testid="button-create-first-branch">
              <Plus className="h-4 w-4 mr-2" />
              Create First Branch
            </Button>
          )}
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3" data-testid="branches-grid">
          {filteredBranches.map((branch: Branch) => (
            <Card key={branch.id} className="hover:shadow-lg transition-shadow" data-testid={`branch-card-${branch.id}`}>
              <CardHeader>
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <CardTitle className="text-lg" data-testid={`branch-name-${branch.id}`}>
                      {branch.name}
                    </CardTitle>
                    {branch.description && (
                      <CardDescription data-testid={`branch-description-${branch.id}`}>
                        {branch.description}
                      </CardDescription>
                    )}
                  </div>
                  <Badge className={getStatusColor(branch.status)} data-testid={`branch-status-${branch.id}`}>
                    {branch.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center text-sm text-gray-600">
                  <MapPin className="h-4 w-4 mr-2 flex-shrink-0" />
                  <span data-testid={`branch-address-${branch.id}`}>
                    {branch.address}, {branch.city}, {branch.country}
                  </span>
                </div>
                
                {branch.phone && (
                  <div className="flex items-center text-sm text-gray-600">
                    <Phone className="h-4 w-4 mr-2 flex-shrink-0" />
                    <span data-testid={`branch-phone-${branch.id}`}>{branch.phone}</span>
                  </div>
                )}

                <div className="flex items-center text-sm text-gray-600">
                  <Target className="h-4 w-4 mr-2 flex-shrink-0" />
                  <span data-testid={`branch-target-${branch.id}`}>
                    Monthly Target: ${Number(branch.monthlyTarget).toFixed(2)}
                  </span>
                </div>

                <div className="flex items-center text-sm text-gray-600">
                  <Calendar className="h-4 w-4 mr-2 flex-shrink-0" />
                  <span data-testid={`branch-created-${branch.id}`}>
                    Created: {formatDate(branch.createdAt)}
                  </span>
                </div>

                <div className="flex space-x-2 pt-2">
                  <Button 
                    variant="outline" 
                    size="sm" 
                    className="flex-1"
                    onClick={() => window.location.href = `/branch-dashboard?id=${branch.id}`}
                    data-testid={`button-view-branch-${branch.id}`}
                  >
                    <BarChart3 className="h-4 w-4 mr-1" />
                    Dashboard
                  </Button>
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="flex-1 text-blue-600 hover:text-blue-700"
                        data-testid={`button-credentials-branch-${branch.id}`}
                      >
                        <Users className="h-4 w-4 mr-1" />
                        Credentials
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-md">
                      <DialogHeader>
                        <DialogTitle className="text-blue-600">Branch Login Credentials</DialogTitle>
                        <DialogDescription>
                          Use these credentials to login to the mobile POS app for this branch.
                        </DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4">
                        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                          <h4 className="font-medium text-blue-800 mb-3">Branch: {branch.name}</h4>
                          <div className="space-y-3">
                            <div>
                              <label className="text-xs font-medium text-blue-700 uppercase tracking-wide">Username</label>
                              <div className="mt-1 flex items-center justify-between bg-white border border-blue-200 rounded px-3 py-2">
                                <span className="font-mono text-sm text-gray-800 select-all">{(branch as any).managerUsername || 'Not available'}</span>
                                {(branch as any).managerUsername && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => {
                                      navigator.clipboard.writeText((branch as any).managerUsername);
                                      toast({ title: "Username copied to clipboard!" });
                                    }}
                                    className="h-8 w-8 p-0 hover:bg-blue-100"
                                    title="Copy username"
                                  >
                                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                    </svg>
                                  </Button>
                                )}
                              </div>
                            </div>
                            <div>
                              <label className="text-xs font-medium text-red-700 uppercase tracking-wide">Password</label>
                              <div className="mt-1 bg-red-50 border border-red-200 rounded px-3 py-2">
                                <span className="text-sm text-red-700">⚠️ Password not retrievable (stored securely)</span>
                              </div>
                              <div className="mt-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleResetCredentials(branch.id)}
                                  className="text-xs"
                                >
                                  Reset Credentials
                                </Button>
                              </div>
                              <p className="text-xs text-red-600 mt-1">
                                Reset to generate new login credentials for this branch.
                              </p>
                            </div>
                          </div>
                        </div>
                        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                          <div className="flex items-start">
                            <svg className="w-5 h-5 text-amber-600 mr-2 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                            </svg>
                            <div className="text-sm">
                              <p className="text-amber-800 font-medium mb-1">Security Notice:</p>
                              <p className="text-amber-700">
                                Branch passwords are only displayed once during creation for security reasons. 
                                If the password is lost, you'll need to create a new branch manager account.
                              </p>
                            </div>
                          </div>
                        </div>
                        <div className="flex justify-end pt-4">
                          <DialogTrigger asChild>
                            <Button variant="outline">Close</Button>
                          </DialogTrigger>
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    className="flex-1"
                    onClick={() => {
                      setSelectedBranch(branch);
                      setIsEditDialogOpen(true);
                    }}
                    data-testid={`button-edit-branch-${branch.id}`}
                  >
                    <Edit className="h-4 w-4 mr-1" />
                    Edit
                  </Button>
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button 
                        variant="destructive" 
                        size="sm"
                        data-testid={`button-delete-branch-${branch.id}`}
                      >
                        <Trash2 className="h-4 w-4 mr-1" />
                        Delete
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
                            <p><strong>Branch:</strong> {branch.name}</p>
                            <p><strong>Location:</strong> {branch.city}, {branch.country}</p>
                            <p><strong>Status:</strong> {branch.status}</p>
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
                              deleteMutation.mutate(branch.id);
                            }}
                            disabled={deleteMutation.isPending}
                            data-testid={`button-confirm-delete-branch-${branch.id}`}
                          >
                            {deleteMutation.isPending ? "Deleting..." : "Delete Branch"}
                          </Button>
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Branch Credentials Dialog */}
      <Dialog open={!!newBranchCredentials} onOpenChange={() => setNewBranchCredentials(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-green-600">🎉 Branch Created Successfully!</DialogTitle>
            <DialogDescription>
              Save these login credentials for the branch manager. They won't be shown again.
            </DialogDescription>
          </DialogHeader>
          
          {newBranchCredentials && (
            <div className="space-y-4">
              <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                <div className="flex items-center text-yellow-600 mb-2">
                  <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  <span className="font-medium">Important: Save these credentials</span>
                </div>
                <p className="text-sm text-yellow-700">
                  These login details won't be displayed again. Make sure to save them securely.
                </p>
              </div>
              
              <div className="space-y-3">
                <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                  <span className="font-medium text-gray-700">Username:</span>
                  <code className="bg-white px-2 py-1 rounded text-sm font-mono border">{newBranchCredentials.username}</code>
                </div>
                <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                  <span className="font-medium text-gray-700">Password:</span>
                  <code className="bg-white px-2 py-1 rounded text-sm font-mono border">{newBranchCredentials.password}</code>
                </div>
              </div>
              
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-sm text-blue-700">
                  <strong>Next steps:</strong> Share these credentials with your branch manager so they can log in and start managing daily operations.
                </p>
              </div>
              
              <div className="flex justify-end space-x-2 pt-2">
                <Button 
                  onClick={() => {
                    navigator.clipboard.writeText(`Username: ${newBranchCredentials.username}\nPassword: ${newBranchCredentials.password}`);
                    toast({
                      title: "Copied to clipboard",
                      description: "Credentials copied successfully",
                    });
                  }}
                  variant="outline"
                  className="text-sm"
                >
                  📋 Copy Credentials
                </Button>
                <Button onClick={() => setNewBranchCredentials(null)}>
                  Got It
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Branch Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Branch</DialogTitle>
            <DialogDescription>
              Update branch information and settings
            </DialogDescription>
          </DialogHeader>
          {selectedBranch && (
            <form onSubmit={(e) => {
              e.preventDefault();
              const formData = new FormData(e.currentTarget);
              const data = {
                name: formData.get('name') as string,
                description: formData.get('description') as string,
                address: formData.get('address') as string,
                city: formData.get('city') as string,
                country: formData.get('country') as string,
                phone: formData.get('phone') as string,
                monthlyTarget: parseFloat(formData.get('monthlyTarget') as string),
              };
              updateMutation.mutate({ id: selectedBranch.id, data });
            }} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label htmlFor="edit-name" className="text-sm font-medium">
                    Branch Name *
                  </label>
                  <Input
                    id="edit-name"
                    name="name"
                    defaultValue={selectedBranch.name}
                    required
                    data-testid="input-edit-branch-name"
                  />
                </div>
                
                <div className="space-y-2">
                  <label htmlFor="edit-city" className="text-sm font-medium">
                    City *
                  </label>
                  <Input
                    id="edit-city"
                    name="city"
                    defaultValue={selectedBranch.city}
                    required
                    data-testid="input-edit-branch-city"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="edit-address" className="text-sm font-medium">
                  Address *
                </label>
                <Input
                  id="edit-address"
                  name="address"
                  defaultValue={selectedBranch.address}
                  required
                  data-testid="input-edit-branch-address"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label htmlFor="edit-country" className="text-sm font-medium">
                    Country *
                  </label>
                  <Input
                    id="edit-country"
                    name="country"
                    defaultValue={selectedBranch.country}
                    required
                    data-testid="input-edit-branch-country"
                  />
                </div>
                
                <div className="space-y-2">
                  <label htmlFor="edit-phone" className="text-sm font-medium">
                    Phone
                  </label>
                  <Input
                    id="edit-phone"
                    name="phone"
                    type="tel"
                    defaultValue={selectedBranch.phone || ""}
                    data-testid="input-edit-branch-phone"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="edit-monthlyTarget" className="text-sm font-medium">
                  Monthly Target ($) *
                </label>
                <Input
                  id="edit-monthlyTarget"
                  name="monthlyTarget"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={selectedBranch.monthlyTarget}
                  required
                  data-testid="input-edit-branch-target"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="edit-description" className="text-sm font-medium">
                  Description
                </label>
                <textarea
                  id="edit-description"
                  name="description"
                  rows={3}
                  className="w-full px-3 py-2 border border-input rounded-md"
                  defaultValue={selectedBranch.description || ""}
                  data-testid="input-edit-branch-description"
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsEditDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={updateMutation.isPending}
                  data-testid="button-save-branch-changes"
                >
                  {updateMutation.isPending ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
        </div>
      </div>
    </div>
  );
}