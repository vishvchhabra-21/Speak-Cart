import { Art } from "./art.tsx";
import { rupees } from "./format.ts";
import { Icon } from "./icons.tsx";
import type { Item } from "./types.ts";
import css from "./card.module.css";

interface Props {
  product: Item;
  number?: number;
  inCart: number;
  busy: boolean;
  onAdd: (p: Item) => void;
}

export function Card({ product, number, inCart, busy, onAdd }: Props) {
  return (
    <article className={css.card} aria-label={`${number ? `Option ${number}: ` : ""}${product.name}, ${rupees(product.price_inr)}`}>
      <div className={css.art}>
        <Art category={product.category} id={product.id} />
        {number ? <span className={css.number}>{number}</span> : null}
        {inCart ? <span className={css.inCart}>{inCart} in cart</span> : null}
      </div>
      <h3 className={css.name} title={product.name}>
        {product.name}
      </h3>
      <div className={css.foot}>
        <span className={css.price}>{rupees(product.price_inr)}</span>
        <button
          type="button"
          className={css.add}
          onClick={() => onAdd(product)}
          disabled={busy}
          aria-label={`Add ${product.name} to cart${inCart ? `, ${inCart} already in cart` : ""}`}
        >
          <Icon name="plus" size={18} />
          <span>Add</span>
        </button>
      </div>
    </article>
  );
}

export function SkeletonCard() {
  return (
    <div className={`${css.card} ${css.skeleton}`} aria-hidden="true">
      <div className={css.art} />
      <span className={css.lineLong} />
      <span className={css.lineShort} />
    </div>
  );
}
