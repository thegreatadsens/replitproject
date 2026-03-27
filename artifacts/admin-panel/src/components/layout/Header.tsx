import { Bell, Search } from "lucide-react";
import { useLocation } from "wouter";

export function Header() {
  const [location] = useLocation();
  
  // Format path to title
  const title = location === "/" 
    ? "Dashboard" 
    : location.split("/")[1].charAt(0).toUpperCase() + location.split("/")[1].slice(1);

  return (
    <header className="h-16 flex items-center justify-between px-8 border-b border-border bg-background/80 backdrop-blur-md sticky top-0 z-30">
      <h2 className="text-xl font-display font-semibold text-white tracking-tight">{title}</h2>
      
      <div className="flex items-center gap-6">
        <div className="relative w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input 
            type="text" 
            placeholder="Quick search..." 
            className="w-full bg-card border border-border rounded-full pl-10 pr-4 py-2 text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/50 transition-all text-white placeholder:text-muted-foreground"
          />
        </div>
        
        <button className="relative p-2 rounded-full hover:bg-white/5 transition-colors text-muted-foreground hover:text-white">
          <Bell className="w-5 h-5" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-primary rounded-full shadow-[0_0_8px_rgba(6,182,212,0.8)]"></span>
        </button>

        <div className="flex items-center gap-3 pl-4 border-l border-border">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 border border-white/10" />
          <div className="hidden md:block text-sm">
            <p className="font-medium text-white leading-none">Admin User</p>
            <p className="text-xs text-muted-foreground mt-1">Superadmin</p>
          </div>
        </div>
      </div>
    </header>
  );
}
