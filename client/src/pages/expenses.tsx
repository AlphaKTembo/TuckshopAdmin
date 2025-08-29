import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { Plus, Calendar, DollarSign, TrendingDown, Receipt, Edit, Trash2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface Expense {
  id: string;
  shopId: string;
  branchId?: string;
  category: string;
  description: string;
  amount: string;
  date: string;
  receipt?: string;
  notes?: string;
  createdBy?: string;
  createdAt: string;
}

interface ExpenseFormData {
  category: string;
  description: string;
  amount: string;
  date: string;
  receipt: string;
  notes: string;
  branchId: string;
}

const expenseCategories = [
  'rent', 'utilities', 'inventory', 'salaries', 'marketing', 
  'maintenance', 'transport', 'supplies', 'other'
];

const categoryColors: Record<string, string> = {
  rent: 'bg-red-100 text-red-800',
  utilities: 'bg-blue-100 text-blue-800',
  inventory: 'bg-green-100 text-green-800',
  salaries: 'bg-purple-100 text-purple-800',
  marketing: 'bg-orange-100 text-orange-800',
  maintenance: 'bg-yellow-100 text-yellow-800',
  transport: 'bg-indigo-100 text-indigo-800',
  supplies: 'bg-pink-100 text-pink-800',
  other: 'bg-gray-100 text-gray-800'
};

export default function Expenses() {
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [formData, setFormData] = useState<ExpenseFormData>({
    category: "other",
    description: "",
    amount: "",
    date: new Date().toISOString().split('T')[0],
    receipt: "",
    notes: "",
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

  // Fetch expenses
  const { data: expensesData, isLoading: expensesLoading } = useQuery({
    queryKey: ["/api/expenses"],
    enabled: ['business_owner', 'branch_manager', 'cashier'].includes(user?.role || '')
  });

  const expenses = (expensesData as any)?.expenses || [];
  const totalExpenses = expenses.reduce((sum: number, expense: Expense) => sum + Number(expense.amount), 0);

  // Create expense mutation
  const createMutation = useMutation({
    mutationFn: (expense: any) => apiRequest("POST", "/api/expenses", expense).then(res => res.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/expenses"] });
      setIsDialogOpen(false);
      setFormData({
        category: "other",
        description: "",
        amount: "",
        date: new Date().toISOString().split('T')[0],
        receipt: "",
        notes: "",
        branchId: ""
      });
      toast({
        title: "Success",
        description: "Expense created successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create expense",
        variant: "destructive",
      });
    },
  });

  // Delete expense mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/expenses/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/expenses"] });
      toast({
        title: "Success",
        description: "Expense deleted successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete expense",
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
    
    if (!formData.description.trim() || !formData.amount.trim()) {
      toast({
        title: "Error",
        description: "Please fill in required fields",
        variant: "destructive",
      });
      return;
    }

    const amount = parseFloat(formData.amount);
    if (isNaN(amount) || amount <= 0) {
      toast({
        title: "Error",
        description: "Please enter a valid amount",
        variant: "destructive",
      });
      return;
    }

    createMutation.mutate({
      ...formData,
      shopId,
      amount: amount,
      branchId: formData.branchId || null
    });
  };

  const filteredExpenses = expenses.filter((expense: Expense) =>
    expense.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
    expense.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const groupedExpenses = expenseCategories.reduce((acc, category) => {
    const categoryExpenses = filteredExpenses.filter((expense: Expense) => expense.category === category);
    const total = categoryExpenses.reduce((sum: number, expense: Expense) => sum + Number(expense.amount), 0);
    acc[category] = { expenses: categoryExpenses, total };
    return acc;
  }, {} as Record<string, { expenses: Expense[], total: number }>);

  if (!shopId) {
    return (
      <div className="p-6">
        <div className="text-center">
          <h2 className="text-2xl font-bold">No Shop Access</h2>
          <p className="text-muted-foreground">You need to have a shop to manage expenses.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen overflow-y-auto flex flex-col">
      {/* Header */}
      <div className="p-6 border-b bg-background">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Expenses</h1>
            <p className="text-muted-foreground">Track and manage your business expenses</p>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button className="w-full sm:w-auto" data-testid="button-add-expense">
                <Plus className="w-4 h-4 mr-2" />
                Add Expense
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md mx-auto">
              <DialogHeader>
                <DialogTitle>Add New Expense</DialogTitle>
                <DialogDescription>
                  Record a business expense to track your spending
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="category">Category *</Label>
                    <select
                      id="category"
                      name="category"
                      value={formData.category}
                      onChange={handleChange}
                      className="w-full p-2 border rounded-md"
                      required
                      data-testid="select-category"
                    >
                      {expenseCategories.map((category) => (
                        <option key={category} value={category}>
                          {category.charAt(0).toUpperCase() + category.slice(1)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="amount">Amount *</Label>
                    <Input
                      id="amount"
                      name="amount"
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.amount}
                      onChange={handleChange}
                      placeholder="0.00"
                      required
                      data-testid="input-amount"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="description">Description *</Label>
                  <Input
                    id="description"
                    name="description"
                    value={formData.description}
                    onChange={handleChange}
                    placeholder="What was this expense for?"
                    required
                    data-testid="input-description"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="date">Date</Label>
                    <Input
                      id="date"
                      name="date"
                      type="date"
                      value={formData.date}
                      onChange={handleChange}
                      data-testid="input-date"
                    />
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
                </div>
                <div className="space-y-2">
                  <Label htmlFor="notes">Notes</Label>
                  <textarea
                    id="notes"
                    name="notes"
                    value={formData.notes}
                    onChange={handleChange}
                    placeholder="Additional notes..."
                    className="w-full p-2 border rounded-md h-20 resize-none"
                    data-testid="textarea-notes"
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
                    {createMutation.isPending ? "Adding..." : "Add Expense"}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center space-x-2">
                <DollarSign className="w-8 h-8 text-red-600" />
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Total Expenses</p>
                  <p className="text-2xl font-bold">${totalExpenses.toFixed(2)}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center space-x-2">
                <Receipt className="w-8 h-8 text-blue-600" />
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Total Entries</p>
                  <p className="text-2xl font-bold">{expenses.length}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center space-x-2">
                <Calendar className="w-8 h-8 text-green-600" />
                <div>
                  <p className="text-sm font-medium text-muted-foreground">This Month</p>
                  <p className="text-2xl font-bold">
                    ${expenses.filter((e: Expense) => 
                      new Date(e.date).getMonth() === new Date().getMonth()
                    ).reduce((sum: number, e: Expense) => sum + Number(e.amount), 0).toFixed(2)}
                  </p>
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
              placeholder="Search expenses..."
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
            {expenseCategories.map((category) => (
              <option key={category} value={category}>
                {category.charAt(0).toUpperCase() + category.slice(1)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-6">
        {expensesLoading ? (
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-16 bg-muted rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filteredExpenses.length === 0 ? (
          <div className="text-center py-12">
            <TrendingDown className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">No expenses found</h3>
            <p className="text-muted-foreground mb-4">Start tracking your business expenses</p>
            <Button onClick={() => setIsDialogOpen(true)} data-testid="button-add-first-expense">
              <Plus className="w-4 h-4 mr-2" />
              Add Your First Expense
            </Button>
          </div>
        ) : (
          <div className="space-y-6">
            {expenseCategories.map((category) => {
              const categoryData = groupedExpenses[category];
              if (!categoryData || categoryData.expenses.length === 0) return null;

              return (
                <Card key={category}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <Badge className={categoryColors[category]}>
                          {category.charAt(0).toUpperCase() + category.slice(1)}
                        </Badge>
                        <span className="text-sm text-muted-foreground">
                          {categoryData.expenses.length} entries
                        </span>
                      </div>
                      <span className="font-semibold">${categoryData.total.toFixed(2)}</span>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="space-y-3">
                      {categoryData.expenses.map((expense: Expense) => (
                        <div key={expense.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                          <div className="flex-1 min-w-0">
                            <p className="font-medium truncate" data-testid={`text-description-${expense.id}`}>
                              {expense.description}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {new Date(expense.date).toLocaleDateString()}
                              {expense.notes && ` • ${expense.notes}`}
                            </p>
                          </div>
                          <div className="flex items-center space-x-2 ml-4">
                            <span className="font-semibold" data-testid={`text-amount-${expense.id}`}>
                              ${Number(expense.amount).toFixed(2)}
                            </span>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => deleteMutation.mutate(expense.id)}
                              disabled={deleteMutation.isPending}
                              data-testid={`button-delete-${expense.id}`}
                            >
                              <Trash2 className="w-4 h-4 text-red-600" />
                            </Button>
                          </div>
                        </div>
                      ))}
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