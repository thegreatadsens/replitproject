import { PackageX } from "lucide-react";

interface EmptyStateProps {
  title?: string;
  description?: string;
}

export function EmptyState({ title = "No data found", description = "Get started by creating a new entry." }: EmptyStateProps) {
  return (
    <div className="w-full py-16 flex flex-col items-center justify-center text-center border border-dashed border-border rounded-2xl bg-card/30">
      <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-4 border border-primary/20 shadow-lg shadow-primary/5">
        <PackageX className="w-8 h-8 text-primary" />
      </div>
      <h3 className="text-lg font-display font-semibold text-white mb-1">{title}</h3>
      <p className="text-sm text-muted-foreground max-w-sm">{description}</p>
    </div>
  );
}
