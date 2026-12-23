import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, CloudRain, Crosshair, Sun } from 'lucide-react';
import { MISSION_CATALOG } from '../game/catalog';
import {
  DifficultyLevel,
  FlightMode,
  MissionType,
  SaveData,
  TimeOfDay,
  WeatherType,
} from '../game/types';

interface MissionsModalProps {
  save: SaveData;
  onBack: () => void;
  onLaunch: (missionId: MissionType) => void;
  onUpdateEnv: (patch: Partial<Pick<SaveData, 'timeOfDay' | 'weather' | 'difficulty'>>) => void;
  onUpdateFlightMode: (mode: FlightMode) => void;
}

const CATEGORIES = ['All', 'Patrol', 'Combat', 'Tactical', 'Challenge'] as const;
const TIMES: { id: TimeOfDay; label: string }[] = [
  { id: 'dusk', label: 'Dusk' },
  { id: 'golden', label: 'Golden' },
  { id: 'sunrise', label: 'Sunrise' },
  { id: 'daylight', label: 'Day' },
  { id: 'night', label: 'Night' },
];
const WEATHERS: { id: WeatherType; label: string }[] = [
  { id: 'clear', label: 'Clear' },
  { id: 'partly_cloudy', label: 'Cloudy' },
  { id: 'overcast', label: 'Overcast' },
  { id: 'storm', label: 'Storm' },
];

