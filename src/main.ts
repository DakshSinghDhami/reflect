/* =============================================
   REFLECT — Daily Journal
   Full application entry point
   ============================================= */

// ─── Types ──────────────────────────────────────────────
interface JournalEntry {
  date: string;   // YYYY-MM-DD
  content: string;
  timestamp: number;
}

interface WordFreq {
  word: string;
  count: number;
}

interface WordCloudWord extends WordFreq {
  size: number;
  x: number;
  y: number;
  angle: number;
  color: string;
}

interface AppState {
  entries: JournalEntry[];
  selectedDate: string;
  calendarMonth: number;  // 0-11
  calendarYear: number;
}

// ─── Stop Words ─────────────────────────────────────────
const STOP_WORDS = new Set([
  'the','and','a','an','in','to','of','is','it','that','i','me','my',
  'we','our','you','your','he','him','his','she','her','they','them',
  'their','this','that','these','those','am','are','was','were','be',
  'been','being','have','has','had','do','does','did','will','would',
  'could','should','may','might','shall','can','need','dare','ought',
  'used','i\'m','i\'ve','i\'ll','i\'d','it\'s','don\'t','can\'t',
  'won\'t','wouldn\'t','couldn\'t','shouldn\'t','isn\'t','aren\'t',
  'wasn\'t','weren\'t','hasn\'t','haven\'t','hadn\'t','doesn\'t',
  'didn\'t','not','no','nor','but','if','or','because','as','until',
  'while','of','at','by','for','with','about','against','between',
  'into','through','during','before','after','above','below','from',
  'up','down','out','off','over','under','again','further','then',
  'once','here','there','when','where','why','how','all','each',
  'every','both','few','more','most','other','some','such','only',
  'own','same','so','than','too','very','just','also','now','get',
  'got','like','make','made','went','go','goes','going','come','came',
  'take','took','see','saw','know','knew','think','thought','want',
  'well','back','still','much','really','even','yet','always','never',
  'today','day','today\'s','let','thing','things','one','two','way',
  'many','been','being','did','does','doing','done','say','says','said',
]);

// ─── Sentiment Word Lists ────────────────────────────────
const POSITIVE_WORDS = new Set([
  'happy','love','good','great','amazing','wonderful','beautiful','grateful',
  'joy','peace','blessed','excited','fantastic','awesome','incredible',
  'lovely','delightful','thrilled','radiant','glowing','hopeful','cheerful',
  'positive','bright','calm','serene','content','satisfied','proud',
  'accomplished','productive','successful','strong','confident','inspired',
  'motivated','energized','alive','free','warm','cozy','safe','supported',
  'loved','cherished','appreciated','thankful','optimistic','eager','vibrant',
]);

const NEGATIVE_WORDS = new Set([
  'sad','bad','hate','angry','terrible','awful','horrible','depressed',
  'anxious','stressed','worried','frustrated','lonely','miserable','upset',
  'disappointed','hurt','pain','fear','scared','afraid','tired','exhausted',
  'overwhelmed','hopeless','helpless','empty','lost','confused','ashamed',
  'guilty','regret','bitter','resentful','jealous','envious','bored',
  'restless','unhappy','moody','cranky','irritable','angry','furious',
  'annoyed','nervous','panicked','stuck','torn','heavy','broken',
]);

// ─── DOM Refs ────────────────────────────────────────────
const $ = <T extends HTMLElement>(id: string): T =>
  document.getElementById(id) as T;

const entryDate = $<HTMLInputElement>('entry-date');
const entryText = $<HTMLTextAreaElement>('entry-text');
const btnSave = $('btn-save');
const btnDelete = $('btn-delete');
const btnRefreshCloud = $('btn-refresh-cloud');
const canvas = $<HTMLCanvasElement>('wordcloud-canvas');
const calGrid = $('calendar-grid');
const calLabel = $('cal-label');
const calPrev = $('cal-prev');
const calNext = $('cal-next');
const entryListEl = $('entry-list');
const streakCount = $('streak-count');
const sentimentValue = $('sentiment-value');
const sentimentFill = $<HTMLDivElement>('sentiment-fill');
const totalEntries = $('total-entries');
const fpsCount = $('fps-count');
const qualityMode = $('quality-mode');
const wordCount = $('word-count');
const wordModal = $('word-modal');
const modalWordTitle = $('modal-word-title');
const modalBody = $('modal-body');
const modalClose = $('modal-close');
const cloudHint = $('cloud-hint');

