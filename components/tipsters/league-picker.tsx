'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, Plus, X } from 'lucide-react';

interface LeagueHit {
  name: string;
  slug: string;
  country?: string;
}

interface LeaguePickerProps {
  id?: string;
  /** Comma-separated league names, matching the stored `specialties` format. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  max?: number;
}

/**
 * League chips with type-ahead. A user can pick a known league (the name is
 * filled from the list) or add their own market text when nothing matches.
 */
export function LeaguePicker({
  id,
  value,
  onChange,
  disabled,
  max = 6,
}: LeaguePickerProps) {
  const selected = value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<LeagueHit[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/leagues/search?q=${encodeURIComponent(q)}`, {
          signal: ctrl.signal,
          cache: 'no-store',
        });
        const data = await res.json();
        setHits(Array.isArray(data?.leagues) ? (data.leagues as LeagueHit[]) : []);
        setOpen(true);
      } catch {
        /* keep the last list */
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  function add(name: string) {
    const clean = name.trim().replace(/,/g, ' ');
    if (!clean) return;
    const exists = selected.some((s) => s.toLowerCase() === clean.toLowerCase());
    if (!exists && selected.length < max) onChange([...selected, clean].join(', '));
    setQuery('');
    setHits([]);
    setOpen(false);
  }

  function remove(name: string) {
    onChange(selected.filter((s) => s !== name).join(', '));
  }

  const exact = hits.some((h) => h.name.toLowerCase() === query.trim().toLowerCase());
  const canAddCustom = query.trim().length >= 2 && !exact && selected.length < max;

  return (
    <div className="space-y-1.5">
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {selected.map((name) => (
            <span
              key={name}
              className="inline-flex items-center gap-1 rounded-full bg-primary/10 py-0.5 pl-2 pr-1 text-[11px] font-medium text-primary"
            >
              {name}
              <button
                type="button"
                onClick={() => remove(name)}
                disabled={disabled}
                aria-label={`Remove ${name}`}
                className="inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-primary/20 disabled:opacity-50"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative" ref={boxRef}>
        <input
          id={id}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => { if (hits.length) setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (hits.length > 0) add(hits[0].name);
              else if (canAddCustom) add(query);
            }
            if (e.key === 'Escape') setOpen(false);
          }}
          disabled={disabled || selected.length >= max}
          placeholder={
            selected.length >= max
              ? `Maximum ${max} chosen`
              : 'Start typing: Premier League, La Liga, KPL…'
          }
          autoComplete="off"
          className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs outline-none focus:ring-1 focus:ring-ring disabled:opacity-50"
        />
        {loading && (
          <Loader2 className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />
        )}

        {open && (hits.length > 0 || canAddCustom) && (
          <div className="absolute left-0 top-full z-50 mt-1 w-full overflow-hidden rounded-md border border-border bg-popover shadow-lg">
            {hits.map((hit) => (
              <button
                key={hit.slug}
                type="button"
                onClick={() => add(hit.name)}
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-muted"
              >
                <span className="min-w-0 flex-1 truncate font-medium text-foreground">{hit.name}</span>
                <span className="shrink-0 text-[10px] text-muted-foreground">{hit.country}</span>
                <Plus className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            ))}
            {canAddCustom && (
              <button
                type="button"
                onClick={() => add(query)}
                className="flex w-full items-center gap-2 border-t border-border px-2.5 py-1.5 text-left text-xs hover:bg-muted"
              >
                <Plus className="h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0 truncate">
                  Use <span className="font-semibold">“{query.trim()}”</span>
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
