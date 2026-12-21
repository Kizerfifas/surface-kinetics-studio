import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Accessible help popover: hover, click toggle, keyboard focus; portaled to avoid overflow clipping.
 */
export default function HelpPopover({ tip, className = 'field-help-icon' }) {
  const btnRef = useRef(null);
  const popRef = useRef(null);
  const tipId = useId();
  const [pinned, setPinned] = useState(false);
  const [hover, setHover] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  const visible = Boolean(tip) && (pinned || hover || focusWithin);

  const updatePosition = useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const maxW = 320;
    const left = Math.max(8, Math.min(r.left, window.innerWidth - maxW - 8));
    setPos({ top: r.bottom + 6, left });
  }, []);

  useEffect(() => {
    if (!visible) return;
    updatePosition();
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [visible, updatePosition]);

  useEffect(() => {
    if (!pinned) return;
    const onDoc = (e) => {
      const t = e.target;
      if (btnRef.current?.contains(t) || popRef.current?.contains(t)) return;
      setPinned(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setPinned(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [pinned]);

  if (!tip) return null;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={className}
        aria-label="Подсказка по полю"
        aria-expanded={visible}
        aria-describedby={visible ? tipId : undefined}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setPinned((v) => !v);
        }}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onFocus={() => setFocusWithin(true)}
        onBlur={(e) => {
          const next = e.relatedTarget;
          if (next && (btnRef.current?.contains(next) || popRef.current?.contains(next))) return;
          setFocusWithin(false);
        }}
      >
        ℹ
      </button>
      {visible &&
        createPortal(
          <div
            ref={popRef}
            id={tipId}
            role="tooltip"
            className="field-help-popover"
            style={{ top: pos.top, left: pos.left }}
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
          >
            {tip}
          </div>,
          document.body,
        )}
    </>
  );
}