import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Crown,
  ExternalLink,
  Inbox,
  IndianRupee,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Smartphone,
  Trash2,
  Tv,
  Users,
} from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import { FOUNDER_EMAIL } from '../firebase';
import {
  createCuratedStream,
  deleteCuratedStream,
  deleteSubscriptionPayment,
  deleteSupportTicket,
  grantManualSubscription,
  loadAllCuratedStreams,
  loadAllSubscriptionPayments,
  loadAllSupportMessages,
  loadAuditLogs,
  loadFounderMetrics,
  loadUsersDirectory,
  reviewSubscriptionPayment,
  revokeUserSubscription,
  saveGlobalAppConfig,
  updateCuratedStream,
  updateSupportTicket,
  updateUserModerationStatus,
} from '../services/firestoreService';
import {
  type AppConfig,
  type AuditLog,
  type CuratedStream,
  DB_CONSTRAINTS,
  type FounderMetrics,
  SUBSCRIPTION_PLANS,
  type SubscriptionPayment,
  type SubscriptionPlanId,
  type SupportMessage,
  type UserProfile,
} from '../types/database';
import { parseYouTubeUrl } from '../utils/youtube';

type AdminTab = 'overview' | 'payments' | 'settings' | 'streams' | 'users' | 'support' | 'audit';

interface FounderAdminPanelProps {
  onLoadStream: (canonicalUrl: string, screenCount: number) => void;
  onBackToPlayer: () => void;
  initialTab?: AdminTab;
}

