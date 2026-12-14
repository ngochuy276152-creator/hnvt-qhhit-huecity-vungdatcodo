import { audios, type HueMediaItem } from 'virtual:hue-media';

/**
 * Background music & ambient soundscape controller for Huế City Explorer.
 *
 * Plays audio files placed in the `AMTHANH/` folder (discovered via `virtual:hue-media`)
 * and provides built-in procedural Web Audio Huế soundscapes so music selection and
 * volume controls always work cleanly without missing-file errors.
 */

export interface MusicTrackOption {
  id: string;
  labelVi: string;
  labelEn: string;
  source: 'off' | 'file' | 'synth';
  url?: string;
}

const STORAGE_TRACK_KEY = 'hue-music-track';
const STORAGE_VOL_KEY = 'hue-music-vol';
const STORAGE_MUTED_KEY = 'hue-music-muted';

const BUILTIN_TRACKS: MusicTrackOption[] = [
  { id: 'off', labelVi: 'Tắt nhạc nền', labelEn: 'Music off', source: 'off' },
  { id: 'synth:nhanhac', labelVi: 'Nhã nhạc & Chuông chùa', labelEn: 'Court chimes & temple bell', source: 'synth' },
  { id: 'synth:river', labelVi: 'Sóng nước Sông Hương', labelEn: 'Perfume River breeze', source: 'synth' },
  { id: 'synth:rain', labelVi: 'Mưa rơi Cố đô', labelEn: 'Imperial City rain', source: 'synth' },
];

const readStore = (key: string): string | null => {
  try { return localStorage.getItem(key); } catch { return null; }
};

const writeStore = (key: string, value: string): void => {
  try { localStorage.setItem(key, value); } catch { /* ignore private mode */ }
};

// Huế pentatonic scale (C4, D4, F4, G4, A4, C5, D5, F5) for gentle procedural chimes.
const HUE_PENTATONIC_HZ = [261.63, 293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 698.46];

