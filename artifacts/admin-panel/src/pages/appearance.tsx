import { useState } from "react";
import { useAdminGetConfig, useAdminUpdateConfig } from "@workspace/api-client-react";
import { getAuthRequestOptions } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { Paintbrush, LayoutTemplate, Type, Check, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function Appearance() {
  const { toast } = useToast();
  const { data: config, isLoading } = useAdminGetConfig({ request: getAuthRequestOptions() });
  const updateConfig = useAdminUpdateConfig({ request: getAuthRequestOptions() });

  const [primaryColor, setPrimaryColor] = useState(config?.theme.primaryColor || "#06b6d4");

  const handleSave = () => {
    if (!config) return;
    updateConfig.mutate({
      data: {
        ...config,
        theme: {
          ...config.theme,
          primaryColor
        }
      }
    }, {
      onSuccess: () => toast({ title: "Theme updated", description: "Changes pushed to the app instantly." })
    });
  };

  if (isLoading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-display font-bold text-white">App Appearance</h1>
          <p className="text-sm text-muted-foreground mt-1">Live update the mobile app theme without store resubmission.</p>
        </div>
        <button 
          onClick={handleSave}
          disabled={updateConfig.isPending}
          className="bg-primary hover:bg-primary/90 text-primary-foreground px-6 py-2.5 rounded-xl text-sm font-medium shadow-lg shadow-primary/20 transition-all flex items-center gap-2 disabled:opacity-50"
        >
          {updateConfig.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          Publish Changes
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
            <div className="flex items-center gap-3 mb-6">
              <Paintbrush className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-semibold text-white">Colors</h2>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-3">
                <label className="text-sm font-medium text-muted-foreground">Primary Color</label>
                <div className="flex items-center gap-3">
                  <div 
                    className="w-12 h-12 rounded-xl border-2 border-white/10 shadow-inner"
                    style={{ backgroundColor: primaryColor }}
                  />
                  <input 
                    type="text" 
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="bg-background border border-border rounded-xl px-4 py-2.5 text-white flex-1 font-mono text-sm focus:outline-none focus:border-primary"
                  />
                </div>
              </div>
              
              {/* Add more color inputs here (secondary, background, etc) */}
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
            <div className="flex items-center gap-3 mb-6">
              <LayoutTemplate className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-semibold text-white">Button Style</h2>
            </div>
            
            <div className="flex gap-4">
              {['rounded', 'square', 'pill'].map((style) => (
                <button 
                  key={style}
                  className={`flex-1 py-4 border rounded-xl flex items-center justify-center font-medium capitalize transition-all ${config?.theme.buttonStyle === style ? 'bg-primary/10 border-primary text-primary' : 'bg-background border-border text-muted-foreground hover:border-border/80 hover:text-white'}`}
                >
                  <div className={`w-16 h-6 bg-current opacity-20 mb-2 mx-auto ${style === 'pill' ? 'rounded-full' : style === 'rounded' ? 'rounded-md' : 'rounded-none'}`} />
                  {style}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Live Preview Pane */}
        <div>
          <div className="sticky top-24 border-[8px] border-slate-900 rounded-[2.5rem] bg-black h-[600px] w-full max-w-[300px] mx-auto shadow-2xl relative overflow-hidden flex flex-col">
            {/* Phone notch */}
            <div className="absolute top-0 inset-x-0 h-6 bg-slate-900 rounded-b-xl w-32 mx-auto z-50"></div>
            
            {/* App Preview Content */}
            <div className="flex-1 bg-slate-950 overflow-y-auto pb-20">
              {/* Header */}
              <div className="pt-10 pb-4 px-5 border-b border-white/10 flex justify-between items-center">
                <h3 className="font-display font-bold text-white text-lg">{config?.store.name || "MobiShop"}</h3>
                <div className="w-8 h-8 rounded-full bg-white/5" />
              </div>
              
              {/* Search */}
              <div className="p-5">
                <div className="w-full h-10 rounded-full bg-white/5 border border-white/10" />
              </div>
              
              {/* Banner */}
              <div className="px-5 mb-6">
                <div className="w-full h-32 rounded-2xl bg-gradient-to-tr from-slate-800 to-slate-700" />
              </div>
              
              {/* Product Grid */}
              <div className="px-5 grid grid-cols-2 gap-4">
                {[1,2,3,4].map(i => (
                  <div key={i} className="space-y-2">
                    <div className="w-full aspect-square rounded-2xl bg-white/5" />
                    <div className="w-3/4 h-3 rounded bg-white/20" />
                    <div className="w-1/2 h-3 rounded bg-primary" style={{ backgroundColor: primaryColor }} />
                  </div>
                ))}
              </div>
            </div>
            
            {/* Bottom Nav */}
            <div className="absolute bottom-0 inset-x-0 h-16 bg-slate-950/80 backdrop-blur-xl border-t border-white/10 flex justify-around items-center px-6">
              {[1,2,3,4].map(i => (
                <div key={i} className={`w-6 h-6 rounded-md ${i===1 ? 'bg-primary' : 'bg-white/20'}`} style={i===1 ? { backgroundColor: primaryColor } : {}} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
