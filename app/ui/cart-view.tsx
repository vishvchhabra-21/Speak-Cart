import { Art } from "./art.tsx";
import { cartTotal, MAX_QTY } from "./cart.ts";
import { rupees } from "./format.ts";
import { Icon } from "./icons.tsx";
import type { Line } from "./types.ts";
import css from "./cart-view.module.css";

interface Props {
  cart: Line[];
  busy: boolean;
  onQty: (id: number, quantity: number) => void;
}

export function CartView({ cart, busy, onQty }: Props) {
  if (!cart.length) {
    return (
      <div className={css.empty}>
        <span className={css.emptyIcon}>
          <Icon name="cart" size={28} />
        </span>
        <p>Your cart is empty.</p>
        <p className={css.mute}>Ask SpeakCart for something, or tap Add on a product.</p>
      </div>
    );
  }

  return (
    <div className={css.root}>
      {busy ? <p className={css.note}>SpeakCart is working. Cart edits are paused for a moment.</p> : null}
      <ul className={css.list}>
        {cart.map((line) => (
          <li key={line.id} className={css.line}>
            <span className={css.thumb}>
              <Art category={line.category} id={line.id} size={28} />
            </span>
            <div className={css.info}>
              <p className={css.name}>{line.name}</p>
              <p className={css.mute}>{rupees(line.price_inr)} each</p>
            </div>
            <div className={css.row}>
              <div className={css.stepper} role="group" aria-label={`Quantity of ${line.name}`}>
                <button type="button" onClick={() => onQty(line.id, line.quantity - 1)} disabled={busy} aria-label="One less">
                  <Icon name="minus" size={18} />
                </button>
                <span aria-live="polite">{line.quantity}</span>
                <button
                  type="button"
                  onClick={() => onQty(line.id, line.quantity + 1)}
                  disabled={busy || line.quantity >= MAX_QTY}
                  aria-label="One more"
                >
                  <Icon name="plus" size={18} />
                </button>
              </div>
              <button type="button" className={css.remove} onClick={() => onQty(line.id, 0)} disabled={busy} aria-label={`Remove ${line.name}`}>
                <Icon name="trash" size={18} />
              </button>
              <span className={css.lineTotal}>{rupees(Math.round(line.price_inr * line.quantity * 100) / 100)}</span>
            </div>
          </li>
        ))}
      </ul>
      <div className={css.total}>
        <span>Total</span>
        <strong>{rupees(cartTotal(cart))}</strong>
      </div>
      <p className={css.demo}>Demo only. Checkout isn't available in this project.</p>
    </div>
  );
}
