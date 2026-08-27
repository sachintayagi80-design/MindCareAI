import { useState } from "react";
import { motion } from "framer-motion";
import { LifeBuoy } from "lucide-react";
import { api } from "@/lib/api";
import CrisisOverlay from "@/components/CrisisOverlay";

export default function PanicButton() {
  const [open, setOpen] = useState(false);
  const [eventId, setEventId] = useState(null);

  const trigger = async () => {
    try {
      const { data } = await api.post("/safety/panic");
      setEventId(data.event_id);
    } catch { /* still open the overlay */ }
    setOpen(true);
  };

  return (
    <>
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.96 }}
        onClick={trigger}
        data-testid="panic-button"
        aria-label="I need help now"
        className="fixed bottom-6 right-6 z-40 flex items-center gap-2 px-5 py-3 rounded-full font-semibold text-[#0B0F12] shadow-lg"
        style={{
          backgroundColor: "#E27D60",
          boxShadow: "0 10px 30px -8px rgba(226,125,96,0.5), 0 0 0 4px rgba(226,125,96,0.15)",
        }}
      >
        <LifeBuoy className="w-4 h-4" />
        <span className="text-sm">I need help now</span>
      </motion.button>
      <CrisisOverlay open={open} eventId={eventId} onClose={() => { setOpen(false); setEventId(null); }} />
    </>
  );
}