function formatDate(ts?: { toDate: () => Date }): string {
  if (!ts) return 'Just now';
  try {
    return ts.toDate().toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function FounderAdminPanel({
  onLoadStream,
  onBackToPlayer,
  initialTab = 'overview',
}: FounderAdminPanelProps) {
  const { user, isFounder, appConfig, refreshPublicData, signInWithGoogle, signingIn } =
    useFirebase();

  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const [metrics, setMetrics] = useState<FounderMetrics | null>(null);
  const [configDraft, setConfigDraft] = useState<Omit<AppConfig, 'updatedAt' | 'updatedByUid'>>({
    brandName: appConfig.brandName,
    announcementText: appConfig.announcementText,
    announcementActive: appConfig.announcementActive,
    maintenanceMode: appConfig.maintenanceMode,
    defaultLayout: appConfig.defaultLayout,
    maxScreensAllowed: appConfig.maxScreensAllowed,
    allowPublicPresets: appConfig.allowPublicPresets,
    adsEnabled: appConfig.adsEnabled,
    adsenseClientId: appConfig.adsenseClientId,
    adsenseSlotId: appConfig.adsenseSlotId,
    upiId: appConfig.upiId,
    upiPayeeName: appConfig.upiPayeeName,
    subscriptionsEnabled: appConfig.subscriptionsEnabled,
    requireSubscription: appConfig.requireSubscription,
  });

  const [payments, setPayments] = useState<SubscriptionPayment[]>([]);
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>(
    'pending'
  );
  const [paymentNotes, setPaymentNotes] = useState<Record<string, string>>({});

  const [streams, setStreams] = useState<CuratedStream[]>([]);
  const [newStreamUrl, setNewStreamUrl] = useState('');
  const [newStreamTitle, setNewStreamTitle] = useState('');
  const [newStreamCategory, setNewStreamCategory] = useState('Featured');
  const [newStreamScreens, setNewStreamScreens] = useState(4);

  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [manualPlanChoice, setManualPlanChoice] = useState<Record<string, SubscriptionPlanId>>({});
  const [tickets, setTickets] = useState<SupportMessage[]>([]);
  const [ticketNotes, setTicketNotes] = useState<Record<string, string>>({});
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setConfigDraft({
      brandName: appConfig.brandName,
      announcementText: appConfig.announcementText,
      announcementActive: appConfig.announcementActive,
      maintenanceMode: appConfig.maintenanceMode,
      defaultLayout: appConfig.defaultLayout,
      maxScreensAllowed: appConfig.maxScreensAllowed,
      allowPublicPresets: appConfig.allowPublicPresets,
      adsEnabled: appConfig.adsEnabled,
      adsenseClientId: appConfig.adsenseClientId,
      adsenseSlotId: appConfig.adsenseSlotId,
      upiId: appConfig.upiId,
      upiPayeeName: appConfig.upiPayeeName,
      subscriptionsEnabled: appConfig.subscriptionsEnabled,
      requireSubscription: appConfig.requireSubscription,
    });
  }, [appConfig]);

  const loadTabData = useCallback(
    async (tab: AdminTab) => {
      if (!isFounder) return;
      setLoading(true);
      setFeedback(null);
      try {
        if (tab === 'overview') {
          const data = await loadFounderMetrics();
          setMetrics(data);
        } else if (tab === 'payments') {
          const list = await loadAllSubscriptionPayments();
          setPayments(list);
          const notesMap: Record<string, string> = {};
          for (const p of list) {
            notesMap[p.id] = p.adminNotes || '';
          }
          setPaymentNotes(notesMap);
        } else if (tab === 'streams') {
          const list = await loadAllCuratedStreams();
          setStreams(list);
        } else if (tab === 'users') {
          const list = await loadUsersDirectory();
          setUsersList(list);
        } else if (tab === 'support') {
          const list = await loadAllSupportMessages();
          setTickets(list);
          const notesMap: Record<string, string> = {};
          for (const t of list) {
            notesMap[t.id] = t.adminNotes || '';
          }
          setTicketNotes(notesMap);
        } else if (tab === 'audit') {
          const list = await loadAuditLogs();
          setAuditLogs(list);
        }
      } catch (error) {
        setFeedback({
          type: 'error',
          text: error instanceof Error ? error.message : 'Failed to load admin data.',
        });
      } finally {
        setLoading(false);
      }
    },
    [isFounder]
  );

  useEffect(() => {
    if (isFounder) {
      void loadTabData(activeTab);
    }
  }, [isFounder, activeTab, loadTabData]);

  if (!user) {
    return (
      <section className="max-w-xl mx-auto my-12 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-6 sm:p-8 text-center space-y-4">
        <ShieldCheck className="w-10 h-10 text-blue-600 dark:text-blue-400 mx-auto" aria-hidden="true" />
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Founder Admin Panel
        </h2>
        <p className="text-sm text-slate-600 dark:text-zinc-400">
          Sign in with the verified Founder Google account (<span className="font-mono">{FOUNDER_EMAIL}</span>) to access platform administration.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={signingIn}
            className="px-5 py-2.5 min-h-[44px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
          >
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
          <button
            type="button"
            onClick={onBackToPlayer}
            className="px-4 py-2.5 min-h-[44px] rounded-lg border border-slate-200 dark:border-zinc-800 text-sm font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
          >
            Back to Player
          </button>
        </div>
      </section>
    );
  }

  if (!isFounder) {
    return (
      <section className="max-w-xl mx-auto my-12 bg-white dark:bg-zinc-900 border border-red-200 dark:border-red-900/60 rounded-xl p-6 sm:p-8 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-red-600 dark:text-red-400 mx-auto" aria-hidden="true" />
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Founder Access Restricted
        </h2>
        <p className="text-sm text-slate-600 dark:text-zinc-400">
          Signed in as <span className="font-mono">{user.email}</span>. Only the authorized Founder account (<span className="font-mono">{FOUNDER_EMAIL}</span>) can access this console.
        </p>
        <button
          type="button"
          onClick={onBackToPlayer}
          className="px-5 py-2.5 min-h-[44px] rounded-lg bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-medium"
        >
          Return to Video Player
        </button>
      </section>
    );
  }

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    try {
      await saveGlobalAppConfig(user.uid, configDraft);
      await refreshPublicData();
      setFeedback({ type: 'success', text: 'Site configuration saved to Firestore.' });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : 'Failed to save configuration.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAddStream = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsed = parseYouTubeUrl(newStreamUrl);
    if (!parsed.valid || !parsed.videoId || !parsed.canonicalUrl) {
      setFeedback({
        type: 'error',
        text: parsed.error || 'Please enter a valid YouTube video URL.',
      });
      return;
    }

    setLoading(true);
    try {
      await createCuratedStream(user.uid, {
        title: newStreamTitle,
        category: newStreamCategory,
        videoId: parsed.videoId,
        canonicalUrl: parsed.canonicalUrl,
        recommendedScreens: newStreamScreens,
        isActive: true,
      });
      setNewStreamUrl('');
      setNewStreamTitle('');
      await Promise.all([loadTabData('streams'), refreshPublicData()]);
      setFeedback({ type: 'success', text: 'Official stream added and published.' });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : 'Could not add stream.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStream = async (stream: CuratedStream) => {
    setLoading(true);
    setFeedback(null);
    try {
      await updateCuratedStream(user.uid, stream.id, {
        title: stream.title,
        category: stream.category,
        videoId: stream.videoId,
        canonicalUrl: stream.canonicalUrl,
        recommendedScreens: stream.recommendedScreens,
        isActive: !stream.isActive,
      });
      await Promise.all([loadTabData('streams'), refreshPublicData()]);
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : 'Failed to update stream.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteStream = async (stream: CuratedStream) => {
    setLoading(true);
    setFeedback(null);
    try {
      await deleteCuratedStream(user.uid, stream.id, stream.title);
      await Promise.all([loadTabData('streams'), refreshPublicData()]);
      setFeedback({ type: 'success', text: `Deleted "${stream.title}".` });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : 'Failed to delete stream.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleUserStatus = async (target: UserProfile) => {
    if (target.uid === user.uid) return;
    setLoading(true);
    setFeedback(null);
    const nextStatus = target.status === 'active' ? 'suspended' : 'active';
    try {
      await updateUserModerationStatus(user.uid, target.uid, nextStatus);
      await loadTabData('users');
      setFeedback({
        type: 'success',
        text: `User ${target.displayName} marked as ${nextStatus}.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : 'Failed to update user status.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveTicket = async (
    ticket: SupportMessage,
    nextStatus: 'open' | 'resolved'
  ) => {
    setLoading(true);
    setFeedback(null);
    try {
      await updateSupportTicket(
        user.uid,
        ticket.id,
        nextStatus,
        ticketNotes[ticket.id] ?? ''
      );
      await loadTabData('support');
      setFeedback({ type: 'success', text: 'Support ticket updated.' });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : 'Failed to update ticket.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteTicket = async (ticketId: string) => {
    setLoading(true);
    setFeedback(null);
    try {
      await deleteSupportTicket(user.uid, ticketId);
      await loadTabData('support');
      setFeedback({ type: 'success', text: 'Support ticket deleted.' });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : 'Failed to delete ticket.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleReviewPayment = async (
    payment: SubscriptionPayment,
    decision: 'approved' | 'rejected'
  ) => {
    setLoading(true);
    setFeedback(null);
    try {
      const expires = await reviewSubscriptionPayment(
        user.uid,
        payment,
        decision,
        paymentNotes[payment.id] ?? ''
      );
      await loadTabData('payments');
      setFeedback({
        type: 'success',
        text:
          decision === 'approved'
            ? `Approved ₹${payment.amountInr} (${payment.planLabel}) for ${payment.userName}. Active until ${expires ? expires.toLocaleDateString('en-IN') : 'extended'}.`
            : `Rejected payment submission UTR ${payment.utrNumber}.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : 'Failed to update payment status.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeletePayment = async (payment: SubscriptionPayment) => {
    setLoading(true);
    setFeedback(null);
    try {
      await deleteSubscriptionPayment(user.uid, payment.id, payment.utrNumber);
      await loadTabData('payments');
      setFeedback({ type: 'success', text: `Deleted payment record UTR ${payment.utrNumber}.` });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : 'Failed to delete payment record.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleGrantManualPlan = async (target: UserProfile) => {
    const planId = manualPlanChoice[target.uid] ?? '1m';
    setLoading(true);
    setFeedback(null);
    try {
      const expires = await grantManualSubscription(user.uid, target.uid, target.displayName, planId);
      setFeedback({
        type: 'success',
        text: `Granted ${planId.toUpperCase()} plan to ${target.displayName} (valid until ${expires.toLocaleDateString('en-IN')}).`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : 'Failed to grant subscription.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRevokePlan = async (target: UserProfile) => {
    setLoading(true);
    setFeedback(null);
    try {
      await revokeUserSubscription(user.uid, target.uid, target.displayName);
      setFeedback({
        type: 'success',
        text: `Revoked active plan for ${target.displayName}.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : 'Failed to revoke subscription.',
      });
    } finally {
      setLoading(false);
    }
  };

  const filteredPayments =
    paymentFilter === 'all' ? payments : payments.filter((p) => p.status === paymentFilter);

  const TABS: Array<{ id: AdminTab; label: string; icon: typeof Settings }> = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'payments', label: 'UPI Payments', icon: IndianRupee },
    { id: 'settings', label: 'Site & UPI Settings', icon: Settings },
    { id: 'streams', label: 'Curated Streams', icon: Tv },
    { id: 'users', label: 'Users', icon: Users },
    { id: 'support', label: 'Support Inbox', icon: Inbox },
    { id: 'audit', label: 'Audit Log', icon: ShieldCheck },
  ];

  return (
    <section aria-label="Founder Admin Console" className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-zinc-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-blue-600 dark:text-blue-400">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>Founder Executive Console</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{user.email}</span>
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Platform Administration
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadTabData(activeTab)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-medium transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={onBackToPlayer}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            <span>Back to Player</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                isSelected
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs border border-slate-200/70 dark:border-zinc-700'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center gap-2 px-4 py-3 rounded-lg border text-sm ${
            feedback.type === 'error'
              ? 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
              : 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* TAB 1: Overview */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-1">
              <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                Pending UPI Payments
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-amber-600 dark:text-amber-400">
                {metrics ? metrics.pendingPayments : '—'}
              </div>
            </div>
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-1">
              <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                Registered Accounts
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
                {metrics ? metrics.totalUsers : '—'}
              </div>
            </div>
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-1">
              <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                Curated Streams
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
                {metrics ? metrics.totalCuratedStreams : '—'}
              </div>
            </div>
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-1">
              <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                Open Support Tickets
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
                {metrics ? metrics.openSupportTickets : '—'}
              </div>
            </div>
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-1">
              <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                Admin Audit Events
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
                {metrics ? metrics.totalAuditLogs : '—'}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Active Platform Configuration
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
              <div>
                <span className="text-slate-500 dark:text-zinc-400">Brand Name: </span>
                <span className="font-medium text-slate-900 dark:text-zinc-100">
                  {appConfig.brandName}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-zinc-400">Default / Max Screens: </span>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-zinc-100">
                  {appConfig.defaultLayout} / {appConfig.maxScreensAllowed}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-zinc-400">Maintenance Mode: </span>
                <span className="font-medium text-slate-900 dark:text-zinc-100">
                  {appConfig.maintenanceMode ? 'Enabled' : 'Off'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-zinc-400">Direct UPI (GPay / PhonePe): </span>
                <span className="font-mono font-medium text-slate-900 dark:text-zinc-100">
                  {appConfig.upiId || 'Not configured'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-zinc-400">Subscription Paywall: </span>
                <span className="font-medium text-slate-900 dark:text-zinc-100">
                  {appConfig.requireSubscription ? 'Required to load videos' : 'Optional'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-zinc-400">Google AdSense: </span>
                <span className="font-medium text-slate-900 dark:text-zinc-100">
                  {appConfig.adsEnabled && appConfig.adsenseClientId
                    ? `Active (${appConfig.adsenseClientId})`
                    : 'Not configured'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: Direct UPI Subscription Payments Approval Queue */}
      {activeTab === 'payments' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
              {(['pending', 'approved', 'rejected', 'all'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setPaymentFilter(status)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors ${
                    paymentFilter === status
                      ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
            <div className="text-xs text-slate-500 dark:text-zinc-400">
              Verify the UTR &amp; amount in your Google Pay / PhonePe app before approving.
            </div>
          </div>

          {filteredPayments.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-8 text-center text-sm text-slate-500 dark:text-zinc-400">
              No {paymentFilter === 'all' ? '' : paymentFilter} UPI payment submissions found.
            </div>
          ) : (
            filteredPayments.map((p) => (
              <div
                key={p.id}
                className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-bold text-slate-900 dark:text-white">
                        ₹{p.amountInr} · {p.planLabel} ({p.durationDays}d)
                      </span>
                      <span
                        className={`text-xs font-semibold capitalize px-2 py-0.5 rounded-md ${
                          p.status === 'approved'
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                            : p.status === 'rejected'
                            ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                            : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 dark:text-zinc-300 flex flex-wrap gap-x-3 gap-y-1">
                      <span>User: {p.userName}</span>
                      <span className="font-mono">UTR: {p.utrNumber}</span>
                      <span className="font-mono">Ref: {p.orderRef}</span>
                      {p.payerUpiId && <span className="font-mono">From: {p.payerUpiId}</span>}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-xs text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                    {formatDate(p.createdAt)}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100 dark:border-zinc-800/70">
                  <input
                    type="text"
                    maxLength={DB_CONSTRAINTS.ADMIN_NOTES_MAX}
                    placeholder="Optional note (e.g. Verified in PhonePe statement)..."
                    value={paymentNotes[p.id] ?? ''}
                    onChange={(e) =>
                      setPaymentNotes({ ...paymentNotes, [p.id]: e.target.value })
                    }
                    className="flex-1 min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={loading || p.status === 'approved'}
                      onClick={() => void handleReviewPayment(p, 'approved')}
                      className="px-3.5 py-1.5 min-h-[38px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-45 whitespace-nowrap"
                    >
                      Approve &amp; Activate
                    </button>
                    <button
                      type="button"
                      disabled={loading || p.status === 'rejected'}
                      onClick={() => void handleReviewPayment(p, 'rejected')}
                      className="px-3 py-1.5 min-h-[38px] rounded-lg border border-red-300 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-medium disabled:opacity-45 whitespace-nowrap"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void handleDeletePayment(p)}
                      aria-label={`Delete payment ${p.utrNumber}`}
                      className="p-2 min-h-[38px] min-w-[38px] rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 2: Site Settings & AdSense */}
      {activeTab === 'settings' && (
        <form
          onSubmit={handleSaveConfig}
          className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 space-y-6"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label htmlFor="cfg-brand" className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                Platform Brand Name
              </label>
              <input
                id="cfg-brand"
                type="text"
                maxLength={DB_CONSTRAINTS.BRAND_NAME_MAX}
                required
                value={configDraft.brandName}
                onChange={(e) => setConfigDraft({ ...configDraft, brandName: e.target.value })}
                className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="cfg-default-layout" className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Default Screens
                </label>
                <input
                  id="cfg-default-layout"
                  type="number"
                  min={1}
                  max={110}
                  value={configDraft.defaultLayout}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, defaultLayout: Number(e.target.value) || 4 })
                  }
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cfg-max-screens" className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Max Allowed Screens
                </label>
                <input
                  id="cfg-max-screens"
                  type="number"
                  min={2}
                  max={110}
                  value={configDraft.maxScreensAllowed}
                  onChange={(e) =>
                    setConfigDraft({
                      ...configDraft,
                      maxScreensAllowed: Number(e.target.value) || 110,
                    })
                  }
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="cfg-announcement" className="text-xs font-medium text-slate-700 dark:text-zinc-300">
              Official Site Announcement Banner (Max {DB_CONSTRAINTS.ANNOUNCEMENT_MAX} chars)
            </label>
            <input
              id="cfg-announcement"
              type="text"
              maxLength={DB_CONSTRAINTS.ANNOUNCEMENT_MAX}
              placeholder="e.g. Welcome to MultiView — paste any YouTube link to play across up to 16+ screens."
              value={configDraft.announcementText}
              onChange={(e) => setConfigDraft({ ...configDraft, announcementText: e.target.value })}
              className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950"
            />
          </div>

          <div className="flex flex-wrap gap-6 pt-2">
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={configDraft.announcementActive}
                onChange={(e) =>
                  setConfigDraft({ ...configDraft, announcementActive: e.target.checked })
                }
                className="w-4 h-4 rounded"
              />
              <span>Show Announcement Banner</span>
            </label>

            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={configDraft.allowPublicPresets}
                onChange={(e) =>
                  setConfigDraft({ ...configDraft, allowPublicPresets: e.target.checked })
                }
                className="w-4 h-4 rounded"
              />
              <span>Show Curated Streams on Home</span>
            </label>

            <label className="inline-flex items-center gap-2 text-sm cursor-pointer text-amber-700 dark:text-amber-400 font-medium">
              <input
                type="checkbox"
                checked={configDraft.maintenanceMode}
                onChange={(e) =>
                  setConfigDraft({ ...configDraft, maintenanceMode: e.target.checked })
                }
                className="w-4 h-4 rounded"
              />
              <span>Enable Maintenance Mode (Founder keeps full access)</span>
            </label>
          </div>

          {/* Direct UPI (Google Pay / PhonePe) Subscription Configuration */}
          <div className="pt-5 border-t border-slate-200 dark:border-zinc-800 space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Direct UPI Payment Settings (Google Pay / PhonePe)
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Enter your real Google Pay, PhonePe, or Paytm UPI ID. All plan payments (₹199 / ₹299 / ₹399 / ₹499 / ₹899) go directly to your bank account with zero gateway fees.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="cfg-upi-id" className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Your UPI ID (VPA)
                </label>
                <input
                  id="cfg-upi-id"
                  type="text"
                  maxLength={DB_CONSTRAINTS.UPI_ID_MAX}
                  placeholder="yourname@oksbi or 9876543210@ybl"
                  value={configDraft.upiId}
                  onChange={(e) => setConfigDraft({ ...configDraft, upiId: e.target.value })}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cfg-upi-name" className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                  Payee Display Name (Shown in GPay / PhonePe)
                </label>
                <input
                  id="cfg-upi-name"
                  type="text"
                  maxLength={DB_CONSTRAINTS.UPI_PAYEE_NAME_MAX}
                  placeholder="e.g. MultiView Studio"
                  value={configDraft.upiPayeeName}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, upiPayeeName: e.target.value })
                  }
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-6">
              <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={configDraft.subscriptionsEnabled}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, subscriptionsEnabled: e.target.checked })
                  }
                  className="w-4 h-4 rounded"
                />
                <span>Show Subscription Plans Section</span>
              </label>

              <label className="inline-flex items-center gap-2 text-sm cursor-pointer text-blue-700 dark:text-blue-400 font-medium">
                <input
                  type="checkbox"
                  checked={configDraft.requireSubscription}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, requireSubscription: e.target.checked })
                  }
                  className="w-4 h-4 rounded"
                />
                <span>Require Active Subscription to Load Videos (Founder exempt)</span>
              </label>
            </div>
          </div>

          {/* Google AdSense Configuration */}
          <div className="pt-5 border-t border-slate-200 dark:border-zinc-800 space-y-4">
            <div className="space-y-1">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Google AdSense Integration (Web)
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Enter your approved AdSense Publisher ID and Slot ID from adsense.google.com. Ads run in 3 policy-safe placements separate from YouTube frames: Homepage Opening, After Loading Screens, and Every 3–4 Links Loaded.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="cfg-ads-client" className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                  AdSense Publisher ID
                </label>
                <input
                  id="cfg-ads-client"
                  type="text"
                  maxLength={DB_CONSTRAINTS.ADSENSE_CLIENT_MAX}
                  placeholder="ca-pub-1234567890123456"
                  value={configDraft.adsenseClientId}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, adsenseClientId: e.target.value })
                  }
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cfg-ads-slot" className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                  AdSense Ad Slot ID
                </label>
                <input
                  id="cfg-ads-slot"
                  type="text"
                  maxLength={DB_CONSTRAINTS.ADSENSE_SLOT_MAX}
                  placeholder="1234567890"
                  value={configDraft.adsenseSlotId}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, adsenseSlotId: e.target.value })
                  }
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950"
                />
              </div>
            </div>

            {/^ca-pub-[0-9]{10,20}$/.test(configDraft.adsenseClientId.trim()) && (
              <div className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 p-3 space-y-1 text-xs">
                <div className="font-medium text-slate-700 dark:text-zinc-300">
                  Your <span className="font-mono">ads.txt</span> Verification Line (place at <span className="font-mono">/public/ads.txt</span> before final hosting):
                </div>
                <div className="font-mono text-blue-700 dark:text-blue-400 break-all select-all">
                  {`google.com, ${configDraft.adsenseClientId.trim().replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0`}
                </div>
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={configDraft.adsEnabled}
                onChange={(e) =>
                  setConfigDraft({ ...configDraft, adsEnabled: e.target.checked })
                }
                className="w-4 h-4 rounded"
              />
              <span>Enable All 3 AdSense Placements (Opening, After Load &amp; Every 3 Links)</span>
            </label>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>Save Configuration</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: Curated Streams */}
      {activeTab === 'streams' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddStream}
            className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-4"
          >
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Add Official Curated YouTube Stream
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                required
                maxLength={DB_CONSTRAINTS.STREAM_TITLE_MAX}
                placeholder="Stream Title (e.g. NASA Live)"
                value={newStreamTitle}
                onChange={(e) => setNewStreamTitle(e.target.value)}
                className="min-h-[42px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950"
              />
              <input
                type="url"
                required
                placeholder="YouTube Video URL"
                value={newStreamUrl}
                onChange={(e) => setNewStreamUrl(e.target.value)}
                className="min-h-[42px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950"
              />
              <input
                type="text"
                maxLength={DB_CONSTRAINTS.STREAM_CATEGORY_MAX}
                placeholder="Category"
                value={newStreamCategory}
                onChange={(e) => setNewStreamCategory(e.target.value)}
                className="min-h-[42px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950"
              />
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={110}
                  value={newStreamScreens}
                  onChange={(e) => setNewStreamScreens(Number(e.target.value) || 4)}
                  aria-label="Recommended screen count"
                  className="w-20 min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[42px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Publish Stream</span>
                </button>
              </div>
            </div>
          </form>

          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl divide-y divide-slate-200 dark:divide-zinc-800">
            {streams.length === 0 ? (
              <div className="p-6 text-sm text-slate-500 dark:text-zinc-400 text-center">
                No curated streams published yet.
              </div>
            ) : (
              streams.map((stream) => (
                <div
                  key={stream.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <span className="truncate">{stream.title}</span>
                      <span className="text-slate-300 dark:text-zinc-700">·</span>
                      <span className="text-xs font-normal text-slate-500 dark:text-zinc-400">
                        {stream.category}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-zinc-400 font-mono">
                      <span>{stream.videoId}</span>
                      <span>·</span>
                      <span>{stream.recommendedScreens} screens</span>
                      <span>·</span>
                      <span className={stream.isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                        {stream.isActive ? 'Active' : 'Hidden'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onLoadStream(stream.canonicalUrl, stream.recommendedScreens)}
                      className="px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-200 dark:border-zinc-800 text-xs font-medium hover:bg-slate-100 dark:hover:bg-zinc-800"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleStream(stream)}
                      className="px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-200 dark:border-zinc-800 text-xs font-medium hover:bg-slate-100 dark:hover:bg-zinc-800"
                    >
                      {stream.isActive ? 'Hide' : 'Publish'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteStream(stream)}
                      aria-label={`Delete ${stream.title}`}
                      className="p-2 min-h-[36px] min-w-[36px] rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Users */}
      {activeTab === 'users' && (
        <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-zinc-800 text-xs text-slate-500 dark:text-zinc-400">
                <th className="py-3 px-4 font-medium">User</th>
                <th className="py-3 px-4 font-medium">Email (Protected PII)</th>
                <th className="py-3 px-4 font-medium">Role</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Last Login</th>
                <th className="py-3 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
              {usersList.map((u) => (
                <tr key={u.uid} className="hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                  <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                    {u.displayName}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-zinc-300">
                    {u.email || '—'}
                  </td>
                  <td className="py-3 px-4 text-xs font-medium capitalize">{u.role}</td>
                  <td className="py-3 px-4 text-xs">
                    <span
                      className={
                        u.status === 'active'
                          ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                          : 'text-red-600 dark:text-red-400 font-medium'
                      }
                    >
                      {u.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500 dark:text-zinc-400">
                    {formatDate(u.lastLoginAt)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {u.uid !== user.uid ? (
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <select
                          aria-label={`Select plan for ${u.displayName}`}
                          value={manualPlanChoice[u.uid] ?? '1m'}
                          onChange={(e) =>
                            setManualPlanChoice({
                              ...manualPlanChoice,
                              [u.uid]: e.target.value as SubscriptionPlanId,
                            })
                          }
                          className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs"
                        >
                          {SUBSCRIPTION_PLANS.map((pl) => (
                            <option key={pl.id} value={pl.id}>
                              {pl.label} (₹{pl.amountInr})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleGrantManualPlan(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                        >
                          <Crown className="w-3 h-3" aria-hidden="true" />
                          <span>Grant</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRevokePlan(u)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 text-xs font-medium hover:bg-slate-100 dark:hover:bg-zinc-800"
                        >
                          Revoke
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleUserStatus(u)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 text-xs font-medium hover:bg-slate-100 dark:hover:bg-zinc-800"
                        >
                          {u.status === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">Founder</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 5: Support Inbox */}
      {activeTab === 'support' && (
        <div className="space-y-4">
          {tickets.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-8 text-center text-sm text-slate-500 dark:text-zinc-400">
              Support inbox is empty.
            </div>
          ) : (
            tickets.map((t) => (
              <div
                key={t.id}
                className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {t.subject}
                    </h3>
                    <div className="text-xs text-slate-500 dark:text-zinc-400">
                      <span>{t.senderName}</span>
                      <span className="mx-1.5">·</span>
                      <span className="font-mono tabular-nums">{formatDate(t.createdAt)}</span>
                      <span className="mx-1.5">·</span>
                      <span
                        className={
                          t.status === 'open'
                            ? 'text-amber-600 dark:text-amber-400 font-medium'
                            : 'text-emerald-600 dark:text-emerald-400 font-medium'
                        }
                      >
                        {t.status === 'open' ? 'Open' : 'Resolved'}
                      </span>
                    </div>
                  </div>
                  {t.videoUrl && (
                    <a
                      href={t.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-mono text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      <span>Link</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  )}
                </div>

                <p className="text-sm text-slate-700 dark:text-zinc-300 whitespace-pre-wrap">
                  {t.message}
                </p>

                <div className="flex flex-col sm:flex-row gap-2 pt-2">
                  <input
                    type="text"
                    maxLength={DB_CONSTRAINTS.ADMIN_NOTES_MAX}
                    placeholder="Add Founder resolution note..."
                    value={ticketNotes[t.id] ?? ''}
                    onChange={(e) =>
                      setTicketNotes({ ...ticketNotes, [t.id]: e.target.value })
                    }
                    className="flex-1 min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void handleSaveTicket(t, t.status === 'open' ? 'resolved' : 'open')
                      }
                      className="px-3 py-1.5 min-h-[38px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium whitespace-nowrap"
                    >
                      {t.status === 'open' ? 'Mark Resolved' : 'Reopen'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteTicket(t.id)}
                      aria-label="Delete support ticket"
                      className="p-2 min-h-[38px] min-w-[38px] rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 6: Audit Log */}
      {activeTab === 'audit' && (
        <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl divide-y divide-slate-200 dark:divide-zinc-800">
          {auditLogs.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 dark:text-zinc-400 text-center">
              No admin actions recorded yet.
            </div>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="text-xs font-mono font-semibold text-blue-600 dark:text-blue-400">
                    {log.action} · {log.targetCollection}
                  </div>
                  <div className="text-sm text-slate-800 dark:text-zinc-200">{log.summary}</div>
                </div>
                <div className="font-mono tabular-nums text-xs text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                  {formatDate(log.createdAt)}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
