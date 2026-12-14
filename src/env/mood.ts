import * as THREE from 'three';
import { MOODS, SUN_DIRS } from '../config.ts';
import { shared } from '../geo/materials.ts';
import { computeNightFactor, computeMoonDirection } from './celestial.ts';

const COLOR_KEYS = ['skyTop', 'skyHorizon', 'skyBelow', 'sunGlow', 'fog', 'sunColor', 'hemiSky', 'hemiGround', 'waterDeep', 'waterShallow'] as const;
const NUM_KEYS = ['fogDensity', 'sunI', 'hemiI', 'hemiEnv', 'envI', 'shadow', 'glow', 'exposure', 'sunDisk'] as const;

const MOOD_CFG = {
  initialFogDensity: 0.0001,
  inkSunReduction: 0.22,
  inkShadowReduction: 0.25,
  inkHemiBoost: 0.45,
  windBase: 0.55,
  windRainBoost: 1.1,
  rainVisibleThreshold: 0.01,
  defaultShowerSeconds: 55,
  settleEpsilon: 0.002,
  timeLerpRate: 1.3,
  rainStartRate: 0.9,
  rainClearRate: 0.5,
  rainTintDay: [0.8, 0.85, 0.92] as const,
  rainTintNight: [0.55, 0.6, 0.8] as const,
} as const;

const presets: Record<string, any> = {};
for (const [name, moodDef] of Object.entries(MOODS)) {
  presets[name] = { ...moodDef };
  for (const key of COLOR_KEYS) presets[name][key] = new THREE.Color((moodDef as any)[key]);
}

export type WeatherMode = 'sunny' | 'rain' | 'mist';

