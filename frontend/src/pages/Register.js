import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Shield } from "lucide-react";

export default function Register() {
  const nav = useNavigate();
  const { register } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await register(email, password, name);
      toast.success("Account created");
      nav("/onboarding");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Register failed");
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-2 mb-8">
          <Shield className="w-6 h-6 text-[#8FA396]" />
          <span className="font-semibold tracking-tight text-lg">MindCareAI</span>
        </div>
        <h1 className="text-3xl mb-2" style={{ fontFamily: "Manrope" }}>Create your account.</h1>
        <p className="text-slate-400 mb-8 text-sm">Explainable. Auditable. Safety-first.</p>
        <form onSubmit={submit} className="space-y-5" data-testid="register-form">
          <div>
            <Label className="text-slate-300 text-xs uppercase tracking-widest">Name (optional)</Label>
            <Input data-testid="register-name" value={name} onChange={(e) => setName(e.target.value)} className="mt-2 bg-[#13181D] border-white/10" />
          </div>
          <div>
            <Label className="text-slate-300 text-xs uppercase tracking-widest">Email</Label>
            <Input data-testid="register-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 bg-[#13181D] border-white/10" />
          </div>
          <div>
            <Label className="text-slate-300 text-xs uppercase tracking-widest">Password</Label>
            <Input data-testid="register-password" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="mt-2 bg-[#13181D] border-white/10" />
          </div>
          <Button type="submit" data-testid="register-submit" disabled={loading} className="w-full rounded-full bg-[#8FA396] hover:bg-[#A9C0B1] text-[#0B0F12] font-semibold">
            {loading ? "Creating…" : "Create account"}
          </Button>
        </form>
        <p className="mt-8 text-sm text-slate-400 border-t border-white/5 pt-6">
          Already have one? <Link to="/login" data-testid="link-login" className="text-[#8FA396] hover:underline">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