export const MissionsModal: React.FC<MissionsModalProps> = ({
  save,
  onBack,
  onLaunch,
  onUpdateEnv,
  onUpdateFlightMode,
}) => {
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>('All');
  const [selectedId, setSelectedId] = useState<MissionType>('dogfight');

  const visible = MISSION_CATALOG.filter((m) => cat === 'All' || m.category === cat);
  const spec = MISSION_CATALOG.find((m) => m.id === selectedId) ?? MISSION_CATALOG[0];
  const record = save.completedMissions[spec.id];

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#090812]/66 p-3 sm:p-6">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-sm border border-[#f7efe2]/20 bg-[#100d1b]/95 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#f7efe2]/12 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="flex h-8 items-center gap-1.5 rounded-sm border border-[#f7efe2]/20 px-2.5 font-display text-[11px] font-semibold uppercase tracking-wider text-[#f7efe2] transition hover:border-[#f2a84b] hover:text-[#f2a84b]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
            <h2 className="font-display text-base font-bold uppercase tracking-[0.18em] text-[#f7efe2]">
              Sortie Selection
            </h2>
          </div>

          <div className="hidden items-center gap-1 sm:flex">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCat(c)}
                className={`rounded-sm px-2.5 py-1 font-mono-hud text-[10px] uppercase tracking-wider transition ${
                  cat === c
                    ? 'bg-[#f2a84b] font-semibold text-[#14101c]'
                    : 'text-[#f7efe2]/65 hover:text-[#f7efe2]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 overflow-hidden md:grid-cols-[1.15fr_1fr]">
          {/* Left list */}
          <div className="dp-scroll flex flex-col gap-1.5 overflow-y-auto border-b border-[#f7efe2]/10 p-3 md:border-b-0 md:border-r">
            {visible.map((m) => {
              const active = m.id === spec.id;
              const done = Boolean(save.completedMissions[m.id]);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedId(m.id)}
                  className={`flex items-start justify-between rounded-sm border px-3 py-2.5 text-left transition ${
                    active
                      ? 'border-[#f2a84b] bg-[#f2a84b]/12 text-[#f7efe2]'
                      : 'border-[#f7efe2]/12 bg-black/22 text-[#f7efe2]/82 hover:border-[#f7efe2]/35'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-xs font-bold uppercase tracking-wider">
                        {m.name}
                      </span>
                      <span className="font-mono-hud text-[9px] uppercase text-[#f2a84b]">
                        {m.category}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-[#f7efe2]/60">
                      {m.description}
                    </p>
                  </div>
                  <div className="ml-2 flex shrink-0 flex-col items-end font-mono-hud text-[10px]">
                    {m.rewardCredits > 0 ? (
                      <span className="text-[#f2d06b]">{m.rewardCredits} CR</span>
                    ) : (
                      <span className="text-[#5ad4a4]">OPEN</span>
                    )}
                    {done && <CheckCircle2 className="mt-1 h-3.5 w-3.5 text-[#5ad4a4]" />}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right briefing & flight parameters */}
          <div className="dp-scroll flex flex-col justify-between gap-4 overflow-y-auto p-4">
            <div className="flex flex-col gap-3">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-display text-lg font-bold uppercase tracking-wider text-[#f7efe2]">
                    {spec.name}
                  </span>
                  <span className="font-mono-hud text-[10px] uppercase text-[#f2a84b]">
                    {spec.category}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#f7efe2]/80">{spec.briefing}</p>
                {record && (
                  <div className="mt-2 font-mono-hud text-[10px] text-[#5ad4a4]">
                    Best: {record.bestScore} PTS · Cleared {record.completions}×
                  </div>
                )}
              </div>

              {/* Flight Mode */}
              <div>
                <div className="mb-1.5 font-mono-hud text-[10px] uppercase tracking-widest text-[#f7efe2]/60">
                  Flight Model
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['arcade', 'advanced', 'simulation'] as FlightMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onUpdateFlightMode(mode)}
                      className={`rounded-sm border py-1.5 font-display text-[10px] font-semibold uppercase tracking-wider transition ${
                        save.controls.flightMode === mode
                          ? 'border-[#f2a84b] bg-[#f2a84b]/20 text-[#f2a84b]'
                          : 'border-[#f7efe2]/15 bg-black/25 text-[#f7efe2]/70 hover:text-[#f7efe2]'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {/* Difficulty */}
              <div>
                <div className="mb-1.5 font-mono-hud text-[10px] uppercase tracking-widest text-[#f7efe2]/60">
                  Difficulty
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['recruit', 'pilot', 'ace'] as DifficultyLevel[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onUpdateEnv({ difficulty: d })}
                      className={`rounded-sm border py-1.5 font-display text-[10px] font-semibold uppercase tracking-wider transition ${
                        save.difficulty === d
                          ? 'border-[#5ad4a4] bg-[#5ad4a4]/18 text-[#5ad4a4]'
                          : 'border-[#f7efe2]/15 bg-black/25 text-[#f7efe2]/70 hover:text-[#f7efe2]'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              {/* Time of Day */}
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 font-mono-hud text-[10px] uppercase tracking-widest text-[#f7efe2]/60">
                  <Sun className="h-3 w-3 text-[#f2a84b]" /> Time of Day
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {TIMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onUpdateEnv({ timeOfDay: t.id })}
                      className={`rounded-sm border py-1 font-mono-hud text-[9px] uppercase transition ${
                        save.timeOfDay === t.id
                          ? 'border-[#f2a84b] bg-[#f2a84b]/20 text-[#f2a84b]'
                          : 'border-[#f7efe2]/15 bg-black/25 text-[#f7efe2]/65 hover:text-[#f7efe2]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Weather */}
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 font-mono-hud text-[10px] uppercase tracking-widest text-[#f7efe2]/60">
                  <CloudRain className="h-3 w-3 text-[#5ad4a4]" /> Weather
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {WEATHERS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onUpdateEnv({ weather: w.id })}
                      className={`rounded-sm border py-1 font-mono-hud text-[9px] uppercase transition ${
                        save.weather === w.id
                          ? 'border-[#5ad4a4] bg-[#5ad4a4]/18 text-[#5ad4a4]'
                          : 'border-[#f7efe2]/15 bg-black/25 text-[#f7efe2]/65 hover:text-[#f7efe2]'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onLaunch(spec.id)}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-sm bg-[#f2a84b] font-display text-sm font-bold uppercase tracking-[0.2em] text-[#14101c] transition hover:bg-[#ffbe66]"
            >
              <Crosshair className="h-4 w-4" />
              Launch Mission
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
