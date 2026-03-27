import { useState } from "react";
import { useAdminListShippingZones, useAdminCreateShippingZone, useAdminUpdateShippingZone, useAdminDeleteShippingZone, getAdminListShippingZonesQueryKey } from "@workspace/api-client-react";
import { getAuthRequestOptions, formatCurrency } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Globe, Plus, Trash2, Edit2, Check, X, Truck } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

type Zone = { id: number; name: string; countries: string[]; deliveryDaysMin: number; deliveryDaysMax: number; shippingCost: number; freeShippingThreshold: number | null };

const BLANK: Partial<Zone> = { name: '', countries: [], deliveryDaysMin: 3, deliveryDaysMax: 7, shippingCost: 0, freeShippingThreshold: null };

const COUNTRY_OPTIONS = [
  { code: 'PK', name: 'Pakistan' },
  { code: 'US', name: 'United States' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'CA', name: 'Canada' },
  { code: 'AU', name: 'Australia' },
  { code: 'AE', name: 'UAE' },
  { code: 'SA', name: 'Saudi Arabia' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
  { code: 'ALL', name: 'Worldwide' },
];

export default function Shipping() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const reqOpts = getAuthRequestOptions();
  const queryKey = getAdminListShippingZonesQueryKey();

  const { data, isLoading } = useAdminListShippingZones({ request: reqOpts });
  const createZone = useAdminCreateShippingZone({ request: reqOpts, mutation: { onSuccess: () => qc.invalidateQueries({ queryKey }) } });
  const updateZone = useAdminUpdateShippingZone({ request: reqOpts, mutation: { onSuccess: () => qc.invalidateQueries({ queryKey }) } });
  const deleteZone = useAdminDeleteShippingZone({ request: reqOpts, mutation: { onSuccess: () => qc.invalidateQueries({ queryKey }) } });

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Partial<Zone>>(BLANK);
  const [editingId, setEditingId] = useState<number | null>(null);

  const toggleCountry = (code: string) => {
    setForm(f => {
      const countries = f.countries ?? [];
      if (countries.includes(code)) return { ...f, countries: countries.filter(c => c !== code) };
      return { ...f, countries: [...countries, code] };
    });
  };

  const handleSubmit = () => {
    if (!form.name) return;
    if (editingId !== null) {
      updateZone.mutate({ id: editingId, data: { name: form.name, countries: form.countries, deliveryDaysMin: form.deliveryDaysMin, deliveryDaysMax: form.deliveryDaysMax, shippingCost: form.shippingCost, freeShippingThreshold: form.freeShippingThreshold ?? undefined } }, {
        onSuccess: () => { setEditingId(null); setShowForm(false); setForm(BLANK); toast({ title: 'Shipping zone updated' }); },
      });
    } else {
      createZone.mutate({ data: { name: form.name, countries: form.countries, deliveryDaysMin: form.deliveryDaysMin, deliveryDaysMax: form.deliveryDaysMax, shippingCost: form.shippingCost, freeShippingThreshold: form.freeShippingThreshold ?? undefined } }, {
        onSuccess: () => { setShowForm(false); setForm(BLANK); toast({ title: 'Shipping zone created' }); },
      });
    }
  };

  const startEdit = (zone: Zone) => {
    setForm({ ...zone });
    setEditingId(zone.id);
    setShowForm(true);
  };

  const handleDelete = (id: number, name: string) => {
    if (!confirm(`Delete shipping zone "${name}"?`)) return;
    deleteZone.mutate({ id }, { onSuccess: () => toast({ title: 'Shipping zone deleted' }) });
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-white">Shipping Zones</h1>
          <p className="text-muted-foreground text-sm mt-1">Configure delivery regions and shipping costs</p>
        </div>
        <button
          onClick={() => { setShowForm(true); setEditingId(null); setForm(BLANK); }}
          className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-2 shadow-lg shadow-primary/20 transition-all"
        >
          <Plus className="w-4 h-4" /> Add Zone
        </button>
      </div>

      {showForm && (
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <h3 className="text-white font-semibold">{editingId ? 'Edit Zone' : 'New Shipping Zone'}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="text-xs text-muted-foreground mb-1 block">Zone Name</label>
              <input
                type="text"
                placeholder="e.g. Pakistan Express, International"
                value={form.name ?? ''}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Min Delivery Days</label>
              <input
                type="number"
                value={form.deliveryDaysMin ?? 3}
                onChange={e => setForm(f => ({ ...f, deliveryDaysMin: parseInt(e.target.value) }))}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Max Delivery Days</label>
              <input
                type="number"
                value={form.deliveryDaysMax ?? 7}
                onChange={e => setForm(f => ({ ...f, deliveryDaysMax: parseInt(e.target.value) }))}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Shipping Cost (PKR)</label>
              <input
                type="number"
                value={form.shippingCost ?? 0}
                onChange={e => setForm(f => ({ ...f, shippingCost: parseFloat(e.target.value) }))}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Free Shipping Above (blank = never)</label>
              <input
                type="number"
                placeholder="e.g. 5000"
                value={form.freeShippingThreshold ?? ''}
                onChange={e => setForm(f => ({ ...f, freeShippingThreshold: e.target.value ? parseFloat(e.target.value) : null }))}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs text-muted-foreground mb-2 block">Countries</label>
              <div className="flex flex-wrap gap-2">
                {COUNTRY_OPTIONS.map(c => (
                  <button
                    key={c.code}
                    onClick={() => toggleCountry(c.code)}
                    className={`px-3 py-1.5 rounded-lg text-xs border transition-all ${(form.countries ?? []).includes(c.code) ? 'bg-primary/10 border-primary text-primary' : 'bg-background border-border text-muted-foreground hover:text-white'}`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="flex gap-3">
            <button onClick={handleSubmit} disabled={!form.name} className="bg-primary text-primary-foreground px-5 py-2 rounded-xl text-sm font-medium disabled:opacity-50">
              {editingId ? 'Update Zone' : 'Create Zone'}
            </button>
            <button onClick={() => { setShowForm(false); setEditingId(null); setForm(BLANK); }} className="bg-card border border-border text-white px-4 py-2 rounded-xl text-sm">
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {isLoading ? (
          <div className="col-span-full"><LoadingState /></div>
        ) : !(data as Zone[] | undefined)?.length ? (
          <div className="col-span-full bg-card border border-border rounded-2xl">
            <EmptyState title="No shipping zones" description="Add shipping zones to enable checkout." />
          </div>
        ) : (
          (data as Zone[]).map(zone => (
            <div key={zone.id} className="bg-card border border-border rounded-2xl p-5 space-y-3">
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                    <Truck className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h4 className="text-white font-semibold">{zone.name}</h4>
                    <p className="text-muted-foreground text-xs">{zone.deliveryDaysMin}–{zone.deliveryDaysMax} days</p>
                  </div>
                </div>
                <div className="flex gap-1">
                  <button onClick={() => startEdit(zone)} className="p-1.5 hover:bg-background rounded-lg text-muted-foreground hover:text-white transition-colors">
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button onClick={() => handleDelete(zone.id, zone.name)} className="p-1.5 hover:bg-background rounded-lg text-muted-foreground hover:text-red-400 transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-muted-foreground text-sm">Shipping Cost</span>
                  <span className="text-white text-sm font-medium">{zone.shippingCost === 0 ? 'Free' : formatCurrency(zone.shippingCost)}</span>
                </div>
                {zone.freeShippingThreshold && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground text-sm">Free above</span>
                    <span className="text-green-400 text-sm">{formatCurrency(zone.freeShippingThreshold)}</span>
                  </div>
                )}
                {zone.countries.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {zone.countries.map(c => (
                      <span key={c} className="text-xs bg-background border border-border text-muted-foreground px-2 py-0.5 rounded">
                        {COUNTRY_OPTIONS.find(o => o.code === c)?.name ?? c}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
