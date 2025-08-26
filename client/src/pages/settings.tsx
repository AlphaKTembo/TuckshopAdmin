import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useToast } from "@/hooks/use-toast";
import { Settings as SettingsIcon, Save, Shield, DollarSign, Bell, Database } from "lucide-react";
import { Sidebar } from "@/components/layout/sidebar";

interface SystemSettings {
  id: string;
  defaultCommissionRate: string;
  maxLoanAmount: string;
  minLoanAmount: string;
  defaultInterestRate: string;
  maxLoanTerm: number;
  minLoanTerm: number;
  autoApprovalThreshold: string;
  enableNotifications: boolean;
  enableSmsAlerts: boolean;
  backupFrequency: string;
  maintenanceMode: boolean;
  systemName: string;
  supportEmail: string;
  supportPhone: string;
  companyAddress: string;
}

const systemSettingsSchema = z.object({
  defaultCommissionRate: z.string().min(1, "Commission rate is required"),
  maxLoanAmount: z.string().min(1, "Max loan amount is required"),
  minLoanAmount: z.string().min(1, "Min loan amount is required"),
  defaultInterestRate: z.string().min(1, "Interest rate is required"),
  maxLoanTerm: z.number().min(1, "Max loan term is required"),
  minLoanTerm: z.number().min(1, "Min loan term is required"),
  autoApprovalThreshold: z.string().min(1, "Auto approval threshold is required"),
  enableNotifications: z.boolean(),
  enableSmsAlerts: z.boolean(),
  maintenanceMode: z.boolean(),
  systemName: z.string().min(1, "System name is required"),
  supportEmail: z.string().email("Invalid email address"),
  supportPhone: z.string().min(1, "Support phone is required"),
  companyAddress: z.string().min(1, "Company address is required"),
});

type SystemSettingsFormData = z.infer<typeof systemSettingsSchema>;

