"use client";

import { useState } from "react";
import { groupOf, type Group } from "./groups.ts";
import { ART_PATHS } from "./icons.tsx";
import css from "./art.module.css";

const TINTS: Record<Group, [string, string]> = {
  clothes: ["#e4defb", "#f6e3ec"],
  shoes: ["#dce8f4", "#e8e2f8"],
  bags: ["#f3e2d9", "#efdcea"],
  travel: ["#d6ebef", "#dfe2f7"],
  accessories: ["#efe6d2", "#f3dde6"],
  tech: ["#dde3f7", "#d8ecf2"],
  appliances: ["#e1e7ee", "#e4def6"],
  kitchen: ["#f5e4d6", "#f1dfe6"],
  food: ["#e8efd9", "#f4e7d6"],
  beauty: ["#f6dde8", "#ead9f4"],
  care: ["#dcefe8", "#e2e3f6"],
  cleaning: ["#d9eef2", "#e6ecf9"],
  bedding: ["#e7e1f5", "#dfe9f3"],
  office: ["#f1ebd6", "#e3e3f5"],
  fitness: ["#dbeee3", "#dde6f6"],
  baby: ["#f7e3e1", "#e3e9f8"],
  pets: ["#efe4d8", "#e5ecdf"],
};

interface Props {
  category: string;
  id?: number;
  size?: number;
}

// Product photo from public/products/<id>.jpg, or a drawn tile for the category if there is no id or the photo fails.
export function Art({ category, id, size = 56 }: Props) {
  const [broken, setBroken] = useState<number | null>(null);

  if (id !== undefined && broken !== id) {
    return (
      <span className={`${css.art} ${css.photo}`} aria-hidden="true">
        <img src={`/products/${id}.jpg`} alt="" width={240} height={240} loading="lazy" decoding="async" onError={() => setBroken(id)} />
      </span>
    );
  }

  const [a, b] = TINTS[groupOf(category)];
  return (
    <span className={css.art} style={{ background: `linear-gradient(140deg, ${a}, ${b})` }} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#5b4a8a" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
        <path d={ART_PATHS[groupOf(category)]} />
      </svg>
    </span>
  );
}
