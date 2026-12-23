/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { CanvasHUD } from './components/CanvasHUD';
import { HangarModal } from './components/HangarModal';
import { MissionsModal } from './components/MissionsModal';
import { DebriefModal, PauseModal } from './components/PauseAndDebrief';
import { SettingsModal } from './components/SettingsModal';
import { TitleScreen } from './components/TitleScreen';
import { TouchControls } from './components/TouchControls';
import { FlightEngine } from './engine/flightEngine';
import { AIRCRAFT_BY_ID } from './game/catalog';
import {
  createDefaultSave,
  loadSaveData,
  persistSaveData,
  unlockAircraft,
  upgradeAircraftStat,
} from './game/progression';
import {
  AircraftId,
  GameScreen,
  HudSnapshot,
  MissionType,
  SaveData,
  UpgradeLevels,
} from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FlightEngine | null>(null);

  const [save, setSave] = useState<SaveData>(() => createDefaultSave());
  const [screen, setScreen] = useState<GameScreen>('title');
  const [prevScreen, setPrevScreen] = useState<GameScreen>('title');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [lastMissionId, setLastMissionId] = useState<MissionType>('dogfight');
  const saveRef = useRef<SaveData>(save);

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const applySave = useCallback((next: SaveData) => {
    saveRef.current = next;
    setSave(next);
    engineRef.current?.updateSave(next);
    void persistSaveData(next);
  }, []);

  const handleMissionComplete = useCallback(
    (res: {
      victory: boolean;
      missionId: MissionType;
      score: number;
      timeSec: number;
      kills: number;
      groundKills: number;
      creditsEarned: number;
      newAchievements: string[];
      missilesFired: number;
      barrelRolls: number;
      topSpeedKnots: number;
      maxAltitudeFt: number;
    }) => {
      const cur = saveRef.current;
      const existing = cur.completedMissions[res.missionId];
      const nextCompleted = res.victory
        ? {
            ...cur.completedMissions,
            [res.missionId]: {
              bestScore: Math.max(existing?.bestScore ?? 0, res.score),
              bestTimeSec: existing ? Math.min(existing.bestTimeSec, res.timeSec) : res.timeSec,
              completions: (existing?.completions ?? 0) + 1,
            },
          }
        : cur.completedMissions;

      const nextAch = Array.from(new Set([...cur.achievements, ...res.newAchievements]));
      const nextSave: SaveData = {
        ...cur,
        credits: cur.credits + res.creditsEarned,
        completedMissions: nextCompleted,
        achievements: nextAch,
        stats: {
          ...cur.stats,
          totalFlightTimeSec: cur.stats.totalFlightTimeSec + res.timeSec,
          totalKills: cur.stats.totalKills + res.kills,
          groundKills: cur.stats.groundKills + res.groundKills,
          missilesFired: cur.stats.missilesFired + res.missilesFired,
          missionsCompleted: cur.stats.missionsCompleted + (res.victory ? 1 : 0),
          bossesDefeated:
            cur.stats.bossesDefeated + (res.victory && res.missionId === 'boss' ? 1 : 0),
          barrelRolls: cur.stats.barrelRolls + res.barrelRolls,
          bestSurvivalSec:
            res.missionId === 'survival'
              ? Math.max(cur.stats.bestSurvivalSec, res.timeSec)
              : cur.stats.bestSurvivalSec,
          topSpeedKnots: Math.max(cur.stats.topSpeedKnots, res.topSpeedKnots),
          maxAltitudeFt: Math.max(cur.stats.maxAltitudeFt, res.maxAltitudeFt),
        },
      };
      applySave(nextSave);
    },
    [applySave]
  );

  // Mount Three.js FlightEngine once in isolated container
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    const engine = new FlightEngine(container, saveRef.current, {
      onHudUpdate: (snap) => setHud(snap),
      onMissionComplete: handleMissionComplete,
      onScreenChange: (s) => setScreen(s),
    });
    engineRef.current = engine;
    document.body.dataset.state = 'title';

    // Load persisted save asynchronously & sync engine
    void loadSaveData().then((loaded) => {
      if (cancelled) return;
      saveRef.current = loaded;
      setSave(loaded);
      engine.updateSave(loaded);

      // Support ?autostart=1 for instant launch / verification
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        const m = (params.get('mission') as MissionType) || 'dogfight';
        setLastMissionId(m);
        engine.startMission(m);
      }
    });

    return () => {
      cancelled = true;
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleMissionComplete]);

  // Enter / Space shortcut on Title screen starts flight immediately
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (screen !== 'title') return;
      if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) {
        e.preventDefault();
        setLastMissionId('dogfight');
        engineRef.current?.startMission('dogfight');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen]);

  const startMission = useCallback((missionId: MissionType) => {
    setLastMissionId(missionId);
    engineRef.current?.startMission(missionId);
  }, []);

  const openScreen = useCallback(
    (next: GameScreen) => {
      setPrevScreen(screen);
      engineRef.current?.setScreen(next);
    },
    [screen]
  );

  const selectedSpec = AIRCRAFT_BY_ID[save.selectedAircraft];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0e0c18]">
      {/* Isolated full-viewport 3D WebGL canvas */}
      <div ref={mountRef} className="fixed inset-0" />

      {screen === 'title' && (
        <TitleScreen
          credits={save.credits}
          selectedAircraftName={selectedSpec.name}
          selectedAircraftCode={selectedSpec.code}
          onPlay={() => startMission('dogfight')}
          onOpenMissions={() => openScreen('missions')}
          onOpenHangar={() => openScreen('hangar')}
          onOpenSettings={() => openScreen('settings')}
        />
      )}

      {screen === 'hangar' && (
        <HangarModal
          save={save}
          onBack={() => engineRef.current?.setScreen('title')}
          onFlySelected={() => startMission(lastMissionId)}
          onSelectAircraft={(id: AircraftId) =>
            applySave({ ...saveRef.current, selectedAircraft: id })
          }
          onUnlockAircraft={(id: AircraftId) => {
            const updated = unlockAircraft(saveRef.current, id);
            applySave(updated);
          }}
          onSelectLivery={(aircraftId, liveryId) =>
            applySave({
              ...saveRef.current,
              selectedLiveries: {
                ...saveRef.current.selectedLiveries,
                [aircraftId]: liveryId,
              },
            })
          }
          onUpgradeStat={(aircraftId, stat: keyof UpgradeLevels) => {
            const updated = upgradeAircraftStat(saveRef.current, aircraftId, stat);
            applySave(updated);
          }}
        />
      )}

      {screen === 'missions' && (
        <MissionsModal
          save={save}
          onBack={() => engineRef.current?.setScreen('title')}
          onLaunch={(mId) => startMission(mId)}
          onUpdateEnv={(patch) => applySave({ ...saveRef.current, ...patch })}
          onUpdateFlightMode={(mode) =>
            applySave({
              ...saveRef.current,
              controls: { ...saveRef.current.controls, flightMode: mode },
            })
          }
        />
      )}

      {screen === 'settings' && (
        <SettingsModal
          save={save}
          onBack={() =>
            engineRef.current?.setScreen(prevScreen === 'settings' ? 'title' : prevScreen)
          }
          onUpdateGraphics={(graphics) => applySave({ ...saveRef.current, graphics })}
          onUpdateControls={(controls) => applySave({ ...saveRef.current, controls })}
          onUpdateAudio={(audio) => applySave({ ...saveRef.current, audio })}
          onResetSave={() => applySave(createDefaultSave())}
        />
      )}

      {screen === 'playing' && hud && (
        <>
          <CanvasHUD
            hud={hud}
            minimalHud={save.graphics.minimalHud}
            cockpitLayout={save.graphics.cockpitLayout}
            muted={!save.audio.enabled}
            onCycleCamera={() => engineRef.current?.cycleCamera()}
            onCycleWeapon={() => engineRef.current?.cycleWeapon()}
            onSelectWeapon={(w) => engineRef.current?.selectWeapon(w)}
            onBarrelRoll={() => engineRef.current?.triggerBarrelRoll()}
            onToggleGear={() => engineRef.current?.triggerToggleGear()}
            onToggleMute={() =>
              applySave({
                ...saveRef.current,
                audio: { ...saveRef.current.audio, enabled: !saveRef.current.audio.enabled },
              })
            }
            onPause={() => openScreen('paused')}
            onDeployFlare={() => engineRef.current?.deployFlare()}
          />
          <TouchControls
            leftHanded={save.controls.leftHandedTouch}
            scale={save.controls.joystickScale}
            onChange={(patch) => engineRef.current?.setTouchInput(patch)}
            onFireMissile={() => engineRef.current?.fireSecondaryWeapon()}
            onDeployFlare={() => engineRef.current?.deployFlare()}
            onBarrelRoll={() => engineRef.current?.triggerBarrelRoll()}
            onLockTarget={() => engineRef.current?.manualLockTarget()}
          />
        </>
      )}

      {screen === 'paused' && (
        <PauseModal
          onResume={() => engineRef.current?.setScreen('playing')}
          onRestart={() => startMission(lastMissionId)}
          onOpenSettings={() => openScreen('settings')}
          onOpenHangar={() => openScreen('hangar')}
          onMainMenu={() => engineRef.current?.setScreen('title')}
        />
      )}

      {screen === 'gameover' && hud && (
        <DebriefModal
          hud={hud}
          onPlayAgain={() => startMission(lastMissionId)}
          onNextMission={(nextId) => startMission(nextId)}
          onOpenHangar={() => openScreen('hangar')}
          onMainMenu={() => engineRef.current?.setScreen('title')}
        />
      )}
    </div>
  );
}
