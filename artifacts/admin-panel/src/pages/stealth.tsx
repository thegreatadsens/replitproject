import { useState, useEffect } from "react";
import {
  useAdminListStatusRewrites,
  useAdminCreateStatusRewrite,
  useAdminUpdateStatusRewrites,
  useAdminDeleteStatusRewrite,
  useAdminGetStealthConfig,
  useAdminUpdateStealthConfig,
  getAdminListStatusRewritesQueryKey,
} from "@workspace/api-client-react";
import type { StatusRewrite } from "@workspace/api-client-react";
import { getAuthRequestOptions } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import {
  Shield, Plus, Trash2, Save, Eye, EyeOff, Cloud,
  ArrowRight, Lock, CheckCircle2, AlertCircle, RefreshCw,
} from "lucide-react";

const BLOCKED_FIELDS = [
  "aliproviderId", "supplierLink", "alidropshipCost",
  "woocommerceId", "originalCost", "supplierOrderId",
];

const PRICING_RULES = [
  { currency: "PKR", rule: "≥1000 → round to nearest 100-1 (e.g. 1499, 2999)", example: "1287 → 1299" },
  { currency: "PKR", rule: "≥100 → round to nearest 10-1 (e.g. 199, 399)", example: "243 → 249" },
  { currency: "USD/GBP/EUR…", rule: "Round UP to X.99 (e.g. $14.99, £8.99)", example: "14.32 → 14.99" },
];

