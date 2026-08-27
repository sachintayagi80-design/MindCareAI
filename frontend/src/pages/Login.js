import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Shield } from "lucide-react";

export default function Login() {
  const nav = useNavigate();
  const { login } = useAuth();
  const [email, setEmail] = useState("demo@mindcare.ai");
  const [password, setPassword] = useState("Demo@123");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const u = await login(email, password);
      toast.success("Welcome back");
      nav(u.onboarded ? "/dashboard" : "/onboarding");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Login failed");
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-2 mb-8">
          <Shield className="w-6 h-6 text-[#8FA396]" />
          <span className="font-semibold tracking-tight text-lg">MindCareAI</span>
        </div>
        <h1 className="text-3xl mb-2" style={{ fontFamily: "Manrope" }}>Welcome back.</h1>
        <p className="text-slate-400 mb-8 text-sm">Sign in to your explainable, safety-first companion.</p>

        <form onSubmit={submit} className="space-y-5" data-testid="login-form">
          <div>
            <Label htmlFor="email" className="text-slate-300 text-xs uppercase tracking-widest">Email</Label>
            <Input id="email" data-testid="login-email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 bg-[#13181D] border-white/10" />
          </div>
          <div>
            <Label htmlFor="password" className="text-slate-300 text-xs uppercase tracking-widest">Password</Label>
            <Input id="password" data-testid="login-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-2 bg-[#13181D] border-white/10" />
          </div>
          <Button type="submit" data-testid="login-submit" disabled={loading} className="w-full rounded-full bg-[#8FA396] hover:bg-[#A9C0B1] text-[#0B0F12] font-semibold">
            {loading ? "Signing in…" : "Sign in"}
          </Button>
        </form>

        <div className="mt-8 text-sm text-slate-400 border-t border-white/5 pt-6">
          <p>No account? <Link to="/register" data-testid="link-register" className="text-[#8FA396] hover:underline">Create one</Link></p>
          <p className="mt-3 text-xs">Demo · demo@mindcare.ai / Demo@123 · Admin · admin@mindcare.ai / Admin@123</p>
        </div>
      </div>
    </div>
  );
}
