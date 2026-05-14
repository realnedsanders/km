import { useEffect, useRef, useState } from "react";

const PRESETS = [
  "#e06c75",
  "#d19a66",
  "#e5c07b",
  "#98c379",
  "#56b6c2",
  "#61afef",
  "#c678dd",
  "#888888",
  "#3a3f4b",
  "#e6e6e6",
];

export interface ColorPickerPopoverProps {
  anchorRect: DOMRect;
  current: string;
  onPick: (color: string) => void;
  onClose: () => void;
}

const POPOVER_WIDTH = 232;
const POPOVER_HEIGHT = 180;

export function ColorPickerPopover(props: ColorPickerPopoverProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [custom, setCustom] = useState<string>(props.current);

  useEffect(() => {
    function onAway(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) props.onClose();
    }
    function onEsc(e: KeyboardEvent) {
      if (e.key === "Escape") props.onClose();
    }
    document.addEventListener("mousedown", onAway);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onAway);
      document.removeEventListener("keydown", onEsc);
    };
  }, [props]);

  const top = Math.min(
    Math.max(8, props.anchorRect.bottom + 6),
    window.innerHeight - POPOVER_HEIGHT - 8,
  );
  const left = Math.min(Math.max(8, props.anchorRect.left), window.innerWidth - POPOVER_WIDTH - 8);

  function pick(color: string): void {
    props.onPick(color);
  }

  return (
    <div ref={ref} className="color-popover" style={{ top, left, width: POPOVER_WIDTH }}>
      <div className="color-popover-head">Color</div>
      <div className="color-grid">
        {PRESETS.map((c) => (
          <button
            key={c}
            className={`color-swatch${c.toLowerCase() === props.current.toLowerCase() ? " active" : ""}`}
            style={{ background: c }}
            onClick={() => pick(c)}
            title={c}
            aria-label={`Color ${c}`}
          />
        ))}
      </div>
      <label className="color-custom">
        <span>custom</span>
        <input
          type="color"
          value={custom}
          onChange={(e) => {
            setCustom(e.target.value);
            pick(e.target.value);
          }}
        />
        <code>{custom.toUpperCase()}</code>
      </label>
      <div className="color-popover-actions">
        <button onClick={props.onClose}>done</button>
      </div>
    </div>
  );
}
