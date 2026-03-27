import { useState } from "react";
import { useAdminListProducts, useAdminUpdateProduct } from "@workspace/api-client-react";
import { getAuthRequestOptions, formatCurrency } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Package, Search, Filter, Edit, Eye, EyeOff, Star } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

export default function Products() {
  const [tab, setTab] = useState<"dropship" | "own">("dropship");
  const [search, setSearch] = useState("");
  
  const { data, isLoading } = useAdminListProducts(
    { type: tab, search: search || null, limit: 50 },
    { request: getAuthRequestOptions() }
  );

  const queryClient = useQueryClient();
  const updateProduct = useAdminUpdateProduct({
    request: getAuthRequestOptions(),
    mutation: {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/admin/products"] })
    }
  });

  const toggleVisibility = (id: number, current: boolean) => {
    updateProduct.mutate({ id, data: { isVisible: !current } });
  };

  const toggleFeatured = (id: number, current: boolean) => {
    updateProduct.mutate({ id, data: { isFeatured: !current } });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex bg-background border border-border rounded-xl p-1">
          <button
            onClick={() => setTab("dropship")}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              tab === "dropship" ? "bg-card text-white shadow" : "text-muted-foreground hover:text-white"
            }`}
          >
            Dropshipping (WP)
          </button>
          <button
            onClick={() => setTab("own")}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              tab === "own" ? "bg-card text-white shadow" : "text-muted-foreground hover:text-white"
            }`}
          >
            Own Inventory
          </button>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input 
              type="text" 
              placeholder="Search products..." 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-card border border-border rounded-xl pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/50"
            />
          </div>
          {tab === "own" && (
            <button className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-xl text-sm font-medium shadow-lg shadow-primary/20 transition-all flex items-center gap-2">
              <Package className="w-4 h-4" />
              Add Product
            </button>
          )}
        </div>
      </div>

      <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
        {isLoading ? (
          <LoadingState />
        ) : !data?.items.length ? (
          <EmptyState title="No products found" description="Adjust your search or add new products." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-muted-foreground uppercase bg-background/50 border-b border-border">
                <tr>
                  <th className="px-6 py-4">Product</th>
                  <th className="px-6 py-4">Price / Cost</th>
                  <th className="px-6 py-4">Stock</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {data.items.map((product) => (
                  <tr key={product.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-lg bg-background border border-border overflow-hidden shrink-0">
                          {product.images[0] ? (
                            <img src={product.images[0]} alt={product.title} className="w-full h-full object-cover" />
                          ) : (
                            <Package className="w-6 h-6 text-muted-foreground m-auto mt-3" />
                          )}
                        </div>
                        <div>
                          <p className="font-medium text-white line-clamp-1">{product.customTitle || product.title}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">ID: {product.id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium text-white">{formatCurrency(product.price)}</div>
                      {product.type === 'dropship' && product.alidropshipCost && (
                        <div className="text-xs text-muted-foreground mt-0.5">Cost: {formatCurrency(product.alidropshipCost)} ({product.profitMargin}%)</div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${product.inStock ? 'bg-emerald-500/10 text-emerald-400' : 'bg-destructive/10 text-destructive'}`}>
                        {product.inStock ? `${product.stockQty} in stock` : 'Out of stock'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button 
                          onClick={() => toggleVisibility(product.id, product.isVisible)}
                          className={`p-1.5 rounded-md border transition-all ${product.isVisible ? 'bg-blue-500/10 border-blue-500/20 text-blue-400' : 'bg-background border-border text-muted-foreground hover:text-white'}`}
                          title={product.isVisible ? "Visible in app" : "Hidden"}
                        >
                          {product.isVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                        </button>
                        <button 
                          onClick={() => toggleFeatured(product.id, product.isFeatured)}
                          className={`p-1.5 rounded-md border transition-all ${product.isFeatured ? 'bg-amber-500/10 border-amber-500/20 text-amber-400' : 'bg-background border-border text-muted-foreground hover:text-white'}`}
                          title="Featured"
                        >
                          <Star className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button className="p-2 text-muted-foreground hover:text-white hover:bg-white/5 rounded-lg transition-colors inline-flex items-center gap-2">
                        <Edit className="w-4 h-4" />
                        <span className="sr-only sm:not-sr-only text-xs">Edit</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
