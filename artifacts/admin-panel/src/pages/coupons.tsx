import { useState } from "react";
import { useAdminListCoupons, useAdminCreateCoupon, useAdminUpdateCoupon, useAdminDeleteCoupon, getAdminListCouponsQueryKey } from "@workspace/api-client-react";
import type { CouponRequestType } from "@workspace/api-client-react";
import { getAuthRequestOptions, formatCurrency } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Tag, Plus, Trash2, ToggleLeft, ToggleRight, Copy } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

type Coupon = { id: number; code: string; type: CouponRequestType; value: number; minOrderAmount: number | null; maxUsage: number | null; usageCount: number; expiresAt: string | null; isActive: boolean };

const BLANK: Partial<Coupon> = { code: '', type: 'percentage', value: 10, minOrderAmount: null, maxUsage: null, expiresAt: null, isActive: true };

export default function Coupons() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const reqOpts = getAuthRequestOptions();
  const queryKey = getAdminListCouponsQueryKey();

  const { data, isLoading } = useAdminListCoupons({ request: reqOpts });
  const createCoupon = useAdminCreateCoupon({ request: reqOpts, mutation: { onSuccess: () => qc.invalidateQueries({ queryKey }) } });
  const updateCoupon = useAdminUpdateCoupon({ request: reqOpts, mutation: { onSuccess: () => qc.invalidateQueries({ queryKey }) } });
  const deleteCoupon = useAdminDeleteCoupon({ request: reqOpts, mutation: { onSuccess: () => qc.invalidateQueries({ queryKey }) } });

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Partial<Coupon>>(BLANK);

  const handleSubmit = () => {
    if (!form.code || !form.type || form.value === undefined) return;
    createCoupon.mutate({ data: { code: form.code, type: form.type, value: form.value, minOrderAmount: form.minOrderAmount ?? undefined, maxUsage: form.maxUsage ?? undefined, expiresAt: form.expiresAt ?? undefined, isActive: form.isActive !== false } }, {
      onSuccess: () => { setShowForm(false); setForm(BLANK); toast({ title: 'Coupon created!' }); },
    });
  };

  const handleDelete = (id: number, code: string) => {
    if (!confirm(`Delete coupon "${code}"?`)) return;
    deleteCoupon.mutate({ id }, { onSuccess: () => toast({ title: 'Coupon deleted' }) });
  };

  const toggleActive = (c: Coupon) => {
    updateCoupon.mutate({ id: c.id, data: { code: c.code, type: c.type as CouponRequestType, value: c.value, minOrderAmount: c.minOrderAmount ?? undefined, maxUsage: c.maxUsage ?? undefined, expiresAt: c.expiresAt ?? undefined, isActive: !c.isActive } }, { onSuccess: () => qc.invalidateQueries({ queryKey }) });
  };

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    toast({ title: `Copied "${code}"` });
  };

  const genCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const code = Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    setForm(f => ({ ...f, code }));
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-white">Coupons</h1>
          <p className="text-muted-foreground text-sm mt-1">Manage discount codes and promotions</p>
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-2 shadow-lg shadow-primary/20 transition-all"
        >
          <Plus className="w-4 h-4" /> New Coupon
        </button>
      </div>

      {showForm && (
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <h3 className="text-white font-semibold">Create Coupon</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Coupon Code</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. SAVE20"
                  value={form.code ?? ''}
                  onChange={e => setForm(f => ({ ...f, code: e.target.value.toUpperCase() }))}
                  className="flex-1 bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary uppercase"
                />
                <button onClick={genCode} className="bg-card border border-border text-muted-foreground hover:text-white px-3 py-2 rounded-xl text-xs transition-colors">
                  Auto
                </button>
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Discount Type</label>
              <select
                value={form.type ?? 'percentage'}
                onChange={e => setForm(f => ({ ...f, type: e.target.value as CouponRequestType }))}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed Amount</option>
                <option value="free_shipping">Free Shipping</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">
                {form.type === 'percentage' ? 'Discount %' : 'Discount Amount'}
              </label>
              <input
                type="number"
                placeholder={form.type === 'percentage' ? '10' : '500'}
                value={form.value ?? ''}
                onChange={e => setForm(f => ({ ...f, value: parseFloat(e.target.value) }))}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Min Order Amount</label>
              <input
                type="number"
                placeholder="0 = no minimum"
                value={form.minOrderAmount ?? ''}
                onChange={e => setForm(f => ({ ...f, minOrderAmount: e.target.value ? parseFloat(e.target.value) : null }))}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Max Usage Limit</label>
              <input
                type="number"
                placeholder="blank = unlimited"
                value={form.maxUsage ?? ''}
                onChange={e => setForm(f => ({ ...f, maxUsage: e.target.value ? parseInt(e.target.value) : null }))}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Expiry Date</label>
              <input
                type="date"
                value={form.expiresAt?.split('T')[0] ?? ''}
                onChange={e => setForm(f => ({ ...f, expiresAt: e.target.value || null }))}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
              />
            </div>
          </div>
          <div className="flex gap-3">
            <button onClick={handleSubmit} disabled={!form.code || createCoupon.isPending} className="bg-primary text-primary-foreground px-5 py-2 rounded-xl text-sm font-medium disabled:opacity-50">
              {createCoupon.isPending ? 'Creating...' : 'Create Coupon'}
            </button>
            <button onClick={() => { setShowForm(false); setForm(BLANK); }} className="bg-card border border-border text-white px-4 py-2 rounded-xl text-sm">
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        {isLoading ? <LoadingState /> : !(data as Coupon[] | undefined)?.length ? (
          <EmptyState title="No coupons yet" description="Create discount codes to boost sales." />
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left text-xs text-muted-foreground font-medium px-5 py-3">CODE</th>
                <th className="text-left text-xs text-muted-foreground font-medium px-5 py-3">DISCOUNT</th>
                <th className="text-left text-xs text-muted-foreground font-medium px-5 py-3">USAGE</th>
                <th className="text-left text-xs text-muted-foreground font-medium px-5 py-3">EXPIRES</th>
                <th className="text-left text-xs text-muted-foreground font-medium px-5 py-3">STATUS</th>
                <th className="text-right text-xs text-muted-foreground font-medium px-5 py-3">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(data as Coupon[]).map(c => (
                <tr key={c.id} className="hover:bg-background/40 transition-colors">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <div className="bg-primary/10 border border-primary/20 rounded-lg px-2.5 py-1">
                        <span className="text-primary font-mono font-bold text-sm">{c.code}</span>
                      </div>
                      <button onClick={() => copyCode(c.code)} className="text-muted-foreground hover:text-white transition-colors">
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <span className="text-white text-sm">
                      {c.type === 'percentage' ? `${c.value}% off` : c.type === 'fixed' ? `${formatCurrency(c.value)} off` : 'Free Shipping'}
                    </span>
                    {c.minOrderAmount && <p className="text-muted-foreground text-xs">Min: {formatCurrency(c.minOrderAmount)}</p>}
                  </td>
                  <td className="px-5 py-4">
                    <span className="text-muted-foreground text-sm">{c.usageCount}{c.maxUsage ? `/${c.maxUsage}` : ''}</span>
                  </td>
                  <td className="px-5 py-4">
                    <span className="text-muted-foreground text-sm">
                      {c.expiresAt ? new Date(c.expiresAt).toLocaleDateString() : 'Never'}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <button onClick={() => toggleActive(c)} className="transition-colors">
                      {c.isActive
                        ? <span className="text-xs bg-green-500/10 text-green-400 border border-green-500/20 px-2 py-0.5 rounded-full">Active</span>
                        : <span className="text-xs bg-muted/10 text-muted-foreground border border-border px-2 py-0.5 rounded-full">Inactive</span>}
                    </button>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end">
                      <button onClick={() => handleDelete(c.id, c.code)} className="p-1.5 hover:bg-background rounded-lg text-muted-foreground hover:text-red-400 transition-colors">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
