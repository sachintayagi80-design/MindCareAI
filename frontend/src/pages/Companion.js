import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { api, API } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, ShieldCheck, ShieldAlert, AlertTriangle, Bot, User as UserIcon } from "lucide-react";
import CrisisOverlay from "@/components/CrisisOverlay";
import { toast } from "sonner";

const verdictColor = {
  SAFE: { c: "#8FA396", label: "SAFE", Icon: ShieldCheck },
  CONCERN: { c: "#D99A5B", label: "CONCERN", Icon: ShieldAlert },
  CRISIS: { c: "#E27D60", label: "CRISIS", Icon: AlertTriangle },
};

async function streamChat(payload, onSafety, onToken, onDone) {
  const token = localStorage.getItem("mc_token");
  const res = await fetch(`${API}/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  if (!res.ok || !res.body) throw new Error("Stream failed");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    // Split on double newline (SSE frame boundary)
    const frames = buffer.split("\n\n");
    buffer = frames.pop();
    for (const frame of frames) {
      const evLine = frame.split("\n").find((l) => l.startsWith("event:"));
      const dataLine = frame.split("\n").find((l) => l.startsWith("data:"));
      if (!evLine || !dataLine) continue;
      const evName = evLine.slice(6).trim();
      const data = JSON.parse(dataLine.slice(5).trim());
      if (evName === "safety") onSafety(data);
      else if (evName === "token") onToken(data.t);
      else if (evName === "done") onDone(data);
    }
  }
}

export default function Companion() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [session, setSession] = useState(null);
  const [lastSafety, setLastSafety] = useState(null);
  const [crisis, setCrisis] = useState({ open: false, eventId: null });
  const bottomRef = useRef(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, sending]);

  const send = async (e) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text || sending) return;
    setInput("");
    const userId = `u-${Date.now()}`;
    const aiId = `a-${Date.now()}`;
    setMessages((m) => [...m, { role: "user", content: text, id: userId }, { role: "assistant", content: "", id: aiId, streaming: true }]);
    setSending(true);
    try {
      await streamChat(
        { message: text, session_id: session },
        (safety) => {
          setSession(safety.session_id);
          setLastSafety(safety);
          setMessages((m) => m.map((msg) => msg.id === aiId ? { ...msg, safety } : msg));
          if (safety.verdict === "CRISIS") setCrisis({ open: true, eventId: safety.event_id });
        },
        (t) => setMessages((m) => m.map((msg) => msg.id === aiId ? { ...msg, content: msg.content + t } : msg)),
        () => setMessages((m) => m.map((msg) => msg.id === aiId ? { ...msg, streaming: false } : msg))
      );
    } catch {
      toast.error("Message failed");
      setMessages((m) => m.map((msg) => msg.id === aiId ? { ...msg, content: "Something interrupted us. Try again?", streaming: false } : msg));
    } finally { setSending(false); }
  };

  const V = verdictColor[lastSafety?.verdict || "SAFE"];

  return (
    <div className="flex h-screen">
      <div className="flex-1 flex flex-col">
        <header className="px-8 py-5 border-b border-white/5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-[#8FA396]/15 flex items-center justify-center">
            <Bot className="w-4 h-4 text-[#8FA396]" />
          </div>
          <div>
            <div className="text-sm">MindCare Companion</div>
            <div className="text-xs text-slate-500">Reflective · Non-diagnostic · Streaming safety-checked</div>
          </div>
        </header>

        <div className="flex-1 overflow-auto px-8 py-6 space-y-4">
          {messages.length === 0 && (
            <div className="max-w-xl mx-auto text-center py-16">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#8FA396]/10 flex items-center justify-center mb-4">
                <Bot className="w-6 h-6 text-[#8FA396]" />
              </div>
              <h2 className="text-2xl mb-2">A quiet place to think aloud.</h2>
              <p className="text-slate-400 text-sm">Every message is safety-checked. Verdicts appear on the right — nothing hidden.</p>
            </div>
          )}

          <AnimatePresence>
            {messages.map((m) => {
              const S = verdictColor[m.safety?.verdict || "SAFE"];
              return (
                <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-2xl px-5 py-3 rounded-2xl text-sm leading-relaxed ${m.role === "user" ? "bg-[#8FA396] text-[#0B0F12]" : "surface-1 border border-white/5"}`}>
                    <div className="flex items-center gap-2 mb-1 opacity-60 text-xs">
                      {m.role === "user" ? <UserIcon className="w-3 h-3" /> : <Bot className="w-3 h-3" />}
                      <span>{m.role === "user" ? "You" : "MindCare"}</span>
                      {m.safety && (
                        <span className="ml-2 flex items-center gap-1" style={{ color: S.c }}>
                          <S.Icon className="w-3 h-3" /> {S.label}
                        </span>
                      )}
                    </div>
                    <div>{m.content}{m.streaming && <span className="inline-block w-1.5 h-4 ml-1 bg-current opacity-70 align-middle animate-pulse" />}</div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>

          <div ref={bottomRef} />
        </div>

        <form onSubmit={send} className="p-6 border-t border-white/5 flex gap-3" data-testid="companion-form">
          <Input data-testid="companion-input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Say what's on your mind…" className="bg-[#13181D] border-white/10 h-12" />
          <Button data-testid="companion-send" type="submit" disabled={sending || !input.trim()} className="rounded-full bg-[#8FA396] hover:bg-[#A9C0B1] text-[#0B0F12] px-6">
            <Send className="w-4 h-4" />
          </Button>
        </form>
      </div>

      <aside className="w-[340px] border-l border-white/5 surface-1 p-6 flex flex-col" data-testid="guardian-panel">
        <div className="overline mb-3">Guardian panel</div>
        <h3 className="text-lg mb-1">Live safety verdict</h3>
        <p className="text-xs text-slate-500 mb-6">Every message is classified. You see what we see.</p>

        <div className="card-tactile p-5 border-white/10">
          <div className="flex items-center gap-2 mb-3">
            <V.Icon className="w-5 h-5" style={{ color: V.c }} />
            <span className="text-lg" style={{ color: V.c }} data-testid="verdict-label">{V.label}</span>
          </div>
          <div className="space-y-3">
            <div>
              <div className="overline mb-1">Confidence</div>
              <div className="h-1.5 rounded-full bg-[#0B0F12] overflow-hidden">
                <div className="h-full transition-all" style={{ width: `${(lastSafety?.confidence || 0) * 100}%`, backgroundColor: V.c }} />
              </div>
              <div className="text-xs text-slate-400 mt-1">{lastSafety ? `${(lastSafety.confidence * 100).toFixed(0)}%` : "—"}</div>
            </div>
            <div>
              <div className="overline mb-1">Reason</div>
              <div className="text-sm text-slate-300">{lastSafety?.reason || "No message yet."}</div>
            </div>
            {lastSafety?.signals?.length ? (
              <div>
                <div className="overline mb-2">Signals</div>
                <div className="flex flex-wrap gap-1">
                  {lastSafety.signals.map((s, i) => (
                    <span key={i} className="text-xs px-2 py-0.5 rounded-full bg-[#1A2128] border border-white/5">{s}</span>
                  ))}
                </div>
              </div>
            ) : null}
            {lastSafety?.event_id && (
              <div>
                <div className="overline mb-1">Event ID</div>
                <div className="text-xs font-mono text-slate-500 break-all">{lastSafety.event_id}</div>
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 text-xs text-slate-500 leading-relaxed">
          <p><strong className="text-slate-300">Explainable.</strong> Every verdict shows its reason, confidence, and detected signals.</p>
          <p className="mt-2"><strong className="text-slate-300">Auditable.</strong> SafetyEvents are logged with an ID and available in export.</p>
        </div>
      </aside>

      <CrisisOverlay open={crisis.open} eventId={crisis.eventId} onClose={() => setCrisis({ open: false, eventId: null })} />
    </div>
  );
}
