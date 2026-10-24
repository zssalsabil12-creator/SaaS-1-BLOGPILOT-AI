'use client';

import { Keyboard } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const GROUPS: Array<{ label: string; rows: Array<{ keys: string[]; action: string }> }> = [
  {
    label: 'Navigate',
    rows: [
      { keys: ['C'], action: 'Command Center' },
      { keys: ['O'], action: 'Opportunities' },
      { keys: ['G'], action: 'Generate article' },
      { keys: ['H'], action: 'Articles' },
      { keys: ['A'], action: 'Rankings' },
      { keys: ['S'], action: 'Content Strategy' },
      { keys: ['L'], action: 'Link Library' },
    ],
  },
  {
    label: 'Workspace',
    rows: [
      { keys: ['⌘/Ctrl', 'K'], action: 'Search workspace' },
      { keys: ['⌘/Ctrl', 'B'], action: 'Toggle sidebar' },
      { keys: ['?'], action: 'Open this help' },
      { keys: ['Esc'], action: 'Close dialogs' },
    ],
  },
];

function Kbd({ children }: { children: string }) {
  return (
    <kbd className="inline-flex min-w-7 items-center justify-center rounded-md border border-border bg-muted px-1.5 py-1 font-mono text-[11px] font-semibold text-foreground">
      {children}
    </kbd>
  );
}

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="icon-tile size-7 [&>svg]:size-3.5"><Keyboard className="size-3.5" /></span>
            Keyboard shortcuts
          </DialogTitle>
          <DialogDescription>
            Single-letter navigation works anywhere except while typing. Press <Kbd>?</Kbd> anytime to reopen this list.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {GROUPS.map((g) => (
            <div key={g.label}>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{g.label}</p>
              <ul className="divide-y divide-border/50 rounded-xl border border-border/60">
                {g.rows.map((r) => (
                  <li key={r.action} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="text-xs font-medium">{r.action}</span>
                    <span className="flex items-center gap-1">
                      {r.keys.map((k) => <Kbd key={k}>{k}</Kbd>)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
