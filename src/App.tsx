import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Crown,
  Expand,
  Gauge,
  History,
  Link2,
  LogIn,
  LogOut,
  Megaphone,
  Minimize,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Save,
  ShieldCheck,
  Sun,
  Trash2,
  Tv,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { AdBannerSlot } from './components/AdBannerSlot';
import { FounderAdminPanel } from './components/FounderAdminPanel';
import { SavedWorkspacesBar } from './components/SavedWorkspacesBar';
import { SubscriptionSection } from './components/SubscriptionSection';
import { SupportPanel } from './components/SupportPanel';
import { WebCertificateModal } from './components/WebCertificateModal';
import {
  YouTubePlayerTile,
  type YouTubePlayerHandle,
} from './components/YouTubePlayerTile';
import { useFirebase } from './context/FirebaseContext';
import {
  clearLocalSession,
  loadLocalSession,
  PLAYBACK_SPEEDS,
  type PlaybackSpeed,
  type SavedLocalSession,
  saveLocalSession,
} from './utils/sessionStorage';
import { parseYouTubeUrl, type YouTubeValidationResult } from './utils/youtube';

const MAX_PLAYER_COUNT = 110;

interface ActiveVideo {
  videoId: string;
  canonicalUrl: string;
  startSeconds?: number;
  sessionKey: number;
}

const LAYOUT_OPTIONS: Array<{ count: number; label: string }> = [
  { count: 2, label: '2 Screens' },
  { count: 4, label: '4 Screens' },
  { count: 6, label: '6 Screens' },
  { count: 9, label: '9 Screens' },
  { count: 12, label: '12 Screens' },
  { count: 16, label: '16 Screens' },
];

const THEME_STORAGE_KEY = 'multiview_theme';

function getInitialTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'dark' || stored === 'light') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function clampPlayerCount(value: number): number {
  if (!Number.isFinite(value)) return 2;
  return Math.max(1, Math.min(MAX_PLAYER_COUNT, Math.round(value)));
}

function getGridClasses(count: number, hasFocusedTile: boolean): string {
  if (hasFocusedTile && count > 1) {
    if (count === 2) return 'grid grid-cols-1 md:grid-cols-2 gap-4 w-full';
    if (count <= 9) return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 w-full';
    return 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 w-full';
  }

  if (count === 1) {
    return 'grid grid-cols-1 gap-4 max-w-5xl mx-auto w-full';
  }
  if (count === 2) {
    return 'grid grid-cols-1 md:grid-cols-2 gap-4 w-full';
  }
  if (count <= 4) {
    return 'grid grid-cols-1 sm:grid-cols-2 gap-4 w-full';
  }
  if (count <= 9) {
    return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 w-full';
  }
  if (count <= 16) {
    return 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 w-full';
  }
  if (count <= 36) {
    return 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 w-full';
  }
  return 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 2xl:grid-cols-10 gap-2 w-full';
}

