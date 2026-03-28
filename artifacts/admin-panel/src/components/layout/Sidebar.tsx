import { Link, useLocation } from "wouter";
import { 
  LayoutDashboard, 
  Package, 
  Tags, 
  ShoppingCart, 
  Users, 
  Ticket, 
  BellRing, 
  Image as ImageIcon, 
  Paintbrush, 
  RefreshCw, 
  Truck, 
  CreditCard, 
  Settings,
  LogOut,
  Smartphone,
  Calculator,
  Shield,
} from "lucide-react";
import { clearAuthToken } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

const navGroups = [
  {
    label: "Overview",
    items: [{ icon: LayoutDashboard, label: "Dashboard", href: "/" }]
  },
  {
    label: "Catalog",
    items: [
      { icon: Package, label: "Products", href: "/products" },
      { icon: Tags, label: "Categories", href: "/categories" },
    ]
  },
  {
    label: "Sales",
    items: [
      { icon: ShoppingCart, label: "Orders", href: "/orders" },
      { icon: Users, label: "Customers", href: "/customers" },
      { icon: Ticket, label: "Coupons", href: "/coupons" },
      { icon: Calculator, label: "Profit Calculator", href: "/profit-calculator" },
    ]
  },
  {
    label: "Marketing",
    items: [
      { icon: BellRing, label: "Notifications", href: "/notifications" },
      { icon: ImageIcon, label: "Banners", href: "/banners" },
      { icon: Paintbrush, label: "Appearance", href: "/appearance" },
    ]
  },
  {
    label: "Configuration",
    items: [
      { icon: Shield, label: "Stealth", href: "/stealth" },
      { icon: RefreshCw, label: "Sync & WP", href: "/sync" },
      { icon: Truck, label: "Shipping", href: "/shipping" },
      { icon: CreditCard, label: "Payments", href: "/payments" },
      { icon: Settings, label: "Settings", href: "/settings" },
    ]
  }
];

export function Sidebar() {
  const [location, setLocation] = useLocation();

  const handleLogout = () => {
    clearAuthToken();
    setLocation("/login");
  };

  return (
    <aside className="w-64 h-screen fixed left-0 top-0 border-r border-border bg-card/50 backdrop-blur-xl flex flex-col z-40">
      <div className="p-6 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-primary to-blue-400 flex items-center justify-center shadow-lg shadow-primary/20">
          <Smartphone className="w-5 h-5 text-white" />
        </div>
        <div>
          <h1 className="font-display font-bold text-lg leading-tight text-white">MobiShop</h1>
          <p className="text-xs text-muted-foreground font-medium">Command Center</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-2 space-y-6">
        {navGroups.map((group, idx) => (
          <div key={idx}>
            <h3 className="px-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
              {group.label}
            </h3>
            <div className="space-y-1">
              {group.items.map((item) => {
                const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
                return (
                  <Link key={item.href} href={item.href} className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 relative group",
                    isActive 
                      ? "text-white bg-primary/10" 
                      : "text-muted-foreground hover:text-white hover:bg-white/5"
                  )}>
                    {isActive && (
                      <motion.div 
                        layoutId="activeNav"
                        className="absolute inset-0 border border-primary/30 bg-primary/10 rounded-lg -z-10"
                        transition={{ type: "spring", stiffness: 300, damping: 30 }}
                      />
                    )}
                    <item.icon className={cn("w-4 h-4", isActive ? "text-primary" : "text-muted-foreground group-hover:text-white")} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="p-4 border-t border-border mt-auto">
        <button 
          onClick={handleLogout}
          className="flex items-center gap-3 px-3 py-2.5 w-full rounded-lg text-sm font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </aside>
  );
}
