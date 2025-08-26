import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Plus, Package, DollarSign, TrendingUp, TrendingDown, Search, Edit, Trash2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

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
  branchId: string;
}

const productCategories = [
  'Food & Beverages', 'Electronics', 'Clothing', 'Health & Beauty', 
  'Home & Garden', 'Sports & Outdoors', 'Books & Media', 'Other'
];

export default function Products() {
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [formData, setFormData] = useState<ProductFormData>({
    name: "",
    description: "",
    barcode: "",
    category: "Other",
    costPrice: "",
    sellingPrice: "",
    stockQuantity: "0",
    lowStockThreshold: "10",
    branchId: ""
  });

  // Fetch user's shops to get shopId
  const { data: shopsResponse } = useQuery({
    queryKey: ["/api/shops"],
  });

  // Fetch branches if user is shop owner
  const { data: branchesResponse } = useQuery({
    queryKey: ["/api/branches"],
    enabled: user?.role === 'shop_owner'
  });

  const shops = (shopsResponse as any)?.shops || [];
  const branches = branchesResponse || [];
  const shopId = user?.role === 'shop_owner' && shops.length > 0 ? shops[0].id : '';

  // Fetch products
  const { data: products = [], isLoading: productsLoading } = useQuery({
    queryKey: ["/api/products"],
    enabled: ['business_owner', 'branch_manager', 'cashier'].includes(user?.role || '')
  });

  const totalProducts = products.length;
  const totalValue = products.reduce((sum: number, product: Product) => 
    sum + (Number(product.sellingPrice) * product.stockQuantity), 0);
  const lowStockCount = products.filter((product: Product) => 
    product.stockQuantity <= product.lowStockThreshold).length;

  // Create product mutation
  const createMutation = useMutation({
    mutationFn: (product: any) => apiRequest("POST", "/api/products", product).then(res => res.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      setIsDialogOpen(false);
      setFormData({
        name: "",
        description: "",
        barcode: "",
        category: "Other",
        costPrice: "",
        sellingPrice: "",
        stockQuantity: "0",
        lowStockThreshold: "10",
        branchId: ""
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
  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/products/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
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

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.name.trim() || !formData.sellingPrice.trim()) {
      toast({
        title: "Error",
        description: "Please fill in required fields",
        variant: "destructive",
      });
      return;
    }

    const sellingPrice = parseFloat(formData.sellingPrice);
    const costPrice = formData.costPrice ? parseFloat(formData.costPrice) : undefined;
    const stockQuantity = parseInt(formData.stockQuantity);
    const lowStockThreshold = parseInt(formData.lowStockThreshold);

    if (isNaN(sellingPrice) || sellingPrice <= 0) {
      toast({
        title: "Error",
        description: "Please enter a valid selling price",
        variant: "destructive",
      });
      return;
    }

    if (costPrice !== undefined && (isNaN(costPrice) || costPrice < 0)) {
      toast({
        title: "Error",
        description: "Please enter a valid cost price",
        variant: "destructive",
      });
      return;
    }

    if (isNaN(stockQuantity) || stockQuantity < 0) {
      toast({
        title: "Error",
        description: "Please enter a valid stock quantity",
        variant: "destructive",
      });
      return;
    }

    createMutation.mutate({
      ...formData,
      shopId,
      costPrice,
      sellingPrice,
      stockQuantity,
      lowStockThreshold,
      branchId: formData.branchId || null
    });
  };

  const filteredProducts = products.filter((product: Product) =>
    (product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
     (product.category && product.category.toLowerCase().includes(searchTerm.toLowerCase()))) &&
    (selectedCategory === "" || product.category === selectedCategory)
  );

  if (!shopId) {
    return (
      <div className="p-6">
        <div className="text-center">
          <h2 className="text-2xl font-bold">No Shop Access</h2>
          <p className="text-muted-foreground">You need to have a shop to manage products.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen overflow-hidden flex flex-col">
      {/* Header */}
      <div className="p-6 border-b bg-background">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Products</h1>
            <p className="text-muted-foreground">Manage your product inventory with buying and selling prices</p>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button className="w-full sm:w-auto" data-testid="button-add-product">
                <Plus className="w-4 h-4 mr-2" />
                Add Product
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md mx-auto">
              <DialogHeader>
                <DialogTitle>Add New Product</DialogTitle>
                <DialogDescription>
                  Add a product with buying and selling prices for profit tracking
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Product Name *</Label>
                  <Input
                    id="name"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="Enter product name"
                    required
                    data-testid="input-name"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="costPrice">Cost Price</Label>
                    <Input
                      id="costPrice"
                      name="costPrice"
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.costPrice}
                      onChange={handleChange}
                      placeholder="0.00"
                      data-testid="input-cost-price"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="sellingPrice">Selling Price *</Label>
                    <Input
                      id="sellingPrice"
                      name="sellingPrice"
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.sellingPrice}
                      onChange={handleChange}
                      placeholder="0.00"
                      required
                      data-testid="input-selling-price"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="category">Category</Label>
                  <select
                    id="category"
                    name="category"
                    value={formData.category}
                    onChange={handleChange}
                    className="w-full p-2 border rounded-md"
                    data-testid="select-category"
                  >
                    {productCategories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="stockQuantity">Stock Quantity</Label>
                    <Input
                      id="stockQuantity"
                      name="stockQuantity"
                      type="number"
                      min="0"
                      value={formData.stockQuantity}
                      onChange={handleChange}
                      data-testid="input-stock-quantity"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lowStockThreshold">Low Stock Alert</Label>
                    <Input
                      id="lowStockThreshold"
                      name="lowStockThreshold"
                      type="number"
                      min="0"
                      value={formData.lowStockThreshold}
                      onChange={handleChange}
                      data-testid="input-low-stock-threshold"
                    />
                  </div>
                </div>
                {branches.length > 0 && (
                  <div className="space-y-2">
                    <Label htmlFor="branchId">Branch</Label>
                    <select
                      id="branchId"
                      name="branchId"
                      value={formData.branchId}
                      onChange={handleChange}
                      className="w-full p-2 border rounded-md"
                      data-testid="select-branch"
                    >
                      <option value="">All Branches</option>
                      {branches.map((branch: any) => (
                        <option key={branch.id} value={branch.id}>
                          {branch.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="description">Description</Label>
                  <textarea
                    id="description"
                    name="description"
                    value={formData.description}
                    onChange={handleChange}
                    placeholder="Product description..."
                    className="w-full p-2 border rounded-md h-20 resize-none"
                    data-testid="textarea-description"
                  />
                </div>
                <div className="flex gap-2 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsDialogOpen(false)}
                    className="flex-1"
                    data-testid="button-cancel"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={createMutation.isPending}
                    className="flex-1"
                    data-testid="button-submit"
                  >
                    {createMutation.isPending ? "Adding..." : "Add Product"}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-6">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center space-x-2">
                <Package className="w-8 h-8 text-blue-600" />
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Total Products</p>
                  <p className="text-2xl font-bold">{totalProducts}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center space-x-2">
                <DollarSign className="w-8 h-8 text-green-600" />
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Inventory Value</p>
                  <p className="text-2xl font-bold">${totalValue.toFixed(2)}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center space-x-2">
                <AlertTriangle className="w-8 h-8 text-yellow-600" />
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Low Stock Items</p>
                  <p className="text-2xl font-bold">{lowStockCount}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center space-x-2">
                <TrendingUp className="w-8 h-8 text-purple-600" />
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Active Products</p>
                  <p className="text-2xl font-bold">{products.filter((p: Product) => p.isActive).length}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-4 mt-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search products..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
              data-testid="input-search"
            />
          </div>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 border rounded-md"
            data-testid="select-filter-category"
          >
            <option value="">All Categories</option>
            {productCategories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-6">
        {productsLoading ? (
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-16 bg-muted rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="text-center py-12">
            <Package className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">No products found</h3>
            <p className="text-muted-foreground mb-4">Start building your product catalog</p>
            <Button onClick={() => setIsDialogOpen(true)} data-testid="button-add-first-product">
              <Plus className="w-4 h-4 mr-2" />
              Add Your First Product
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredProducts.map((product: Product) => {
              const isLowStock = product.stockQuantity <= product.lowStockThreshold;
              const profitMargin = product.costPrice 
                ? ((Number(product.sellingPrice) - Number(product.costPrice)) / Number(product.sellingPrice)) * 100
                : null;

              return (
                <Card key={product.id} className={`${isLowStock ? 'border-yellow-500' : ''}`}>
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <CardTitle className="text-lg truncate" data-testid={`text-name-${product.id}`}>
                          {product.name}
                        </CardTitle>
                        {product.category && (
                          <CardDescription>{product.category}</CardDescription>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => deleteMutation.mutate(product.id)}
                        disabled={deleteMutation.isPending}
                        data-testid={`button-delete-${product.id}`}
                      >
                        <Trash2 className="w-4 h-4 text-red-600" />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        {product.costPrice && (
                          <div>
                            <p className="text-muted-foreground">Cost Price</p>
                            <p className="font-medium">${Number(product.costPrice).toFixed(2)}</p>
                          </div>
                        )}
                        <div>
                          <p className="text-muted-foreground">Selling Price</p>
                          <p className="font-medium">${Number(product.sellingPrice).toFixed(2)}</p>
                        </div>
                      </div>
                      
                      {profitMargin !== null && (
                        <div className="flex items-center space-x-2">
                          {profitMargin > 0 ? (
                            <TrendingUp className="w-4 h-4 text-green-600" />
                          ) : (
                            <TrendingDown className="w-4 h-4 text-red-600" />
                          )}
                          <span className={`font-medium ${profitMargin > 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {profitMargin.toFixed(1)}% margin
                          </span>
                        </div>
                      )}
                      
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm text-muted-foreground">Stock</p>
                          <p className={`font-medium ${isLowStock ? 'text-yellow-600' : ''}`}>
                            {product.stockQuantity} units
                          </p>
                        </div>
                        {isLowStock && (
                          <Badge variant="outline" className="text-yellow-600 border-yellow-600">
                            Low Stock
                          </Badge>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}