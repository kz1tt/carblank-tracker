'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');

const app = express();
const PORT = Number(process.env.PORT || 3040);
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(24).toString('hex');

fs.mkdirSync(DATA_DIR, { recursive: true });

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// ============================================================================
// ROUTE STAGE TEMPLATES
// ============================================================================
const STAGE_TEMPLATES = {
  korea: {
    label: 'Импорт из Южной Кореи',
    points: ['Сеул / Пусан', 'Владивосток · Таможня', 'Город выдачи'],
    stages: [
      'Подбор и выкуп в Южной Корее',
      'Осмотр и фотоотчёт перед отправкой',
      'Отправка в порт Пусан',
      'Морской фрахт до Владивостока',
      'Таможенное оформление, СБКТС и ЭПТС',
      'Автовоз до города выдачи',
      'Финальная проверка и выдача клиенту'
    ]
  },
  japan: {
    label: 'Импорт из Японии (Авто / Мото)',
    points: ['Аукцион Япония', 'Владивосток · Таможня', 'Город выдачи'],
    stages: [
      'Выкуп на аукционе в Японии',
      'Доставка на стоянку порта и фотоопись',
      'Фрахт до Владивостока',
      'Таможня, лаборатория СБКТС и ЭПТС',
      'Отправка автовозом / ТК по РФ',
      'Выдача клиенту'
    ]
  },
  china: {
    label: 'Импорт из Китая',
    points: ['Китай · Инспекция', 'Граница / Таможня РФ', 'Город выдачи'],
    stages: [
      'Выкуп и инспекция в Китае',
      'Экспортное оформление и погрузка',
      'Переход границы и доставка в РФ',
      'Таможня, СБКТС и выпуск ЭПТС',
      'Автовоз до города выдачи',
      'Финальная диагностика и выдача'
    ]
  },
  europe: {
    label: 'Импорт из Европы / ОАЭ',
    points: ['Европа / ОАЭ', 'Таможня / ЭПТС', 'Москва / СПб'],
    stages: [
      'Осмотр и выкуп в Европе / ОАЭ',
      'Экспортные документы и логистика',
      'Прибытие и таможенная очистка',
      'Оформление СБКТС и ЭПТС',
      'Доставка и выдача клиенту'
    ]
  },
  rf: {
    label: 'Автоподбор по РФ',
    points: ['Осмотр авто', 'Юр. проверка', 'Выдача'],
    stages: [
      'Выездная диагностика и проверка ЛКП',
      'Юридическая проверка и торг',
      'Оформление сделки и страховка',
      'Передача автомобиля клиенту'
    ]
  }
};

function buildStagesFromTemplate(templateKey, activeIndex = 0, dates = []) {
  const tpl = STAGE_TEMPLATES[templateKey] || STAGE_TEMPLATES.korea;
  return tpl.stages.map((title, idx) => ({
    id: `st_${idx + 1}`,
    title,
    date: dates[idx] || '',
    note: '',
    status: idx < activeIndex ? 'done' : idx === activeIndex ? 'active' : 'pending'
  }));
}

