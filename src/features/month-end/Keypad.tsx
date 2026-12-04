import { useRef } from 'react';
import { BackspaceIcon } from '../../components/icons';
import { pressKey } from '../../domain/keypad';
import s from './MonthEnd.module.css';

const HOLD_TO_CLEAR_MS = 500;

// From Xpence: operator column on the left, digits in phone order (1-2-3 on top), comma, 0, backspace.
const ROWS: readonly (readonly [string, string, string?])[] = [
  ['÷', '/', 'Divide'], ['1', '1'], ['2', '2'], ['3', '3'],
  ['×', '*', 'Multiply'], ['4', '4'], ['5', '5'], ['6', '6'],
  ['−', '-', 'Minus'], ['7', '7'], ['8', '8'], ['9', '9'],
  ['+', '+', 'Plus'], [',', ',', 'Decimal comma'], ['0', '0'],
];

/** On-screen keypad (Xpence v2, restyled per design 02). Hold backspace to clear. */
export function Keypad({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const holdTimer = useRef<number | null>(null);
  const cleared = useRef(false);
  const latest = useRef(value);
  latest.current = value;
  const press = (key: string) => onChange(pressKey(latest.current, key));
  const endHold = () => {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };
  return (
    <div className={s.keys} role="group" aria-label="Amount keypad">
      {ROWS.map(([label, key, aria]) => (
        <button key={key} type="button" className={`${s.key} ${'+-*/'.includes(key) ? s.keyOp : ''}`} aria-label={aria} onClick={() => press(key)}>
          {label}
        </button>
      ))}
      <button
        type="button"
        className={s.key}
        aria-label="Backspace, hold to clear"
        onPointerDown={() => {
          cleared.current = false;
          holdTimer.current = window.setTimeout(() => {
            cleared.current = true;
            navigator.vibrate?.(20);
            onChange('');
          }, HOLD_TO_CLEAR_MS);
        }}
        onPointerUp={endHold}
        onPointerLeave={endHold}
        onPointerCancel={endHold}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (cleared.current) cleared.current = false;
          else press('backspace');
        }}
      >
        <BackspaceIcon />
      </button>
    </div>
  );
}
