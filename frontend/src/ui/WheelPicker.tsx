import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import clsx from "clsx";

interface ColumnConfig<T> {
  /** Label rendered at the top of the wheel (usually a unit or a label). */
  label?: string;
  values: readonly T[];
  unit?: string;
  initialValue?: T;
}

interface WheelColumnProps<T> extends ColumnConfig<T> {
  selected: T;
  onSelect: (value: T) => void;
  ariaLabel: string;
  /** Override the picker viewport width for responsive multi-column layouts. */
  viewportClassName?: string;
  valueClassName?: string;
  displayValue?: (value: T) => string;
  disabled?: boolean;
}

/**
 * A single iOS-style scroll column for weight / height / date / time pickers.
 * Fig: centred value fs27 (gradient/fade for adjacent rows).
 */
export function WheelColumn<T extends string | number>({
  values: options,
  selected,
  onSelect,
  unit,
  label,
  ariaLabel,
  viewportClassName,
  valueClassName,
  displayValue,
  disabled = false,
}: WheelColumnProps<T>) {
  const id = useId();
  const values = useMemo(() => {
    if (options.includes(selected) || typeof selected !== "number") return options;

    return [...options, selected].sort((a, b) => (Number(a) - Number(b)) * (Number(options[0]) > Number(options.at(-1)) ? -1 : 1));
  }, [options, selected]);
  const selectedIndex = Math.max(
    0,
    values.findIndex((v) => String(v) === String(selected)),
  );
  const clampedIndex = selectedIndex === -1 ? 0 : selectedIndex;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [windowStart, setWindowStart] = useState(0);
  const startY = useRef(0);
  const startOffset = useRef(0);
  const pointerDownIndex = useRef<number | null>(null);
  const pointerMoved = useRef(false);

  const rowHeight = 44;
  const visibleRows = 7;
  const maxWindowStart = Math.max(0, values.length - visibleRows);

  const updateWindow = (scrollTop: number) => {
    const nextStart = Math.max(
      0,
      Math.min(maxWindowStart, Math.floor(scrollTop / rowHeight) - 1),
    );

    setWindowStart((current) => current === nextStart ? current : nextStart);
  };

  const scrollToIndex = useCallback(
    (index: number) => {
      const el = viewportRef.current;

      if (!el) return;
      const top = index * rowHeight;

      el.scrollTo({ top, behavior: "instant" });
      updateWindow(top);
    },
    [rowHeight],
  );

  useEffect(() => {
    scrollToIndex(clampedIndex);
  }, [clampedIndex, scrollToIndex]);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (disabled) return;
    setDragging(true);
    startY.current = e.clientY;
    startOffset.current = viewportRef.current?.scrollTop ?? 0;
    const option = (e.target as HTMLElement).closest<HTMLElement>("[data-wheel-index]");

    pointerDownIndex.current = option ? Number(option.dataset.wheelIndex) : null;
    pointerMoved.current = false;
    viewportRef.current?.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging || disabled) return;
    const el = viewportRef.current;

    if (!el) return;
    const delta = e.clientY - startY.current;

    if (Math.abs(delta) > 3) pointerMoved.current = true;
    if (!pointerMoved.current) return;
    el.scrollTop = startOffset.current - delta;
    updateWindow(el.scrollTop);
  };

  const handlePointerUp = () => {
    if (disabled) {
      setDragging(false);
      pointerDownIndex.current = null;

      return;
    }
    if (!dragging) return;
    setDragging(false);
    const el = viewportRef.current;

    if (!el) return;
    if (!pointerMoved.current && pointerDownIndex.current !== null) {
      const selected = pointerDownIndex.current;

      pointerDownIndex.current = null;
      onSelect(values[selected]);
      scrollToIndex(selected);

      return;
    }
    pointerDownIndex.current = null;
    const idx = Math.round(el.scrollTop / rowHeight);
    const idxClamped = Math.max(0, Math.min(values.length - 1, idx));

    if (idxClamped !== idx) {
      el.scrollTo({ top: idxClamped * rowHeight, behavior: "smooth" });
    }
    onSelect(values[idxClamped]);
  };

  const renderRow = (value: T, index: number) => {
    const distance = Math.abs(index - clampedIndex);
    const opacity =
      distance === 0 ? 1 : distance === 1 ? 0.35 : 0.12;
    const scale = distance === 0 ? 1 : 0.92;

    return (
      <div
        key={String(value)}
        aria-posinset={index + 1}
        aria-selected={distance === 0}
        aria-setsize={values.length}
        className="flex h-11 w-full min-w-0 cursor-pointer items-center justify-center"
        data-wheel-index={index}
        id={`${id}-${index}`}
        role="option"
        style={{ opacity, transform: `scale(${scale})`, transition: "opacity 0.15s ease, transform 0.15s ease" }}
      >
        <span
          className={clsx(
            "text-h3 text-on tabular-nums",
            "block max-w-full truncate",
            valueClassName,
            distance === 0 && "font-medium",
          )}
        >
          {displayValue ? displayValue(value) : value}
          {unit ? ` ${unit}` : ""}
        </span>
      </div>
    );
  };

  return (
    <div
      className="flex min-w-0 flex-1 flex-col items-center"
    >
      {label && (
        <span className="mb-2 text-caption text-muted">{label}</span>
      )}
      <div
        ref={viewportRef}
        aria-activedescendant={`${id}-${clampedIndex}`}
        aria-disabled={disabled}
        aria-label={ariaLabel}
        className={clsx("relative h-[132px] w-full select-none overflow-hidden rounded-input", disabled && "opacity-50", viewportClassName)}
        role="listbox"
        style={{ touchAction: "none" }}
        tabIndex={disabled ? -1 : 0}
        onKeyDown={(event) => {
          if (disabled) return;
          const next = event.key === "ArrowDown" ? clampedIndex + 1 : event.key === "ArrowUp" ? clampedIndex - 1 : event.key === "Home" ? 0 : event.key === "End" ? values.length - 1 : null;

          if (next === null) return;
          event.preventDefault();
          onSelect(values[Math.max(0, Math.min(values.length - 1, next))]);
        }}
        onPointerCancel={() => { setDragging(false); pointerDownIndex.current = null; }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <div aria-hidden="true" style={{ height: (windowStart + 1) * rowHeight }} />
        {(clampedIndex < windowStart || clampedIndex >= windowStart + visibleRows) && <div aria-selected className="sr-only" id={`${id}-${clampedIndex}`} role="option">{displayValue ? displayValue(values[clampedIndex]) : values[clampedIndex]}</div>}
        {values.slice(windowStart, windowStart + visibleRows).map((v, offset) =>
          renderRow(v, windowStart + offset),
        )}
        <div
          aria-hidden="true"
          style={{ height: (Math.max(0, values.length - windowStart - visibleRows) + 1) * rowHeight }}
        />
      </div>
      <details className="w-full text-center text-caption text-muted">
        <summary aria-disabled={disabled} className="min-h-11 cursor-pointer content-center rounded-input" tabIndex={disabled ? -1 : 0} onClick={(event) => { if (disabled) event.preventDefault(); }}>Ввести</summary>
        {typeof selected === "number" ? (
          <input
            key={String(selected)}
            aria-label={`${ariaLabel}: ввести число`}
            className="min-h-12 w-full min-w-0 rounded-input bg-field px-2 text-center text-body text-on"
            defaultValue={selected}
            disabled={disabled}
            inputMode="decimal"
            max={Math.max(...values.map(Number))}
            min={Math.min(...values.map(Number))}
            type="number"
            onBlur={(event) => {
              const value = values.find((value) => Number(value) === Number(event.target.value));

              if (value !== undefined) onSelect(value);
              else event.target.value = String(selected);
            }}
          />
        ) : (
          <select aria-label={`${ariaLabel}: выбрать значение`} className="min-h-12 w-full min-w-0 rounded-input bg-field px-1 text-bodySm text-on" disabled={disabled} value={String(selected)} onChange={(event) => {
            const value = values.find((value) => String(value) === event.target.value);

            if (value !== undefined) onSelect(value);
          }}>
            {values.map((value) => <option key={String(value)} value={String(value)}>{String(value)}</option>)}
          </select>
        )}
      </details>
    </div>
  );
}
