import { useState } from "react";
import { useAdminListCategories, useAdminCreateCategory, useAdminUpdateCategory, useAdminDeleteCategory, getAdminListCategoriesQueryKey } from "@workspace/api-client-react";
import { getAuthRequestOptions } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Grid3X3, Plus, Edit2, Trash2, Eye, EyeOff, Check, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

type Category = { id: number; name: string; iconUrl: string | null; color: string | null; sortOrder: number; isVisible: boolean; productCount: number };

const PRESET_COLORS = ['#FF6B35', '#3B82F6', '#22C55E', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4', '#EF4444'];

export default function Categories() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const reqOpts = getAuthRequestOptions();
  const queryKey = getAdminListCategoriesQueryKey();

  const { data, isLoading } = useAdminListCategories({ request: reqOpts });
  const createCat = useAdminCreateCategory({ request: reqOpts, mutation: { onSuccess: () => qc.invalidateQueries({ queryKey }) } });
  const updateCat = useAdminUpdateCategory({ request: reqOpts, mutation: { onSuccess: () => qc.invalidateQueries({ queryKey }) } });
  const deleteCat = useAdminDeleteCategory({ request: reqOpts, mutation: { onSuccess: () => qc.invalidateQueries({ queryKey }) } });

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(PRESET_COLORS[0]);

  const startEdit = (cat: Category) => {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditColor(cat.color ?? '');
  };

  const saveEdit = (id: number) => {
    updateCat.mutate({ id, data: { name: editName, color: editColor || null } }, {
      onSuccess: () => { setEditingId(null); toast({ title: 'Category updated' }); },
    });
  };

  const handleCreate = () => {
    if (!newName.trim()) return;
    createCat.mutate({ data: { name: newName.trim(), color: newColor } }, {
      onSuccess: () => { setShowAdd(false); setNewName(''); toast({ title: 'Category created' }); },
    });
  };

  const handleDelete = (id: number, name: string) => {
    if (!confirm(`Delete category "${name}"? Products won't be deleted.`)) return;
    deleteCat.mutate({ id }, { onSuccess: () => toast({ title: 'Category deleted' }) });
  };

  const toggleVisibility = (cat: Category) => {
    updateCat.mutate({ id: cat.id, data: { name: cat.name, iconUrl: cat.iconUrl ?? undefined, color: cat.color ?? undefined, sortOrder: cat.sortOrder, isVisible: !cat.isVisible } });
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-white">Categories</h1>
          <p className="text-muted-foreground text-sm mt-1">Organize your products into categories</p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-2 shadow-lg shadow-primary/20 transition-all"
        >
          <Plus className="w-4 h-4" /> Add Category
        </button>
      </div>

      {showAdd && (
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <h3 className="text-white font-semibold">New Category</h3>
          <div className="flex gap-3">
            <input
              type="text"
              placeholder="Category name..."
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
              className="flex-1 bg-background border border-border rounded-xl px-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
              autoFocus
            />
          </div>
          <div>
            <p className="text-muted-foreground text-xs mb-2">Color</p>
            <div className="flex gap-2">
              {PRESET_COLORS.map(c => (
                <button
                  key={c}
                  onClick={() => setNewColor(c)}
                  className={`w-7 h-7 rounded-full border-2 transition-all ${newColor === c ? 'border-white scale-110' : 'border-transparent'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
          <div className="flex gap-3">
            <button onClick={handleCreate} disabled={!newName.trim()} className="bg-primary text-primary-foreground px-4 py-2 rounded-xl text-sm font-medium disabled:opacity-50">
              Create
            </button>
            <button onClick={() => { setShowAdd(false); setNewName(''); }} className="bg-card border border-border text-white px-4 py-2 rounded-xl text-sm">
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        {isLoading ? (
          <LoadingState />
        ) : !data?.length ? (
          <EmptyState title="No categories yet" description="Create your first category to organize products." />
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left text-xs text-muted-foreground font-medium px-5 py-3">CATEGORY</th>
                <th className="text-left text-xs text-muted-foreground font-medium px-5 py-3">PRODUCTS</th>
                <th className="text-left text-xs text-muted-foreground font-medium px-5 py-3">COLOR</th>
                <th className="text-left text-xs text-muted-foreground font-medium px-5 py-3">VISIBLE</th>
                <th className="text-right text-xs text-muted-foreground font-medium px-5 py-3">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(data as Category[]).map((cat) => (
                <tr key={cat.id} className="hover:bg-background/40 transition-colors">
                  <td className="px-5 py-4">
                    {editingId === cat.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && saveEdit(cat.id)}
                          className="bg-background border border-border rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-primary w-40"
                          autoFocus
                        />
                        <div className="flex gap-1">
                          {PRESET_COLORS.map(c => (
                            <button key={c} onClick={() => setEditColor(c)} className={`w-5 h-5 rounded-full border ${editColor === c ? 'border-white' : 'border-transparent'}`} style={{ backgroundColor: c }} />
                          ))}
                        </div>
                        <button onClick={() => saveEdit(cat.id)} className="text-green-400 hover:text-green-300">
                          <Check className="w-4 h-4" />
                        </button>
                        <button onClick={() => setEditingId(null)} className="text-muted-foreground hover:text-white">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: (cat.color ?? '#FF6B35') + '20' }}>
                          <Grid3X3 className="w-4 h-4" style={{ color: cat.color ?? '#FF6B35' }} />
                        </div>
                        <span className="text-white font-medium text-sm">{cat.name}</span>
                      </div>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <span className="text-muted-foreground text-sm">{cat.productCount} products</span>
                  </td>
                  <td className="px-5 py-4">
                    {cat.color ? (
                      <div className="flex items-center gap-2">
                        <div className="w-4 h-4 rounded-full" style={{ backgroundColor: cat.color }} />
                        <span className="text-muted-foreground text-xs">{cat.color}</span>
                      </div>
                    ) : <span className="text-muted-foreground text-xs">None</span>}
                  </td>
                  <td className="px-5 py-4">
                    <button onClick={() => toggleVisibility(cat)} className="transition-colors">
                      {cat.isVisible
                        ? <Eye className="w-4 h-4 text-green-400" />
                        : <EyeOff className="w-4 h-4 text-muted-foreground" />}
                    </button>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center justify-end gap-2">
                      <button onClick={() => startEdit(cat)} className="p-1.5 hover:bg-background rounded-lg text-muted-foreground hover:text-white transition-colors">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(cat.id, cat.name)} className="p-1.5 hover:bg-background rounded-lg text-muted-foreground hover:text-red-400 transition-colors">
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
