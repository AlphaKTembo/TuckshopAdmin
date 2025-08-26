import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import {
  ChartLine,
  Store,
  Banknote,
  CreditCard,
  Smartphone,
  BarChart3,
  Users,
  Settings,
  User,
  Menu,
  X,
  Building2,
  Receipt,
  Package
} from "lucide-react";
import { useState } from "react";

const navigation = [
  {
    name: "Dashboard",
    href: "/",
    icon: ChartLine,
  },
  {
    name: "Shops",
    href: "/shops",
    icon: Store,
  },
  {
    name: "Branches",
    href: "/branches",
    icon: Building2,
  },
  {
    name: "Loans",
    href: "/loans",
    icon: Banknote,
  },
  {
    name: "Transactions",
    href: "/transactions",
    icon: CreditCard,
  },
  {
    name: "Airtime/Data",
    href: "/airtime-data",
    icon: Smartphone,
  },
  {
    name: "Products",
    href: "/products",
    icon: Package,
  },
  {
    name: "Expenses",
    href: "/expenses",
    icon: Receipt,
  },
  {
    name: "Analytics",
    href: "/analytics",
    icon: BarChart3,
  },
  {
    name: "Users",
    href: "/users",
    icon: Users,
  },
  {
    name: "Settings",
    href: "/settings",
    icon: Settings,
  },
];

export function Sidebar() {
  const [location] = useLocation();
  const { user, logout } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
  // Filter navigation based on user role
  const filteredNavigation = navigation.filter(item => {
    if (user?.role === 'business_owner' || user?.role === 'shop_owner') {
      // Business/shop owners can access their dashboard, branches, loans, transactions, products, expenses, and airtime/data
      return ['Dashboard', 'Branches', 'Loans', 'Transactions', 'Products', 'Expenses', 'Airtime/Data'].includes(item.name);
    } else if (user?.role === 'branch_manager' || user?.role === 'cashier') {
      // Branch staff can access sales operations, transactions, products, and expenses
      return ['Dashboard', 'Transactions', 'Products', 'Expenses'].includes(item.name);
    } else if (user?.role === 'admin') {
      // Admins focus on system oversight: shops management, user management, analytics, and settings
      return ['Dashboard', 'Shops', 'Loans', 'Users', 'Analytics', 'Settings'].includes(item.name);
    }
    return true;
  });

  return (
    <>
      {/* Mobile Menu Button */}
      <button
        onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        className="lg:hidden fixed top-4 left-4 z-50 p-2 bg-card border border-border rounded-md shadow-lg"
        data-testid="mobile-menu-toggle"
      >
        {isMobileMenuOpen ? (
          <X className="w-5 h-5" />
        ) : (
          <Menu className="w-5 h-5" />
        )}
      </button>

      {/* Mobile Overlay */}
      {isMobileMenuOpen && (
        <div 
          className="lg:hidden fixed inset-0 bg-black/50 z-40"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={cn(
        "w-64 bg-card border-r border-border flex flex-col transition-transform duration-300 ease-in-out",
        "lg:translate-x-0 lg:static lg:z-auto",
        "fixed top-0 left-0 h-full z-40",
        isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        {/* Header */}
        <div className="p-6 border-b border-border">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center">
              <Store className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-foreground">TuckShop Finance</h1>
              <p className="text-sm text-muted-foreground">
                {user?.role === 'admin' ? 'Admin Portal' : 'Business Portal'}
              </p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-4 space-y-2">
          {filteredNavigation.map((item) => {
            const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
            return (
              <Link key={item.name} href={item.href}>
                <a
                  className={cn(
                    "sidebar-item flex items-center space-x-3 px-3 py-2 rounded-md transition-colors",
                    isActive
                      ? "active-sidebar-item"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  data-testid={`nav-link-${item.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}
                  onClick={() => setIsMobileMenuOpen(false)}
                >
                  <item.icon className="w-5 h-5" />
                  <span className="font-medium">{item.name}</span>
                </a>
              </Link>
            );
          })}
        </nav>

        {/* User Profile */}
        <div className="p-4 border-t border-border">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-accent rounded-full flex items-center justify-center">
              <User className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground truncate" data-testid="user-name">
                {user?.firstName && user?.lastName 
                  ? `${user.firstName} ${user.lastName}` 
                  : user?.username || 'Admin User'
                }
              </p>
              <p className="text-xs text-muted-foreground" data-testid="user-role">
                {user?.role === 'admin' ? 'System Administrator' : 
                 user?.role === 'business_owner' || user?.role === 'shop_owner' ? 'Business Owner' :
                 user?.role === 'branch_manager' ? 'Branch Manager' :
                 user?.role === 'cashier' ? 'Cashier' : 'User'}
              </p>
            </div>
            <button
              onClick={logout}
              className="text-muted-foreground hover:text-foreground transition-colors text-xs"
              data-testid="button-logout"
            >
              Logout
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
