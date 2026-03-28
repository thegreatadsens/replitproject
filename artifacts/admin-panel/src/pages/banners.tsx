import { useState } from "react";
import { useAdminListBanners, useAdminCreateBanner, useAdminUpdateBanner, useAdminDeleteBanner, getAdminListBannersQueryKey } from "@workspace/api-client-react";
import type { BannerRequestLinkType } from "@workspace/api-client-react";
import { getAuthRequestOptions } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Image as ImageIcon, Plus, Trash2, Eye, EyeOff, Edit2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

const toLinkType = (v: string): BannerRequestLinkType =>
  v === 'product' || v === 'category' || v === 'url' ? v : null;

type Banner = { id: number; title: string | null; subtitle: string | null; imageUrl: string; linkType: string; linkValue: string | null; sortOrder: number; isActive: boolean };

const BLANK = { title: '', subtitle: '', imageUrl: '', linkType: 'product', linkValue: '', sortOrder: 0, isActive: true };

export default function Banners() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const reqOpts = getAuthRequestOptions();
  const queryKey = getAdminListBannersQueryKey();

  const { data, isLoading } = useAdminListBanners({ request: reqOpts });
  const createBanner = useAdminCreateBanner({ request: reqOpts, mutation: { onSuccess: () => qc.invalidateQueries({ queryKey }) } });
  const updateBanner = useAdminUpdateBanner({ request: reqOpts, mutation: { onSuccess: () => qc.invalidateQueries({ queryKey }) } });
  const deleteBanner = useAdminDeleteBanner({ request: reqOpts, mutation: { onSuccess: () => qc.invalidateQueries({ queryKey }) } });

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ ...BLANK });

  const handleSubmit = () => {
    if (!form.imageUrl) return;
    const payload = { imageUrl: form.imageUrl, title: form.title || undefined, subtitle: form.subtitle || undefined, linkType: toLinkType(form.linkType), linkValue: form.linkValue || undefined, sortOrder: form.sortOrder, isActive: form.isActive };
    if (editingId !== null) {
      updateBanner.mutate({ id: editingId, data: payload }, {
        onSuccess: () => { setShowForm(false); setEditingId(null); setForm({ ...BLANK }); toast({ title: 'Banner updated' }); },
      });
    } else {
      createBanner.mutate({ data: payload }, {
        onSuccess: () => { setShowForm(false); setForm({ ...BLANK }); toast({ title: 'Banner created!' }); },
      });
    }
  };

  const startEdit = (b: Banner) => {
    setForm({ title: b.title ?? '', subtitle: b.subtitle ?? '', imageUrl: b.imageUrl, linkType: b.linkType, linkValue: b.linkValue ?? '', sortOrder: b.sortOrder, isActive: b.isActive });
    setEditingId(b.id);
    setShowForm(true);
  };

  const toggleActive = (b: Banner) => {
    updateBanner.mutate({ id: b.id, data: { imageUrl: b.imageUrl, linkType: toLinkType(b.linkType), linkValue: b.linkValue ?? undefined, sortOrder: b.sortOrder, isActive: !b.isActive } }, { onSuccess: () => qc.invalidateQueries({ queryKey }) });
  };

  const handleDelete = (id: number) => {
    if (!confirm('Delete this banner?')) return;
    deleteBanner.mutate({ id }, { onSuccess: () => toast({ title: 'Banner deleted' }) });
  };

  const UNSPLASH_SAMPLES = [
    'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=800',
    'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=800',
    'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=800',
    'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=800',
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-white">Banners</h1>
          <p className="text-muted-foreground text-sm mt-1">Manage promotional banners on the mobile app home screen</p>
        </div>
        <button
          onClick={() => { setShowForm(true); setEditingId(null); setForm({ ...BLANK }); }}
          className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-2 shadow-lg shadow-primary/20 transition-all"
        >
          <Plus className="w-4 h-4" /> Add Banner
        </button>
      </div>

      {showForm && (
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <h3 className="text-white font-semibold">{editingId ? 'Edit Banner' : 'New Banner'}</h3>
          
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">Image URL</label>
            <input
              type="url"
              placeholder="https://..."
              value={form.imageUrl}
              onChange={e => setForm(f => ({ ...f, imageUrl: e.target.value }))}
              className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
            />
            <div className="flex gap-2 mt-2">
              <p className="text-xs text-muted-foreground">Quick samples:</p>
              {UNSPLASH_SAMPLES.map((url, i) => (
                <button key={i} onClick={() => setForm(f => ({ ...f, imageUrl: url }))} className="text-xs text-primary hover:underline">
                  Sample {i + 1}
                </button>
              ))}
            </div>
          </div>

          {form.imageUrl && (
            <div className="rounded-xl overflow-hidden h-32 bg-background">
              <img src={form.imageUrl} alt="Preview" className="w-full h-full object-cover" onError={() => {}} />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Title (optional)</label>
              <input
                type="text"
                placeholder="Flash Sale!"
                value={form.title}
                onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Subtitle (optional)</label>
              <input
                type="text"
                placeholder="Up to 50% off"
                value={form.subtitle}
                onChange={e => setForm(f => ({ ...f, subtitle: e.target.value }))}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Link Type</label>
              <select
                value={form.linkType}
                onChange={e => setForm(f => ({ ...f, linkType: e.target.value }))}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
              >
                <option value="product">Product</option>
                <option value="category">Category</option>
                <option value="url">External URL</option>
                <option value="none">No Link</option>
              </select>
            </div>
            {form.linkType !== 'none' && (
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">
                  {form.linkType === 'product' ? 'Product ID' : form.linkType === 'category' ? 'Category ID' : 'URL'}
                </label>
                <input
                  type="text"
                  placeholder={form.linkType === 'url' ? 'https://...' : 'ID...'}
                  value={form.linkValue}
                  onChange={e => setForm(f => ({ ...f, linkValue: e.target.value }))}
                  className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
                />
              </div>
            )}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Sort Order</label>
              <input
                type="number"
                value={form.sortOrder}
                onChange={e => setForm(f => ({ ...f, sortOrder: parseInt(e.target.value) }))}
                className="w-full bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="flex gap-3">
            <button onClick={handleSubmit} disabled={!form.imageUrl} className="bg-primary text-primary-foreground px-5 py-2 rounded-xl text-sm font-medium disabled:opacity-50">
              {editingId ? 'Update Banner' : 'Create Banner'}
            </button>
            <button onClick={() => { setShowForm(false); setEditingId(null); }} className="bg-card border border-border text-white px-4 py-2 rounded-xl text-sm">
              Cancel
            </button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="bg-card border border-border rounded-2xl"><LoadingState /></div>
      ) : !(data as Banner[] | undefined)?.length ? (
        <div className="bg-card border border-border rounded-2xl">
          <EmptyState title="No banners yet" description="Add banners to your mobile app home screen." />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {(data as Banner[]).map(banner => (
            <div key={banner.id} className={`bg-card border rounded-2xl overflow-hidden transition-all ${banner.isActive ? 'border-border' : 'border-border/50 opacity-60'}`}>
              <div className="h-36 bg-background overflow-hidden relative">
                {banner.imageUrl ? (
                  <img src={banner.imageUrl} alt={banner.title ?? 'Banner'} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <ImageIcon className="w-8 h-8 text-muted-foreground" />
                  </div>
                )}
                {(banner.title || banner.subtitle) && (
                  <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-3">
                    {banner.title && <p className="text-white text-sm font-bold">{banner.title}</p>}
                    {banner.subtitle && <p className="text-white/80 text-xs">{banner.subtitle}</p>}
                  </div>
                )}
              </div>
              <div className="p-3 flex items-center justify-between">
                <div>
                  <span className="text-xs text-muted-foreground capitalize">{banner.linkType}</span>
                  {banner.linkValue && <span className="text-xs text-muted-foreground"> → {banner.linkValue}</span>}
                </div>
                <div className="flex gap-1">
                  <button onClick={() => toggleActive(banner)} className="p-1.5 hover:bg-background rounded-lg text-muted-foreground hover:text-white transition-colors">
                    {banner.isActive ? <Eye className="w-4 h-4 text-green-400" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                  <button onClick={() => startEdit(banner)} className="p-1.5 hover:bg-background rounded-lg text-muted-foreground hover:text-white transition-colors">
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button onClick={() => handleDelete(banner.id)} className="p-1.5 hover:bg-background rounded-lg text-muted-foreground hover:text-red-400 transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