// ─── State ───────────────────────────────────────────────
let state: AppState;
let wordCloudWords: WordCloudWord[] = [];
let isLowEnd = false;

// ─── Quality Detection ───────────────────────────────────
function detectLowEnd(): boolean {
  const mem = (navigator as any).deviceMemory;
  const isMobile = /Android|iPhone|iPad|iPod|webOS/i.test(navigator.userAgent);

  if (mem !== undefined && mem < 4) return true;
  if (isMobile) return true;

  // Check hardware concurrency
  if (navigator.hardwareConcurrency !== undefined && navigator.hardwareConcurrency <= 2) return true;

  return false;
}

// ─── LocalStorage ────────────────────────────────────────
function loadEntries(): JournalEntry[] {
  try {
    const raw = localStorage.getItem('reflect-entries');
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

function saveEntries(entries: JournalEntry[]): void {
  localStorage.setItem('reflect-entries', JSON.stringify(entries));
}

function getToday(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// ─── Journal Management ──────────────────────────────────
function findEntry(date: string): JournalEntry | undefined {
  return state.entries.find(e => e.date === date);
}

function saveCurrentEntry(): void {
  const date = entryDate.value;
  const content = entryText.value.trim();

  if (!date) {
    alert('Please select a date.');
    return;
  }

  if (!content) {
    alert('Please write something before saving.');
    return;
  }

  const existing = findEntry(date);
  if (existing) {
    existing.content = content;
    existing.timestamp = Date.now();
  } else {
    state.entries.push({ date, content, timestamp: Date.now() });
  }

  saveEntries(state.entries);
  refreshAll();
}

function deleteCurrentEntry(): void {
  const date = entryDate.value;
  if (!date) return;

  const idx = state.entries.findIndex(e => e.date === date);
  if (idx === -1) return;

  if (!confirm(`Delete entry for ${date}?`)) return;

  state.entries.splice(idx, 1);
  saveEntries(state.entries);
  refreshAll();

  // Clear the editor if it was the current day's entry
  if (entryDate.value === date) {
    entryText.value = '';
    updateWordCount();
  }
}

function loadEntryForDate(date: string): void {
  const entry = findEntry(date);
  if (entry) {
    entryText.value = entry.content;
  } else {
    entryText.value = '';
  }
  updateWordCount();
  state.selectedDate = date;
  renderCalendar();
}

// ─── Word Count ──────────────────────────────────────────
function updateWordCount(): void {
  const text = entryText.value.trim();
  const count = text ? text.split(/\s+/).length : 0;
  wordCount.textContent = `${count} word${count !== 1 ? 's' : ''}`;
}

// ─── Word Cloud ──────────────────────────────────────────
function buildWordFrequency(): WordFreq[] {
  const freqMap = new Map<string, number>();

  for (const entry of state.entries) {
    const words = entry.content
      .toLowerCase()
      .replace(/[^a-z\s'-]/g, '')
      .split(/\s+/)
      .filter(w => w.length > 2 && !STOP_WORDS.has(w));

    for (const w of words) {
      freqMap.set(w, (freqMap.get(w) || 0) + 1);
    }
  }

  return Array.from(freqMap.entries())
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count);
}

// Archimedean spiral placement
function spiralPlacement(
  words: WordFreq[],
  canvasW: number,
  canvasH: number,
  maxWords: number
): WordCloudWord[] {
  const ctx = canvas.getContext('2d')!;
  const centerX = canvasW / 2;
  const centerY = canvasH / 2;
  const maxCount = words.length > 0 ? words[0].count : 1;
  const minCount = words.length > 0 ? words[words.length - 1].count : 1;
  const range = Math.max(maxCount - minCount, 1);

  // Font sizes from 12px to 48px
  const MIN_FONT = 12;
  const MAX_FONT = isLowEnd ? 36 : 48;

  // Purple gradient colors
  const colors = [
    '#a29bfe', '#b8b1ff', '#9b8eff', '#c4bfff', '#8a7cf5',
    '#d5cfff', '#7c6fdb', '#a08aff', '#e0dbff', '#9575ff',
  ];

  const placed: WordCloudWord[] = [];

  // Sort by frequency descending
  const sorted = [...words].sort((a, b) => b.count - a.count).slice(0, maxWords);

  ctx.font = `${MAX_FONT}px Inter, sans-serif`;

  for (const w of sorted) {
    const t = (w.count - minCount) / range;
    const fontSize = MIN_FONT + t * (MAX_FONT - MIN_FONT);
    const font = `bold ${fontSize}px Inter, sans-serif`;
    ctx.font = font;
    const metrics = ctx.measureText(w.word);
    const textWidth = metrics.width;
    const textHeight = fontSize;

    // Try spiral placement
    const placedPos = findSpiralPosition(
      centerX, centerY, textWidth, textHeight, placed, canvasW, canvasH
    );

    if (placedPos) {
      placed.push({
        ...w,
        size: fontSize,
        x: placedPos.x,
        y: placedPos.y,
        angle: 0,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }

  return placed;
}

function findSpiralPosition(
  cx: number,
  cy: number,
  w: number,
  h: number,
  placed: WordCloudWord[],
  maxW: number,
  maxH: number
): { x: number; y: number } | null {
  const a = isLowEnd ? 3 : 2;  // spiral arm distance
  const b = isLowEnd ? 0.08 : 0.06;  // spiral rate

  const steps = isLowEnd ? 200 : 400;
  const padding = 3;

  for (let i = 0; i < steps; i++) {
    const angle = b * i;
    const radius = a * angle;
    const x = cx + radius * Math.cos(angle) - w / 2;
    const y = cy + radius * Math.sin(angle) - h / 2;

    // Bounds check
    if (x - padding < 0 || y - padding < 0 || x + w + padding > maxW || y + h + padding > maxH) {
      continue;
    }

    // Collision check
    let collides = false;
    for (const p of placed) {
      // Simple AABB collision with padding
      if (
        x < p.x + measureTextWidth(p.word, p.size) + padding &&
        x + w + padding > p.x &&
        y < p.y + p.size + padding &&
        y + h + padding > p.y
      ) {
        collides = true;
        break;
      }
    }

    if (!collides) {
      return { x, y };
    }
  }

  return null;
}

// Cache text measurements
const measureCache = new Map<string, number>();
function measureTextWidth(text: string, size: number): number {
  const key = `${text}-${size}`;
  if (measureCache.has(key)) return measureCache.get(key)!;
  const ctx = canvas.getContext('2d')!;
  ctx.font = `bold ${size}px Inter, sans-serif`;
  const w = ctx.measureText(text).width;
  measureCache.set(key, w);
  return w;
}

function renderWordCloud(): void {
  const container = canvas.parentElement!;
  const dpr = window.devicePixelRatio || 1;
  const rect = container.getBoundingClientRect();
  const w = rect.width || 400;
  const h = Math.max(rect.height || 300, 300);

  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;

  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const freq = buildWordFrequency();
  const maxWords = isLowEnd ? 25 : 50;

  if (freq.length === 0) {
    ctx.fillStyle = '#6a6a8a';
    ctx.font = '16px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Write some entries to see your word cloud', w / 2, h / 2);
    cloudHint.textContent = '';
    wordCloudWords = [];
    return;
  }

  wordCloudWords = spiralPlacement(freq, w, h, maxWords);

  // Draw words
  for (const wc of wordCloudWords) {
    ctx.font = `bold ${wc.size}px Inter, sans-serif`;
    ctx.fillStyle = wc.color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    // Subtle shadow for depth
    ctx.shadowColor = 'rgba(162, 155, 254, 0.15)';
    ctx.shadowBlur = 8;
    ctx.fillText(wc.word, wc.x, wc.y + wc.size);
    ctx.shadowBlur = 0;
  }

  cloudHint.textContent = 'Click a word to find entries';
}

// Handle word cloud clicks
function handleCloudClick(e: MouseEvent): void {
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;

  // Check each word (draw order, last drawn is on top)
  for (let i = wordCloudWords.length - 1; i >= 0; i--) {
    const w = wordCloudWords[i];
    const ww = measureTextWidth(w.word, w.size);
    const wh = w.size;

    if (x >= w.x && x <= w.x + ww && y >= w.y && y <= w.y + wh) {
      showWordContext(w.word);
      return;
    }
  }
}

// ─── Word Context Modal ──────────────────────────────────
function showWordContext(word: string): void {
  const matching = state.entries.filter(e =>
    new RegExp(`\\b${escapeRegex(word)}\\b`, 'i').test(e.content)
  );

  if (matching.length === 0) return;

  modalWordTitle.textContent = `"${word}" in ${matching.length} entr${matching.length === 1 ? 'y' : 'ies'}`;

  modalBody.innerHTML = matching
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 20)
    .map(e => {
      const highlighted = e.content.replace(
        new RegExp(`(${escapeRegex(word)})`, 'gi'),
        '<mark>$1</mark>'
      );
      return `<div class="modal-entry">
        <div class="modal-entry-date">${formatDateDisplay(e.date)}</div>
        <div class="modal-entry-text">${escapeHtml(highlighted)}</div>
      </div>`;
    })
    .join('');

  wordModal.classList.remove('hidden');
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ─── Sentiment Analysis ──────────────────────────────────
function analyzeSentiment(): void {
  const allText = state.entries.map(e => e.content.toLowerCase()).join(' ');
  const words = allText.split(/\s+/).filter(w => w.length > 0);

  let posCount = 0;
  let negCount = 0;

  for (const w of words) {
    if (POSITIVE_WORDS.has(w)) posCount++;
    if (NEGATIVE_WORDS.has(w)) negCount++;
  }

  const total = posCount + negCount;
  if (total === 0) {
    sentimentValue.textContent = '—';
    sentimentFill.style.width = '50%';
    return;
  }

  const ratio = posCount / total;
  const pct = Math.round(ratio * 100);
  sentimentFill.style.width = `${pct}%`;

  let label: string;
  if (ratio > 0.75) label = 'Very Positive 😊';
  else if (ratio > 0.6) label = 'Positive 🙂';
  else if (ratio > 0.4) label = 'Neutral 😐';
  else if (ratio > 0.25) label = 'Negative 🙁';
  else label = 'Very Negative 😟';

  sentimentValue.textContent = `${label} (${pct}%)`;
}

// ─── Streak Counter ──────────────────────────────────────
function calculateStreak(): number {
  const dates = state.entries
    .map(e => e.date)
    .sort()
    .reverse();

  if (dates.length === 0) return 0;

  let streak = 0;
  const today = getToday();
  const todayDate = new Date(today + 'T00:00:00');

  // Check if today has an entry
  if (dates[0] === today) {
    streak = 1;
  } else {
    // Check if yesterday has an entry
    const yesterday = new Date(todayDate);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = formatDate(yesterday);
    if (dates[0] !== yesterdayStr) return 0;
    streak = 1;
  }

  // Walk backwards
  let checkDate = new Date(todayDate);
  checkDate.setDate(checkDate.getDate() - streak);

  for (let i = streak; i < dates.length; i++) {
    const expected = formatDate(checkDate);
    if (dates[i] === expected) {
      streak++;
      checkDate.setDate(checkDate.getDate() - 1);
    } else {
      break;
    }
  }

  return streak;
}

function updateStreak(): void {
  const streak = calculateStreak();
  streakCount.textContent = `${streak} day${streak !== 1 ? 's' : ''}`;

  // Add a motivational message
  if (streak === 0) {
    streakCount.textContent += ' — Start today!';
  } else if (streak >= 30) {
    streakCount.textContent += ' 🔥 Unstoppable!';
  } else if (streak >= 7) {
    streakCount.textContent += ' 🔥 Great habit!';
  } else if (streak >= 3) {
    streakCount.textContent += ' 💪 Keep going!';
  }
}

// ─── Calendar ────────────────────────────────────────────
function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateDisplay(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', {
    weekday: 'short', year: 'numeric', month: 'short', day: 'numeric'
  });
}

function renderCalendar(): void {
  const month = state.calendarMonth;
  const year = state.calendarYear;

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  calLabel.textContent = `${monthNames[month]} ${year}`;

  // Count entries per date
  const entryCount = new Map<string, number>();
  for (const e of state.entries) {
    entryCount.set(e.date, (entryCount.get(e.date) || 0) + 1);
  }

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startDay = firstDay.getDay(); // 0=Sun
  const daysInMonth = lastDay.getDate();

  const today = getToday();

  let html = '';

  // Day headers
  const dayHeaders = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  for (const h of dayHeaders) {
    html += `<div class="cal-day-header">${h}</div>`;
  }

  // Previous month's trailing days
  for (let i = 0; i < startDay; i++) {
    html += `<div class="cal-day other-month"></div>`;
  }

  // Current month days
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const count = entryCount.get(dateStr) || 0;
    const hasEntry = count > 0;
    const isToday = dateStr === today;
    const isSelected = dateStr === state.selectedDate;

    let cls = 'cal-day';
    if (hasEntry) cls += ' has-entry';
    if (count > 1) cls += ' many-entries';
    if (isToday) cls += ' today';
    if (isSelected) cls += ' selected';

    html += `<div class="${cls}" data-date="${dateStr}">${d}</div>`;
  }

  // Fill remaining cells
  const totalCells = startDay + daysInMonth;
  const remainder = (7 - (totalCells % 7)) % 7;
  for (let i = 0; i < remainder; i++) {
    html += `<div class="cal-day other-month"></div>`;
  }

  calGrid.innerHTML = html;

  // Click handlers for calendar days
  calGrid.querySelectorAll('.cal-day:not(.other-month)').forEach(el => {
    el.addEventListener('click', () => {
      const date = (el as HTMLElement).dataset.date!;
      state.selectedDate = date;
      entryDate.value = date;
      loadEntryForDate(date);
    });
  });
}

// ─── Entry List ──────────────────────────────────────────
function renderEntryList(): void {
  if (state.entries.length === 0) {
    entryListEl.innerHTML = '<div class="entry-item-empty">No entries yet. Write your first reflection above.</div>';
    return;
  }

  const sorted = [...state.entries].sort((a, b) => b.timestamp - a.timestamp).slice(0, 10);

  entryListEl.innerHTML = sorted
    .map(e => {
      const preview = e.content.length > 120
        ? e.content.slice(0, 120) + '…'
        : e.content;
      return `<div class="entry-item" data-date="${e.date}">
        <div class="entry-item-date">${formatDateDisplay(e.date)}</div>
        <div class="entry-item-preview">${escapeHtml(preview)}</div>
      </div>`;
    })
    .join('');

  // Click handlers
  entryListEl.querySelectorAll('.entry-item').forEach(el => {
    el.addEventListener('click', () => {
      const date = (el as HTMLElement).dataset.date!;
      state.selectedDate = date;
      entryDate.value = date;
      loadEntryForDate(date);
    });
  });
}

// ─── FPS Monitor ─────────────────────────────────────────
class FPSMonitor {
  private frames: number[] = [];
  private lastTime = performance.now();
  private rafId = 0;
  private readonly maxSamples = 60;

  start(): void {
    const tick = (now: number) => {
      const delta = now - this.lastTime;
      this.lastTime = now;
      if (delta > 0) {
        this.frames.push(1000 / delta);
        if (this.frames.length > this.maxSamples) this.frames.shift();
      }
      this.updateDisplay();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private updateDisplay(): void {
    if (this.frames.length === 0) return;
    const avg = this.frames.reduce((a, b) => a + b, 0) / this.frames.length;
    fpsCount.textContent = `${Math.round(avg)}`;

    // Quality adaptation
    if (avg < 20 && !isLowEnd) {
      isLowEnd = true;
      qualityMode.textContent = 'Low';
      qualityMode.style.color = '#f87171';
      renderWordCloud();
    }
  }

  stop(): void {
    cancelAnimationFrame(this.rafId);
  }
}

// ─── Save Indicator ──────────────────────────────────────
function flashSaveIndicator(): void {
  const orig = btnSave.textContent;
  btnSave.textContent = '✓ Saved!';
  btnSave.style.borderColor = '#4ade80';
  btnSave.style.color = '#4ade80';
  setTimeout(() => {
    btnSave.textContent = orig;
    btnSave.style.borderColor = '';
    btnSave.style.color = '';
  }, 1500);
}

// ─── Refresh All ─────────────────────────────────────────
function refreshAll(): void {
  state.entries = loadEntries();
  totalEntries.textContent = String(state.entries.length);
  updateStreak();
  analyzeSentiment();
  renderWordCloud();
  renderCalendar();
  renderEntryList();
}

// ─── Calendar Navigation ─────────────────────────────────
function updateCalendarNav(delta: number): void {
  state.calendarMonth += delta;
  if (state.calendarMonth < 0) {
    state.calendarMonth = 11;
    state.calendarYear--;
  } else if (state.calendarMonth > 11) {
    state.calendarMonth = 0;
    state.calendarYear++;
  }
  renderCalendar();
}

// ─── Resize Handling ─────────────────────────────────────
let resizeTimeout = 0;
function handleResize(): void {
  clearTimeout(resizeTimeout);
  resizeTimeout = window.setTimeout(() => {
    renderWordCloud();
  }, 200);
}

// ─── Init ────────────────────────────────────────────────
function init(): void {
  // Detect quality
  isLowEnd = detectLowEnd();
  qualityMode.textContent = isLowEnd ? 'Low' : 'High';
  qualityMode.style.color = isLowEnd ? '#f87171' : '#4ade80';

  // Init state
  const today = getToday();
  const now = new Date();
  state = {
    entries: loadEntries(),
    selectedDate: today,
    calendarMonth: now.getMonth(),
    calendarYear: now.getFullYear(),
  };

  // Set date input to today
  entryDate.value = today;

  // Load today's entry
  loadEntryForDate(today);

  // Render all
  totalEntries.textContent = String(state.entries.length);
  updateStreak();
  analyzeSentiment();
  renderWordCloud();
  renderCalendar();
  renderEntryList();

  // ── Event Listeners ──

  // Save
  btnSave.addEventListener('click', () => {
    saveCurrentEntry();
    flashSaveIndicator();
  });

  // Delete
  btnDelete.addEventListener('click', deleteCurrentEntry);

  // Refresh cloud
  btnRefreshCloud.addEventListener('click', renderWordCloud);

  // Word cloud click
  canvas.addEventListener('click', handleCloudClick);

  // Calendar navigation
  calPrev.addEventListener('click', () => updateCalendarNav(-1));
  calNext.addEventListener('click', () => updateCalendarNav(1));

  // Date change
  entryDate.addEventListener('change', () => {
    const date = entryDate.value;
    state.selectedDate = date;
    loadEntryForDate(date);
    renderCalendar();
  });

  // Text area word count
  entryText.addEventListener('input', updateWordCount);

  // Modal close
  modalClose.addEventListener('click', () => wordModal.classList.add('hidden'));
  wordModal.addEventListener('click', (e) => {
    if (e.target === wordModal) wordModal.classList.add('hidden');
  });

  // Keyboard: Ctrl+Enter to save
  entryText.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      btnSave.click();
    }
  });

  // Resize
  window.addEventListener('resize', handleResize);

  // Keyboard escape to close modal
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      wordModal.classList.add('hidden');
    }
  });

  // Start FPS monitor
  const fps = new FPSMonitor();
  fps.start();
}

// ─── Boot ────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', init);