// Two independent dials: time of day (0 morning → 1 afternoon → 2 evening) and weather (sunny / rain / mist).
export function createMood({ scene, renderer, sun, hemi, sky, water, rain, ibl = null }: any) {
  // the model opens at golden hour (1) in Summer (season 1); seasons: 0 Spring/Tết, 1 Summer, 2 Autumn, 3 Winter
  const state = {
    time: 1,
    rain: 0,
    mist: 0,
    timeTarget: 1,
    rainTarget: 0,
    mistTarget: 0,
    weather: 'sunny' as WeatherMode,
    showerEnds: 0,
    look: 0,
    season: 1,
    spring: 0,
    autumn: 0,
    winter: 0,
  }; // look: 0 realistic, 1 illustrated
  const cur: Record<string, any> = {};
  for (const key of COLOR_KEYS) cur[key] = new THREE.Color();

  const clearColor = new THREE.Color();
  const rainColor = new THREE.Color();
  const mistFogColor = new THREE.Color('#dfe6ec');
  const nightMistFogColor = new THREE.Color('#4d466d');
  const dirs: Record<string, THREE.Vector3> = Object.fromEntries(
    Object.entries(SUN_DIRS).map(([key, vec]) => [key, new THREE.Vector3(...(vec as [number, number, number])).normalize()]),
  );
  const sunDir = dirs.day.clone();
  const moonDir = new THREE.Vector3();
  computeMoonDirection(moonDir);
  scene.fog = new THREE.FogExp2(0xffffff, MOOD_CFG.initialFogDensity);
  sky.uniforms.uSunDir.value.copy(sunDir);
  sky.uniforms.uMoonDir?.value.copy(moonDir);
  for (const waterUniforms of water.sets) {
    waterUniforms.uSunDir.value.copy(sunDir);
    waterUniforms.uMoonDir?.value.copy(moonDir);
  }

  function interpolateMood() {
    const rainMix = state.rain;
    const mistMix = state.mist;
    const isLate = state.time > 1;
    const phaseMix = isLate ? state.time - 1 : state.time;
    const clearFrom = isLate ? presets.afternoon : presets.day;
    const clearTo = isLate ? presets.night : presets.afternoon;
    const rainFrom = presets.rain;
    const rainTo = isLate ? presets.nightRain : presets.rain;

    for (const key of COLOR_KEYS) {
      clearColor.copy(clearFrom[key]).lerp(clearTo[key], phaseMix);
      rainColor.copy(rainFrom[key]).lerp(rainTo[key], phaseMix);
      cur[key].copy(clearColor).lerp(rainColor, rainMix);
    }
    for (const key of NUM_KEYS) {
      const clearVal = clearFrom[key] + (clearTo[key] - clearFrom[key]) * phaseMix;
      const rainVal = rainFrom[key] + (rainTo[key] - rainFrom[key]) * phaseMix;
      cur[key] = clearVal + (rainVal - clearVal) * rainMix;
    }

    if (mistMix > 0.001) {
      const targetFog = isLate ? clearColor.copy(mistFogColor).lerp(nightMistFogColor, phaseMix) : mistFogColor;
      cur.fog.lerp(targetFog, mistMix * 0.72);
      cur.skyHorizon.lerp(targetFog, mistMix * 0.65);
      cur.fogDensity = cur.fogDensity + mistMix * 0.00046;
      cur.sunDisk = cur.sunDisk * (1 - mistMix * 0.65);
      cur.sunI = cur.sunI * (1 - mistMix * 0.35);
      cur.shadow = cur.shadow * (1 - mistMix * 0.4);
    }

    sunDir.copy(isLate ? dirs.afternoon : dirs.day).lerp(isLate ? dirs.night : dirs.afternoon, phaseMix).normalize();
    return { rainMix, mistMix, nightMix: isLate ? phaseMix : 0 };
  }

  function apply() {
    const { rainMix, mistMix, nightMix } = interpolateMood();
    const inkMix = state.look;

    sky.uniforms.uSunDir.value.copy(sunDir);
    for (const waterUniforms of water.sets) waterUniforms.uSunDir.value.copy(sunDir);

    scene.fog.color.copy(cur.fog);
    scene.fog.density = cur.fogDensity;
    sun.color.copy(cur.sunColor);
    // the illustrated look is lit evenly, like a drawing: less sun, more fill, shade laid in as a light wash
    sun.intensity = cur.sunI * (1 - MOOD_CFG.inkSunReduction * inkMix);
    sun.shadow.intensity = cur.shadow * (1 - MOOD_CFG.inkShadowReduction * inkMix);
    hemi.color.copy(cur.hemiSky);
    hemi.groundColor.copy(cur.hemiGround);
    hemi.intensity = (ibl ? cur.hemiEnv : cur.hemiI) * (1 + MOOD_CFG.inkHemiBoost * inkMix);
    if (ibl) scene.environmentIntensity = cur.envI;
    renderer.toneMappingExposure = cur.exposure;

    const celestial = computeNightFactor(state.time, Math.max(rainMix, mistMix * 0.6));

    const skyUniforms = sky.uniforms;
    skyUniforms.uTop.value.copy(cur.skyTop);
    skyUniforms.uHorizon.value.copy(cur.skyHorizon);
    skyUniforms.uBelow.value.copy(cur.skyBelow);
    skyUniforms.uGlow.value.copy(cur.sunGlow);
    skyUniforms.uFog.value.copy(cur.fog);
    skyUniforms.uSunDisk.value = cur.sunDisk;
    skyUniforms.uHaze.value = Math.max(rainMix, mistMix * 0.85);
    if (skyUniforms.uStarVis) skyUniforms.uStarVis.value = celestial.starVisibility;
    if (skyUniforms.uMoonVis) skyUniforms.uMoonVis.value = celestial.moonVisibility;
    if (skyUniforms.uSunVis) skyUniforms.uSunVis.value = celestial.sunVisibility;
    if (skyUniforms.uMilkyVis) skyUniforms.uMilkyVis.value = celestial.milkyWayVisibility;
    if (skyUniforms.uNightDeep) skyUniforms.uNightDeep.value = celestial.skyDeepness;

    for (const waterUniforms of water.sets) {
      waterUniforms.uDeep.value.copy(cur.waterDeep);
      waterUniforms.uShallow.value.copy(cur.waterShallow);
      waterUniforms.uSkyTop.value.copy(cur.skyTop);
      waterUniforms.uSkyHorizon.value.copy(cur.skyHorizon);
      waterUniforms.uSunCol.value.copy(cur.sunColor);
      waterUniforms.uSunDisk.value = cur.sunDisk;
      if (waterUniforms.uMoonVis) waterUniforms.uMoonVis.value = celestial.moonVisibility;
      waterUniforms.uFog.value.copy(cur.fog);
      waterUniforms.uFogDensity.value = cur.fogDensity;
      waterUniforms.uRain.value = rainMix;
      waterUniforms.uGlow.value = cur.glow;
      waterUniforms.uLook.value = inkMix;
    }

    shared.uGlow.value = cur.glow;
    shared.uWet.value = rainMix;
    shared.uSunDir.value.copy(sunDir);
    shared.uSunI.value = cur.sunI * cur.sunDisk;
    shared.uWind.value = MOOD_CFG.windBase + rainMix * MOOD_CFG.windRainBoost;

    rain.uniforms.uRain.value = rainMix;
    rain.mesh.visible = rainMix > MOOD_CFG.rainVisibleThreshold;
    rain.uniforms.uTint.value
      .setRGB(...MOOD_CFG.rainTintDay)
      .lerp(clearColor.setRGB(...MOOD_CFG.rainTintNight), nightMix);
  }

  const listeners = new Set<(state: any) => void>();
  const emit = () => listeners.forEach((fn) => fn(state));
  let simTime = 0;

  function setWeather(mode: WeatherMode, seconds = MOOD_CFG.defaultShowerSeconds) {
    state.weather = mode;
    if (mode === 'rain') {
      state.rainTarget = 1;
      state.mistTarget = 0;
      state.showerEnds = simTime + seconds;
    } else if (mode === 'mist') {
      state.rainTarget = 0;
      state.mistTarget = 1;
      state.showerEnds = 0;
    } else {
      state.rainTarget = 0;
      state.mistTarget = 0;
      state.showerEnds = 0;
    }
    emit();
  }

  return {
    state,
    cur,
    sunDir,
    onChange: (fn: (state: any) => void) => listeners.add(fn),
    setTime(index: number) { state.timeTarget = Math.max(0, Math.min(2, index)); emit(); },
    setSeason(index: number) { state.season = Math.max(0, Math.min(3, Math.round(index))); emit(); },
    setWeather,
    // A shower passes on its own unless the visitor ends it first.
    setRain(on: boolean, seconds = MOOD_CFG.defaultShowerSeconds) {
      setWeather(on ? 'rain' : 'sunny', seconds);
    },
    update(dt: number, time: number) {
      simTime = time;
      if (state.rainTarget && state.showerEnds && time > state.showerEnds) {
        state.rainTarget = 0;
        state.weather = 'sunny';
        state.showerEnds = 0;
        emit();
      }
      const approach = (current: number, target: number, rate: number) => (
        Math.abs(target - current) < MOOD_CFG.settleEpsilon ? target : current + (target - current) * Math.min(1, dt * rate)
      );
      state.time = approach(state.time, state.timeTarget, MOOD_CFG.timeLerpRate);
      state.rain = approach(state.rain, state.rainTarget, state.rainTarget ? MOOD_CFG.rainStartRate : MOOD_CFG.rainClearRate);
      state.mist = approach(state.mist, state.mistTarget, 0.9);
      state.spring = approach(state.spring, state.season === 0 ? 1 : 0, 2.2);
      state.autumn = approach(state.autumn, state.season === 2 ? 1 : 0, 2.2);
      state.winter = approach(state.winter, state.season === 3 ? 1 : 0, 2.2);
      shared.uSpring.value = state.spring;
      shared.uAutumn.value = state.autumn;
      shared.uWinter.value = state.winter;
      sky.uniforms.uTime.value = time;
      for (const waterUniforms of water.sets) waterUniforms.uTime.value = time;
      rain.uniforms.uTime.value = time;
      shared.uTime.value = time;
      apply();
      if (ibl) ibl.update(cur, sunDir, dt);
    },
  };
}
