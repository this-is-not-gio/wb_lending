'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';

export interface SearchHit {
  id: string;
  reference: string;
  applicantName: string;
  productName: string;
}

const MAX_RESULTS = 5;
const DEBOUNCE_MS = 250;

export function HeaderSearch() {
  const router = useRouter();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const [value, setValue] = React.useState('');
  const [hits, setHits] = React.useState<SearchHit[] | null>(null); // null = nothing to show yet
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(-1);
  const listId = React.useId();

  const query = value.trim();

  React.useEffect(() => {
    if (!query) {
      setHits(null);
      setOpen(false);
      setActive(-1);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as SearchHit[];
        if (controller.signal.aborted) return;
        setHits(body.slice(0, MAX_RESULTS));
        setActive(-1);
        setOpen(true);
      } catch {
        if (controller.signal.aborted) return;
        setHits([]);
        setOpen(true);
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort(); // drop outdated responses
    };
  }, [query]);

  React.useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const choose = (hit: SearchHit) => {
    setValue('');
    setHits(null);
    setOpen(false);
    setActive(-1);
    router.push(`/cases/${hit.id}`);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const count = hits?.length ?? 0;
    if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (hits && !open) setOpen(true);
      if (count) setActive((i) => (i + 1) % count);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (count) setActive((i) => (i <= 0 ? count - 1 : i - 1));
    } else if (e.key === 'Enter' && open && hits && active >= 0) {
      e.preventDefault();
      choose(hits[active]);
    }
  };

  const showPanel = open && hits !== null;

  return (
    <div ref={rootRef} className="relative hidden search:block">
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        role="combobox"
        aria-label="Search"
        aria-autocomplete="list"
        aria-expanded={showPanel}
        aria-controls={listId}
        aria-activedescendant={showPanel && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder="Search applications or references"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKeyDown}
        onFocus={() => hits && setOpen(true)}
        className="h-9 rounded-xl border border-hairline bg-background pl-9 text-sm shadow-none focus-visible:border-gold-500 focus-visible:ring-[3px] focus-visible:ring-ring/40"
      />
      <div
        id={listId}
        role="listbox"
        aria-label="Search results"
        hidden={!showPanel}
        className="absolute top-full right-0 left-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-hairline bg-white shadow-lg"
      >
        {showPanel && hits.length === 0 && <p className="px-3 py-3 text-sm text-muted-foreground">No matches</p>}
        {showPanel &&
          hits.map((hit, i) => (
            <div
              key={hit.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(hit)}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm ${i === active ? 'bg-background' : ''}`}
            >
              <span className="min-w-0">
                <span className="block truncate font-semibold text-ink-900">{hit.applicantName}</span>
                <span className="block truncate text-xs text-muted-foreground">{hit.productName}</span>
              </span>
              <span className="shrink-0 text-xs font-medium text-muted-foreground">{hit.reference}</span>
            </div>
          ))}
      </div>
    </div>
  );
}