export default function App() {
  const {
    user,
    hasActiveSubscription,
    isFounder,
    appConfig,
    curatedStreams,
    authError,
    signingIn,
    signInWithGoogle,
    signOutUser,
  } = useFirebase();

  const [viewMode, setViewMode] = useState<'player' | 'admin'>('player');
  const [adminInitialTab, setAdminInitialTab] = useState<'overview' | 'payments' | 'settings'>('overview');
  const [subscriptionNotice, setSubscriptionNotice] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [urlInput, setUrlInput] = useState('');
  const [hasInteracted, setHasInteracted] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [validatedVideoId, setValidatedVideoId] = useState<string | null>(null);

  const [playerCount, setPlayerCount] = useState<number>(4);
  const [customCountInput, setCustomCountInput] = useState<string>('4');
  const [activeVideo, setActiveVideo] = useState<ActiveVideo | null>(null);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [syncEnabled, setSyncEnabled] = useState<boolean>(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);
  const [playerOffsets, setPlayerOffsets] = useState<Record<number, number>>({});
  const [playbackNotice, setPlaybackNotice] = useState<string | null>(null);

  const [savedLocalSession, setSavedLocalSession] = useState<SavedLocalSession | null>(() =>
    loadLocalSession()
  );
  const [sessionFeedback, setSessionFeedback] = useState<string | null>(null);
  const [linksLoadedCount, setLinksLoadedCount] = useState<number>(0);
  const [certificateOpen, setCertificateOpen] = useState<boolean>(false);

  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isTheaterFullscreen, setIsTheaterFullscreen] = useState(false);

  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const playerRefs = useRef<Array<YouTubePlayerHandle | null>>([]);
  const playerOffsetsRef = useRef<Record<number, number>>({});
  const lastSyncSeekRef = useRef<number[]>([]);
  const sessionCounterRef = useRef(0);
  const hasAppliedConfigDefaultRef = useRef(false);
  const sessionFeedbackTimerRef = useRef<number | null>(null);

  const effectiveMaxScreens = isFounder
    ? MAX_PLAYER_COUNT
    : Math.max(2, Math.min(MAX_PLAYER_COUNT, appConfig.maxScreensAllowed));

  // Sync default layout from Firestore appConfig on initial load (before user picks a video)
  useEffect(() => {
    if (!hasAppliedConfigDefaultRef.current && !activeVideo && appConfig.defaultLayout) {
      const clampedDefault = Math.max(
        1,
        Math.min(effectiveMaxScreens, appConfig.defaultLayout)
      );
      setPlayerCount(clampedDefault);
      setCustomCountInput(String(clampedDefault));
      hasAppliedConfigDefaultRef.current = true;
    }
  }, [appConfig.defaultLayout, effectiveMaxScreens, activeVideo]);

  // Apply theme class to <html> and persist preference
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage failures
    }
  }, [theme]);

  // Auto-save active session snapshot to localStorage whenever video/layout/speed/sync changes
  useEffect(() => {
    if (!activeVideo) return;
    const saved = saveLocalSession({
      url: activeVideo.canonicalUrl,
      screenCount: playerCount,
      syncEnabled,
      playbackSpeed,
    });
    if (saved) {
      setSavedLocalSession(saved);
    }
  }, [activeVideo, playerCount, syncEnabled, playbackSpeed]);

  // Cleanup feedback timer on unmount
  useEffect(() => {
    return () => {
      if (sessionFeedbackTimerRef.current !== null) {
        window.clearTimeout(sessionFeedbackTimerRef.current);
      }
    };
  }, []);

  // Listen for native fullscreen exit (e.g., Escape key)
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsNativeFullscreen(document.fullscreenElement === workspaceRef.current);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  // Escape key closes CSS theater fullscreen fallback
  useEffect(() => {
    if (!isTheaterFullscreen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsTheaterFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isTheaterFullscreen]);

  const getPlaybackNoticeForCount = useCallback((count: number): string | null => {
    if (count > 16) {
      return `Loading ${count} screens progressively (Screen 01 unmuted, Screens 02+ muted). High screen counts use more device memory and bandwidth.`;
    }
    if (count > 1) {
      return 'Screen 01 starts unmuted and Screens 02+ start muted to keep audio clear and respect browser playback policies.';
    }
    return null;
  }, []);

  const activateVideo = useCallback(
    (result: YouTubeValidationResult, targetCount: number) => {
      if (!result.valid || !result.videoId || !result.canonicalUrl) return;
      if (appConfig.requireSubscription && !hasActiveSubscription) {
        setSubscriptionNotice(
          'An active subscription plan (₹199–₹899) is required to load unlimited multi-screen videos. Please choose a plan below and pay directly via Google Pay or PhonePe.'
        );
        document.getElementById('plans')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      setSubscriptionNotice(null);
      sessionCounterRef.current += 1;
      lastSyncSeekRef.current = [];
      playerOffsetsRef.current = {};
      setPlayerOffsets({});
      setFocusedIndex(null);
      setLinksLoadedCount((prev) => prev + 1);
      setPlaybackNotice(getPlaybackNoticeForCount(targetCount));
      setActiveVideo({
        videoId: result.videoId,
        canonicalUrl: result.canonicalUrl,
        startSeconds: result.startSeconds,
        sessionKey: sessionCounterRef.current,
      });
    },
    [getPlaybackNoticeForCount, appConfig.requireSubscription, hasActiveSubscription]
  );

  // Periodic playback drift correction when Auto-Sync is enabled (preserves per-screen offsets)
  useEffect(() => {
    if (!activeVideo || !syncEnabled || playerCount <= 1) return;

    const intervalId = window.setInterval(() => {
      // Find reference playing screen (prefer Screen 01)
      let refIndex = -1;
      let refBaseTime = 0;

      for (let i = 0; i < playerCount; i++) {
        const handle = playerRefs.current[i];
        if (handle && handle.isReady() && handle.getPlayerState() === 1) {
          refIndex = i;
          const refOffset = playerOffsetsRef.current[i] ?? 0;
          refBaseTime = Math.max(0, handle.getCurrentTime() - refOffset);
          break;
        }
      }

      if (refIndex === -1) return;

      const now = Date.now();
      for (let i = 0; i < playerCount; i++) {
        if (i === refIndex) continue;
        const handle = playerRefs.current[i];
        if (!handle || !handle.isReady()) continue;
        if (handle.getPlayerState() !== 1) continue;

        const lastSeek = lastSyncSeekRef.current[i] ?? 0;
        if (now - lastSeek < 4000) continue;

        const targetTime = Math.max(0, refBaseTime + (playerOffsetsRef.current[i] ?? 0));
        const diff = Math.abs(handle.getCurrentTime() - targetTime);
        if (diff > 1.2) {
          lastSyncSeekRef.current[i] = now;
          handle.seekTo(targetTime, true);
        }
      }
    }, 2500);

    return () => window.clearInterval(intervalId);
  }, [activeVideo, syncEnabled, playerCount]);

  // Live automatic URL validation
  const validateInputValue = useCallback((rawValue: string, showEmptyError: boolean) => {
    const trimmed = rawValue.trim();
    if (!trimmed) {
      setValidatedVideoId(null);
      setValidationError(
        showEmptyError ? 'Please paste a YouTube video URL before starting.' : null
      );
      return null;
    }

    const result = parseYouTubeUrl(trimmed);
    if (result.valid && result.videoId) {
      setValidatedVideoId(result.videoId);
      setValidationError(null);
      return result;
    }

    setValidatedVideoId(null);
    setValidationError(result.error ?? 'Invalid YouTube URL.');
    return null;
  }, []);

  const handleUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextVal = e.target.value;
    setUrlInput(nextVal);

    if (!nextVal.trim()) {
      setValidationError(null);
      setValidatedVideoId(null);
      return;
    }

    const quickCheck = parseYouTubeUrl(nextVal);
    if (quickCheck.valid && quickCheck.videoId) {
      setValidatedVideoId(quickCheck.videoId);
      setValidationError(null);

      // Auto-load immediately when pasted via mobile/desktop context menu
      const nativeEvent = e.nativeEvent as InputEvent | undefined;
      if (nativeEvent?.inputType === 'insertFromPaste') {
        setHasInteracted(true);
        activateVideo(quickCheck, playerCount);
      }
    } else if (hasInteracted || nextVal.includes('.') || nextVal.includes('/')) {
      setValidatedVideoId(null);
      setValidationError(quickCheck.error ?? 'Invalid YouTube URL.');
    } else {
      setValidatedVideoId(null);
      setValidationError(null);
    }
  };

  const handleUrlPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pastedText = e.clipboardData.getData('text');
    if (!pastedText) return;

    e.preventDefault();
    const trimmed = pastedText.trim();
    setUrlInput(trimmed);
    setHasInteracted(true);

    const result = validateInputValue(trimmed, true);
    if (result && result.valid) {
      activateVideo(result, playerCount);
    }
  };

  const handleUrlBlur = () => {
    if (urlInput.trim()) {
      setHasInteracted(true);
      validateInputValue(urlInput, false);
    }
  };

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    setHasInteracted(true);
    const result = validateInputValue(urlInput, true);
    if (!result || !result.videoId || !result.canonicalUrl) {
      return;
    }
    activateVideo(result, playerCount);
  };

  const handleSelectLayout = (nextCount: number) => {
    const clamped = clampPlayerCount(nextCount);

    // Capture Screen 01's current base timestamp so newly added screens start in sync
    const refHandle = playerRefs.current[0];
    if (activeVideo && refHandle && refHandle.isReady()) {
      const refBase = Math.max(
        0,
        refHandle.getCurrentTime() - (playerOffsetsRef.current[0] ?? 0)
      );
      if (refBase > 0.5) {
        setActiveVideo((prev) =>
          prev ? { ...prev, startSeconds: Math.floor(refBase) } : prev
        );
      }
    }

    setPlayerCount(clamped);
    setCustomCountInput(String(clamped));
    playerRefs.current.length = clamped;
    setFocusedIndex((prev) => (prev !== null && prev >= clamped ? null : prev));
    if (activeVideo) {
      setPlaybackNotice(getPlaybackNoticeForCount(clamped));
    }
  };

  const handleCustomCountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setCustomCountInput(raw);
    if (!raw.trim()) return;
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 1) {
      handleSelectLayout(parsed);
    }
  };

  const handleCustomCountBlur = () => {
    const parsed = Number(customCountInput);
    const clamped = clampPlayerCount(Number.isFinite(parsed) && parsed >= 1 ? parsed : playerCount);
    setPlayerCount(clamped);
    setCustomCountInput(String(clamped));
  };

  const handlePlayerReady = useCallback(
    (index: number) => {
      const newHandle = playerRefs.current[index];
      if (!newHandle || !newHandle.isReady()) return;

      if (playbackSpeed !== 1) {
        newHandle.setPlaybackRate(playbackSpeed);
      }

      if (!syncEnabled || index === 0) return;
      const refHandle = playerRefs.current[0];
      if (!refHandle || !refHandle.isReady()) return;

      const refState = refHandle.getPlayerState();
      if (refState === 1 || refState === 3) {
        const refBase = Math.max(
          0,
          refHandle.getCurrentTime() - (playerOffsetsRef.current[0] ?? 0)
        );
        const targetTime = Math.max(0, refBase + (playerOffsetsRef.current[index] ?? 0));
        if (targetTime > 0.5) {
          lastSyncSeekRef.current[index] = Date.now();
          newHandle.seekTo(targetTime, true);
        }
        newHandle.play();
      }
    },
    [syncEnabled, playbackSpeed]
  );

  const handleOffsetChange = useCallback(
    (index: number, nextOffset: number, shouldSeek: boolean) => {
      const nextOffsets = { ...playerOffsetsRef.current, [index]: nextOffset };
      if (nextOffset === 0) {
        delete nextOffsets[index];
      }
      playerOffsetsRef.current = nextOffsets;
      setPlayerOffsets(nextOffsets);

      if (!shouldSeek) return;
      const targetHandle = playerRefs.current[index];
      if (!targetHandle || !targetHandle.isReady()) return;

      let baseTime = activeVideo?.startSeconds ?? 0;
      if (syncEnabled && playerCount > 1) {
        for (let i = 0; i < playerCount; i++) {
          if (i === index) continue;
          const otherHandle = playerRefs.current[i];
          if (otherHandle && otherHandle.isReady()) {
            const otherOffset = playerOffsetsRef.current[i] ?? 0;
            baseTime = Math.max(0, otherHandle.getCurrentTime() - otherOffset);
            break;
          }
        }
      }

      const targetTime = Math.max(0, baseTime + nextOffset);
      lastSyncSeekRef.current[index] = Date.now();
      targetHandle.seekTo(targetTime, true);
      setPlaybackNotice(
        nextOffset > 0
          ? `Screen ${String(index + 1).padStart(2, '0')} offset set to +${nextOffset}s.`
          : `Screen ${String(index + 1).padStart(2, '0')} offset reset to 0s.`
      );
    },
    [activeVideo, playerCount, syncEnabled]
  );

  const handleResetAllOffsets = () => {
    playerOffsetsRef.current = {};
    setPlayerOffsets({});
    if (!activeVideo) return;
    let baseTime = activeVideo.startSeconds ?? 0;
    const refHandle = playerRefs.current[0];
    if (syncEnabled && refHandle && refHandle.isReady()) {
      baseTime = Math.max(0, refHandle.getCurrentTime());
    }
    const now = Date.now();
    for (let i = 0; i < playerCount; i++) {
      const handle = playerRefs.current[i];
      if (handle && handle.isReady()) {
        if (Math.abs(handle.getCurrentTime() - baseTime) > 0.35) {
          lastSyncSeekRef.current[i] = now;
          handle.seekTo(baseTime, true);
        }
      }
    }
    setPlaybackNotice('All screen time offsets reset to 0s.');
  };

  const handleSyncNow = () => {
    if (!activeVideo) return;
    let refIndex = -1;
    let refBaseTime = 0;

    for (let i = 0; i < playerCount; i++) {
      const handle = playerRefs.current[i];
      if (handle && handle.isReady()) {
        refIndex = i;
        refBaseTime = Math.max(
          0,
          handle.getCurrentTime() - (playerOffsetsRef.current[i] ?? 0)
        );
        break;
      }
    }

    if (refIndex === -1) return;

    const now = Date.now();
    const shouldPlay = playerRefs.current[refIndex]?.getPlayerState() === 1;
    const hasCustomOffsets = Object.values(playerOffsetsRef.current).some((v) => v > 0);

    for (let i = 0; i < playerCount; i++) {
      const handle = playerRefs.current[i];
      if (!handle || !handle.isReady()) continue;
      const targetTime = Math.max(0, refBaseTime + (playerOffsetsRef.current[i] ?? 0));
      if (i !== refIndex && Math.abs(handle.getCurrentTime() - targetTime) > 0.35) {
        lastSyncSeekRef.current[i] = now;
        handle.seekTo(targetTime, true);
      }
      if (shouldPlay) {
        handle.play();
      }
    }

    setPlaybackNotice(
      hasCustomOffsets
        ? `All ready screens aligned to Screen ${String(refIndex + 1).padStart(2, '0')} with per-screen offsets.`
        : `All ready screens synchronized to Screen ${String(refIndex + 1).padStart(2, '0')}.`
    );
  };

  const handleStartAll = () => {
    if (!activeVideo) return;
    let refBaseTime = 0;
    const refHandle = playerRefs.current[0];
    if (syncEnabled && refHandle && refHandle.isReady()) {
      refBaseTime = Math.max(
        0,
        refHandle.getCurrentTime() - (playerOffsetsRef.current[0] ?? 0)
      );
    }

    let readyCount = 0;
    const now = Date.now();
    const hasCustomOffsets = Object.values(playerOffsetsRef.current).some((v) => v > 0);

    for (let i = 0; i < playerCount; i++) {
      const handle = playerRefs.current[i];
      if (handle && handle.isReady()) {
        if (syncEnabled && (i > 0 || hasCustomOffsets)) {
          const targetTime = Math.max(0, refBaseTime + (playerOffsetsRef.current[i] ?? 0));
          if (Math.abs(handle.getCurrentTime() - targetTime) > 0.5) {
            lastSyncSeekRef.current[i] = now;
            handle.seekTo(targetTime, true);
          }
        }
        handle.play();
        readyCount += 1;
      }
    }

    if (readyCount === 0) {
      setPlaybackNotice('Screens are still initializing. Please wait a moment and try Start All again.');
    } else {
      setPlaybackNotice(
        syncEnabled
          ? hasCustomOffsets
            ? 'Start All triggered with per-screen time offsets applied.'
            : 'Start All triggered with synchronized playback across active screens.'
          : 'Start All triggered across all active screens.'
      );
    }
  };

  const handlePauseAll = () => {
    if (!activeVideo) return;
    const refHandle = playerRefs.current[0];
    const refBaseTime =
      syncEnabled && refHandle && refHandle.isReady()
        ? Math.max(0, refHandle.getCurrentTime() - (playerOffsetsRef.current[0] ?? 0))
        : 0;
    const now = Date.now();

    for (let i = 0; i < playerCount; i++) {
      const handle = playerRefs.current[i];
      if (handle && handle.isReady()) {
        handle.pause();
        if (syncEnabled && i > 0) {
          const targetTime = Math.max(0, refBaseTime + (playerOffsetsRef.current[i] ?? 0));
          if (Math.abs(handle.getCurrentTime() - targetTime) > 0.5) {
            lastSyncSeekRef.current[i] = now;
            handle.seekTo(targetTime, true);
          }
        }
      }
    }
  };

  const handleMuteAll = () => {
    if (!activeVideo) return;
    for (let i = 0; i < playerCount; i++) {
      const handle = playerRefs.current[i];
      if (handle && handle.isReady()) {
        handle.mute();
      }
    }
  };

  const handleUnmuteAll = () => {
    if (!activeVideo) return;
    for (let i = 0; i < playerCount; i++) {
      const handle = playerRefs.current[i];
      if (handle && handle.isReady()) {
        handle.unMute();
      }
    }
  };

  const handleSetGlobalSpeed = (nextSpeed: PlaybackSpeed) => {
    setPlaybackSpeed(nextSpeed);
    if (!activeVideo) return;
    let appliedCount = 0;
    for (let i = 0; i < playerCount; i++) {
      const handle = playerRefs.current[i];
      if (handle && handle.isReady()) {
        handle.setPlaybackRate(nextSpeed);
        appliedCount += 1;
      }
    }
    setPlaybackNotice(
      appliedCount > 0
        ? `Playback speed set to ${nextSpeed}x across ${appliedCount} active ${appliedCount === 1 ? 'screen' : 'screens'}.`
        : `Playback speed set to ${nextSpeed}x (applies as screens finish loading).`
    );
  };

  const flashSessionFeedback = (message: string) => {
    setSessionFeedback(message);
    if (sessionFeedbackTimerRef.current !== null) {
      window.clearTimeout(sessionFeedbackTimerRef.current);
    }
    sessionFeedbackTimerRef.current = window.setTimeout(() => {
      setSessionFeedback(null);
      sessionFeedbackTimerRef.current = null;
    }, 3000);
  };

  const handleSaveLocalSession = () => {
    const targetUrl = activeVideo?.canonicalUrl || urlInput.trim();
    if (!targetUrl) {
      flashSessionFeedback('Paste a valid YouTube URL first to save a session.');
      return;
    }
    const parsed = parseYouTubeUrl(targetUrl);
    if (!parsed.valid || !parsed.canonicalUrl) {
      flashSessionFeedback(parsed.error || 'Enter a valid YouTube URL before saving.');
      return;
    }
    const saved = saveLocalSession({
      url: parsed.canonicalUrl,
      screenCount: Math.min(effectiveMaxScreens, clampPlayerCount(playerCount)),
      syncEnabled,
      playbackSpeed,
    });
    if (saved) {
      setSavedLocalSession(saved);
      flashSessionFeedback(
        `Saved session (${saved.screenCount} screens · ${saved.playbackSpeed}x) to browser storage.`
      );
    } else {
      flashSessionFeedback('Could not save session in this browser.');
    }
  };

  const handleRestoreLocalSession = () => {
    const latest = loadLocalSession() ?? savedLocalSession;
    if (!latest) {
      flashSessionFeedback('No saved browser session found.');
      return;
    }
    const clampedCount = Math.min(effectiveMaxScreens, clampPlayerCount(latest.screenCount));
    hasAppliedConfigDefaultRef.current = true;
    setUrlInput(latest.url);
    setHasInteracted(true);
    setSyncEnabled(latest.syncEnabled);
    setPlaybackSpeed(latest.playbackSpeed);
    setPlayerCount(clampedCount);
    setCustomCountInput(String(clampedCount));
    const parsed = parseYouTubeUrl(latest.url);
    if (parsed.valid && parsed.videoId) {
      setValidatedVideoId(parsed.videoId);
      setValidationError(null);
      activateVideo(parsed, clampedCount);
      setViewMode('player');
      flashSessionFeedback(
        `Restored last session (${clampedCount} screens · ${latest.playbackSpeed}x).`
      );
    }
  };

  const handleClearLocalSession = () => {
    clearLocalSession();
    setSavedLocalSession(null);
    flashSessionFeedback('Cleared saved browser session.');
  };

  const handleClearAll = () => {
    setActiveVideo(null);
    setUrlInput('');
    setValidationError(null);
    setValidatedVideoId(null);
    setHasInteracted(false);
    setFocusedIndex(null);
    setPlaybackNotice(null);
    playerRefs.current = [];
    playerOffsetsRef.current = {};
    setPlayerOffsets({});
    lastSyncSeekRef.current = [];
    if (isTheaterFullscreen) {
      setIsTheaterFullscreen(false);
    }
    if (document.fullscreenElement === workspaceRef.current) {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleToggleWorkspaceFullscreen = async () => {
    if (isNativeFullscreen) {
      try {
        await document.exitFullscreen();
      } catch {
        setIsNativeFullscreen(false);
      }
      return;
    }

    if (isTheaterFullscreen) {
      setIsTheaterFullscreen(false);
      return;
    }

    if (workspaceRef.current && document.fullscreenEnabled) {
      try {
        await workspaceRef.current.requestFullscreen();
        return;
      } catch {
        // Fallback to theater fullscreen mode when iframe permissions block native Fullscreen API
      }
    }

    setIsTheaterFullscreen(true);
  };

  const handleToggleFocus = useCallback((index: number) => {
    setFocusedIndex((prev) => (prev === index ? null : index));
  }, []);

  const handleLoadPreset = (
    canonicalUrl: string,
    screenCount: number,
    nextSync = true
  ) => {
    const clamped = Math.min(effectiveMaxScreens, clampPlayerCount(screenCount));
    setUrlInput(canonicalUrl);
    setHasInteracted(true);
    setSyncEnabled(nextSync);
    setPlayerCount(clamped);
    setCustomCountInput(String(clamped));
    const parsed = parseYouTubeUrl(canonicalUrl);
    if (parsed.valid && parsed.videoId) {
      setValidatedVideoId(parsed.videoId);
      setValidationError(null);
      activateVideo(parsed, clamped);
      setViewMode('player');
    }
  };

  const isAnyFullscreen = isNativeFullscreen || isTheaterFullscreen;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-zinc-950 dark:text-zinc-100 transition-colors duration-150">
      {/* Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 h-12 flex items-center justify-between gap-3 sm:gap-6">
          <a
            href="#workspace"
            onClick={() => setViewMode('player')}
            className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            {appConfig.brandName || 'MultiView'}
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-5 text-xs font-medium text-slate-600 dark:text-zinc-400"
          >
            <a
              href="#workspace"
              onClick={() => setViewMode('player')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Dashboard
            </a>
            <a
              href="#layouts"
              onClick={() => setViewMode('player')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Layouts
            </a>
            {appConfig.subscriptionsEnabled && (
              <a
                href="#plans"
                onClick={() => setViewMode('player')}
                className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Crown className="w-3 h-3 text-amber-500" aria-hidden="true" />
                <span>Plans</span>
              </a>
            )}
            <a
              href="#support-section"
              onClick={() => setViewMode('player')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Support
            </a>
            {isFounder && (
              <button
                type="button"
                onClick={() => {
                  setAdminInitialTab('overview');
                  setViewMode((prev) => (prev === 'admin' ? 'player' : 'admin'));
                }}
                className={`inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'admin'
                    ? 'text-blue-600 dark:text-blue-400 font-semibold'
                    : 'hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Founder Admin</span>
              </button>
            )}
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            {isFounder && (
              <button
                type="button"
                onClick={() => setViewMode((prev) => (prev === 'admin' ? 'player' : 'admin'))}
                className="md:hidden inline-flex items-center gap-1 px-2 py-1 min-h-[30px] rounded-md bg-blue-600 text-white text-[11px] font-semibold whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                <span>{viewMode === 'admin' ? 'Player' : 'Admin'}</span>
              </button>
            )}

            {user ? (
              <button
                type="button"
                onClick={() => void signOutUser()}
                title={`Signed in as ${user.email}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 text-[11px] font-medium text-slate-800 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3 h-3" aria-hidden="true" />
                <span className="hidden sm:inline max-w-[110px] truncate">
                  {user.displayName || user.email}
                </span>
                <span className="sm:hidden">Sign out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={signingIn}
                className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[11px] font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <LogIn className="w-3 h-3" aria-hidden="true" />
                <span>{signingIn ? 'Signing in...' : 'Sign in'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
              className="inline-flex items-center justify-center h-[30px] w-[30px] rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 text-slate-800 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-slate-700" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main
        id="workspace"
        className={`flex-1 w-full mx-auto px-3 sm:px-5 py-3.5 sm:py-5 space-y-4 ${
          viewMode === 'player' && playerCount > 9 ? 'max-w-[1600px]' : 'max-w-7xl'
        }`}
      >
        {authError && (
          <div
            role="alert"
            className="max-w-7xl mx-auto flex items-center gap-2 px-4 py-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs sm:text-sm text-red-700 dark:text-red-300"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{authError}</span>
          </div>
        )}

        {appConfig.announcementActive && appConfig.announcementText && (
          <div className="max-w-7xl mx-auto flex items-center gap-2.5 px-4 py-3 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/30 text-xs sm:text-sm text-blue-900 dark:text-blue-200">
            <Megaphone className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>{appConfig.announcementText}</span>
          </div>
        )}

        {viewMode === 'admin' ? (
          <FounderAdminPanel
            initialTab={adminInitialTab}
            onLoadStream={(url, screens) => handleLoadPreset(url, screens)}
            onBackToPlayer={() => setViewMode('player')}
          />
        ) : appConfig.maintenanceMode && !isFounder ? (
          <section className="max-w-xl mx-auto my-12 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-8 text-center space-y-3">
            <Wrench className="w-10 h-10 text-amber-600 dark:text-amber-400 mx-auto" aria-hidden="true" />
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Scheduled Platform Maintenance
            </h1>
            <p className="text-sm text-slate-600 dark:text-zinc-400">
              {appConfig.brandName || 'MultiView'} is currently undergoing updates by the site administrator. Please check back shortly.
            </p>
          </section>
        ) : (
          <>
            {/* AdSense Placement 1: Homepage Opening Banner */}
            <AdBannerSlot
              placement="opening"
              adsEnabled={appConfig.adsEnabled}
              clientId={appConfig.adsenseClientId}
              slotId={appConfig.adsenseSlotId}
            />

            {/* Dashboard Control Panel */}
            <section aria-labelledby="app-heading" className="space-y-3 max-w-7xl mx-auto">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div className="max-w-3xl space-y-1">
                  <h1
                    id="app-heading"
                    className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white"
                    style={{ textWrap: 'balance' }}
                  >
                    YouTube Multi-Screen Video Player
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400">
                    Paste one YouTube video link to automatically load it into 2, 4, 6, 9, 12, or 16 independent synchronized screens.
                  </p>
                </div>
                {isFounder && (
                  <button
                    type="button"
                    onClick={() => {
                      setAdminInitialTab('overview');
                      setViewMode('admin');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[30px] rounded-md border border-blue-600/30 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-[11px] font-semibold hover:bg-blue-100 dark:hover:bg-blue-950/70 transition-colors whitespace-nowrap self-start sm:self-auto"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open Founder Admin</span>
                  </button>
                )}
              </div>

              {subscriptionNotice && (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-3 px-4 py-3 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-xs sm:text-sm text-amber-900 dark:text-amber-200"
                >
                  <div className="flex items-start gap-2">
                    <Crown className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <span>{subscriptionNotice}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubscriptionNotice(null)}
                    aria-label="Dismiss subscription notice"
                    className="p-0.5 rounded hover:bg-amber-100 dark:hover:bg-amber-900/40 shrink-0"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}

              <form
                onSubmit={handleStart}
                noValidate
                className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg p-3 sm:p-3.5 space-y-2.5"
              >
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <label htmlFor="video-url-input" className="sr-only">
                  YouTube Video URL
                </label>
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                  <Link2 className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" aria-hidden="true" />
                </div>
                <input
                  id="video-url-input"
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  value={urlInput}
                  onChange={handleUrlChange}
                  onPaste={handleUrlPaste}
                  onBlur={handleUrlBlur}
                  placeholder="Paste one YouTube video link (auto-loads on paste)..."
                  aria-invalid={Boolean(validationError)}
                  aria-describedby={validationError ? 'url-validation-error' : 'url-validation-help'}
                  className={`w-full min-h-[36px] pl-9 pr-8 py-1.5 text-xs sm:text-sm rounded-md border bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 transition-colors ${
                    validationError
                      ? 'border-red-500 dark:border-red-500 focus:ring-red-500/25'
                      : validatedVideoId
                      ? 'border-emerald-500 dark:border-emerald-500 focus:ring-emerald-500/25'
                      : 'border-slate-200 dark:border-zinc-800 focus:border-blue-600 focus:ring-blue-600/20'
                  }`}
                />
                {urlInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setUrlInput('');
                      setValidationError(null);
                      setValidatedVideoId(null);
                      setHasInteracted(false);
                    }}
                    aria-label="Clear URL input"
                    className="absolute inset-y-0 right-1 flex items-center justify-center w-7 text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="submit"
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-1.5 min-h-[36px] rounded-md bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                  <span>Load Screens</span>
                </button>

                <button
                  type="button"
                  onClick={handleClearAll}
                  disabled={!activeVideo && !urlInput}
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 min-h-[36px] rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-xs font-medium disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                  <span>Clear All</span>
                </button>
              </div>
            </div>

            {/* Validation Status Feedback */}
            {validationError ? (
              <div
                id="url-validation-error"
                role="alert"
                className="flex items-start gap-1.5 text-xs text-red-600 dark:text-red-400"
              >
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                <span>{validationError}</span>
              </div>
            ) : validatedVideoId ? (
              <div
                id="url-validation-help"
                className="flex items-center gap-1.5 text-[11px] sm:text-xs text-emerald-700 dark:text-emerald-400"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Loaded YouTube Video ID:{' '}
                  <span className="font-mono font-medium">{validatedVideoId}</span> across{' '}
                  <span className="font-mono font-medium">{playerCount}</span>{' '}
                  {playerCount === 1 ? 'screen' : 'screens'}.
                </span>
              </div>
            ) : (
              <p id="url-validation-help" className="text-[11px] text-slate-500 dark:text-zinc-400">
                Paste any YouTube watch, youtu.be, shorts, live, or embed URL to load automatically.
              </p>
            )}

            {/* Screen Layout Switcher + Global Synchronized Controls */}
            <div
              id="layouts"
              className="pt-2 border-t border-slate-200 dark:border-zinc-800 flex flex-col gap-2"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                    Screen Layout
                  </span>
                  <div
                    role="group"
                    aria-label="Select number of player screens"
                    className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-0.5 p-0.5 rounded-md bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800"
                  >
                    {LAYOUT_OPTIONS.filter((opt) => opt.count <= effectiveMaxScreens).map((option) => {
                      const isSelected = playerCount === option.count;
                      return (
                        <button
                          key={option.count}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => handleSelectLayout(option.count)}
                          className={`px-2 py-1 min-h-[28px] rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-2 focus-visible:outline-blue-600 ${
                            isSelected
                              ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs border border-slate-200/70 dark:border-zinc-700'
                              : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="custom-player-count"
                    className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-nowrap"
                  >
                    Custom (1–{effectiveMaxScreens}):
                  </label>
                  <input
                    id="custom-player-count"
                    type="number"
                    min={1}
                    max={effectiveMaxScreens}
                    value={customCountInput}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!e.target.value.trim()) {
                        setCustomCountInput('');
                        return;
                      }
                      if (Number.isFinite(val)) {
                        handleSelectLayout(Math.min(effectiveMaxScreens, val));
                      }
                    }}
                    onBlur={handleCustomCountBlur}
                    aria-label={`Custom number of screens between 1 and ${effectiveMaxScreens}`}
                    className="w-16 min-h-[28px] px-2 py-1 text-[11px] font-mono tabular-nums rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-slate-100 dark:border-zinc-800/70">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleStartAll}
                    disabled={!activeVideo}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-medium disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
                  >
                    <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                    <span>Start All</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePauseAll}
                    disabled={!activeVideo}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:bg-slate-100 dark:hover:bg-zinc-800 text-[11px] font-medium text-slate-800 dark:text-zinc-100 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
                  >
                    <Pause className="w-3 h-3" aria-hidden="true" />
                    <span>Pause All</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleMuteAll}
                    disabled={!activeVideo}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:bg-slate-100 dark:hover:bg-zinc-800 text-[11px] font-medium text-slate-700 dark:text-zinc-200 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
                  >
                    <VolumeX className="w-3 h-3" aria-hidden="true" />
                    <span>Mute All</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleUnmuteAll}
                    disabled={!activeVideo}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:bg-slate-100 dark:hover:bg-zinc-800 text-[11px] font-medium text-slate-700 dark:text-zinc-200 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
                  >
                    <Volume2 className="w-3 h-3" aria-hidden="true" />
                    <span>Unmute All</span>
                  </button>

                  {/* Global Playback Speed Control */}
                  <div
                    role="group"
                    aria-label="Global playback speed"
                    className="inline-flex items-center gap-0.5 pl-1.5 pr-0.5 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800"
                  >
                    <Gauge
                      className="w-3 h-3 text-slate-500 dark:text-zinc-400 mr-0.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-[10px] font-medium text-slate-500 dark:text-zinc-400 mr-0.5 hidden sm:inline">
                      Speed
                    </span>
                    {PLAYBACK_SPEEDS.map((speed) => {
                      const isSelected = playbackSpeed === speed;
                      return (
                        <button
                          key={speed}
                          type="button"
                          aria-pressed={isSelected}
                          aria-label={`Set playback speed to ${speed}x for all screens`}
                          onClick={() => handleSetGlobalSpeed(speed)}
                          className={`px-1.5 py-0.5 min-h-[24px] rounded text-[11px] font-mono tabular-nums font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600 ${
                            isSelected
                              ? 'bg-white dark:bg-zinc-800 text-blue-600 dark:text-blue-400 shadow-xs border border-slate-200/70 dark:border-zinc-700'
                              : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {speed}x
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    aria-pressed={syncEnabled}
                    onClick={() => setSyncEnabled((prev) => !prev)}
                    className={`inline-flex items-center justify-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                      syncEnabled
                        ? 'border-blue-600/40 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-slate-600 dark:text-zinc-400'
                    }`}
                  >
                    <RefreshCw className="w-3 h-3" aria-hidden="true" />
                    <span>Auto-Sync: {syncEnabled ? 'On' : 'Off'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSyncNow}
                    disabled={!activeVideo || playerCount <= 1}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:bg-slate-100 dark:hover:bg-zinc-800 text-[11px] font-medium text-slate-800 dark:text-zinc-100 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
                  >
                    <span>Sync Now</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleWorkspaceFullscreen}
                    disabled={!activeVideo}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:bg-slate-100 dark:hover:bg-zinc-800 text-[11px] font-medium text-slate-800 dark:text-zinc-100 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
                  >
                    <Expand className="w-3 h-3" aria-hidden="true" />
                    <span>Full Screen</span>
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* Local Browser Session Save / Restore (localStorage) */}
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0 text-[11px]">
              <div className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-zinc-200 whitespace-nowrap">
                <History className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                <span>Saved Browser Session</span>
              </div>
              {sessionFeedback ? (
                <span role="status" className="text-emerald-700 dark:text-emerald-400 font-medium">
                  {sessionFeedback}
                </span>
              ) : savedLocalSession ? (
                <span className="text-slate-500 dark:text-zinc-400 truncate font-mono">
                  {savedLocalSession.videoId} · {savedLocalSession.screenCount}{' '}
                  {savedLocalSession.screenCount === 1 ? 'screen' : 'screens'} ·{' '}
                  {savedLocalSession.playbackSpeed}x ·{' '}
                  {new Date(savedLocalSession.savedAt).toLocaleString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              ) : (
                <span className="text-slate-500 dark:text-zinc-400">
                  Save your video URL, screen count, sync, and speed in this browser for instant restore.
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleSaveLocalSession}
                disabled={!activeVideo && !urlInput.trim()}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 hover:bg-slate-100 dark:hover:bg-zinc-800 text-[11px] font-medium text-slate-800 dark:text-zinc-200 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap"
              >
                <Save className="w-3 h-3" aria-hidden="true" />
                <span>Save Session</span>
              </button>

              <button
                type="button"
                onClick={handleRestoreLocalSession}
                disabled={!savedLocalSession}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md bg-slate-900 dark:bg-zinc-100 hover:bg-blue-600 dark:hover:bg-blue-500 text-white dark:text-zinc-900 dark:hover:text-white text-[11px] font-semibold disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
              >
                <History className="w-3 h-3" aria-hidden="true" />
                <span>Restore Last Session</span>
              </button>

              {savedLocalSession && (
                <button
                  type="button"
                  onClick={handleClearLocalSession}
                  aria-label="Clear saved browser session"
                  title="Clear saved session"
                  className="inline-flex items-center justify-center h-[30px] w-[30px] rounded-md border border-slate-200 dark:border-zinc-800 text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Cloud Saved Workspaces (Firebase Firestore) */}
          <SavedWorkspacesBar
            activeVideo={activeVideo}
            playerCount={playerCount}
            syncEnabled={syncEnabled}
            onLoadWorkspace={handleLoadPreset}
          />

          {/* Official Curated Streams (Managed by Founder Admin) */}
          {appConfig.allowPublicPresets && curatedStreams.length > 0 && (
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-800 dark:text-zinc-200">
                <Tv className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <span>Official Featured Streams</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {curatedStreams.map((stream) => (
                  <button
                    key={stream.id}
                    type="button"
                    onClick={() =>
                      handleLoadPreset(stream.canonicalUrl, stream.recommendedScreens, true)
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[28px] rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 hover:border-blue-500/60 text-[11px] font-medium text-slate-800 dark:text-zinc-200 transition-colors"
                  >
                    <span>{stream.title}</span>
                    <span className="text-slate-400 dark:text-zinc-500">·</span>
                    <span className="font-mono text-[10px] text-slate-500 dark:text-zinc-400">
                      {stream.recommendedScreens}s
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Active Multi-Screen Grid Workspace */}
        <section
          ref={workspaceRef}
          aria-label="Multi-screen video player workspace"
          className={
            isAnyFullscreen
              ? 'fixed inset-0 z-50 bg-slate-50 dark:bg-zinc-950 p-3 sm:p-5 overflow-y-auto flex flex-col gap-4'
              : 'space-y-4'
          }
        >
          {isAnyFullscreen && activeVideo && (
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-zinc-800">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-600 dark:text-zinc-300">
                <span className="font-display font-semibold text-slate-900 dark:text-white">
                  MultiView Full Screen
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {playerCount} {playerCount === 1 ? 'Screen' : 'Screens'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleStartAll}
                  className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-medium whitespace-nowrap"
                >
                  <Play className="w-3 h-3" aria-hidden="true" />
                  <span>Start All</span>
                </button>
                <button
                  type="button"
                  onClick={handlePauseAll}
                  className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-[11px] font-medium whitespace-nowrap"
                >
                  <Pause className="w-3 h-3" aria-hidden="true" />
                  <span>Pause All</span>
                </button>
                <div
                  role="group"
                  aria-label="Global playback speed"
                  className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800"
                >
                  {PLAYBACK_SPEEDS.map((speed) => {
                    const isSelected = playbackSpeed === speed;
                    return (
                      <button
                        key={speed}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleSetGlobalSpeed(speed)}
                        className={`px-1.5 py-0.5 min-h-[24px] rounded text-[11px] font-mono tabular-nums font-medium transition-colors whitespace-nowrap ${
                          isSelected
                            ? 'bg-white dark:bg-zinc-800 text-blue-600 dark:text-blue-400 shadow-xs'
                            : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {speed}x
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={handleSyncNow}
                  className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-[11px] font-medium whitespace-nowrap"
                >
                  <RefreshCw className="w-3 h-3" aria-hidden="true" />
                  <span>Sync Now</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleWorkspaceFullscreen}
                  className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-[11px] font-medium whitespace-nowrap"
                >
                  <Minimize className="w-3 h-3" aria-hidden="true" />
                  <span>Exit Full Screen</span>
                </button>
              </div>
            </div>
          )}

          {activeVideo ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-medium text-slate-700 dark:text-zinc-200 whitespace-nowrap">
                    Active Video
                  </span>
                  <span aria-hidden="true">·</span>
                  <a
                    href={activeVideo.canonicalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono truncate hover:underline text-blue-600 dark:text-blue-400"
                  >
                    {activeVideo.canonicalUrl}
                  </a>
                </div>
                <div className="flex flex-wrap items-center gap-2 tabular-nums whitespace-nowrap">
                  <span>
                    Layout: {playerCount} {playerCount === 1 ? 'Screen' : 'Screens'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Speed: {playbackSpeed}x</span>
                  <span aria-hidden="true">·</span>
                  <span>Auto-Sync: {syncEnabled ? 'On' : 'Off'}</span>
                  {Object.values(playerOffsets).some((v) => v > 0) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={handleResetAllOffsets}
                        className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                      >
                        Reset offsets
                      </button>
                    </>
                  )}
                  {focusedIndex !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => setFocusedIndex(null)}
                        className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                      >
                        Reset expanded screen
                      </button>
                    </>
                  )}
                </div>
              </div>

              {playbackNotice && (
                <p className="text-xs text-slate-600 dark:text-zinc-400 bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg px-3.5 py-2.5">
                  {playbackNotice}
                </p>
              )}

              <div className={getGridClasses(playerCount, focusedIndex !== null)}>
                {Array.from({ length: playerCount }).map((_, idx) => (
                  <YouTubePlayerTile
                    key={`${activeVideo.sessionKey}-${activeVideo.videoId}-${idx}`}
                    ref={(el) => {
                      playerRefs.current[idx] = el;
                    }}
                    index={idx}
                    videoId={activeVideo.videoId}
                    startSeconds={activeVideo.startSeconds}
                    offsetSeconds={playerOffsets[idx] ?? 0}
                    playbackRate={playbackSpeed}
                    defaultMuted={idx > 0}
                    isFocused={focusedIndex === idx}
                    compact={playerCount > 9}
                    onToggleFocus={handleToggleFocus}
                    onOffsetChange={handleOffsetChange}
                    onPlayerReady={handlePlayerReady}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className="border border-dashed border-slate-300 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900/50 px-5 py-8 sm:py-12 text-center">
              <div className="max-w-lg mx-auto space-y-2">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Paste a YouTube Link to Start
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                  Paste any valid YouTube video URL in the box above and it will automatically load into{' '}
                  <span className="font-mono font-medium text-slate-900 dark:text-zinc-200">
                    {playerCount}
                  </span>{' '}
                  {playerCount === 1 ? 'independent screen' : 'independent screens'} using the official YouTube IFrame Player API.
                </p>
                <div className="pt-1 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500 dark:text-zinc-400">
                  <span className="font-mono">youtube.com/watch?v=...</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">youtu.be/...</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">youtube.com/shorts/...</span>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* AdSense Placement 2: After Link Paste / Load Screens */}
        {activeVideo && (
          <AdBannerSlot
            placement="after-load"
            refreshKey={activeVideo.sessionKey}
            adsEnabled={appConfig.adsEnabled}
            clientId={appConfig.adsenseClientId}
            slotId={appConfig.adsenseSlotId}
          />
        )}

        {/* AdSense Placement 3: Every 3–4 Links Loaded Milestone */}
        {linksLoadedCount >= 3 && (
          <AdBannerSlot
            placement="milestone"
            refreshKey={Math.floor(linksLoadedCount / 3)}
            adsEnabled={appConfig.adsEnabled}
            clientId={appConfig.adsenseClientId}
            slotId={appConfig.adsenseSlotId}
          />
        )}

        {/* Subscription Plans & Direct UPI (Google Pay / PhonePe) Checkout */}
        <SubscriptionSection
          onOpenAdminUpiSettings={() => {
            setAdminInitialTab('settings');
            setViewMode('admin');
          }}
        />

        {/* Documentation: Supported Links, Policy & Official Support */}
        <section
          id="support-section"
          aria-label="Supported links and official support"
          className="pt-5 border-t border-slate-200 dark:border-zinc-800 grid grid-cols-1 lg:grid-cols-2 gap-5 max-w-7xl mx-auto"
        >
          <div id="supported" className="space-y-3">
            <div className="space-y-1.5">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Supported Links &amp; Playback Policy
              </h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                Every screen embeds directly via the official YouTube IFrame Player API. Videos with owner-disabled embedding or private status show a direct link to open on YouTube instead.
              </p>
              <ul className="space-y-0.5 text-[11px] sm:text-xs text-slate-600 dark:text-zinc-400 font-mono">
                <li>https://www.youtube.com/watch?v=VIDEO_ID</li>
                <li>https://youtu.be/VIDEO_ID</li>
                <li>https://www.youtube.com/shorts/VIDEO_ID</li>
                <li>https://www.youtube.com/live/VIDEO_ID</li>
              </ul>
            </div>

            <div id="deploy" className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-zinc-800">
              <h2 className="font-display text-xs font-semibold text-slate-900 dark:text-white">
                Production Hosting
              </h2>
              <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-md p-2.5 text-[11px] font-mono text-slate-700 dark:text-zinc-300 space-y-0.5 overflow-x-auto">
                <div>npm run build</div>
                <div className="text-slate-500 dark:text-zinc-500">
                  Firebase: firebase deploy --only hosting,firestore:rules
                </div>
              </div>
            </div>
          </div>

          <SupportPanel currentUrl={urlInput} />
        </section>
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 py-3.5 px-3 sm:px-5 print:hidden">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
          <span>
            {appConfig.brandName || 'MultiView'} · Powered by Firebase &amp; Official YouTube IFrame Player API
          </span>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setCertificateOpen(true)}
              className="inline-flex items-center gap-1 text-slate-700 dark:text-zinc-300 hover:text-blue-600 dark:hover:text-blue-400 font-medium transition-colors"
            >
              <Award className="w-3 h-3" aria-hidden="true" />
              <span>Web Certificate</span>
            </button>
            <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">·</span>
            <span>No simulated views, watch time, or automated engagement</span>
          </div>
        </div>
      </footer>

      <WebCertificateModal
        open={certificateOpen}
        onClose={() => setCertificateOpen(false)}
      />
    </div>
  );
}
