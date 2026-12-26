import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import introVideo from "@/assets/intro/prabhas-intro.mp4.asset.json";
import introPoster from "@/assets/intro/prabhas-intro-poster.jpg.asset.json";

export function IntroShowcase({ serifStyle }: { serifStyle?: CSSProperties }) {
  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [playbackError, setPlaybackError] = useState(false);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    if (!("IntersectionObserver" in window)) {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: "400px 0px" },
    );

    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!shouldLoad) return;

    const section = sectionRef.current;
    const video = videoRef.current;
    if (!section || !video) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let inView = false;

    const syncPlayback = () => {
      if (!inView || document.hidden) {
        video.pause();
        return;
      }

      if (!reduceMotion) {
        void video.play().catch(() => setIsPlaying(false));
      }
    };

    if (!("IntersectionObserver" in window)) {
      inView = true;
      syncPlayback();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? false;
        syncPlayback();
      },
      { threshold: 0.35 },
    );

    observer.observe(section);
    document.addEventListener("visibilitychange", syncPlayback);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", syncPlayback);
    };
  }, [shouldLoad]);

  const togglePlayback = () => {
    const video = videoRef.current;
    if (!video || !shouldLoad) return;

    if (video.paused) {
      setPlaybackError(false);
      void video.play().catch(() => {
        setIsPlaying(false);
        setPlaybackError(true);
      });
    } else {
      video.pause();
    }
  };

  const toggleSound = () => {
    const video = videoRef.current;
    if (!video) return;

    const nextMuted = !isMuted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);

    if (!nextMuted && shouldLoad && video.paused) {
      setPlaybackError(false);
      void video.play().catch(() => {
        setIsPlaying(false);
        setPlaybackError(true);
      });
    }
  };

  return (
    <section
      ref={sectionRef}
      id="intro"
      aria-labelledby="intro-title"
      className="relative scroll-mt-20 overflow-hidden border-y border-white/10 bg-[#050505] px-4 py-20 sm:px-6 sm:py-28"
    >
      <div className="pointer-events-none absolute left-1/2 top-0 h-72 w-[80%] -translate-x-1/2 rounded-full bg-white/[0.035] blur-[110px]" />

      <div className="relative mx-auto max-w-7xl">
        <div className="mb-10 grid gap-6 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <p className="text-[0.7rem] uppercase tracking-[0.4em] text-white/60">
              A personal introduction · 01:34
            </p>
            <h2
              id="intro-title"
              className="mt-5 font-display text-white"
              style={{ ...serifStyle, fontSize: "clamp(2.5rem, 6vw, 5.5rem)", lineHeight: 0.98 }}
            >
              Before the work,
              <br />
              <span className="italic text-white/70">meet the editor.</span>
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-white/55 md:pb-2 md:text-right">
            The person, the process, and the perspective behind every cut.
          </p>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-black shadow-[0_40px_120px_-40px_rgba(255,255,255,0.2)] sm:rounded-[2rem]">
          <div className="relative aspect-video">
            <video
              ref={videoRef}
              src={shouldLoad ? introVideo.url : undefined}
              poster={introPoster.url}
              width={1920}
              height={1080}
              muted={isMuted}
              playsInline
              preload="none"
              aria-label="Prabhas Pasupuleti intro film"
              className="h-full w-full cursor-pointer object-cover"
              onClick={togglePlayback}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => setIsPlaying(false)}
              onVolumeChange={(event) => setIsMuted(event.currentTarget.muted)}
              onLoadedData={() => setPlaybackError(false)}
              onError={() => {
                setIsPlaying(false);
                setPlaybackError(true);
              }}
            />

            <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/80 via-transparent to-black/25" />

            <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-3 rounded-full border border-white/20 bg-black/35 px-4 py-2 text-[0.6rem] uppercase tracking-[0.3em] text-white/80 backdrop-blur-md sm:left-6 sm:top-6">
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
              Prabhas · Intro film
            </div>

            <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-3 p-4 sm:p-6">
              <button
                type="button"
                onClick={togglePlayback}
                aria-label={isPlaying ? "Pause intro film" : "Play intro film"}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-black transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                {isPlaying ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="ml-0.5 h-4 w-4" fill="currentColor" />}
              </button>

              <button
                type="button"
                onClick={toggleSound}
                aria-label={isMuted ? "Turn sound on for intro film" : "Mute intro film"}
                className="inline-flex h-11 items-center gap-2 rounded-full border border-white/20 bg-black/50 px-4 text-xs text-white backdrop-blur-md transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                {isMuted ? "Sound off" : "Sound on"}
              </button>

              <span className="ml-auto hidden text-[0.6rem] uppercase tracking-[0.25em] text-white/65 sm:block">
                Best experienced with sound
              </span>
            </div>
          </div>
        </div>

        {playbackError && (
          <p role="alert" className="mt-4 text-sm text-white/70">
            The intro couldn’t load. Check your connection and press play to try again.
          </p>
        )}
      </div>
    </section>
  );
}
