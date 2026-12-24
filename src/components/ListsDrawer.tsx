import { useMemo, useState } from 'react';
import { Check, Search, Sparkles, X } from 'lucide-react';
import {
  CONSTELLATIONS,
  STARS,
  type ConstellationId,
  type StarItem,
} from '../data/stars';

interface ListsDrawerProps {
  open: boolean;
  completedIds: Set<string>;
  selectedStarId: string | null;
  onClose: () => void;
  onJumpToStar: (star: StarItem) => void;
  onToggleComplete: (starId: string) => void;
}

export function ListsDrawer({
  open,
  completedIds,
  selectedStarId,
  onClose,
  onJumpToStar,
  onToggleComplete,
}: ListsDrawerProps) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<ConstellationId | 'all'>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return STARS.filter((s) => {
      if (tab !== 'all' && s.constellationId !== tab) return false;
      if (!q) return true;
      return (
        s.rawText.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.notes.some((n) => n.toLowerCase().includes(q))
      );
    });
  }, [query, tab]);

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-30 bg-black/35 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <aside
        className="animate-drawer-in glass-panel fixed right-0 top-0 z-40 flex h-full w-full max-w-[390px] flex-col border-l border-white/14"
        aria-label="All 5 Christmas sky lists"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#fff9ec]">
              Our Star Lists
            </h2>
            <p className="text-[11.5px] text-white/55">
              {completedIds.size} of {STARS.length} wishes lit gold together
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close lists"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/12 bg-white/6 text-white/75 hover:bg-white/15 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search */}
        <div className="px-5 pt-3.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any star or wish..."
              className="w-full rounded-full border border-white/12 bg-white/6 py-2 pl-9 pr-4 text-[12.5px] text-white placeholder:text-white/35 outline-none transition focus:border-[#ffd98e]/45 focus:bg-white/10"
            />
          </div>
        </div>

        {/* Tabs — wrapped cleanly so every list pill is visible with zero clipping */}
        <div className="flex flex-wrap gap-1.5 px-5 py-3">
          <button
            onClick={() => setTab('all')}
            className={`shrink-0 rounded-full border px-3 py-1 text-[11.5px] font-medium transition cursor-pointer ${
              tab === 'all'
                ? 'border-[#ffd98e]/50 bg-[#ffd98e]/16 text-[#fff0c4]'
                : 'border-white/10 bg-white/5 text-white/65 hover:text-white'
            }`}
          >
            All ({STARS.length})
          </button>
          {CONSTELLATIONS.map((c) => {
            const count = STARS.filter((s) => s.constellationId === c.id).length;
            const active = tab === c.id;
            return (
              <button
                key={c.id}
                onClick={() => setTab(c.id)}
                className="shrink-0 rounded-full border px-3 py-1 text-[11.5px] font-medium transition cursor-pointer"
                style={{
                  borderColor: active ? c.badgeBorder : 'rgba(255,255,255,0.1)',
                  backgroundColor: active ? c.badgeBg : 'rgba(255,255,255,0.04)',
                  color: active ? c.color : 'rgba(255,255,255,0.65)',
                }}
              >
                {c.shortName} ({count})
              </button>
            );
          })}
        </div>

        {/* List content */}
        <div className="sky-scroll flex-1 overflow-y-auto px-4 pb-6">
          {filtered.length === 0 ? (
            <div className="mt-12 text-center text-[13px] text-white/45">
              No stars matched “{query}”.
            </div>
          ) : (
            CONSTELLATIONS.filter((c) => tab === 'all' || tab === c.id).map((c) => {
              const items = filtered.filter((s) => s.constellationId === c.id);
              if (items.length === 0) return null;
              const doneInGroup = STARS.filter(
                (s) => s.constellationId === c.id && completedIds.has(s.id)
              ).length;
              const totalInGroup = STARS.filter(
                (s) => s.constellationId === c.id
              ).length;

              return (
                <div key={c.id} className="mb-5">
                  <div className="mb-2 flex items-center justify-between px-1.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{
                          backgroundColor: c.color,
                          boxShadow: `0 0 10px ${c.glow}`,
                        }}
                      />
                      <span
                        className="font-display text-lg font-semibold tracking-wide"
                        style={{ color: c.color }}
                      >
                        {c.name}
                      </span>
                    </div>
                    <span className="text-[11px] tabular-nums text-white/45">
                      {doneInGroup}/{totalInGroup}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {items.map((star) => {
                      const done = completedIds.has(star.id);
                      const isSel = selectedStarId === star.id;
                      return (
                        <div
                          key={star.id}
                          className={`group flex items-start gap-2.5 rounded-2xl border px-3 py-2.5 transition ${
                            isSel
                              ? 'border-white/30 bg-white/12'
                              : 'border-white/7 bg-white/[0.03] hover:border-white/18 hover:bg-white/[0.07]'
                          }`}
                        >
                          <button
                            onClick={() => onToggleComplete(star.id)}
                            aria-label={
                              done ? `Unmark ${star.title}` : `Mark ${star.title} done`
                            }
                            className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition cursor-pointer ${
                              done
                                ? 'border-[#ffe48f] bg-[#ffd873] text-[#1a1304]'
                                : 'border-white/30 hover:border-white/70'
                            }`}
                          >
                            {done && <Check className="h-3 w-3 stroke-[3]" />}
                          </button>

                          <button
                            onClick={() => onJumpToStar(star)}
                            className="flex-1 text-left cursor-pointer"
                          >
                            <div
                              className={`text-[13px] leading-snug ${
                                done ? 'text-[#ffeec0] line-through opacity-80' : 'text-white/90'
                              }`}
                            >
                              {star.title}
                            </div>
                            {star.notes.length > 0 && (
                              <div className="mt-0.5 flex flex-wrap gap-1">
                                {star.notes.map((n, i) => (
                                  <span
                                    key={i}
                                    className="font-display text-[13px] italic opacity-75"
                                    style={{ color: c.color }}
                                  >
                                    ✦ {n}
                                  </span>
                                ))}
                              </div>
                            )}
                          </button>

                          <button
                            onClick={() => onJumpToStar(star)}
                            title="Fly to this star"
                            className="mt-0.5 shrink-0 rounded-full p-1 text-white/30 opacity-60 transition group-hover:text-[#ffe49c] group-hover:opacity-100 cursor-pointer"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </>
  );
}
