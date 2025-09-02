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
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { 
  Settings,
  Plus,
  Edit,
  Save,
  X,
  TrendingUp,
  Shield,
  AlertTriangle,
  CheckCircle
} from "lucide-react";

interface CohortPolicy {
  id: string;
  cohort: 'A' | 'B' | 'C' | 'D';
  name: string;
  description: string;
  minRiskScore: string;
  maxRiskScore: string;
  approvalRate: string;
  maxLoanMultiplier: string;
  maxAbsoluteLoanLimit: string;
  interestRateMin: string;
  interestRateMax: string;
  termDaysMin: number;
  termDaysMax: number;
  requiredKycLevel: 'basic' | 'intermediate' | 'advanced';
  minBusinessTenure: number;
  requiresCollateral: boolean;
  autoApprovalEnabled: boolean;
  isActive: boolean;
}

const cohortColors = {
  'A': 'bg-green-100 text-green-800 border-green-200',
  'B': 'bg-blue-100 text-blue-800 border-blue-200',
  'C': 'bg-yellow-100 text-yellow-800 border-yellow-200',
  'D': 'bg-red-100 text-red-800 border-red-200'
};

const cohortIcons = {
  'A': CheckCircle,
  'B': TrendingUp,
  'C': Shield,
  'D': AlertTriangle
};

