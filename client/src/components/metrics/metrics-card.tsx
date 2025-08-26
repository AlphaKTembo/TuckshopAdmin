import { cn } from "@/lib/utils";
import { LucideIcon } from "lucide-react";

interface MetricsCardProps {
  title: string;
  value: string | number;
  description: string;
  icon: LucideIcon;
  trend?: {
    value: string;
    isPositive: boolean;
  };
  className?: string;
}

export function MetricsCard({ 
  title, 
  value, 
  description, 
  icon: Icon, 
  trend, 
  className 
}: MetricsCardProps) {
  return (
    <div className={cn("bg-card rounded-lg border border-border p-6", className)}>
      <div className="flex items-center justify-between mb-4">
        <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center">
          <Icon className="text-primary text-xl w-6 h-6" />
        </div>
        {trend && (
          <span 
            className={cn(
              "text-sm font-medium px-2 py-1 rounded-full",
              trend.isPositive 
                ? "text-secondary bg-secondary/10" 
                : "text-destructive bg-destructive/10"
            )}
            data-testid={`trend-${title.toLowerCase().replace(/\s+/g, '-')}`}
          >
            {trend.isPositive ? '+' : ''}{trend.value}
          </span>
        )}
      </div>
      <h3 
        className="text-2xl font-bold text-foreground mb-1" 
        data-testid={`metric-${title.toLowerCase().replace(/\s+/g, '-')}`}
      >
        {value}
      </h3>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  );
}
