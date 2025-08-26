import { Bell, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

interface HeaderProps {
  title: string;
  description: string;
  actionButton?: {
    label: string;
    onClick: () => void;
  };
}

export function Header({ title, description, actionButton }: HeaderProps) {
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
          <button 
            className="relative p-2 text-muted-foreground hover:text-foreground transition-colors"
            data-testid="button-notifications"
          >
            <Bell className="w-5 h-5" />
            <span className="absolute -top-1 -right-1 w-3 h-3 bg-destructive rounded-full"></span>
          </button>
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
