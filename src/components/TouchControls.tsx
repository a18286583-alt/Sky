import React, { useRef, useState } from 'react';
import { TouchInputState } from '../engine/flightEngine';

interface TouchControlsProps {
  leftHanded: boolean;
  scale: number;
  onChange: (patch: Partial<TouchInputState>) => void;
  onFireMissile: () => void;
  onDeployFlare: () => void;
  onBarrelRoll: () => void;
  onLockTarget: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  leftHanded,
  scale,
  onChange,
  onFireMissile,
  onDeployFlare,
  onBarrelRoll,
  onLockTarget,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [abActive, setAbActive] = useState(false);
  const [brkActive, setBrkActive] = useState(false);
  const [gunActive, setGunActive] = useState(false);
  const [throttleVal, setThrottleVal] = useState(0.68);
  const activePointerId = useRef<number | null>(null);

  const radius = 42 * scale;

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > radius) {
      dx = (dx / dist) * radius;
      dy = (dy / dist) * radius;
    }
    setKnob({ x: dx, y: dy });
    onChange({ active: true, steerX: dx / radius, steerY: dy / radius });
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerId.current = e.pointerId;
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    activePointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onChange({ active: false, steerX: 0, steerY: 0 });
  };

  const stickNode = (
    <div className="flex items-end gap-2">
      <div
        ref={padRef}
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        className="relative touch-none rounded-full border-2 border-[#f7efe2]/28 bg-[#0e0c18]/48"
        style={{ width: radius * 2.15, height: radius * 2.15 }}
      >
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 h-11 w-11 rounded-full border-2 border-[#f2a84b]/90 bg-[#f2a84b]/35"
          style={{
            transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
          }}
        />
      </div>
      {/* Vertical Throttle */}
      <input
        type="range"
        min={0}
        max={1}
        step={0.02}
        value={throttleVal}
        onChange={(e) => {
          const v = Number(e.target.value);
          setThrottleVal(v);
          onChange({ throttle: v });
        }}
        aria-label="Throttle"
        className="h-24 w-6 cursor-pointer accent-[#5ad4a4]"
        style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
      />
    </div>
  );

  const actionsNode = (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex gap-1.5">
        <button
          type="button"
          onPointerDown={() => onLockTarget()}
          className="h-9 w-11 rounded-sm border border-[#f7efe2]/25 bg-[#0e0c18]/68 font-mono-hud text-[10px] font-semibold text-[#f7efe2]"
        >
          LCK
        </button>
        <button
          type="button"
          onPointerDown={() => onBarrelRoll()}
          className="h-9 w-11 rounded-sm border border-[#f7efe2]/25 bg-[#0e0c18]/68 font-mono-hud text-[10px] font-semibold text-[#f7efe2]"
        >
          RLL
        </button>
        <button
          type="button"
          onPointerDown={() => onDeployFlare()}
          className="h-9 w-11 rounded-sm border border-[#f2d06b]/45 bg-[#0e0c18]/68 font-mono-hud text-[10px] font-semibold text-[#f2d06b]"
        >
          FLR
        </button>
      </div>
      <div className="flex gap-1.5">
        <button
          type="button"
          onPointerDown={() => {
            setBrkActive(true);
            onChange({ airbrake: true });
          }}
          onPointerUp={() => {
            setBrkActive(false);
            onChange({ airbrake: false });
          }}
          onPointerCancel={() => {
            setBrkActive(false);
            onChange({ airbrake: false });
          }}
          className={`h-10 w-12 rounded-sm border font-mono-hud text-[10px] font-bold ${
            brkActive
              ? 'border-[#e8564a] bg-[#e8564a]/60 text-white'
              : 'border-[#f7efe2]/25 bg-[#0e0c18]/68 text-[#f7efe2]'
          }`}
        >
          BRK
        </button>
        <button
          type="button"
          onPointerDown={() => {
            setAbActive(true);
            onChange({ afterburner: true });
          }}
          onPointerUp={() => {
            setAbActive(false);
            onChange({ afterburner: false });
          }}
          onPointerCancel={() => {
            setAbActive(false);
            onChange({ afterburner: false });
          }}
          className={`h-10 w-12 rounded-sm border font-mono-hud text-[10px] font-bold ${
            abActive
              ? 'border-[#f2a84b] bg-[#f2a84b]/75 text-[#14101c]'
              : 'border-[#f2a84b]/50 bg-[#0e0c18]/68 text-[#f2a84b]'
          }`}
        >
          AB
        </button>
        <button
          type="button"
          onPointerDown={() => {
            setGunActive(true);
            onChange({ firingGun: true });
          }}
          onPointerUp={() => {
            setGunActive(false);
            onChange({ firingGun: false });
          }}
          onPointerCancel={() => {
            setGunActive(false);
            onChange({ firingGun: false });
          }}
          className={`h-12 w-14 rounded-sm border font-display text-xs font-bold ${
            gunActive
              ? 'border-[#f7efe2] bg-[#f7efe2]/85 text-[#14101c]'
              : 'border-[#f7efe2]/35 bg-[#0e0c18]/72 text-[#f7efe2]'
          }`}
        >
          GUN
        </button>
        <button
          type="button"
          onPointerDown={() => onFireMissile()}
          className="h-12 w-14 rounded-sm border border-[#e8564a] bg-[#e8564a]/78 font-display text-xs font-bold text-white active:scale-95"
        >
          MSL
        </button>
      </div>
    </div>
  );

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-[132px] z-20 flex items-end justify-between px-4 [@media(hover:hover)_and_(pointer:fine)_and_(min-height:540px)]:hidden ${
        leftHanded ? 'flex-row-reverse' : ''
      }`}
    >
      <div className="pointer-events-auto">{stickNode}</div>
      <div className="pointer-events-auto">{actionsNode}</div>
    </div>
  );
};