function defaultDb() {
  const now = new Date().toISOString();
  const s1 = buildStagesFromTemplate('korea', 4, ['04 дек', '06 дек', '09 дек', '16 дек', 'в работе', '~29 дек', '~18 янв']);
  s1[0].note = 'Авто выкуплено у официального дилера в Сеуле, задаток проведён.';
  s1[1].note = 'Проверен толщиномером и дилерским сканером — родной окрас, замечаний нет.';
  s1[3].note = 'Судно прибыло в порт Владивосток, коносамент загружен на Диск.';
  s1[4].note = 'Подана таможенная декларация, ожидаем выпуск действующего ЭПТС в течение 2–3 рабочих дней.';

  const s2 = buildStagesFromTemplate('europe', 3, ['01 дек', '08 дек', '17 дек', 'в работе', '~28 дек']);
  s2[3].note = 'Лаборатория пройдена, ЭПТС переходит в статус «Действующий» завтра.';

  const s3 = buildStagesFromTemplate('japan', 5, ['18 ноя', '24 ноя', '03 дек', '12 дек', '21 дек', 'готов']);
  s3[5].note = 'Мотоцикл прошёл финальный осмотр и ждёт выдачу в офисе CarBlank.';

  return {
    settings: {
      brandName: 'CarBlank',
      tagline: 'Персональный Автомобильный Сервис',
      managerPhone: '+7 (981) 688-09-58',
      managerPhoneRaw: '+79816880958',
      managerTg: 'https://t.me/CarBlank_SPB',
      managerWa: 'https://wa.me/79816880958',
      siteUrl: 'https://car-blank.ru/',
      publicBaseUrl: process.env.PUBLIC_BASE_URL || '',
      webhookSecret: process.env.WEBHOOK_SECRET || ('cb_wh_' + crypto.randomBytes(6).toString('hex')),
      tgBotToken: process.env.TG_BOT_TOKEN || '',
      requireAdminPin: process.env.REQUIRE_ADMIN_PIN === '1',
      adminPin: process.env.ADMIN_PIN || '2026',
      hideAdminLinkOnClient: false,
      bitrixStageMap: {
        NEW: 0,
        PREPARATION: 1,
        PREPAYMENT_INVOICE: 2,
        EXECUTING: 3,
        FINAL_INVOICE: 4,
        UC_AUTOVOZ: 5,
        WON: 6
      }
    },
    orders: [
      {
        code: 'CB-4821',
        bitrixDealId: '10482',
        clientName: 'Алексей К.',
        clientPhone: '+7 (921) 555-01-42',
        clientTg: '@alex_spb',
        clientChatId: '',
        vehicleType: 'auto',
        title: 'Kia Sorento Hybrid',
        year: '2021',
        template: 'korea',
        countryFrom: 'Южная Корея',
        cityTo: 'Санкт-Петербург',
        routeLabel: 'Южная Корея → Владивосток → Санкт-Петербург',
        routePoints: ['Пусан (Корея)', 'Владивосток · Таможня', 'Санкт-Петербург'],
        specs: {
          power: '230 л.с.',
          engine: '1.6 гибрид',
          mileage: 'По осмотру',
          drive: 'Полный',
          vin: '',
          color: 'Серый металлик'
        },
        eta: '18 января',
        yandexDiskUrl: 'https://disk.yandex.ru/d/nGbpc1dvtn4NwA',
        coverUrl: '/assets/demo-bmw-m4.webp',
        managerNote: 'Осмотр на стоянке в Корее выполнен. Фотоотчёт и видеообзоры загружены в папку ниже.',
        stages: s1,
        demoFiles: {
          photos: [
            { name: 'Осмотр кузова — общий вид.jpg', folder: 'Осмотр в Корее', size: 2410000, url: '/assets/demo-bmw-m4.webp' },
            { name: 'Фото в боксе при проверке.jpg', folder: 'Осмотр в Корее', size: 3120000, url: '/assets/demo-bmw-m5.webp' },
            { name: 'Передняя часть и оптика.jpg', folder: 'Порт Пусан', size: 1980000, url: '/assets/demo-bmw-m4.webp' }
          ],
          docs: [
            { name: 'Инвойс и договор.pdf', folder: 'Документы сделки', size: 0, ext: 'PDF' },
            { name: 'Коносамент.pdf', folder: 'Фрахт и порт', size: 0, ext: 'PDF' },
            { name: 'Декларация и ЭПТС.pdf', folder: 'Таможня', size: 0, ext: 'PDF' }
          ]
        },
        views: 14,
        lastViewedAt: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
        createdAt: now,
        updatedAt: now
      },
      {
        code: 'CB-4819',
        bitrixDealId: '10479',
        clientName: 'Дмитрий В.',
        clientPhone: '+7 (916) 440-19-80',
        clientTg: '@dmitry_msk',
        clientChatId: '',
        vehicleType: 'auto',
        title: 'BMW M5 Competition F90',
        year: '2021',
        template: 'europe',
        countryFrom: 'Германия',
        cityTo: 'Москва',
        routeLabel: 'Германия → Минск → Москва',
        routePoints: ['Мюнхен', 'Таможня / ЭПТС', 'Москва'],
        specs: {
          power: '625 л.с.',
          engine: '4.4 V8 бензин',
          mileage: '24 100 км',
          drive: 'Полный M xDrive',
          vin: 'WBSJF01050G982114',
          color: 'Black Sapphire'
        },
        eta: '28 декабря',
        yandexDiskUrl: '',
        coverUrl: '/assets/demo-bmw-m5.webp',
        managerNote: 'Оформляем ЭПТС, завтра согласуем удобное время выдачи в Москве.',
        stages: s2,
        demoFiles: {
          photos: [
            { name: 'Приёмка в Германии.jpg', folder: 'Осмотр', size: 2850000, url: '/assets/demo-bmw-m5.webp' }
          ],
          docs: [
            { name: 'Экспортная EX-1.pdf', folder: 'Документы сделки', size: 0, ext: 'PDF' },
            { name: 'СБКТС и ЭПТС.pdf', folder: 'Таможня', size: 0, ext: 'PDF' }
          ]
        },
        views: 9,
        lastViewedAt: new Date(Date.now() - 48 * 60 * 1000).toISOString(),
        createdAt: now,
        updatedAt: now
      },
      {
        code: 'CB-4814',
        bitrixDealId: '10461',
        clientName: 'Максим С.',
        clientPhone: '+7 (914) 310-77-11',
        clientTg: '@max_moto',
        clientChatId: '',
        vehicleType: 'moto',
        title: 'Kawasaki Ninja ZX-6R',
        year: '2023',
        template: 'japan',
        countryFrom: 'Япония',
        cityTo: 'Владивосток',
        routeLabel: 'Аукцион BDS Япония → Владивосток',
        routePoints: ['Аукцион BDS', 'Порт Тояма', 'Владивосток'],
        specs: {
          power: '130 л.с.',
          engine: '636 см³',
          mileage: '4 200 км',
          drive: 'Цепь',
          vin: 'ZX636G-019482',
          color: 'Metallic Matte Black'
        },
        eta: 'Готов к выдаче',
        yandexDiskUrl: '',
        coverUrl: '/assets/demo-bmw-m5.webp',
        managerNote: 'Полный пакет документов (ЭПТС, ГТД, аукционный лист) готов к передаче.',
        stages: s3,
        demoFiles: {
          photos: [
            { name: 'Аукционное фото BDS.jpg', folder: 'Япония', size: 1320000, url: '/assets/demo-bmw-m5.webp' }
          ],
          docs: [
            { name: 'Аукционный лист BDS.pdf', folder: 'Аукцион', size: 0, ext: 'PDF' },
            { name: 'Выписка ЭПТС.pdf', folder: 'Таможня', size: 0, ext: 'PDF' }
          ]
        },
        views: 21,
        lastViewedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
        createdAt: now,
        updatedAt: now
      }
    ],
    webhookLogs: [],
    notifyLogs: []
  };
}