export default function Stealth() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const reqOpts = getAuthRequestOptions();

  const { data: rewrites, isLoading } = useAdminListStatusRewrites({ request: reqOpts });
  const { data: stealthCfg, isLoading: cfgLoading } = useAdminGetStealthConfig({ request: reqOpts });

  const createRewrite = useAdminCreateStatusRewrite({
    request: reqOpts,
    mutation: { onSuccess: () => qc.invalidateQueries({ queryKey: getAdminListStatusRewritesQueryKey() }) },
  });
  const updateRewrites = useAdminUpdateStatusRewrites({
    request: reqOpts,
    mutation: { onSuccess: () => qc.invalidateQueries({ queryKey: getAdminListStatusRewritesQueryKey() }) },
  });
  const deleteRewrite = useAdminDeleteStatusRewrite({
    request: reqOpts,
    mutation: { onSuccess: () => qc.invalidateQueries({ queryKey: getAdminListStatusRewritesQueryKey() }) },
  });
  const updateStealthCfg = useAdminUpdateStealthConfig({ request: reqOpts });

  const [editRows, setEditRows] = useState<StatusRewrite[]>([]);
  const [newSupplier, setNewSupplier] = useState("");
  const [newBranded, setNewBranded] = useState("");
  const [cloudName, setCloudName] = useState("");
  const [preset, setPreset] = useState("w_800,q_auto,f_auto");

  useEffect(() => {
    if (rewrites) setEditRows(rewrites as StatusRewrite[]);
  }, [rewrites]);

  useEffect(() => {
    if (stealthCfg) {
      setCloudName(stealthCfg.cloudName ?? "");
      setPreset(stealthCfg.preset ?? "w_800,q_auto,f_auto");
    }
  }, [stealthCfg]);

  const handleEdit = (id: number, field: "supplierStatus" | "brandedStatus", val: string) => {
    setEditRows(rows => rows.map(r => r.id === id ? { ...r, [field]: val } : r));
  };

  const handleSaveAll = () => {
    updateRewrites.mutate({ data: editRows }, {
      onSuccess: () => toast({ title: "Status rewrites saved" }),
      onError: () => toast({ title: "Save failed", variant: "destructive" }),
    });
  };

  const handleCreate = () => {
    if (!newSupplier || !newBranded) return;
    createRewrite.mutate({ data: { supplierStatus: newSupplier, brandedStatus: newBranded } }, {
      onSuccess: () => {
        setNewSupplier("");
        setNewBranded("");
        toast({ title: "Rule added" });
      },
    });
  };

  const handleDelete = (id: number) => {
    deleteRewrite.mutate({ id }, {
      onSuccess: () => toast({ title: "Rule deleted" }),
    });
  };

  const handleSaveCloudinary = () => {
    updateStealthCfg.mutate({ data: { cloudName, preset } }, {
      onSuccess: () => toast({ title: "Cloudinary config saved", description: "Image proxy updated. Cache refreshes in 5 min." }),
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-white flex items-center gap-2">
          <Shield className="w-6 h-6 text-primary" /> Stealth Configuration
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Zero-leak data layer — customers never see supplier information
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-card border border-green-500/20 rounded-2xl p-4 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-green-400 shrink-0" />
          <div>
            <p className="text-xs text-muted-foreground">Field Stripper</p>
            <p className="text-sm font-medium text-green-400">Active</p>
          </div>
        </div>
        <div className="bg-card border border-green-500/20 rounded-2xl p-4 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-green-400 shrink-0" />
          <div>
            <p className="text-xs text-muted-foreground">Status Rewriter</p>
            <p className="text-sm font-medium text-green-400">{rewrites?.length ?? 0} rules active</p>
          </div>
        </div>
        <div className={`bg-card border rounded-2xl p-4 flex items-center gap-3 ${cloudName ? 'border-green-500/20' : 'border-yellow-500/20'}`}>
          {cloudName ? (
            <CheckCircle2 className="w-5 h-5 text-green-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-yellow-400 shrink-0" />
          )}
          <div>
            <p className="text-xs text-muted-foreground">Image Proxy</p>
            <p className={`text-sm font-medium ${cloudName ? 'text-green-400' : 'text-yellow-400'}`}>
              {cloudName ? `Cloudinary: ${cloudName}` : "Local proxy (no Cloudinary)"}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <div className="bg-card border border-border rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-white font-semibold flex items-center gap-2">
                <ArrowRight className="w-4 h-4 text-primary" /> Status Rewrite Rules
              </h3>
              <button
                onClick={handleSaveAll}
                disabled={updateRewrites.isPending}
                className="text-xs bg-primary/10 text-primary border border-primary/20 px-3 py-1.5 rounded-lg flex items-center gap-1 hover:bg-primary/20 transition-colors disabled:opacity-50"
              >
                <Save className="w-3 h-3" />
                {updateRewrites.isPending ? "Saving…" : "Save All"}
              </button>
            </div>

            {isLoading ? <LoadingState /> : (
              <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                {editRows.map(row => (
                  <div key={row.id} className="flex items-center gap-2 group">
                    <div className="flex-1 grid grid-cols-2 gap-2">
                      <input
                        value={row.supplierStatus}
                        onChange={e => handleEdit(row.id, "supplierStatus", e.target.value)}
                        placeholder="Supplier status"
                        className="bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-primary w-full"
                      />
                      <input
                        value={row.brandedStatus}
                        onChange={e => handleEdit(row.id, "brandedStatus", e.target.value)}
                        placeholder="Branded label"
                        className="bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-primary w-full"
                      />
                    </div>
                    <button
                      onClick={() => handleDelete(row.id)}
                      className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-300 transition-all p-1 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-3 pt-3 border-t border-border">
              <p className="text-xs text-muted-foreground mb-2">Add new rule</p>
              <div className="flex gap-2">
                <input
                  value={newSupplier}
                  onChange={e => setNewSupplier(e.target.value)}
                  placeholder="Supplier status (e.g. departed_china)"
                  className="flex-1 bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-primary"
                />
                <input
                  value={newBranded}
                  onChange={e => setNewBranded(e.target.value)}
                  placeholder="Branded label"
                  className="flex-1 bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-primary"
                />
                <button
                  onClick={handleCreate}
                  disabled={!newSupplier || !newBranded || createRewrite.isPending}
                  className="bg-primary text-primary-foreground px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 disabled:opacity-50 shrink-0"
                >
                  <Plus className="w-3 h-3" /> Add
                </button>
              </div>
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl p-5">
            <h3 className="text-white font-semibold flex items-center gap-2 mb-4">
              <Lock className="w-4 h-4 text-primary" /> API Field Blocklist
            </h3>
            <p className="text-xs text-muted-foreground mb-3">These fields are stripped from ALL customer-facing API responses:</p>
            <div className="flex flex-wrap gap-2">
              {BLOCKED_FIELDS.map(f => (
                <span key={f} className="text-xs bg-red-500/10 text-red-400 border border-red-500/20 px-2.5 py-1 rounded-full font-mono">
                  {f}
                </span>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              Supplier cost, IDs, and links are stored only in internal DB columns and never passed to mobile app or customers.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="bg-card border border-border rounded-2xl p-5">
            <h3 className="text-white font-semibold flex items-center gap-2 mb-4">
              <Cloud className="w-4 h-4 text-primary" /> Cloudinary Image Proxy
            </h3>
            <p className="text-xs text-muted-foreground mb-4">
              Route all product images through Cloudinary to strip AliExpress watermarks, compress for mobile, and hide supplier domains.
            </p>
            {cfgLoading ? <LoadingState /> : (
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Cloud Name</label>
                  <input
                    value={cloudName}
                    onChange={e => setCloudName(e.target.value)}
                    placeholder="your-cloud-name"
                    className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-primary font-mono"
                  />
                  <p className="text-xs text-muted-foreground mt-1">Find in Cloudinary Dashboard → Settings → Cloud name</p>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Transform Preset</label>
                  <input
                    value={preset}
                    onChange={e => setPreset(e.target.value)}
                    placeholder="w_800,q_auto,f_auto"
                    className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-primary font-mono"
                  />
                  <p className="text-xs text-muted-foreground mt-1">Cloudinary transformation string applied to all fetched images</p>
                </div>

                {cloudName && (
                  <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-3">
                    <p className="text-xs text-green-400 font-mono break-all">
                      https://res.cloudinary.com/{cloudName}/image/fetch/{preset}/[supplier_url]
                    </p>
                  </div>
                )}

                <button
                  onClick={handleSaveCloudinary}
                  disabled={updateStealthCfg.isPending}
                  className="w-full bg-primary hover:bg-primary/90 text-primary-foreground py-2 rounded-xl text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {updateStealthCfg.isPending ? "Saving…" : "Save Cloudinary Config"}
                </button>
              </div>
            )}
          </div>

          <div className="bg-card border border-border rounded-2xl p-5">
            <h3 className="text-white font-semibold flex items-center gap-2 mb-4">
              <RefreshCw className="w-4 h-4 text-primary" /> Psychological Pricing Rules
            </h3>
            <p className="text-xs text-muted-foreground mb-3">
              Prices are automatically rounded to feel natural — applied on every API response:
            </p>
            <div className="space-y-3">
              {PRICING_RULES.map((rule, i) => (
                <div key={i} className="bg-background border border-border rounded-xl p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-primary">{rule.currency}</span>
                    <span className="text-xs text-green-400 font-mono">{rule.example}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">{rule.rule}</p>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              These rules are built in and apply automatically to all currency conversions.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