export default function Settings() {
  const { toast } = useToast();

  const form = useForm<SystemSettingsFormData>({
    resolver: zodResolver(systemSettingsSchema),
    defaultValues: {
      defaultCommissionRate: "2.50",
      maxLoanAmount: "1000.00",
      minLoanAmount: "50.00",
      defaultInterestRate: "15.00",
      maxLoanTerm: 90,
      minLoanTerm: 7,
      autoApprovalThreshold: "100.00",
      enableNotifications: true,
      enableSmsAlerts: true,
      maintenanceMode: false,
      systemName: "TuckShop Finance",
      supportEmail: "support@tuckshop.com",
      supportPhone: "+263123456789",
      companyAddress: "123 Finance Street, Harare, Zimbabwe",
    }
  });

  const { data: settings, isLoading } = useQuery<SystemSettings>({
    queryKey: ['/api/settings'],
    queryFn: async () => {
      // Mock data since we don't have this endpoint yet
      return {
        id: "1",
        defaultCommissionRate: "2.50",
        maxLoanAmount: "1000.00",
        minLoanAmount: "50.00",
        defaultInterestRate: "15.00",
        maxLoanTerm: 90,
        minLoanTerm: 7,
        autoApprovalThreshold: "100.00",
        enableNotifications: true,
        enableSmsAlerts: true,
        backupFrequency: "daily",
        maintenanceMode: false,
        systemName: "TuckShop Finance",
        supportEmail: "support@tuckshop.com",
        supportPhone: "+263123456789",
        companyAddress: "123 Finance Street, Harare, Zimbabwe",
      };
    }
  });

  const updateSettingsMutation = useMutation({
    mutationFn: async (data: SystemSettingsFormData) => {
      return apiRequest('/api/settings', 'PUT', data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/settings'] });
      toast({
        title: "Settings Updated",
        description: "System settings have been saved successfully."
      });
    },
    onError: (error: any) => {
      toast({
        title: "Update Failed",
        description: error.message || "Failed to update settings",
        variant: "destructive"
      });
    }
  });

  const backupSystemMutation = useMutation({
    mutationFn: async () => {
      return apiRequest('/api/admin/backup', 'POST');
    },
    onSuccess: () => {
      toast({
        title: "Backup Initiated",
        description: "System backup has been started successfully."
      });
    },
    onError: (error: any) => {
      toast({
        title: "Backup Failed",
        description: error.message || "Failed to initiate backup",
        variant: "destructive"
      });
    }
  });

  const onSubmit = (data: SystemSettingsFormData) => {
    updateSettingsMutation.mutate(data);
  };

  if (isLoading) {
    return (
      <div className="flex h-screen bg-background">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="w-16 h-16 bg-primary rounded-2xl flex items-center justify-center mx-auto mb-4">
              <div className="w-8 h-8 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin"></div>
            </div>
            <p className="text-muted-foreground">Loading settings...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="border-b bg-background px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-foreground">System Settings</h1>
              <p className="text-muted-foreground">Configure system parameters and preferences</p>
            </div>
            <Button 
              onClick={form.handleSubmit(onSubmit)}
              disabled={updateSettingsMutation.isPending}
              data-testid="button-save-settings"
            >
              <Save className="w-4 h-4 mr-2" />
              {updateSettingsMutation.isPending ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </header>

        <main className="flex-1 overflow-auto p-6">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <Tabs defaultValue="general" className="space-y-6">
                <TabsList>
                  <TabsTrigger value="general">General</TabsTrigger>
                  <TabsTrigger value="finance">Finance</TabsTrigger>
                  <TabsTrigger value="notifications">Notifications</TabsTrigger>
                  <TabsTrigger value="system">System</TabsTrigger>
                </TabsList>

                <TabsContent value="general">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <SettingsIcon className="w-5 h-5" />
                        General Settings
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <FormField
                          control={form.control}
                          name="systemName"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>System Name</FormLabel>
                              <FormControl>
                                <Input placeholder="TuckShop Finance" data-testid="input-system-name" {...field} />
                              </FormControl>
                              <FormDescription>
                                The name displayed throughout the system
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="supportEmail"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Support Email</FormLabel>
                              <FormControl>
                                <Input type="email" placeholder="support@tuckshop.com" data-testid="input-support-email" {...field} />
                              </FormControl>
                              <FormDescription>
                                Email address for customer support
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="supportPhone"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Support Phone</FormLabel>
                              <FormControl>
                                <Input placeholder="+263123456789" data-testid="input-support-phone" {...field} />
                              </FormControl>
                              <FormDescription>
                                Phone number for customer support
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>

                      <FormField
                        control={form.control}
                        name="companyAddress"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Company Address</FormLabel>
                            <FormControl>
                              <Textarea 
                                placeholder="123 Finance Street, Harare, Zimbabwe" 
                                className="min-h-[80px]"
                                data-testid="textarea-company-address"
                                {...field} 
                              />
                            </FormControl>
                            <FormDescription>
                              Physical address of the company
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="finance">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <DollarSign className="w-5 h-5" />
                        Financial Settings
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <FormField
                          control={form.control}
                          name="defaultCommissionRate"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Default Commission Rate (%)</FormLabel>
                              <FormControl>
                                <Input 
                                  type="number" 
                                  step="0.01" 
                                  placeholder="2.50" 
                                  data-testid="input-commission-rate"
                                  {...field} 
                                />
                              </FormControl>
                              <FormDescription>
                                Default commission rate for transactions
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="defaultInterestRate"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Default Interest Rate (%)</FormLabel>
                              <FormControl>
                                <Input 
                                  type="number" 
                                  step="0.01" 
                                  placeholder="15.00" 
                                  data-testid="input-interest-rate"
                                  {...field} 
                                />
                              </FormControl>
                              <FormDescription>
                                Default annual interest rate for loans
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="minLoanAmount"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Minimum Loan Amount ($)</FormLabel>
                              <FormControl>
                                <Input 
                                  type="number" 
                                  step="0.01" 
                                  placeholder="50.00" 
                                  data-testid="input-min-loan"
                                  {...field} 
                                />
                              </FormControl>
                              <FormDescription>
                                Minimum loan amount allowed
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="maxLoanAmount"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Maximum Loan Amount ($)</FormLabel>
                              <FormControl>
                                <Input 
                                  type="number" 
                                  step="0.01" 
                                  placeholder="1000.00" 
                                  data-testid="input-max-loan"
                                  {...field} 
                                />
                              </FormControl>
                              <FormDescription>
                                Maximum loan amount allowed
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="minLoanTerm"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Minimum Loan Term (days)</FormLabel>
                              <FormControl>
                                <Input 
                                  type="number" 
                                  placeholder="7" 
                                  data-testid="input-min-term"
                                  {...field}
                                  onChange={(e) => field.onChange(parseInt(e.target.value))}
                                />
                              </FormControl>
                              <FormDescription>
                                Minimum loan repayment period
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="maxLoanTerm"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Maximum Loan Term (days)</FormLabel>
                              <FormControl>
                                <Input 
                                  type="number" 
                                  placeholder="90" 
                                  data-testid="input-max-term"
                                  {...field}
                                  onChange={(e) => field.onChange(parseInt(e.target.value))}
                                />
                              </FormControl>
                              <FormDescription>
                                Maximum loan repayment period
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="autoApprovalThreshold"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Auto Approval Threshold ($)</FormLabel>
                              <FormControl>
                                <Input 
                                  type="number" 
                                  step="0.01" 
                                  placeholder="100.00" 
                                  data-testid="input-auto-approval"
                                  {...field} 
                                />
                              </FormControl>
                              <FormDescription>
                                Loans below this amount are auto-approved
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="notifications">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Bell className="w-5 h-5" />
                        Notification Settings
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <FormField
                        control={form.control}
                        name="enableNotifications"
                        render={({ field }) => (
                          <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                            <div className="space-y-0.5">
                              <FormLabel className="text-base">
                                Enable Notifications
                              </FormLabel>
                              <FormDescription>
                                Send system notifications to users
                              </FormDescription>
                            </div>
                            <FormControl>
                              <Switch
                                checked={field.value}
                                onCheckedChange={field.onChange}
                                data-testid="switch-notifications"
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="enableSmsAlerts"
                        render={({ field }) => (
                          <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                            <div className="space-y-0.5">
                              <FormLabel className="text-base">
                                Enable SMS Alerts
                              </FormLabel>
                              <FormDescription>
                                Send SMS alerts for important events
                              </FormDescription>
                            </div>
                            <FormControl>
                              <Switch
                                checked={field.value}
                                onCheckedChange={field.onChange}
                                data-testid="switch-sms-alerts"
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="system">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Database className="w-5 h-5" />
                        System Management
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <FormField
                        control={form.control}
                        name="maintenanceMode"
                        render={({ field }) => (
                          <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                            <div className="space-y-0.5">
                              <FormLabel className="text-base">
                                Maintenance Mode
                              </FormLabel>
                              <FormDescription>
                                Put the system in maintenance mode
                              </FormDescription>
                            </div>
                            <FormControl>
                              <Switch
                                checked={field.value}
                                onCheckedChange={field.onChange}
                                data-testid="switch-maintenance"
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />

                      <div className="rounded-lg border p-4">
                        <div className="flex items-center justify-between">
                          <div className="space-y-0.5">
                            <h3 className="text-base font-medium">System Backup</h3>
                            <p className="text-sm text-muted-foreground">
                              Create a backup of the entire system
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => backupSystemMutation.mutate()}
                            disabled={backupSystemMutation.isPending}
                            data-testid="button-backup-system"
                          >
                            {backupSystemMutation.isPending ? "Creating..." : "Create Backup"}
                          </Button>
                        </div>
                      </div>

                      <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4">
                        <div className="flex items-start space-x-3">
                          <Shield className="w-5 h-5 text-yellow-600 mt-0.5" />
                          <div>
                            <h3 className="text-base font-medium text-yellow-800">Security Notice</h3>
                            <p className="text-sm text-yellow-700 mt-1">
                              These settings affect the entire system. Please make changes carefully and ensure you have proper backups before making significant modifications.
                            </p>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            </form>
          </Form>
        </main>
      </div>
    </div>
  );
}