import React, { useEffect, useRef } from 'react';
import {
  Camera,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  ArrowDownToLine,
  Crosshair,
} from 'lucide-react';
import { HudSnapshot, WeaponType } from '../game/types';
import { sampleTerrainHeight } from '../game/worldGen';

interface CanvasHUDProps {
  hud: HudSnapshot;
  minimalHud: boolean;
  cockpitLayout: 'classic' | 'tactical' | 'minimal';
  muted: boolean;
  onCycleCamera: () => void;
  onCycleWeapon: () => void;
  onSelectWeapon: (w: WeaponType) => void;
  onBarrelRoll: () => void;
  onToggleGear: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onDeployFlare: () => void;
}

const WEAPON_SHORT: Record<WeaponType, string> = {
  gun: '20MM',
  guided_missile: 'AIM-120',
  heat_missile: 'AIM-9',
  agm: 'AGM-65',
  rockets: 'HYDRA',
  bomb: 'GBU-12',
};

const SELECTABLE_WEAPONS: WeaponType[] = [
  'guided_missile',
  'heat_missile',
  'agm',
  'rockets',
  'bomb',
];

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const CanvasHUD: React.FC<CanvasHUDProps> = ({
  hud,
  minimalHud,
  cockpitLayout,
  muted,
  onCycleCamera,
  onCycleWeapon,
  onSelectWeapon,
  onBarrelRoll,
  onToggleGear,
  onToggleMute,
  onPause,
  onDeployFlare,
}) => {
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isCockpit = hud.cameraMode === 'cockpit';
  const showFullCockpit = isCockpit && cockpitLayout !== 'minimal';

  // Render live terrain-sampled amber GMR / emerald tactical radar
  useEffect(() => {
    const canvas = radarCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) / 2 - 4;
    const rangeMeters = 1400;

    ctx.clearRect(0, 0, w, h);

    // Clip to circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    // Base radar tint
    ctx.fillStyle = isCockpit ? 'rgba(18, 12, 8, 0.94)' : 'rgba(14, 14, 24, 0.78)';
    ctx.fillRect(0, 0, w, h);

    // Sample deterministic terrain height grid around player (heading-up)
    const cosY = Math.cos(hud.yawRad);
    const sinY = Math.sin(hud.yawRad);
    const cell = isCockpit ? 4 : 5;
    const gridR = Math.ceil(r / cell);

    for (let gy = -gridR; gy <= gridR; gy++) {
      for (let gx = -gridR; gx <= gridR; gx++) {
        const px = gx * cell;
        const py = gy * cell;
        if (px * px + py * py > r * r) continue;

        const relX = (px / r) * rangeMeters;
        const relZ = (py / r) * rangeMeters; // forward is -py
        // Rotate local heading-up to world coords (inverse of emitHud)
        const wx = hud.worldX + relX * cosY + relZ * sinY;
        const wz = hud.worldZ + relX * sinY - relZ * cosY;
        const elev = sampleTerrainHeight(wx, wz);

        if (elev > 0) {
          const norm = Math.min(1, elev / 180);
          if (isCockpit) {
            const a = 0.22 + norm * 0.62;
            ctx.fillStyle = `rgba(242, 168, 75, ${a.toFixed(2)})`;
          } else {
            const a = 0.14 + norm * 0.42;
            ctx.fillStyle = `rgba(90, 212, 164, ${a.toFixed(2)})`;
          }
          ctx.fillRect(cx + px - cell * 0.5, cy + py - cell * 0.5, cell, cell);
        }
      }
    }

    // Range rings & crosshairs
    ctx.strokeStyle = isCockpit ? 'rgba(242, 168, 75, 0.28)' : 'rgba(247, 239, 226, 0.18)';
    ctx.lineWidth = 1;
    for (const f of [0.33, 0.66, 1]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * f, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
    ctx.stroke();

    // Sweeping scan line
    const sweep = ((hud.timeElapsedSec * 1.45) % (Math.PI * 2)) - Math.PI;
    ctx.strokeStyle = isCockpit ? 'rgba(255, 204, 120, 0.48)' : 'rgba(90, 212, 164, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweep) * r, cy + Math.sin(sweep) * r);
    ctx.stroke();

    // Waypoint diamond
    if (hud.waypoint) {
      const wx = cx + hud.waypoint.relX * (r - 6);
      const wy = cy + hud.waypoint.relZ * (r - 6);
      ctx.fillStyle = '#f2d06b';
      ctx.beginPath();
      ctx.moveTo(wx, wy - 5);
      ctx.lineTo(wx + 5, wy);
      ctx.lineTo(wx, wy + 5);
      ctx.lineTo(wx - 5, wy);
      ctx.closePath();
      ctx.fill();
    }

    // Enemy & friendly blips
    for (const b of hud.blips) {
      const bx = cx + b.relX * (r - 6);
      const by = cy + b.relZ * (r - 6);
      if (b.isFriendly) {
        ctx.fillStyle = '#5ad4a4';
        ctx.beginPath();
        ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.isGround) {
        ctx.fillStyle = b.locked ? '#fff5c0' : '#f29e4c';
        ctx.fillRect(bx - 3, by - 3, 6, 6);
      } else {
        ctx.fillStyle = b.locked ? '#fff5c0' : b.isBoss ? '#ff3f5e' : '#e8564a';
        ctx.beginPath();
        ctx.arc(bx, by, b.isBoss ? 4.5 : 3.2, 0, Math.PI * 2);
        ctx.fill();
        if (b.locked) {
          ctx.strokeStyle = '#fff5c0';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(bx - 5.5, by - 5.5, 11, 11);
        }
      }
    }

    // Own aircraft triangle
    ctx.fillStyle = '#f7efe2';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 5.5);
    ctx.lineTo(cx + 4, cy + 4);
    ctx.lineTo(cx, cy + 2);
    ctx.lineTo(cx - 4, cy + 4);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // Outer bezel
    ctx.strokeStyle = isCockpit ? 'rgba(242, 168, 75, 0.72)' : 'rgba(247, 239, 226, 0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }, [
    hud.worldX,
    hud.worldZ,
    hud.yawRad,
    hud.blips,
    hud.waypoint,
    hud.timeElapsedSec,
    isCockpit,
  ]);

  const weaponAmmoCount = (w: WeaponType): number => {
    if (w === 'rockets') return hud.rockets;
    if (w === 'bomb') return hud.bombs;
    return hud.missiles;
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const headingCard =
    hud.headingDeg < 23 || hud.headingDeg >= 338
      ? 'N'
      : hud.headingDeg < 68
        ? 'NE'
        : hud.headingDeg < 113
          ? 'E'
          : hud.headingDeg < 158
            ? 'SE'
            : hud.headingDeg < 203
              ? 'S'
              : hud.headingDeg < 248
                ? 'SW'
                : hud.headingDeg < 293
                  ? 'W'
                  : 'NW';

  const nowClock = new Date();
  const clockStr = `${String(nowClock.getHours()).padStart(2, '0')}:${String(nowClock.getMinutes()).padStart(2, '0')}:${String(nowClock.getSeconds()).padStart(2, '0')}`;

  // v4.3 Realistic pilot physiological & aerodynamic screen feedback
  const blackout = Math.max(0, Math.min(0.72, (hud.gLoad - 5.2) * 0.19));
  const redout = Math.max(0, Math.min(0.45, (-hud.gLoad - 0.8) * 0.24));
  const speedStreak = hud.afterburner
    ? Math.max(0.28, Math.min(0.85, (hud.mach - 0.35) * 1.1))
    : Math.max(0, Math.min(0.55, (hud.mach - 0.66) * 1.6));
  const lowHullPulse = hpPct < 30 ? (30 - hpPct) / 65 : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden select-none">
      {/* High-G Blackout tunnel vision / Negative-G Redout / Low-hull warning vignette */}
      {(blackout > 0.02 || redout > 0.02 || lowHullPulse > 0.02) && (
        <div
          className="absolute inset-0 transition-opacity duration-100"
          style={{
            background:
              redout > blackout
                ? `radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 32%, rgba(168,28,24,${redout.toFixed(2)}) 100%)`
                : lowHullPulse > blackout
                  ? `radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 40%, rgba(185,42,32,${lowHullPulse.toFixed(2)}) 100%)`
                  : `radial-gradient(circle at 50% 50%, rgba(6,6,10,0) ${Math.round(52 - blackout * 32)}%, rgba(4,4,8,${Math.min(0.9, blackout + 0.18).toFixed(2)}) 100%)`,
          }}
        />
      )}

      {/* Subtle transonic / afterburner peripheral speed streaks */}
      {speedStreak > 0.06 && (
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 1200 720"
          preserveAspectRatio="none"
          aria-hidden="true"
          style={{ opacity: speedStreak * 0.24 }}
        >
          {Array.from({ length: 16 }).map((_, i) => {
            const ang = (i / 16) * Math.PI * 2 + (hud.timeElapsedSec * 1.7 % 0.4);
            const r1 = 360 + ((i * 73) % 90);
            const r2 = 690;
            return (
              <line
                key={i}
                x1={600 + Math.cos(ang) * r1}
                y1={360 + Math.sin(ang) * (r1 * 0.62)}
                x2={600 + Math.cos(ang) * r2}
                y2={360 + Math.sin(ang) * (r2 * 0.62)}
                stroke={hud.afterburner ? '#ffdeaa' : '#e6f0ff'}
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            );
          })}
        </svg>
      )}

      {/* Cockpit canopy frame struts when in cockpit mode */}
      {isCockpit && (
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 1200 720"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {/* Canopy arch & diagonal struts */}
          <path
            d="M0 0 L1200 0 L1200 720 L1080 720 L1020 120 Q600 18 180 120 L120 720 L0 720 Z"
            fill="rgba(11, 10, 18, 0.78)"
            fillRule="evenodd"
          />
          <path
            d="M175 122 L28 520 M1025 122 L1172 520"
            stroke="#1a1722"
            strokeWidth="18"
          />
          <path
            d="M180 120 Q600 24 1020 120"
            fill="none"
            stroke="#2a2434"
            strokeWidth="10"
          />
          {/* Subtle HUD combiner glass frame */}
          <rect
            x="455"
            y="108"
            width="290"
            height="250"
            rx="10"
            fill="rgba(90, 212, 164, 0.035)"
            stroke="rgba(90, 212, 164, 0.25)"
            strokeWidth="2"
          />
        </svg>
      )}

      {/* Horizon-locked pitch ladder & Flight Path Marker (always crisp center, subtle) */}
      {!minimalHud && (
        <div
          className="absolute left-1/2 top-1/2 h-64 w-80 -translate-x-1/2 -translate-y-1/2 overflow-hidden"
          style={{ opacity: isCockpit ? 0.92 : 0.62 }}
        >
          <div
            className="relative h-full w-full"
            style={{
              transform: `rotate(${-hud.bankDeg * 0.85}deg) translateY(${Math.max(-90, Math.min(90, hud.pitchDeg * 2.2))}px)`,
            }}
          >
            {[-20, -10, 0, 10, 20].map((deg) => (
              <div
                key={deg}
                className="absolute left-1/2 flex -translate-x-1/2 items-center gap-3 font-mono-hud text-[9px] text-[#5ad4a4]"
                style={{ top: `${50 - deg * 2.6}%` }}
              >
                <span className="h-px w-8 bg-[#5ad4a4]/65" />
                {deg === 0 ? (
                  <span className="h-px w-14 bg-[#5ad4a4]/85" />
                ) : (
                  <span className="w-6 text-center">{Math.abs(deg)}</span>
                )}
                <span className="h-px w-8 bg-[#5ad4a4]/65" />
              </div>
            ))}
          </div>
          {/* Fixed bore sight cross */}
          <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <div className="relative h-5 w-5">
              <span className="absolute left-0 top-1/2 h-px w-1.5 -translate-y-1/2 bg-[#f2a84b]" />
              <span className="absolute right-0 top-1/2 h-px w-1.5 -translate-y-1/2 bg-[#f2a84b]" />
              <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#f2a84b]" />
            </div>
          </div>
        </div>
      )}

      {/* Projected Flight Path Marker */}
      {hud.fpmValid && !minimalHud && (
        <div
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${Math.max(5, Math.min(95, hud.fpmScreenX * 100))}%`,
            top: `${Math.max(5, Math.min(95, hud.fpmScreenY * 100))}%`,
          }}
        >
          <svg width="26" height="16" viewBox="0 0 26 16" aria-hidden="true">
            <circle cx="13" cy="9" r="4" fill="none" stroke="#5ad4a4" strokeWidth="1.5" />
            <line x1="2" y1="9" x2="9" y2="9" stroke="#5ad4a4" strokeWidth="1.5" />
            <line x1="17" y1="9" x2="24" y2="9" stroke="#5ad4a4" strokeWidth="1.5" />
            <line x1="13" y1="1" x2="13" y2="5" stroke="#5ad4a4" strokeWidth="1.5" />
          </svg>
        </div>
      )}

      {/* World-space target brackets & offscreen threat chevrons */}
      {hud.blips.map((b) => {
        const clampedX = Math.max(0.06, Math.min(0.94, b.screenX));
        const clampedY = Math.max(0.08, Math.min(0.92, b.screenY));
        const onScreen = b.inFront && b.screenX > 0.04 && b.screenX < 0.96 && b.screenY > 0.06 && b.screenY < 0.94;
        const color = b.isFriendly ? '#5ad4a4' : b.locked ? '#f2d06b' : b.isBoss ? '#ff3f5e' : '#e8564a';

        if (!onScreen) {
          if (b.isFriendly) return null;
          const ang = Math.atan2(b.relZ, b.relX);
          return (
            <div
              key={b.id}
              className="absolute left-1/2 top-1/2"
              style={{
                transform: `translate(-50%, -50%) translate(${Math.cos(ang) * 145}px, ${Math.sin(ang) * 105}px) rotate(${(ang * 180) / Math.PI + 90}deg)`,
              }}
            >
              <div
                className="h-0 w-0 border-x-[5px] border-b-[9px] border-x-transparent"
                style={{ borderBottomColor: color }}
              />
            </div>
          );
        }

        return (
          <div
            key={b.id}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${clampedX * 100}%`, top: `${clampedY * 100}%` }}
          >
            <div
              className="relative flex h-9 w-9 items-center justify-center"
              style={{
                border: `1.5px solid ${color}`,
                transform: b.isGround || b.locked ? 'rotate(45deg)' : undefined,
              }}
            >
              {b.locked && (
                <div className="h-2.5 w-2.5 bg-[#f2d06b]/70" />
              )}
            </div>
            <div
              className="mt-1 whitespace-nowrap rounded-[2px] bg-[#0e0c18]/78 px-1.5 py-0.5 text-center font-mono-hud text-[10px] font-medium leading-none tracking-wider"
              style={{ color }}
            >
              {b.name} · {b.distMeters}m
            </div>
            {!b.isFriendly && (
              <div className="mx-auto mt-0.5 h-[3px] w-9 bg-black/70">
                <div
                  className="h-full"
                  style={{ width: `${Math.round(b.hpFrac * 100)}%`, backgroundColor: color }}
                />
              </div>
            )}
          </div>
        );
      })}

      {/* Active Waypoint marker */}
      {hud.waypoint && (
        <div
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${Math.max(8, Math.min(92, hud.waypoint.inFront ? hud.waypoint.screenX * 100 : hud.waypoint.relX > 0 ? 92 : 8))}%`,
            top: `${Math.max(12, Math.min(82, hud.waypoint.inFront ? hud.waypoint.screenY * 100 : 48))}%`,
          }}
        >
          <div className="flex flex-col items-center">
            <div className="h-4 w-4 rotate-45 border-2 border-[#f2d06b] bg-[#f2d06b]/15" />
            <span
              className="mt-1 font-mono-hud text-[10px] font-semibold tracking-wider text-[#f2d06b]"
              style={{ textShadow: '0 1px 4px rgba(0,0,0,0.95)' }}
            >
              WP {hud.waypoint.index} · {hud.waypoint.distMeters}m
            </span>
          </div>
        </div>
      )}

      {/* TOP BAR: Heading tape (center), Objective (left), Utility icons (right) */}
      <div className="absolute inset-x-0 top-0 flex items-start justify-between px-3 pt-2.5 sm:px-5 sm:pt-3">
        {/* Left: Compact Mission / Score cluster */}
        <div className="rounded-sm border border-[#f7efe2]/15 bg-[#0e0c18]/72 px-2.5 py-1.5 sm:px-3">
          <div className="flex items-center gap-2">
            <span className="font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-[#f2a84b]">
              {hud.missionName}
            </span>
            {hud.timeRemainingSec !== null && (
              <span className="font-mono-hud text-[11px] font-semibold tabular-nums text-[#f7efe2]">
                {formatTimer(hud.timeRemainingSec)}
              </span>
            )}
          </div>
          {!minimalHud && (
            <div className="mt-0.5 flex items-center gap-2.5 font-mono-hud text-[10px] text-[#f7efe2]/75">
              <span>{hud.objectiveTotal > 0 ? `${hud.objectiveProgress}/${hud.objectiveTotal}` : formatTimer(hud.timeElapsedSec)}</span>
              <span className="text-[#f7efe2]/35">|</span>
              <span className="tabular-nums text-[#f7efe2]">PTS {hud.score}</span>
            </div>
          )}
        </div>

        {/* Center: Crisp Heading Readout */}
        <div className="hidden flex-col items-center rounded-sm border border-[#f7efe2]/18 bg-[#0e0c18]/68 px-3.5 py-1 sm:flex">
          <div className="font-mono-hud text-sm font-semibold tabular-nums tracking-widest text-[#f7efe2]">
            {String(hud.headingDeg).padStart(3, '0')}°{' '}
            <span className="text-[#f2a84b]">{headingCard}</span>
          </div>
          <div className="mt-0.5 flex items-center gap-2 font-mono-hud text-[9px] text-[#5ad4a4]">
            <span>{hud.cameraMode.replace('_', ' ').toUpperCase()}</span>
            <span className="text-[#f7efe2]/30">·</span>
            <span>{hud.flightMode.toUpperCase()}</span>
          </div>
        </div>

        {/* Right: Discreet square utility icon buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={onCycleCamera}
            title="Cycle Camera [Space]"
            aria-label="Cycle Camera"
            className="flex h-8 w-8 items-center justify-center rounded-sm border border-[#f7efe2]/20 bg-[#0e0c18]/78 text-[#f7efe2]/90 transition hover:border-[#f2a84b] hover:text-[#f2a84b]"
          >
            <Camera className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onBarrelRoll}
            title="Barrel Roll [R]"
            aria-label="Barrel Roll"
            className="hidden h-8 w-8 items-center justify-center rounded-sm border border-[#f7efe2]/20 bg-[#0e0c18]/78 text-[#f7efe2]/90 transition hover:border-[#f2a84b] hover:text-[#f2a84b] sm:flex"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleGear}
            title="Landing Gear [G]"
            aria-label="Toggle Landing Gear"
            className={`hidden h-8 w-8 items-center justify-center rounded-sm border transition sm:flex ${
              hud.gearDown
                ? 'border-[#5ad4a4] bg-[#5ad4a4]/18 text-[#5ad4a4]'
                : 'border-[#f7efe2]/20 bg-[#0e0c18]/78 text-[#f7efe2]/85 hover:border-[#f2a84b]'
            }`}
          >
            <ArrowDownToLine className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            title="Toggle Audio"
            aria-label="Toggle Audio"
            className="flex h-8 w-8 items-center justify-center rounded-sm border border-[#f7efe2]/20 bg-[#0e0c18]/78 text-[#f7efe2]/90 transition hover:border-[#f2a84b] hover:text-[#f2a84b]"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onPause}
            title="Pause [Esc]"
            aria-label="Pause"
            className="flex h-8 w-8 items-center justify-center rounded-sm border border-[#f7efe2]/20 bg-[#0e0c18]/78 text-[#f7efe2]/90 transition hover:border-[#f2a84b] hover:text-[#f2a84b]"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Warning & transient alert stack (top-center below heading) */}
      <div className="absolute left-1/2 top-16 flex -translate-x-1/2 flex-col items-center gap-1">
        {hud.incomingMissile && (
          <div className="animate-pulse rounded-sm border border-[#e8564a] bg-[#2a0c0c]/90 px-3 py-1 font-display text-xs font-bold tracking-[0.2em] text-[#ff7a6e]">
            MISSILE {hud.missileWarningDist}m — FLARE [Q]
          </div>
        )}
        {hud.pullUp && (
          <div className="rounded-sm border border-[#f2a84b] bg-[#291a0a]/90 px-3 py-0.5 font-display text-xs font-bold tracking-[0.2em] text-[#f2a84b]">
            PULL UP · {hud.radarAltFt} FT
          </div>
        )}
        {hud.stalling && (
          <div className="rounded-sm border border-[#e8564a] bg-[#2a0c0c]/88 px-2.5 py-0.5 font-display text-[11px] font-bold tracking-[0.18em] text-[#ff9388]">
            STALL WARNING
          </div>
        )}
        {hud.alertText && !hud.incomingMissile && !hud.pullUp && (
          <div className="rounded-sm border border-[#f2a84b]/55 bg-[#0e0c18]/85 px-3 py-0.5 font-display text-[11px] font-semibold uppercase tracking-[0.18em] text-[#f7efe2]">
            {hud.alertText}
          </div>
        )}
      </div>

      {/* Lock Progress Indicator cleanly positioned above cockpit console */}
      {hud.lockTargetId !== null && (
        <div
          className={`absolute left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-sm border border-[#f2d06b]/55 bg-[#0e0c18]/88 px-2.5 py-1 font-mono-hud text-[10px] ${
            showFullCockpit ? 'bottom-[136px]' : 'bottom-28 sm:bottom-24'
          }`}
        >
          <Crosshair className="h-3.5 w-3.5 text-[#f2d06b]" />
          <span className="text-[#f7efe2]">{hud.lockTargetName}</span>
          <div className="h-1.5 w-16 bg-white/15">
            <div
              className="h-full transition-all duration-75"
              style={{
                width: `${Math.round(hud.lockProgress * 100)}%`,
                backgroundColor: hud.lockProgress >= 0.99 ? '#5ad4a4' : '#f2d06b',
              }}
            />
          </div>
          <span className="tabular-nums text-[#f2d06b]">{hud.lockTargetDist}m</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* STANDARD CHASE / TACTICAL / WIDE HUD (Bottom corners, clear center!) */}
      {/* ===================================================================== */}
      {!showFullCockpit && (
        <>
          {/* Bottom-Left: Telemetry + Compact Radar */}
          <div className="absolute bottom-3 left-3 flex items-end gap-2.5 sm:bottom-4 sm:left-5">
            <canvas
              ref={radarCanvasRef}
              width={118}
              height={118}
              className="hidden h-[112px] w-[112px] shrink-0 sm:block"
            />
            <div className="rounded-sm border border-[#f7efe2]/15 bg-[#0e0c18]/76 px-2.5 py-2 font-mono-hud text-[11px] sm:px-3">
              <div className="flex items-baseline gap-3">
                <div>
                  <div className="text-[9px] uppercase tracking-widest text-[#f7efe2]/55">SPD</div>
                  <div className="text-base font-semibold tabular-nums leading-none text-[#f7efe2]">
                    {hud.speedKnots}
                    <span className="ml-0.5 text-[9px] text-[#f2a84b]">KT</span>
                  </div>
                </div>
                <div>
                  <div className="text-[9px] uppercase tracking-widest text-[#f7efe2]/55">ALT</div>
                  <div className="text-base font-semibold tabular-nums leading-none text-[#f7efe2]">
                    {hud.altitudeFt}
                    <span className="ml-0.5 text-[9px] text-[#5ad4a4]">FT</span>
                  </div>
                </div>
              </div>
              <div className="mt-1.5 flex items-center gap-2 text-[10px] text-[#f7efe2]/75">
                <span className="tabular-nums">M {hud.mach.toFixed(2)}</span>
                <span className="text-[#f7efe2]/30">·</span>
                <span className={`tabular-nums ${hud.overG ? 'text-[#e8564a]' : ''}`}>{hud.gLoad.toFixed(1)}G</span>
                <span className="text-[#f7efe2]/30">·</span>
                <span className={hud.afterburner ? 'font-semibold text-[#f2a84b]' : ''}>
                  {hud.afterburner ? 'AB' : `${Math.round(hud.throttle * 100)}%`}
                </span>
              </div>
              {/* Hull integrity bar */}
              <div className="mt-1.5 flex items-center gap-2">
                <span className="text-[9px] uppercase tracking-wider text-[#f7efe2]/60">HULL</span>
                <div className="h-1.5 flex-1 bg-white/12">
                  <div
                    className="h-full"
                    style={{
                      width: `${hpPct}%`,
                      backgroundColor: hpPct > 50 ? '#5ad4a4' : hpPct > 25 ? '#f2a84b' : '#e8564a',
                    }}
                  />
                </div>
                <span className="w-6 text-right text-[9px] tabular-nums text-[#f7efe2]/85">{Math.round(hpPct)}</span>
              </div>
            </div>
          </div>

          {/* Bottom-Right: Weapons rack & quick selectors */}
          <div className="pointer-events-auto absolute bottom-3 right-3 flex flex-col items-end gap-1.5 sm:bottom-4 sm:right-5">
            {!minimalHud && (
              <div className="hidden items-center gap-1 sm:flex">
                {SELECTABLE_WEAPONS.map((w) => {
                  const active = hud.selectedWeapon === w;
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onSelectWeapon(w)}
                      className={`rounded-sm border px-2 py-0.5 font-mono-hud text-[9px] font-semibold tracking-wider transition ${
                        active
                          ? 'border-[#f2a84b] bg-[#0e0c18]/92 text-[#f2a84b]'
                          : 'border-[#f7efe2]/18 bg-[#0e0c18]/80 text-[#f7efe2]/72 hover:text-[#f7efe2]'
                      }`}
                    >
                      {WEAPON_SHORT[w]}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex items-center gap-2 rounded-sm border border-[#f7efe2]/15 bg-[#0e0c18]/76 px-2.5 py-1.5 font-mono-hud text-[11px] sm:px-3">
              <button
                type="button"
                onClick={onCycleWeapon}
                className="text-left transition hover:text-[#f2a84b]"
                title="Switch Weapon [Tab]"
              >
                <div className="text-[9px] uppercase tracking-widest text-[#f2a84b]">
                  {WEAPON_SHORT[hud.selectedWeapon]}
                </div>
                <div className="text-sm font-semibold tabular-nums leading-none text-[#f7efe2]">
                  {weaponAmmoCount(hud.selectedWeapon)}
                  {hud.selectedWeapon !== 'rockets' && hud.selectedWeapon !== 'bomb' && (
                    <span className="ml-0.5 text-[10px] text-[#f7efe2]/45">/{hud.missilesMax}</span>
                  )}
                </div>
              </button>
              <span className="h-6 w-px bg-[#f7efe2]/15" />
              <div>
                <div className="text-[9px] uppercase tracking-widest text-[#f7efe2]/55">GUN</div>
                <div className="text-sm font-semibold tabular-nums leading-none text-[#f7efe2]">{hud.gunAmmo}</div>
              </div>
              <span className="h-6 w-px bg-[#f7efe2]/15" />
              <button
                type="button"
                onClick={onDeployFlare}
                className="text-left transition hover:text-[#f2d06b]"
                title="Deploy Flares [Q]"
              >
                <div className="text-[9px] uppercase tracking-widest text-[#f7efe2]/55">FLR</div>
                <div className="text-sm font-semibold tabular-nums leading-none text-[#f2d06b]">{hud.flares}</div>
              </button>
            </div>
          </div>
        </>
      )}

      {/* ===================================================================== */}
      {/* FULL COCKPIT INSTRUMENT CONSOLE (Preserves original Dusk Patrol deck) */}
      {/* ===================================================================== */}
      {showFullCockpit && (
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-center px-2 pb-2">
          <div className="flex w-full max-w-[980px] items-stretch justify-between gap-2 rounded-t-md border border-[#f2a84b]/35 bg-[#12101a]/94 px-3 py-2 font-mono-hud shadow-2xl">
            {/* Engine / Throttle deck */}
            <div className="flex items-center gap-2 border-r border-[#f7efe2]/12 pr-2.5">
              {/* Throttle lever track */}
              <div className="flex flex-col items-center">
                <div className="relative h-20 w-5 rounded-sm border border-[#f7efe2]/20 bg-[#09080d]">
                  <div
                    className="absolute inset-x-0.5 bottom-0.5 rounded-sm"
                    style={{
                      height: `${Math.round(hud.throttle * 92)}%`,
                      backgroundColor: hud.afterburner ? '#f2a84b' : '#5ad4a4',
                    }}
                  />
                  <div
                    className="absolute -inset-x-1 h-2 rounded-sm bg-[#f7efe2]"
                    style={{ bottom: `calc(${Math.round(hud.throttle * 88)}% + 2px)` }}
                  />
                </div>
                <span className="mt-1 text-[8px] text-[#f7efe2]/60">THR</span>
              </div>
              <div className="flex flex-col justify-between gap-1 text-[10px]">
                <div>
                  <div className="text-[8px] text-[#f7efe2]/55">RPM</div>
                  <div className={`font-semibold tabular-nums ${hud.afterburner ? 'text-[#f2a84b]' : 'text-[#5ad4a4]'}`}>
                    {hud.rpmPct}%
                  </div>
                </div>
                <div>
                  <div className="text-[8px] text-[#f7efe2]/55">EGT</div>
                  <div className="font-semibold tabular-nums text-[#f2d06b]">{hud.egtC}°C</div>
                </div>
                <div>
                  <div className="text-[8px] text-[#f7efe2]/55">FUEL</div>
                  <div className="font-semibold tabular-nums text-[#f7efe2]">{hud.fuelPct}%</div>
                </div>
              </div>
            </div>

            {/* Flight Instruments (ASI, ADI, HSI, ALT/VSI) */}
            <div className="flex flex-1 items-center justify-around gap-2">
              {/* Airspeed */}
              <div className="flex h-20 w-20 flex-col items-center justify-center rounded-full border-2 border-[#f7efe2]/25 bg-[#09080e]">
                <span className="text-[8px] text-[#f7efe2]/55">KTS</span>
                <span className="text-lg font-bold tabular-nums leading-none text-[#f7efe2]">{hud.speedKnots}</span>
                <span className="text-[8px] tabular-nums text-[#f2a84b]">M {hud.mach.toFixed(2)}</span>
              </div>

              {/* Artificial Horizon (ADI) */}
              <div className="relative h-20 w-20 overflow-hidden rounded-full border-2 border-[#f2a84b]/60 bg-[#09080e]">
                <div
                  className="absolute -inset-6"
                  style={{
                    transform: `rotate(${-hud.bankDeg}deg) translateY(${Math.max(-24, Math.min(24, hud.pitchDeg * 0.9))}px)`,
                  }}
                >
                  <div className="h-1/2 w-full bg-[#3a4d78]" />
                  <div className="h-1/2 w-full border-t border-[#f7efe2] bg-[#5a3b2a]" />
                </div>
                <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 bg-[#f2a84b]" />
                <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#f7efe2]" />
              </div>

              {/* HSI / Heading */}
              <div className="hidden h-20 w-20 flex-col items-center justify-center rounded-full border-2 border-[#f7efe2]/25 bg-[#09080e] md:flex">
                <span className="text-[8px] text-[#5ad4a4]">HDG {headingCard}</span>
                <span className="text-lg font-bold tabular-nums leading-none text-[#f7efe2]">
                  {String(hud.headingDeg).padStart(3, '0')}°
                </span>
                <span className="text-[8px] tabular-nums text-[#f7efe2]/60">{hud.gLoad.toFixed(1)} G</span>
              </div>

              {/* Altimeter & VSI */}
              <div className="flex h-20 w-24 flex-col items-center justify-center rounded-sm border border-[#f7efe2]/20 bg-[#09080e] px-2">
                <span className="text-[8px] text-[#5ad4a4]">ALT FT</span>
                <span className="text-base font-bold tabular-nums leading-none text-[#f7efe2]">
                  {String(hud.altitudeFt).padStart(5, '0')}
                </span>
                <span className="mt-1 text-[9px] tabular-nums text-[#f2a84b]">
                  {hud.vsiFpm >= 0 ? '+' : ''}
                  {hud.vsiFpm} FPM
                </span>
                <span className="text-[8px] text-[#f7efe2]/55">RALT {hud.radarAltFt}</span>
              </div>
            </div>

            {/* Amber GMR Terrain Radar */}
            <div className="flex items-center gap-2 border-l border-[#f7efe2]/12 pl-2.5">
              <canvas ref={radarCanvasRef} width={88} height={88} className="h-[84px] w-[84px]" />
              {/* Warning lamps & wing stores */}
              <div className="hidden flex-col justify-between gap-1 text-[9px] lg:flex">
                <div className="grid grid-cols-2 gap-1">
                  <span className={`px-1 py-0.5 text-center ${hud.incomingMissile ? 'bg-[#e8564a] text-white' : 'bg-white/8 text-white/30'}`}>MSL</span>
                  <span className={`px-1 py-0.5 text-center ${hud.pullUp ? 'bg-[#f2a84b] text-black' : 'bg-white/8 text-white/30'}`}>ALT</span>
                  <span className={`px-1 py-0.5 text-center ${hud.stalling ? 'bg-[#e8564a] text-white' : 'bg-white/8 text-white/30'}`}>STL</span>
                  <span className={`px-1 py-0.5 text-center ${hud.gearDown ? 'bg-[#5ad4a4] text-black' : 'bg-white/8 text-white/30'}`}>GEAR</span>
                  <span className={`px-1 py-0.5 text-center ${hud.afterburner ? 'bg-[#f2a84b] text-black' : 'bg-white/8 text-white/30'}`}>AB</span>
                  <span className={`px-1 py-0.5 text-center ${hud.hp < hud.maxHp * 0.45 ? 'bg-[#e8564a] text-white' : 'bg-white/8 text-white/30'}`}>DMG</span>
                </div>
                <div className="flex items-center justify-between text-[9px] text-[#f2a84b]">
                  <span>{WEAPON_SHORT[hud.selectedWeapon]} {weaponAmmoCount(hud.selectedWeapon)}</span>
                  <span className="text-[#f7efe2]/55">{clockStr}</span>
                </div>
                {/* Simple wing stores silhouette */}
                <div className="flex items-center justify-center gap-1 pt-0.5">
                  {Array.from({ length: Math.min(6, hud.missilesMax) }).map((_, i) => (
                    <span
                      key={i}
                      className={`h-2.5 w-1.5 ${i < hud.missiles ? 'bg-[#5ad4a4]' : 'bg-white/15'}`}
                    />
                  ))}
                  <span className="ml-1 text-[8px] text-[#f2d06b]">FLR {hud.flares}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
