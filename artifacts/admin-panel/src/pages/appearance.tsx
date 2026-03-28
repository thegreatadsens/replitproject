import { useState, useEffect } from "react";
import {
  useAdminGetConfig, useAdminUpdateConfig,
  useAdminListSections, useAdminUpdateSections,
  getAdminListSectionsQueryKey,
} from "@workspace/api-client-react";
import type { AppSection } from "@workspace/api-client-react";
import { getAuthRequestOptions } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import {
  Paintbrush, LayoutTemplate, Check, Loader2, Eye, EyeOff,
  ArrowUp, ArrowDown, ChevronRight, Zap,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";


const SECTION_ICONS: Record<string, string> = {
  flash_sale: "⚡",
  new_arrivals: "✨",
  best_sellers: "🏆",
  trending: "🔥",
  featured: "⭐",
};

export default function Appearance() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const reqOpts = getAuthRequestOptions();

  const { data: config, isLoading: cfgLoading } = useAdminGetConfig({ request: reqOpts });
  const { data: rawSections, isLoading: secLoading } = useAdminListSections({ request: reqOpts });
  const updateConfig = useAdminUpdateConfig({ request: reqOpts });
  const updateSections = useAdminUpdateSections({ request: reqOpts, mutation: { onSuccess: () => qc.invalidateQueries({ queryKey: getAdminListSectionsQueryKey() }) } });

  const [primaryColor, setPrimaryColor] = useState("#06b6d4");
  const [secondaryColor, setSecondaryColor] = useState("#8b5cf6");
  const [buttonStyle, setButtonStyle] = useState<"rounded" | "square" | "pill">("rounded");
  const [sections, setSections] = useState<AppSection[]>([]);

  useEffect(() => {
    if (config) {
      setPrimaryColor(config.theme?.primaryColor ?? "#06b6d4");
      setSecondaryColor((config.theme as unknown as Record<string, string>)?.secondaryColor ?? "#8b5cf6");
      setButtonStyle((config.theme?.buttonStyle as "rounded" | "square" | "pill") ?? "rounded");
    }
  }, [config]);

  useEffect(() => {
    if (rawSections) {
      const sorted = [...(rawSections as AppSection[])].sort((a, b) => a.sortOrder - b.sortOrder);
      setSections(sorted);
    }
  }, [rawSections]);

  const handleSaveTheme = () => {
    if (!config) return;
    updateConfig.mutate({
      data: {
        ...config,
        theme: { ...config.theme, primaryColor, secondaryColor, buttonStyle }
      }
    }, {
      onSuccess: () => toast({ title: "Theme saved", description: "Mobile app will update within 60 seconds." })
    });
  };

  const handleSaveSections = () => {
    const payload = sections.map((s, i) => ({ key: s.key, label: s.label, isVisible: s.isVisible, sortOrder: i, productLimit: s.productLimit })) as AppSection[];
    updateSections.mutate({ data: payload }, {
      onSuccess: () => toast({ title: "Sections saved", description: "Home screen layout updated. App refreshes in 60s." })
    });
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    setSections(prev => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const toggleSection = (key: string) => {
    setSections(prev => prev.map(s => s.key === key ? { ...s, isVisible: !s.isVisible } : s));
  };

  const updateProductLimit = (key: string, limit: number) => {
    setSections(prev => prev.map(s => s.key === key ? { ...s, productLimit: limit } : s));
  };

  const isLoading = cfgLoading || secLoading;
  if (isLoading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-display font-bold text-white">App Appearance</h1>
          <p className="text-sm text-muted-foreground mt-1">Live-control the mobile app theme and home layout — no store resubmission needed.</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleSaveSections}
            disabled={updateSections.isPending}
            className="bg-background border border-border text-white px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2 hover:border-primary/50 transition-all disabled:opacity-50"
          >
            {updateSections.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <LayoutTemplate className="w-4 h-4" />}
            Save Sections
          </button>
          <button
            onClick={handleSaveTheme}
            disabled={updateConfig.isPending}
            className="bg-primary hover:bg-primary/90 text-primary-foreground px-5 py-2.5 rounded-xl text-sm font-medium shadow-lg shadow-primary/20 transition-all flex items-center gap-2 disabled:opacity-50"
          >
            {updateConfig.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            Publish Theme
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-5">
          <div className="bg-card border border-border rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-5">
              <Paintbrush className="w-4 h-4 text-primary" />
              <h2 className="text-base font-semibold text-white">Theme Colors</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {[
                { label: "Primary Color", value: primaryColor, setter: setPrimaryColor, description: "Buttons, highlights, active nav" },
                { label: "Secondary Color", value: secondaryColor, setter: setSecondaryColor, description: "Accents, badges, tags" },
              ].map(({ label, value, setter, description }) => (
                <div key={label} className="space-y-2">
                  <label className="text-xs font-medium text-muted-foreground">{label}</label>
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <div className="w-10 h-10 rounded-xl border-2 border-white/10 shadow-inner cursor-pointer" style={{ backgroundColor: value }} />
                      <input
                        type="color"
                        value={value}
                        onChange={e => setter(e.target.value)}
                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                      />
                    </div>
                    <div className="flex-1">
                      <input
                        type="text"
                        value={value}
                        onChange={e => setter(e.target.value)}
                        className="bg-background border border-border rounded-xl px-3 py-2 text-white w-full font-mono text-sm focus:outline-none focus:border-primary"
                      />
                      <p className="text-xs text-muted-foreground mt-1">{description}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-5">
              <LayoutTemplate className="w-4 h-4 text-primary" />
              <h2 className="text-base font-semibold text-white">Button Style</h2>
            </div>
            <div className="flex gap-3">
              {(['rounded', 'square', 'pill'] as const).map(style => (
                <button
                  key={style}
                  onClick={() => setButtonStyle(style)}
                  className={`flex-1 py-3 border rounded-xl flex flex-col items-center justify-center gap-2 font-medium capitalize text-sm transition-all ${buttonStyle === style ? 'bg-primary/10 border-primary text-primary' : 'bg-background border-border text-muted-foreground hover:text-white hover:border-border/60'}`}
                >
                  <div className={`w-14 h-5 border-2 ${buttonStyle === style ? 'border-primary bg-primary/20' : 'border-muted-foreground/30'} ${style === 'pill' ? 'rounded-full' : style === 'rounded' ? 'rounded-md' : 'rounded-none'}`} />
                  {style}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl p-5">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-primary" />
                <h2 className="text-base font-semibold text-white">Home Screen Sections</h2>
              </div>
              <span className="text-xs text-muted-foreground">Drag to reorder · Live in 60s</span>
            </div>
            {sections.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">No sections configured. Run DB seeder to add defaults.</p>
            ) : (
              <div className="space-y-2">
                {sections.map((s, idx) => (
                  <div
                    key={s.key}
                    className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${s.isVisible ? 'bg-background border-border' : 'bg-background/40 border-border/40 opacity-60'}`}
                  >
                    <span className="text-xl w-8 text-center">{SECTION_ICONS[s.key] ?? "📦"}</span>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-medium ${s.isVisible ? 'text-white' : 'text-muted-foreground'}`}>{s.label}</p>
                      <div className="flex items-center gap-1 mt-0.5">
                        <span className="text-xs text-muted-foreground">Show</span>
                        <input
                          type="number"
                          min={2}
                          max={20}
                          value={s.productLimit}
                          onChange={e => updateProductLimit(s.key, parseInt(e.target.value) || 6)}
                          className="w-12 bg-card border border-border rounded-lg px-2 py-0.5 text-xs text-white text-center focus:outline-none focus:border-primary"
                        />
                        <span className="text-xs text-muted-foreground">items</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => moveSection(idx, -1)}
                        disabled={idx === 0}
                        className="p-1.5 text-muted-foreground hover:text-white disabled:opacity-30 rounded-lg hover:bg-white/5 transition-colors"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => moveSection(idx, 1)}
                        disabled={idx === sections.length - 1}
                        className="p-1.5 text-muted-foreground hover:text-white disabled:opacity-30 rounded-lg hover:bg-white/5 transition-colors"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => toggleSection(s.key)}
                        className={`p-1.5 rounded-lg transition-colors ${s.isVisible ? 'text-green-400 hover:text-green-300 hover:bg-green-500/10' : 'text-muted-foreground hover:text-white hover:bg-white/5'}`}
                      >
                        {s.isVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <div className="sticky top-24 border-[8px] border-slate-900 rounded-[2.5rem] bg-black w-full max-w-[280px] mx-auto shadow-2xl relative overflow-hidden" style={{ height: '580px' }}>
            <div className="absolute top-0 inset-x-0 h-5 bg-slate-900 rounded-b-xl w-28 mx-auto z-50" />
            <div className="flex-1 bg-slate-950 h-full overflow-y-auto pb-16">
              <div className="pt-8 pb-3 px-4 flex justify-between items-center">
                <h3 className="font-bold text-white text-base">{config?.store?.name ?? "MobiShop"}</h3>
                <div className="w-7 h-7 rounded-full" style={{ backgroundColor: primaryColor + "33" }}>
                  <div className="w-full h-full rounded-full flex items-center justify-center">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: primaryColor }} />
                  </div>
                </div>
              </div>
              <div className="px-4 mb-3">
                <div className="w-full h-9 rounded-full bg-white/5 border border-white/10" />
              </div>
              <div className="px-4 mb-4">
                <div className="w-full h-28 rounded-2xl overflow-hidden" style={{ background: `linear-gradient(135deg, ${primaryColor}33, ${secondaryColor}33)` }}>
                  <div className="h-full flex items-center justify-center">
                    <div className="text-center">
                      <div className="w-6 h-6 rounded-full mx-auto mb-1" style={{ backgroundColor: primaryColor }} />
                      <div className="text-white/60 text-xs">Banner</div>
                    </div>
                  </div>
                </div>
              </div>
              {sections.filter(s => s.isVisible).slice(0, 3).map(s => (
                <div key={s.key} className="px-4 mb-3">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1">
                      <span className="text-sm">{SECTION_ICONS[s.key]}</span>
                      <span className="text-white text-xs font-semibold">{s.label}</span>
                    </div>
                    <ChevronRight className="w-3 h-3 text-white/40" />
                  </div>
                  <div className="flex gap-2 overflow-hidden">
                    {[1, 2].map(i => (
                      <div key={i} className="flex-1 space-y-1">
                        <div className="aspect-square rounded-xl bg-white/5" />
                        <div className="h-2 rounded bg-white/20 w-3/4" />
                        <div className="h-2 rounded w-1/2" style={{ backgroundColor: primaryColor + "99" }} />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="absolute bottom-0 inset-x-0 h-14 bg-slate-950/90 backdrop-blur-xl border-t border-white/10 flex justify-around items-center px-5">
              {[0, 1, 2, 3].map(i => (
                <div key={i} className={`w-5 h-5 rounded-md`} style={{ backgroundColor: i === 0 ? primaryColor : 'rgba(255,255,255,0.15)' }} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
