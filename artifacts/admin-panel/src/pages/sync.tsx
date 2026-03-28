import React from "react";
import { useGetSyncStatus, useTriggerSync } from "@workspace/api-client-react";
import { getAuthRequestOptions } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { RefreshCw, CheckCircle2, AlertCircle, Clock } from "lucide-react";
import { format } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

export default function SyncPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: status, isLoading } = useGetSyncStatus({ request: getAuthRequestOptions() });
  
  const trigger = useTriggerSync({
    request: getAuthRequestOptions(),
    mutation: {
      onSuccess: () => {
        toast({ title: "Sync Started", description: "Background workers are fetching data from WordPress." });
        queryClient.invalidateQueries({ queryKey: ["/api/admin/sync/status"] });
      }
    }
  });

  if (isLoading) return <LoadingState />;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-display font-bold text-white">WordPress & AliDropship Sync</h1>
        <p className="text-sm text-muted-foreground mt-1">Control automation workers bridging WooCommerce and the App.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
          <div className="flex justify-between items-start mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <RefreshCw className={`w-5 h-5 text-primary ${status?.isRunning ? 'animate-spin' : ''}`} />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-white">Engine Status</h2>
                <p className="text-sm text-muted-foreground">{status?.isRunning ? 'Job running...' : 'Idle'}</p>
              </div>
            </div>
            <button 
              onClick={() => trigger.mutate()}
              disabled={status?.isRunning || trigger.isPending}
              className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-xl text-sm font-medium shadow-lg shadow-primary/20 transition-all disabled:opacity-50"
            >
              Force Sync Now
            </button>
          </div>

          <div className="space-y-4 border-t border-border/50 pt-4">
            <div className="flex justify-between items-center text-sm">
              <span className="text-muted-foreground flex items-center gap-2"><PackageIcon className="w-4 h-4"/> Products Synced</span>
              <span className="font-medium text-white">{status?.productCount || 0}</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-muted-foreground flex items-center gap-2"><Clock className="w-4 h-4"/> Last Product Pull</span>
              <span className="font-medium text-white">{status?.lastProductSync ? format(new Date(status.lastProductSync), 'PPp') : 'Never'}</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-muted-foreground flex items-center gap-2"><AlertCircle className="w-4 h-4"/> Recent Errors</span>
              <span className={`font-medium ${status?.syncErrors ? 'text-destructive' : 'text-emerald-400'}`}>
                {status?.syncErrors || 0}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PackageIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>;
}
