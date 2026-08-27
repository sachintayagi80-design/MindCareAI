import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Plus, Search, Tag, Trash2, BookOpen, Sparkles, RefreshCcw } from "lucide-react";

function NewEntryDialog({ onDone }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [tagsRaw, setTagsRaw] = useState("");
  const [mood, setMood] = useState([6]);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!content.trim()) return;
    setSaving(true);
    try {
      const tags = tagsRaw.split(",").map((t) => t.trim()).filter(Boolean);
      await api.post("/journal", { title, content, mood: mood[0], tags });
      toast.success("Saved");
      setOpen(false); setTitle(""); setContent(""); setTagsRaw(""); setMood([6]);
      onDone?.();
    } catch { toast.error("Failed"); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button data-testid="btn-new-journal" className="rounded-full bg-[#8FA396] hover:bg-[#A9C0B1] text-[#0B0F12] font-semibold">
          <Plus className="w-4 h-4 mr-2" /> New entry
        </Button>
      </DialogTrigger>
      <DialogContent className="bg-[#13181D] border-white/10 text-slate-100 max-w-2xl">
        <DialogHeader><DialogTitle>New journal entry</DialogTitle></DialogHeader>
        <div className="space-y-4 pt-2">
          <div>
            <Label className="text-slate-300 text-xs uppercase tracking-widest">Title (optional)</Label>
            <Input data-testid="journal-title" value={title} onChange={(e) => setTitle(e.target.value)} className="mt-2 bg-[#0B0F12] border-white/10" placeholder="Untitled" />
          </div>
          <div>
            <Label className="text-slate-300 text-xs uppercase tracking-widest">Write freely</Label>
            <Textarea data-testid="journal-content" value={content} onChange={(e) => setContent(e.target.value)} className="mt-2 bg-[#0B0F12] border-white/10 min-h-[180px]" placeholder="What's on your mind…" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-slate-300 text-xs uppercase tracking-widest">Tags (comma-sep)</Label>
              <Input data-testid="journal-tags" value={tagsRaw} onChange={(e) => setTagsRaw(e.target.value)} className="mt-2 bg-[#0B0F12] border-white/10" placeholder="work, sleep, gratitude" />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-2">
                <Label className="text-slate-300 uppercase tracking-widest">Mood</Label>
                <span className="font-mono text-[#8FA396]">{mood[0]}</span>
              </div>
              <div className="pt-3">
                <Slider data-testid="journal-mood" value={mood} onValueChange={setMood} min={1} max={10} />
              </div>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button data-testid="journal-submit" onClick={submit} disabled={saving || !content.trim()} className="rounded-full bg-[#8FA396] hover:bg-[#A9C0B1] text-[#0B0F12]">
            {saving ? "Saving…" : "Save entry"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function Journal() {
  const [entries, setEntries] = useState([]);
  const [tags, setTags] = useState([]);
  const [q, setQ] = useState("");
  const [activeTag, setActiveTag] = useState(null);
  const [loading, setLoading] = useState(true);
  const [prompt, setPrompt] = useState(null);
  const [promptLoading, setPromptLoading] = useState(false);

  const loadPrompt = async () => {
    setPromptLoading(true);
    try {
      const { data } = await api.get("/journal/prompt");
      setPrompt(data.prompt);
    } catch { setPrompt("One kind thing today"); }
    finally { setPromptLoading(false); }
  };
  useEffect(() => { loadPrompt(); }, []);

  const load = async () => {
    setLoading(true);
    try {
      const params = {};
      if (q) params.q = q;
      if (activeTag) params.tag = activeTag;
      const [{ data: list }, { data: tg }] = await Promise.all([
        api.get("/journal", { params }),
        api.get("/journal/tags"),
      ]);
      setEntries(list); setTags(tg);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [q, activeTag]); // eslint-disable-line

  const del = async (id) => {
    if (!confirm("Delete this entry?")) return;
    try { await api.delete(`/journal/${id}`); toast.success("Deleted"); load(); }
    catch { toast.error("Failed"); }
  };

  return (
    <div className="p-10 max-w-6xl">
      <div className="flex items-start justify-between mb-8">
        <div>
          <div className="overline mb-2">Journal</div>
          <h1 className="text-4xl">Write it out.</h1>
          <p className="text-slate-400 mt-2 text-sm max-w-lg">Tag entries with what matters. Everything you write feeds your patterns.</p>
        </div>
        <NewEntryDialog onDone={load} />
      </div>

      <div className="card-tactile p-5 mb-6 flex items-center gap-4" data-testid="daily-prompt">
        <div className="w-10 h-10 rounded-full bg-[#A59CC4]/15 flex items-center justify-center shrink-0">
          <Sparkles className="w-4 h-4 text-[#A59CC4]" />
        </div>
        <div className="flex-1">
          <div className="overline mb-1">Today's prompt</div>
          <div className="text-xl">{promptLoading ? "…" : prompt || "One kind thing today"}</div>
        </div>
        <button data-testid="btn-refresh-prompt" onClick={loadPrompt} disabled={promptLoading} className="text-slate-400 hover:text-slate-200 transition-colors" aria-label="New prompt">
          <RefreshCcw className={`w-4 h-4 ${promptLoading ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="flex gap-3 mb-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input data-testid="journal-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search entries…" className="pl-9 bg-[#13181D] border-white/10" />
        </div>
      </div>

      {tags.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-6">
          <button data-testid="tag-all" onClick={() => setActiveTag(null)} className={`text-xs px-3 py-1 rounded-full transition-colors ${activeTag === null ? "bg-[#8FA396] text-[#0B0F12]" : "bg-[#13181D] text-slate-300 hover:bg-[#1A2128]"}`}>All</button>
          {tags.map((t) => (
            <button key={t.tag} data-testid={`tag-${t.tag}`} onClick={() => setActiveTag(t.tag)} className={`text-xs px-3 py-1 rounded-full transition-colors flex items-center gap-1 ${activeTag === t.tag ? "bg-[#8FA396] text-[#0B0F12]" : "bg-[#13181D] text-slate-300 hover:bg-[#1A2128]"}`}>
              <Tag className="w-3 h-3" /> {t.tag} <span className="opacity-50">{t.count}</span>
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 bg-[#13181D]" />)}</div>
      ) : entries.length === 0 ? (
        <div className="card-tactile p-10 text-center">
          <BookOpen className="w-8 h-8 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-400 text-sm">No entries yet. Start with a single sentence.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map((e, i) => (
            <motion.div key={e.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }} className="card-tactile p-6" data-testid={`entry-${e.id}`}>
              <div className="flex items-start justify-between mb-2">
                <div>
                  <div className="text-xs text-slate-500">{new Date(e.created_at).toLocaleString()}</div>
                  {e.title && <h3 className="text-lg mt-1">{e.title}</h3>}
                </div>
                <div className="flex items-center gap-2">
                  {e.mood != null && <span className="text-xs text-[#8FA396] font-mono">mood {e.mood}</span>}
                  <button data-testid={`del-${e.id}`} onClick={() => del(e.id)} className="text-slate-500 hover:text-[#E27D60] transition-colors"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
              <p className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">{e.content}</p>
              {e.tags?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {e.tags.map((t) => <span key={t} className="text-[10px] px-2 py-0.5 rounded-full bg-[#1A2128] border border-white/5">#{t}</span>)}
                </div>
              )}
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
