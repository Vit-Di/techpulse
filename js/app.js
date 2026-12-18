const STORAGE_KEY = "techpulse-state-v1";
const HN_API = "https://hacker-news.firebaseio.com/v0";

const ICONS = {
  feed: '<path d="M5 4h11a1 1 0 0 1 1 1v14a1 1 0 0 0 1 1H6a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1z"/><path d="M17 8h2a1 1 0 0 1 1 1v9a2 2 0 0 1-2 2"/><path d="M8 8h5M8 12h5M8 16h3"/>',
  learn: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11.5V16c3.5 2.5 8.5 2.5 12 0v-4.5"/><path d="M22 9v5"/>',
  bookmark: '<path d="M7 3h10a1 1 0 0 1 1 1v17l-6-4-6 4V4a1 1 0 0 1 1-1z"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.2-4 4.4-6 8-6s6.8 2 8 6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  flame: '<path d="M12 3c.5 3.5 4.5 5.5 4.5 10.5a4.5 4.5 0 0 1-9 0c0-2.5 1.5-3.5 2-6 1 1 1.5 2 2.5 2.5C12 8 12 5.5 12 3z"/>',
  external: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  up: '<path d="M12 19V6M6 11l6-6 6 6"/>',
  comment: '<path d="M4 5h16v11H9l-5 4z"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  wifi: '<path d="M2 9a15 15 0 0 1 20 0"/><path d="M5.5 12.5a10 10 0 0 1 13 0"/><path d="M9 16a5 5 0 0 1 6 0"/><path d="M12 19.5h.01"/>',
  play: '<path d="M8 5v14l11-7z"/>'
};

const FILTERS = [
  { id: "all", label: "Усі" },
  { id: "unread", label: "Непрочитані" },
  { id: "follow", label: "Мої теми" }
];

const LEARN_TABS = [
  { id: "courses", label: "Курси" },
  { id: "cards", label: "Картки термінів" }
];

const categoryById = Object.fromEntries(CATEGORIES.map((category) => [category.id, category]));
const allLessons = COURSES.flatMap((course) => course.lessons.map((lesson) => ({ ...lesson, course })));
const pluralRules = new Intl.PluralRules("uk");

const view = document.getElementById("view");
const topbar = document.getElementById("topbar");
const tabbar = document.getElementById("tabbar");
const overlay = document.getElementById("overlay");
const sheetContent = document.getElementById("sheet-content");
const searchInput = document.getElementById("search");
const streakChip = document.getElementById("streak-chip");
const savedBadge = document.getElementById("saved-badge");
const toastBox = document.getElementById("toast");

const ui = {
  category: "all",
  filter: "all",
  query: "",
  learnTab: "courses",
  cardIndex: 0,
  flipped: false,
  quiz: null,
  sheet: null,
  live: { status: "idle", items: [], updated: null }
};

let state = loadState();
let toastTimer = null;