function loadDb() {
  if (!fs.existsSync(DB_FILE)) {
    const init = defaultDb();
    saveDb(init);
    return init;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    const def = defaultDb();
    parsed.settings = { ...def.settings, ...(parsed.settings || {}) };
    parsed.webhookLogs = parsed.webhookLogs || [];
    parsed.notifyLogs = parsed.notifyLogs || [];
    parsed.orders = (parsed.orders || []).map((o) => {
      if (!o.routePoints || !o.routePoints.length) {
        const tpl = STAGE_TEMPLATES[o.template] || STAGE_TEMPLATES.korea;
        o.routePoints = [o.countryFrom || tpl.points[0], tpl.points[1], o.cityTo || tpl.points[2]];
      }
      return o;
    });
    return parsed;
  } catch (err) {
    console.error('DB read error, re-initializing:', err);
    const init = defaultDb();
    saveDb(init);
    return init;
  }
}

function saveDb(dbObj) {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(dbObj, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

let db = loadDb();

// ============================================================================
// ADMIN PIN SESSION AUTH (Cleanly disabled in demo mode, 1-click ON for prod)
// ============================================================================
function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie || '';
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  });
  return out;
}

function makeAdminCookieValue() {
  return crypto.createHmac('sha256', SESSION_SECRET).update(`admin:${db.settings.adminPin}`).digest('hex');
}

function isAdminAuthed(req) {
  if (!db.settings.requireAdminPin) return true;
  const cookies = parseCookies(req);
  return cookies.cb_admin === makeAdminCookieValue();
}

function requireAdmin(req, res, next) {
  if (isAdminAuthed(req)) return next();
  return res.status(401).json({ error: 'Требуется PIN-код администратора', authRequired: true });
}

app.get('/api/auth/status', (req, res) => {
  res.json({
    requireAdminPin: !!db.settings.requireAdminPin,
    authenticated: isAdminAuthed(req)
  });
});

app.post('/api/auth/login', (req, res) => {
  const pin = String(req.body?.pin || '').trim();
  if (!db.settings.requireAdminPin || pin === String(db.settings.adminPin)) {
    res.setHeader('Set-Cookie', `cb_admin=${encodeURIComponent(makeAdminCookieValue())}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`);
    return res.json({ ok: true });
  }
  return res.status(401).json({ error: 'Неверный PIN-код' });
});

app.post('/api/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', 'cb_admin=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  res.json({ ok: true });
});

// ============================================================================
// TELEGRAM BOT PUSH NOTIFICATION HELPER
// ============================================================================
async function sendTelegramStageAlert(order, stageTitle, reqOrigin = '') {
  const token = (db.settings.tgBotToken || '').trim();
  const chatId = (order.clientChatId || '').trim();
  const baseUrl = (db.settings.publicBaseUrl || reqOrigin || '').replace(/\/$/, '');
  const trackUrl = baseUrl ? `${baseUrl}/t/${order.code}` : `/t/${order.code}`;

  const text =
    `🚗 <b>Обновление статуса CarBlank</b>\n\n` +
    `<b>${order.title}</b> ${order.year ? `(${order.year})` : ''}\n` +
    `Заказ: <code>#${order.code}</code>\n\n` +
    `📍 <b>Текущий этап:</b> ${stageTitle}\n` +
    (order.eta ? `📅 <b>Ориентир выдачи:</b> ${order.eta}\n` : '') +
    (order.managerNote ? `\n💬 ${order.managerNote}\n` : '') +
    `\nФото и документы по авто доступны в вашем личном трекере.`;

  if (!token || !chatId) {
    return { sent: false, reason: 'bot_or_chat_not_configured', previewText: text, trackUrl };
  }

  try {
    const body = {
      chat_id: chatId,
      text,
      parse_mode: 'HTML'
    };
    if (/^https?:\/\//i.test(trackUrl) && !/127\.0\.0\.1|localhost/.test(trackUrl)) {
      body.reply_markup = {
        inline_keyboard: [[{ text: 'Открыть трекер и документы', url: trackUrl }]]
      };
    }
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const j = await r.json();
    const ok = !!j.ok;
    db.notifyLogs.unshift({
      at: new Date().toISOString(),
      code: order.code,
      chatId,
      stageTitle,
      ok,
      error: ok ? '' : (j.description || 'Telegram API error')
    });
    db.notifyLogs = db.notifyLogs.slice(0, 20);
    saveDb(db);
    return { sent: ok, error: ok ? null : j.description, previewText: text, trackUrl };
  } catch (err) {
    return { sent: false, error: err.message, previewText: text, trackUrl };
  }
}

// ============================================================================
// REAL YANDEX.DISK PUBLIC FOLDER ENGINE
// ============================================================================
const ydiskCache = new Map();
const YDISK_TTL_MS = 90 * 1000;

const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'heic', 'heif', 'jfif']);
const VIDEO_EXTS = new Set(['mp4', 'mov', 'webm', 'm4v', 'avi', 'mkv']);

function getExt(name) {
  const idx = (name || '').lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

function normalizeYandexUrl(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let s = raw.trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    const host = u.hostname.toLowerCase();
    const ok =
      host === 'disk.yandex.ru' ||
      host === 'disk.yandex.com' ||
      host === 'disk.yandex.by' ||
      host === 'disk.yandex.kz' ||
      host === 'yadi.sk' ||
      host.endsWith('.yandex.ru') ||
      host.endsWith('.yandex.com');
    return ok ? u.toString() : '';
  } catch {
    return '';
  }
}

