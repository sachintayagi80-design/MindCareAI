import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Mail, Copy, Sparkles, Flame, CheckCircle2, ShieldAlert, Send } from "lucide-react";
import { toast } from "sonner";

export default function WeeklyReflection() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    api.get("/insights/weekly").then(({ data }) => setData(data)).finally(() => setLoading(false));
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`Subject: ${data.email.subject}\n\n${data.email.body}`);
      toast.success("Copied to clipboard");
    } catch { toast.error("Copy failed"); }
  };

  const sendEmail = async () => {
    setSending(true);
    try {
      await api.post("/insights/weekly/send");
      toast.success("Email sent to your inbox");
    } catch (e) {
      toast.error(e.response?.data?.detail || "Send failed");
    } finally { setSending(false); }
  };

  return (
    <div className="p-10 max-w-4xl">
      <div className="overline mb-2">Weekly reflection</div>
      <h1 className="text-4xl mb-2">Your week, quietly.</h1>
      <p className="text-slate-400 text-sm mb-8 max-w-xl">Auto-generated from your check-ins. Copy the email or read it here — nothing is sent without your consent.</p>

      {loading ? (
        <Skeleton className="h-96 bg-[#13181D]" />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="card-tactile p-5" data-testid="weekly-streak">
              <div className="overline mb-2 flex items-center gap-1"><Flame className="w-3 h-3 text-[#D99A5B]" /> Streak</div>
              <div className="text-3xl">{data?.streak || 0}</div>
              <div className="text-xs text-slate-500 mt-1">days</div>
            </div>
            <div className="card-tactile p-5" data-testid="weekly-checkins">
              <div className="overline mb-2 flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-[#8FA396]" /> Check-ins</div>
              <div className="text-3xl">{data?.checkins_this_week || 0}</div>
              <div className="text-xs text-slate-500 mt-1">this week</div>
            </div>
            <div className="card-tactile p-5" data-testid="weekly-events">
              <div className="overline mb-2 flex items-center gap-1"><ShieldAlert className="w-3 h-3 text-[#E27D60]" /> Safety events</div>
              <div className="text-3xl">{data?.safety_event_count || 0}</div>
              <div className="text-xs text-slate-500 mt-1">logged</div>
            </div>
          </div>

          {data?.top_correlation && (
            <div className="card-tactile p-6 mb-6">
              <div className="flex items-center gap-2 mb-2">
                <Sparkles className="w-4 h-4 text-[#8FA396]" />
                <div className="overline">Top pattern this period</div>
              </div>
              <div className="text-xl">
                <span className="text-[#8FA396]">{data.top_correlation.a}</span> ↔ <span className="text-[#A59CC4]">{data.top_correlation.b}</span>
                <span className="ml-3 font-mono text-slate-400">r = {data.top_correlation.r > 0 ? "+" : ""}{data.top_correlation.r}</span>
              </div>
              <p className="text-xs text-slate-400 mt-2">{data.top_correlation.strength} · n = {data.top_correlation.n}</p>
            </div>
          )}

          <div className="card-tactile p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#8FA396]" />
                <h2 className="text-lg">Email preview</h2>
              </div>
              <Button data-testid="btn-copy-email" onClick={copy} variant="outline" className="rounded-full bg-[#13181D] border-white/10">
                <Copy className="w-4 h-4 mr-2" /> Copy
              </Button>
              <Button data-testid="btn-send-email" onClick={sendEmail} disabled={sending} className="rounded-full bg-[#8FA396] hover:bg-[#A9C0B1] text-[#0B0F12] font-semibold ml-2">
                <Send className="w-4 h-4 mr-2" /> {sending ? "Sending…" : "Send to my inbox"}
              </Button>
            </div>
            <div className="surface-2 rounded-md p-5 border border-white/5" data-testid="email-preview">
              <div className="text-xs text-slate-500 mb-2">Subject</div>
              <div className="text-sm mb-4">{data?.email?.subject}</div>
              <div className="text-xs text-slate-500 mb-2">Body</div>
              <pre className="text-sm text-slate-300 whitespace-pre-wrap font-sans leading-relaxed">{data?.email?.body}</pre>
            </div>
            <p className="text-xs text-slate-500 mt-4">Requires <code className="bg-[#0B0F12] px-1 rounded">RESEND_API_KEY</code> in backend/.env. Get one free at resend.com — then restart the backend.</p>
          </div>
        </>
      )}
    </div>
  );
}
