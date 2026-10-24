'use client';

import { useEffect, useState } from 'react';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Sparkles, Loader2 } from 'lucide-react';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

export interface BrandVoice {
  name?: string;
  description?: string;
  audience?: string;
  dos?: string[];
  donts?: string[];
  bannedWords?: string[];
}

function toLines(arr?: string[]) {
  return (arr || []).join('\n');
}
function fromLines(text: string): string[] {
  return text
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
    .slice(0, 10);
}

const fieldCls =
  'w-full rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/30';

export function BrandVoiceDialog({ children, onSaved }: { children: React.ReactNode; onSaved?: (bv: BrandVoice) => void }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [audience, setAudience] = useState('');
  const [dos, setDos] = useState('');
  const [donts, setDonts] = useState('');
  const [banned, setBanned] = useState('');

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    fetch('/api/settings/brand-voice')
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        const bv: BrandVoice | null = j?.data?.brandVoice;
        if (bv) {
          setName(bv.name || '');
          setDescription(bv.description || '');
          setAudience(bv.audience || '');
          setDos(toLines(bv.dos));
          setDonts(toLines(bv.donts));
          setBanned(toLines(bv.bannedWords));
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open]);

  async function handleSave() {
    setSaving(true);
    try {
      const payload: BrandVoice = {
        name: name.trim() || undefined,
        description: description.trim() || undefined,
        audience: audience.trim() || undefined,
        dos: fromLines(dos),
        donts: fromLines(donts),
        bannedWords: fromLines(banned),
      };
      const res = await fetch('/api/settings/brand-voice', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || 'Save failed');
      toast.success('Brand voice saved');
      onSaved?.(j.data.brandVoice);
      setOpen(false);
    } catch (e) {
      toast.error(getErrorMessage(e, 'Could not save brand voice'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-xl bg-card border-border">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground">
            <Sparkles className="size-4 text-cyan-400" /> Brand Voice
          </DialogTitle>
          <DialogDescription>
            Teach the AI your consistent style. Applied automatically whenever you generate content.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-10 text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
          </div>
        ) : (
          <div className="space-y-4 max-h-[60vh] overflow-auto pr-1">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">Voice name</label>
                <Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. The Friendly Expert" className={fieldCls} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">Target audience</label>
                <Input value={audience} onChange={e => setAudience(e.target.value)} placeholder="e.g. busy SaaS founders" className={fieldCls} />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Style description</label>
              <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} placeholder="How should the writing sound? e.g. Confident but never arrogant; uses short, punchy sentences and real examples." className={`${fieldCls} resize-none`} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">Do this (one per line)</label>
                <textarea value={dos} onChange={e => setDos(e.target.value)} rows={4} placeholder="Use concrete examples" className={`${fieldCls} resize-none`} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">Avoid this (one per line)</label>
                <textarea value={donts} onChange={e => setDonts(e.target.value)} rows={4} placeholder="No corporate buzzwords" className={`${fieldCls} resize-none`} />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">Banned words (one per line)</label>
              <textarea value={banned} onChange={e => setBanned(e.target.value)} rows={2} placeholder="leverage, synergy, utilize" className={`${fieldCls} resize-none`} />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
          <Button onClick={handleSave} disabled={saving} className="rounded-xl btn-brand font-semibold">
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} Save voice
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