async function fetchYandexResource(publicKey, subpath = '') {
  const qs = new URLSearchParams({
    public_key: publicKey,
    limit: '100',
    preview_size: 'XL',
    preview_crop: 'false'
  });
  if (subpath) qs.set('path', subpath);

  const apiUrl = `https://cloud-api.yandex.net/v1/disk/public/resources?${qs.toString()}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(apiUrl, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'CarBlankTracker/1.0' }
    });
    const text = await res.text();
    let json = {};
    try { json = JSON.parse(text); } catch {}
    if (!res.ok) {
      const msg = json.message || json.description || `Яндекс.Диск ответил ошибкой ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

function pickSizeUrl(item, pref) {
  if (Array.isArray(item.sizes) && item.sizes.length) {
    for (const name of pref) {
      const hit = item.sizes.find((s) => s.name === name && s.url);
      if (hit) return hit.url;
    }
    const any = item.sizes.find((s) => s.url);
    if (any) return any.url;
  }
  return item.preview || '';
}

function classifyItem(item, folderName, publicKey) {
  const ext = getExt(item.name);
  const mediaType = item.media_type || '';
  const itemPath = item.path || ('/' + item.name);
  const qsBase = `public_key=${encodeURIComponent(publicKey)}&path=${encodeURIComponent(itemPath)}&name=${encodeURIComponent(item.name || 'file')}`;
  const viewProxy = `/api/ydisk/view?${qsBase}`;
  const downloadProxy = `/api/ydisk/view?${qsBase}&dl=1`;
  const rawMini = pickSizeUrl(item, ['S', 'M', 'L', 'DEFAULT']);
  const rawThumb = pickSizeUrl(item, ['XL', 'L', 'M', 'XXL', 'DEFAULT']);
  const rawHd = pickSizeUrl(item, ['XXXL', 'XXL', 'XL', 'L', 'DEFAULT']);
  const miniProxy = rawMini ? `/api/ydisk/preview?src=${encodeURIComponent(rawMini)}` : null;
  const previewProxy = rawThumb ? `/api/ydisk/preview?src=${encodeURIComponent(rawThumb)}` : null;
  const hdProxy = rawHd ? `/api/ydisk/preview?src=${encodeURIComponent(rawHd)}` : null;

  if (mediaType === 'image' || IMAGE_EXTS.has(ext)) {
    return {
      kind: 'photo',
      data: {
        name: item.name,
        folder: folderName,
        size: item.size || 0,
        ext: ext.toUpperCase() || 'IMG',
        path: itemPath,
        modified: item.modified || '',
        thumbUrl: miniProxy || previewProxy || viewProxy,
        previewUrl: previewProxy || viewProxy,
        hdUrl: hdProxy || viewProxy,
        fullUrl: viewProxy,
        downloadUrl: downloadProxy
      }
    };
  }
  if (mediaType === 'video' || VIDEO_EXTS.has(ext)) {
    return {
      kind: 'video',
      data: {
        name: item.name,
        folder: folderName,
        size: item.size || 0,
        ext: ext.toUpperCase() || 'VIDEO',
        path: itemPath,
        modified: item.modified || '',
        previewUrl: previewProxy,
        viewUrl: viewProxy,
        downloadUrl: downloadProxy
      }
    };
  }
  return {
    kind: 'doc',
    data: {
      name: item.name,
      folder: folderName,
      size: item.size || 0,
      ext: ext.toUpperCase() || 'FILE',
      path: itemPath,
      modified: item.modified || '',
      viewUrl: viewProxy,
      downloadUrl: downloadProxy
    }
  };
}

async function loadYandexFolder(rawUrl, forceRefresh = false) {
  const publicKey = normalizeYandexUrl(rawUrl);
  if (!publicKey) {
    const err = new Error('Некорректная ссылка на Яндекс.Диск. Ожидается ссылка вида https://disk.yandex.ru/d/...');
    err.status = 400;
    throw err;
  }

  const cached = ydiskCache.get(publicKey);
  if (!forceRefresh && cached && Date.now() - cached.at < YDISK_TTL_MS) {
    return cached.payload;
  }

  const root = await fetchYandexResource(publicKey);
  const photos = [];
  const videos = [];
  const docs = [];
  const foldersSet = new Set();

  if (root.type === 'file') {
    const c = classifyItem(root, 'Файлы', publicKey);
    if (c.kind === 'photo') photos.push(c.data);
    else if (c.kind === 'video') videos.push(c.data);
    else docs.push(c.data);
    foldersSet.add('Файлы');
  } else {
    const rootItems = (root._embedded && root._embedded.items) || [];
    const subfolders = [];

    for (const item of rootItems) {
      if (item.type === 'dir') {
        subfolders.push(item);
      } else {
        const folderLabel = root.name || 'Основная папка';
        const c = classifyItem(item, folderLabel, publicKey);
        foldersSet.add(folderLabel);
        if (c.kind === 'photo') photos.push(c.data);
        else if (c.kind === 'video') videos.push(c.data);
        else docs.push(c.data);
      }
    }

    const subResults = await Promise.allSettled(
      subfolders.slice(0, 10).map((dir) =>
        fetchYandexResource(publicKey, dir.path).then((res) => ({ dirName: dir.name, res }))
      )
    );

    for (const sr of subResults) {
      if (sr.status !== 'fulfilled') continue;
      const { dirName, res } = sr.value;
      const items = (res._embedded && res._embedded.items) || [];
      for (const item of items) {
        if (item.type === 'dir') continue;
        foldersSet.add(dirName);
        const c = classifyItem(item, dirName, publicKey);
        if (c.kind === 'photo') photos.push(c.data);
        else if (c.kind === 'video') videos.push(c.data);
        else docs.push(c.data);
      }
    }
  }

  const payload = {
    source: 'yandex',
    publicKey,
    folderTitle: root.name || 'Папка Яндекс.Диска',
    totalCount: photos.length + videos.length + docs.length,
    folders: Array.from(foldersSet),
    photos,
    videos,
    docs,
    syncedAt: new Date().toISOString()
  };

  ydiskCache.set(publicKey, { at: Date.now(), payload });
  return payload;
}

// ============================================================================
// API ROUTES
// ============================================================================
app.get('/api/ydisk', async (req, res) => {
  try {
    const data = await loadYandexFolder(req.query.url || '', req.query.refresh === '1');
    res.json(data);
  } catch (err) {
    res.status(err.status || 502).json({ error: err.message || 'Ошибка чтения Яндекс.Диска' });
  }
});

app.get('/api/ydisk/preview', async (req, res) => {
  const src = String(req.query.src || '');
  try {
    const u = new URL(src);
    const h = u.hostname.toLowerCase();
    if (!h.endsWith('.yandex.net') && !h.endsWith('.yandex.ru') && !h.endsWith('.yandex.com')) {
      return res.status(403).send('Forbidden host');
    }
    const r = await fetch(u.toString(), { redirect: 'follow', headers: { 'User-Agent': 'CarBlankTracker/1.0' } });
    if (!r.ok) return res.status(r.status).send('Upstream error');
    const buf = Buffer.from(await r.arrayBuffer());
    res.set('Content-Type', r.headers.get('content-type') || 'image/jpeg');
    res.set('Cache-Control', 'public, max-age=1800');
    res.send(buf);
  } catch {
    res.status(502).send('Preview fetch failed');
  }
});

const MIME_BY_EXT = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  txt: 'text/plain; charset=utf-8'
};

