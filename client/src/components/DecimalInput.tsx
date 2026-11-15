import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react';

const format = (v: number | null | undefined) => (v ? String(v).replace('.', ',') : '');

// A text input with the decimal keypad that accepts "57,5" as well as
// "57.5". <input type="number"> can't do this on iOS with a Finnish
// keyboard: it reports a comma value as invalid (""), so decimals were
// impossible to enter. Keeps the raw text while focused so in-between
// states like "57," survive re-renders; 0/empty shows as blank.
export function DecimalInput({
  value,
  onValueChange,
  integer,
  ...rest
}: {
  value: number | null | undefined;
  onValueChange: (value: number) => void;
  integer?: boolean;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'inputMode'>) {
  const [draft, setDraft] = useState(() => format(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(format(value));
  }, [value]);

  return (
    <input
      {...rest}
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      autoComplete="off"
      value={draft}
      onFocus={(e) => {
        focused.current = true;
        rest.onFocus?.(e);
      }}
      onBlur={(e) => {
        focused.current = false;
        setDraft(format(value));
        rest.onBlur?.(e);
      }}
      onChange={(e) => {
        const text = e.target.value.trim();
        if (!(integer ? /^\d*$/ : /^\d*([.,]\d*)?$/).test(text)) return;
        setDraft(text);
        const n = text === '' ? 0 : Number(text.replace(',', '.'));
        if (Number.isFinite(n)) onValueChange(n);
      }}
    />
  );
}
