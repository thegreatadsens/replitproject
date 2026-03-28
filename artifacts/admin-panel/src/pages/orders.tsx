import { useAdminListOrders } from "@workspace/api-client-react";
import { getAuthToken, getAuthRequestOptions, formatCurrency } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { format } from "date-fns";
import { ShoppingCart, Search, FileText, ExternalLink } from "lucide-react";
import { useState, useRef, useEffect } from "react";

type OrderType = "all" | "own" | "dropship" | "mixed";

const TYPE_LABELS: Record<OrderType, string> = {
  all: "All Types",
  own: "Own Stock",
  dropship: "Dropship",
  mixed: "Mixed",
};

const TYPE_COLORS: Record<string, string> = {
  own: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  dropship: "bg-violet-500/10 text-violet-400 border-violet-500/20",
  mixed: "bg-amber-500/10 text-amber-400 border-amber-500/20",
};

function downloadPickPackPdf(orderId: number) {
  const token = getAuthToken();
  const baseUrl = import.meta.env.BASE_URL.replace(/\/$/, "");
  fetch(`${baseUrl}/api/admin/orders/${orderId}/pickpack`, {
    headers: { Authorization: token ? `Bearer ${token}` : "" },
  })
    .then(res => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.blob();
    })
    .then(blob => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pickpack-order-${orderId}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    })
    .catch(err => alert(`Failed to download: ${err.message}`));
}

export default function Orders() {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<OrderType>("all");
  const [showFilter, setShowFilter] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);

  const { data, isLoading } = useAdminListOrders({ limit: 200 }, { request: getAuthRequestOptions() });

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) setShowFilter(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'placed': return 'bg-blue-500/10 text-blue-400 border-blue-500/20';
      case 'processing': return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
      case 'shipped': return 'bg-purple-500/10 text-purple-400 border-purple-500/20';
      case 'delivered': return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
      case 'cancelled': return 'bg-red-500/10 text-red-400 border-red-500/20';
      default: return 'bg-background border-border text-muted-foreground';
    }
  };

  const filtered = (data?.items ?? []).filter(o => {
    const matchSearch = !search ||
      String(o.id).includes(search) ||
      o.customerName.toLowerCase().includes(search.toLowerCase()) ||
      o.customerEmail.toLowerCase().includes(search.toLowerCase()) ||
      ((o as { woocommerceOrderId?: number }).woocommerceOrderId && String((o as { woocommerceOrderId?: number }).woocommerceOrderId).includes(search));
    const matchType = typeFilter === "all" || o.type === typeFilter;
    return matchSearch && matchType;
  });

  const counts: Record<string, number> = { all: data?.items.length ?? 0 };
  for (const item of data?.items ?? []) {
    counts[item.type] = (counts[item.type] ?? 0) + 1;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-white">Orders</h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            {filtered.length} order{filtered.length !== 1 ? 's' : ''}
            {typeFilter !== 'all' ? ` · ${TYPE_LABELS[typeFilter]}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search orders, WC ID..."
              className="w-full bg-card border border-border rounded-xl pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/50"
            />
          </div>
          <div className="relative" ref={filterRef}>
            <button
              onClick={() => setShowFilter(v => !v)}
              className={`bg-card border rounded-xl px-4 py-2 text-sm font-medium transition-all flex items-center gap-2 ${typeFilter !== 'all' ? 'border-primary text-primary' : 'border-border hover:bg-white/5 text-white'}`}
            >
              <ShoppingCart className="w-4 h-4" />
              {TYPE_LABELS[typeFilter]}
            </button>
            {showFilter && (
              <div className="absolute right-0 top-full mt-2 z-50 bg-card border border-border rounded-xl shadow-xl min-w-[180px] overflow-hidden">
                {(["all", "own", "dropship", "mixed"] as OrderType[]).map(t => (
                  <button
                    key={t}
                    onClick={() => { setTypeFilter(t); setShowFilter(false); }}
                    className={`w-full flex items-center justify-between px-4 py-2.5 text-sm transition-colors ${typeFilter === t ? 'bg-primary/10 text-primary' : 'text-white hover:bg-white/5'}`}
                  >
                    <span>{TYPE_LABELS[t]}</span>
                    <span className="text-xs text-muted-foreground ml-4">{counts[t] ?? 0}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(["all", "own", "dropship", "mixed"] as OrderType[]).map(t => (
          <button
            key={t}
            onClick={() => setTypeFilter(t)}
            className={`rounded-xl p-4 border text-left transition-all ${typeFilter === t ? 'border-primary bg-primary/10' : 'border-border bg-card hover:bg-white/5'}`}
          >
            <div className={`text-xl font-bold ${typeFilter === t ? 'text-primary' : 'text-white'}`}>{counts[t] ?? 0}</div>
            <div className="text-xs text-muted-foreground mt-0.5">{TYPE_LABELS[t]}</div>
          </button>
        ))}
      </div>

      <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
        {isLoading ? (
          <LoadingState />
        ) : !filtered.length ? (
          <EmptyState title="No orders found" description={typeFilter !== 'all' ? `No ${TYPE_LABELS[typeFilter]} orders yet.` : "Orders placed in the app will appear here."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-muted-foreground uppercase bg-background/50 border-b border-border">
                <tr>
                  <th className="px-5 py-4 whitespace-nowrap">Order #</th>
                  <th className="px-5 py-4">Customer</th>
                  <th className="px-5 py-4 whitespace-nowrap">Date</th>
                  <th className="px-5 py-4">Type</th>
                  <th className="px-5 py-4 whitespace-nowrap">WC Order</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4 text-right whitespace-nowrap">Total</th>
                  <th className="px-5 py-4 text-center">Slip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filtered.map((order) => {
                  const wooId = (order as { woocommerceOrderId?: number }).woocommerceOrderId;
                  return (
                    <tr key={order.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-5 py-4 font-medium text-white whitespace-nowrap">#{order.id}</td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-white">{order.customerName}</p>
                        <p className="text-xs text-muted-foreground">{order.customerEmail}</p>
                      </td>
                      <td className="px-5 py-4 text-muted-foreground whitespace-nowrap">
                        {format(new Date(order.createdAt), "MMM d, yyyy")}
                      </td>
                      <td className="px-5 py-4">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${TYPE_COLORS[order.type] ?? 'bg-background border-border text-muted-foreground'}`}>
                          {order.type}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        {wooId ? (
                          <span className="inline-flex items-center gap-1 text-xs font-mono text-violet-400 bg-violet-500/10 border border-violet-500/20 px-2 py-0.5 rounded">
                            <ExternalLink className="w-3 h-3" />
                            #{wooId}
                          </span>
                        ) : (
                          <span className="text-muted-foreground/40 text-xs">—</span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(order.status)}`}>
                          {order.status}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="font-bold text-white">{formatCurrency(order.total)}</div>
                        {order.profit != null && (
                          <div className="text-xs text-emerald-400 mt-0.5">+{formatCurrency(order.profit)}</div>
                        )}
                      </td>
                      <td className="px-5 py-4 text-center">
                        <button
                          onClick={() => downloadPickPackPdf(order.id)}
                          title="Download Pick & Pack Slip"
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-background hover:bg-primary/10 border border-border hover:border-primary/40 text-muted-foreground hover:text-primary transition-all"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
