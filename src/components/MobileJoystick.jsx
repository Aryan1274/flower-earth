import { useRef, useState } from 'react';

const MAX_RADIUS = 42;

export default function MobileJoystick({ joystickRef }) {
  const baseRef = useRef(null);
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const updateFromPointer = (clientX, clientY) => {
    if (!baseRef.current) return;
    const rect = baseRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist > MAX_RADIUS) {
      dx = (dx / dist) * MAX_RADIUS;
      dy = (dy / dist) * MAX_RADIUS;
    }

    setKnobPos({ x: dx, y: dy });
    if (joystickRef?.current) {
      joystickRef.current.x = dx / MAX_RADIUS;
      joystickRef.current.y = -dy / MAX_RADIUS; // +y is forward
    }
  };

  const reset = () => {
    setActive(false);
    setKnobPos({ x: 0, y: 0 });
    if (joystickRef?.current) {
      joystickRef.current.x = 0;
      joystickRef.current.y = 0;
    }
  };

  return (
    <div
      ref={baseRef}
      onPointerDown={(e) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        setActive(true);
        updateFromPointer(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (!active) return;
        e.stopPropagation();
        updateFromPointer(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        reset();
      }}
      onPointerCancel={(e) => {
        e.stopPropagation();
        reset();
      }}
      className="fixed bottom-8 left-7 z-30 flex h-28 w-28 touch-none items-center justify-center rounded-full border border-white/20 bg-slate-950/45 backdrop-blur-md"
      aria-label="Movement joystick"
    >
      <div
        className="h-11 w-11 rounded-full border border-sky-200/50 bg-sky-300/35 shadow-[0_0_16px_rgba(86,200,255,0.35)] transition-transform duration-75"
        style={{
          transform: `translate(${knobPos.x}px, ${knobPos.y}px)`,
        }}
      />
    </div>
  );
}
