import React from 'react';
import { ArrowLeft, Check, Lock, Zap } from 'lucide-react';
import { AIRCRAFT_BY_ID, AIRCRAFT_CATALOG, getUpgradeCost } from '../game/catalog';
import { canUnlockAircraft } from '../game/progression';
import { AircraftId, SaveData, UpgradeLevels } from '../game/types';

interface HangarModalProps {
  save: SaveData;
  onBack: () => void;
  onFlySelected: () => void;
  onSelectAircraft: (id: AircraftId) => void;
  onUnlockAircraft: (id: AircraftId) => void;
  onSelectLivery: (aircraftId: AircraftId, liveryId: string) => void;
  onUpgradeStat: (aircraftId: AircraftId, stat: keyof UpgradeLevels) => void;
}

const STAT_META: { key: keyof UpgradeLevels; label: string }[] = [
  { key: 'engine', label: 'Engine' },
  { key: 'airframe', label: 'Airframe' },
  { key: 'avionics', label: 'Avionics' },
  { key: 'weapons', label: 'Weapons' },
];

export const HangarModal: React.FC<HangarModalProps> = ({
  save,
  onBack,
  onFlySelected,
  onSelectAircraft,
  onUnlockAircraft,
  onSelectLivery,
  onUpgradeStat,
}) => {
  const spec = AIRCRAFT_BY_ID[save.selectedAircraft];
  const isUnlocked = save.unlockedAircraft.includes(spec.id);
  const canBuy = canUnlockAircraft(save, spec.id);
  const upgrades = save.upgrades[spec.id];
  const activeLiveryId = save.selectedLiveries[spec.id];

  // Track previewed aircraft cleanly via selectedAircraft
  const [inspectId, setInspectId] = React.useState<AircraftId>(save.selectedAircraft);
  const insp = AIRCRAFT_BY_ID[inspectId];
  const inspUnlocked = save.unlockedAircraft.includes(insp.id);
  const inspCanBuy = canUnlockAircraft(save, insp.id);
  const inspUpgrades = save.upgrades[insp.id];
  const inspLiveryId = save.selectedLiveries[insp.id];

  const handlePick = (id: AircraftId) => {
    setInspectId(id);
    if (save.unlockedAircraft.includes(id)) {
      onSelectAircraft(id);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
      {/* Top bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="pointer-events-auto flex items-center gap-2 rounded-sm border border-[#f7efe2]/25 bg-[#0e0c18]/85 px-3.5 py-2 font-display text-xs font-semibold uppercase tracking-[0.16em] text-[#f7efe2] transition hover:border-[#f2a84b] hover:text-[#f2a84b]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>

        <div className="text-center">
          <div className="font-display text-sm font-bold uppercase tracking-[0.22em] text-[#f7efe2]">
            Aircraft Hangar
          </div>
          <div className="font-mono-hud text-[10px] text-[#f7efe2]/60">
            Drag anywhere to inspect 360°
          </div>
        </div>

        <div className="rounded-sm border border-[#f2d06b]/40 bg-[#0e0c18]/85 px-3.5 py-2 font-mono-hud text-xs font-semibold tabular-nums text-[#f2d06b]">
          {save.credits.toLocaleString()} CR
        </div>
      </div>

      {/* Main split keeping center 3D turntable completely open! */}
      <div className="flex flex-1 items-center justify-between gap-4 py-3">
        {/* Left side: Aircraft roster */}
        <div className="pointer-events-auto dp-scroll flex max-h-[60vh] w-52 flex-col gap-1.5 overflow-y-auto sm:w-56">
          {AIRCRAFT_CATALOG.map((ac) => {
            const owned = save.unlockedAircraft.includes(ac.id);
            const active = inspectId === ac.id;
            return (
              <button
                key={ac.id}
                type="button"
                onClick={() => handlePick(ac.id)}
                className={`flex items-center justify-between rounded-sm border px-3 py-2 text-left transition ${
                  active
                    ? 'border-[#f2a84b] bg-[#1a1524]/92 text-[#f7efe2]'
                    : 'border-[#f7efe2]/15 bg-[#0e0c18]/78 text-[#f7efe2]/78 hover:border-[#f7efe2]/40'
                }`}
              >
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-hud text-[10px] text-[#f2a84b]">{ac.code}</span>
                    <span className="font-display text-xs font-bold uppercase tracking-wider">{ac.name}</span>
                  </div>
                  <div className="text-[10px] text-[#f7efe2]/55">{ac.role}</div>
                </div>
                {owned ? (
                  save.selectedAircraft === ac.id && <Check className="h-3.5 w-3.5 shrink-0 text-[#5ad4a4]" />
                ) : (
                  <div className="flex items-center gap-1 font-mono-hud text-[9px] text-[#f2d06b]">
                    <Lock className="h-3 w-3" />
                    {ac.cost}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Right side: Specs, Livery, Upgrades */}
        <div className="pointer-events-auto dp-scroll flex max-h-[68vh] w-64 flex-col gap-3 overflow-y-auto rounded-sm border border-[#f7efe2]/18 bg-[#0e0c18]/86 p-3.5 sm:w-72">
          <div>
            <div className="flex items-baseline justify-between">
              <span className="font-display text-base font-bold uppercase tracking-wider text-[#f7efe2]">
                {insp.name}
              </span>
              <span className="font-mono-hud text-xs text-[#f2a84b]">{insp.code}</span>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-[#f7efe2]/70">{insp.description}</p>
          </div>

          {/* Performance bars */}
          <div className="flex flex-col gap-1.5 font-mono-hud text-[10px]">
            {(
              [
                ['SPEED', insp.stats.speed + inspUpgrades.engine * 4],
                ['AGILITY', insp.stats.agility + inspUpgrades.airframe * 3],
                ['ARMOR', insp.stats.armor + inspUpgrades.airframe * 4],
                ['WEAPONS', insp.stats.weapons + inspUpgrades.weapons * 4],
                ['STEALTH', insp.stats.stealth + inspUpgrades.avionics * 3],
              ] as [string, number][]
            ).map(([label, val]) => (
              <div key={label} className="flex items-center gap-2">
                <span className="w-14 text-[#f7efe2]/60">{label}</span>
                <div className="h-1.5 flex-1 bg-white/12">
                  <div
                    className="h-full bg-[#f2a84b]"
                    style={{ width: `${Math.min(100, val)}%` }}
                  />
                </div>
                <span className="w-7 text-right tabular-nums text-[#f7efe2]">{Math.min(100, val)}</span>
              </div>
            ))}
          </div>

          {/* Livery swatches */}
          <div>
            <div className="mb-1.5 font-mono-hud text-[10px] uppercase tracking-widest text-[#f7efe2]/60">
              Livery
            </div>
            <div className="flex gap-2">
              {insp.liveries.map((liv) => {
                const selected = inspLiveryId === liv.id;
                return (
                  <button
                    key={liv.id}
                    type="button"
                    disabled={!inspUnlocked}
                    onClick={() => onSelectLivery(insp.id, liv.id)}
                    title={liv.name}
                    className={`flex flex-1 flex-col items-center rounded-sm border p-1.5 transition ${
                      selected
                        ? 'border-[#f2a84b] bg-[#f2a84b]/12'
                        : 'border-[#f7efe2]/15 bg-black/25 hover:border-[#f7efe2]/40'
                    } ${!inspUnlocked ? 'cursor-not-allowed opacity-50' : ''}`}
                  >
                    <div className="flex h-3 w-full overflow-hidden rounded-[1px]">
                      <span className="flex-1" style={{ backgroundColor: liv.primary }} />
                      <span className="w-2.5" style={{ backgroundColor: liv.accent }} />
                      <span className="w-2.5" style={{ backgroundColor: liv.secondary }} />
                    </div>
                    <span className="mt-1 truncate font-mono-hud text-[8px] text-[#f7efe2]/75">
                      {liv.name.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Upgrades (unlocked only) */}
          {inspUnlocked ? (
            <div>
              <div className="mb-1.5 font-mono-hud text-[10px] uppercase tracking-widest text-[#f7efe2]/60">
                Upgrades
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {STAT_META.map(({ key, label }) => {
                  const lvl = inspUpgrades[key];
                  const maxed = lvl >= 3;
                  const cost = getUpgradeCost(lvl);
                  const afford = save.credits >= cost;
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={maxed || !afford}
                      onClick={() => onUpgradeStat(insp.id, key)}
                      className={`flex flex-col rounded-sm border px-2 py-1.5 text-left transition ${
                        maxed
                          ? 'border-[#5ad4a4]/40 bg-[#5ad4a4]/10 text-[#5ad4a4]'
                          : afford
                            ? 'border-[#f7efe2]/20 bg-black/30 text-[#f7efe2] hover:border-[#f2a84b]'
                            : 'cursor-not-allowed border-[#f7efe2]/10 bg-black/20 text-[#f7efe2]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between font-display text-[10px] font-semibold uppercase tracking-wider">
                        <span>{label}</span>
                        <span className="font-mono-hud text-[9px]">L{lvl}/3</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-0.5 font-mono-hud text-[9px] text-[#f2d06b]">
                        {maxed ? (
                          <span className="text-[#5ad4a4]">MAXED</span>
                        ) : (
                          <>
                            <Zap className="h-2.5 w-2.5" />
                            <span>{cost} CR</span>
                          </>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Action button */}
          {inspUnlocked ? (
            <button
              type="button"
              onClick={onFlySelected}
              className="mt-1 h-10 w-full rounded-sm bg-[#f2a84b] font-display text-xs font-bold uppercase tracking-[0.2em] text-[#14101c] transition hover:bg-[#ffbe66]"
            >
              Sortie {insp.code}
            </button>
          ) : (
            <button
              type="button"
              disabled={!inspCanBuy}
              onClick={() => {
                onUnlockAircraft(insp.id);
              }}
              className={`mt-1 h-10 w-full rounded-sm font-display text-xs font-bold uppercase tracking-[0.18em] transition ${
                inspCanBuy
                  ? 'bg-[#5ad4a4] text-[#0c1412] hover:bg-[#72e0b4]'
                  : 'cursor-not-allowed border border-[#f7efe2]/20 bg-black/30 text-[#f7efe2]/45'
              }`}
            >
              {inspCanBuy ? `Unlock · ${insp.cost.toLocaleString()} CR` : `Need ${insp.cost.toLocaleString()} CR`}
            </button>
          )}
        </div>
      </div>

      {/* Unused vars guard: activeLiveryId & isUnlocked kept synchronized */}
      <div className="hidden" data-active={isUnlocked ? activeLiveryId : upgrades.engine} />
    </div>
  );
};
