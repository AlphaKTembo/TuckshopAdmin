import { Bell, Plus, Clock, CheckCircle, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

interface HeaderProps {
  title: string;
  description: string;
  actionButton?: {
    label: string;
    onClick: () => void;
  };
}

export function Header({ title, description, actionButton }: HeaderProps) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  // Fetch loan qualifications for notifications
  const { data: loanQualifications } = useQuery({
    queryKey: ['/api/admin/loan-qualifications'],
    queryFn: async () => {
      const response = await fetch('/api/admin/loan-qualifications', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) return [];
      return response.json();
    },
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  // Fetch pending loans
  const { data: pendingLoans } = useQuery({
    queryKey: ['/api/loans', 'pending'],
    queryFn: async () => {
      const response = await fetch('/api/loans?status=pending', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      if (!response.ok) return [];
      return response.json();
    },
    refetchInterval: 30000,
  });

  // Calculate total notifications
  const totalNotifications = (loanQualifications?.qualifiedShops?.length || 0) + (pendingLoans?.loans?.length || 0);

  return (
    <header className="bg-card border-b border-border px-4 sm:px-6 py-4">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl sm:text-2xl font-semibold text-foreground truncate" data-testid="page-title">
            {title}
          </h2>
          <p className="text-sm text-muted-foreground" data-testid="page-description">
            {description}
          </p>
        </div>
        <div className="flex items-center space-x-2 sm:space-x-4 flex-shrink-0">
          <DropdownMenu open={notificationsOpen} onOpenChange={setNotificationsOpen}>
            <DropdownMenuTrigger asChild>
              <button 
                className="relative p-2 text-muted-foreground hover:text-foreground transition-colors"
                data-testid="button-notifications"
              >
                <Bell className="w-5 h-5" />
                {totalNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 bg-destructive text-destructive-foreground text-xs rounded-full flex items-center justify-center">
                    {totalNotifications > 9 ? '9+' : totalNotifications}
                  </span>
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80">
              <DropdownMenuLabel className="flex items-center justify-between">
                Notifications
                {totalNotifications > 0 && (
                  <Badge variant="destructive" className="text-xs">
                    {totalNotifications}
                  </Badge>
                )}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              
              {/* Loan Qualification Notifications */}
              {loanQualifications?.qualifiedShops?.map((shop: any) => (
                <DropdownMenuItem key={`qualification-${shop.id}`} className="flex items-start space-x-3 p-3">
                  <Clock className="w-4 h-4 text-blue-500 mt-0.5 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      Shop Qualifies for Loan Review
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {shop.name} • {shop.weeksTrading} weeks trading • ${shop.recentSales} recent sales
                    </p>
                  </div>
                </DropdownMenuItem>
              ))}

              {/* Pending Loan Notifications */}
              {pendingLoans?.loans?.map((loan: any) => (
                <DropdownMenuItem key={`loan-${loan.id}`} className="flex items-start space-x-3 p-3">
                  <AlertTriangle className="w-4 h-4 text-yellow-500 mt-0.5 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      Loan Application Pending
                    </p>
                    <p className="text-xs text-muted-foreground">
                      ${loan.amount} • Applied {new Date(loan.applicationDate).toLocaleDateString()}
                    </p>
                  </div>
                </DropdownMenuItem>
              ))}

              {totalNotifications === 0 && (
                <DropdownMenuItem className="flex items-center justify-center p-6 text-muted-foreground">
                  <div className="text-center">
                    <CheckCircle className="w-8 h-8 mx-auto mb-2 text-green-500" />
                    <p className="text-sm">All caught up!</p>
                    <p className="text-xs">No new notifications</p>
                  </div>
                </DropdownMenuItem>
              )}

              <DropdownMenuSeparator />
              <DropdownMenuItem 
                className="text-center text-sm text-primary cursor-pointer"
                onClick={() => window.location.href = '/loans'}
              >
                View All Loan Applications
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          
          {actionButton && (
            <Button 
              onClick={actionButton.onClick}
              data-testid="button-primary-action"
              className="text-sm px-3 py-2 sm:px-4 sm:py-2"
            >
              <Plus className="w-4 h-4 mr-1 sm:mr-2" />
              <span className="hidden sm:inline">{actionButton.label}</span>
              <span className="sm:hidden">Apply</span>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
