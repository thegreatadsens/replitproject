import { Loader2 } from "lucide-react";

export function LoadingState() {
  return (
    <div className="w-full h-64 flex flex-col items-center justify-center text-muted-foreground gap-4">
      <Loader2 className="w-8 h-8 animate-spin text-primary" />
      <p className="font-medium text-sm animate-pulse">Loading data...</p>
    </div>
  );
}
