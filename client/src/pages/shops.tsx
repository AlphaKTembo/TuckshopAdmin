import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Sidebar } from "@/components/layout/sidebar";
import { Header } from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ShopForm } from "@/components/shops/shop-form";
import { useToast } from "@/hooks/use-toast";
import { 
  Store, 
  MapPin, 
  Phone, 
  DollarSign, 
  Users,
  Edit,
  Eye,
  AlertCircle,
  CheckCircle
} from "lucide-react";

interface Shop {
  id: string;
  name: string;
  description?: string;
  address: string;
  city: string;
  country: string;
  phone?: string;
  status: 'pending_kyc' | 'active' | 'suspended' | 'inactive';
  totalSales: string;
  creditLimit: string;
  currentDebt: string;
  createdAt: string;
  ownerId: string;
}

const statusColors = {
  'pending_kyc': 'bg-accent/10 text-accent',
  'active': 'bg-secondary/10 text-secondary',
  'suspended': 'bg-destructive/10 text-destructive',
  'inactive': 'bg-muted/10 text-muted-foreground'
};

const statusLabels = {
  'pending_kyc': 'Pending KYC',
  'active': 'Active',
  'suspended': 'Suspended',
  'inactive': 'Inactive'
};

export default function Shops() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedShop, setSelectedShop] = useState<Shop | null>(null);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);

  const { data: shopsData, isLoading } = useQuery({
    queryKey: ['/api/shops'],
    queryFn: async () => {
      const response = await fetch('/api/shops', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch shops');
      return response.json();
    }
  });

  const updateShopMutation = useMutation({
    mutationFn: async ({ shopId, updates }: { shopId: string; updates: Partial<Shop> }) => {
      const response = await fetch(`/api/shops/${shopId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        },
        body: JSON.stringify(updates)
      });
      if (!response.ok) throw new Error('Failed to update shop');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/shops'] });
      toast({
        title: "Success",
        description: "Shop updated successfully"
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update shop",
        variant: "destructive"
      });
    }
  });

  const handleStatusChange = (shop: Shop, newStatus: Shop['status']) => {
    updateShopMutation.mutate({
      shopId: shop.id,
      updates: { status: newStatus }
    });
  };

  const handleCreateSuccess = () => {
    setShowCreateDialog(false);
    queryClient.invalidateQueries({ queryKey: ['/api/shops'] });
    toast({
      title: "Success",
      description: "Shop created successfully"
    });
  };

  const handleEditSuccess = () => {
    setShowEditDialog(false);
    setSelectedShop(null);
    queryClient.invalidateQueries({ queryKey: ['/api/shops'] });
    toast({
      title: "Success",
      description: "Shop updated successfully"
    });
  };

  if (!user) {
    return <div>Loading...</div>;
  }

  const shops = shopsData?.shops || [];
  const totalShops = shopsData?.total || 0;

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      
      <main className="flex-1 overflow-y-auto h-screen">
        <Header
          title="Shop Management"
          description={`Manage ${totalShops} registered shops and their KYC status`}
          actionButton={{
            label: "Add New Shop",
            onClick: () => setShowCreateDialog(true)
          }}
        />
        
        <div className="flex-1 overflow-y-auto p-6 max-h-[calc(100vh-4rem)] pb-16">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center space-x-2">
                  <Store className="w-5 h-5 text-primary" />
                  <span className="text-sm font-medium text-muted-foreground">Total Shops</span>
                </div>
                <p className="text-2xl font-bold text-foreground mt-2" data-testid="total-shops">
                  {totalShops}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center space-x-2">
                  <CheckCircle className="w-5 h-5 text-secondary" />
                  <span className="text-sm font-medium text-muted-foreground">Active</span>
                </div>
                <p className="text-2xl font-bold text-secondary mt-2" data-testid="active-shops">
                  {shops.filter((s: Shop) => s.status === 'active').length}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center space-x-2">
                  <AlertCircle className="w-5 h-5 text-accent" />
                  <span className="text-sm font-medium text-muted-foreground">Pending KYC</span>
                </div>
                <p className="text-2xl font-bold text-accent mt-2" data-testid="pending-kyc-shops">
                  {shops.filter((s: Shop) => s.status === 'pending_kyc').length}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center space-x-2">
                  <DollarSign className="w-5 h-5 text-primary" />
                  <span className="text-sm font-medium text-muted-foreground">Total Sales</span>
                </div>
                <p className="text-2xl font-bold text-foreground mt-2" data-testid="total-sales">
                  ${shops.reduce((sum: number, shop: Shop) => sum + Number(shop.totalSales || 0), 0).toFixed(2)}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Shops Grid */}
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
          ) : shops.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Store className="w-16 h-16 text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold text-foreground mb-2">No Shops Found</h3>
                <p className="text-muted-foreground text-center mb-4">
                  Get started by registering your first shop on the platform.
                </p>
                <Button onClick={() => setShowCreateDialog(true)} data-testid="button-create-first-shop">
                  Add Your First Shop
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {shops.map((shop: Shop) => (
                <Card key={shop.id} className="hover:shadow-md transition-shadow">
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-lg" data-testid={`shop-name-${shop.id}`}>
                          {shop.name}
                        </CardTitle>
                        <div className="flex items-center text-sm text-muted-foreground mt-1">
                          <MapPin className="w-4 h-4 mr-1" />
                          {shop.city}, {shop.country}
                        </div>
                      </div>
                      <Badge 
                        className={statusColors[shop.status]}
                        data-testid={`shop-status-${shop.id}`}
                      >
                        {statusLabels[shop.status]}
                      </Badge>
                    </div>
                  </CardHeader>
                  
                  <CardContent>
                    <div className="space-y-3">
                      {shop.phone && (
                        <div className="flex items-center text-sm">
                          <Phone className="w-4 h-4 mr-2 text-muted-foreground" />
                          {shop.phone}
                        </div>
                      )}
                      
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <span className="text-muted-foreground">Sales:</span>
                          <p className="font-semibold">${Number(shop.totalSales || 0).toFixed(2)}</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Credit:</span>
                          <p className="font-semibold">${Number(shop.creditLimit || 0).toFixed(2)}</p>
                        </div>
                      </div>

                      <div className="flex space-x-2 mt-4">
                        <Button 
                          size="sm" 
                          variant="outline"
                          onClick={() => setSelectedShop(shop)}
                          data-testid={`button-view-shop-${shop.id}`}
                        >
                          <Eye className="w-4 h-4 mr-1" />
                          View
                        </Button>
                        <Button 
                          size="sm" 
                          variant="outline"
                          onClick={() => {
                            setSelectedShop(shop);
                            setShowEditDialog(true);
                          }}
                          data-testid={`button-edit-shop-${shop.id}`}
                        >
                          <Edit className="w-4 h-4 mr-1" />
                          Edit
                        </Button>
                        
                        {user.role === 'admin' && shop.status === 'pending_kyc' && (
                          <Button 
                            size="sm" 
                            onClick={() => handleStatusChange(shop, 'active')}
                            disabled={updateShopMutation.isPending}
                            data-testid={`button-approve-shop-${shop.id}`}
                          >
                            Approve
                          </Button>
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

      {/* Create Shop Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Register New Shop</DialogTitle>
          </DialogHeader>
          <ShopForm onSuccess={handleCreateSuccess} />
        </DialogContent>
      </Dialog>

      {/* Edit Shop Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Shop</DialogTitle>
          </DialogHeader>
          {selectedShop && (
            <ShopForm 
              shop={selectedShop} 
              onSuccess={handleEditSuccess} 
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
