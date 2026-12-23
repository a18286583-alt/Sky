import React from 'react';
import { Award, Play, RotateCcw, Settings, Shield, Home } from 'lucide-react';
import { ACHIEVEMENTS_CATALOG, MISSION_CATALOG } from '../game/catalog';
import { HudSnapshot, MissionType } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onOpenHangar: () => void;
  onMainMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onRestart,
  onOpenSettings,
  onOpenHangar,
  onMainMenu,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#090812]/72 p-4">
      <div className="flex w-full max-w-xs flex-col gap-2.5 rounded-sm border border-[#f7efe2]/22 bg-[#120f1e]/96 p-5 shadow-2xl">
        <div className="mb-1 text-center font-display text-lg font-bold uppercase tracking-[0.24em] text-[#f7efe2]">
          Flight Paused
        </div>
        <button
          type="button"
          onClick={onResume}
          className="flex h-10 items-center justify-center gap-2 rounded-sm bg-[#f2a84b] font-display text-xs font-bold uppercase tracking-[0.2em] text-[#14101c] hover:bg-[#ffbe66]"
        >
          <Play className="h-3.5 w-3.5" /> Resume
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="flex h-9 items-center justify-center gap-2 rounded-sm border border-[#f7efe2]/22 bg-black/25 font-display text-xs font-semibold uppercase tracking-wider text-[#f7efe2] hover:border-[#f2a84b]"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Restart Sortie
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex h-9 items-center justify-center gap-2 rounded-sm border border-[#f7efe2]/22 bg-black/25 font-display text-xs font-semibold uppercase tracking-wider text-[#f7efe2] hover:border-[#f2a84b]"
        >
          <Settings className="h-3.5 w-3.5" /> Settings
        </button>
        <button
          type="button"
          onClick={onOpenHangar}
          className="flex h-9 items-center justify-center gap-2 rounded-sm border border-[#f7efe2]/22 bg-black/25 font-display text-xs font-semibold uppercase tracking-wider text-[#f7efe2] hover:border-[#f2a84b]"
        >
          <Shield className="h-3.5 w-3.5" /> Hangar
        </button>
        <button
          type="button"
          onClick={onMainMenu}
          className="flex h-9 items-center justify-center gap-2 rounded-sm border border-[#f7efe2]/15 bg-black/15 font-display text-xs font-semibold uppercase tracking-wider text-[#f7efe2]/75 hover:border-[#e8564a] hover:text-[#e8564a]"
        >
          <Home className="h-3.5 w-3.5" /> Main Menu
        </button>
      </div>
    </div>
  );
};

interface DebriefModalProps {
  hud: HudSnapshot;
  onPlayAgain: () => void;
  onNextMission: (nextId: MissionType) => void;
  onOpenHangar: () => void;
  onMainMenu: () => void;
}

