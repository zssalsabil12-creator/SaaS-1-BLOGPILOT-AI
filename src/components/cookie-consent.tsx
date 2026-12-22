'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type AnalyticsChoice = 'accepted' | 'rejected';
const CONSENT_KEY = 'bp_cookie_consent';

export function CookieConsent() {
  const [choice, setChoice] = useState<AnalyticsChoice | null>(null);
  const [ready, setReady] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try {
        const stored = window.localStorage.getItem(CONSENT_KEY);
        setChoice(stored === 'accepted' || stored === 'rejected' ? stored : null);
        if (stored !== 'accepted') window.localStorage.removeItem('bp_ref');
      } catch {
        setChoice(null);
      }
      setReady(true);
    });

    const openSettings = () => setSettingsOpen(true);
    window.addEventListener('bp:open-cookie-settings', openSettings);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('bp:open-cookie-settings', openSettings);
    };
  }, []);

  function saveChoice(next: AnalyticsChoice) {
    try {
      window.localStorage.setItem(CONSENT_KEY, next);
      if (next === 'rejected') window.localStorage.removeItem('bp_ref');
    } catch {
      // The current-page choice still applies if browser storage is blocked.
    }
    setChoice(next);
    setSettingsOpen(false);
    window.dispatchEvent(new Event('bp:cookie-consent-updated'));
  }

  if (!ready || (choice !== null && !settingsOpen)) return null;

  return (
    <section
      role="region"
      aria-label="Cookie and analytics preferences"
      className="fixed inset-x-3 bottom-3 z-[250] mx-auto max-w-3xl rounded-2xl border border-[#D6D0C0] bg-[#FFFEFA] p-5 text-[#14171A] shadow-[0_18px_55px_-22px_rgba(0,0,0,.38)] sm:inset-x-5 sm:bottom-5 sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-2xl">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8F5A14]">Privacy choices</p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight">{settingsOpen ? 'Cookie Settings' : 'Your cookie choices'}</h2>
          <p className="mt-2 text-sm leading-6 text-[#4A504C]">
            Essential storage keeps your account session and requested features working. Optional first-party analytics help us understand which public tools are used. Analytics stay off unless you allow them. BlogPilot does not currently use third-party advertising cookies or advertising pixels.
          </p>
          <p className="mt-2 text-xs leading-5 text-[#75736A]">
            Read our <Link href="/cookies" className="font-semibold underline underline-offset-4">Cookie Policy</Link> and <Link href="/privacy" className="font-semibold underline underline-offset-4">Privacy Policy</Link>.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 sm:max-w-[14rem] sm:justify-end">
          {settingsOpen && choice !== null ? (
            <button type="button" onClick={() => setSettingsOpen(false)} className="rounded-lg border border-[#D6D0C0] px-3 py-2 text-sm font-semibold text-[#4A504C]">Close</button>
          ) : null}
          <button type="button" onClick={() => saveChoice('rejected')} className="rounded-lg border border-[#D6D0C0] bg-white px-3 py-2 text-sm font-semibold text-[#303630] transition hover:bg-[#F2EEE4]">Reject analytics</button>
          <button type="button" onClick={() => saveChoice('accepted')} className="rounded-lg bg-[#1D4B37] px-3 py-2 text-sm font-semibold text-white transition hover:bg-[#143826]">Allow analytics</button>
        </div>
      </div>
    </section>
  );
}
