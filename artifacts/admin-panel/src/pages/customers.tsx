import { useAdminListCustomers } from "@workspace/api-client-react";
import { getAuthRequestOptions, formatCurrency } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { format } from "date-fns";
import { Search, ShieldAlert, ShieldCheck } from "lucide-react";

export default function Customers() {
  const { data, isLoading } = useAdminListCustomers({ limit: 50 }, { request: getAuthRequestOptions() });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-display font-bold text-white">Customers</h1>
        <div className="relative w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input 
            type="text" 
            placeholder="Search customers..." 
            className="w-full bg-card border border-border rounded-xl pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
        {isLoading ? (
          <LoadingState />
        ) : (
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground uppercase bg-background/50 border-b border-border">
              <tr>
                <th className="px-6 py-4">Customer</th>
                <th className="px-6 py-4">Location</th>
                <th className="px-6 py-4">Orders</th>
                <th className="px-6 py-4">Total Spent</th>
                <th className="px-6 py-4">Joined</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {data?.items.map((customer) => (
                <tr key={customer.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="px-6 py-4">
                    <p className="font-medium text-white">{customer.name}</p>
                    <p className="text-xs text-muted-foreground">{customer.email}</p>
                  </td>
                  <td className="px-6 py-4 text-muted-foreground">{customer.country || 'Unknown'}</td>
                  <td className="px-6 py-4 text-white font-medium">{customer.totalOrders}</td>
                  <td className="px-6 py-4 font-medium text-emerald-400">{formatCurrency(customer.totalSpent)}</td>
                  <td className="px-6 py-4 text-muted-foreground">{format(new Date(customer.createdAt), "MMM d, yyyy")}</td>
                  <td className="px-6 py-4 text-right">
                    <button className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 ml-auto transition-colors ${customer.isBlocked ? 'bg-destructive/10 text-destructive hover:bg-destructive/20' : 'bg-background border border-border text-muted-foreground hover:text-white'}`}>
                      {customer.isBlocked ? <ShieldAlert className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                      {customer.isBlocked ? 'Unblock' : 'Block'}
                    </button>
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
