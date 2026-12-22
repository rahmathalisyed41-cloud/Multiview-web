import { useEffect, useMemo } from 'react';
import {
  Award,
  CheckCircle2,
  Globe,
  Lock,
  Printer,
  ShieldCheck,
  X,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import { useFirebase } from '../context/FirebaseContext';
import { FOUNDER_EMAIL } from '../firebase';

interface WebCertificateModalProps {
  open: boolean;
  onClose: () => void;
}

function buildCertificateId(origin: string, brand: string): string {
  const seed = `${firebaseConfig.projectId}|${origin}|${brand}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return `MV-CERT-${hash.toString(16).toUpperCase().padStart(8, '0')}`;
}

export function WebCertificateModal({ open, onClose }: WebCertificateModalProps) {
  const { appConfig } = useFirebase();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const details = useMemo(() => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://localhost';
    const isHttps = origin.startsWith('https://');
    const brandName = appConfig.brandName || 'MultiView Video Browser';
    const issuedAt = new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });

    return {
      origin,
      isHttps,
      brandName,
      issuedAt,
      certId: buildCertificateId(origin, brandName),
      adsConfigured:
        appConfig.adsEnabled &&
        Boolean(appConfig.adsenseClientId) &&
        Boolean(appConfig.adsenseSlotId),
      upiConfigured: Boolean(appConfig.upiId),
    };
  }, [appConfig]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="web-cert-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs overflow-y-auto print:static print:bg-white print:p-0"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl my-auto bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden print:shadow-none print:border-none print:max-w-none print:rounded-none">
        {/* Top Action Bar (hidden when printing) */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 print:hidden">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Award className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>Website Ownership Certificate</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close web certificate"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-zinc-800"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable Certificate Body */}
        <div id="printable-web-certificate" className="p-6 sm:p-10 bg-white text-slate-900">
          <div className="border-2 border-slate-900 rounded-xl p-1.5">
            <div className="border border-blue-600/40 rounded-lg px-5 py-7 sm:px-8 sm:py-9 space-y-6 text-center">
              <div className="flex flex-col items-center gap-2">
                <div className="w-14 h-14 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700">
                  <ShieldCheck className="w-8 h-8" aria-hidden="true" />
                </div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-blue-700">
                  Website Ownership &amp; Configuration Certificate
                </div>
                <h2
                  id="web-cert-title"
                  className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900"
                >
                  {details.brandName}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 max-w-md">
                  This certifies the registered configuration and verified founder ownership records for the web application below.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left text-xs bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="space-y-0.5 sm:col-span-2">
                  <div className="text-[11px] uppercase tracking-wide text-slate-500 flex items-center gap-1">
                    <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Website Origin URL</span>
                  </div>
                  <div className="font-mono font-semibold text-slate-900 break-all">
                    {details.origin}
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="text-[11px] uppercase tracking-wide text-slate-500">
                    Verified Founder Account
                  </div>
                  <div className="font-mono font-semibold text-slate-900 break-all">
                    {FOUNDER_EMAIL}
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="text-[11px] uppercase tracking-wide text-slate-500">
                    Connection Protocol (SSL / TLS)
                  </div>
                  <div className="font-semibold inline-flex items-center gap-1 text-emerald-700">
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {details.isHttps
                        ? 'HTTPS Encrypted (Host-Issued TLS)'
                        : 'HTTP (Enable HTTPS on Host)'}
                    </span>
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="text-[11px] uppercase tracking-wide text-slate-500">
                    Firebase Project ID
                  </div>
                  <div className="font-mono text-slate-800">{firebaseConfig.projectId}</div>
                </div>

                <div className="space-y-0.5">
                  <div className="text-[11px] uppercase tracking-wide text-slate-500">
                    Certificate Reference ID
                  </div>
                  <div className="font-mono font-semibold text-blue-700">{details.certId}</div>
                </div>

                <div className="space-y-0.5">
                  <div className="text-[11px] uppercase tracking-wide text-slate-500">
                    Google AdSense Integration
                  </div>
                  <div className="font-medium text-slate-800">
                    {details.adsConfigured
                      ? `Active (${appConfig.adsenseClientId})`
                      : 'Slots Installed · Awaiting Publisher ID'}
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="text-[11px] uppercase tracking-wide text-slate-500">
                    Date Generated
                  </div>
                  <div className="font-medium text-slate-800">{details.issuedAt}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11px] font-medium text-slate-700">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  Official YouTube IFrame Player API
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  Firebase Firestore Security Rules
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  No Simulated Views or Engagement
                </span>
              </div>

              <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-slate-500 text-left">
                <p className="max-w-md leading-relaxed">
                  Note: This is a printable platform ownership and configuration summary. Trusted browser SSL/TLS certificates are issued automatically by your hosting provider (HTTPS / Let&apos;s Encrypt / Google Trust Services).
                </p>
                <div className="text-center sm:text-right shrink-0">
                  <div className="font-display font-bold text-slate-900 text-xs">
                    {details.brandName}
                  </div>
                  <div className="text-[10px] text-slate-500">Founder Record</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
