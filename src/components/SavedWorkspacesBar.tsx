import { useCallback, useEffect, useState } from 'react';
import { BookmarkPlus, FolderOpen, Trash2 } from 'lucide-react';
import { useFirebase } from '../context/FirebaseContext';
import {
  deleteUserWorkspace,
  loadUserWorkspaces,
  saveUserWorkspace,
} from '../services/firestoreService';
import { DB_CONSTRAINTS, type SavedWorkspace } from '../types/database';

interface SavedWorkspacesBarProps {
  activeVideo: { videoId: string; canonicalUrl: string } | null;
  playerCount: number;
  syncEnabled: boolean;
  onLoadWorkspace: (canonicalUrl: string, screenCount: number, syncEnabled: boolean) => void;
}

export function SavedWorkspacesBar({
  activeVideo,
  playerCount,
  syncEnabled,
  onLoadWorkspace,
}: SavedWorkspacesBarProps) {
  const { authReady, user, userProfile, signInWithGoogle, signingIn } = useFirebase();
  const [workspaces, setWorkspaces] = useState<SavedWorkspace[]>([]);
  const [titleInput, setTitleInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchWorkspaces = useCallback(async () => {
    if (!authReady || !user) {
      setWorkspaces([]);
      return;
    }
    try {
      const list = await loadUserWorkspaces(user.uid);
      setWorkspaces(list);
    } catch {
      // Handled gracefully
    }
  }, [authReady, user]);

  useEffect(() => {
    void fetchWorkspaces();
  }, [fetchWorkspaces]);

  const handleSaveCurrent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeVideo) return;
    setError(null);
    setSaving(true);
    try {
      const defaultTitle = `Watch ${activeVideo.videoId} (${playerCount} screens)`;
      await saveUserWorkspace(user.uid, {
        title: titleInput.trim() || defaultTitle,
        videoId: activeVideo.videoId,
        canonicalUrl: activeVideo.canonicalUrl,
        screenCount: playerCount,
        syncEnabled,
      });
      setTitleInput('');
      await fetchWorkspaces();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save workspace.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!user) return;
    try {
      await deleteUserWorkspace(user.uid, id);
      await fetchWorkspaces();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete workspace.');
    }
  };

  if (!user) {
    return (
      <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="text-[11px] sm:text-xs text-slate-600 dark:text-zinc-400">
          Sign in with Google to save your multi-screen layouts to Firebase and access them on any device.
        </div>
        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          disabled={signingIn}
          className="inline-flex items-center justify-center px-2.5 py-1 min-h-[30px] rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 hover:bg-slate-100 dark:hover:bg-zinc-800 text-[11px] font-semibold text-slate-800 dark:text-zinc-200 whitespace-nowrap shrink-0 transition-colors"
        >
          {signingIn ? 'Signing in...' : 'Sign in with Google'}
        </button>
      </div>
    );
  }

  if (userProfile?.status === 'suspended') {
    return (
      <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-lg px-3 py-2 text-[11px] sm:text-xs text-red-700 dark:text-red-300">
        Your account cloud workspace saving is currently suspended by platform administration.
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg p-3 space-y-2">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-800 dark:text-zinc-200">
          <FolderOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <span>Cloud Saved Workspaces</span>
          <span className="text-slate-400 dark:text-zinc-500 font-mono tabular-nums">
            ({workspaces.length})
          </span>
        </div>

        {activeVideo && (
          <form onSubmit={handleSaveCurrent} className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
            <input
              type="text"
              maxLength={DB_CONSTRAINTS.WORKSPACE_TITLE_MAX}
              placeholder="Workspace name (optional)"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              className="flex-1 sm:w-48 min-h-[30px] px-2.5 py-1 text-[11px] rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-medium whitespace-nowrap disabled:opacity-50"
            >
              <BookmarkPlus className="w-3 h-3" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save Current'}</span>
            </button>
          </form>
        )}
      </div>

      {error && <p className="text-[11px] text-red-600 dark:text-red-400">{error}</p>}

      {workspaces.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {workspaces.map((ws) => (
            <div
              key={ws.id}
              className="inline-flex items-center gap-1.5 pl-2.5 pr-1 py-1 rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-[11px]"
            >
              <button
                type="button"
                onClick={() =>
                  onLoadWorkspace(ws.canonicalUrl, ws.screenCount, ws.syncEnabled)
                }
                className="font-medium text-slate-800 dark:text-zinc-200 hover:text-blue-600 dark:hover:text-blue-400 text-left"
              >
                <span>{ws.title}</span>
                <span className="ml-1 font-mono tabular-nums text-[10px] text-slate-500 dark:text-zinc-400">
                  {ws.screenCount}s
                </span>
              </button>
              <button
                type="button"
                onClick={() => void handleDelete(ws.id)}
                aria-label={`Delete saved workspace ${ws.title}`}
                className="p-0.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400"
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
