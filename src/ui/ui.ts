import { videos } from 'virtual:hue-media';
import { STR, NOTES, QUICK } from './content.ts';
import { createSearch } from './search.ts';
import { isCoarse } from '../config.ts';

const DECIMETRES_PER_METRE = 10;
const METRES_PER_DEG_LAT = 110574;
const METRES_PER_DEG_LON_EQ = 111319.49;
const CARD_IMAGE_MAX_ASPECT = 0.72;
const AUTHOR_MAX_LEN = 60;
const HINT_DEFAULT_MS = 5200;
const HINT_FIRST_MS = 7000;
const HINT_LABELS_OFF_MS = 4200;
const ZOOM_IN_FACTOR = 0.6;
const ZOOM_OUT_FACTOR = 1.6;
const TIME_OF_DAY_COUNT = 3;
const TIME_NIGHT_THRESHOLD = 1.55;
const BREAKPOINT_NARROW_PX = 720;
const BREAKPOINT_MID_PX = 900;
const THEME_COLOR_NIGHT = '#1d1727';
const THEME_COLOR_DAY = '#f5efe2';
const HEADING_TENTHS_FACTOR = 1800;

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const setVisible = (id: string, visible: boolean) => { byId(id).hidden = !visible; };

function formatTimeClock(time: number): string {
  const clamped = Math.max(0, Math.min(2, time));
  const hoursFloat = clamped <= 1 ? 6 + clamped * 10.5 : 16.5 + (clamped - 1) * 4.5;
  const totalMinutes = Math.round(hoursFloat * 60);
  const hh = Math.floor(totalMinutes / 60) % 24;
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

const store = {
  get(key: string) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key: string, val: string) { try { localStorage.setItem(key, val); } catch { /* not kept */ } },
};

function parseWebUrl(rawUrl: string | undefined): URL | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl, location.href);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed : null;
  } catch {
    return null;
  }
}

function formatPlaceCoords(place: { x: number; z: number }, origin: { lat: number; lon: number }): string {
  const lat = origin.lat - place.z / DECIMETRES_PER_METRE / METRES_PER_DEG_LAT;
  const lon = origin.lon + place.x / DECIMETRES_PER_METRE / (Math.cos((origin.lat * Math.PI) / 180) * METRES_PER_DEG_LON_EQ);
  return `${lat.toFixed(4)}° N · ${lon.toFixed(4)}° E`;
}

function buildQuickStrip(placeById: Map<string, any>, handlers: any) {
  const listEl = byId('places');
  const buttons = new Map<string, HTMLButtonElement>();
  const overviewBtn = document.createElement('button');
  overviewBtn.type = 'button';
  overviewBtn.className = 'ov';
  overviewBtn.dataset.t = 'overview';
  overviewBtn.addEventListener('click', () => handlers.overview());
  listEl.appendChild(overviewBtn);

  for (const id of QUICK) {
    const place = placeById.get(id);
    if (!place) continue;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = place.n;
    btn.addEventListener('click', () => handlers.pick(id, true));
    listEl.appendChild(btn);
    buttons.set(id, btn);
  }
  return { listEl, buttons };
}

function createHintController() {
  let timer = 0;
  function hint(text: string, durationMs = HINT_DEFAULT_MS) {
    const el = byId('hint');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(timer);
    if (durationMs) timer = setTimeout(() => el.classList.remove('show'), durationMs);
  }
  function hideHint() {
    clearTimeout(timer);
    byId('hint').classList.remove('show');
  }
  return { hint, hideHint };
}

function renderCardDetails(
  place: any,
  story: any,
  lang: string,
  strings: any,
  origin: { lat: number; lon: number },
  pickLocalized: (obj: any) => [string, string],
  setTextWithLang: (el: HTMLElement, text: string, textLang?: string) => void,
): void {
  const note = NOTES[place.id] || (place.k === 'gate' ? NOTES.gate : null);

  const kind = pickLocalized(story && story.kind);
  if (kind[0]) setTextWithLang(byId('card-kind'), ...kind);
  else setTextWithLang(byId('card-kind'), strings.kinds[place.k] || strings.kinds.place);

  const title = lang === 'en' && story && pickLocalized(story.title);
  if (title && title[0]) setTextWithLang(byId('card-name'), ...title);
  else setTextWithLang(byId('card-name'), place.n, 'vi');

  setTextWithLang(byId('card-when'), ...pickLocalized(story && story.when));
  setVisible('card-when', !!(story && story.when));

  const summary = pickLocalized(story && story.summary);
  if (summary[0]) setTextWithLang(byId('card-note'), ...summary);
  else setTextWithLang(byId('card-note'), note ? note[lang] : '');

  const storyEl = byId('card-story');
  storyEl.textContent = '';
  const [storyText, storyLang] = pickLocalized(story && story.story);
  for (const para of storyText.split(/\n\s*\n/)) {
    if (!para.trim()) continue;
    const paragraphEl = document.createElement('p');
    setTextWithLang(paragraphEl, para.trim(), storyLang);
    storyEl.append(paragraphEl);
  }
  setVisible('card-story', storyEl.childElementCount > 0);

  const factsEl = byId('card-facts');
  factsEl.textContent = '';
  for (const fact of (story && story.facts) || []) {
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    setTextWithLang(dt, ...pickLocalized(fact.label));
    setTextWithLang(dd, ...pickLocalized(fact.value));
    factsEl.append(dt, dd);
  }
  setVisible('card-facts', factsEl.childElementCount > 0);

  const sourcesEl = byId('card-sources');
  sourcesEl.textContent = '';
  const sourceList = (story && story.sources) || [];
  if (sourceList.length) {
    sourcesEl.append(`${strings.sources}: `);
    sourceList.forEach((source: any, idx: number) => {
      const url = parseWebUrl(source.url);
      const linkNode: HTMLAnchorElement | HTMLSpanElement = url
        ? Object.assign(document.createElement('a'), { href: url.href, target: '_blank', rel: 'noopener' })
        : document.createElement('span');
      linkNode.textContent = source.title || (url ? url.hostname : '');
      sourcesEl.append(linkNode, idx < sourceList.length - 1 ? ' · ' : '');
    });
  }
  setVisible('card-sources', sourceList.length > 0);
  byId('card-meta').textContent = formatPlaceCoords(place, origin);
}

