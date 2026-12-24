import { useState } from 'react';
import {
  Check,
  Pause,
  PenLine,
  Play,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CONSTELLATION_BY_ID,
  STARS,
  type StarItem,
} from '../data/stars';

interface StarModalProps {
  star: StarItem;
  isCompleted: boolean;
  completedIds: Set<string>;
  doneDate?: string;
  note: string;
  tourPlaying: boolean;
  tourTick: number;
  onSaveNote: (starId: string, note: string) => void;
  onClose: () => void;
  onNext: () => void;
  onRandom: () => void;
  onJumpToStar: (star: StarItem) => void;
  onToggleTour: () => void;
  onToggleComplete: (starId: string) => void;
}

export function StarModal({
  star,
  isCompleted,
  completedIds,
  doneDate,
  note,
  tourPlaying,
  tourTick,
  onSaveNote,
  onClose,
  onNext,
  onRandom,
  onJumpToStar,
  onToggleTour,
  onToggleComplete,
}: StarModalProps) {
  const [editingNote, setEditingNote] = useState(false);
  const meta = CONSTELLATION_BY_ID[star.constellationId];
  const groupStars = STARS.filter((s) => s.constellationId === star.constellationId);
  const globalIndex = STARS.findIndex((s) => s.id === star.id) + 1;

  return (
    <>
      {/* Light tap-outside layer on mobile only so desktop stays crisp & unobstructed */}
      <div
        className="fixed inset-0 z-20 bg-[#02050d]/15 md:bg-transparent"
        onClick={onClose}
      />

      {/* Bulletproof flex-centered container: right-docked on desktop/landscape phone, bottom-docked on narrow */}
      <div className="pointer-events-none fixed inset-0 z-30 flex items-end justify-center px-3 pb-14 pt-12 sm:pb-20 sm:pt-20 md:items-center md:justify-end md:pr-7 lg:pr-12">
        <div
          key={star.id}
          role="dialog"
          aria-modal="true"
          aria-label={star.title}
          className="animate-card-enter pointer-events-auto relative w-full max-w-[390px] sm:max-w-[420px] md:w-[370px] lg:w-[420px]"
        >
          {/* Soft colored aura behind card */}
          <div
            className="pointer-events-none absolute -inset-3 rounded-[34px] opacity-38 blur-2xl transition-colors duration-500"
            style={{
              background: isCompleted
                ? 'radial-gradient(circle, rgba(255,220,120,0.42), transparent 72%)'
                : `radial-gradient(circle, ${meta.glow}, transparent 72%)`,
            }}
          />

          <div
            onClick={() => {
              if (!editingNote) onNext();
            }}
            title={editingNote ? undefined : 'Click to drift to the next star'}
            className={`glass-panel sky-scroll relative max-h-[calc(100dvh-100px)] overflow-y-auto overflow-x-hidden rounded-[24px] border p-4 sm:max-h-[calc(100dvh-152px)] sm:rounded-[26px] sm:p-6 transition-transform duration-200 ${
              editingNote ? '' : 'cursor-pointer active:scale-[0.988]'
            }`}
            style={{
              borderColor: isCompleted
                ? 'rgba(255, 224, 138, 0.52)'
                : meta.badgeBorder,
            }}
          >
          {/* One-shot glass shimmer sweep on star arrival */}
          <div
            className="animate-card-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2"
            style={{
              background:
                'linear-gradient(90deg, transparent, rgba(255,250,232,0.09), transparent)',
            }}
          />

          {/* Decorative corner glow */}
          <div
            className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full opacity-25 blur-2xl"
            style={{ backgroundColor: isCompleted ? '#ffd875' : meta.color }}
          />

          {/* Auto-play tour progress bar across top rim */}
          {tourPlaying && (
            <div className="absolute inset-x-0 top-0 h-[2.5px] overflow-hidden bg-white/8">
              <div
                key={`${star.id}-${tourTick}`}
                className="animate-tour-progress h-full"
                style={{
                  background: `linear-gradient(90deg, ${meta.color}, #fff4ce)`,
                }}
              />
            </div>
          )}

          {/* Top bar: Constellation pill + Tour toggle + Close */}
          <div className="relative flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium tracking-wide"
              style={{
                backgroundColor: meta.badgeBg,
                borderColor: meta.badgeBorder,
                color: meta.color,
              }}
            >
              <Sparkles className="h-3 w-3 shrink-0" />
              <span className="truncate max-w-[160px]">{meta.name}</span>
              <span className="opacity-45">·</span>
              <span className="tabular-nums opacity-85">
                {star.order}/{groupStars.length}
              </span>
            </span>

            <div
              className="flex items-center gap-1.5"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={onToggleTour}
                title={tourPlaying ? 'Pause auto-glide tour' : 'Auto-glide star to star'}
                className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition cursor-pointer ${
                  tourPlaying
                    ? 'border-[#ffe18c]/55 bg-[#ffd670]/20 text-[#fff0c4]'
                    : 'border-white/12 bg-white/5 text-white/70 hover:bg-white/12 hover:text-white'
                }`}
              >
                {tourPlaying ? (
                  <>
                    <Pause className="h-3 w-3" />
                    <span className="hidden sm:inline">Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3" />
                    <span className="hidden sm:inline">Tour</span>
                  </>
                )}
              </button>

              <button
                onClick={onClose}
                aria-label="Return to night sky"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/12 bg-white/5 text-white/70 transition hover:bg-white/15 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Centerpiece star emblem + Title */}
          <div className="relative mt-4 flex flex-col items-center text-center">
            <div className="relative mb-2 flex h-12 w-12 items-center justify-center sm:h-14 sm:w-14">
              <div
                className="absolute inset-0 rounded-full opacity-45 blur-lg"
                style={{ backgroundColor: isCompleted ? '#ffda78' : meta.color }}
              />
              <svg
                viewBox="0 0 64 64"
                className="animate-star-pulse relative h-11 w-11 drop-shadow-[0_0_14px_rgba(255,244,210,0.65)] sm:h-12 sm:w-12"
              >
                <path
                  d="M32 4 L37.5 26.5 L60 32 L37.5 37.5 L32 60 L26.5 37.5 L4 32 L26.5 26.5 Z"
                  fill={isCompleted ? '#ffe48f' : meta.color}
                />
                <path
                  d="M32 14 L34.8 29.2 L50 32 L34.8 34.8 L32 50 L29.2 34.8 L14 32 L29.2 29.2 Z"
                  fill="#ffffff"
                  opacity="0.92"
                />
              </svg>
            </div>

            <div className="mb-1 text-[10.5px] uppercase tracking-[0.2em] text-white/45">
              {meta.shapeLabel} · Star #{globalIndex} of {STARS.length}
            </div>

            <h2 className="font-display text-[29px] font-semibold leading-[1.1] tracking-tight text-[#fffaf0] sm:text-[34px]">
              {star.title}
            </h2>

            {star.notes.length > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
                {star.notes.map((n, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-display text-[14.5px] italic tracking-wide"
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.06)',
                      borderColor: meta.badgeBorder,
                      color: meta.color,
                    }}
                  >
                    <span className="text-[10px] opacity-80">✦</span>
                    {n}
                  </span>
                ))}
              </div>
            )}

            <p className="mt-3 max-w-[330px] text-[13px] leading-relaxed text-[#d7e2f5]/80">
              {star.whisper}
            </p>
          </div>

          {/* Clickable constellation star-dots scrubber */}
          <div
            className="relative mt-4 flex flex-wrap items-center justify-center gap-1.5 px-2"
            onClick={(e) => e.stopPropagation()}
          >
            {groupStars.map((gs) => {
              const active = gs.id === star.id;
              const done = completedIds.has(gs.id);
              return (
                <button
                  key={gs.id}
                  onClick={() => onJumpToStar(gs)}
                  title={gs.title}
                  aria-label={`Jump to ${gs.title}`}
                  className="h-2 rounded-full transition-all duration-300 cursor-pointer"
                  style={{
                    width: active ? '18px' : '7px',
                    backgroundColor: active
                      ? '#fffdf2'
                      : done
                        ? '#ffd978'
                        : 'rgba(255,255,255,0.22)',
                    boxShadow: active
                      ? `0 0 10px ${meta.color}`
                      : done
                        ? '0 0 6px rgba(255,216,120,0.6)'
                        : 'none',
                  }}
                />
              );
            })}
          </div>

          {/* Wish Done Together toggle + optional done date stamp */}
          <div
            className="relative mt-4 flex flex-col items-center gap-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => onToggleComplete(star.id)}
              className={`group inline-flex items-center gap-2 rounded-full border px-4.5 py-2 text-[12.5px] font-medium transition-all duration-300 cursor-pointer ${
                isCompleted
                  ? 'border-[#ffe18c]/65 bg-[#ffcf66]/20 text-[#fff3ca] shadow-[0_0_24px_rgba(255,212,110,0.28)]'
                  : 'border-white/18 bg-white/8 text-white/90 hover:border-white/35 hover:bg-white/14'
              }`}
            >
              <span
                className={`flex h-4 w-4 items-center justify-center rounded-full border transition-all ${
                  isCompleted
                    ? 'border-[#ffe48f] bg-[#ffd873] text-[#1a1304]'
                    : 'border-white/40 group-hover:border-white/80'
                }`}
              >
                {isCompleted && <Check className="h-2.5 w-2.5 stroke-[3]" />}
              </span>
              <span>{isCompleted ? 'Wish Done Together' : 'Mark as Done Together'}</span>
            </button>
            {isCompleted && doneDate && (
              <span className="text-[10.5px] tracking-wide text-[#ffe8ad]/70">
                Lit gold on {doneDate}
              </span>
            )}
          </div>

          {/* Personal keepsake note (saved in localStorage) */}
          <div
            className="relative mt-4"
            onClick={(e) => e.stopPropagation()}
          >
            {editingNote || note ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2">
                <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-[0.16em] text-white/40">
                  <span className="inline-flex items-center gap-1">
                    <PenLine className="h-2.5 w-2.5" />
                    Our note
                  </span>
                  {editingNote && (
                    <button
                      onClick={() => setEditingNote(false)}
                      className="text-[10.5px] normal-case tracking-normal text-[#ffe49c]/80 hover:text-[#ffe49c] cursor-pointer"
                    >
                      Done
                    </button>
                  )}
                </div>
                {editingNote ? (
                  <textarea
                    rows={2}
                    autoFocus
                    value={note}
                    onChange={(e) => onSaveNote(star.id, e.target.value)}
                    placeholder="Write a date idea, size reminder, or memory..."
                    className="w-full resize-none bg-transparent text-[12.5px] leading-relaxed text-[#f7f2e8] placeholder:text-white/30 outline-none"
                  />
                ) : (
                  <button
                    onClick={() => setEditingNote(true)}
                    className="w-full text-left text-[12.5px] italic leading-relaxed text-[#f7ebd2]/85 hover:text-white cursor-pointer"
                  >
                    “{note}”
                  </button>
                )}
              </div>
            ) : (
              <button
                onClick={() => setEditingNote(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-full border border-dashed border-white/14 py-1.5 text-[11.5px] text-white/48 transition hover:border-white/30 hover:text-white/80 cursor-pointer"
              >
                <PenLine className="h-3 w-3" />
                <span>Add a little note for this star</span>
              </button>
            )}
          </div>

          {/* Subtle click-to-advance footer (no Prev/Next clutter) */}
          <div className="relative mt-4 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
            <span className="text-[11.5px] tracking-wide text-white/48">
              {editingNote ? 'Tap Done to save your note' : 'Click card for next star ✦'}
            </span>

            <button
              onClick={(e) => {
                e.stopPropagation();
                onRandom();
              }}
              title="Jump to a random star"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11.5px] text-white/75 transition hover:border-white/25 hover:bg-white/12 hover:text-[#ffe49c] cursor-pointer"
            >
              <Shuffle className="h-3 w-3" />
              <span>Surprise</span>
            </button>
          </div>
          </div>
        </div>
      </div>
    </>
  );
}
