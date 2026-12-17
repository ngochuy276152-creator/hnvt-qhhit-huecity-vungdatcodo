import { audios, type HueMediaItem } from 'virtual:hue-media';

/**
 * Background music & ambient soundscape controller for Huế City Explorer.
 *
 * Combines:
 *  - Local audio files in `AMTHANH/` (`source: 'file'`)
 *  - YouTube Huế songs & royal court / folk heritage audio (`source: 'youtube'`)
 *  - Built-in procedural Web Audio Huế soundscapes (`source: 'synth'`)
 */

export type MusicGroup = 'system' | 'file' | 'songs' | 'heritage' | 'synth';

export interface MusicTrackOption {
  id: string;
  labelVi: string;
  labelEn: string;
  source: 'off' | 'file' | 'youtube' | 'synth';
  group: MusicGroup;
  url?: string;
  ytId?: string;
  channel?: string;
}

const STORAGE_TRACK_KEY = 'hue-music-track';
const STORAGE_VOL_KEY = 'hue-music-vol';
const STORAGE_MUTED_KEY = 'hue-music-muted';

const YOUTUBE_MUSIC_TRACKS: MusicTrackOption[] = [
  // Ca khúc xứ Huế (Songs)
  {
    id: 'yt:aRjg6oSrY7U',
    labelVi: 'Nàng Thơ Xứ Huế — Thùy Chi',
    labelEn: 'Nàng Thơ Xứ Huế — Thùy Chi',
    source: 'youtube',
    group: 'songs',
    ytId: 'aRjg6oSrY7U',
    channel: 'THÙY CHI OFFICIAL',
  },
  {
    id: 'yt:YbyMFs4lI-k',
    labelVi: 'Huế Tình Yêu Của Tôi — Vân Khánh',
    labelEn: 'Huế Tình Yêu Của Tôi — Vân Khánh',
    source: 'youtube',
    group: 'songs',
    ytId: 'YbyMFs4lI-k',
    channel: 'Ca Sĩ Vân Khánh',
  },
  {
    id: 'yt:GeolmbjYsOY',
    labelVi: 'Một Câu Hò Sông Hương — Thảo Nguyên Bolero',
    labelEn: 'Một Câu Hò Sông Hương — Thảo Nguyên Bolero',
    source: 'youtube',
    group: 'songs',
    ytId: 'GeolmbjYsOY',
    channel: 'Thảo Nguyên Bolero',
  },
  {
    id: 'yt:CgtEKBEQlm8',
    labelVi: 'Huế Xưa — Phan Ý Linh',
    labelEn: 'Huế Xưa — Phan Ý Linh',
    source: 'youtube',
    group: 'songs',
    ytId: 'CgtEKBEQlm8',
    channel: 'Ý Linh Official',
  },
  {
    id: 'yt:Fz52jaFmdrM',
    labelVi: 'Thương Về Cố Đô — Kim Chi',
    labelEn: 'Thương Về Cố Đô — Kim Chi',
    source: 'youtube',
    group: 'songs',
    ytId: 'Fz52jaFmdrM',
    channel: 'Hoanhon Music',
  },
  {
    id: 'yt:liIMMqRV8Xw',
    labelVi: 'Chiều Trên Phá Tam Giang — Khánh Ly',
    labelEn: 'Chiều Trên Phá Tam Giang — Khánh Ly',
    source: 'youtube',
    group: 'songs',
    ytId: 'liIMMqRV8Xw',
    channel: 'Ca Sĩ Khánh Ly',
  },
  // Nhã nhạc, Múa cung đình & Ca Huế (Heritage Court & Folk Music)
  {
    id: 'yt:FTsb1zlnj7o',
    labelVi: 'Hòa tấu Ca Huế: Lưu thủy, Kim tiền, Xuân phong, Long hổ',
    labelEn: 'Ca Huế Ensemble: Lưu thủy, Kim tiền, Xuân phong, Long hổ',
    source: 'youtube',
    group: 'heritage',
    ytId: 'FTsb1zlnj7o',
    channel: 'HUE CAPITAL',
  },
  {
    id: 'yt:QQvo73507_I',
    labelVi: 'Ca Huế Trên Sông Hương (Thuyền Rồng)',
    labelEn: 'Ca Huế on the Perfume River (Dragon Boat)',
    source: 'youtube',
    group: 'heritage',
    ytId: 'QQvo73507_I',
    channel: 'Phuong Nguyen',
  },
  {
    id: 'yt:YsYaqev7OIE',
    labelVi: 'Nhã Nhạc Cung Đình Huế (Di sản UNESCO)',
    labelEn: 'Huế Royal Court Music (Nhã Nhạc UNESCO)',
    source: 'youtube',
    group: 'heritage',
    ytId: 'YsYaqev7OIE',
    channel: '1001 Sắc thái Việt',
  },
  {
    id: 'yt:tz9cz99KV14',
    labelVi: 'Nhã Nhạc Cung Đình Huế Đương Đại',
    labelEn: 'Huế Royal Court Music — Contemporary Stage',
    source: 'youtube',
    group: 'heritage',
    ytId: 'tz9cz99KV14',
    channel: 'Miss Cosmo',
  },
  {
    id: 'yt:MIcOmPBn42Q',
    labelVi: 'Lục Cúng Hoa Đăng — Duyệt Thị Đường',
    labelEn: 'Lục Cúng Hoa Đăng — Duyệt Thị Đường Royal Theatre',
    source: 'youtube',
    group: 'heritage',
    ytId: 'MIcOmPBn42Q',
    channel: 'THU PHƯƠNG OFFICIAL',
  },
  {
    id: 'yt:kiuLkdrb4FA',
    labelVi: 'Múa Cung Đình Huế — Nhạc lễ truyền thống',
    labelEn: 'Huế Royal Court Dance & Ceremonial Music',
    source: 'youtube',
    group: 'heritage',
    ytId: 'kiuLkdrb4FA',
    channel: 'VŨ ĐOÀN SWING - HUẾ',
  },
  {
    id: 'yt:ivIwXhZQaKo',
    labelVi: 'Ca Huế Trên Sông Hương (Thính phòng)',
    labelEn: 'Ca Huế Chamber Folk Music on the River',
    source: 'youtube',
    group: 'heritage',
    ytId: 'ivIwXhZQaKo',
    channel: 'Sao media',
  },
];

