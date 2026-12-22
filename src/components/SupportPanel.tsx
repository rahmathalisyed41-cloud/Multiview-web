import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, MessageSquare, Send } from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import {
  loadUserSupportMessages,
  submitSupportMessage,
} from '../services/firestoreService';
import { DB_CONSTRAINTS, type SupportMessage } from '../types/database';

interface SupportPanelProps {
  currentUrl: string;
}

export function SupportPanel({ currentUrl }: SupportPanelProps) {
  const { authReady, user, signInWithGoogle, signingIn } = useFirebase();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [videoUrl, setVideoUrl] = useState(currentUrl);
  const [tickets, setTickets] = useState<SupportMessage[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (currentUrl) setVideoUrl(currentUrl);
  }, [currentUrl]);

  const fetchMyTickets = useCallback(async () => {
    if (!authReady || !user) {
      setTickets([]);
      return;
    }
    try {
      const list = await loadUserSupportMessages(user.uid);
      setTickets(list);
    } catch {
      // Errors handled gracefully
    }
  }, [authReady, user]);

  useEffect(() => {
    void fetchMyTickets();
  }, [fetchMyTickets]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setFeedback(null);
    setSubmitting(true);
    try {
      await submitSupportMessage(user, { subject, message, videoUrl });
      setSubject('');
      setMessage('');
      setFeedback('Your message has been sent to the Founder Support Inbox.');
      await fetchMyTickets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg p-3.5 space-y-3">
      <div className="flex items-center gap-1.5">
        <MessageSquare className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
          Official Support &amp; Feedback
        </h2>
      </div>

      {!user ? (
        <div className="space-y-2.5">
          <p className="text-xs text-slate-600 dark:text-zinc-400">
            Sign in with Google to save workspaces to your cloud account or send feedback directly to the Founder team.
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={signingIn}
            className="inline-flex items-center justify-center px-3 py-1.5 min-h-[32px] rounded-md bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[11px] font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <form onSubmit={handleSubmit} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                maxLength={DB_CONSTRAINTS.SUPPORT_SUBJECT_MAX}
                placeholder="Subject (e.g. Feature request / Playback issue)"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="min-h-[34px] px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950"
              />
              <input
                type="url"
                maxLength={DB_CONSTRAINTS.SUPPORT_VIDEO_URL_MAX}
                placeholder="Optional YouTube URL"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                className="min-h-[34px] px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950"
              />
            </div>
            <textarea
              required
              rows={2}
              maxLength={DB_CONSTRAINTS.SUPPORT_MESSAGE_MAX}
              placeholder="Write your message..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950"
            />
            {error && <p className="text-[11px] text-red-600 dark:text-red-400">{error}</p>}
            {feedback && (
              <p className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                <span>{feedback}</span>
              </p>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[32px] rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold disabled:opacity-50"
            >
              <Send className="w-3 h-3" aria-hidden="true" />
              <span>{submitting ? 'Sending...' : 'Send Message'}</span>
            </button>
          </form>

          {tickets.length > 0 && (
            <div className="pt-2.5 border-t border-slate-200 dark:border-zinc-800 space-y-1.5">
              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                Your Submitted Tickets
              </div>
              <div className="space-y-1.5">
                {tickets.slice(0, 3).map((t) => (
                  <div
                    key={t.id}
                    className="text-[11px] p-2 rounded-md bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 flex flex-col gap-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-900 dark:text-zinc-100 truncate">
                        {t.subject}
                      </span>
                      <span
                        className={
                          t.status === 'resolved'
                            ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                            : 'text-amber-600 dark:text-amber-400 font-medium'
                        }
                      >
                        {t.status}
                      </span>
                    </div>
                    {t.adminNotes && (
                      <div className="text-slate-600 dark:text-zinc-400">
                        Founder note: {t.adminNotes}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
