import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  IndianRupee,
  LogIn,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useFirebase } from '../context/FirebaseContext';
import {
  loadUserSubscriptionPayments,
  submitSubscriptionPayment,
} from '../services/firestoreService';
import {
  DB_CONSTRAINTS,
  SUBSCRIPTION_PLANS,
  type SubscriptionPayment,
  type SubscriptionPlan,
} from '../types/database';
import {
  buildUpiPaymentLinks,
  generateOrderRef,
  isValidConfiguredUpiId,
} from '../utils/upi';

interface SubscriptionSectionProps {
  onOpenAdminUpiSettings?: () => void;
  externalSelectedPlan?: SubscriptionPlan | null;
  onClearExternalPlan?: () => void;
}

function formatDateShort(ts?: { toDate: () => Date }): string {
  if (!ts) return '—';
  try {
    return ts.toDate().toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function SubscriptionSection({
  onOpenAdminUpiSettings,
  externalSelectedPlan,
  onClearExternalPlan,
}: SubscriptionSectionProps) {
  const {
    user,
    isFounder,
    appConfig,
    userSubscription,
    hasActiveSubscription,
    signingIn,
    signInWithGoogle,
    refreshUserSubscription,
  } = useFirebase();

  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null);
  const [orderRef, setOrderRef] = useState('');
  const [utrInput, setUtrInput] = useState('');
  const [payerUpiInput, setPayerUpiInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalFeedback, setModalFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<'upi' | 'amount' | 'ref' | null>(null);

  const [myPayments, setMyPayments] = useState<SubscriptionPayment[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const upiConfigured = isValidConfiguredUpiId(appConfig.upiId || '');

  const fetchHistory = useCallback(async () => {
    if (!user) {
      setMyPayments([]);
      return;
    }
    setLoadingHistory(true);
    try {
      const list = await loadUserSubscriptionPayments(user.uid);
      setMyPayments(list);
    } catch (err) {
      console.error('Failed to fetch payment history:', err);
    } finally {
      setLoadingHistory(false);
    }
  }, [user]);

  useEffect(() => {
    void fetchHistory();
  }, [fetchHistory]);

  const openCheckout = useCallback((plan: SubscriptionPlan) => {
    setSelectedPlan(plan);
    setOrderRef(generateOrderRef());
    setUtrInput('');
    setPayerUpiInput('');
    setModalFeedback(null);
    setCopiedField(null);
  }, []);

  useEffect(() => {
    if (externalSelectedPlan) {
      openCheckout(externalSelectedPlan);
      onClearExternalPlan?.();
    }
  }, [externalSelectedPlan, openCheckout, onClearExternalPlan]);

  useEffect(() => {
    if (!selectedPlan) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedPlan(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedPlan]);

  const upiLinks = useMemo(() => {
    if (!selectedPlan || !upiConfigured) return null;
    return buildUpiPaymentLinks({
      upiId: appConfig.upiId,
      payeeName: appConfig.upiPayeeName || appConfig.brandName || 'MultiView',
      amountInr: selectedPlan.amountInr,
      note: `${selectedPlan.label} Plan ${orderRef}`,
      orderRef,
    });
  }, [selectedPlan, upiConfigured, appConfig.upiId, appConfig.upiPayeeName, appConfig.brandName, orderRef]);

  const daysRemaining = useMemo(() => {
    const expMs = userSubscription?.expiresAt?.toMillis() ?? 0;
    if (!expMs || userSubscription?.status !== 'active') return 0;
    return Math.max(0, Math.ceil((expMs - Date.now()) / (24 * 60 * 60 * 1000)));
  }, [userSubscription]);

  const handleCopy = async (text: string, field: 'upi' | 'amount' | 'ref') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedPlan) return;

    setSubmitting(true);
    setModalFeedback(null);
    try {
      await submitSubscriptionPayment(user, {
        planId: selectedPlan.id,
        orderRef,
        utrNumber: utrInput,
        payerUpiId: payerUpiInput,
        upiIdUsed: appConfig.upiId,
      });
      await Promise.all([fetchHistory(), refreshUserSubscription()]);
      setModalFeedback({
        type: 'success',
        text: `Payment proof submitted! Your ${selectedPlan.label} plan (₹${selectedPlan.amountInr}) will be activated once the owner verifies UTR ${utrInput.trim().toUpperCase()} in Google Pay / PhonePe.`,
      });
      setUtrInput('');
      setPayerUpiInput('');
    } catch (error) {
      setModalFeedback({
        type: 'error',
        text:
          error instanceof Error
            ? error.message
            : 'Could not submit payment proof. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (!appConfig.subscriptionsEnabled && !isFounder) {
    return null;
  }

  return (
    <section
      id="plans"
      aria-labelledby="plans-heading"
      className="pt-5 border-t border-slate-200 dark:border-zinc-800 max-w-7xl mx-auto space-y-4"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
            <Crown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Direct UPI Plans · Google Pay / PhonePe</span>
          </div>
          <h2
            id="plans-heading"
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white"
          >
            Subscription Plans (अनलिमिटेड वीडियोज़)
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400">
            Pay directly via Google Pay, PhonePe, Paytm, or any UPI app — 0% gateway fees, straight to the owner&apos;s bank account.
          </p>
        </div>

        {!upiConfigured && isFounder && onOpenAdminUpiSettings && (
          <button
            type="button"
            onClick={onOpenAdminUpiSettings}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[32px] rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold whitespace-nowrap self-start sm:self-auto"
          >
            <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Your UPI ID in Admin</span>
          </button>
        )}
      </div>

      {/* Active Subscription Banner */}
      {user && hasActiveSubscription && !isFounder && userSubscription && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30">
          <div className="flex items-center gap-2.5">
            <CheckCircle2
              className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0"
              aria-hidden="true"
            />
            <div className="text-sm text-emerald-950 dark:text-emerald-100">
              <span className="font-semibold">Active Plan: {userSubscription.planLabel}</span>
              <span className="mx-2 text-emerald-400">·</span>
              <span className="font-mono tabular-nums text-xs sm:text-sm">
                Valid until {formatDateShort(userSubscription.expiresAt)} ({daysRemaining}{' '}
                {daysRemaining === 1 ? 'day' : 'days'} left)
              </span>
            </div>
          </div>
          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
            Renew anytime — remaining days are stacked
          </span>
        </div>
      )}

      {/* 5 Pricing Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-stretch">
        {SUBSCRIPTION_PLANS.map((plan) => (
          <div
            key={plan.id}
            className={`relative flex flex-col justify-between rounded-lg p-3.5 border transition-colors ${
              plan.highlighted
                ? 'bg-slate-900 dark:bg-zinc-900 text-white border-blue-600 ring-1 ring-blue-600/40'
                : 'bg-white dark:bg-zinc-900/90 text-slate-900 dark:text-zinc-100 border-slate-200 dark:border-zinc-800 hover:border-blue-500/60'
            }`}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-1.5 min-h-[20px]">
                <h3
                  className={`font-display text-xs font-semibold ${
                    plan.highlighted ? 'text-white' : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {plan.label}
                </h3>
                {plan.badge && (
                  <span
                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap ${
                      plan.highlighted
                        ? 'bg-blue-600 text-white'
                        : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                    }`}
                  >
                    {plan.badge}
                  </span>
                )}
              </div>

              <div className="space-y-0.5">
                <div className="flex items-baseline gap-0.5 font-mono tabular-nums">
                  <span className="text-sm font-semibold">₹</span>
                  <span className="text-2xl font-bold tracking-tight">{plan.amountInr}</span>
                </div>
                <div
                  className={`text-[11px] ${
                    plan.highlighted ? 'text-zinc-300' : 'text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {plan.hindiLabel} · ₹{plan.perMonthInr}/mo ({plan.durationDays}d)
                </div>
              </div>

              <ul className="space-y-1.5 pt-2 border-t border-slate-200/70 dark:border-zinc-800">
                {plan.features.map((feat) => (
                  <li
                    key={feat}
                    className={`flex items-start gap-1.5 text-[11px] leading-snug ${
                      plan.highlighted ? 'text-zinc-200' : 'text-slate-600 dark:text-zinc-300'
                    }`}
                  >
                    <Check
                      className={`w-3 h-3 mt-0.5 shrink-0 ${
                        plan.highlighted ? 'text-blue-400' : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => openCheckout(plan)}
              className={`mt-3.5 w-full min-h-[34px] px-3 py-1.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                plan.highlighted
                  ? 'bg-blue-600 hover:bg-blue-500 text-white'
                  : 'bg-slate-900 dark:bg-zinc-100 hover:bg-blue-600 dark:hover:bg-blue-500 text-white dark:text-zinc-900 dark:hover:text-white'
              }`}
            >
              Pay ₹{plan.amountInr} via UPI
            </button>
          </div>
        ))}
      </div>

      {/* User's Payment Submissions History */}
      {user && (loadingHistory || myPayments.length > 0) && (
        <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Your Recent UPI Payments
            </h3>
            {loadingHistory && (
              <span className="text-xs text-slate-500 dark:text-zinc-400">Refreshing...</span>
            )}
          </div>
          <div className="divide-y divide-slate-200 dark:divide-zinc-800">
            {myPayments.map((p) => (
              <div
                key={p.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-medium text-slate-900 dark:text-zinc-100">
                    {p.planLabel} · ₹{p.amountInr}
                    <span className="mx-1.5 text-slate-300 dark:text-zinc-700">·</span>
                    <span className="font-mono text-slate-600 dark:text-zinc-400">
                      UTR: {p.utrNumber}
                    </span>
                  </div>
                  <div className="text-slate-500 dark:text-zinc-400">
                    Submitted {formatDateShort(p.createdAt)}
                    {p.adminNotes ? ` · Note: ${p.adminNotes}` : ''}
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 font-semibold capitalize self-start sm:self-auto ${
                    p.status === 'approved'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : p.status === 'rejected'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {p.status === 'pending' && <Clock className="w-3.5 h-3.5" aria-hidden="true" />}
                  {p.status === 'approved' && (
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {p.status === 'rejected' && (
                    <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {p.status === 'pending'
                      ? 'Pending Verification'
                      : p.status === 'approved'
                      ? 'Approved'
                      : 'Rejected'}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* UPI Checkout Modal */}
      {selectedPlan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="upi-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedPlan(null);
          }}
        >
          <div className="w-full max-w-lg my-auto bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 p-5 border-b border-slate-200 dark:border-zinc-800">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                  <IndianRupee className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Direct Google Pay / PhonePe Payment</span>
                </div>
                <h3
                  id="upi-modal-title"
                  className="font-display text-lg font-bold text-slate-900 dark:text-white"
                >
                  {selectedPlan.label} Plan — ₹{selectedPlan.amountInr}
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  {selectedPlan.hindiLabel} · {selectedPlan.durationDays} days unlimited videos
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlan(null)}
                aria-label="Close payment modal"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
              {!user ? (
                <div className="text-center py-6 space-y-4">
                  <ShieldCheck
                    className="w-10 h-10 text-blue-600 dark:text-blue-400 mx-auto"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      Sign in to Link Your Plan
                    </h4>
                    <p className="text-sm text-slate-600 dark:text-zinc-400">
                      Sign in with Google first so your verified payment activates the subscription directly on your account.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    disabled={signingIn}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50"
                  >
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                    <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
                  </button>
                </div>
              ) : !upiConfigured || !upiLinks ? (
                <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-5 text-center space-y-3">
                  <AlertCircle
                    className="w-9 h-9 text-amber-600 dark:text-amber-400 mx-auto"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      Owner UPI ID Not Configured Yet
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                      Direct Google Pay / PhonePe payments require the owner&apos;s real UPI ID. Once configured in the Founder Admin Panel, the QR code and instant pay buttons appear here automatically.
                    </p>
                  </div>
                  {isFounder && onOpenAdminUpiSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlan(null);
                        onOpenAdminUpiSettings();
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                    >
                      <span>Configure UPI ID in Founder Admin</span>
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {/* Step 1: QR & Instant UPI App Buttons */}
                  <div className="space-y-3">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                      Step 1 · Scan QR or Tap UPI App
                    </div>

                    <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800">
                      <div className="bg-white p-3 rounded-xl border border-slate-200 shrink-0">
                        <QRCodeSVG
                          value={upiLinks.standardUri}
                          size={140}
                          level="M"
                          includeMargin={false}
                        />
                      </div>

                      <div className="flex-1 w-full space-y-2.5 text-xs">
                        <div className="space-y-0.5">
                          <span className="text-slate-500 dark:text-zinc-400">Pay to</span>
                          <div className="font-semibold text-sm text-slate-900 dark:text-white">
                            {appConfig.upiPayeeName || appConfig.brandName || 'MultiView'}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
                          <span className="font-mono text-slate-800 dark:text-zinc-200 truncate">
                            {appConfig.upiId}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopy(appConfig.upiId, 'upi')}
                            className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium shrink-0"
                          >
                            {copiedField === 'upi' ? (
                              <>
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="text-slate-500 dark:text-zinc-400">Amount: </span>
                            <span className="font-mono font-bold text-slate-900 dark:text-white">
                              ₹{selectedPlan.amountInr}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(String(selectedPlan.amountInr), 'amount')
                            }
                            className="text-blue-600 dark:text-blue-400 font-medium"
                          >
                            {copiedField === 'amount' ? 'Copied!' : 'Copy Amount'}
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="truncate">
                            <span className="text-slate-500 dark:text-zinc-400">Ref: </span>
                            <span className="font-mono text-slate-700 dark:text-zinc-300">
                              {orderRef}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopy(orderRef, 'ref')}
                            className="text-blue-600 dark:text-blue-400 font-medium shrink-0"
                          >
                            {copiedField === 'ref' ? 'Copied!' : 'Copy Ref'}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Direct Deep Links for Mobile */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      <a
                        href={upiLinks.gpayUri}
                        className="inline-flex items-center justify-center px-2.5 py-2 min-h-[34px] rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold text-center transition-colors"
                      >
                        Google Pay
                      </a>
                      <a
                        href={upiLinks.phonepeUri}
                        className="inline-flex items-center justify-center px-2.5 py-2 min-h-[34px] rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold text-center transition-colors"
                      >
                        PhonePe
                      </a>
                      <a
                        href={upiLinks.paytmUri}
                        className="inline-flex items-center justify-center px-2.5 py-2 min-h-[34px] rounded-md bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold text-center transition-colors"
                      >
                        Paytm
                      </a>
                      <a
                        href={upiLinks.standardUri}
                        className="inline-flex items-center justify-center px-2.5 py-2 min-h-[34px] rounded-md border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-200 text-[11px] font-semibold text-center transition-colors"
                      >
                        Any UPI App
                      </a>
                    </div>
                  </div>

                  {/* Step 2: Submit UTR */}
                  <form
                    onSubmit={handleSubmitProof}
                    className="pt-4 border-t border-slate-200 dark:border-zinc-800 space-y-3"
                  >
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                        Step 2 · Submit UTR / Reference Number
                      </div>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        After paying ₹{selectedPlan.amountInr}, copy the 12-digit UTR / UPI Transaction ID from your Google Pay or PhonePe receipt and submit it below.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="utr-number-input"
                        className="text-xs font-medium text-slate-700 dark:text-zinc-300"
                      >
                        12-Digit UTR / UPI Reference Number *
                      </label>
                      <input
                        id="utr-number-input"
                        type="text"
                        required
                        minLength={12}
                        maxLength={22}
                        autoComplete="off"
                        placeholder="e.g. 435612345678"
                        value={utrInput}
                        onChange={(e) => setUtrInput(e.target.value.toUpperCase())}
                        className="w-full min-h-[42px] px-3 py-2 text-sm font-mono uppercase rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="payer-upi-input"
                        className="text-xs font-medium text-slate-700 dark:text-zinc-300"
                      >
                        Your UPI ID (Optional, helps faster verification)
                      </label>
                      <input
                        id="payer-upi-input"
                        type="text"
                        maxLength={DB_CONSTRAINTS.UPI_ID_MAX}
                        autoComplete="off"
                        placeholder="e.g. yourname@okaxis"
                        value={payerUpiInput}
                        onChange={(e) => setPayerUpiInput(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>

                    {modalFeedback && (
                      <div
                        role={modalFeedback.type === 'error' ? 'alert' : 'status'}
                        className={`flex items-start gap-2 px-3.5 py-2.5 rounded-lg border text-xs ${
                          modalFeedback.type === 'error'
                            ? 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                            : 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {modalFeedback.type === 'error' ? (
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        )}
                        <span>{modalFeedback.text}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full inline-flex items-center justify-center gap-1.5 min-h-[36px] px-4 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {submitting ? 'Submitting Payment Proof...' : 'Submit UTR for Activation'}
                      </span>
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