function bindToolbarEvents(opts: {
  handlers: any;
  timeButtons: HTMLButtonElement[];
  weatherButtons: HTMLButtonElement[];
  getLang: () => string;
  getTimeIdx: () => number;
  getCurrentPlace: () => any;
  pickLang: (nextLang: string) => void;
  hideCard: () => void;
  prevShot: () => void;
  nextShot: () => void;
  applyText: () => void;
  toggleMenu: (which: 'settings' | 'tools', focusFirst?: boolean) => void;
  closeMenus: () => void;
  pickCapturePreset: (preset: string) => void;
  openVideoModal: () => void;
  closeVideoModal: () => void;
}): void {
  const {
    handlers, timeButtons, weatherButtons, getLang, getTimeIdx, getCurrentPlace, pickLang,
    hideCard, prevShot, nextShot, applyText, toggleMenu, closeMenus, pickCapturePreset,
    openVideoModal, closeVideoModal,
  } = opts;

  const settingsBtn = byId('btn-settings');
  const settingsMenu = byId('settings-menu');
  const toolsBtn = byId('btn-tools');
  const toolsMenu = byId('tools-menu');

  settingsBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleMenu('settings', event.detail === 0);
  });
  toolsBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleMenu('tools', event.detail === 0);
  });
  byId('settings-close').addEventListener('click', () => { closeMenus(); settingsBtn.focus(); });
  byId('tools-close').addEventListener('click', () => { closeMenus(); toolsBtn.focus(); });

  settingsMenu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeMenus();
      settingsBtn.focus();
    }
  });
  toolsMenu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeMenus();
      toolsBtn.focus();
    }
  });

  document.addEventListener('pointerdown', (event) => {
    const target = event.target as Node;
    if (!settingsMenu.hidden && !byId('settings-wrap').contains(target)) closeMenus();
    if (!toolsMenu.hidden && !byId('tools-wrap').contains(target)) closeMenus();
  });

  // Settings: Music controls
  const musicVolSlider = byId<HTMLInputElement>('music-volume');
  const musicTrackSelect = byId<HTMLSelectElement>('music-track');
  const musicMuteBtn = byId('btn-music-mute');
  musicVolSlider.addEventListener('input', () => {
    handlers.music?.setVolume(parseFloat(musicVolSlider.value) / 100);
  });
  musicTrackSelect.addEventListener('change', () => {
    handlers.music?.setTrack(musicTrackSelect.value);
  });
  musicMuteBtn.addEventListener('click', () => {
    handlers.music?.toggleMute();
  });

  // Settings: Graphics & ink look
  settingsMenu.querySelectorAll<HTMLButtonElement>('[data-gfx-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.gfxPreset) handlers.onGraphics?.({ preset: btn.dataset.gfxPreset });
    });
  });
  settingsMenu.querySelectorAll<HTMLInputElement>('[data-gfx-opt]').forEach((chk) => {
    chk.addEventListener('change', () => {
      const key = chk.dataset.gfxOpt;
      if (key) handlers.onGraphics?.({ [key]: chk.checked });
    });
  });
  byId<HTMLInputElement>('chk-ink-look').addEventListener('change', () => handlers.look());

  // Settings: Language & Labels
  document.querySelectorAll<HTMLButtonElement>('#seg-lang button').forEach((btn) => {
    btn.addEventListener('click', () => { if (btn.dataset.lang && btn.dataset.lang !== getLang()) pickLang(btn.dataset.lang); });
  });
  byId<HTMLInputElement>('chk-labels').addEventListener('change', () => handlers.labels());

  // Tools: Weather, Time slider, Period, Season, Capture, Share, Info, Explore, Video
  weatherButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.weather) handlers.weather?.(btn.dataset.weather);
    });
  });
  const timeSlider = byId<HTMLInputElement>('time-slider');
  timeSlider.addEventListener('input', () => handlers.time(parseFloat(timeSlider.value)));
  timeButtons.forEach((btn) => btn.addEventListener('click', () => handlers.time(+btn.dataset.time!)));
  document.querySelectorAll<HTMLButtonElement>('#seg-season button').forEach((btn) => {
    btn.addEventListener('click', () => handlers.season?.(+btn.dataset.season!));
  });
  byId('seg-time').addEventListener('keydown', (event) => {
    const delta = ({ ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 } as Record<string, number>)[event.key];
    if (!delta) return;
    event.preventDefault();
    event.stopPropagation();
    const nextIdx = (Math.round(getTimeIdx()) + delta + TIME_OF_DAY_COUNT) % TIME_OF_DAY_COUNT;
    handlers.time(nextIdx);
    timeButtons[nextIdx].focus();
  });

  document.querySelectorAll<HTMLButtonElement>('#capture-row [data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeMenus();
      if (btn.dataset.preset) pickCapturePreset(btn.dataset.preset);
    });
  });

  const searchInput = byId<HTMLInputElement>('q');
  const syncSearchHasQ = () => byId('search').classList.toggle('has-q', searchInput.value.trim().length > 0);
  searchInput.addEventListener('input', syncSearchHasQ);
  byId('q-clear').addEventListener('click', syncSearchHasQ);

  byId('btn-about').addEventListener('click', () => { closeMenus(); byId<HTMLDialogElement>('about').showModal(); });
  byId('btn-share').addEventListener('click', () => { closeMenus(); handlers.share(getCurrentPlace()?.id); });
  byId('btn-explore').addEventListener('click', () => closeMenus());
  byId('btn-open-video').addEventListener('click', () => { closeMenus(); openVideoModal(); });
  byId('card-share').addEventListener('click', () => handlers.share(getCurrentPlace()?.id));
  byId('attrib').addEventListener('click', () => byId<HTMLDialogElement>('about').showModal());
  byId('about-close').addEventListener('click', () => byId<HTMLDialogElement>('about').close());
  byId('about').addEventListener('click', (event) => { if (event.target === byId('about')) byId<HTMLDialogElement>('about').close(); });
  document.getElementById('btn-reopen-intro')?.addEventListener('click', () => {
    byId<HTMLDialogElement>('about').close();
    handlers.reopenIntro?.();
  });
  byId('osm-only').addEventListener('change', (event) => handlers.osmOnly((event.target as HTMLInputElement).checked));
  byId('btn-home').addEventListener('click', () => handlers.home());
  byId('btn-settings-home')?.addEventListener('click', () => {
    closeMenus();
    handlers.home();
    handlers.reopenIntro?.();
  });
  byId('btn-zin').addEventListener('click', () => handlers.zoom(ZOOM_IN_FACTOR));
  byId('btn-zout').addEventListener('click', () => handlers.zoom(ZOOM_OUT_FACTOR));
  byId('card-close').addEventListener('click', () => { hideCard(); handlers.cardClosed(); });
  byId('card-shot').addEventListener('click', nextShot);
  byId('card-shot-prev').addEventListener('click', (event) => { event.stopPropagation(); prevShot(); });
  byId('card-shot-next').addEventListener('click', (event) => { event.stopPropagation(); nextShot(); });

  // Video modal close & backdrop dismiss
  const videoModal = byId<HTMLDialogElement>('video-modal');
  byId('video-close').addEventListener('click', closeVideoModal);
  videoModal.addEventListener('click', (event) => {
    if (event.target === videoModal) closeVideoModal();
  });
  videoModal.addEventListener('close', () => {
    const player = byId<HTMLVideoElement>('intro-video-player');
    if (player) player.pause();
    const ytPlayer = byId<HTMLIFrameElement>('intro-youtube-player');
    if (ytPlayer) ytPlayer.removeAttribute('src');
    handlers.onVideoToggle?.(false);
  });

  let isNarrow = innerWidth <= BREAKPOINT_NARROW_PX;
  let isMid = innerWidth < BREAKPOINT_MID_PX;
  addEventListener('resize', () => {
    if (isNarrow === (innerWidth <= BREAKPOINT_NARROW_PX) && isMid === (innerWidth < BREAKPOINT_MID_PX)) return;
    isNarrow = innerWidth <= BREAKPOINT_NARROW_PX;
    isMid = innerWidth < BREAKPOINT_MID_PX;
    applyText();
  });
}