const ydiskHrefCache = new Map();
const YDISK_HREF_TTL_MS = 4 * 60 * 1000;

async function resolveYandexDownloadHref(publicKey, itemPath) {
  const key = `${publicKey}::${itemPath}`;
  const hit = ydiskHrefCache.get(key);
  if (hit && Date.now() - hit.at < YDISK_HREF_TTL_MS) return hit.href;

  const qs = new URLSearchParams({ public_key: publicKey });
  if (itemPath) qs.set('path', itemPath);
  const metaRes = await fetch(`https://cloud-api.yandex.net/v1/disk/public/resources/download?${qs.toString()}`, {
    headers: { Accept: 'application/json', 'User-Agent': 'CarBlankTracker/1.0' }
  });
  const meta = await metaRes.json();
  if (!metaRes.ok || !meta.href) {
    const err = new Error(meta.message || 'Не удалось получить файл');
    err.status = metaRes.status || 502;
    throw err;
  }
  ydiskHrefCache.set(key, { at: Date.now(), href: meta.href });
  return meta.href;
}

// Stream file inline directly through our own domain (supports HTTP Range 206 for iPhone video playback!)
app.get('/api/ydisk/view', async (req, res) => {
  const publicKey = normalizeYandexUrl(String(req.query.public_key || ''));
  const itemPath = String(req.query.path || '');
  const fileName = String(req.query.name || 'document');
  const forceDownload = req.query.dl === '1';
  if (!publicKey) return res.status(400).send('Invalid public_key');

  try {
    const href = await resolveYandexDownloadHref(publicKey, itemPath);
    const upHeaders = { 'User-Agent': 'CarBlankTracker/1.0' };
    if (req.headers.range && !forceDownload) upHeaders.Range = req.headers.range;

    let fileRes = await fetch(href, { redirect: 'follow', headers: upHeaders });
    if (fileRes.status === 403 || fileRes.status === 410) {
      ydiskHrefCache.delete(`${publicKey}::${itemPath}`);
      const freshHref = await resolveYandexDownloadHref(publicKey, itemPath);
      fileRes = await fetch(freshHref, { redirect: 'follow', headers: upHeaders });
    }
    if (!fileRes.ok && fileRes.status !== 206) {
      return res.status(fileRes.status).send('Ошибка загрузки файла');
    }

    const ext = getExt(fileName);
    const ctype = MIME_BY_EXT[ext] || fileRes.headers.get('content-type') || 'application/octet-stream';
    const disp = forceDownload ? 'attachment' : 'inline';
    const safeAscii = fileName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '') || 'file';

    res.status(fileRes.status);
    res.set('Content-Type', ctype);
    res.set('Content-Disposition', `${disp}; filename="${safeAscii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
    res.set('Accept-Ranges', 'bytes');
    res.set('Cache-Control', 'private, max-age=600');
    const clen = fileRes.headers.get('content-length');
    if (clen) res.set('Content-Length', clen);
    const crange = fileRes.headers.get('content-range');
    if (crange) res.set('Content-Range', crange);

    if (fileRes.body) {
      const { Readable } = require('stream');
      const nodeStream = Readable.fromWeb(fileRes.body);
      req.on('close', () => nodeStream.destroy());
      nodeStream.on('error', () => { if (!res.headersSent) res.status(502).end(); });
      nodeStream.pipe(res);
    } else {
      res.send(Buffer.from(await fileRes.arrayBuffer()));
    }
  } catch (err) {
    if (!res.headersSent) res.status(err.status || 502).send(err.message || 'Ошибка открытия файла');
  }
});

app.get('/api/ydisk/download', async (req, res) => {
  const qs = new URLSearchParams(req.query);
  qs.set('dl', '1');
  res.redirect(302, `/api/ydisk/view?${qs.toString()}`);
});

// Printable demo document preview (when Yandex.Disk folder isn't attached yet)
app.get('/api/public/orders/:code/demo-doc/:idx', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const idx = Number(req.params.idx || 0);
  const order = db.orders.find((o) => o.code.toUpperCase() === code);
  const doc = order?.demoFiles?.docs?.[idx];
  if (!order || !doc) return res.status(404).send('Документ не найден');

  res.type('html').send(`<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${doc.name}</title>
  <style>body{font-family:system-ui,-apple-system,sans-serif;background:#f4f5f7;color:#111;margin:0;padding:32px 16px}.sheet{max-width:740px;margin:0 auto;background:#fff;border:1px solid #e2e5eb;border-radius:12px;padding:32px;box-shadow:0 8px 30px rgba(0,0,0,.06)}.head{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #ff620a;padding-bottom:16px;margin-bottom:22px}.badge{background:#fff3ec;color:#d94e00;font-weight:700;padding:6px 12px;border-radius:6px;font-size:12px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:18px 0}.cell{background:#f8f9fb;padding:12px;border-radius:8px;border:1px solid #eceef2}.k{font-size:11px;color:#6b7280;text-transform:uppercase}.v{font-size:14px;font-weight:700;margin-top:3px}.note{background:#f9fafb;border-left:3px solid #ff620a;padding:14px;border-radius:6px;margin-top:18px;font-size:14px;line-height:1.5}.btn{margin-top:22px;padding:10px 18px;background:#ff620a;color:#fff;border:0;border-radius:8px;font-weight:700;cursor:pointer}@media print{.btn{display:none}body{background:#fff;padding:0}.sheet{box-shadow:none;border:0}}</style></head>
  <body><div class="sheet"><div class="head"><div><strong style="font-size:20px;">CarBlank</strong><div style="font-size:12px;color:#6b7280;">Персональный Автомобильный Сервис</div></div><span class="badge">Демо-документ · #${order.code}</span></div>
  <h1 style="font-size:20px;margin:0 0 6px;">${doc.name}</h1><p style="color:#6b7280;font-size:13px;margin:0;">Раздел: ${doc.folder} · Заказ #${order.code}</p>
  <div class="grid"><div class="cell"><div class="k">Автомобиль</div><div class="v">${order.title} (${order.year || '—'})</div></div><div class="cell"><div class="k">VIN / Кузов</div><div class="v">${order.specs?.vin || '—'}</div></div>
  <div class="cell"><div class="k">Маршрут</div><div class="v">${order.routeLabel}</div></div><div class="cell"><div class="k">Характеристики</div><div class="v">${order.specs?.power || '—'} · ${order.specs?.engine || '—'}</div></div></div>
  <div class="note">${doc.summary || 'После привязки реальной папки Яндекс.Диска здесь открывается оригинальный PDF-файл клиента напрямую с Яндекс.Диска.'}</div>
  <button class="btn" onclick="window.print()">Распечатать / Сохранить PDF</button></div></body></html>`);
});

app.get('/api/public/orders/:code', async (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const order = db.orders.find((o) => o.code.toUpperCase() === code);
  if (!order) return res.status(404).json({ error: 'Трекер с таким кодом не найден' });

  const isPreview = req.query.preview === '1';
  if (!isPreview) {
    order.views = (order.views || 0) + 1;
    order.lastViewedAt = new Date().toISOString();
    saveDb(db);
  }

  let files = null;
  let ydiskError = null;
  if (order.yandexDiskUrl) {
    try {
      files = await loadYandexFolder(order.yandexDiskUrl, req.query.refresh === '1');
    } catch (err) {
      ydiskError = err.message;
    }
  }

  res.json({
    order: {
      code: order.code,
      vehicleType: order.vehicleType,
      title: order.title,
      year: order.year,
      countryFrom: order.countryFrom,
      cityTo: order.cityTo,
      routeLabel: order.routeLabel,
      routePoints: order.routePoints,
      specs: order.specs,
      eta: order.eta,
      coverUrl: order.coverUrl,
      yandexDiskUrl: order.yandexDiskUrl,
      managerNote: order.managerNote,
      stages: order.stages,
      updatedAt: order.updatedAt
    },
    files: files || {
      source: 'demo',
      folderTitle: 'Демо-папка (прикрепите ссылку Яндекс.Диска в админке)',
      totalCount: (order.demoFiles?.photos?.length || 0) + (order.demoFiles?.docs?.length || 0),
      folders: Array.from(new Set([
        ...(order.demoFiles?.photos || []).map((p) => p.folder),
        ...(order.demoFiles?.docs || []).map((d) => d.folder)
      ])),
      photos: (order.demoFiles?.photos || []).map((p) => ({
        ...p,
        previewUrl: p.url,
        fullUrl: p.url,
        downloadUrl: p.url
      })),
      videos: [],
      docs: (order.demoFiles?.docs || []).map((d) => ({
        name: d.name,
        folder: d.folder,
        ext: d.ext || 'PDF',
        size: 0
      })),
      syncedAt: order.updatedAt
    },
    ydiskError,
    brand: {
      brandName: db.settings.brandName,
      tagline: db.settings.tagline,
      managerPhone: db.settings.managerPhone,
      managerPhoneRaw: db.settings.managerPhoneRaw,
      managerTg: db.settings.managerTg,
      managerWa: db.settings.managerWa,
      siteUrl: db.settings.siteUrl,
      showAdminLink: isPreview || !db.settings.hideAdminLinkOnClient
    }
  });
});

// Admin endpoints
app.get('/api/admin/bootstrap', requireAdmin, (req, res) => {
  res.json({
    orders: db.orders,
    settings: {
      ...db.settings,
      tgBotToken: db.settings.tgBotToken ? '••••••••' : '',
      hasTgBotToken: !!db.settings.tgBotToken
    },
    templates: STAGE_TEMPLATES,
    webhookLogs: db.webhookLogs.slice(0, 15),
    notifyLogs: db.notifyLogs.slice(0, 10)
  });
});

app.post('/api/admin/orders', requireAdmin, (req, res) => {
  const b = req.body || {};
  const template = b.template && STAGE_TEMPLATES[b.template] ? b.template : 'korea';
  const tpl = STAGE_TEMPLATES[template];
  const randNum = Math.floor(1000 + Math.random() * 8999);
  const code = (b.code || `CB-${randNum}`).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');

  if (db.orders.some((o) => o.code.toUpperCase() === code)) {
    return res.status(409).json({ error: `Код ${code} уже существует` });
  }

  const activeIdx = Math.max(0, Math.min(Number(b.activeStageIndex || 0), tpl.stages.length - 1));
  const stages = Array.isArray(b.stages) && b.stages.length
    ? b.stages
    : buildStagesFromTemplate(template, activeIdx);

  const now = new Date().toISOString();
  const routeLabel = String(b.routeLabel || tpl.points.join(' → ')).trim();
  const routeParts = routeLabel.split(/→|->|—/).map((s) => s.trim()).filter(Boolean);
  const routePoints = routeParts.length >= 3
    ? [routeParts[0], routeParts[1], routeParts[routeParts.length - 1]]
    : routeParts.length === 2
      ? [routeParts[0], 'Таможня / ЭПТС', routeParts[1]]
      : tpl.points;

  const order = {
    code,
    bitrixDealId: String(b.bitrixDealId || '').trim(),
    clientName: String(b.clientName || 'Клиент').trim(),
    clientPhone: String(b.clientPhone || '').trim(),
    clientTg: String(b.clientTg || '').trim(),
    clientChatId: String(b.clientChatId || '').trim(),
    vehicleType: b.vehicleType === 'moto' ? 'moto' : 'auto',
    title: String(b.title || 'Новый автомобиль').trim(),
    year: String(b.year || '').trim(),
    template,
    countryFrom: routePoints[0],
    cityTo: routePoints[routePoints.length - 1],
    routeLabel,
    routePoints,
    specs: {
      power: String(b.specs?.power || '').trim(),
      engine: String(b.specs?.engine || '').trim(),
      mileage: String(b.specs?.mileage || '').trim(),
      drive: String(b.specs?.drive || '').trim(),
      vin: String(b.specs?.vin || '').trim(),
      color: String(b.specs?.color || '').trim()
    },
    eta: String(b.eta || 'Уточняется').trim(),
    yandexDiskUrl: normalizeYandexUrl(b.yandexDiskUrl || ''),
    coverUrl: String(b.coverUrl || '').trim(),
    managerNote: String(b.managerNote || '').trim(),
    stages,
    demoFiles: { photos: [], docs: [] },
    views: 0,
    lastViewedAt: null,
    createdAt: now,
    updatedAt: now
  };

  db.orders.unshift(order);
  saveDb(db);
  res.status(201).json({ order });
});

app.patch('/api/admin/orders/:code', requireAdmin, async (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const order = db.orders.find((o) => o.code.toUpperCase() === code);
  if (!order) return res.status(404).json({ error: 'Заказ не найден' });

  const b = req.body || {};
  const fields = [
    'bitrixDealId', 'clientName', 'clientPhone', 'clientTg', 'clientChatId',
    'vehicleType', 'title', 'year', 'template', 'routeLabel', 'eta', 'coverUrl', 'managerNote'
  ];
  for (const f of fields) {
    if (b[f] !== undefined) order[f] = typeof b[f] === 'string' ? b[f].trim() : b[f];
  }
  if (b.routeLabel) {
    const parts = order.routeLabel.split(/→|->|—/).map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 3) order.routePoints = [parts[0], parts[1], parts[parts.length - 1]];
    else if (parts.length === 2) order.routePoints = [parts[0], 'Таможня / ЭПТС', parts[1]];
  }
  if (b.yandexDiskUrl !== undefined) {
    const raw = String(b.yandexDiskUrl || '').trim();
    order.yandexDiskUrl = raw ? normalizeYandexUrl(raw) : '';
  }
  if (b.specs && typeof b.specs === 'object') {
    order.specs = { ...order.specs, ...b.specs };
  }

  let stageChangedTitle = null;
  if (Array.isArray(b.stages) && b.stages.length) {
    order.stages = b.stages;
  } else if (typeof b.activeStageIndex === 'number') {
    const idx = Math.max(0, Math.min(b.activeStageIndex, order.stages.length - 1));
    const todayShort = new Date().toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' }).replace('.', '');
    order.stages = order.stages.map((st, i) => ({
      ...st,
      status: i < idx ? 'done' : i === idx ? 'active' : 'pending',
      date: i === idx && (!st.date || st.date.startsWith('~')) ? todayShort : st.date
    }));
    stageChangedTitle = order.stages[idx]?.title || null;
  }

  order.updatedAt = new Date().toISOString();
  saveDb(db);

  let notifyResult = null;
  if (stageChangedTitle && b.notifyClient !== false) {
    const origin = `${req.protocol}://${req.get('host')}`;
    notifyResult = await sendTelegramStageAlert(order, stageChangedTitle, origin);
  }
  res.json({ order, notifyResult });
});

app.delete('/api/admin/orders/:code', requireAdmin, (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const idx = db.orders.findIndex((o) => o.code.toUpperCase() === code);
  if (idx === -1) return res.status(404).json({ error: 'Заказ не найден' });
  db.orders.splice(idx, 1);
  saveDb(db);
  res.json({ ok: true });
});

app.patch('/api/admin/settings', requireAdmin, (req, res) => {
  const b = req.body || {};
  const allowed = [
    'brandName', 'tagline', 'managerPhone', 'managerPhoneRaw', 'managerTg', 'managerWa',
    'siteUrl', 'publicBaseUrl', 'requireAdminPin', 'hideAdminLinkOnClient', 'bitrixStageMap'
  ];
  for (const k of allowed) {
    if (b[k] !== undefined) db.settings[k] = b[k];
  }
  if (typeof b.adminPin === 'string' && b.adminPin.trim().length >= 4) {
    db.settings.adminPin = b.adminPin.trim();
  }
  if (typeof b.tgBotToken === 'string' && b.tgBotToken !== '••••••••') {
    db.settings.tgBotToken = b.tgBotToken.trim();
  }
  saveDb(db);
  res.json({
    settings: {
      ...db.settings,
      tgBotToken: db.settings.tgBotToken ? '••••••••' : '',
      hasTgBotToken: !!db.settings.tgBotToken
    }
  });
});

// ============================================================================
// BITRIX24 WEBHOOK RECEIVER
// ============================================================================
async function handleBitrixPayload(payload, isTest = false, reqOrigin = '') {
  const dealId = String(
    payload.bitrix_deal_id ||
    payload.deal_id ||
    payload.ID ||
    (payload.data && payload.data.FIELDS && payload.data.FIELDS.ID) ||
    ''
  ).trim();
  const codeInput = String(payload.code || '').trim().toUpperCase();
  const stageId = String(payload.stage_id || payload.STAGE_ID || '').trim().toUpperCase();
  const explicitIdx = payload.stage_index !== undefined ? Number(payload.stage_index) : null;

  let order = null;
  if (codeInput) order = db.orders.find((o) => o.code.toUpperCase() === codeInput);
  if (!order && dealId) order = db.orders.find((o) => String(o.bitrixDealId) === dealId);

  let action = 'updated';
  if (!order) {
    const newCode = codeInput || `CB-${dealId || Math.floor(1000 + Math.random() * 8999)}`;
    order = {
      code: newCode,
      bitrixDealId: dealId,
      clientName: String(payload.client_name || 'Клиент из Битрикс24'),
      clientPhone: String(payload.client_phone || ''),
      clientTg: '',
      clientChatId: String(payload.client_chat_id || ''),
      vehicleType: payload.vehicle_type === 'moto' ? 'moto' : 'auto',
      title: String(payload.title || payload.TITLE || `Сделка #${dealId || newCode}`),
      year: String(payload.year || ''),
      template: 'korea',
      countryFrom: String(payload.country_from || 'Южная Корея'),
      cityTo: String(payload.city_to || 'Санкт-Петербург'),
      routeLabel: String(payload.route || 'Импорт под ключ · CarBlank'),
      routePoints: STAGE_TEMPLATES.korea.points,
      specs: {
        power: String(payload.power || ''),
        engine: String(payload.engine || ''),
        mileage: String(payload.mileage || ''),
        drive: String(payload.drive || ''),
        vin: String(payload.vin || ''),
        color: String(payload.color || '')
      },
      eta: String(payload.eta || 'Уточняется'),
      yandexDiskUrl: normalizeYandexUrl(payload.yandex_disk_url || ''),
      coverUrl: '',
      managerNote: String(payload.manager_note || ''),
      stages: buildStagesFromTemplate('korea', 0),
      demoFiles: { photos: [], docs: [] },
      views: 0,
      lastViewedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    db.orders.unshift(order);
    action = 'created';
  }

  let targetIdx = explicitIdx;
  if (targetIdx === null && stageId && db.settings.bitrixStageMap[stageId] !== undefined) {
    targetIdx = Number(db.settings.bitrixStageMap[stageId]);
  }
  let stageTitle = null;
  if (targetIdx !== null && !Number.isNaN(targetIdx)) {
    const clamped = Math.max(0, Math.min(targetIdx, order.stages.length - 1));
    const todayShort = new Date().toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' }).replace('.', '');
    order.stages = order.stages.map((st, i) => ({
      ...st,
      status: i < clamped ? 'done' : i === clamped ? 'active' : 'pending',
      date: i === clamped ? todayShort : st.date
    }));
    stageTitle = order.stages[clamped]?.title || null;
  }

  if (payload.yandex_disk_url) {
    const u = normalizeYandexUrl(payload.yandex_disk_url);
    if (u) order.yandexDiskUrl = u;
  }
  if (payload.eta) order.eta = String(payload.eta);
  if (payload.manager_note) order.managerNote = String(payload.manager_note);

  order.updatedAt = new Date().toISOString();
  db.webhookLogs.unshift({
    at: new Date().toISOString(),
    source: isTest ? 'Тест из админки' : 'Битрикс24',
    action,
    code: order.code,
    dealId: order.bitrixDealId || '—',
    stageId: stageId || (targetIdx !== null ? `Этап #${targetIdx + 1}` : '—')
  });
  db.webhookLogs = db.webhookLogs.slice(0, 30);
  saveDb(db);

  let tgNotify = null;
  if (stageTitle && !isTest) {
    tgNotify = await sendTelegramStageAlert(order, stageTitle, reqOrigin);
  }
  return { ok: true, action, code: order.code, order, tgNotify };
}

app.post('/api/webhooks/bitrix', async (req, res) => {
  const token = req.query.token || req.headers['x-webhook-token'] || req.body?.token;
  if (token !== db.settings.webhookSecret) {
    return res.status(401).json({ error: 'Неверный токен вебхука' });
  }
  const origin = `${req.protocol}://${req.get('host')}`;
  const result = await handleBitrixPayload(req.body || {}, false, origin);
  res.json(result);
});

app.post('/api/webhooks/bitrix/test', requireAdmin, async (req, res) => {
  const origin = `${req.protocol}://${req.get('host')}`;
  const result = await handleBitrixPayload(req.body || {}, true, origin);
  res.json(result);
});

// ============================================================================
// STATIC & ROUTES
// ============================================================================
app.use(express.static(PUBLIC_DIR));

app.get('/admin', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'admin.html'));
});

app.get('/t/:code', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'tracker.html'));
});

app.get('/', (req, res) => {
  const firstCode = db.orders[0]?.code || 'CB-4821';
  res.redirect(`/t/${firstCode}`);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`CarBlank Tracker running at http://127.0.0.1:${PORT}`);
});
