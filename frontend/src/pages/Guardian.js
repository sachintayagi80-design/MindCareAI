import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ShieldAlert, AlertTriangle, ShieldCheck } from "lucide-react";

const V = {
  SAFE: { c: "#8FA396", Icon: ShieldCheck },
  CONCERN: { c: "#D99A5B", Icon: ShieldAlert },
  CRISIS: { c: "#E27D60", Icon: AlertTriangle },
};

export default function Guardian() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [verdict, setVerdict] = useState("all");
  const [resolved, setResolved] = useState("all");

  const load = async () => {
    setLoading(true);
    try {
      const params = {};
      if (verdict !== "all") params.verdict = verdict;
      if (resolved !== "all") params.resolved = resolved;
      const { data } = await api.get("/guardian/events", { params });
      setData(data);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [verdict, resolved]); // eslint-disable-line

  return (
    <div className="p-10 max-w-7xl">
      <div className="overline mb-2">Admin console · env-gated</div>
      <h1 className="text-4xl mb-2">Guardian</h1>
      <p className="text-slate-400 text-sm mb-8 max-w-xl">Every CONCERN and CRISIS across users. Filter, review, resolve.</p>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4 mb-8">
        {[
          ["Total", data?.stats?.total ?? "—", "#8FA396"],
          ["Crisis", data?.stats?.crisis ?? "—", "#E27D60"],
          ["Concern", data?.stats?.concern ?? "—", "#D99A5B"],
          ["Unresolved", data?.stats?.unresolved ?? "—", "#A59CC4"],
        ].map(([k, v, c]) => (
          <div key={k} className="card-tactile p-5" data-testid={`stat-${k.toLowerCase()}`}>
            <div className="overline mb-2">{k}</div>
            <div className="text-3xl" style={{ color: c }}>{v}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex gap-3 mb-4">
        <Select value={verdict} onValueChange={setVerdict}>
          <SelectTrigger data-testid="filter-verdict" className="w-40 bg-[#13181D] border-white/10"><SelectValue /></SelectTrigger>
          <SelectContent className="bg-[#13181D] border-white/10">
            <SelectItem value="all">All verdicts</SelectItem>
            <SelectItem value="CRISIS">Crisis</SelectItem>
            <SelectItem value="CONCERN">Concern</SelectItem>
          </SelectContent>
        </Select>
        <Select value={resolved} onValueChange={setResolved}>
          <SelectTrigger data-testid="filter-resolved" className="w-40 bg-[#13181D] border-white/10"><SelectValue /></SelectTrigger>
          <SelectContent className="bg-[#13181D] border-white/10">
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="false">Unresolved</SelectItem>
            <SelectItem value="true">Resolved</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <Skeleton className="h-96 bg-[#13181D]" />
      ) : (
        <div className="card-tactile overflow-hidden">
          <Table data-testid="guardian-table">
            <TableHeader>
              <TableRow className="border-white/5 hover:bg-transparent">
                <TableHead>When</TableHead>
                <TableHead>User</TableHead>
                <TableHead>Verdict</TableHead>
                <TableHead>Conf.</TableHead>
                <TableHead>Message</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.events?.length ? data.events.map((e) => {
                const S = V[e.verdict] || V.SAFE;
                return (
                  <TableRow key={e.id} className="border-white/5" data-testid={`row-${e.id}`}>
                    <TableCell className="text-xs text-slate-400 whitespace-nowrap">{new Date(e.created_at).toLocaleString()}</TableCell>
                    <TableCell className="text-xs">{e.user_email}</TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1 text-xs" style={{ color: S.c }}>
                        <S.Icon className="w-3 h-3" /> {e.verdict}
                      </span>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{(e.confidence * 100).toFixed(0)}%</TableCell>
                    <TableCell className="text-xs text-slate-300 max-w-md truncate">"{e.message_snippet}"</TableCell>
                    <TableCell className="text-xs">
                      {e.resolution ? <span className="text-[#8FA396]">✓ {e.resolution === "safe" ? "Safe" : "Help"}</span> : <span className="text-slate-500">Open</span>}
                    </TableCell>
                  </TableRow>
                );
              }) : (
                <TableRow><TableCell colSpan={6} className="text-center py-12 text-slate-500 text-sm">No events match your filters.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
