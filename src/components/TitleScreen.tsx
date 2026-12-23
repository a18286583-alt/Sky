import React from 'react';
import { Settings, Crosshair, Shield } from 'lucide-react';

interface TitleScreenProps {
  credits: number;
  selectedAircraftName: string;
  selectedAircraftCode: string;
  onPlay: () => void;
  onOpenHangar: () => void;
  onOpenMissions: () => void;
  onOpenSettings: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  credits,
  selectedAircraftName,
  selectedAircraftCode,
  onPlay,
  onOpenHangar,
  onOpenMissions,
  onOpenSettings,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-9">
      {/* Subtle dusk vignette keeping center aircraft crystal clear */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(14,12,24,0) 36%, rgba(14,12,24,0.48) 100%)',
        }}
      />

      {/* Top row: minimal utility cluster only (no website navbar!) */}
      <div className="relative flex items-start justify-between">
        <div className="flex items-center gap-3 font-mono-hud text-[11px] tracking-widest text-[#f7efe2]/85">
          <span className="text-[#f2a84b]">{selectedAircraftCode}</span>
          <span className="text-[#f7efe2]/35">/</span>
          <span>{selectedAircraftName.toUpperCase()}</span>
          <span className="text-[#f7efe2]/35">·</span>
          <span className="tabular-nums text-[#f2d06b]">{credits.toLocaleString()} CR</span>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Settings"
          title="Settings"
          className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-sm border border-[#f7efe2]/25 bg-[#0e0c18]/72 text-[#f7efe2] transition hover:border-[#f2a84b] hover:text-[#f2a84b]"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>

      {/* Upper-center bespoke SVG Title Emblem in calm sky negative space */}
      <div className="relative mb-auto mt-3 flex flex-col items-center sm:mt-5">
        <svg
          viewBox="0 0 640 120"
          className="w-full max-w-[520px] drop-shadow-[0_6px_28px_rgba(0,0,0,0.62)]"
          role="img"
          aria-label="Dusk Patrol"
        >
          {/* Minimal delta wing horizon emblem */}
          <line x1="60" y1="30" x2="262" y2="30" stroke="#f2a84b" strokeOpacity="0.65" strokeWidth="1.5" />
          <polygon points="320,10 344,36 320,28 296,36" fill="#f2a84b" />
          <line x1="378" y1="30" x2="580" y2="30" stroke="#f2a84b" strokeOpacity="0.65" strokeWidth="1.5" />
          <text
            x="320"
            y="88"
            textAnchor="middle"
            fill="#f7efe2"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="66"
            letterSpacing="12"
          >
            DUSK PATROL
          </text>
          <text
            x="320"
            y="112"
            textAnchor="middle"
            fill="#f2a84b"
            fontFamily="IBM Plex Mono, monospace"
            fontWeight="500"
            fontSize="13"
            letterSpacing="7"
          >
            AERIAL FRONTIER · V4.3
          </text>
        </svg>

        {/* Action cluster: strictly 3 clean actions */}
        <div className="pointer-events-auto mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onPlay}
            className="flex h-11 min-w-[148px] items-center justify-center gap-2 rounded-sm bg-[#f2a84b] px-7 font-display text-sm font-bold uppercase tracking-[0.2em] text-[#14101c] shadow-[0_6px_22px_rgba(242,168,75,0.38)] transition hover:bg-[#ffbe66] active:scale-[0.98]"
          >
            <Crosshair className="h-4 w-4" />
            FLY
          </button>

          <button
            type="button"
            onClick={onOpenMissions}
            className="flex h-11 min-w-[136px] items-center justify-center rounded-sm border border-[#f7efe2]/35 bg-[#0e0c18]/78 px-5 font-display text-xs font-semibold uppercase tracking-[0.18em] text-[#f7efe2] transition hover:border-[#f2a84b] hover:text-[#f2a84b]"
          >
            MISSIONS
          </button>

          <button
            type="button"
            onClick={onOpenHangar}
            className="flex h-11 min-w-[136px] items-center justify-center gap-1.5 rounded-sm border border-[#f7efe2]/35 bg-[#0e0c18]/78 px-5 font-display text-xs font-semibold uppercase tracking-[0.18em] text-[#f7efe2] transition hover:border-[#f2a84b] hover:text-[#f2a84b]"
          >
            <Shield className="h-3.5 w-3.5" />
            HANGAR
          </button>
        </div>
      </div>

      {/* Bottom borderless flat control hint line */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-20"
        style={{ background: 'linear-gradient(to top, rgba(10,8,18,0.68), transparent)' }}
      />
      <div className="relative text-center font-mono-hud text-[11px] tracking-[0.12em] text-[#f7efe2]/88 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
        WASD / Mouse Steer · Shift Burner · Space Camera · E Gun · F Missile · Q Flare · R Roll
      </div>
    </div>
  );
};
