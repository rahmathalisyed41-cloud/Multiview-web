import { parseYouTubeUrl } from './youtube';

export const PLAYBACK_SPEEDS = [0.5, 1, 1.5, 2] as const;
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];

export const LOCAL_SESSION_STORAGE_KEY = 'multiview_last_session_v1';

export interface SavedLocalSession {
  url: string;
  videoId: string;
  screenCount: number;
  syncEnabled: boolean;
  playbackSpeed: PlaybackSpeed;
  savedAt: number;
}

export function isValidPlaybackSpeed(value: unknown): value is PlaybackSpeed {
  return (
    typeof value === 'number' &&
    PLAYBACK_SPEEDS.includes(value as PlaybackSpeed)
  );
}

export function loadLocalSession(): SavedLocalSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_SESSION_STORAGE_KEY);
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;

    const candidate = parsed as Partial<SavedLocalSession>;
    if (typeof candidate.url !== 'string' || !candidate.url.trim()) return null;

    const ytCheck = parseYouTubeUrl(candidate.url);
    if (!ytCheck.valid || !ytCheck.videoId || !ytCheck.canonicalUrl) return null;

    const screenCount =
      typeof candidate.screenCount === 'number' && Number.isFinite(candidate.screenCount)
        ? Math.max(1, Math.min(110, Math.round(candidate.screenCount)))
        : 4;

    const syncEnabled = typeof candidate.syncEnabled === 'boolean' ? candidate.syncEnabled : true;
    const playbackSpeed: PlaybackSpeed = isValidPlaybackSpeed(candidate.playbackSpeed)
      ? candidate.playbackSpeed
      : 1;
    const savedAt =
      typeof candidate.savedAt === 'number' && Number.isFinite(candidate.savedAt)
        ? candidate.savedAt
        : Date.now();

    return {
      url: ytCheck.canonicalUrl,
      videoId: ytCheck.videoId,
      screenCount,
      syncEnabled,
      playbackSpeed,
      savedAt,
    };
  } catch {
    return null;
  }
}

export function saveLocalSession(session: {
  url: string;
  screenCount: number;
  syncEnabled: boolean;
  playbackSpeed: PlaybackSpeed;
}): SavedLocalSession | null {
  if (typeof window === 'undefined') return null;
  const ytCheck = parseYouTubeUrl(session.url);
  if (!ytCheck.valid || !ytCheck.videoId || !ytCheck.canonicalUrl) return null;

  const payload: SavedLocalSession = {
    url: ytCheck.canonicalUrl,
    videoId: ytCheck.videoId,
    screenCount: Math.max(1, Math.min(110, Math.round(session.screenCount))),
    syncEnabled: Boolean(session.syncEnabled),
    playbackSpeed: isValidPlaybackSpeed(session.playbackSpeed) ? session.playbackSpeed : 1,
    savedAt: Date.now(),
  };

  try {
    window.localStorage.setItem(LOCAL_SESSION_STORAGE_KEY, JSON.stringify(payload));
    return payload;
  } catch {
    return null;
  }
}

export function clearLocalSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LOCAL_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors in private/restricted browsers
  }
}
