import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { ArrowRight } from "lucide-react";

const BG = "https://images.unsplash.com/photo-1693648793394-0b76b7eb042e?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NTYxODd8MHwxfHNlYXJjaHwyfHxhYnN0cmFjdCUyMGRhcmslMjBzbW9vdGglMjBjYWxtJTIwdGV4dHVyZXxlbnwwfHx8fDE3ODc2ODcxMzZ8MA&ixlib=rb-4.1.0&q=85";

export default function Onboarding() {
  const nav = useNavigate();
  const { refresh, user } = useAuth();
  const [step, setStep] = useState(1);
  const [name, setName] = useState(user?.name || "");
  const [mood, setMood] = useState([6]);
  const [sleep, setSleep] = useState([7]);
  const [stress, setStress] = useState([5]);
  const [energy, setEnergy] = useState([6]);
  const [focus, setFocus] = useState([6]);
  const [loading, setLoading] = useState(false);

  const finish = async () => {
    setLoading(true);
    try {
      await api.post("/onboarding", {
        name, mood: mood[0], sleep_hours: sleep[0], stress: stress[0], energy: energy[0], focus: focus[0],
      });
      await refresh();
      toast.success("You're all set");
      nav("/dashboard");
    } catch (e) {
      toast.error("Failed to save");
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-6">
      <div className="absolute inset-0 opacity-30" style={{ backgroundImage: `url(${BG})`, backgroundSize: "cover", backgroundPosition: "center" }} />
      <div className="absolute inset-0 bg-[#0B0F12]/70" />
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="relative w-full max-w-lg card-tactile p-8">
        <div className="overline mb-4">Step {step} of 2</div>
        {step === 1 ? (
          <>
            <h1 className="text-3xl mb-2">What should we call you?</h1>
            <p className="text-slate-400 text-sm mb-8">Just a first name is fine.</p>
            <Input data-testid="onboarding-name" value={name} onChange={(e) => setName(e.target.value)} className="bg-[#13181D] border-white/10 h-12 text-lg" placeholder="Alex" />
            <Button data-testid="onboarding-next" onClick={() => name.trim() && setStep(2)} disabled={!name.trim()} className="mt-8 rounded-full bg-[#8FA396] hover:bg-[#A9C0B1] text-[#0B0F12] font-semibold">
              Continue <ArrowRight className="ml-2 w-4 h-4" />
            </Button>
          </>
        ) : (
          <>
            <h1 className="text-3xl mb-2">A quick baseline, {name}.</h1>
            <p className="text-slate-400 text-sm mb-6">This anchors your first patterns. You can change it later.</p>
            <div className="space-y-6">
              {[
                { label: "Mood", value: mood, setter: setMood, min: 1, max: 10 },
                { label: "Sleep (hours last night)", value: sleep, setter: setSleep, min: 0, max: 12, step: 0.5 },
                { label: "Stress", value: stress, setter: setStress, min: 1, max: 10 },
                { label: "Energy", value: energy, setter: setEnergy, min: 1, max: 10 },
                { label: "Focus", value: focus, setter: setFocus, min: 1, max: 10 },
              ].map((f) => (
                <div key={f.label}>
                  <div className="flex justify-between text-sm mb-2">
                    <Label className="text-slate-300">{f.label}</Label>
                    <span className="font-mono text-[#8FA396]">{f.value[0]}</span>
                  </div>
                  <Slider data-testid={`onboarding-${f.label.toLowerCase().split(" ")[0]}`} value={f.value} onValueChange={f.setter} min={f.min} max={f.max} step={f.step || 1} />
                </div>
              ))}
            </div>
            <Button data-testid="onboarding-finish" onClick={finish} disabled={loading} className="mt-8 w-full rounded-full bg-[#8FA396] hover:bg-[#A9C0B1] text-[#0B0F12] font-semibold">
              {loading ? "Saving…" : "Enter MindCare"}
            </Button>
          </>
        )}
      </motion.div>
    </div>
  );
}
