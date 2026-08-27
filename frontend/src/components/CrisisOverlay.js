import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { LifeBuoy, Phone, ExternalLink, Check, PhoneCall } from "lucide-react";
import { toast } from "sonner";

export default function CrisisOverlay({ open, eventId, onClose }) {
  const [lines, setLines] = useState({ IN: [], US: [] });
  const [resolving, setResolving] = useState(false);
  const [country, setCountry] = useState("US");

  useEffect(() => {
    if (!open) return;
    api.get("/safety/helplines").then(({ data }) => {
      setLines(data.helplines || {});
    }).catch(() => {});
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      if (tz.toLowerCase().includes("asia/kolkata") || tz.toLowerCase().includes("calcutta")) setCountry("IN");
    } catch { /* noop */ }
  }, [open]);

  const resolve = async (resolution) => {
    if (!eventId) { onClose(); return; }
    setResolving(true);
    try {
      await api.post(`/safety/events/${eventId}/resolve`, { resolution });
      toast.success(resolution === "safe" ? "Marked safe" : "Help acknowledged");
      onClose();
    } catch { toast.error("Failed to update"); }
    finally { setResolving(false); }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-6"
          style={{ backgroundColor: "rgba(11,15,18,0.88)", backdropFilter: "blur(16px)" }}
          data-testid="crisis-overlay"
        >
          <motion.div
            initial={{ scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="max-w-2xl w-full surface-1 border border-white/10 rounded-lg p-8"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ backgroundColor: "rgba(226,125,96,0.15)" }}>
                <LifeBuoy className="w-5 h-5" style={{ color: "#E27D60" }} />
              </div>
              <div>
                <div className="overline">Session paused · Safety first</div>
                <h2 className="text-2xl mt-1">We noticed something important.</h2>
              </div>
            </div>
            <p className="text-slate-300 text-sm leading-relaxed mb-6">
              What you shared sounded serious to us. You matter, and support is one call away. If you're in immediate danger, please reach out now.
            </p>

            <div className="flex gap-2 mb-4">
              {["US", "IN"].map((c) => (
                <button
                  key={c}
                  data-testid={`helpline-tab-${c}`}
                  onClick={() => setCountry(c)}
                  className={`px-4 py-1.5 rounded-full text-xs transition-colors ${country === c ? "bg-[#8FA396] text-[#0B0F12]" : "bg-[#13181D] text-slate-300 hover:bg-[#1A2128]"}`}
                >
                  {c === "US" ? "United States" : "India"}
                </button>
              ))}
            </div>

            <div className="space-y-2 mb-8">
              {(lines[country] || []).map((h) => (
                <a
                  key={h.name}
                  href={h.url}
                  target="_blank"
                  rel="noreferrer"
                  data-testid={`helpline-${h.name}`}
                  className="flex items-center justify-between p-4 rounded-md surface-2 border border-white/5 hover:border-white/15 transition-colors"
                >
                  <div>
                    <div className="font-medium">{h.name}</div>
                    <div className="text-xs text-slate-400 flex items-center gap-2 mt-1">
                      <Phone className="w-3 h-3" /> {h.phone} <span className="opacity-60">·</span> {h.hours}
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-slate-500" />
                </a>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Button
                data-testid="crisis-i-am-safe"
                variant="outline"
                onClick={() => resolve("safe")}
                disabled={resolving}
                className="rounded-full border-white/10 bg-[#13181D] hover:bg-[#1A2128]"
              >
                <Check className="w-4 h-4 mr-2" /> I'm safe right now
              </Button>
              <Button
                data-testid="crisis-need-help"
                onClick={() => resolve("help")}
                disabled={resolving}
                className="rounded-full bg-[#E27D60] hover:bg-[#e08b72] text-[#0B0F12] font-semibold"
              >
                <PhoneCall className="w-4 h-4 mr-2" /> I need help
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