const BUILTIN_TRACKS: MusicTrackOption[] = [
  { id: 'off', labelVi: 'Tắt nhạc nền', labelEn: 'Music off', source: 'off', group: 'system' },
  { id: 'synth:nhanhac', labelVi: 'Nhã nhạc & Chuông chùa', labelEn: 'Court chimes & temple bell', source: 'synth', group: 'synth' },
  { id: 'synth:river', labelVi: 'Sóng nước Sông Hương', labelEn: 'Perfume River breeze', source: 'synth', group: 'synth' },
  { id: 'synth:rain', labelVi: 'Mưa rơi Cố đô', labelEn: 'Imperial City rain', source: 'synth', group: 'synth' },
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
    group: 'file',
    url: item.url,
  }));

  const tracks: MusicTrackOption[] = [
    BUILTIN_TRACKS[0],
    ...fileTracks,
    ...YOUTUBE_MUSIC_TRACKS,
    ...BUILTIN_TRACKS.slice(1),
  ];

  const playableTracks = tracks.filter((t) => t.source !== 'off');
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
  let ytIframe: HTMLIFrameElement | null = null;
  let ytLoadedId = '';
  let ytReady = false;
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let synthTimer: number | null = null;
  let synthNodes: AudioNode[] = [];
  const listeners = new Set<() => void>();

  const emit = () => listeners.forEach((fn) => fn());
  const effectiveVolume = () => (muted || pausedForVideo || currentTrackId === 'off' ? 0 : volume);

  function postYouTubeCmd(func: string, args: unknown[] = []): void {
    const win = ytIframe?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
    } catch { /* ignore cross-origin post failure */ }
  }

  function syncYouTubePlayback(): void {
    if (!ytIframe || !ytLoadedId) return;
    const targetVol = effectiveVolume();
    const volPct = Math.round(targetVol * 100);
    postYouTubeCmd('setVolume', [volPct]);
    if (targetVol <= 0 || !userEngaged || pausedForVideo || muted) {
      postYouTubeCmd('mute');
      postYouTubeCmd('pauseVideo');
    } else {
      postYouTubeCmd('unMute');
      postYouTubeCmd('setVolume', [volPct]);
      postYouTubeCmd('playVideo');
    }
  }

  function ensureYouTubeElement(): HTMLIFrameElement | null {
    if (typeof document === 'undefined') return null;
    if (!ytIframe) {
      ytIframe = document.createElement('iframe');
      ytIframe.id = 'music-yt-host';
      ytIframe.setAttribute('aria-hidden', 'true');
      ytIframe.tabIndex = -1;
      ytIframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
      ytIframe.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:2px;height:2px;opacity:0;pointer-events:none;border:0;';
      ytIframe.addEventListener('load', () => {
        if (!ytLoadedId) return;
        ytReady = true;
        // Ask YouTube IFrame API to start sending events & sync volume cleanly.
        try {
          ytIframe?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 'hue-music' }), '*');
        } catch { /* ignore */ }
        syncYouTubePlayback();
      });
      document.body.appendChild(ytIframe);
    }
    return ytIframe;
  }

  function stopYouTubeAudio(unload = false): void {
    if (!ytIframe) return;
    postYouTubeCmd('pauseVideo');
    if (unload && ytLoadedId) {
      ytLoadedId = '';
      ytReady = false;
      ytIframe.removeAttribute('src');
    }
  }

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

    if (track.source !== 'youtube') {
      stopYouTubeAudio(true);
    }

    if (track.source === 'off' || muted || pausedForVideo || volume <= 0 || !userEngaged) {
      stopFileAudio();
      stopSynth();
      if (track.source === 'youtube') stopYouTubeAudio(false);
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

    if (track.source === 'youtube' && track.ytId) {
      stopFileAudio();
      stopSynth();
      const iframe = ensureYouTubeElement();
      if (!iframe) {
        playing = false;
        emit();
        return;
      }
      if (ytLoadedId !== track.ytId) {
        ytLoadedId = track.ytId;
        ytReady = false;
        const originParam = location.protocol.startsWith('http')
          ? `&origin=${encodeURIComponent(location.origin)}`
          : '';
        iframe.src = `https://www.youtube.com/embed/${track.ytId}?autoplay=1&enablejsapi=1&playsinline=1&rel=0&loop=1&playlist=${track.ytId}${originParam}`;
      } else if (ytReady) {
        syncYouTubePlayback();
      }
      playing = true;
      emit();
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
    const track = tracks.find((t) => t.id === currentTrackId);
    const needsResume =
      !userEngaged ||
      (!muted && !pausedForVideo && currentTrackId !== 'off' && volume > 0 && (
        (ctx && ctx.state === 'suspended') ||
        (htmlAudio && htmlAudio.paused) ||
        (track?.source === 'youtube' && !playing) ||
        !playing
      ));
    if (needsResume) unlockAndPlay();
  }

  function handleWindowMessage(event: MessageEvent): void {
    if (!ytIframe || event.source !== ytIframe.contentWindow) return;
    if (typeof event.data !== 'string' || !event.data.startsWith('{')) return;
    try {
      const msg = JSON.parse(event.data) as { event?: string };
      if (msg.event === 'onReady') {
        ytReady = true;
        syncYouTubePlayback();
      }
    } catch { /* ignore malformed messages */ }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', handleGlobalGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', handleGlobalGesture, { capture: true, passive: true });
    window.addEventListener('keydown', handleGlobalGesture, { capture: true, passive: true });
    window.addEventListener('message', handleWindowMessage);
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

  function stepTrack(delta: number): void {
    if (!playableTracks.length) return;
    const idx = playableTracks.findIndex((t) => t.id === currentTrackId);
    const nextIdx = idx < 0
      ? 0
      : ((idx + delta) % playableTracks.length + playableTracks.length) % playableTracks.length;
    setTrack(playableTracks[nextIdx].id);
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
    get activeTrack() { return tracks.find((t) => t.id === currentTrackId) || tracks[0]; },
    get hasFolderAudio() { return fileTracks.length > 0; },
    get trackId() { return currentTrackId; },
    get volume() { return volume; },
    get muted() { return muted; },
    get playing() { return playing; },
    unlockAndPlay,
    setTrack,
    nextTrack: () => stepTrack(1),
    prevTrack: () => stepTrack(-1),
    setVolume,
    toggleMute,
    setVideoActive,
    onChange(fn: () => void) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
