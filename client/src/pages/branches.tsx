import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Building2, MapPin, Phone, Target, Users, TrendingUp, Calendar, DollarSign, ShoppingCart, BarChart3, TrendingDown, Search } from "lucide-react";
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
  monthlyTarget: number;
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
    mutationFn: (data: Partial<Branch>) => apiRequest("/api/branches", "POST", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/branches"] });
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
      toast({
        title: "Success",
        description: "Branch created successfully",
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.name.trim() || !formData.address.trim() || !formData.city.trim() || !formData.shopId) {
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

    createMutation.mutate({
      name: formData.name.trim(),
      description: formData.description.trim() || undefined,
      address: formData.address.trim(),
      city: formData.city.trim(),
      country: formData.country.trim(),
      phone: formData.phone.trim() || undefined,
      monthlyTarget,
      shopId: formData.shopId,
      status: 'active'
    });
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
    <div className="container mx-auto p-6 space-y-6" data-testid="branches-page">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight" data-testid="page-title">
            Business Branches
          </h1>
          <p className="text-muted-foreground" data-testid="page-description">
            Manage and monitor all your business branch locations and performance
          </p>
        </div>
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
              <div className="grid grid-cols-2 gap-4">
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
                    Monthly Target: ${branch.monthlyTarget.toFixed(2)}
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
                    data-testid={`button-view-analytics-${branch.id}`}
                    onClick={() => {
                      // TODO: Navigate to branch analytics
                      toast({
                        title: "Coming Soon",
                        description: "Branch analytics view is under development",
                      });
                    }}
                  >
                    <TrendingUp className="h-4 w-4 mr-1" />
                    Analytics
                  </Button>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    className="flex-1"
                    data-testid={`button-manage-staff-${branch.id}`}
                    onClick={() => {
                      // TODO: Navigate to staff management
                      toast({
                        title: "Coming Soon",
                        description: "Staff management is under development",
                      });
                    }}
                  >
                    <Users className="h-4 w-4 mr-1" />
                    Staff
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}