import { useEffect, useRef } from "react";

export interface ContextMenuItem {
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}

export interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onDismiss: () => void;
}

export function ContextMenu(props: ContextMenuProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function onAway(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) props.onDismiss();
    }
    function onEsc(e: KeyboardEvent) {
      if (e.key === "Escape") props.onDismiss();
    }
    document.addEventListener("mousedown", onAway);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onAway);
      document.removeEventListener("keydown", onEsc);
    };
  }, [props]);

  return (
    <div ref={ref} className="ctx-menu" style={{ left: props.x, top: props.y }}>
      {props.items.map((item, i) => (
        <button
          key={i}
          className={item.danger ? "danger" : ""}
          disabled={item.disabled}
          onClick={() => {
            if (item.disabled) return;
            item.onClick();
            props.onDismiss();
          }}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