export default function CohortManagement() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [editingPolicy, setEditingPolicy] = useState<CohortPolicy | null>(null);
  const [showEditDialog, setShowEditDialog] = useState(false);

  const { data: cohortPolicies, isLoading } = useQuery({
    queryKey: ['/api/cohort-policies'],
    queryFn: async () => {
      const response = await fetch('/api/cohort-policies', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch cohort policies');
      return response.json();
    }
  });

  const updatePolicyMutation = useMutation({
    mutationFn: async (policy: Partial<CohortPolicy> & { id: string }) => {
      const response = await fetch(`/api/cohort-policies/${policy.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        },
        body: JSON.stringify(policy)
      });
      if (!response.ok) throw new Error('Failed to update policy');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/cohort-policies'] });
      setShowEditDialog(false);
      setEditingPolicy(null);
      toast({
        title: "Policy Updated",
        description: "Cohort policy has been successfully updated"
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update cohort policy",
        variant: "destructive"
      });
    }
  });

  if (!user || user.role !== 'admin') {
    return <div>Access denied</div>;
  }

  const handleEditPolicy = (policy: CohortPolicy) => {
    setEditingPolicy(policy);
    setShowEditDialog(true);
  };

  const handleSavePolicy = () => {
    if (!editingPolicy) return;
    updatePolicyMutation.mutate(editingPolicy);
  };

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      
      <main className="flex-1 overflow-y-auto">
        <Header
          title="Risk Cohort Management"
          description="Configure lending policies for each risk cohort (A-D)"
        />
        
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {/* Overview Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            {isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <Card key={i} className="animate-pulse">
                  <CardContent className="p-6">
                    <div className="h-20 bg-gray-200 rounded"></div>
                  </CardContent>
                </Card>
              ))
            ) : (
              cohortPolicies?.map((policy: CohortPolicy) => {
                const IconComponent = cohortIcons[policy.cohort];
                return (
                  <Card key={policy.id} className={`border-2 ${cohortColors[policy.cohort]}`}>
                    <CardContent className="p-6">
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center space-x-2">
                          <IconComponent className="w-6 h-6" />
                          <span className="text-xl font-bold">Cohort {policy.cohort}</span>
                        </div>
                        <Badge variant="outline" className="font-semibold">
                          {policy.name}
                        </Badge>
                      </div>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span>Risk Score:</span>
                          <span className="font-medium">{policy.minRiskScore}-{policy.maxRiskScore}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Approval Rate:</span>
                          <span className="font-medium">{(Number(policy.approvalRate) * 100).toFixed(0)}%</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Max Multiplier:</span>
                          <span className="font-medium">{policy.maxLoanMultiplier}x</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Interest Range:</span>
                          <span className="font-medium">{(Number(policy.interestRateMin) * 100).toFixed(1)}%-{(Number(policy.interestRateMax) * 100).toFixed(1)}%</span>
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full mt-4"
                        onClick={() => handleEditPolicy(policy)}
                      >
                        <Edit className="w-4 h-4 mr-2" />
                        Configure
                      </Button>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>

          {/* Detailed Policies Table */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Settings className="w-5 h-5 mr-2" />
                Cohort Policy Details
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-4">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-16 bg-gray-100 rounded animate-pulse"></div>
                  ))}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left p-4 font-medium">Cohort</th>
                        <th className="text-left p-4 font-medium">Risk Score Range</th>
                        <th className="text-left p-4 font-medium">Max Loan Amount</th>
                        <th className="text-left p-4 font-medium">Interest Rate</th>
                        <th className="text-left p-4 font-medium">Term</th>
                        <th className="text-left p-4 font-medium">Auto Approval</th>
                        <th className="text-left p-4 font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cohortPolicies?.map((policy: CohortPolicy) => (
                        <tr key={policy.id} className="border-b hover:bg-gray-50">
                          <td className="p-4">
                            <div className="flex items-center space-x-2">
                              <Badge className={cohortColors[policy.cohort]}>
                                {policy.cohort}
                              </Badge>
                              <span className="font-medium">{policy.name}</span>
                            </div>
                          </td>
                          <td className="p-4">
                            {policy.minRiskScore}-{policy.maxRiskScore}
                          </td>
                          <td className="p-4">
                            <div className="text-sm">
                              <div>{policy.maxLoanMultiplier}x revenue</div>
                              <div className="text-muted-foreground">Max: ${Number(policy.maxAbsoluteLoanLimit).toLocaleString()}</div>
                            </div>
                          </td>
                          <td className="p-4">
                            {(Number(policy.interestRateMin) * 100).toFixed(1)}% - {(Number(policy.interestRateMax) * 100).toFixed(1)}%
                          </td>
                          <td className="p-4">
                            {policy.termDaysMin}-{policy.termDaysMax} days
                          </td>
                          <td className="p-4">
                            <Badge variant={policy.autoApprovalEnabled ? "default" : "secondary"}>
                              {policy.autoApprovalEnabled ? "Enabled" : "Manual"}
                            </Badge>
                          </td>
                          <td className="p-4">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleEditPolicy(policy)}
                            >
                              <Edit className="w-4 h-4" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>

      {/* Edit Policy Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Configure Cohort {editingPolicy?.cohort} - {editingPolicy?.name}
            </DialogTitle>
          </DialogHeader>
          
          {editingPolicy && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Basic Information */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Basic Information</h3>
                
                <div>
                  <Label htmlFor="name">Policy Name</Label>
                  <Input
                    id="name"
                    value={editingPolicy.name}
                    onChange={(e) => setEditingPolicy({...editingPolicy, name: e.target.value})}
                  />
                </div>
                
                <div>
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    value={editingPolicy.description}
                    onChange={(e) => setEditingPolicy({...editingPolicy, description: e.target.value})}
                    rows={3}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="minRiskScore">Min Risk Score</Label>
                    <Input
                      id="minRiskScore"
                      type="number"
                      step="0.01"
                      value={editingPolicy.minRiskScore}
                      onChange={(e) => setEditingPolicy({...editingPolicy, minRiskScore: e.target.value})}
                    />
                  </div>
                  <div>
                    <Label htmlFor="maxRiskScore">Max Risk Score</Label>
                    <Input
                      id="maxRiskScore"
                      type="number"
                      step="0.01"
                      value={editingPolicy.maxRiskScore}
                      onChange={(e) => setEditingPolicy({...editingPolicy, maxRiskScore: e.target.value})}
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="approvalRate">Approval Rate (%)</Label>
                  <Input
                    id="approvalRate"
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={(Number(editingPolicy.approvalRate) * 100).toString()}
                    onChange={(e) => setEditingPolicy({...editingPolicy, approvalRate: (Number(e.target.value) / 100).toString()})}
                  />
                </div>
              </div>

              {/* Loan Terms */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Loan Terms</h3>
                
                <div>
                  <Label htmlFor="maxLoanMultiplier">Max Loan Multiplier (x revenue)</Label>
                  <Input
                    id="maxLoanMultiplier"
                    type="number"
                    step="0.1"
                    value={editingPolicy.maxLoanMultiplier}
                    onChange={(e) => setEditingPolicy({...editingPolicy, maxLoanMultiplier: e.target.value})}
                  />
                </div>

                <div>
                  <Label htmlFor="maxAbsoluteLoanLimit">Max Absolute Loan Limit ($)</Label>
                  <Input
                    id="maxAbsoluteLoanLimit"
                    type="number"
                    value={editingPolicy.maxAbsoluteLoanLimit}
                    onChange={(e) => setEditingPolicy({...editingPolicy, maxAbsoluteLoanLimit: e.target.value})}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="interestRateMin">Min Interest Rate (%)</Label>
                    <Input
                      id="interestRateMin"
                      type="number"
                      step="0.01"
                      value={(Number(editingPolicy.interestRateMin) * 100).toString()}
                      onChange={(e) => setEditingPolicy({...editingPolicy, interestRateMin: (Number(e.target.value) / 100).toString()})}
                    />
                  </div>
                  <div>
                    <Label htmlFor="interestRateMax">Max Interest Rate (%)</Label>
                    <Input
                      id="interestRateMax"
                      type="number"
                      step="0.01"
                      value={(Number(editingPolicy.interestRateMax) * 100).toString()}
                      onChange={(e) => setEditingPolicy({...editingPolicy, interestRateMax: (Number(e.target.value) / 100).toString()})}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="termDaysMin">Min Term (days)</Label>
                    <Input
                      id="termDaysMin"
                      type="number"
                      value={editingPolicy.termDaysMin}
                      onChange={(e) => setEditingPolicy({...editingPolicy, termDaysMin: Number(e.target.value)})}
                    />
                  </div>
                  <div>
                    <Label htmlFor="termDaysMax">Max Term (days)</Label>
                    <Input
                      id="termDaysMax"
                      type="number"
                      value={editingPolicy.termDaysMax}
                      onChange={(e) => setEditingPolicy({...editingPolicy, termDaysMax: Number(e.target.value)})}
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="minBusinessTenure">Min Business Tenure (months)</Label>
                  <Input
                    id="minBusinessTenure"
                    type="number"
                    value={editingPolicy.minBusinessTenure}
                    onChange={(e) => setEditingPolicy({...editingPolicy, minBusinessTenure: Number(e.target.value)})}
                  />
                </div>

                <div className="flex items-center space-x-2">
                  <Switch
                    id="autoApprovalEnabled"
                    checked={editingPolicy.autoApprovalEnabled}
                    onCheckedChange={(checked) => setEditingPolicy({...editingPolicy, autoApprovalEnabled: checked})}
                  />
                  <Label htmlFor="autoApprovalEnabled">Enable Auto-Approval</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Switch
                    id="requiresCollateral"
                    checked={editingPolicy.requiresCollateral}
                    onCheckedChange={(checked) => setEditingPolicy({...editingPolicy, requiresCollateral: checked})}
                  />
                  <Label htmlFor="requiresCollateral">Requires Collateral</Label>
                </div>
              </div>
            </div>
          )}
          
          <div className="flex justify-end space-x-3 mt-6">
            <Button 
              variant="outline" 
              onClick={() => setShowEditDialog(false)}
            >
              <X className="w-4 h-4 mr-2" />
              Cancel
            </Button>
            <Button 
              onClick={handleSavePolicy}
              disabled={updatePolicyMutation.isPending}
            >
              <Save className="w-4 h-4 mr-2" />
              {updatePolicyMutation.isPending ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}