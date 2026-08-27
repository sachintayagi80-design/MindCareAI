import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Flame, Heart, Moon, Zap, Brain, ShieldAlert, TrendingUp, Plus } from "lucide-react";
import { Link } from "react-router-dom";

const stat = (icon, label, value, hint) => ({ icon, label, value, hint });

function CheckInDialog({ onDone }) {
  const [open, setOpen] = useState(false);
  const [mood, setMood] = useState([6]);
  const [sleep, setSleep] = useState([7]);
  const [stress, setStress] = useState([5]);
  const [energy, setEnergy] = useState([6]);
  const [focus, setFocus] = useState([6]);
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    setLoading(true);
    try {
      await api.post("/checkins", { mood: mood[0], sleep_hours: sleep[0], stress: stress[0], energy: energy[0], focus: focus[0] });
      toast.success("Check-in saved");
      setOpen(false);
      onDone?.();
    } catch { toast.error("Failed to save"); }
    finally { setLoading(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button data-testid="btn-new-checkin" className="rounded-full bg-[#8FA396] hover:bg-[#A9C0B1] text-[#0B0F12] font-semibold">
          <Plus className="w-4 h-4 mr-2" /> Check in
        </Button>
      </DialogTrigger>
      <DialogContent className="bg-[#13181D] border-white/10 text-slate-100">
        <DialogHeader><DialogTitle>Today's check-in</DialogTitle></DialogHeader>
        <div className="space-y-5 pt-2">
          {[
            ["Mood", mood, setMood, 1, 10, 1],
            ["Sleep (hours)", sleep, setSleep, 0, 12, 0.5],
            ["Stress", stress, setStress, 1, 10, 1],
            ["Energy", energy, setEnergy, 1, 10, 1],
            ["Focus", focus, setFocus, 1, 10, 1],
          ].map(([label, v, s, mn, mx, st]) => (
            <div key={label}>
              <div className="flex justify-between text-sm mb-2">
                <Label className="text-slate-300">{label}</Label>
                <span className="font-mono text-[#8FA396]">{v[0]}</span>
              </div>
              <Slider data-testid={`checkin-${String(label).toLowerCase().split(" ")[0]}`} value={v} onValueChange={s} min={mn} max={mx} step={st} />
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button data-testid="checkin-submit" onClick={submit} disabled={loading} className="rounded-full bg-[#8FA396] hover:bg-[#A9C0B1] text-[#0B0F12]">
            {loading ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const { data } = await api.get("/dashboard/summary");
      setData(data);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const l = data?.latest_checkin;
  const wa = data?.week_averages || {};

  return (
    <div className="p-10 max-w-7xl">
      <div className="flex items-start justify-between mb-10">
        <div>
          <div className="overline mb-2">Today · {new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</div>
          <h1 className="text-4xl">Hello, {user?.name?.split(" ")[0]}.</h1>
          <p className="text-slate-400 mt-2 max-w-xl text-sm">A calm, explainable look at how you're doing. Nothing here diagnoses you — it reflects you.</p>
        </div>
        <CheckInDialog onDone={load} />
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-32 bg-[#13181D]" />)}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0 }} data-testid="stat-streak" className="card-tactile p-6 col-span-1">
              <div className="overline mb-3 flex items-center gap-2"><Flame className="w-3 h-3 text-[#D99A5B]" /> Streak</div>
              <div className="text-4xl">{data?.streak || 0}</div>
              <div className="text-xs text-slate-500 mt-1">day{(data?.streak || 0) === 1 ? "" : "s"}</div>
            </motion.div>

            {[
              stat(Heart, "Mood", l?.mood, "1–10"),
              stat(Moon, "Sleep", l?.sleep_hours != null ? `${l.sleep_hours}h` : null, "last night"),
              stat(Zap, "Energy", l?.energy, "1–10"),
              stat(Brain, "Focus", l?.focus, "1–10"),
              stat(TrendingUp, "Stress", l?.stress, "1–10"),
            ].map((s, i) => (
              <motion.div key={s.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * (i + 1) }} data-testid={`stat-${s.label.toLowerCase()}`} className="card-tactile p-6">
                <div className="overline mb-3 flex items-center gap-2"><s.icon className="w-3 h-3 text-[#8FA396]" /> {s.label}</div>
                <div className="text-4xl">{s.value ?? "—"}</div>
                <div className="text-xs text-slate-500 mt-1">{s.hint}</div>
              </motion.div>
            ))}

            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="card-tactile p-6 col-span-2">
              <div className="overline mb-3">7-day averages</div>
              <div className="grid grid-cols-5 gap-4">
                {[["Mood", wa.mood], ["Sleep", wa.sleep_hours], ["Stress", wa.stress], ["Energy", wa.energy], ["Focus", wa.focus]].map(([k, v]) => (
                  <div key={k}>
                    <div className="text-xs text-slate-500 uppercase tracking-widest">{k}</div>
                    <div className="text-2xl mt-1">{v ?? "—"}</div>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>

          <section className="mt-12">
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="overline">Safety timeline</div>
                <h2 className="text-2xl mt-1">Recent SafetyEvents</h2>
              </div>
              <Link to="/companion" className="text-sm text-[#8FA396] hover:underline" data-testid="link-companion">Open Companion →</Link>
            </div>
            {data?.recent_safety_events?.length ? (
              <div className="space-y-2">
                {data.recent_safety_events.map((e) => (
                  <div key={e.id} data-testid={`event-${e.id}`} className="card-tactile p-4 flex items-center gap-4">
                    <div className={`w-2 h-10 rounded-full ${e.verdict === "CRISIS" ? "bg-[#E27D60]" : "bg-[#D99A5B]"}`} />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs flex items-center gap-3">
                        <span className="uppercase tracking-widest text-[10px]" style={{ color: e.verdict === "CRISIS" ? "#E27D60" : "#D99A5B" }}>{e.verdict}</span>
                        <span className="text-slate-500">{new Date(e.created_at).toLocaleString()}</span>
                        <span className="text-slate-500">confidence {(e.confidence * 100).toFixed(0)}%</span>
                        {e.resolution && <span className="text-[#8FA396]">✓ {e.resolution === "safe" ? "marked safe" : "help engaged"}</span>}
                      </div>
                      <div className="text-sm text-slate-300 mt-1 truncate">"{e.message_snippet}"</div>
                      <div className="text-xs text-slate-500 mt-1">{e.reason}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="card-tactile p-8 text-center">
                <ShieldAlert className="w-8 h-8 text-slate-600 mx-auto mb-3" />
                <p className="text-slate-400 text-sm">No safety events. Quiet is a good sign.</p>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