function defaultState() {
  return {
    read: [],
    saved: [],
    lessons: [],
    known: [],
    notes: {},
    follow: CATEGORIES.map((category) => category.id),
    activity: {},
    minutes: 0,
    goal: 3
  };
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return { ...defaultState(), ...saved };
  } catch {
    return defaultState();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function icon(name) {
  return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
}

function $(selector) {
  return document.querySelector(selector);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function highlight(text) {
  const safe = escapeHtml(text);
  const query = ui.query.trim();
  if (!query) return safe;
  const pattern = new RegExp(`(${escapeRegExp(escapeHtml(query))})`, "gi");
  return safe.replace(pattern, "<mark>$1</mark>");
}

function plural(count, forms) {
  const map = { one: forms[0], few: forms[1], many: forms[2], other: forms[1] };
  return `${count} ${map[pluralRules.select(count)]}`;
}

function dateKey(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function formatDate(iso) {
  return new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "long" }).format(new Date(iso));
}

function formatLongDate() {
  return new Intl.DateTimeFormat("uk-UA", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
}

function timeAgo(seconds) {
  const diff = Math.max(0, Math.floor(Date.now() / 1000 - seconds));
  const format = new Intl.RelativeTimeFormat("uk", { numeric: "auto" });
  if (diff < 3600) return format.format(-Math.max(1, Math.floor(diff / 60)), "minute");
  if (diff < 86400) return format.format(-Math.floor(diff / 3600), "hour");
  return format.format(-Math.floor(diff / 86400), "day");
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return "Доброї ночі";
  if (hour < 12) return "Доброго ранку";
  if (hour < 18) return "Доброго дня";
  return "Доброго вечора";
}

function getStreak() {
  const day = new Date();
  let count = 0;
  if (!state.activity[dateKey(day)]) day.setDate(day.getDate() - 1);
  while (state.activity[dateKey(day)]) {
    count += 1;
    day.setDate(day.getDate() - 1);
  }
  return count;
}

function logActivity() {
  const key = dateKey();
  state.activity[key] = (state.activity[key] || 0) + 1;
  return state.activity[key] === state.goal;
}

function nextLesson() {
  return allLessons.find((lesson) => !state.lessons.includes(lesson.id));
}

function getFilteredArticles() {
  const query = ui.query.trim().toLowerCase();
  return ARTICLES
    .filter((article) => ui.category === "all" || article.category === ui.category)
    .filter((article) => ui.filter !== "unread" || !state.read.includes(article.id))
    .filter((article) => ui.filter !== "follow" || state.follow.includes(article.category))
    .filter((article) => !query || [article.title, article.excerpt, ...article.tags].join(" ").toLowerCase().includes(query))
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

function segmented(action, options, activeId, id) {
  const index = Math.max(0, options.findIndex((option) => option.id === activeId));
  return `
    <div class="segmented" id="${id}" style="--count:${options.length};--active:${index}" role="tablist">
      ${options.map((option) => `
        <button class="${option.id === activeId ? "on" : ""}" data-action="${action}" data-id="${option.id}" role="tab" aria-selected="${option.id === activeId}">${option.label}</button>
      `).join("")}
    </div>`;
}

function setSegment(container, activeId) {
  if (!container) return;
  container.querySelectorAll("button").forEach((button, index) => {
    const active = button.dataset.id === activeId;
    button.classList.toggle("on", active);
    button.setAttribute("aria-selected", active);
    if (active) container.style.setProperty("--active", index);
  });
}

function emptyState(iconName, title, text, withLink = false) {
  return `
    <div class="empty glass">
      ${icon(iconName)}
      <h3>${title}</h3>
      <p class="muted">${text}</p>
      ${withLink ? '<a class="btn primary" href="#feed">До стрічки</a>' : ""}
    </div>`;
}

function renderHero() {
  const today = state.activity[dateKey()] || 0;
  const progress = Math.min(today / state.goal, 1);
  const circumference = 2 * Math.PI * 50;
  const left = state.goal - today;
  const next = nextLesson();
  const message = left > 0
    ? `До денної цілі — ще ${plural(left, ["матеріал", "матеріали", "матеріалів"])}.`
    : "Денну ціль виконано. Так тримати!";

  return `
    <section class="hero glass">
      <div class="hero-text">
        <p class="eyebrow">${formatLongDate()}</p>
        <h1>${greeting()}</h1>
        <p class="muted">${message}</p>
        <div class="hero-pills">
          <span class="pill">${icon("flame")} ${plural(getStreak(), ["день", "дні", "днів"])} поспіль</span>
          <span class="pill">${icon("check")} ${state.read.length} прочитано</span>
          ${next ? `<button class="pill pill-action" data-action="open-lesson" data-id="${next.id}">${icon("play")} Урок: ${next.title}</button>` : ""}
        </div>
      </div>
      <div class="ring ${progress >= 1 ? "complete" : ""}">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <defs>
            <linearGradient id="ring-gradient" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="#64d2ff"/>
              <stop offset="1" stop-color="#0a84ff"/>
            </linearGradient>
          </defs>
          <circle class="ring-track" cx="60" cy="60" r="50"/>
          ${today ? `<circle class="ring-value" cx="60" cy="60" r="50" style="--c:${circumference};--o:${circumference * (1 - progress)}"/>` : ""}
        </svg>
        <div class="ring-label">
          <b>${today}/${state.goal}</b>
          <small>сьогодні</small>
        </div>
      </div>
    </section>`;
}

function articleCard(article, index = 0, featured = false) {
  const category = categoryById[article.category];
  const isRead = state.read.includes(article.id);
  const isSaved = state.saved.includes(article.id);
  return `
    <article class="card glass glow ${featured ? "featured" : ""} ${isRead ? "is-read" : ""}" style="--cat:${category.color};--d:${index}" data-action="open-article" data-id="${article.id}" role="button" tabindex="0">
      <div class="card-top">
        <span class="tag"><span class="dot"></span>${category.name}</span>
        <span class="level">${article.level}</span>
        <button class="icon-btn ${isSaved ? "on" : ""}" data-action="toggle-save" data-id="${article.id}" aria-label="Зберегти статтю">${icon("bookmark")}</button>
      </div>
      <h3>${highlight(article.title)}</h3>
      <p>${highlight(article.excerpt)}</p>
      <div class="meta">
        <span>${formatDate(article.date)}</span>
        <span>${icon("clock")} ${article.readTime} хв</span>
        ${isRead ? `<span class="read-mark">${icon("check")} Прочитано</span>` : ""}
      </div>
    </article>`;
}

function feedCards(list) {
  if (!list.length) return emptyState("search", "Нічого не знайдено", "Спробуйте інший запит, категорію або фільтр.");
  return list.map((article, index) => articleCard(article, index, index === 0 && list.length > 3)).join("");
}

function feedTitle() {
  return ui.query.trim() ? `Пошук: «${escapeHtml(ui.query.trim())}»` : "Свіжі матеріали";
}

function feedCount(list) {
  return plural(list.length, ["матеріал", "матеріали", "матеріалів"]);
}

function renderFeed() {
  const list = getFilteredArticles();
  const chips = [{ id: "all", name: "Усі", color: "#8e8e93" }, ...CATEGORIES];
  return `
    ${renderHero()}
    <section class="toolbar">
      <div class="chips">
        ${chips.map((chip) => `
          <button class="chip ${ui.category === chip.id ? "on" : ""}" style="--cat:${chip.color}" data-action="set-category" data-id="${chip.id}">
            <span class="dot"></span>${chip.name}
          </button>
        `).join("")}
      </div>
      ${segmented("set-filter", FILTERS, ui.filter, "feed-filter")}
    </section>
    <div class="section-title">
      <h2 id="feed-title">${feedTitle()}</h2>
      <span class="muted small" id="feed-count">${feedCount(list)}</span>
    </div>
    <section class="grid" id="feed-grid">${feedCards(list)}</section>`;
}

function refreshFeed() {
  const grid = $("#feed-grid");
  if (!grid) return;
  const list = getFilteredArticles();
  document.querySelectorAll(".chip").forEach((chip) => chip.classList.toggle("on", chip.dataset.id === ui.category));
  setSegment($("#feed-filter"), ui.filter);
  $("#feed-title").innerHTML = feedTitle();
  $("#feed-count").textContent = feedCount(list);
  grid.innerHTML = feedCards(list);
}

function renderLive() {
  return `
    <section class="page-head">
      <div>
        <p class="eyebrow live-label"><span class="live-dot"></span>Наживо</p>
        <h1>Hacker News</h1>
        <p class="muted">Топ-20 історій із відкритого API. Англійською, оновлюється за запитом.</p>
      </div>
      <button class="btn ghost" data-action="reload-live">${icon("refresh")} Оновити</button>
    </section>
    <div id="live-body">${liveBody()}</div>`;
}

function liveBody() {
  const { status, items, updated } = ui.live;
  if (status === "idle" || status === "loading") {
    return `<div class="live-list">${'<div class="skeleton"></div>'.repeat(6)}</div>`;
  }
  if (status === "error") {
    return `
      <div class="empty glass">
        ${icon("wifi")}
        <h3>Не вдалося завантажити</h3>
        <p class="muted">Перевірте підключення до інтернету і спробуйте ще раз.</p>
        <button class="btn primary" data-action="reload-live">Спробувати знову</button>
      </div>`;
  }
  const time = updated.toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" });
  return `
    <p class="updated">Оновлено о ${time}</p>
    <div class="live-list">${items.map(liveItem).join("")}</div>`;
}

function storyLink(story) {
  const fallback = `https://news.ycombinator.com/item?id=${story.id}`;
  try {
    const url = new URL(story.url);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("bad protocol");
    return { href: url.href, domain: url.hostname.replace(/^www\./, "") };
  } catch {
    return { href: fallback, domain: "news.ycombinator.com" };
  }
}

function liveItem(story, index) {
  const link = storyLink(story);
  return `
    <a class="live-item glass glow" href="${escapeHtml(link.href)}" target="_blank" rel="noopener noreferrer" style="--d:${index}">
      <span class="rank">${index + 1}</span>
      <div>
        <div class="live-title">${escapeHtml(story.title)}</div>
        <div class="live-meta">
          <span class="score">${icon("up")} ${story.score}</span>
          <span>${icon("comment")} ${story.descendants ?? 0}</span>
          <span>${escapeHtml(link.domain)}</span>
          <span>${timeAgo(story.time)}</span>
        </div>
      </div>
      <span class="live-go">${icon("external")}</span>
    </a>`;
}

async function loadLive() {
  if (ui.live.status === "loading") return;
  ui.live.status = "loading";
  updateLive();
  try {
    const response = await fetch(`${HN_API}/topstories.json`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const ids = await response.json();
    const stories = await Promise.all(
      ids.slice(0, 20).map((id) => fetch(`${HN_API}/item/${id}.json`).then((res) => res.json()))
    );
    ui.live.items = stories.filter((story) => story && story.title);
    ui.live.updated = new Date();
    ui.live.status = "done";
  } catch (error) {
    console.error(error);
    ui.live.status = "error";
  }
  updateLive();
}

function updateLive() {
  const body = $("#live-body");
  if (body) body.innerHTML = liveBody();
}

function renderLearn() {
  return `
    <section class="page-head">
      <div>
        <h1>Навчання</h1>
        <p class="muted">Пройдено ${state.lessons.length} з ${plural(allLessons.length, ["уроку", "уроків", "уроків"])}</p>
      </div>
      ${segmented("learn-tab", LEARN_TABS, ui.learnTab, "learn-tabs")}
    </section>
    <div id="learn-body">${learnBody()}</div>`;
}

function learnBody() {
  return ui.learnTab === "courses" ? coursesHtml() : cardsHtml();
}

function coursesHtml() {
  return `
    <div class="courses">
      ${COURSES.map((course, index) => {
        const done = course.lessons.filter((lesson) => state.lessons.includes(lesson.id)).length;
        const percent = Math.round((done / course.lessons.length) * 100);
        return `
          <article class="course glass glow" style="--cat:${course.color};--d:${index}">
            <div class="course-head">
              <span class="course-badge">${course.badge}</span>
              <div>
                <h3>${course.title}</h3>
                <p class="muted small">${course.description}</p>
              </div>
            </div>
            <div class="progress" style="--p:${percent}%"><span></span></div>
            <div class="progress-label">
              <span>${done} з ${course.lessons.length}</span>
              <span>${percent}%</span>
            </div>
            <ul class="lessons">
              ${course.lessons.map((lesson, number) => {
                const isDone = state.lessons.includes(lesson.id);
                return `
                  <li>
                    <button class="lesson ${isDone ? "done" : ""}" data-action="open-lesson" data-id="${lesson.id}">
                      <span class="check">${isDone ? icon("check") : number + 1}</span>
                      <span>${lesson.title}</span>
                      <span class="lesson-time">${lesson.minutes} хв</span>
                    </button>
                  </li>`;
              }).join("")}
            </ul>
          </article>`;
      }).join("")}
    </div>`;
}

function cardsHtml() {
  const term = GLOSSARY[ui.cardIndex];
  const isKnown = state.known.includes(term.term);
  const percent = (state.known.length / GLOSSARY.length) * 100;
  return `
    <div class="flash-wrap">
      <div class="flash-info">
        <span>Картка ${ui.cardIndex + 1} з ${GLOSSARY.length}</span>
        <span>Вивчено ${state.known.length}/${GLOSSARY.length}</span>
      </div>
      <div class="progress" style="--cat:var(--green);--p:${percent}%"><span></span></div>
      <div class="flash ${ui.flipped ? "flipped" : ""}" data-action="flip" role="button" tabindex="0" aria-label="Перевернути картку">
        <div class="flash-inner">
          <div class="flash-face front">
            ${isKnown ? `<span class="known-badge">${icon("check")} Знаю</span>` : ""}
            <span class="eyebrow">Термін</span>
            <h2>${term.term}</h2>
            <p class="muted small">Натисніть або пробіл, щоб перевернути</p>
          </div>
          <div class="flash-face back">
            <span class="eyebrow">${term.term}</span>
            <p>${term.definition}</p>
          </div>
        </div>
      </div>
      <div class="flash-actions">
        <button class="icon-btn big" data-action="card-move" data-step="-1" aria-label="Попередня картка">${icon("left")}</button>
        <button class="btn ghost" data-action="card-mark" data-known="false">Повторити</button>
        <button class="btn success" data-action="card-mark" data-known="true">Знаю</button>
        <button class="icon-btn big" data-action="card-move" data-step="1" aria-label="Наступна картка">${icon("right")}</button>
      </div>
    </div>`;
}

function updateLearnBody() {
  const body = $("#learn-body");
  if (body) body.innerHTML = learnBody();
}

function flipCard() {
  ui.flipped = !ui.flipped;
  const card = $(".flash");
  if (card) card.classList.toggle("flipped", ui.flipped);
}

function moveCard(step) {
  ui.cardIndex = (ui.cardIndex + step + GLOSSARY.length) % GLOSSARY.length;
  ui.flipped = false;
  updateLearnBody();
}

function markCard(known) {
  const term = GLOSSARY[ui.cardIndex].term;
  state.known = state.known.filter((item) => item !== term);
  if (known) state.known.push(term);
  saveState();
  if (known && state.known.length === GLOSSARY.length) toast("Усі терміни вивчено!", "flame");
  moveCard(1);
}

function renderSaved() {
  const list = ARTICLES.filter((article) => state.saved.includes(article.id));
  const subtitle = list.length
    ? `${plural(list.length, ["стаття чекає", "статті чекають", "статей чекають"])} на вас`
    : "Тут з’являться статті, які ви збережете";
  return `
    <section class="page-head">
      <div>
        <h1>Збережене</h1>
        <p class="muted">${subtitle}</p>
      </div>
    </section>
    <section class="grid">
      ${list.length
        ? list.map((article, index) => articleCard(article, index)).join("")
        : emptyState("bookmark", "Поки порожньо", "Натисніть на закладку на картці статті, щоб повернутися до неї пізніше.", true)}
    </section>`;
}

function renderProfile() {
  const tiles = [
    { label: "Статей прочитано", value: state.read.length, icon: "feed", color: "#0a84ff" },
    { label: "Хвилин навчання", value: state.minutes, icon: "clock", color: "#30d158" },
    { label: "Уроків пройдено", value: `${state.lessons.length}<small>/${allLessons.length}</small>`, icon: "learn", color: "#bf5af2" },
    { label: "Днів поспіль", value: getStreak(), icon: "flame", color: "#ff9f0a" }
  ];
  return `
    <section class="page-head">
      <div class="profile-id">
        <span class="avatar">${icon("profile")}</span>
        <div>
          <h1>Профіль</h1>
          <p class="muted">Прогрес зберігається у цьому браузері</p>
        </div>
      </div>
    </section>
    <section class="stats">
      ${tiles.map((tile, index) => `
        <div class="stat glass" style="--c:${tile.color};--d:${index}">
          ${icon(tile.icon)}
          <b class="stat-value">${tile.value}</b>
          <span class="stat-label">${tile.label}</span>
        </div>
      `).join("")}
    </section>
    <section class="panels">
      <div class="panel glass" style="--d:4">
        <div class="panel-head">
          <h3>Активність за тиждень</h3>
          <span class="muted small" id="goal-note">ціль: ${state.goal} на день</span>
        </div>
        ${weekChart()}
      </div>
      <div class="panel glass" style="--d:5">
        <div class="panel-head"><h3>Прочитано за темами</h3></div>
        ${categoryStats()}
      </div>
      <div class="panel glass" style="--d:6">
        <div class="panel-head"><h3>Налаштування</h3></div>
        ${settingsHtml()}
      </div>
    </section>`;
}

function weekChart() {
  const weekday = new Intl.DateTimeFormat("uk-UA", { weekday: "short" });
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - 6 + index);
    return { date, value: state.activity[dateKey(date)] || 0 };
  });
  const max = Math.max(state.goal, ...days.map((day) => day.value));
  return `
    <div class="week" id="week" style="--g:${state.goal / max}">
      ${days.map((day, index) => `
        <div class="bar ${index === 6 ? "today" : ""}">
          <div class="bar-track">
            <div class="bar-fill ${day.value >= state.goal ? "hit" : ""}" style="--h:${(day.value / max) * 100}%;--d:${index}">
              ${day.value ? `<span>${day.value}</span>` : ""}
            </div>
          </div>
          <small>${weekday.format(day.date)}</small>
        </div>
      `).join("")}
    </div>`;
}

function categoryStats() {
  return `
    <div class="cat-stats">
      ${CATEGORIES.map((category) => {
        const articles = ARTICLES.filter((article) => article.category === category.id);
        const read = articles.filter((article) => state.read.includes(article.id)).length;
        return `
          <div class="cat-row" style="--cat:${category.color}">
            <span><span class="dot"></span>${category.name}</span>
            <div class="cat-track"><span style="width:${(read / articles.length) * 100}%"></span></div>
            <b>${read}/${articles.length}</b>
          </div>`;
      }).join("")}
    </div>`;
}

function settingsHtml() {
  return `
    <div class="list">
      <div class="row">
        <div class="row-text">
          <b>Денна ціль</b>
          <small>Статей або уроків на день</small>
        </div>
        <div class="stepper">
          <button data-action="goal" data-step="-1" aria-label="Зменшити ціль">−</button>
          <span id="goal-value">${state.goal}</span>
          <button data-action="goal" data-step="1" aria-label="Збільшити ціль">+</button>
        </div>
      </div>
    </div>
    <p class="list-title">Мої теми у стрічці</p>
    <div class="list">
      ${CATEGORIES.map((category) => `
        <label class="row" style="--cat:${category.color}">
          <span class="row-text"><b><span class="dot"></span>${category.name}</b></span>
          <span class="switch">
            <input type="checkbox" data-follow="${category.id}" ${state.follow.includes(category.id) ? "checked" : ""}>
            <span></span>
          </span>
        </label>
      `).join("")}
    </div>
    <button class="btn danger wide" data-action="reset">Скинути прогрес</button>`;
}

function changeGoal(step) {
  state.goal = Math.min(10, Math.max(1, state.goal + step));
  saveState();
  $("#goal-value").textContent = state.goal;
  $("#goal-note").textContent = `ціль: ${state.goal} на день`;
  $("#week").outerHTML = weekChart();
}

function resetProgress() {
  if (!confirm("Скинути весь прогрес? Цю дію не можна скасувати.")) return;
  state = defaultState();
  saveState();
  ui.cardIndex = 0;
  ui.flipped = false;
  render();
  toast("Прогрес скинуто", "refresh");
}

function articleSheet(id) {
  const article = ARTICLES.find((item) => item.id === id);
  const category = categoryById[article.category];
  const isRead = state.read.includes(id);
  const isSaved = state.saved.includes(id);
  return `
    <header class="sheet-head" style="--cat:${category.color}">
      <div class="sheet-tags">
        <span class="tag"><span class="dot"></span>${category.name}</span>
        <span class="level">${article.level}</span>
      </div>
      <h2>${escapeHtml(article.title)}</h2>
      <div class="meta">
        <span>${formatDate(article.date)}</span>
        <span>${icon("clock")} ${article.readTime} хв читання</span>
        ${isRead ? `<span class="read-mark">${icon("check")} Прочитано</span>` : ""}
      </div>
    </header>
    <p class="lead">${escapeHtml(article.excerpt)}</p>
    <div class="article-body">
      ${article.body.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("")}
    </div>
    <div class="tag-list">
      ${article.tags.map((tag) => `<button class="hashtag" data-action="search-tag" data-tag="${escapeHtml(tag)}">#${escapeHtml(tag)}</button>`).join("")}
    </div>
    <label class="notes">
      <span class="eyebrow">Мої нотатки</span>
      <textarea data-note="${id}" placeholder="Що нового ви дізналися з цієї статті?">${escapeHtml(state.notes[id] || "")}</textarea>
    </label>
    <div class="sheet-actions">
      <button class="btn ghost" data-action="toggle-save" data-id="${id}">${icon("bookmark")} ${isSaved ? "У збереженому" : "Зберегти"}</button>
      <button class="btn primary" data-action="mark-read" data-id="${id}" ${isRead ? "disabled" : ""}>${icon("check")} ${isRead ? "Прочитано" : "Позначити прочитаним"}</button>
    </div>`;
}

function lessonSheet(id) {
  const lesson = allLessons.find((item) => item.id === id);
  const { quiz, course } = lesson;
  const done = state.lessons.includes(id);
  const siblings = course.lessons;
  const next = siblings[siblings.findIndex((item) => item.id === id) + 1];

  const options = quiz.options.map((option, index) => {
    let status = "";
    if (done && index === quiz.answer) status = "correct";
    else if (ui.quiz && ui.quiz.index === index) status = ui.quiz.correct ? "correct" : "wrong";
    return `
      <button class="option ${status}" data-action="answer" data-lesson="${id}" data-index="${index}" ${done ? "disabled" : ""}>
        <span>${String.fromCharCode(65 + index)}</span>${escapeHtml(option)}
      </button>`;
  }).join("");

  return `
    <header class="sheet-head" style="--cat:${course.color}">
      <div class="sheet-tags">
        <span class="tag"><span class="dot"></span>${course.title}</span>
      </div>
      <h2>${escapeHtml(lesson.title)}</h2>
      <div class="meta">
        <span>${icon("clock")} ${lesson.minutes} хв</span>
        ${done ? `<span class="read-mark">${icon("check")} Пройдено</span>` : ""}
      </div>
    </header>
    <div class="article-body">
      ${lesson.content.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("")}
    </div>
    ${lesson.code ? `<pre><code>${escapeHtml(lesson.code)}</code></pre>` : ""}
    <div class="quiz">
      <p class="eyebrow">Перевір себе</p>
      <h3>${escapeHtml(quiz.question)}</h3>
      <div class="options">${options}</div>
    </div>
    ${done && next ? `<button class="btn primary wide next-lesson" data-action="open-lesson" data-id="${next.id}">Наступний урок: ${next.title} ${icon("right")}</button>` : ""}`;
}

function openSheet(renderContent) {
  ui.sheet = renderContent;
  sheetContent.innerHTML = renderContent();
  sheetContent.scrollTop = 0;
  overlay.hidden = false;
  document.body.classList.add("locked");
  requestAnimationFrame(() => requestAnimationFrame(() => overlay.classList.add("open")));
}

function closeSheet() {
  if (!ui.sheet) return;
  ui.sheet = null;
  ui.quiz = null;
  overlay.classList.remove("open");
  document.body.classList.remove("locked");
  setTimeout(() => {
    if (!ui.sheet) overlay.hidden = true;
  }, 450);
}

function refreshSheet() {
  if (ui.sheet) sheetContent.innerHTML = ui.sheet();
}

function openArticle(id) {
  openSheet(() => articleSheet(id));
}

function openLesson(id) {
  ui.quiz = null;
  openSheet(() => lessonSheet(id));
}

function toggleSave(id) {
  const wasSaved = state.saved.includes(id);
  state.saved = wasSaved ? state.saved.filter((item) => item !== id) : [...state.saved, id];
  saveState();
  document.querySelectorAll(`.icon-btn[data-action="toggle-save"][data-id="${id}"]`).forEach((button) => {
    button.classList.toggle("on", !wasSaved);
  });
  if (currentRoute() === "saved") render();
  refreshSheet();
  updateChrome();
  toast(wasSaved ? "Видалено зі збереженого" : "Збережено на потім", "bookmark");
}

function markRead(id) {
  if (state.read.includes(id)) return;
  const article = ARTICLES.find((item) => item.id === id);
  state.read.push(id);
  state.minutes += article.readTime;
  const reachedGoal = logActivity();
  saveState();
  render();
  refreshSheet();
  toast(reachedGoal ? "Денну ціль виконано!" : "Статтю прочитано", reachedGoal ? "flame" : "check");
}

function answerQuiz(lessonId, index) {
  const lesson = allLessons.find((item) => item.id === lessonId);
  const correct = index === lesson.quiz.answer;
  ui.quiz = { index, correct };
  if (correct && !state.lessons.includes(lessonId)) {
    state.lessons.push(lessonId);
    state.minutes += lesson.minutes;
    const reachedGoal = logActivity();
    saveState();
    render();
    toast(reachedGoal ? "Денну ціль виконано!" : "Правильно! Урок пройдено", reachedGoal ? "flame" : "check");
  } else if (!correct) {
    toast("Майже! Спробуйте ще раз", "close", "warn");
  }
  refreshSheet();
}

function searchByTag(tag) {
  closeSheet();
  ui.query = tag;
  ui.category = "all";
  ui.filter = "all";
  searchInput.value = tag;
  if (currentRoute() === "feed") render();
  else location.hash = "feed";
}

function toast(message, iconName = "check", tone = "") {
  toastBox.className = `toast ${tone}`;
  toastBox.innerHTML = `${icon(iconName)}<span>${message}</span>`;
  requestAnimationFrame(() => toastBox.classList.add("show"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastBox.classList.remove("show"), 2400);
}

const routes = {
  feed: renderFeed,
  live: renderLive,
  learn: renderLearn,
  saved: renderSaved,
  profile: renderProfile
};

function currentRoute() {
  const name = location.hash.slice(1);
  return routes[name] ? name : "feed";
}

function updateChrome() {
  const route = currentRoute();
  tabbar.style.setProperty("--i", Object.keys(routes).indexOf(route));
  tabbar.querySelectorAll(".tab").forEach((tab) => {
    const active = tab.dataset.route === route;
    tab.classList.toggle("active", active);
    if (active) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });
  streakChip.innerHTML = `${icon("flame")}<span>${getStreak()}</span>`;
  savedBadge.textContent = state.saved.length;
  savedBadge.hidden = state.saved.length === 0;
}

function render() {
  const route = currentRoute();
  view.innerHTML = routes[route]();
  updateChrome();
  if (route === "live" && ui.live.status === "idle") loadLive();
}

const actions = {
  "set-category": (el) => {
    ui.category = el.dataset.id;
    refreshFeed();
  },
  "set-filter": (el) => {
    ui.filter = el.dataset.id;
    refreshFeed();
  },
  "open-article": (el) => openArticle(el.dataset.id),
  "toggle-save": (el) => toggleSave(el.dataset.id),
  "mark-read": (el) => markRead(el.dataset.id),
  "close-sheet": () => closeSheet(),
  "search-tag": (el) => searchByTag(el.dataset.tag),
  "reload-live": () => loadLive(),
  "learn-tab": (el) => {
    ui.learnTab = el.dataset.id;
    setSegment($("#learn-tabs"), ui.learnTab);
    updateLearnBody();
    if (ui.learnTab === "cards") $(".flash").focus({ preventScroll: true });
  },
  "open-lesson": (el) => openLesson(el.dataset.id),
  "answer": (el) => answerQuiz(el.dataset.lesson, Number(el.dataset.index)),
  "flip": () => flipCard(),
  "card-move": (el) => moveCard(Number(el.dataset.step)),
  "card-mark": (el) => markCard(el.dataset.known === "true"),
  "goal": (el) => changeGoal(Number(el.dataset.step)),
  "reset": () => resetProgress()
};

document.addEventListener("click", (event) => {
  if (event.target === overlay) {
    closeSheet();
    return;
  }
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const handler = actions[target.dataset.action];
  if (handler) handler(target);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeSheet();
    return;
  }

  const typing = event.target.matches("input, textarea");

  if (event.key === "/" && !typing) {
    event.preventDefault();
    searchInput.focus();
    return;
  }

  if ((event.key === "Enter" || event.key === " ") && event.target.matches('[role="button"][data-action]')) {
    event.preventDefault();
    event.target.click();
    return;
  }

  const onCards = currentRoute() === "learn" && ui.learnTab === "cards" && !ui.sheet;
  if (!onCards || typing) return;

  if (event.key === "ArrowRight") moveCard(1);
  if (event.key === "ArrowLeft") moveCard(-1);
  if (event.key === " " && !event.target.closest("button")) {
    event.preventDefault();
    flipCard();
  }
});

document.addEventListener("input", (event) => {
  const id = event.target.dataset.note;
  if (!id) return;
  const text = event.target.value.trim();
  if (text) state.notes[id] = event.target.value;
  else delete state.notes[id];
  saveState();
});

document.addEventListener("change", (event) => {
  const id = event.target.dataset.follow;
  if (!id) return;
  state.follow = event.target.checked
    ? [...state.follow, id]
    : state.follow.filter((item) => item !== id);
  saveState();
});

document.addEventListener("pointermove", (event) => {
  const card = event.target.closest(".glow");
  if (!card) return;
  const rect = card.getBoundingClientRect();
  card.style.setProperty("--mx", `${event.clientX - rect.left}px`);
  card.style.setProperty("--my", `${event.clientY - rect.top}px`);
});

searchInput.addEventListener("input", () => {
  ui.query = searchInput.value;
  if (currentRoute() === "feed") refreshFeed();
  else location.hash = "feed";
});

window.addEventListener("hashchange", () => {
  closeSheet();
  render();
  window.scrollTo(0, 0);
});

window.addEventListener("scroll", () => {
  topbar.classList.toggle("scrolled", window.scrollY > 8);
}, { passive: true });

render();
