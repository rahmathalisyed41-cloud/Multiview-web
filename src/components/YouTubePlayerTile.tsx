import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  AlertCircle,
  Clock,
  ExternalLink,
  Expand,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getYouTubeErrorMessage } from '../utils/youtube';
import { loadYouTubeIframeApi, type YTPlayer } from '../utils/youtubeApi';

export interface YouTubePlayerHandle {
  play: () => void;
  pause: () => void;
  mute: () => void;
  unMute: () => void;
  setVolume: (volume: number) => void;
  setPlaybackRate: (rate: number) => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  isReady: () => boolean;
}

interface YouTubePlayerTileProps {
  index: number;
  videoId: string;
  startSeconds?: number;
  offsetSeconds?: number;
  playbackRate?: number;
  defaultMuted: boolean;
  isFocused: boolean;
  compact?: boolean;
  onToggleFocus: (index: number) => void;
  onOffsetChange?: (index: number, offsetSeconds: number, shouldSeek: boolean) => void;
  onPlayerReady?: (index: number) => void;
  onPlayerError?: (index: number, message: string) => void;
}

type PlaybackStatus = 'loading' | 'ready' | 'playing' | 'paused' | 'buffering' | 'ended' | 'error';

const STATUS_LABELS: Record<PlaybackStatus, string> = {
  loading: 'Loading',
  ready: 'Ready',
  playing: 'Playing',
  paused: 'Paused',
  buffering: 'Buffering',
  ended: 'Ended',
  error: 'Unavailable',
};