export const DebriefModal: React.FC<DebriefModalProps> = ({
  hud,
  onPlayAgain,
  onNextMission,
  onOpenHangar,
  onMainMenu,
}) => {
  const curIdx = MISSION_CATALOG.findIndex((m) => m.id === hud.missionId);
  const nextMission = MISSION_CATALOG[(curIdx + 1) % MISSION_CATALOG.length];
  const mm = Math.floor(hud.timeElapsedSec / 60);
  const ss = Math.floor(hud.timeElapsedSec % 60);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#090812]/78 p-4">
      <div className="flex w-full max-w-md flex-col gap-4 rounded-sm border border-[#f7efe2]/22 bg-[#120f1e]/96 p-5 shadow-2xl">
        <div className="text-center">
          <div
            className={`font-display text-2xl font-bold uppercase tracking-[0.22em] ${
              hud.resultVictory ? 'text-[#5ad4a4]' : 'text-[#e8564a]'
            }`}
          >
            {hud.resultVictory ? 'Mission Complete' : 'Sortie Failed'}
          </div>
          <div className="mt-1 font-mono-hud text-xs text-[#f7efe2]/65">{hud.missionName}</div>
        </div>

        <div className="grid grid-cols-3 gap-2 font-mono-hud text-center">
          <div className="rounded-sm border border-[#f7efe2]/12 bg-black/28 p-2.5">
            <div className="text-[9px] text-[#f7efe2]/55">SCORE</div>
            <div className="text-base font-bold tabular-nums text-[#f7efe2]">{hud.score}</div>
          </div>
          <div className="rounded-sm border border-[#f7efe2]/12 bg-black/28 p-2.5">
            <div className="text-[9px] text-[#f7efe2]/55">TIME</div>
            <div className="text-base font-bold tabular-nums text-[#f7efe2]">
              {String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}
            </div>
          </div>
          <div className="rounded-sm border border-[#f2d06b]/35 bg-[#f2d06b]/10 p-2.5">
            <div className="text-[9px] text-[#f2d06b]/85">CREDITS</div>
            <div className="text-base font-bold tabular-nums text-[#f2d06b]">
              +{hud.resultCreditsEarned}
            </div>
          </div>
          <div className="rounded-sm border border-[#f7efe2]/12 bg-black/28 p-2">
            <div className="text-[9px] text-[#f7efe2]/55">AIR KILLS</div>
            <div className="text-sm font-bold tabular-nums text-[#f7efe2]">{hud.resultKills}</div>
          </div>
          <div className="rounded-sm border border-[#f7efe2]/12 bg-black/28 p-2">
            <div className="text-[9px] text-[#f7efe2]/55">GROUND</div>
            <div className="text-sm font-bold tabular-nums text-[#f7efe2]">{hud.resultGroundKills}</div>
          </div>
          <div className="rounded-sm border border-[#f7efe2]/12 bg-black/28 p-2">
            <div className="text-[9px] text-[#f7efe2]/55">ACCURACY</div>
            <div className="text-sm font-bold tabular-nums text-[#f7efe2]">{hud.resultAccuracyPct}%</div>
          </div>
        </div>

        {hud.resultNewAchievements.length > 0 && (
          <div className="rounded-sm border border-[#5ad4a4]/40 bg-[#5ad4a4]/10 p-2.5">
            <div className="mb-1 flex items-center gap-1.5 font-mono-hud text-[10px] uppercase tracking-wider text-[#5ad4a4]">
              <Award className="h-3.5 w-3.5" /> Unlocked Achievements
            </div>
            <div className="flex flex-wrap gap-1.5">
              {hud.resultNewAchievements.map((id) => {
                const a = ACHIEVEMENTS_CATALOG.find((x) => x.id === id);
                return (
                  <span
                    key={id}
                    className="rounded-sm bg-[#5ad4a4]/20 px-2 py-0.5 font-mono-hud text-[10px] text-[#f7efe2]"
                  >
                    {a?.name ?? id}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onPlayAgain}
            className="h-10 rounded-sm border border-[#f7efe2]/25 bg-black/28 font-display text-xs font-semibold uppercase tracking-wider text-[#f7efe2] hover:border-[#f2a84b]"
          >
            Play Again
          </button>
          <button
            type="button"
            onClick={() => onNextMission(nextMission.id)}
            className="h-10 rounded-sm bg-[#f2a84b] font-display text-xs font-bold uppercase tracking-wider text-[#14101c] hover:bg-[#ffbe66]"
          >
            Next Mission
          </button>
          <button
            type="button"
            onClick={onOpenHangar}
            className="h-9 rounded-sm border border-[#f7efe2]/18 bg-black/20 font-display text-[11px] font-semibold uppercase tracking-wider text-[#f7efe2]/85 hover:border-[#f2a84b]"
          >
            Hangar
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="h-9 rounded-sm border border-[#f7efe2]/18 bg-black/20 font-display text-[11px] font-semibold uppercase tracking-wider text-[#f7efe2]/85 hover:border-[#f2a84b]"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};
