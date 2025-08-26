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
    <header className="bg-card border-b border-border px-6 py-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold text-foreground" data-testid="page-title">
            {title}
          </h2>
          <p className="text-sm text-muted-foreground" data-testid="page-description">
            {description}
          </p>
        </div>
        <div className="flex items-center space-x-4">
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
            >
              <Plus className="w-4 h-4 mr-2" />
              {actionButton.label}
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
