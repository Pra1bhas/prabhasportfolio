import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Play } from "lucide-react";
import { listPortfolioReels } from "@/lib/reels.functions";

const VIDEO_EXT = /\.(mp4|mov|webm|m4v)$/i;
const EXCLUDED_REELS = [/den[_ -]?m[_ -]?properties/i, /^allura[_ -]?ail/i, /^bambino\b/i];
const PINNED_FIRST_REEL = /abhinav[_ -]?parkour/i;

export type Reel = { name: string; title: string; url: string; poster?: string; aspectRatio?: string };

function prettify(name: string) {
  return name
    .replace(VIDEO_EXT, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Grabs a frame from the video and returns it as a data URL (thumbnail). */
function capturePoster(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.preload = "auto";
    video.playsInline = true;
    let done = false;
    const finish = (value: string | null) => {
      if (done) return;
      done = true;
      video.removeAttribute("src");
      video.load();
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), 12000);
    video.onloadeddata = () => {
      try {
        video.currentTime = Math.min(0.6, (video.duration || 1) * 0.1);
      } catch {
        finish(null);
      }
    };
    video.onseeked = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth || 540;
        canvas.height = video.videoHeight || 960;
        const ctx = canvas.getContext("2d");
        if (!ctx) return finish(null);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        window.clearTimeout(timer);
        finish(canvas.toDataURL("image/jpeg", 0.72));
      } catch {
        finish(null);
      }
    };
    video.onerror = () => finish(null);
    video.src = url;
  });
}

export function useBucketReels() {
  const [reels, setReels] = useState<Reel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await listPortfolioReels();
      if (cancelled) return;
      if (res.error) {
        setError(res.error);
        setLoading(false);
        return;
      }
      const signed = res.reels.filter((r) => {
        const n = r.path.split("/").pop() ?? "";
        return VIDEO_EXT.test(n) && !EXCLUDED_REELS.some((re) => re.test(n));
      });
      if (!signed.length) {
        setReels([]);
        setLoading(false);
        return;
      }

      const list: Reel[] = (signed ?? [])
        .filter((s) => s.signedUrl)
        .map((s) => {
          const name = (s.path ?? "").split("/").pop() ?? "reel";
          return { name, title: prettify(name), url: s.signedUrl as string };
        })
        .sort((a, b) => Number(PINNED_FIRST_REEL.test(b.name)) - Number(PINNED_FIRST_REEL.test(a.name)));

      setReels(list);
      setLoading(false);

      // Build thumbnails with limited concurrency so the grid fills quickly.
      const queue = [...list];
      const worker = async () => {
        while (queue.length && !cancelled) {
          const reel = queue.shift()!;
          const poster = await capturePoster(reel.url);
          if (cancelled) return;
          if (poster) {
            setReels((prev) => prev.map((r) => (r.name === reel.name ? { ...r, poster } : r)));
          }
        }
      };
      await Promise.all([worker(), worker(), worker()]);

    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { reels, loading, error };
}