function formatTime(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const rounded = Math.floor(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export const YouTubePlayerTile = forwardRef<YouTubePlayerHandle, YouTubePlayerTileProps>(
  function YouTubePlayerTile(
    {
      index,
      videoId,
      startSeconds,
      offsetSeconds = 0,
      playbackRate = 1,
      defaultMuted,
      isFocused,
      compact = false,
      onToggleFocus,
      onOffsetChange,
      onPlayerReady,
      onPlayerError,
    },
    ref
  ) {
    const hostContainerRef = useRef<HTMLDivElement | null>(null);
    const tileRef = useRef<HTMLDivElement | null>(null);
    const playerRef = useRef<YTPlayer | null>(null);
    const isReadyRef = useRef(false);

    const [status, setStatus] = useState<PlaybackStatus>('loading');
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [isMuted, setIsMuted] = useState<boolean>(defaultMuted);
    const [volume, setVolume] = useState<number>(defaultMuted ? 0 : 80);
    const [lastNonZeroVolume, setLastNonZeroVolume] = useState<number>(80);
    const [currentTime, setCurrentTime] = useState<number>(
      Math.max(0, (startSeconds ?? 0) + offsetSeconds)
    );
    const [duration, setDuration] = useState<number>(0);
    const [offsetInput, setOffsetInput] = useState<string>(String(offsetSeconds));
    const isEditingOffsetRef = useRef(false);
    const offsetAtFocusRef = useRef<number>(offsetSeconds);

    useImperativeHandle(ref, () => ({
      play: () => {
        if (!playerRef.current || !isReadyRef.current) return;
        try {
          playerRef.current.playVideo();
        } catch {
          // Ignore transient YouTube API errors
        }
      },
      pause: () => {
        if (!playerRef.current || !isReadyRef.current) return;
        try {
          playerRef.current.pauseVideo();
        } catch {
          // Ignore transient YouTube API errors
        }
      },
      mute: () => {
        if (!playerRef.current || !isReadyRef.current) return;
        try {
          playerRef.current.mute();
          setIsMuted(true);
        } catch {
          // Ignore
        }
      },
      unMute: () => {
        if (!playerRef.current || !isReadyRef.current) return;
        try {
          playerRef.current.unMute();
          const targetVol = lastNonZeroVolume > 0 ? lastNonZeroVolume : 80;
          playerRef.current.setVolume(targetVol);
          setVolume(targetVol);
          setIsMuted(false);
        } catch {
          // Ignore
        }
      },
      setVolume: (nextVol: number) => {
        const clamped = Math.max(0, Math.min(100, Math.round(nextVol)));
        setVolume(clamped);
        if (clamped > 0) {
          setLastNonZeroVolume(clamped);
        }
        if (!playerRef.current || !isReadyRef.current) return;
        try {
          playerRef.current.setVolume(clamped);
          if (clamped === 0) {
            playerRef.current.mute();
            setIsMuted(true);
          } else {
            playerRef.current.unMute();
            setIsMuted(false);
          }
        } catch {
          // Ignore
        }
      },
      setPlaybackRate: (rate: number) => {
        if (!playerRef.current || !isReadyRef.current) return;
        try {
          playerRef.current.setPlaybackRate(rate);
        } catch {
          // Ignore if video/stream does not support custom playback rates
        }
      },
      seekTo: (seconds: number, allowSeekAhead = true) => {
        if (!playerRef.current || !isReadyRef.current) return;
        try {
          playerRef.current.seekTo(Math.max(0, seconds), allowSeekAhead);
          setCurrentTime(Math.max(0, seconds));
        } catch {
          // Ignore
        }
      },
      getCurrentTime: () => {
        if (!playerRef.current || !isReadyRef.current) return 0;
        try {
          return playerRef.current.getCurrentTime() || 0;
        } catch {
          return 0;
        }
      },
      getDuration: () => {
        if (!playerRef.current || !isReadyRef.current) return 0;
        try {
          return playerRef.current.getDuration() || 0;
        } catch {
          return 0;
        }
      },
      getPlayerState: () => {
        if (!playerRef.current || !isReadyRef.current) return -1;
        try {
          return playerRef.current.getPlayerState();
        } catch {
          return -1;
        }
      },
      isReady: () => isReadyRef.current,
    }));

    const defaultMutedRef = useRef(defaultMuted);
    defaultMutedRef.current = defaultMuted;
    const startSecondsRef = useRef(startSeconds);
    startSecondsRef.current = startSeconds;
    const offsetSecondsRef = useRef(offsetSeconds);
    offsetSecondsRef.current = offsetSeconds;
    const playbackRateRef = useRef(playbackRate);
    playbackRateRef.current = playbackRate;
    const onPlayerReadyRef = useRef(onPlayerReady);
    onPlayerReadyRef.current = onPlayerReady;
    const onPlayerErrorRef = useRef(onPlayerError);
    onPlayerErrorRef.current = onPlayerError;

    // Keep local offset input text synced with parent resets when not actively typing
    useEffect(() => {
      if (!isEditingOffsetRef.current) {
        setOffsetInput(String(offsetSeconds));
      }
    }, [offsetSeconds]);

    useEffect(() => {
      let cancelled = false;
      isReadyRef.current = false;
      setStatus('loading');
      setErrorMessage(null);
      setDuration(0);
      setCurrentTime(Math.max(0, (startSecondsRef.current ?? 0) + offsetSecondsRef.current));

      const container = hostContainerRef.current;
      if (!container) return;

      container.innerHTML = '';
      const mountNode = document.createElement('div');
      mountNode.className = 'w-full h-full';
      container.appendChild(mountNode);

      // Progressive stagger keeps multi-screen loading responsive on desktop & Android
      const staggerDelayMs = Math.floor(index / 4) * 50;

      const initTimer = window.setTimeout(() => {
        if (cancelled) return;

        loadYouTubeIframeApi()
          .then((YT) => {
            if (cancelled || !hostContainerRef.current) return;

            const combinedStart = Math.max(
              0,
              Math.floor((startSecondsRef.current ?? 0) + offsetSecondsRef.current)
            );
            const initialStart = combinedStart > 0 ? combinedStart : undefined;

            const player = new YT.Player(mountNode, {
              videoId,
              width: '100%',
              height: '100%',
              playerVars: {
                autoplay: 0,
                controls: 1,
                enablejsapi: 1,
                fs: 1,
                modestbranding: 1,
                playsinline: 1,
                rel: 0,
                origin: window.location.origin,
                ...(initialStart && initialStart > 0 ? { start: initialStart } : {}),
              },
              events: {
                onReady: (event) => {
                  if (cancelled) return;
                  isReadyRef.current = true;
                  setStatus('ready');
                  try {
                    const dur = event.target.getDuration();
                    if (dur > 0) setDuration(dur);
                    if (defaultMutedRef.current) {
                      event.target.mute();
                      setIsMuted(true);
                      setVolume(0);
                    } else {
                      event.target.unMute();
                      event.target.setVolume(80);
                      setIsMuted(false);
                      setVolume(80);
                    }
                    if (playbackRateRef.current !== 1) {
                      event.target.setPlaybackRate(playbackRateRef.current);
                    }
                  } catch {
                    // Mobile browsers may restrict programmatic volume before user interaction
                  }
                  onPlayerReadyRef.current?.(index);
                },
                onStateChange: (event) => {
                  if (cancelled) return;
                  const state = event.data;
                  try {
                    const dur = event.target.getDuration();
                    if (dur > 0) setDuration(dur);
                    const t = event.target.getCurrentTime();
                    if (Number.isFinite(t)) setCurrentTime(t);
                  } catch {
                    // Ignore
                  }

                  if (state === YT.PlayerState.PLAYING) {
                    setStatus('playing');
                  } else if (state === YT.PlayerState.PAUSED) {
                    setStatus('paused');
                  } else if (state === YT.PlayerState.BUFFERING) {
                    setStatus('buffering');
                  } else if (state === YT.PlayerState.ENDED) {
                    setStatus('ended');
                  } else if (state === YT.PlayerState.CUED) {
                    setStatus('ready');
                  }
                },
                onError: (event) => {
                  if (cancelled) return;
                  const msg = getYouTubeErrorMessage(event.data);
                  setStatus('error');
                  setErrorMessage(msg);
                  onPlayerErrorRef.current?.(index, msg);
                },
              },
            });

            playerRef.current = player;
          })
          .catch((err: unknown) => {
            if (cancelled) return;
            const msg =
              err instanceof Error
                ? err.message
                : 'Could not initialize the YouTube IFrame Player API.';
            setStatus('error');
            setErrorMessage(msg);
            onPlayerErrorRef.current?.(index, msg);
          });
      }, staggerDelayMs);

      return () => {
        cancelled = true;
        window.clearTimeout(initTimer);
        isReadyRef.current = false;
        if (playerRef.current) {
          try {
            playerRef.current.destroy();
          } catch {
            // Ignore cleanup errors if iframe was already removed
          }
          playerRef.current = null;
        }
        if (hostContainerRef.current) {
          hostContainerRef.current.innerHTML = '';
        }
      };
    }, [videoId, index]);

    // Sync playback speed when global speed setting changes
    useEffect(() => {
      if (!playerRef.current || !isReadyRef.current) return;
      try {
        playerRef.current.setPlaybackRate(playbackRate);
      } catch {
        // Ignore if stream does not support custom playback rates
      }
    }, [playbackRate]);

    // Update live playback clock while playing
    useEffect(() => {
      if (status !== 'playing' && status !== 'buffering') return;
      const timer = window.setInterval(() => {
        if (!playerRef.current || !isReadyRef.current) return;
        try {
          const t = playerRef.current.getCurrentTime();
          if (Number.isFinite(t)) setCurrentTime(t);
          const dur = playerRef.current.getDuration();
          if (dur > 0) setDuration(dur);
        } catch {
          // Ignore
        }
      }, 500);
      return () => window.clearInterval(timer);
    }, [status]);

    const handlePlay = () => {
      if (!playerRef.current || !isReadyRef.current) return;
      try {
        playerRef.current.playVideo();
      } catch {
        // Ignore
      }
    };

    const handlePause = () => {
      if (!playerRef.current || !isReadyRef.current) return;
      try {
        playerRef.current.pauseVideo();
      } catch {
        // Ignore
      }
    };

    const handleToggleMute = () => {
      if (!playerRef.current || !isReadyRef.current) return;
      try {
        if (isMuted) {
          playerRef.current.unMute();
          const restored = lastNonZeroVolume > 0 ? lastNonZeroVolume : 80;
          playerRef.current.setVolume(restored);
          setVolume(restored);
          setIsMuted(false);
        } else {
          playerRef.current.mute();
          setIsMuted(true);
        }
      } catch {
        // Ignore
      }
    };

    const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const nextVol = Number(e.target.value);
      setVolume(nextVol);
      if (nextVol > 0) {
        setLastNonZeroVolume(nextVol);
      }
      if (!playerRef.current || !isReadyRef.current) return;
      try {
        playerRef.current.setVolume(nextVol);
        if (nextVol === 0) {
          playerRef.current.mute();
          setIsMuted(true);
        } else if (isMuted) {
          playerRef.current.unMute();
          setIsMuted(false);
        }
      } catch {
        // Ignore
      }
    };

    const sanitizeOffset = (raw: string): number => {
      if (!raw.trim()) return 0;
      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed < 0) return 0;
      return Math.min(86400, Math.floor(parsed));
    };

    const handleOffsetInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      setOffsetInput(raw);
      if (!raw.trim()) {
        onOffsetChange?.(index, 0, false);
        return;
      }
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0) {
        onOffsetChange?.(index, Math.min(86400, Math.floor(parsed)), false);
      }
    };

    const commitOffsetInput = (forceSeek = false) => {
      isEditingOffsetRef.current = false;
      const normalized = sanitizeOffset(offsetInput);
      setOffsetInput(String(normalized));
      const changedSinceFocus = normalized !== offsetAtFocusRef.current;
      onOffsetChange?.(index, normalized, forceSeek || changedSinceFocus);
      offsetAtFocusRef.current = normalized;
    };

    const handleOffsetKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitOffsetInput(true);
        e.currentTarget.blur();
      } else if (e.key === 'Escape') {
        isEditingOffsetRef.current = false;
        const original = offsetAtFocusRef.current;
        setOffsetInput(String(original));
        onOffsetChange?.(index, original, false);
        e.currentTarget.blur();
      }
    };

    const handleTileFullscreen = async () => {
      if (tileRef.current && document.fullscreenEnabled) {
        try {
          if (document.fullscreenElement === tileRef.current) {
            await document.exitFullscreen();
          } else {
            await tileRef.current.requestFullscreen();
          }
          return;
        } catch {
          // Fall back to workspace expand mode when fullscreen is restricted
        }
      }
      onToggleFocus(index);
    };

    const isPlaying = status === 'playing' || status === 'buffering';
    const isInteractive = status !== 'loading' && status !== 'error';
    const showCompactBar = compact && !isFocused;
    const screenNumber = String(index + 1).padStart(2, '0');

    return (
      <div
        ref={tileRef}
        className={`flex flex-col bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl overflow-hidden ${
          isFocused ? 'col-span-full' : ''
        }`}
      >
        {/* 16:9 Video Viewport */}
        <div className="relative w-full aspect-video bg-zinc-950">
          <div
            ref={hostContainerRef}
            className="absolute inset-0 w-full h-full [&>div]:w-full [&>div]:h-full [&_iframe]:w-full [&_iframe]:h-full [&_iframe]:border-0"
          />

          {/* Unique Screen Number Badge Overlay */}
          <div className="pointer-events-none absolute top-2 left-2 z-10 px-2 py-0.5 rounded bg-black/70 text-white font-mono tabular-nums text-[11px] font-semibold tracking-tight">
            Screen {screenNumber}
          </div>

          {status === 'loading' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950 text-zinc-300 gap-1.5 pointer-events-none px-2 text-center">
              <div className="w-5 h-5 border-2 border-zinc-600 border-t-blue-500 rounded-full animate-spin" />
              <span className="text-[11px] font-medium tracking-wide">
                Loading Screen {screenNumber}
              </span>
            </div>
          )}

          {status === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-3 sm:p-5 text-center bg-zinc-950/95 text-zinc-100">
              <AlertCircle className="w-6 h-6 text-red-400 mb-1.5 shrink-0" aria-hidden="true" />
              <p className="text-xs sm:text-sm font-medium text-white max-w-sm line-clamp-3">
                {errorMessage || 'This video cannot be played here.'}
              </p>
              <a
                href={`https://www.youtube.com/watch?v=${videoId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 transition-colors"
              >
                <span>Open on YouTube</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>
          )}
        </div>

        {/* Individual Screen Controls Bar */}
        <div
          className={`flex flex-wrap items-center justify-between gap-1 border-t border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/95 ${
            showCompactBar ? 'px-1.5 py-1' : 'px-2 py-1'
          }`}
        >
          <div className="flex items-center gap-1 min-w-0">
            <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-800 dark:text-zinc-100 whitespace-nowrap">
              Screen {screenNumber}
            </span>
            <span className="text-slate-300 dark:text-zinc-700" aria-hidden="true">
              ·
            </span>
            <span
              className={`text-[10px] font-medium whitespace-nowrap ${
                status === 'error'
                  ? 'text-red-600 dark:text-red-400'
                  : status === 'playing'
                  ? 'text-blue-600 dark:text-blue-400'
                  : status === 'buffering'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-500 dark:text-zinc-400'
              }`}
            >
              {STATUS_LABELS[status]}
            </span>
            {playbackRate !== 1 && !showCompactBar && (
              <>
                <span className="text-slate-300 dark:text-zinc-700" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums text-[10px] font-medium text-blue-600 dark:text-blue-400 whitespace-nowrap">
                  {playbackRate}x
                </span>
              </>
            )}
            {duration > 0 && !showCompactBar && (
              <>
                <span className="text-slate-300 dark:text-zinc-700 hidden sm:inline" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums text-[10px] text-slate-500 dark:text-zinc-400 hidden sm:inline whitespace-nowrap">
                  {formatTime(currentTime)} / {formatTime(duration)}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={handlePlay}
              disabled={!isInteractive || isPlaying}
              aria-label={`Play screen ${index + 1}`}
              title="Play"
              className={`inline-flex items-center justify-center rounded-md text-slate-700 dark:text-zinc-200 hover:bg-slate-200/70 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:pointer-events-none transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                showCompactBar ? 'h-[26px] w-[26px]' : 'h-[30px] w-[30px]'
              }`}
            >
              <Play className="w-3 h-3" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handlePause}
              disabled={!isInteractive || status === 'paused' || status === 'ready'}
              aria-label={`Pause screen ${index + 1}`}
              title="Pause"
              className={`inline-flex items-center justify-center rounded-md text-slate-700 dark:text-zinc-200 hover:bg-slate-200/70 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:pointer-events-none transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                showCompactBar ? 'h-[26px] w-[26px]' : 'h-[30px] w-[30px]'
              }`}
            >
              <Pause className="w-3 h-3" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              disabled={!isInteractive}
              aria-label={isMuted ? `Unmute screen ${index + 1}` : `Mute screen ${index + 1}`}
              title={isMuted ? 'Unmute' : 'Mute'}
              className={`inline-flex items-center justify-center rounded-md text-slate-700 dark:text-zinc-200 hover:bg-slate-200/70 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:pointer-events-none transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                showCompactBar ? 'h-[26px] w-[26px]' : 'h-[30px] w-[30px]'
              }`}
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-3 h-3 text-slate-500 dark:text-zinc-400" aria-hidden="true" />
              ) : (
                <Volume2 className="w-3 h-3" aria-hidden="true" />
              )}
            </button>

            {!showCompactBar && (
              <div className="hidden sm:flex items-center gap-1 px-0.5">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={isMuted ? 0 : volume}
                  onChange={handleVolumeChange}
                  disabled={!isInteractive}
                  aria-label={`Volume for screen ${index + 1}`}
                  className="volume-slider w-12 text-blue-600 dark:text-blue-500 disabled:opacity-40"
                  style={{
                    background: `linear-gradient(to right, currentColor ${isMuted ? 0 : volume}%, rgba(148, 163, 184, 0.35) ${isMuted ? 0 : volume}%)`,
                    height: '3px',
                    borderRadius: '9999px',
                  }}
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => onToggleFocus(index)}
              aria-label={isFocused ? `Restore screen ${index + 1} size` : `Expand screen ${index + 1}`}
              title={isFocused ? 'Restore grid size' : 'Expand in grid'}
              className={`inline-flex items-center justify-center rounded-md text-slate-700 dark:text-zinc-200 hover:bg-slate-200/70 dark:hover:bg-zinc-800 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                showCompactBar ? 'h-[26px] w-[26px]' : 'h-[30px] w-[30px]'
              }`}
            >
              {isFocused ? (
                <Minimize2 className="w-3 h-3" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-3 h-3" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={handleTileFullscreen}
              aria-label={`Fullscreen screen ${index + 1}`}
              title="Fullscreen"
              className={`inline-flex items-center justify-center rounded-md text-slate-700 dark:text-zinc-200 hover:bg-slate-200/70 dark:hover:bg-zinc-800 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                showCompactBar ? 'h-[26px] w-[26px]' : 'h-[30px] w-[30px]'
              }`}
            >
              <Expand className="w-3 h-3" aria-hidden="true" />
            </button>

            <div
              title="Start time offset in seconds (press Enter or leave field to jump)"
              className={`inline-flex items-center gap-0.5 pl-1 pr-1 ml-0.5 rounded border bg-white dark:bg-zinc-950 transition-colors ${
                offsetSeconds > 0
                  ? 'border-blue-500/60 dark:border-blue-500/60 text-blue-700 dark:text-blue-300'
                  : 'border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400'
              } ${showCompactBar ? 'h-[24px]' : 'h-[26px]'}`}
            >
              <Clock className="w-2.5 h-2.5 shrink-0 opacity-75" aria-hidden="true" />
              <label htmlFor={`player-offset-${index}`} className="sr-only">
                Start time offset in seconds for screen {index + 1}
              </label>
              <input
                id={`player-offset-${index}`}
                type="number"
                inputMode="numeric"
                min={0}
                max={86400}
                step={1}
                value={offsetInput}
                onFocus={() => {
                  isEditingOffsetRef.current = true;
                  offsetAtFocusRef.current = offsetSeconds;
                }}
                onChange={handleOffsetInputChange}
                onBlur={() => commitOffsetInput(false)}
                onKeyDown={handleOffsetKeyDown}
                placeholder="0"
                aria-label={`Start time offset in seconds for screen ${index + 1}`}
                className={`bg-transparent font-mono tabular-nums text-[10px] font-medium text-right focus:outline-none text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-600 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                  showCompactBar ? 'w-7' : 'w-9'
                }`}
              />
              <span className="text-[10px] font-mono opacity-75 select-none" aria-hidden="true">
                s
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }
);
