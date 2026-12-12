import { useEffect, useMemo, useRef, useState } from "react";
import { Art } from "./art.tsx";
import { Card } from "./card.tsx";
import { filterItems, type Sort } from "./filter.ts";
import { tabsOf } from "./groups.ts";
import { Icon } from "./icons.tsx";
import type { Text } from "./text.ts";
import type { CategoryTile, Item, Line } from "./types.ts";
import css from "./store.module.css";

const PAGE = 24;
const covers: Record<string, string> = {
  Fashion: "men sneakers",
  Beauty: "lipstick",
  Home: "electric kettle",
  Tech: "smartwatch",
  Daily: "instant coffee",
  More: "laptop backpack",
};

function center(button: HTMLButtonElement) {
  button.scrollIntoView({ block: "nearest", inline: "center" });
}

interface Props {
  text: Text;
  items: Item[];
  categories: CategoryTile[];
  cart: Line[];
  busy: boolean;
  onAdd: (p: Item) => void;
  onAsk: (message?: string) => void;
}

export function Store({ text, items, categories, cart, busy, onAdd, onAsk }: Props) {
  const tabs = useMemo(
    () => tabsOf(categories).map((tab) => ({
      ...tab,
      cover: items.find((item) => item.type === covers[tab.name]),
    })),
    [categories, items],
  );
  const grid = useRef<HTMLDivElement>(null);
  const nextRow = useRef<number | null>(null);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState(-1);
  const [category, setCategory] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>("relevance");
  const [more, setMore] = useState({ key: "", count: PAGE });

  const found = useMemo(() => {
    const allowed = category ? [category] : tab >= 0 ? tabs[tab].items.map((c) => c.name) : null;
    return filterItems(items, query, allowed, sort);
  }, [items, tabs, query, tab, category, sort]);
  const key = `${query}|${tab}|${category}|${sort}`;
  const count = more.key === key ? more.count : PAGE;

  useEffect(() => {
    if (nextRow.current === null) return;
    const first = grid.current?.children[nextRow.current];
    nextRow.current = null;
    first?.querySelector("button")?.focus({ preventScroll: true });
    first?.scrollIntoView({ block: "start" });
  }, [count]);

  function pickTab(i: number, button: HTMLButtonElement) {
    setTab(i);
    setCategory(null);
    center(button);
  }

  function showMore() {
    nextRow.current = count;
    setMore({ key, count: count + PAGE });
  }

  return (
    <div className={css.store}>
      <form className={css.search} role="search" onSubmit={(e) => e.preventDefault()}>
        <Icon name="search" size={20} />
        <input
          type="search"
          className={css.input}
          value={query}
          onChange={(e) => setQuery(e.target.value.slice(0, 80))}
          placeholder={text.search}
          aria-label={text.search}
          enterKeyHint="search"
        />
        {query ? (
          <button type="button" className={css.clear} onClick={() => setQuery("")} aria-label={text.clear}>
            <Icon name="close" size={18} />
          </button>
        ) : null}
      </form>

      <div className={css.tabs} role="group" aria-label="Departments">
        <button type="button" className={css.tab} aria-pressed={tab < 0} onClick={(e) => pickTab(-1, e.currentTarget)}>
          <span className={css.cover}><Icon name="grid" size={25} /></span>
          {text.all}
        </button>
        {tabs.map((t, i) => (
          <button key={t.name} type="button" className={css.tab} aria-pressed={tab === i} onClick={(e) => pickTab(i, e.currentTarget)}>
            <span className={css.cover}>
              <Art id={t.cover?.id} category={t.cover?.category ?? t.items[0].name} size={26} />
            </span>
            {t.name}
          </button>
        ))}
      </div>

      {tab >= 0 ? (
        <div key={tab} className={css.chips} role="group" aria-label="Categories">
          <button type="button" className={css.chip} aria-pressed={!category} onClick={(e) => pickTab(tab, e.currentTarget)}>
            {text.all}
          </button>
          {tabs[tab].items.map((c) => (
            <button
              key={c.name}
              type="button"
              className={css.chip}
              aria-pressed={category === c.name}
              onClick={(e) => {
                setCategory(c.name);
                center(e.currentTarget);
              }}
            >
              {c.name}
            </button>
          ))}
        </div>
      ) : null}

      <div className={css.toolbar}>
        <div>
          <h1 className={css.heading}>{query ? text.results : tabs[tab]?.name ?? text.discover}</h1>
          <span className={css.count} aria-live="polite">{text.count(found.length)}</span>
        </div>
        <label className={css.sort}>
          <Icon name="sort" size={16} />
          <span aria-hidden="true">{text.sort[sort]}</span>
          <select aria-label={text.sortBy} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            {(Object.keys(text.sort) as Sort[]).map((s) => (
              <option key={s} value={s}>
                {text.sort[s]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {found.length ? (
        <div ref={grid} className={css.grid}>
          {found.slice(0, count).map((p) => (
            <Card key={p.id} product={p} inCart={cart.find((l) => l.id === p.id)?.quantity ?? 0} busy={busy} onAdd={onAdd} />
          ))}
        </div>
      ) : (
        <div className={css.empty}>
          <Icon name="search" size={30} />
          <p>{text.noResults}</p>
          {query ? (
            <button type="button" className={css.askBtn} onClick={() => onAsk(text.findMe(query))}>
              {text.askAiLong}
            </button>
          ) : null}
        </div>
      )}

      {found.length > count ? (
        <button type="button" className={css.more} onClick={showMore}>
          {text.showMore}
          <Icon name="down" size={18} />
        </button>
      ) : null}
    </div>
  );
}
