import { CommandDialog, CommandInput, CommandList, CommandGroup, CommandItem, CommandEmpty } from "@/components/ui/command";
import { LayoutDashboard, MessageCircle, LineChart, Settings, ShieldAlert, BookOpen, Mail } from "lucide-react";

export default function CommandPalette({ open, onOpenChange, onSelect, isGuardian }) {
  const items = [
    { label: "Go to Dashboard", path: "/dashboard", icon: LayoutDashboard },
    { label: "Talk to Companion", path: "/companion", icon: MessageCircle },
    { label: "Open Journal", path: "/journal", icon: BookOpen },
    { label: "View Analytics", path: "/analytics", icon: LineChart },
    { label: "Weekly Reflection", path: "/weekly", icon: Mail },
    { label: "Open Settings", path: "/settings", icon: Settings },
  ];
  if (isGuardian) items.push({ label: "Guardian Console", path: "/guardian", icon: ShieldAlert });

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Type a command…" data-testid="command-input" />
      <CommandList>
        <CommandEmpty>No results.</CommandEmpty>
        <CommandGroup heading="Navigate">
          {items.map((it) => (
            <CommandItem key={it.path} onSelect={() => onSelect(it.path)} data-testid={`cmd-${it.path.slice(1)}`}>
              <it.icon className="w-4 h-4 mr-2" />
              {it.label}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
