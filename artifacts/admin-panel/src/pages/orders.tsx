import { useAdminListOrders } from "@workspace/api-client-react";
import { getAuthToken, getAuthRequestOptions, formatCurrency } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { format } from "date-fns";
import { ShoppingCart, Search, Filter, FileText } from "lucide-react";
import { useState } from "react";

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
  const { data, isLoading } = useAdminListOrders({ limit: 100 }, { request: getAuthRequestOptions() });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'placed': return 'bg-blue-500/10 text-blue-400 border-blue-500/20';
      case 'processing': return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
      case 'shipped': return 'bg-purple-500/10 text-purple-400 border-purple-500/20';
      case 'delivered': return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
      default: return 'bg-background border-border text-muted-foreground';
    }
  };

  const filtered = data?.items.filter(o =>
    !search ||
    String(o.id).includes(search) ||
    o.customerName.toLowerCase().includes(search.toLowerCase()) ||
    o.customerEmail.toLowerCase().includes(search.toLowerCase())
  ) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-2xl font-display font-bold text-white">Orders</h1>
        
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input 
              type="text" 
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search orders..." 
              className="w-full bg-card border border-border rounded-xl pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/50"
            />
          </div>
          <button className="bg-card border border-border hover:bg-white/5 text-white px-4 py-2 rounded-xl text-sm font-medium transition-all flex items-center gap-2">
            <Filter className="w-4 h-4" />
            Filter
          </button>
        </div>
      </div>

      <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
        {isLoading ? (
          <LoadingState />
        ) : !filtered.length ? (
          <EmptyState title="No orders yet" description="Orders placed in the app will appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-muted-foreground uppercase bg-background/50 border-b border-border">
                <tr>
                  <th className="px-6 py-4">Order ID</th>
                  <th className="px-6 py-4">Customer</th>
                  <th className="px-6 py-4">Date</th>
                  <th className="px-6 py-4">Type</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Total</th>
                  <th className="px-6 py-4 text-center">Slip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filtered.map((order) => (
                  <tr key={order.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-6 py-4 font-medium text-white">#{order.id}</td>
                    <td className="px-6 py-4">
                      <p className="font-medium text-white">{order.customerName}</p>
                      <p className="text-xs text-muted-foreground">{order.customerEmail}</p>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">
                      {format(new Date(order.createdAt), "MMM d, yyyy")}
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-xs font-medium text-muted-foreground bg-background px-2 py-1 rounded border border-border uppercase tracking-wider">
                        {order.type}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(order.status)}`}>
                        {order.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="font-bold text-white">{formatCurrency(order.total)}</div>
                      {order.profit != null && (
                        <div className="text-xs text-emerald-400 mt-0.5">Profit: {formatCurrency(order.profit)}</div>
                      )}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <button
                        onClick={() => downloadPickPackPdf(order.id)}
                        title="Download Pick & Pack Slip"
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-background hover:bg-primary/10 border border-border hover:border-primary/40 text-muted-foreground hover:text-primary transition-all"
                      >
                        <FileText className="w-4 h-4" />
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
