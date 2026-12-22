import { useEffect, useRef } from 'react';
import { DB_CONSTRAINTS } from '../types/database';

export type AdPlacement = 'opening' | 'after-load' | 'milestone';

interface AdBannerSlotProps {
  adsEnabled: boolean;
  clientId: string;
  slotId: string;
  placement?: AdPlacement;
  refreshKey?: string | number;
  className?: string;
}

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

function ensureAdSenseScript(clientId: string): void {
  const existingScript = document.querySelector<HTMLScriptElement>(
    'script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]'
  );
  if (existingScript) return;

  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
    clientId
  )}`;
  document.head.appendChild(script);
}

const PLACEMENT_LABELS: Record<AdPlacement, string> = {
  opening: 'Advertisement',
  'after-load': 'Advertisement',
  milestone: 'Sponsored Advertisement',
};

export function AdBannerSlot({
  adsEnabled,
  clientId,
  slotId,
  placement = 'after-load',
  refreshKey = 0,
  className = '',
}: AdBannerSlotProps) {
  const pushedKeyRef = useRef<string | null>(null);
  const insRef = useRef<HTMLModElement | null>(null);
  const instanceKey = `${placement}-${slotId}-${refreshKey}`;

  const isValid =
    adsEnabled &&
    Boolean(clientId) &&
    Boolean(slotId) &&
    DB_CONSTRAINTS.ADSENSE_CLIENT_REGEX.test(clientId) &&
    DB_CONSTRAINTS.ADSENSE_SLOT_REGEX.test(slotId);

  useEffect(() => {
    if (!isValid) return;

    ensureAdSenseScript(clientId);

    const insEl = insRef.current;
    if (!insEl) return;
    if (pushedKeyRef.current === instanceKey) return;
    if (insEl.getAttribute('data-adsbygoogle-status')) return;
    pushedKeyRef.current = instanceKey;

    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch {
      // Ignore if blocked by ad blocker or browser policy
    }
  }, [isValid, clientId, instanceKey]);

  if (!isValid) return null;

  return (
    <aside
      data-ad-placement={placement}
      aria-label={PLACEMENT_LABELS[placement]}
      className={`max-w-7xl mx-auto w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg p-2 text-center print:hidden ${className}`}
    >
      <div className="text-[10px] font-medium tracking-wide uppercase text-slate-400 dark:text-zinc-500 mb-1">
        {PLACEMENT_LABELS[placement]}
      </div>
      <ins
        ref={insRef}
        key={instanceKey}
        className="adsbygoogle block w-full min-h-[90px]"
        style={{ display: 'block' }}
        data-ad-client={clientId}
        data-ad-slot={slotId}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
