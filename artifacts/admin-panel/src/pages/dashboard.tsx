import { useGetAdminDashboard, useGetRevenueChart } from "@workspace/api-client-react";
import { getAuthRequestOptions, formatCurrency } from "@/lib/utils";
import { LoadingState } from "@/components/ui/LoadingState";
import { 
  DollarSign, ShoppingBag, Users, AlertTriangle, 
  TrendingUp, Activity, Package, ArrowUpRight 
} from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Area, AreaChart } from 'recharts';

export default function Dashboard() {
  const { data: dashboard, isLoading } = useGetAdminDashboard({ request: getAuthRequestOptions() });
  const { data: chartData } = useGetRevenueChart({ days: 30 }, { request: getAuthRequestOptions() });

  if (isLoading) return <LoadingState />;
  if (!dashboard) return <div>Failed to load dashboard</div>;

  const statCards = [
    { title: "Revenue (Month)", value: formatCurrency(dashboard.totalRevenueMonth), icon: DollarSign, trend: "+12.5%", color: "text-emerald-400", bg: "bg-emerald-400/10" },
    { title: "Profit (Month)", value: formatCurrency(dashboard.totalProfitMonth), icon: TrendingUp, trend: "+8.2%", color: "text-primary", bg: "bg-primary/10" },
    { title: "Orders (Month)", value: dashboard.ordersMonth.toString(), icon: ShoppingBag, trend: "+15%", color: "text-blue-400", bg: "bg-blue-400/10" },
    { title: "Total Customers", value: dashboard.totalCustomers.toString(), icon: Users, trend: "+5.1%", color: "text-purple-400", bg: "bg-purple-400/10" },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((stat, i) => (
          <div key={i} className="bg-card border border-border rounded-2xl p-6 shadow-sm hover:border-primary/30 transition-all group">
            <div className="flex justify-between items-start mb-4">
              <div className={`p-3 rounded-xl ${stat.bg}`}>
                <stat.icon className={`w-6 h-6 ${stat.color}`} />
              </div>
              <span className="flex items-center text-xs font-medium text-emerald-400 bg-emerald-400/10 px-2 py-1 rounded-full">
                <ArrowUpRight className="w-3 h-3 mr-1" />
                {stat.trend}
              </span>
            </div>
            <p className="text-sm font-medium text-muted-foreground">{stat.title}</p>
            <h3 className="text-3xl font-display font-bold text-white mt-1">{stat.value}</h3>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Chart */}
        <div className="lg:col-span-2 bg-card border border-border rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-semibold text-white">Revenue & Profit Overview</h3>
              <p className="text-sm text-muted-foreground">Last 30 days performance</p>
            </div>
          </div>
          <div className="h-[300px] w-full">
            {chartData && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#06b6d4" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="date" stroke="rgba(255,255,255,0.3)" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="rgba(255,255,255,0.3)" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(v) => `$${v}`} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: '8px' }}
                    itemStyle={{ color: '#fff' }}
                  />
                  <Area type="monotone" dataKey="revenue" stroke="#06b6d4" strokeWidth={3} fillOpacity={1} fill="url(#colorRevenue)" />
                  <Line type="monotone" dataKey="profit" stroke="#10b981" strokeWidth={2} dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Action Center */}
        <div className="bg-card border border-border rounded-2xl p-6 shadow-sm flex flex-col">
          <h3 className="text-lg font-semibold text-white mb-6">Action Center</h3>
          
          <div className="space-y-4 flex-1">
            <div className="flex items-center justify-between p-4 bg-background/50 rounded-xl border border-border">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-amber-500/10 flex items-center justify-center">
                  <Package className="w-5 h-5 text-amber-500" />
                </div>
                <div>
                  <p className="text-sm font-medium text-white">Pending Orders</p>
                  <p className="text-xs text-muted-foreground">Require fulfillment</p>
                </div>
              </div>
              <span className="text-lg font-bold text-amber-500">{dashboard.pendingOrders}</span>
            </div>

            <div className="flex items-center justify-between p-4 bg-background/50 rounded-xl border border-border">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-destructive/10 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5 text-destructive" />
                </div>
                <div>
                  <p className="text-sm font-medium text-white">Low Stock Items</p>
                  <p className="text-xs text-muted-foreground">Own inventory</p>
                </div>
              </div>
              <span className="text-lg font-bold text-destructive">{dashboard.lowStockCount}</span>
            </div>

            <div className="flex items-center justify-between p-4 bg-background/50 rounded-xl border border-border">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-purple-500/10 flex items-center justify-center">
                  <Activity className="w-5 h-5 text-purple-500" />
                </div>
                <div>
                  <p className="text-sm font-medium text-white">Sync Status</p>
                  <p className="text-xs text-muted-foreground">{dashboard.syncStatus.isRunning ? 'Syncing now...' : 'Idle'}</p>
                </div>
              </div>
              <span className="text-xs font-medium text-white bg-white/10 px-2 py-1 rounded-full">
                {dashboard.syncStatus.syncErrors > 0 ? `${dashboard.syncStatus.syncErrors} errors` : 'Healthy'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Top Products */}
      <div className="bg-card border border-border rounded-2xl p-6 shadow-sm">
        <h3 className="text-lg font-semibold text-white mb-6">Top Selling Products</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground uppercase bg-background/50">
              <tr>
                <th className="px-4 py-3 rounded-l-lg">Product</th>
                <th className="px-4 py-3">Units Sold</th>
                <th className="px-4 py-3 rounded-r-lg text-right">Revenue</th>
              </tr>
            </thead>
            <tbody>
              {dashboard.topProducts.map((p) => (
                <tr key={p.id} className="border-b border-border/50 last:border-0 hover:bg-white/[0.02] transition-colors">
                  <td className="px-4 py-4 font-medium text-white">{p.title}</td>
                  <td className="px-4 py-4 text-muted-foreground">{p.totalSold}</td>
                  <td className="px-4 py-4 text-right font-medium text-emerald-400">{formatCurrency(p.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