export function ReelPlayer({ reel, onClose }: { reel: Reel; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [showPlay, setShowPlay] = useState(true);
  const [starting, setStarting] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const startPlayback = async () => {
    const video = videoRef.current;
    if (!video) return;
    setStarting(true);
    setPlaybackError(null);
    try {
      await video.play();
    } catch {
      setPlaybackError("Playback couldn’t start. Please try again.");
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-black/95 backdrop-blur-sm">
      <div className="flex items-center justify-between px-5 py-4">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-4 py-2 text-sm text-white transition hover:bg-white hover:text-black"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <div className="truncate pl-4 text-sm text-white/60">{reel.title}</div>
      </div>
      <div className="flex flex-1 items-center justify-center px-4 pb-8">
        <div
          className="relative max-h-[80vh] max-w-full overflow-hidden rounded-2xl border border-white/10 bg-black"
          style={{
            aspectRatio: reel.aspectRatio ?? "9/16",
            width: reel.aspectRatio === "16/9" ? "min(142.22vh, calc(100vw - 2rem))" : "min(45vh, calc(100vw - 2rem))",
          }}
        >
          <video
            ref={videoRef}
            src={reel.url}
            poster={reel.poster}
            controls
            preload="none"
            playsInline
            className="h-full w-full object-contain"
            onPlay={() => {
              setShowPlay(false);
              setPlaybackError(null);
            }}
            onPause={() => setShowPlay(true)}
            onEnded={() => setShowPlay(true)}
            onError={() => {
              setShowPlay(true);
              setPlaybackError("This video couldn’t be loaded. Please try again.");
            }}
          />
          {(showPlay || playbackError) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/25 px-6 text-center">
              <button
                type="button"
                onClick={() => void startPlayback()}
                disabled={starting}
                aria-label={`Play ${reel.title}`}
                className="flex h-16 w-16 items-center justify-center rounded-full border border-white/40 bg-black/65 text-white backdrop-blur transition hover:scale-105 hover:border-white hover:bg-white hover:text-black disabled:opacity-60"
              >
                <Play className="h-6 w-6 translate-x-[2px] fill-current" />
              </button>
              <span className="text-xs uppercase tracking-[0.2em] text-white/80">
                {starting ? "Starting…" : "Play with sound"}
              </span>
              {playbackError && <p className="max-w-xs text-sm text-white/70">{playbackError}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ReelCard({
  reel,
  index,
  label,
  onOpen,
  serifStyle,
}: {
  reel: Reel;
  index: number;
  label?: string;
  onOpen: () => void;
  serifStyle?: React.CSSProperties;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative overflow-hidden rounded-2xl border border-white/10 bg-black text-left transition hover:border-white/30"
      style={{ aspectRatio: "9/16" }}
    >
      {reel.poster && (
        <img
          src={reel.poster}
          alt={`${reel.title} thumbnail`}
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover opacity-85 transition duration-500 group-hover:scale-[1.03] group-hover:opacity-100"
        />
      )}
      {!reel.poster && <video
        ref={videoRef}
        src={`${reel.url}#t=0.6`}
        poster={reel.poster}
        muted
        loop
        playsInline
        preload="none"
        className={`absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:opacity-100 ${reel.poster ? "opacity-0" : "opacity-85"}`}
        onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})}
        onMouseLeave={(e) => {
          e.currentTarget.pause();
          e.currentTarget.currentTime = 0;
        }}
      />}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/30" />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/30 bg-black/50 backdrop-blur transition group-hover:scale-110 group-hover:border-white">
          <Play className="h-4 w-4 translate-x-[1px] fill-white text-white" />
        </div>
      </div>
      <div className="pointer-events-none absolute left-3 top-3 rounded-full border border-white/20 bg-black/60 px-2.5 py-1 text-[10px] uppercase tracking-widest text-white/70 backdrop-blur">
        {label ?? String(index + 1).padStart(2, "0")}
      </div>
      <div className="pointer-events-none absolute inset-x-3 bottom-3">
        <div className="truncate font-display text-sm text-white" style={serifStyle}>
          {reel.title}
        </div>
        <div className="text-[10px] uppercase tracking-[0.2em] text-white/50">{reel.aspectRatio === "16/9" ? "16:9 Film" : "9:16 Reel"}</div>
      </div>
    </button>
  );
}

export type VimeoReel = { vimeoId: string; title: string; poster?: string };

function VimeoReelCard({
  reel,
  label,
  onOpen,
  serifStyle,
}: {
  reel: VimeoReel;
  label: string;
  onOpen: () => void;
  serifStyle?: React.CSSProperties;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative overflow-hidden rounded-2xl border border-white/10 bg-black text-left transition hover:border-white/30"
      style={{ aspectRatio: "9/16" }}
    >
      {reel.poster && (
        <img
          src={reel.poster}
          referrerPolicy="no-referrer"
          alt={`${reel.title} thumbnail`}
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover opacity-85 transition duration-500 group-hover:scale-[1.03] group-hover:opacity-100"
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/30" />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/30 bg-black/50 backdrop-blur transition group-hover:scale-110 group-hover:border-white">
          <Play className="h-4 w-4 translate-x-[1px] fill-white text-white" />
        </div>
      </div>
      <div className="pointer-events-none absolute left-3 top-3 rounded-full border border-white/20 bg-black/60 px-2.5 py-1 text-[10px] uppercase tracking-widest text-white/70 backdrop-blur">
        {label}
      </div>
      <div className="pointer-events-none absolute inset-x-3 bottom-3">
        <div className="truncate font-display text-sm text-white" style={serifStyle}>
          {reel.title}
        </div>
        <div className="text-[10px] uppercase tracking-[0.2em] text-white/50">9:16 Reel</div>
      </div>
    </button>
  );
}

function VimeoReelPlayer({ reel, onClose }: { reel: VimeoReel; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-black/95 backdrop-blur-sm">
      <div className="flex items-center justify-between px-5 py-4">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-4 py-2 text-sm text-white transition hover:bg-white hover:text-black"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <div className="truncate pl-4 text-sm text-white/60">{reel.title}</div>
      </div>
      <div className="flex flex-1 items-center justify-center px-4 pb-8">
        <div
          className="relative h-full max-h-[80vh] overflow-hidden rounded-2xl border border-white/10 bg-black"
          style={{ aspectRatio: "9/16" }}
        >
          <iframe
            src={`https://player.vimeo.com/video/${reel.vimeoId}?autoplay=1&playsinline=1&title=0&byline=0&portrait=0`}
            title={reel.title}
            allow="autoplay; fullscreen; picture-in-picture"
            className="absolute inset-0 h-full w-full"
          />
        </div>
      </div>
    </div>
  );
}

export function BucketReelsGrid({
  serifStyle,
  vimeoReels = [],
  uploadedReels = [],
}: {
  serifStyle?: React.CSSProperties;
  vimeoReels?: VimeoReel[];
  uploadedReels?: Reel[];
}) {
  const { reels, loading, error } = useBucketReels();
  const [active, setActive] = useState<Reel | null>(null);
  const [activeVimeo, setActiveVimeo] = useState<VimeoReel | null>(null);
  const close = useCallback(() => setActive(null), []);
  const closeVimeo = useCallback(() => setActiveVimeo(null), []);

  const pinnedReels = reels.filter((r) => PINNED_FIRST_REEL.test(r.name));
  const otherReels = reels.filter((r) => !PINNED_FIRST_REEL.test(r.name));
  const total = reels.length + vimeoReels.length + uploadedReels.length;

  return (
    <>
      {loading && total === 0 && (
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]"
              style={{ aspectRatio: "9/16" }}
            />
          ))}
        </div>
      )}

      {!loading && error && total === 0 && (
        <p className="text-sm text-white/50">Reels couldn&apos;t be loaded right now.</p>
      )}

      {!loading && !error && total === 0 && (
        <p className="text-sm text-white/50">
          No reels uploaded yet — new vertical edits will appear here automatically.
        </p>
      )}

      {total > 0 && (
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
          {pinnedReels.map((reel, i) => (
            <ReelCard
              key={reel.name}
              reel={reel}
              index={i}
              onOpen={() => setActive(reel)}
              serifStyle={serifStyle}
            />
          ))}
          {uploadedReels.map((reel, i) => (
            <ReelCard
              key={reel.name}
              reel={reel}
              index={i + pinnedReels.length}
              onOpen={() => setActive(reel)}
              serifStyle={serifStyle}
            />
          ))}
          {vimeoReels.map((reel, i) => (
            <VimeoReelCard
              key={reel.vimeoId}
              reel={reel}
              label={String(i + pinnedReels.length + uploadedReels.length + 1).padStart(2, "0")}
              onOpen={() => setActiveVimeo(reel)}
              serifStyle={serifStyle}
            />
          ))}
          {otherReels.map((reel, i) => (
            <ReelCard
              key={reel.name}
              reel={reel}
              index={i + pinnedReels.length + uploadedReels.length + vimeoReels.length}
              onOpen={() => setActive(reel)}
              serifStyle={serifStyle}
            />
          ))}
        </div>
      )}

      {active && <ReelPlayer reel={active} onClose={close} />}
      {activeVimeo && <VimeoReelPlayer reel={activeVimeo} onClose={closeVimeo} />}
    </>
  );
}

