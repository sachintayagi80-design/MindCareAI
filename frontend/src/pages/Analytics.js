import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { api } from "@/lib/api";
import { ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip } from "recharts";
import { Skeleton } from "@/components/ui/skeleton";
import { Sparkles, LineChart as LineIcon } from "lucide-react";

function InsightCard({ ins, delay = 0 }) {
  const r = ins.r;
  const strong = Math.abs(r) >= 0.6;
  const positive = r > 0;
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }} className="card-tactile p-6" data-testid={`insight-${ins.a}-${ins.b}`}>
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="overline mb-1">{ins.kind === "lag_1" ? "Yesterday → Today" : "Same day"}</div>
          <h3 className="text-lg tracking-tight">
            <span className="text-[#8FA396]">{ins.a}</span> ↔ <span className="text-[#A59CC4]">{ins.b}</span>
          </h3>
        </div>
        <div className="text-right">
          <div className="text-3xl font-mono" style={{ color: positive ? "#8FA396" : "#E27D60" }}>{r > 0 ? "+" : ""}{r.toFixed(2)}</div>
          <div className="text-xs text-slate-500 mt-1">n = {ins.n}</div>
        </div>
      </div>

      <div className="h-40 -mx-2">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 8, right: 8, bottom: 8, left: -20 }}>
            <CartesianGrid stroke="#1A2128" />
            <XAxis type="number" dataKey="x" name={ins.a} stroke="#64748B" tick={{ fontSize: 10 }} />
            <YAxis type="number" dataKey="y" name={ins.b} stroke="#64748B" tick={{ fontSize: 10 }} />
            <Tooltip cursor={{ strokeDasharray: "3 3" }} contentStyle={{ background: "#13181D", border: "1px solid #1A2128", borderRadius: 6, fontSize: 12 }} />
            <Scatter data={ins.scatter} fill={positive ? "#8FA396" : "#E27D60"} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>

      <p className="text-xs text-slate-400 mt-3">
        A {strong ? "strong" : Math.abs(r) >= 0.4 ? "moderate" : "weak"} {positive ? "positive" : "negative"} link across {ins.n} check-ins. Higher {ins.a} tends to {positive ? "coincide with higher" : "coincide with lower"} {ins.b}.
      </p>
    </motion.div>
  );
}

export default function Analytics() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.get("/insights/patterns").then(({ data }) => setData(data)).finally(() => setLoading(false));
  }, []);

  return (
    <div className="p-10 max-w-7xl">
      <div className="mb-10">
        <div className="overline mb-2">Pattern engine</div>
        <h1 className="text-4xl">Your patterns, honestly.</h1>
        <p className="text-slate-400 mt-2 max-w-xl text-sm">
          Pairwise Pearson correlations across check-ins. Every insight cites its r-value and sample size. No black boxes.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-72 bg-[#13181D]" />)}
        </div>
      ) : data?.insights?.length === 0 ? (
        <div className="card-tactile p-10 text-center">
          <LineIcon className="w-8 h-8 text-slate-600 mx-auto mb-3" />
          <h3 className="text-lg mb-1">Not enough data yet</h3>
          <p className="text-slate-400 text-sm">{data?.message}</p>
        </div>
      ) : (
        <>
          <section>
            <div className="flex items-center gap-2 mb-6">
              <Sparkles className="w-4 h-4 text-[#8FA396]" />
              <h2 className="text-xl">Same-day correlations</h2>
              <span className="text-xs text-slate-500 ml-2">n = {data.n} check-ins</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {data.insights.slice(0, 6).map((ins, i) => <InsightCard key={`${ins.a}-${ins.b}`} ins={ins} delay={i * 0.05} />)}
            </div>
          </section>

          {data.lag_insights?.length > 0 && (
            <section className="mt-14">
              <div className="flex items-center gap-2 mb-6">
                <Sparkles className="w-4 h-4 text-[#A59CC4]" />
                <h2 className="text-xl">1-day lag: does yesterday predict today?</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {data.lag_insights.map((ins, i) => <InsightCard key={`lag-${ins.a}-${ins.b}`} ins={ins} delay={i * 0.05} />)}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
