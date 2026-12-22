export interface YouTubeValidationResult {
  valid: boolean;
  videoId?: string;
  canonicalUrl?: string;
  startSeconds?: number;
  error?: string;
}

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Parses YouTube timestamp formats like "90", "90s", "1m30s", "1h2m10s".
 */
function parseTimeParam(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined;
  }

  const match = trimmed.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i);
  if (!match) return undefined;

  const hours = match[1] ? Number(match[1]) : 0;
  const minutes = match[2] ? Number(match[2]) : 0;
  const seconds = match[3] ? Number(match[3]) : 0;
  const total = hours * 3600 + minutes * 60 + seconds;
  return total > 0 ? total : undefined;
}

/**
 * Validates and extracts a YouTube video ID from standard, mobile, shorts, live, embed, and short URLs.
 */
export function parseYouTubeUrl(input: string): YouTubeValidationResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Please paste a YouTube video URL before starting.',
    };
  }

  // Normalize missing protocol if user pasted "youtube.com/..." or "youtu.be/..."
  const normalizedInput = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(normalizedInput);
  } catch {
    return {
      valid: false,
      error: 'That does not look like a valid URL. Example: https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    };
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    return {
      valid: false,
      error: 'Only HTTP and HTTPS YouTube links are supported.',
    };
  }

  const host = parsedUrl.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) {
    return {
      valid: false,
      error: 'Unsupported domain. Please enter a valid YouTube link (youtube.com or youtu.be).',
    };
  }

  const pathname = parsedUrl.pathname;
  const pathSegments = pathname.split('/').filter(Boolean);
  let candidateId: string | null = null;

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    candidateId = pathSegments[0] ?? null;
  } else {
    if (pathname === '/watch' || pathname === '/watch/') {
      candidateId = parsedUrl.searchParams.get('v');
    } else if (
      pathSegments.length >= 2 &&
      ['embed', 'shorts', 'live', 'v'].includes(pathSegments[0])
    ) {
      candidateId = pathSegments[1];
    } else if (pathname === '/playlist') {
      return {
        valid: false,
        error: 'Playlist-only links are not supported. Please paste a link to a specific YouTube video.',
      };
    } else if (
      pathname.startsWith('/@') ||
      pathSegments[0] === 'channel' ||
      pathSegments[0] === 'c' ||
      pathSegments[0] === 'user'
    ) {
      return {
        valid: false,
        error: 'Channel links are not supported. Please paste a specific YouTube video URL.',
      };
    } else {
      // Fallback for watch URLs with extra parameters
      candidateId = parsedUrl.searchParams.get('v');
    }
  }

  if (!candidateId || !VIDEO_ID_REGEX.test(candidateId)) {
    return {
      valid: false,
      error: 'Could not find a valid 11-character YouTube video ID in that URL.',
    };
  }

  const startSeconds =
    parseTimeParam(parsedUrl.searchParams.get('t')) ??
    parseTimeParam(parsedUrl.searchParams.get('start'));

  return {
    valid: true,
    videoId: candidateId,
    canonicalUrl: `https://www.youtube.com/watch?v=${candidateId}`,
    startSeconds,
  };
}

export function getYouTubeErrorMessage(errorCode: number): string {
  switch (errorCode) {
    case 2:
      return 'Invalid video ID or playback parameter.';
    case 5:
      return 'This video cannot be played in the HTML5 embedded player.';
    case 100:
      return 'Video not found. It may have been deleted or set to private.';
    case 101:
    case 150:
      return 'Embedding on external websites is disabled by the video owner.';
    default:
      return 'Unable to play this video in the embedded player.';
  }
}
