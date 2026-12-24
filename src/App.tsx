import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  ListChecks,
  Maximize2,
  Pause,
  Play,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CONSTELLATION_BY_ID,
  STARS,
  STAR_BY_ID,
  TOTAL_STARS,
  type ConstellationId,
  type StarItem,
} from './data/stars';
import {
  NightSkyCanvas,
  type BurstEvent,
  type CameraTarget,
  type TravelEvent,
} from './components/NightSkyCanvas';
import { StarModal } from './components/StarModal';
import { ListsDrawer } from './components/ListsDrawer';
import { RotateGate } from './components/RotateGate';
import { chimes } from './utils/chimes';

const STORAGE_DONE_KEY = 'our-christmas-sky-done-v1';
const STORAGE_SEEN_KEY = 'our-christmas-sky-seen-v1';
const STORAGE_NOTES_KEY = 'our-christmas-sky-notes-v1';
const STORAGE_DATES_KEY = 'our-christmas-sky-dates-v1';

function loadSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed) : new Set();
  } catch {
    return new Set();
  }
}

function loadRecord(key: string): Record<string, string> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function formatToday(): string {
  try {
    return new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return 'Christmas 2026';
  }
}

export default function App() {
  const [completedIds, setCompletedIds] = useState<Set<string>>(() =>
    loadSet(STORAGE_DONE_KEY)
  );
  const [visitedIds, setVisitedIds] = useState<Set<string>>(() =>
    loadSet(STORAGE_SEEN_KEY)
  );
  const [notesById, setNotesById] = useState<Record<string, string>>(() =>
    loadRecord(STORAGE_NOTES_KEY)
  );
  const [doneDates, setDoneDates] = useState<Record<string, string>>(() =>
    loadRecord(STORAGE_DATES_KEY)
  );

  const [selectedStarId, setSelectedStarId] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<ConstellationId | 'all'>('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [showAllLabels, setShowAllLabels] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [tourPlaying, setTourPlaying] = useState(false);
  const [tourTick, setTourTick] = useState(0);

  const [cameraTarget, setCameraTarget] = useState<CameraTarget>({
    x: 0.5,
    y: 0.45,
    zoom: 1,
    seq: 0,
  });
  const [travelEvent, setTravelEvent] = useState<TravelEvent | null>(null);
  const [burstEvent, setBurstEvent] = useState<BurstEvent | null>(null);

  const seqRef = useRef(1);
  const lastStarIdRef = useRef<string | null>(null);

  useEffect(() => {
    chimes.enabled = soundOn;
  }, [soundOn]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DONE_KEY, JSON.stringify([...completedIds]));
    } catch {
      // ignore storage errors
    }
  }, [completedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SEEN_KEY, JSON.stringify([...visitedIds]));
    } catch {
      // ignore storage errors
    }
  }, [visitedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_NOTES_KEY, JSON.stringify(notesById));
    } catch {
      // ignore storage errors
    }
  }, [notesById]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DATES_KEY, JSON.stringify(doneDates));
    } catch {
      // ignore storage errors
    }
  }, [doneDates]);

  const navigableStars = useMemo(() => {
    if (activeFilter === 'all') return STARS;
    return STARS.filter((s) => s.constellationId === activeFilter);
  }, [activeFilter]);

  const selectedStar = selectedStarId ? STAR_BY_ID[selectedStarId] ?? null : null;

  const getStarCamera = useCallback((star: StarItem) => {
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 768;
    // Offset camera so the active star sits in clean open space beside/above the card
    return isDesktop
      ? {
          x: star.x + 0.145,
          y: Math.max(0.26, Math.min(0.6, star.y + 0.02)),
          zoom: 1.48,
        }
      : {
          x: star.x,
          y: Math.max(0.28, star.y + 0.16),
          zoom: 1.38,
        };
  }, []);

  const flyToStar = useCallback(
    (star: StarItem, isTravel = false) => {
      setHasInteracted(true);
      const meta = CONSTELLATION_BY_ID[star.constellationId];
      const fromId = lastStarIdRef.current;

      if (fromId && fromId !== star.id) {
        setTravelEvent({
          fromId,
          toId: star.id,
          color: meta.color,
          seq: seqRef.current++,
        });
        chimes.playStarTravel(star.noteIndex);
      } else if (isTravel) {
        chimes.playStarTravel(star.noteIndex);
      } else {
        chimes.playStarSelect(star.noteIndex);
      }

      setBurstEvent({
        starId: star.id,
        color: meta.color,
        big: false,
        seq: seqRef.current++,
      });

      lastStarIdRef.current = star.id;
      setSelectedStarId(star.id);
      setTourTick((n) => n + 1);
      setVisitedIds((prev) => {
        if (prev.has(star.id)) return prev;
        const next = new Set(prev);
        next.add(star.id);
        return next;
      });

      const framing = getStarCamera(star);
      setCameraTarget({ ...framing, seq: seqRef.current++ });
    },
    [getStarCamera]
  );

  const focusConstellation = useCallback((id: ConstellationId | 'all') => {
    setHasInteracted(true);
    setTourPlaying(false);
    setActiveFilter(id);
    setSelectedStarId(null);

    if (id === 'all') {
      setCameraTarget({ x: 0.5, y: 0.45, zoom: 1, seq: seqRef.current++ });
      return;
    }

    const meta = CONSTELLATION_BY_ID[id];
    setCameraTarget({
      x: meta.center.x,
      y: meta.center.y,
      zoom: meta.focusZoom,
      seq: seqRef.current++,
    });
    const first = STARS.find((s) => s.constellationId === id);
    if (first) chimes.playStarSelect(first.noteIndex);
  }, []);

  const handleCloseModal = useCallback(() => {
    setTourPlaying(false);
    setSelectedStarId(null);
    if (activeFilter === 'all') {
      setCameraTarget({ x: 0.5, y: 0.45, zoom: 1, seq: seqRef.current++ });
    } else {
      const meta = CONSTELLATION_BY_ID[activeFilter];
      setCameraTarget({
        x: meta.center.x,
        y: meta.center.y,
        zoom: meta.focusZoom,
        seq: seqRef.current++,
      });
    }
  }, [activeFilter]);

  const handleStep = useCallback(
    (delta: 1 | -1) => {
      const pool = navigableStars.length > 0 ? navigableStars : STARS;
      if (!selectedStarId) {
        flyToStar(pool[0], true);
        return;
      }
      const idx = pool.findIndex((s) => s.id === selectedStarId);
      const nextIdx =
        idx === -1 ? 0 : (idx + delta + pool.length) % pool.length;
      flyToStar(pool[nextIdx], true);
    },
    [flyToStar, navigableStars, selectedStarId]
  );

  const handleRandomStar = useCallback(() => {
    const pool = navigableStars.length > 1 ? navigableStars : STARS;
    const candidates = pool.filter((s) => s.id !== selectedStarId);
    const pick =
      candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0];
    flyToStar(pick, true);
  }, [flyToStar, navigableStars, selectedStarId]);

  const handleToggleTour = useCallback(() => {
    setTourPlaying((prev) => {
      const next = !prev;
      if (next && !selectedStarId) {
        const pool = navigableStars.length > 0 ? navigableStars : STARS;
        flyToStar(pool[0], true);
      }
      return next;
    });
  }, [flyToStar, navigableStars, selectedStarId]);

  // Auto-glide timer during Stargaze Tour mode
  useEffect(() => {
    if (!tourPlaying || !selectedStarId) return;
    const id = window.setTimeout(() => {
      handleStep(1);
    }, 5500);
    return () => window.clearTimeout(id);
  }, [handleStep, selectedStarId, tourPlaying, tourTick]);

  const handleToggleComplete = useCallback((starId: string) => {
    const star = STAR_BY_ID[starId];
    setCompletedIds((prev) => {
      const next = new Set(prev);
      const turningOn = !next.has(starId);
      if (turningOn) {
        next.add(starId);
        setDoneDates((d) => ({ ...d, [starId]: formatToday() }));
        if (star) {
          chimes.playWishGranted();
          setBurstEvent({
            starId,
            color: CONSTELLATION_BY_ID[star.constellationId].color,
            big: true,
            seq: seqRef.current++,
          });
        }
      } else {
        next.delete(starId);
      }
      return next;
    });
  }, []);

  const handleSaveNote = useCallback((starId: string, text: string) => {
    setNotesById((prev) => {
      if (!text.trim()) {
        const copy = { ...prev };
        delete copy[starId];
        return copy;
      }
      return { ...prev, [starId]: text };
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'Escape') {
        if (drawerOpen) setDrawerOpen(false);
        else if (selectedStarId) handleCloseModal();
      } else if (e.key === 'ArrowRight' && selectedStarId) {
        e.preventDefault();
        handleStep(1);
      } else if (e.key === 'ArrowLeft' && selectedStarId) {
        e.preventDefault();
        handleStep(-1);
      } else if (e.key === ' ' && selectedStarId) {
        e.preventDefault();
        handleToggleTour();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, handleCloseModal, handleStep, handleToggleTour, selectedStarId]);

  const dockConstellations = useMemo(
    () => [
      CONSTELLATION_BY_ID.craft,
      CONSTELLATION_BY_ID.trip,
      CONSTELLATION_BY_ID.promises,
      CONSTELLATION_BY_ID.dates,
      CONSTELLATION_BY_ID.movies,
    ],
    []
  );

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#030712]">
      {/* Interactive Christmas night sky with accumulating snow, snowballs & snowmen */}
      <NightSkyCanvas
        selectedStarId={selectedStarId}
        activeFilter={activeFilter}
        completedIds={completedIds}
        visitedIds={visitedIds}
        cameraTarget={cameraTarget}
        travelEvent={travelEvent}
        burstEvent={burstEvent}
        showAllLabels={showAllLabels}
        onSelectStar={(star) => flyToStar(star)}
        onSelectConstellation={(id) => focusConstellation(id)}
      />

      {/* Subtle cinematic film vignette */}
      <div
        className="pointer-events-none fixed inset-0 z-[3]"
        style={{
          background:
            'radial-gradient(ellipse 88% 82% at 50% 44%, transparent 55%, rgba(2, 5, 14, 0.44) 100%)',
        }}
      />

      {/* Pure silent portrait-to-landscape phone rotate gate */}
      <RotateGate />

      {/* Top minimal frosted HUD (extra compact on short landscape phones) */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-10 flex items-start justify-between gap-2 px-3 pt-2.5 sm:p-5 lg:p-6">
        <div className="pointer-events-auto animate-fade-up">
          <div className="flex items-center gap-2">
            <h1 className="font-display text-[21px] font-semibold leading-none tracking-tight text-[#fff8e8] drop-shadow-[0_2px_18px_rgba(255,216,130,0.35)] sm:text-[28px] lg:text-[32px]">
              Our Christmas Sky
            </h1>
            <span className="hidden rounded-full border border-[#ffe19c]/25 bg-[#ffd685]/10 px-2.5 py-0.5 text-[10px] font-medium tracking-wider text-[#ffe8b5] uppercase md:inline-flex">
              Dec 25
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[10.5px] text-[#cfdbf2]/75 sm:text-[11.5px]">
            <span className="inline-flex items-center gap-1 text-[#ffe49e]">
              <Sparkles className="h-3 w-3" />
              <span className="tabular-nums font-medium">
                {completedIds.size}/{TOTAL_STARS}
              </span>
              <span className="text-[#cfdbf2]/70">lit gold</span>
            </span>
            <span className="opacity-35">·</span>
            <span className="tabular-nums opacity-75">
              {visitedIds.size} visited
            </span>
          </div>
        </div>

        {/* Right utility pills */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
          <button
            onClick={handleToggleTour}
            className={`glass-pill inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-medium transition cursor-pointer ${
              tourPlaying
                ? 'border-[#ffe18c]/60 bg-[#ffd670]/22 text-[#fff2c6]'
                : 'border-[#ffd98e]/25 text-[#ffebc2] hover:border-[#ffd98e]/55 hover:bg-[#ffd98e]/14'
            }`}
          >
            {tourPlaying ? (
              <Pause className="h-3.5 w-3.5 text-[#ffe18c]" />
            ) : (
              <Play className="h-3.5 w-3.5 text-[#ffd98e]" />
            )}
            <span className="hidden sm:inline">
              {tourPlaying ? 'Pause Tour' : 'Tour'}
            </span>
          </button>

          <button
            onClick={() => setShowAllLabels((v) => !v)}
            title={showAllLabels ? 'Hide star names' : 'Show star names'}
            className={`glass-pill flex h-9 w-9 items-center justify-center rounded-full transition cursor-pointer sm:w-auto sm:gap-1.5 sm:px-3 ${
              showAllLabels
                ? 'border-[#ffd98e]/45 bg-[#ffd98e]/15 text-[#ffe8b5]'
                : 'text-white/75 hover:text-white'
            }`}
          >
            {showAllLabels ? (
              <Eye className="h-3.5 w-3.5" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" />
            )}
            <span className="hidden text-[12px] sm:inline">Names</span>
          </button>

          <button
            onClick={() => setDrawerOpen(true)}
            title="Open all 5 lists"
            className="glass-pill inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium text-white/85 transition hover:border-white/30 hover:text-white cursor-pointer"
          >
            <ListChecks className="h-3.5 w-3.5 text-[#ffd98e]" />
            <span className="hidden sm:inline">Lists</span>
          </button>

          <button
            onClick={() => setSoundOn((v) => !v)}
            aria-label={soundOn ? 'Mute chimes' : 'Enable chimes'}
            title={soundOn ? 'Mute chimes' : 'Enable chimes'}
            className="glass-pill flex h-9 w-9 items-center justify-center rounded-full text-white/75 transition hover:border-white/30 hover:text-white cursor-pointer"
          >
            {soundOn ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 opacity-60" />
            )}
          </button>

          <button
            onClick={() => focusConstellation('all')}
            aria-label="Reset sky view"
            title="Reset full sky view"
            className="glass-pill flex h-9 w-9 items-center justify-center rounded-full text-white/75 transition hover:border-white/30 hover:text-white cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Subtle discovery whisper kept gently under top-left */}
      {!hasInteracted && !selectedStar && (
        <div className="pointer-events-none fixed left-3 top-[62px] z-10 hidden sm:left-5 sm:top-[74px] md:block">
          <div className="animate-fade-up text-[11px] tracking-wide text-[#e8effc]/68 drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]">
            ✦ Click any star · drag snow to roll & stack a snowman
          </div>
        </div>
      )}

      {/* Compact top-anchored constellation filter dock so 100% of the bottom snowbank stays open to play! */}
      <nav
        aria-label="Constellation filters"
        className="pointer-events-none fixed inset-x-0 top-[56px] z-10 flex justify-center px-3 lg:top-[18px]"
      >
        <div className="pointer-events-auto no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-white/12 bg-[#071024]/60 p-1 backdrop-blur-lg shadow-[0_10px_32px_rgba(0,0,0,0.42)]">
          <button
            onClick={() => focusConstellation('all')}
            className={`shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-medium transition cursor-pointer ${
              activeFilter === 'all'
                ? 'bg-white/16 text-[#fff9ec] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                : 'text-white/62 hover:bg-white/8 hover:text-white'
            }`}
          >
            Full Sky
          </button>

          {dockConstellations.map((c) => {
            const count = STARS.filter((s) => s.constellationId === c.id).length;
            const active = activeFilter === c.id;
            return (
              <button
                key={c.id}
                onClick={() => focusConstellation(c.id)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-medium transition cursor-pointer"
                style={{
                  borderColor: active ? c.badgeBorder : 'transparent',
                  backgroundColor: active ? c.badgeBg : 'transparent',
                  color: active ? c.color : 'rgba(232,238,250,0.68)',
                }}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: c.color,
                    boxShadow: active ? `0 0 8px ${c.glow}` : 'none',
                  }}
                />
                <span>{c.shortName}</span>
                <span className="tabular-nums text-[10.5px] opacity-60">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Side-docked (desktop) / Bottom-sheet (mobile) Star Keepsake Card */}
      {selectedStar && (
        <StarModal
          star={selectedStar}
          isCompleted={completedIds.has(selectedStar.id)}
          completedIds={completedIds}
          doneDate={doneDates[selectedStar.id]}
          note={notesById[selectedStar.id] ?? ''}
          tourPlaying={tourPlaying}
          tourTick={tourTick}
          onSaveNote={handleSaveNote}
          onClose={handleCloseModal}
          onNext={() => handleStep(1)}
          onRandom={handleRandomStar}
          onJumpToStar={(s) => flyToStar(s, true)}
          onToggleTour={handleToggleTour}
          onToggleComplete={handleToggleComplete}
        />
      )}

      {/* Slide-over full lists drawer */}
      <ListsDrawer
        open={drawerOpen}
        completedIds={completedIds}
        selectedStarId={selectedStarId}
        onClose={() => setDrawerOpen(false)}
        onJumpToStar={(star) => {
          setDrawerOpen(false);
          flyToStar(star, true);
        }}
        onToggleComplete={handleToggleComplete}
      />
    </div>
  );
}