export function createMusicController() {
  const fileTracks: MusicTrackOption[] = audios.map((item: HueMediaItem) => ({
    id: `file:${item.file}`,
    labelVi: item.name,
    labelEn: item.name,
    source: 'file',
    url: item.url,
  }));

  const tracks: MusicTrackOption[] = [
    BUILTIN_TRACKS[0],
    ...fileTracks,
    ...BUILTIN_TRACKS.slice(1),
  ];

  const defaultTrackId = fileTracks.length > 0 ? fileTracks[0].id : 'synth:nhanhac';
  const savedTrack = readStore(STORAGE_TRACK_KEY);
  let currentTrackId = savedTrack && tracks.some((t) => t.id === savedTrack) ? savedTrack : defaultTrackId;

  const savedVolRaw = Number(readStore(STORAGE_VOL_KEY));
  let volume = Number.isFinite(savedVolRaw) ? Math.max(0, Math.min(1, savedVolRaw)) : 0.45;
  let muted = readStore(STORAGE_MUTED_KEY) === '1';
  let pausedForVideo = false;
  let userEngaged = false;
  let playing = false;

  let htmlAudio: HTMLAudioElement | null = null;
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let synthTimer: number | null = null;
  let synthNodes: AudioNode[] = [];
  const listeners = new Set<() => void>();

  const emit = () => listeners.forEach((fn) => fn());
  const effectiveVolume = () => (muted || pausedForVideo || currentTrackId === 'off' ? 0 : volume);

  function ensureAudioElement(): HTMLAudioElement {
    if (!htmlAudio) {
      htmlAudio = new Audio();
      htmlAudio.loop = true;
      htmlAudio.preload = 'metadata';
      htmlAudio.addEventListener('error', () => {
        console.warn('[hue] audio file failed to play, falling back silently');
        playing = false;
        emit();
      });
    }
    return htmlAudio;
  }

  function stopSynth(): void {
    if (synthTimer !== null) {
      window.clearInterval(synthTimer);
      synthTimer = null;
    }
    for (const node of synthNodes) {
      try {
        if ('stop' in node && typeof (node as AudioBufferSourceNode).stop === 'function') {
          (node as AudioBufferSourceNode).stop();
        }
        node.disconnect();
      } catch { /* already stopped */ }
    }
    synthNodes = [];
  }

  function stopFileAudio(): void {
    if (htmlAudio) {
      htmlAudio.pause();
    }
  }

  function ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = effectiveVolume();
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function createNoiseBuffer(audioCtx: AudioContext, durationSec = 3): AudioBuffer {
    const length = Math.floor(audioCtx.sampleRate * durationSec);
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.03 * white) / 1.03;
      data[i] = lastOut * 2.8;
    }
    return buffer;
  }

  function playBellNote(audioCtx: AudioContext, dest: AudioNode, freq: number, gainPeak: number, decaySec: number): void {
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const overtone = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2.0, now);

    const overGain = audioCtx.createGain();
    overGain.gain.setValueAtTime(0.18, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + decaySec);

    osc.connect(gain);
    overtone.connect(overGain);
    overGain.connect(gain);
    gain.connect(dest);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + decaySec + 0.05);
    overtone.stop(now + decaySec + 0.05);
  }

  function startSynth(kind: string): void {
    stopSynth();
    const audioCtx = ensureAudioContext();
    if (!audioCtx || !masterGain) return;

    masterGain.gain.setTargetAtTime(effectiveVolume(), audioCtx.currentTime, 0.08);

    if (kind === 'synth:nhanhac') {
      // Warm continuous C–G–D pentatonic ambient pad filtered gently so it flows smoothly across scenes.
      const padFilter = audioCtx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = 520;
      padFilter.Q.value = 0.5;

      const padGain = audioCtx.createGain();
      padGain.gain.value = 0.085;
      padFilter.connect(padGain);
      padGain.connect(masterGain);

      const droneNotes = [130.81, 196.0, 293.66]; // C3, G3, D4
      const oscs = droneNotes.map((hz, idx) => {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = idx === 2 ? 'triangle' : 'sine';
        osc.frequency.value = hz;
        g.gain.value = idx === 2 ? 0.25 : 0.45;
        osc.connect(g);
        g.connect(padFilter);
        osc.start();
        synthNodes.push(osc, g);
        return osc;
      });

      // Gentle slow breathing LFO on the pad filter so the ambience feels alive.
      const breath = audioCtx.createOscillator();
      const breathGain = audioCtx.createGain();
      breath.frequency.value = 0.11;
      breathGain.gain.value = 160;
      breath.connect(breathGain);
      breathGain.connect(padFilter.frequency);
      breath.start();
      synthNodes.push(padFilter, padGain, breath, breathGain, ...oscs);

      let step = 0;
      const triggerPhrase = () => {
        if (!ctx || !masterGain || currentTrackId !== 'synth:nhanhac' || pausedForVideo || muted) return;
        const note = HUE_PENTATONIC_HZ[(step * 3 + (step % 2)) % HUE_PENTATONIC_HZ.length];
        playBellNote(ctx, masterGain, note, 0.12, 3.4);
        if (step % 4 === 0) {
          playBellNote(ctx, masterGain, 196.0, 0.095, 4.6);
        }
        step++;
      };
      triggerPhrase();
      synthTimer = window.setInterval(triggerPhrase, 2200);
    } else if (kind === 'synth:river') {
      const src = audioCtx.createBufferSource();
      src.buffer = createNoiseBuffer(audioCtx, 4);
      src.loop = true;

      const filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.Q.value = 0.7;

      const lfo = audioCtx.createOscillator();
      const lfoGain = audioCtx.createGain();
      lfo.frequency.value = 0.16;
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      const riverGain = audioCtx.createGain();
      riverGain.gain.value = 0.24;

      src.connect(filter);
      filter.connect(riverGain);
      riverGain.connect(masterGain);
      src.start();
      lfo.start();
      synthNodes.push(src, filter, lfo, lfoGain, riverGain);

      let step = 0;
      synthTimer = window.setInterval(() => {
        if (!ctx || !masterGain || currentTrackId !== 'synth:river' || pausedForVideo || muted) return;
        if (step % 2 === 0) {
          const note = HUE_PENTATONIC_HZ[(step + 2) % HUE_PENTATONIC_HZ.length] * 1.5;
          playBellNote(ctx, masterGain, note, 0.045, 2.4);
        }
        step++;
      }, 2800);
    } else if (kind === 'synth:rain') {
      const src = audioCtx.createBufferSource();
      src.buffer = createNoiseBuffer(audioCtx, 3);
      src.loop = true;

      const band = audioCtx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1150;
      band.Q.value = 0.45;

      const rainGain = audioCtx.createGain();
      rainGain.gain.value = 0.18;

      src.connect(band);
      band.connect(rainGain);
      rainGain.connect(masterGain);
      src.start();
      synthNodes.push(src, band, rainGain);
    }
  }

  function applyPlaybackState(): void {
    const track = tracks.find((t) => t.id === currentTrackId) || tracks[0];
    const targetVol = effectiveVolume();

    if (htmlAudio) htmlAudio.volume = targetVol;
    if (ctx && masterGain) {
      masterGain.gain.setTargetAtTime(targetVol, ctx.currentTime, 0.06);
    }

    if (track.source === 'off' || muted || pausedForVideo || volume <= 0 || !userEngaged) {
      stopFileAudio();
      stopSynth();
      playing = false;
      emit();
      return;
    }

    if (track.source === 'file' && track.url) {
      stopSynth();
      const el = ensureAudioElement();
      const nextSrc = new URL(track.url, location.href).href;
      if (el.src !== nextSrc) el.src = nextSrc;
      el.volume = targetVol;
      if (el.paused) {
        void el.play().then(() => {
          playing = true;
          emit();
        }).catch(() => {
          playing = false;
          emit();
        });
      } else {
        playing = true;
        emit();
      }
      return;
    }

    if (track.source === 'synth') {
      stopFileAudio();
      const audioCtx = ensureAudioContext();
      if (synthNodes.length === 0) startSynth(track.id);
      if (audioCtx && audioCtx.state === 'suspended') {
        void audioCtx.resume().then(() => {
          if (!pausedForVideo && !muted && currentTrackId === track.id) {
            playing = true;
            emit();
          }
        }).catch(() => {});
      }
      playing = !!(audioCtx && audioCtx.state === 'running');
      emit();
    }
  }

  function unlockAndPlay(): void {
    userEngaged = true;
    applyPlaybackState();
  }

  function handleGlobalGesture(event: Event): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest?.('#video-modal')) return;
    const needsResume =
      !userEngaged ||
      (!muted && !pausedForVideo && currentTrackId !== 'off' && volume > 0 && (
        (ctx && ctx.state === 'suspended') ||
        (htmlAudio && htmlAudio.paused) ||
        !playing
      ));
    if (needsResume) unlockAndPlay();
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', handleGlobalGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', handleGlobalGesture, { capture: true, passive: true });
    window.addEventListener('keydown', handleGlobalGesture, { capture: true, passive: true });
  }

  function setTrack(trackId: string): void {
    if (!tracks.some((t) => t.id === trackId)) return;
    currentTrackId = trackId;
    writeStore(STORAGE_TRACK_KEY, trackId);
    if (trackId !== 'off' && muted) {
      muted = false;
      writeStore(STORAGE_MUTED_KEY, '0');
    }
    stopSynth();
    userEngaged = true;
    applyPlaybackState();
  }

  function setVolume(nextVol: number): void {
    volume = Math.max(0, Math.min(1, nextVol));
    writeStore(STORAGE_VOL_KEY, String(volume));
    if (volume > 0 && muted) {
      muted = false;
      writeStore(STORAGE_MUTED_KEY, '0');
    }
    userEngaged = true;
    applyPlaybackState();
  }

  function toggleMute(): void {
    muted = !muted;
    writeStore(STORAGE_MUTED_KEY, muted ? '1' : '0');
    userEngaged = true;
    applyPlaybackState();
  }

  function setVideoActive(active: boolean): void {
    pausedForVideo = active;
    applyPlaybackState();
  }

  return {
    tracks,
    get hasFolderAudio() { return fileTracks.length > 0; },
    get trackId() { return currentTrackId; },
    get volume() { return volume; },
    get muted() { return muted; },
    get playing() { return playing; },
    unlockAndPlay,
    setTrack,
    setVolume,
    toggleMute,
    setVideoActive,
    onChange(fn: () => void) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
