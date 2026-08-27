import { useEffect, useState } from "react";
import { Outlet, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { LayoutDashboard, MessageCircle, LineChart, Settings as SettingsIcon, ShieldAlert, LogOut, Command, Shield, BookOpen, Mail } from "lucide-react";
import CommandPalette from "@/components/CommandPalette";
import PanicButton from "@/components/PanicButton";
import { Button } from "@/components/ui/button";

export default function Layout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const items = [
    { to: "/dashboard", icon: LayoutDashboard, label: "Dashboard", tid: "nav-dashboard" },
    { to: "/companion", icon: MessageCircle, label: "Companion", tid: "nav-companion" },
    { to: "/journal", icon: BookOpen, label: "Journal", tid: "nav-journal" },
    { to: "/analytics", icon: LineChart, label: "Analytics", tid: "nav-analytics" },
    { to: "/weekly", icon: Mail, label: "Weekly", tid: "nav-weekly" },
    { to: "/settings", icon: SettingsIcon, label: "Settings", tid: "nav-settings" },
  ];
  if (user?.is_guardian) items.push({ to: "/guardian", icon: ShieldAlert, label: "Guardian", tid: "nav-guardian" });

  return (
    <div className="min-h-screen flex text-slate-100 relative z-[2]">
      <aside className="w-[240px] shrink-0 border-r border-white/5 surface-1 flex flex-col">
        <div className="p-6 flex items-center gap-2">
          <Shield className="w-5 h-5 text-[#8FA396]" />
          <span className="font-semibold tracking-tight">MindCareAI</span>
        </div>
        <nav className="flex-1 px-3 space-y-1">
          {items.map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              data-testid={it.tid}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-md text-sm transition-colors ${
                  isActive ? "bg-[#1A2128] text-[#F1F5F9]" : "text-slate-400 hover:text-slate-200 hover:bg-[#13181D]"
                }`
              }
            >
              <it.icon className="w-4 h-4" />
              <span>{it.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-white/5 space-y-2">
          <Button data-testid="btn-command-palette" variant="ghost" size="sm" onClick={() => setPaletteOpen(true)} className="w-full justify-start text-slate-400 hover:text-slate-200 hover:bg-[#13181D]">
            <Command className="w-4 h-4 mr-2" /> Command <span className="ml-auto text-xs opacity-60">⌘K</span>
          </Button>
          <div className="px-2 py-1 text-xs text-slate-500 truncate">{user?.email}</div>
          <Button data-testid="btn-logout" variant="ghost" size="sm" onClick={logout} className="w-full justify-start text-slate-400 hover:text-slate-200 hover:bg-[#13181D]">
            <LogOut className="w-4 h-4 mr-2" /> Sign out
          </Button>
        </div>
      </aside>
      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} onSelect={(path) => { setPaletteOpen(false); nav(path); }} isGuardian={!!user?.is_guardian} />
      <PanicButton />
    </div>
  );
}
