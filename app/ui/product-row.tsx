import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./icons.tsx";
import type { Text } from "./text.ts";
import css from "./product-row.module.css";

interface Props {
  title: string;
  text: Text;
  children: ReactNode;
}

export function ProductRow({ title, text, children }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const [prev, setPrev] = useState(false);
  const [next, setNext] = useState(false);

  useEffect(() => {
    const el = track.current!;
    const sync = () => {
      setPrev(el.scrollLeft > 1);
      setNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    };
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    el.addEventListener("scroll", sync);
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", sync);
    };
  }, []);

  function move(direction: number) {
    const el = track.current!;
    const [first, second] = el.children;
    if (!second) return;
    const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    el.scrollBy({ left: direction * step });
  }

  return (
    <section className={css.section} aria-label={title}>
      <div className={css.head}>
        <h2>{title}</h2>
        {prev || next ? (
          <>
            <button type="button" disabled={!prev} aria-label={text.previous} onClick={() => move(-1)}>
              <Icon name="prev" size={17} />
            </button>
            <button type="button" disabled={!next} aria-label={text.next} onClick={() => move(1)}>
              <Icon name="next" size={17} />
            </button>
          </>
        ) : null}
      </div>
      <div ref={track} className={css.track}>{children}</div>
    </section>
  );
}