export function createUI(data: any, handlers: any) {
  let lang = (store.get('hue-lang') || (navigator.language || 'vi').slice(0, 2)) === 'vi' ? 'vi' : 'en';
  const liveIds = new Set(['top-left', 'card']);
  const behindLoader = [...document.body.children].filter(
    (el) => el.id !== 'loader' && el.tagName !== 'SCRIPT' && !liveIds.has(el.id),
  ) as HTMLElement[];

  function lock() {
    byId('loader').classList.remove('done');
    document.body.classList.add('loading');
    behindLoader.forEach((el) => { el.inert = true; });
  }
  lock();

  let strings = STR[lang];
  let currentPlace: any = null;
  const placeById = new Map<string, any>(data.places.map((place: any) => [place.id, place]));
  const seen = new Set<string>();
  const origin = data.meta.origin;

  const { listEl, buttons: listButtons } = buildQuickStrip(placeById, handlers);
  const { hint, hideHint } = createHintController();

  let stories: Record<string, any> | null = null;
  let storiesAsked = false;
  let shotIndex = 0;
  let mediaGen = 0;
  let openerEl: Element | null = null;
  let timeIdx = 1;
  let capturePreset = 'screen';
  let activeVideoIndex = 0;

  function refreshCaptureSizes() {
    document.querySelectorAll<HTMLButtonElement>('#capture-row [data-preset]').forEach((btn) => {
      const size = btn.dataset.preset && handlers.captureSize?.(btn.dataset.preset);
      const small = btn.querySelector('small');
      if (small) small.textContent = size ? `${size.width}×${size.height}` : '';
    });
  }

  function closeMenus() {
    const settingsMenu = byId('settings-menu');
    const toolsMenu = byId('tools-menu');
    if (!settingsMenu.hidden) {
      settingsMenu.hidden = true;
      byId('btn-settings').setAttribute('aria-expanded', 'false');
    }
    if (!toolsMenu.hidden) {
      toolsMenu.hidden = true;
      byId('btn-tools').setAttribute('aria-expanded', 'false');
    }
  }

  function toggleMenu(which: 'settings' | 'tools', focusFirst = false) {
    const isSettings = which === 'settings';
    const targetMenu = byId(isSettings ? 'settings-menu' : 'tools-menu');
    const targetBtn = byId(isSettings ? 'btn-settings' : 'btn-tools');
    const opening = targetMenu.hidden;
    closeMenus();
    if (!opening) return;
    if (!isSettings) refreshCaptureSizes();
    else syncMusic();
    targetMenu.hidden = false;
    targetBtn.setAttribute('aria-expanded', 'true');
    if (focusFirst) targetMenu.querySelector<HTMLElement>('button, input, select')?.focus();
  }

  function syncMusic() {
    const music = handlers.music;
    if (!music) return;
    const selectEl = byId<HTMLSelectElement>('music-track');
    if (selectEl.options.length !== music.tracks.length || selectEl.dataset.lang !== lang) {
      selectEl.textContent = '';
      selectEl.dataset.lang = lang;
      for (const track of music.tracks) {
        const opt = document.createElement('option');
        opt.value = track.id;
        opt.textContent = lang === 'vi' ? track.labelVi : track.labelEn;
        selectEl.appendChild(opt);
      }
    }
    selectEl.value = music.trackId;

    const pct = Math.round(music.volume * 100);
    const volSlider = byId<HTMLInputElement>('music-volume');
    if (Number(volSlider.value) !== pct) volSlider.value = String(pct);
    byId('music-volume-val').textContent = music.muted ? '0%' : `${pct}%`;

    const muteBtn = byId('btn-music-mute');
    muteBtn.setAttribute('aria-pressed', String(!!music.muted));
    muteBtn.title = strings.musicMute;
    muteBtn.setAttribute('aria-label', strings.musicMute);

    byId('music-source-note').textContent = music.hasFolderAudio
      ? strings.musicFolderReady
      : strings.musicBuiltinNote;
  }

  function describeVideo(file: string, fallbackName: string) {
    const normalized = `${file} ${fallbackName}`.toLowerCase();
    if (normalized.includes('kiniem130namqhh') || normalized.includes('130 năm') || normalized.includes('quốc học')) {
      return {
        song: '💌 QUỐC HỌC - HUẾ TRONG TÔI: THÔNG ĐIỆP YÊU THƯƠNG GỬI VỀ MÁI TRƯỜNG 130 NĂM TUỔI 💌',
        credits: 'Hướng về mốc son 130 năm thành lập trường, trái tim của những người con Quốc Học - Huế đều chung một nhịp đập tự hào và biết ơn.',
        tag: 'Kính mời quý thầy cô giáo, các thế hệ cựu học sinh, các bạn học sinh, những người yêu mến mái trường Quốc Học - Huế cùng đón xem và lắng nghe những lời chúc, những tình cảm thiêng liêng gửi về mái trường cổ kính bên dòng Hương giang!',
      };
    }
    if (normalized.includes('đậm tình miền trung') || normalized.includes('xhtdrlx2')) {
      return {
        song: '🎧 Ca khúc: Đậm Tình Miền Trung',
        credits: 'Sáng tác: Nguyễn Hải Phong\nTrình bày: Trúc Nhân',
        tag: 'XHTDRLX2 | Đậm Tình Miền Trung - Trúc Nhân tại Xuân Hạ Thu Đông, rồi lại Xuân mùa 2',
      };
    }
    return {
      song: fallbackName,
      credits: '',
      tag: '',
    };
  }

  interface PlaylistItem {
    id?: string;
    file?: string;
    name: string;
    url: string;
    source: 'local' | 'youtube' | 'cloudinary' | 'online';
    thumbnail?: string;
    song?: string;
    credits?: string;
    tag?: string;
  }

  let allVideos: PlaylistItem[] = [];
  let onlineVideosLoaded = false;

  function parseYouTubeId(url: string): string | null {
    if (!url) return null;
    const match = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i.exec(url);
    if (match) return match[1];
    return null;
  }

  async function initVideoList() {
    if (onlineVideosLoaded) return;
    onlineVideosLoaded = true;
    const localItems: PlaylistItem[] = videos.map((v) => ({
      file: v.file,
      name: v.name,
      url: v.url,
      source: 'local',
    }));
    try {
      const res = await fetch('./data/online-videos.json');
      if (res.ok) {
        const list = await res.json();
        const onlineItems: PlaylistItem[] = list.map((item: any) => {
          const ytId = parseYouTubeId(item.url);
          const isYt = !!ytId || item.source === 'youtube';
          const isCld = item.source === 'cloudinary' || item.url.includes('cloudinary');
          return {
            id: item.id,
            file: item.url,
            name: item.title || item.name,
            url: item.url,
            source: isYt ? 'youtube' : isCld ? 'cloudinary' : 'online',
            thumbnail: item.thumbnail || (ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : undefined),
            song: item.song || item.title || item.name,
            credits: item.credits || '',
            tag: item.tag || '',
          };
        });
        allVideos = [...localItems, ...onlineItems];
      } else {
        allVideos = localItems;
      }
    } catch {
      allVideos = localItems;
    }
    setupVideoInputHandler();
  }

  let videoInputBound = false;
  function setupVideoInputHandler() {
    if (videoInputBound) return;
    videoInputBound = true;
    const addBtn = byId<HTMLButtonElement>('btn-add-video');
    const urlInput = byId<HTMLInputElement>('video-url-input');
    if (!addBtn || !urlInput) return;
    const handleAdd = () => {
      const val = urlInput.value.trim();
      if (!val) return;
      const ytId = parseYouTubeId(val);
      const isYt = !!ytId;
      const isCld = val.includes('cloudinary');
      const name = isYt ? `YouTube: ${ytId}` : `Video: ${val.split('/').pop()?.split('?')[0] || 'Trực Tuyến'}`;
      const newItem: PlaylistItem = {
        name,
        url: val,
        source: isYt ? 'youtube' : isCld ? 'cloudinary' : 'online',
        song: name,
        credits: `Nguồn phát trực tiếp: ${isYt ? 'YouTube' : isCld ? 'Cloudinary CDN' : 'Web Stream'}`,
        tag: 'Video dung lượng lớn tải từ liên kết trực tuyến.',
        thumbnail: isYt ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : undefined,
      };
      allVideos.unshift(newItem);
      urlInput.value = '';
      hint('Đã thêm video thành công!');
      loadVideoAt(0, true);
    };
    addBtn.addEventListener('click', handleAdd);
    urlInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleAdd();
    });
  }

  function loadVideoAt(idx: number, autoPlay: boolean) {
    const player = byId<HTMLVideoElement>('intro-video-player');
    const ytPlayer = byId<HTMLIFrameElement>('intro-youtube-player');
    const emptyEl = byId('video-empty');
    const playlistEl = byId('video-playlist');
    const descEl = byId('video-desc');

    if (!allVideos.length) {
      player.hidden = true;
      player.removeAttribute('src');
      if (ytPlayer) {
        ytPlayer.hidden = true;
        ytPlayer.removeAttribute('src');
      }
      emptyEl.hidden = false;
      playlistEl.hidden = true;
      descEl.hidden = true;
      return;
    }

    activeVideoIndex = ((idx % allVideos.length) + allVideos.length) % allVideos.length;
    const current = allVideos[activeVideoIndex];
    emptyEl.hidden = true;

    const ytId = parseYouTubeId(current.url);
    if (ytId) {
      player.pause();
      player.removeAttribute('src');
      player.hidden = true;
      if (ytPlayer) {
        ytPlayer.hidden = false;
        const embedUrl = `https://www.youtube.com/embed/${ytId}?autoplay=${autoPlay ? 1 : 0}&rel=0`;
        if (ytPlayer.src !== embedUrl) {
          ytPlayer.src = embedUrl;
        }
      }
    } else {
      if (ytPlayer) {
        ytPlayer.removeAttribute('src');
        ytPlayer.hidden = true;
      }
      player.hidden = false;
      const nextUrl = current.url.startsWith('http') ? current.url : new URL(current.url, location.href).href;
      if (player.src !== nextUrl) {
        player.src = nextUrl;
      }
      if (autoPlay) void player.play().catch(() => {});
    }

    const meta = current.song
      ? { song: current.song, credits: current.credits || '', tag: current.tag || '' }
      : describeVideo(current.file || current.url, current.name);

    byId('video-desc-song').textContent = meta.song;
    const creditsEl = byId('video-desc-credits');
    creditsEl.textContent = meta.credits;
    creditsEl.hidden = !meta.credits;
    const tagEl = byId('video-desc-tag');
    tagEl.textContent = meta.tag;
    tagEl.hidden = !meta.tag;
    descEl.hidden = false;

    if (allVideos.length > 1) {
      playlistEl.hidden = false;
      playlistEl.textContent = '';
      const track = document.createElement('div');
      track.className = 'video-slider-track';
      allVideos.forEach((v, i) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'video-slide-item';
        item.setAttribute('aria-pressed', String(i === activeVideoIndex));

        const vYtId = parseYouTubeId(v.url);
        const isYt = v.source === 'youtube' || vYtId !== null;
        const isCld = v.source === 'cloudinary' || v.url.includes('cloudinary');

        if (v.thumbnail || isYt) {
          const img = document.createElement('img');
          const ytThumb = vYtId ? `https://img.youtube.com/vi/${vYtId}/hqdefault.jpg` : '';
          img.src = v.thumbnail || ytThumb || 'https://images.unsplash.com/photo-1599707367072-cd6ada2bc375?auto=format&fit=crop&w=300&q=80';
          img.alt = v.name;
          img.loading = 'lazy';
          item.appendChild(img);
        } else {
          const vidThumb = document.createElement('video');
          vidThumb.src = v.url.startsWith('http') ? v.url : new URL(v.url, location.href).href;
          vidThumb.muted = true;
          vidThumb.preload = 'metadata';
          vidThumb.setAttribute('playsinline', '');
          item.appendChild(vidThumb);
        }

        const info = document.createElement('div');
        info.className = 'video-slide-info';

        const label = document.createElement('span');
        label.className = 'video-slide-title';
        label.textContent = v.name;
        info.appendChild(label);

        const badge = document.createElement('span');
        badge.className = `video-badge ${isYt ? 'yt' : isCld ? 'cld' : 'local'}`;
        badge.textContent = isYt ? 'YouTube' : isCld ? 'Cloudinary' : 'Gốc';
        info.appendChild(badge);

        item.appendChild(info);
        item.addEventListener('click', () => loadVideoAt(i, true));
        track.appendChild(item);
      });
      playlistEl.appendChild(track);
    } else {
      playlistEl.hidden = true;
    }
  }

  async function openVideoModal() {
    const dialog = byId<HTMLDialogElement>('video-modal');
    handlers.onVideoToggle?.(true);
    if (!onlineVideosLoaded) {
      await initVideoList();
    }
    loadVideoAt(activeVideoIndex, true);
    if (!dialog.open) dialog.showModal();
  }

  function closeVideoModal() {
    const dialog = byId<HTMLDialogElement>('video-modal');
    const player = byId<HTMLVideoElement>('intro-video-player');
    const ytPlayer = byId<HTMLIFrameElement>('intro-youtube-player');
    if (player) player.pause();
    if (ytPlayer) ytPlayer.removeAttribute('src');
    if (dialog.open) dialog.close();
  }

  function setGraphics(cfg: { preset: string; reflect: boolean; ao: boolean; bloom: boolean; shafts: boolean; dof: boolean }) {
    const menu = byId('settings-menu');
    menu.querySelectorAll<HTMLButtonElement>('[data-gfx-preset]').forEach((btn) => {
      btn.setAttribute('aria-checked', String(btn.dataset.gfxPreset === cfg.preset));
    });
    menu.querySelectorAll<HTMLInputElement>('[data-gfx-opt]').forEach((chk) => {
      const key = chk.dataset.gfxOpt as keyof typeof cfg | undefined;
      if (key && typeof cfg[key] === 'boolean') chk.checked = !!cfg[key];
    });
  }

  const pickLocalized = (obj: any): [string, string] => (
    !obj ? ['', lang] : obj[lang] ? [obj[lang], lang] : obj.vi ? [obj.vi, 'vi'] : obj.en ? [obj.en, 'en'] : ['', lang]
  );
  const setTextWithLang = (el: HTMLElement, text: string, textLang = lang) => {
    el.textContent = text;
    if (textLang !== lang) el.lang = textLang;
    else el.removeAttribute('lang');
  };

  const search = createSearch({
    places: data.places,
    T: () => strings,
    Tof: (code: string) => STR[code],
    lang: () => lang,
    stories: () => stories,
    loadStories: () => loadStories(),
    seen,
    currentId: () => currentPlace && currentPlace.id,
    pick: (id: string, from: HTMLElement) => handlers.pick(id, true, from),
    overview: () => handlers.overview(),
    clear: () => { hideCard(); handlers.cardClosed(); },
  });

  function refreshQuickStrip() {
    listButtons.forEach((btn, id) => {
      const place = placeById.get(id);
      const story = stories && stories[id];
      const title = lang === 'en' && story && pickLocalized(story.title);
      btn.textContent = (title && title[0]) || place.n;
    });
  }

  const timeButtons = [...document.querySelectorAll<HTMLButtonElement>('#seg-time button')];
  const weatherButtons = [...document.querySelectorAll<HTMLButtonElement>('#seg-weather button')];

  function applyText() {
    strings = STR[lang];
    document.documentElement.lang = lang;
    document.title = `Huế · ${strings.tagline}`;
    document.querySelectorAll<HTMLElement>('[data-t]').forEach((el) => { el.textContent = strings[el.dataset.t!]; });
    listEl.setAttribute('aria-label', strings.places);
    refreshQuickStrip();
    search.refresh(currentPlace);

    byId('seg-lang').setAttribute('aria-label', strings.langGroup);
    document.querySelectorAll<HTMLButtonElement>('#seg-lang button').forEach(
      (btn) => btn.setAttribute('aria-checked', String(btn.dataset.lang === lang)),
    );
    const tooltips: Record<string, string> = {
      'btn-settings': strings.settingsTitle,
      'btn-tools': strings.toolsTitle,
      'btn-share': strings.share,
      'btn-explore': strings.exploreShort,
      'btn-vr': strings.vrTitle,
      'btn-open-video': strings.introVideo,
      'btn-music-mute': strings.musicMute,
      'btn-explore-exit': strings.exploreExit,
      'btn-exp-map': strings.expMapTitle,
      'btn-drive': strings.exploreDrive,
      'btn-car': strings.vehicleCar, 'btn-scooter': strings.vehicleScooter,
      'btn-steer-left': strings.exploreLeft, 'btn-steer-right': strings.exploreRight,
      'btn-mob-jump': strings.exploreJump,
      'btn-mob-use': strings.expUse,
      'btn-mob-sprint': strings.expSprint,
      'btn-mob-enter': strings.exploreDrive,
      'btn-mob-exit-veh': strings.exploreExitVehicle,
      'btn-mob-gas': strings.expGas,
      'btn-mob-brake': strings.expBrake,
      'btn-mob-drift': strings.expDrift,
      'btn-mob-horn': strings.expHorn,
      'btn-about': strings.about, 'btn-home': strings.home, 'btn-settings-home': strings.returnHome, 'btn-zin': strings.zoomIn,
      'btn-zout': strings.zoomOut, 'card-close': strings.close, 'about-close': strings.close,
      'video-close': strings.close, 'settings-close': strings.close, 'tools-close': strings.close,
    };
    timeButtons.forEach((btn) => {
      const idx = +btn.dataset.time!;
      const tip = strings.times[idx];
      btn.textContent = strings.timesShort[idx];
      btn.title = tip;
      btn.setAttribute('aria-label', tip);
    });
    byId('seg-weather').setAttribute('aria-label', strings.weatherLabel);
    byId('seg-season').setAttribute('aria-label', strings.seasonLabel);
    document.querySelectorAll<HTMLButtonElement>('#seg-season button').forEach((btn) => {
      const idx = +btn.dataset.season!;
      const label = strings.seasons[idx];
      btn.textContent = label;
      btn.title = label;
      btn.setAttribute('aria-label', label);
    });
    byId('time-slider').setAttribute('aria-label', strings.timeClockLabel);
    byId('music-volume').setAttribute('aria-label', strings.musicVolume);
    for (const [id, tip] of Object.entries(tooltips)) {
      const el = document.getElementById(id);
      if (!el) continue;
      el.title = tip;
      el.setAttribute('aria-label', tip);
    }

    byId('plaque-sub').textContent = strings.plaqueSub;
    const formatCount = (val: number) => val.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US');
    const totalBuildings = (data.meta.counts?.buildings || 0) + (data.meta.counts?.infill || 0);
    byId('stat-buildings').textContent = formatCount(totalBuildings);
    byId('stat-places').textContent = formatCount(data.places.length);
    byId('stat-coords').textContent = `${origin.lat.toFixed(2)}°N`;

    byId('attrib').textContent = strings.attrib;
    byId('explore-vehicle-select')?.setAttribute('aria-label', strings.exploreChooseVehicle);
    byId('exp-mob-move')?.setAttribute('aria-label', strings.exploreMoveGroup);
    byId('explore-radar-wrap')?.setAttribute('aria-label', strings.exploreMapLabel);
    byId('explore-minimap')?.setAttribute('aria-label', strings.exploreMapLabel);
    byId('about-title').textContent = strings.aboutTitle;
    byId('about-body').innerHTML = strings.aboutBody
      .replace('{buildings}', formatCount(data.meta.counts.buildings))
      .replace('{infill}', formatCount(data.meta.counts.infill));
    const osmDate = (data.meta.osmTimestamp || '').slice(0, 10);
    const datePrefix = lang === 'vi' ? 'Dữ liệu OSM trích ngày ' : 'OSM extract dated ';
    const commitSuffix = __APP_COMMIT__ ? ` (${__APP_COMMIT__})` : '';
    byId('about-fine').textContent = `${datePrefix}${osmDate} · Overpass API · three.js · v${__APP_VERSION__}${commitSuffix}`;
    const kickerEl = document.getElementById('loader-kicker');
    if (kickerEl) kickerEl.textContent = strings.loaderKicker;
    const subEl = document.getElementById('loader-subtitle');
    if (subEl) subEl.textContent = strings.loaderSub;
    byId('loader-text').textContent = strings.loading;
    byId('scene').setAttribute('aria-label', strings.scene);
    byId('seg-time').setAttribute('aria-label', strings.periodLabel);
    syncMusic();
    refreshCaptureSizes();
    if (currentPlace) fillCard(currentPlace);
    handlers.onApplyText?.();
  }

  function loadStories() {
    if (stories || storiesAsked) return;
    storiesAsked = true;
    fetch(`${import.meta.env.BASE_URL}data/stories.json`)
      .then((res) => { if (!res.ok) throw new Error(`stories.json: HTTP ${res.status}`); return res.json(); })
      .then((json) => {
        stories = json || {};
        refreshQuickStrip();
        if (currentPlace) fillCard(currentPlace);
        search.refresh(currentPlace);
      })
      .catch((err) => { console.warn(err); storiesAsked = false; });
  }

  function fillMedia(story: any, tried = 0) {
    const gen = ++mediaGen;
    const images = (story && story.images) || [];
    const safeIdx = images.length ? ((shotIndex % images.length) + images.length) % images.length : 0;
    const image = images.length ? images[safeIdx] : null;
    const thumbUrl = image && parseWebUrl(image.thumb);
    const imgEl = byId<HTMLImageElement>('card-img');
    const shotBtn = byId<HTMLButtonElement>('card-shot');
    const prevBtn = byId<HTMLButtonElement>('card-shot-prev');
    const nextBtn = byId<HTMLButtonElement>('card-shot-next');
    const countEl = byId('card-shot-count');
    const mediaEl = byId('card-media');
    imgEl.onload = null;
    imgEl.onerror = null;
    mediaEl.classList.remove('loaded');
    mediaEl.setAttribute('aria-busy', 'false');
    setVisible('card-media', false);
    if (!thumbUrl) {
      imgEl.removeAttribute('src');
      prevBtn.hidden = true;
      nextBtn.hidden = true;
      countEl.hidden = true;
      return;
    }

    imgEl.style.aspectRatio = image.width && image.height
      ? `${image.width} / ${Math.min(image.height, image.width * CARD_IMAGE_MAX_ASPECT)}`
      : '';
    imgEl.alt = (image.caption && image.caption[lang]) || '';
    const hasMany = images.length > 1;
    const counterText = `${safeIdx + 1} / ${images.length}`;
    const tip = hasMany ? `${strings.nextPhoto} (${counterText})` : '';
    shotBtn.title = tip;
    shotBtn.disabled = !hasMany;
    if (tip) shotBtn.setAttribute('aria-label', tip);
    else shotBtn.removeAttribute('aria-label');

    prevBtn.hidden = !hasMany;
    nextBtn.hidden = !hasMany;
    countEl.hidden = !hasMany;
    if (hasMany) {
      prevBtn.title = strings.prevPhoto;
      prevBtn.setAttribute('aria-label', strings.prevPhoto);
      nextBtn.title = strings.nextPhoto;
      nextBtn.setAttribute('aria-label', strings.nextPhoto);
      countEl.textContent = counterText;
    }
    imgEl.classList.toggle('more', hasMany);
    byId('card-caption').textContent = (image.caption && image.caption[lang]) || '';

    const creditEl = byId('card-credit');
    creditEl.textContent = '';
    const pageUrl = parseWebUrl(image.page);
    const creditNode: HTMLAnchorElement | HTMLSpanElement = pageUrl
      ? Object.assign(document.createElement('a'), { href: pageUrl.href, target: '_blank', rel: 'noopener' })
      : document.createElement('span');
    creditNode.textContent = [
      `${strings.photoBy}: ${(image.author || 'Wikimedia Commons').slice(0, AUTHOR_MAX_LEN)}`,
      image.license,
    ].filter(Boolean).join(' · ');
    creditEl.append(creditNode);

    mediaEl.setAttribute('aria-busy', 'true');
    imgEl.onload = () => {
      if (gen !== mediaGen) return;
      mediaEl.classList.add('loaded');
      mediaEl.setAttribute('aria-busy', 'false');
      setVisible('card-media', true);
    };
    imgEl.onerror = () => {
      if (gen !== mediaGen) return;
      mediaEl.classList.remove('loaded');
      mediaEl.setAttribute('aria-busy', 'false');
      if (tried + 1 < images.length) { shotIndex++; fillMedia(story, tried + 1); }
      else setVisible('card-media', false);
    };
    imgEl.removeAttribute('src');
    imgEl.src = thumbUrl.href;
  }

  function fillCard(place: any) {
    const story = stories && stories[place.id];
    renderCardDetails(place, story, lang, strings, origin, pickLocalized, setTextWithLang);
    fillMedia(story);
  }

  function showCard(id: string, from: Element | null = document.activeElement) {
    const place = placeById.get(id);
    if (!place) return;
    closeMenus();
    const cardEl = byId('card');
    if (from && from !== document.body && !cardEl.contains(from)) openerEl = from;
    currentPlace = place;
    shotIndex = 0;
    loadStories();
    fillCard(place);
    byId('card-scroll').scrollTop = 0;
    cardEl.hidden = false;
    byId('card-name').focus({ preventScroll: true });
    cardEl.style.animation = 'none';
    void cardEl.offsetWidth;
    cardEl.style.animation = '';
    document.body.classList.add('has-card');
    seen.add(id);
    search.setShown(place);
    listButtons.forEach((btn, key) => {
      btn.classList.toggle('active', key === id);
      if (seen.has(key)) btn.classList.add('seen');
    });
    byId('search').classList.toggle('has-q', byId<HTMLInputElement>('q').value.trim().length > 0);
  }

  function hideCard() {
    currentPlace = null;
    search.setShown(null);
    const cardEl = byId('card');
    const hadFocus = cardEl.contains(document.activeElement);
    cardEl.hidden = true;
    if (hadFocus && openerEl instanceof HTMLElement && openerEl.isConnected) openerEl.focus({ preventScroll: true });
    openerEl = null;
    document.body.classList.remove('has-card');
    listButtons.forEach((btn) => btn.classList.remove('active'));
    byId('search').classList.toggle('has-q', byId<HTMLInputElement>('q').value.trim().length > 0);
  }

  bindToolbarEvents({
    handlers,
    timeButtons,
    weatherButtons,
    getLang: () => lang,
    getTimeIdx: () => timeIdx,
    getCurrentPlace: () => currentPlace,
    pickLang: (nextLang) => {
      lang = nextLang;
      store.set('hue-lang', lang);
      applyText();
      handlers.lang(lang);
    },
    hideCard,
    prevShot: () => { if (currentPlace) { shotIndex--; fillMedia(stories && stories[currentPlace.id]); } },
    nextShot: () => { if (currentPlace) { shotIndex++; fillMedia(stories && stories[currentPlace.id]); } },
    applyText,
    toggleMenu,
    closeMenus,
    pickCapturePreset: (preset: string) => {
      capturePreset = preset;
      handlers.capture?.(preset);
    },
    openVideoModal,
    closeVideoModal,
  });

  if (handlers.music) handlers.music.onChange(() => syncMusic());
  if (handlers.graphics) setGraphics(handlers.graphics);
  applyText();

  let lastHeadingDeg = NaN;
  return {
    get lang() { return lang; },
    get T() { return strings; },
    showCard,
    hideCard,
    hint,
    hideHint,
    get cardId() { return currentPlace && currentPlace.id; },
    get capturePreset() { return capturePreset; },
    closeMenus,
    closeCaptureMenu: closeMenus,
    closeGraphicsMenu: closeMenus,
    openVideoModal,
    closeVideoModal,
    syncMusic,
    setGraphics,
    setCapturing(busy: boolean) {
      document.querySelectorAll<HTMLButtonElement>('#capture-row [data-preset]').forEach((btn) => {
        btn.disabled = busy;
      });
    },
    firstHint() { hint(isCoarse() ? strings.hintTouch : strings.hintMouse, HINT_FIRST_MS); },
    setLabels(on: boolean) {
      byId<HTMLInputElement>('chk-labels').checked = on;
      if (!on) hint(strings.hintLabels, HINT_LABELS_OFF_MS);
    },
    setLook(isInk: boolean | number) {
      byId<HTMLInputElement>('chk-ink-look').checked = !!isInk;
    },
    setVR(on: boolean) {
      const btn = document.getElementById('btn-vr');
      if (!btn) return;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', String(on));
    },
    setMood({ rain, time, season, mist, weather }: { rain: boolean | number; time: number; season?: number; mist?: number; weather?: string }) {
      const isNight = time >= TIME_NIGHT_THRESHOLD;
      const snappedIdx = Math.max(0, Math.min(2, Math.round(time)));
      document.body.dataset.time = isNight ? '2' : String(snappedIdx);
      const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      if (themeMeta) themeMeta.content = isNight ? THEME_COLOR_NIGHT : THEME_COLOR_DAY;

      const resolvedWeather = weather || (rain ? 'rain' : (mist && mist > 0.2 ? 'mist' : 'sunny'));
      weatherButtons.forEach((btn) => {
        const active = btn.dataset.weather === resolvedWeather;
        btn.setAttribute('aria-checked', String(active));
        btn.tabIndex = active ? 0 : -1;
      });

      timeIdx = time;
      const slider = byId<HTMLInputElement>('time-slider');
      if (Math.abs(parseFloat(slider.value) - time) > 0.005) slider.value = String(time);
      byId('time-clock-val').textContent = formatTimeClock(time);

      timeButtons.forEach((btn) => {
        const active = +btn.dataset.time! === snappedIdx;
        btn.setAttribute('aria-checked', String(active));
        btn.tabIndex = active ? 0 : -1;
      });
      if (typeof season === 'number') {
        document.querySelectorAll<HTMLButtonElement>('#seg-season button').forEach((btn) => {
          const active = +btn.dataset.season! === season;
          btn.setAttribute('aria-checked', String(active));
          btn.tabIndex = active ? 0 : -1;
        });
      }
    },
    setHeading(rad: number) {
      const deg = Math.round((-rad * HEADING_TENTHS_FACTOR) / Math.PI) / 10;
      if (deg !== lastHeadingDeg) {
        lastHeadingDeg = deg;
        byId('needle').style.transform = `rotate(${deg}deg)`;
      }
    },
    loaderProgress(progress: number) { byId('loader-bar').style.width = `${Math.round(progress * 100)}%`; },
    loaderDone() {
      byId('loader').classList.add('done');
      document.body.classList.remove('loading');
      behindLoader.forEach((el) => { el.inert = false; });
    },
    showIntro() {
      document.body.classList.add('intro-open');
      const el = document.getElementById('intro-overlay');
      if (el) el.hidden = false;
    },
    hideIntro() {
      document.body.classList.remove('intro-open');
      const el = document.getElementById('intro-overlay');
      if (el) el.hidden = true;
    },
    lock,
    applyText,
  };
}
