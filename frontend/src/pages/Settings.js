import { useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Download, Shield, Eye, Server, Bot } from "lucide-react";

export default function Settings() {
  const { user } = useAuth();
  const [downloading, setDownloading] = useState(false);

  const exportData = async () => {
    setDownloading(true);
    try {
      const { data } = await api.get("/export");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mindcare-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      toast.success("Export downloaded");
    } catch { toast.error("Export failed"); }
    finally { setDownloading(false); }
  };

  return (
    <div className="p-10 max-w-4xl">
      <div className="overline mb-2">Preferences</div>
      <h1 className="text-4xl mb-8">Settings</h1>

      <section className="card-tactile p-8 mb-6">
        <div className="flex items-center gap-2 mb-2">
          <Shield className="w-5 h-5 text-[#8FA396]" />
          <h2 className="text-xl">Privacy & Safety</h2>
        </div>
        <p className="text-slate-400 text-sm mb-6">The whole point of MindCareAI is that you can inspect what we know about you.</p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          {[
            { icon: Eye, title: "Explainable", body: "Every safety verdict cites confidence, reason, and detected signals." },
            { icon: Server, title: "Auditable", body: "SafetyEvents are logged with an ID and included in every export." },
            { icon: Bot, title: "Non-diagnostic", body: "The Companion reflects; it does not diagnose or prescribe." },
          ].map((c) => (
            <div key={c.title} className="surface-2 border border-white/5 rounded-md p-5">
              <c.icon className="w-4 h-4 text-[#8FA396] mb-2" />
              <div className="font-medium mb-1">{c.title}</div>
              <div className="text-xs text-slate-400 leading-relaxed">{c.body}</div>
            </div>
          ))}
        </div>

        <Button data-testid="btn-export" onClick={exportData} disabled={downloading} className="rounded-full bg-[#8FA396] hover:bg-[#A9C0B1] text-[#0B0F12] font-semibold">
          <Download className="w-4 h-4 mr-2" /> {downloading ? "Preparing…" : "Export my data (JSON)"}
        </Button>
      </section>

      <section className="card-tactile p-8">
        <h2 className="text-xl mb-4">Account</h2>
        <div className="text-sm text-slate-300 space-y-2">
          <div><span className="text-slate-500">Name:</span> {user?.name}</div>
          <div><span className="text-slate-500">Email:</span> {user?.email}</div>
          <div><span className="text-slate-500">Guardian access:</span> {user?.is_guardian ? "Yes" : "No"}</div>
        </div>
      </section>
    </div>
  );
}
