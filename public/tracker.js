(() => {
  'use strict';

  const parts = window.location.pathname.split('/').filter(Boolean);
  const orderCode = decodeURIComponent(parts[1] || 'CB-4821');
  const isPreview = new URLSearchParams(window.location.search).get('preview') === '1';

  const loadingBox = document.getElementById('loadingBox');
  const notFoundBox = document.getElementById('notFoundBox');
  const trackerContent = document.getElementById('trackerContent');
  const toastEl = document.getElementById('toast');

  const lightbox = document.getElementById('lightbox');
  const lbViewport = document.getElementById('lbViewport');
  const lbTrack = document.getElementById('lbTrack');
  const lbSlotCurr = document.getElementById('lbSlotCurr');
  const lbZoomWrap = document.getElementById('lbZoomWrap');
  const lbImg = document.getElementById('lbImg');
  const lbImgPrev = document.getElementById('lbImgPrev');
  const lbImgNext = document.getElementById('lbImgNext');
  const lbTitle = document.getElementById('lbTitle');
  const lbCounter = document.getElementById('lbCounter');
  const lbDownloadBtn = document.getElementById('lbDownloadBtn');
  const lbProgressFill = document.getElementById('lbProgressFill');
  const lbZoomPill = document.getElementById('lbZoomPill');

  const heroTrack = document.getElementById('heroTrack');
  const heroDots = document.getElementById('heroDots');
  const heroBottomBar = document.getElementById('heroBottomBar');
  const heroCounterTxt = document.getElementById('heroCounterTxt');
  const heroPhotoPill = document.getElementById('heroPhotoPill');
  const heroPrevBtn = document.getElementById('heroPrevBtn');
  const heroNextBtn = document.getElementById('heroNextBtn');

  let state = {
    data: null,
    activeFolder: 'ALL',
    activeMediaTab: 'photos',
    visiblePhotos: [],
    visibleVideos: [],
    heroPhotos: [],
    heroIdx: 0,
    photosExpanded: false,
    lbIndex: 0,
    lbStripKey: '',
    selectedStageIdx: null
  };

  // motionin.design cursor-reactive spotlight on cards
  document.addEventListener('pointermove', (e) => {
    const card = e.target.closest?.('.spotlight-card');
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - r.left}px`);
    card.style.setProperty('--my', `${e.clientY - r.top}px`);
  }, { passive: true });

  function animateRingAndNumber(targetPct) {
    const ring = document.getElementById('ringFg');
    const numEl = document.getElementById('ringNum');
    const circ = 125.66;
    if (ring) {
      requestAnimationFrame(() => {
        ring.style.strokeDashoffset = String(circ * (1 - targetPct / 100));
      });
    }
    if (!numEl) return;
    const start = performance.now();
    const dur = 750;
    function tick(now) {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      numEl.textContent = `${Math.round(targetPct * eased)}%`;
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  // Deterministic lightweight geometric QR-like visual matrix (or crisp QR API fallback)
  function renderPassQr(url) {
    const box = document.getElementById('passQrBox');
    if (!box) return;
    const img = document.createElement('img');
    img.src = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&margin=2&data=${encodeURIComponent(url)}`;
    img.alt = 'QR трекера';
    img.style.width = '68px';
    img.style.height = '68px';
    img.onerror = () => {
      box.innerHTML = '<span style="font-family:monospace;font-size:10px;color:#111;font-weight:800;">QR</span>';
    };
    box.innerHTML = '';
    box.appendChild(img);
  }

  // Progressive clockwise status pie SVG icon (0% -> 25% -> 50% -> 75% -> checkmark, @tranmautritam / Linear craft)
  function statusPieSvg(pct, isDone = false, size = 15) {
    if (isDone || pct >= 100) {
      return `<svg class="st-pie-ic" width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.25" stroke="currentColor" stroke-width="1.5"/><path d="M5.1 8.2 7.1 10.1 11 6" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    }
    const p = Math.max(0, Math.min(99, Number(pct) || 0));
    if (p <= 0) {
      return `<svg class="st-pie-ic" width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.25" stroke="currentColor" stroke-width="1.5"/></svg>`;
    }
    const r = 4.35;
    const rad = ((p / 100) * 360 - 90) * (Math.PI / 180);
    const x = (8 + r * Math.cos(rad)).toFixed(2);
    const y = (8 + r * Math.sin(rad)).toFixed(2);
    const large = p > 50 ? 1 : 0;
    return `<svg class="st-pie-ic" width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.25" stroke="currentColor" stroke-width="1.5"/><path d="M 8 8 L 8 ${(8 - r).toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x} ${y} Z" fill="currentColor"/></svg>`;
  }

  function stageToneByPct(pct, allDone) {
    if (allDone || pct >= 100) return 'st-tone-green';
    if (pct >= 60) return 'st-tone-orange';
    if (pct >= 35) return 'st-tone-blue';
    if (pct > 0) return 'st-tone-amber';
    return 'st-tone-muted';
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.remove('is-show'), 2400);
  }

  function formatBytes(bytes) {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} Б`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  }

  function formatUpdated(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    return 'Обновлено ' + d.toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' }) + ' в ' +
      d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }

  function renderFiles() {
    const files = state.data.files;
    const order = state.data.order;

    const ydBadge = document.getElementById('ydSourceBadge');
    const filesSub = document.getElementById('filesSubtitle');
    const ydErr = document.getElementById('ydErrorBox');

    if (state.data.ydiskError) {
      ydErr.textContent = `Не удалось обновить папку Яндекс.Диска: ${state.data.ydiskError}`;
      ydErr.hidden = false;
    } else {
      ydErr.hidden = true;
    }

    if (files.source === 'yandex') {
      ydBadge.className = 'yd-source-badge';
      ydBadge.textContent = `Яндекс.Диск · ${files.totalCount} файлов`;
      filesSub.textContent = `Папка «${files.folderTitle}» — подгружается напрямую с Яндекс.Диска`;
    } else {
      ydBadge.className = 'yd-source-badge yd-source-demo';
      ydBadge.textContent = 'Пример структуры';
      filesSub.textContent = 'После привязки папки Яндекс.Диска здесь откроются реальные фото и PDF';
    }

    const directWrap = document.getElementById('ydDirectWrap');
    const directLink = document.getElementById('ydDirectLink');
    if (order.yandexDiskUrl) {
      directWrap.hidden = false;
      directLink.href = order.yandexDiskUrl;
    } else {
      directWrap.hidden = true;
    }

    // Folder filter tabs
    const folders = files.folders || [];
    const folderTabs = document.getElementById('folderTabs');
    if (folders.length > 1) {
      folderTabs.hidden = false;
      const items = ['ALL', ...folders];
      folderTabs.innerHTML = items.map((f) => {
        const label = f === 'ALL' ? `Все (${files.totalCount})` : f;
        const cls = state.activeFolder === f ? 'is-active' : '';
        return `<button type="button" class="folder-tab ${cls}" data-folder="${escapeHtml(f)}">${escapeHtml(label)}</button>`;
      }).join('');
      folderTabs.querySelectorAll('.folder-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.activeFolder = btn.dataset.folder;
          renderFiles();
        });
      });
    } else {
      folderTabs.hidden = true;
    }

    const matchFolder = (item) => state.activeFolder === 'ALL' || item.folder === state.activeFolder;
    const photos = (files.photos || []).filter(matchFolder);
    const videos = (files.videos || []).filter(matchFolder);
    const docs = (files.docs || []).filter(matchFolder);
    state.visiblePhotos = photos;
    state.visibleVideos = videos;

    // Update Liquid Glass Segmented Media Bar counts & visibility
    const segCntPhotos = document.getElementById('segCntPhotos');
    const segCntVideos = document.getElementById('segCntVideos');
    const segCntDocs = document.getElementById('segCntDocs');
    if (segCntPhotos) segCntPhotos.textContent = String(photos.length);
    if (segCntVideos) segCntVideos.textContent = String(videos.length);
    if (segCntDocs) segCntDocs.textContent = String(docs.length);

    const dockVideoBadge = document.getElementById('dockVideoBadge');
    if (dockVideoBadge) {
      dockVideoBadge.textContent = String(videos.length);
      dockVideoBadge.hidden = videos.length === 0;
    }

    // Ensure active tab has content when switching folders
    if (state.activeMediaTab === 'photos' && !photos.length && videos.length) state.activeMediaTab = 'videos';
    if (state.activeMediaTab === 'videos' && !videos.length && photos.length) state.activeMediaTab = 'photos';

    document.querySelectorAll('#mediaSegBar [data-media-tab]').forEach((btn) => {
      const tab = btn.dataset.mediaTab;
      btn.classList.toggle('is-active', tab === state.activeMediaTab);
      if (tab === 'videos') btn.hidden = videos.length === 0;
      if (tab === 'docs') btn.hidden = docs.length === 0 && (photos.length > 0 || videos.length > 0);
    });

    // Photos grid (show clean 6-tile preview on load when many photos; lightbox always navigates all!)
    const photosWrap = document.getElementById('photosWrap');
    const photoGrid = document.getElementById('photoGrid');
    const photosHeading = document.getElementById('photosHeading');
    const photosExpandBtn = document.getElementById('photosExpandBtn');
    const PREVIEW_LIMIT = 6;
    if (photos.length && state.activeMediaTab === 'photos') {
      photosWrap.hidden = false;
      photosHeading.textContent = `Фотографии (${photos.length})`;
      const shown = state.photosExpanded || photos.length <= PREVIEW_LIMIT ? photos : photos.slice(0, PREVIEW_LIMIT);
      const isGenericName = (n) => /^(img|dsc|pxl|photo|whatsapp|screenshot|image)[-_ \d]/i.test(String(n || '').trim());
      photoGrid.innerHTML = shown.map((p, idx) => {
        const cap = isGenericName(p.name) ? '' : `<span class="photo-tile-cap">${escapeHtml(p.name)}</span>`;
        return `
        <button type="button" class="photo-tile" data-photo-idx="${idx}" aria-label="Фото ${idx + 1}">
          <img src="${escapeHtml(p.previewUrl)}" alt="${escapeHtml(p.name)}" loading="lazy" />
          ${cap}
        </button>`;
      }).join('');
      photoGrid.querySelectorAll('[data-photo-idx]').forEach((el) => {
        el.addEventListener('click', () => openLightbox(Number(el.dataset.photoIdx)));
      });
      if (photos.length > PREVIEW_LIMIT) {
        photosExpandBtn.hidden = false;
        photosExpandBtn.textContent = state.photosExpanded
          ? 'Свернуть галерею'
          : `Показать все ${photos.length} фото`;
        photosExpandBtn.onclick = () => {
          state.photosExpanded = !state.photosExpanded;
          renderFiles();
        };
      } else {
        photosExpandBtn.hidden = true;
      }
    } else {
      photosWrap.hidden = true;
    }

    // Videos grid with real thumbnails + inline player
    const videosWrap = document.getElementById('videosWrap');
    const videoList = document.getElementById('videoList');
    const videosHeading = document.getElementById('videosHeading');
    if (videos.length && state.activeMediaTab === 'videos') {
      videosWrap.hidden = false;
      if (videosHeading) videosHeading.textContent = `Видеоосмотры (${videos.length})`;
      videoList.innerHTML = videos.map((v, idx) => `
        <button type="button" class="video-tile" data-video-idx="${idx}">
          <div class="video-thumb">
            ${v.previewUrl ? `<img src="${escapeHtml(v.previewUrl)}" alt="${escapeHtml(v.name)}" loading="lazy" />` : ''}
            <span class="video-play-btn" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>
            </span>
            <span class="video-size-pill">${escapeHtml(v.ext || 'MP4')}${v.size ? ' · ' + formatBytes(v.size) : ''}</span>
          </div>
          <div class="video-tile-meta">
            <div class="video-tile-name">${escapeHtml(v.name)}</div>
            <div class="video-tile-sub">${escapeHtml(v.folder)} · Смотреть в трекере</div>
          </div>
        </button>
      `).join('');
      videoList.querySelectorAll('[data-video-idx]').forEach((el) => {
        el.addEventListener('click', () => openVideoModal(Number(el.dataset.videoIdx)));
      });
    } else {
      videosWrap.hidden = true;
    }

    // Docs list
    const docsWrap = document.getElementById('docsWrap');
    const docList = document.getElementById('docList');
    const docsHeading = document.getElementById('docsHeading');
    if (docs.length && state.activeMediaTab === 'docs') {
      docsWrap.hidden = false;
      docsHeading.textContent = `Документы (${docs.length})`;
      docList.innerHTML = docs.map((d) => {
        const openHref = d.viewUrl || d.downloadUrl;
        return `
        <div class="doc-row">
          <div class="doc-left">
            <div class="doc-ext">${escapeHtml((d.ext || 'PDF').slice(0, 4))}</div>
            <div class="doc-info">
              <div class="doc-name">${escapeHtml(d.name)}</div>
              <div class="doc-meta">${escapeHtml(d.folder || 'Документы')}${d.size ? ' · ' + formatBytes(d.size) : ''}</div>
            </div>
          </div>
          ${openHref
            ? `<div style="display:flex;gap:6px;flex-shrink:0;">
                <a class="btn btn-soft btn-xs" href="${escapeHtml(openHref)}" target="_blank" rel="noopener">Открыть</a>
                ${d.downloadUrl && d.viewUrl ? `<a class="btn btn-ghost btn-xs" href="${escapeHtml(d.downloadUrl)}">Скачать</a>` : ''}
              </div>`
            : `<span class="mini-pill">С Яндекс.Диска</span>`}
        </div>
      `;
      }).join('');
    } else if (!photos.length && !videos.length && !docs.length) {
      docsWrap.hidden = false;
      docsHeading.textContent = 'Файлы';
      docList.innerHTML = `<div class="empty-box">В этой папке пока нет загруженных фото или документов.</div>`;
    } else {
      docsWrap.hidden = true;
    }
  }

  function renderOrder(payload) {
    state.data = payload;
    const { order, files, brand } = payload;

    document.title = `${order.title} (#${order.code}) — Трекер ${brand.brandName}`;
    document.getElementById('headerCode').textContent = `#${order.code}`;
    document.getElementById('contactCode').textContent = `#${order.code}`;
    document.getElementById('routeBadge').textContent = order.routeLabel || `${order.countryFrom} → ${order.cityTo}`;
    document.getElementById('carTitle').textContent = order.title;

    const yearParts = [order.year, order.specs?.color].filter(Boolean);
    document.getElementById('carYearColor').textContent = yearParts.join(' · ') || 'Авто под заказ';

    const vinBtn = document.getElementById('vinBtn');
    if (order.specs?.vin) {
      vinBtn.hidden = false;
      vinBtn.textContent = `VIN: ${order.specs.vin}`;
      vinBtn.onclick = () => {
        navigator.clipboard?.writeText(order.specs.vin);
        showToast('VIN скопирован');
      };
    } else {
      vinBtn.hidden = true;
    }

    document.getElementById('carEta').textContent = order.eta || 'Уточняется';

    // Swipeable Hero Photo Carousel (Auto.ru / Airbnb VDP feel)
    setupHeroCarousel(order, files);

    // Specs
    const specEntries = [
      { k: 'Мощность', v: order.specs?.power || '—' },
      { k: 'Двигатель', v: order.specs?.engine || '—' },
      { k: 'Пробег', v: order.specs?.mileage || '—' },
      { k: 'Привод', v: order.specs?.drive || '—' }
    ];
    document.getElementById('specsGrid').innerHTML = specEntries.map((s) => `
      <div class="spec-box">
        <div class="spec-k">${escapeHtml(s.k)}</div>
        <div class="spec-v">${escapeHtml(s.v)}</div>
      </div>
    `).join('');

    // Stages & Progress
    const stages = order.stages || [];
    const total = stages.length || 1;
    let activeIdx = stages.findIndex((s) => s.status === 'active');
    const doneCount = stages.filter((s) => s.status === 'done').length;
    if (activeIdx === -1) activeIdx = Math.min(doneCount, total - 1);

    const allDone = doneCount === total;
    const pct = allDone ? 100 : Math.round(((activeIdx + 0.5) / total) * 100);
    const activeStage = stages[activeIdx] || { title: 'В обработке' };

    const stageBadge = document.getElementById('stageCounterBadge');
    const heroTone = stageToneByPct(pct, allDone);
    stageBadge.className = `st-badge st-badge-hero ${heroTone}`;
    stageBadge.innerHTML = `${statusPieSvg(pct, allDone, 15)}<span>${allDone ? 'Готов к выдаче' : `Этап ${activeIdx + 1} из ${total}`}</span>`;

    document.getElementById('activeStageTitle').textContent = allDone ? 'Автомобиль готов к выдаче' : activeStage.title;
    document.getElementById('progressPct').textContent = `${pct}%`;
    document.getElementById('progressFill').style.width = `${pct}%`;
    document.getElementById('updatedLabel').textContent = formatUpdated(order.updatedAt);
    animateRingAndNumber(pct);

    // Visual route corridor positioning
    const pinPct = Math.max(4, Math.min(96, pct));
    document.getElementById('rcDone').style.width = `calc(${pinPct}% - 6px)`;
    document.getElementById('rcPin').style.left = `${pinPct}%`;
    document.getElementById('rcStop0').classList.toggle('is-passed', pct >= 5);
    document.getElementById('rcStop1').classList.toggle('is-passed', pct >= 50);
    document.getElementById('rcStop2').classList.toggle('is-passed', pct >= 95);
    const pts = (order.routePoints && order.routePoints.length >= 3)
      ? order.routePoints
      : [order.countryFrom || 'Отправка', 'Таможня / ЭПТС', order.cityTo || 'Выдача'];
    document.getElementById('rcLabels').innerHTML = pts.slice(0, 3).map((p) => `<span>${escapeHtml(p)}</span>`).join('');

    // Populate Apple-Wallet Digital Pass Modal
    const cleanShareUrl = `${window.location.origin}/t/${order.code}`;
    document.getElementById('passCodeSub').textContent = `#${order.code}`;
    document.getElementById('passCarTitle').textContent = `${order.title}${order.year ? ' · ' + order.year : ''}`;
    document.getElementById('passStageNow').textContent = allDone ? 'Готов к выдаче' : `Этап ${activeIdx + 1} из ${total} · ${activeStage.title}`;
    document.getElementById('passRoute').textContent = order.routeLabel || `${order.countryFrom} → ${order.cityTo}`;
    document.getElementById('passEta').textContent = order.eta || 'Уточняется';
    document.getElementById('passVin').textContent = order.specs?.vin || '—';
    document.getElementById('passPower').textContent = order.specs?.power || '—';
    renderPassQr(cleanShareUrl);

    // Hide admin button on client production links if configured
    const admLink = document.getElementById('adminHeaderLink');
    if (admLink) admLink.hidden = brand.showAdminLink === false;

    // Manager note
    const noteBox = document.getElementById('managerNoteBox');
    if (order.managerNote) {
      noteBox.hidden = false;
      document.getElementById('managerNoteText').textContent = order.managerNote;
    } else {
      noteBox.hidden = true;
    }

    // Interactive Timeline list with progressive pie icons & flat read-only status badges
    const tlList = document.getElementById('timelineList');
    tlList.innerHTML = stages.map((st, idx) => {
      const cls = st.status === 'done' ? 'stage-done' : st.status === 'active' ? 'stage-active' : 'stage-pending';
      const stPct = st.status === 'done' ? 100 : st.status === 'active' ? pct : 0;
      const nodeSvg = statusPieSvg(stPct, st.status === 'done', 18);
      const badgeTone = st.status === 'done' ? 'st-tone-green' : st.status === 'active' ? 'st-tone-orange' : 'st-tone-muted';
      const badgeText = st.status === 'done' ? 'Пройдено' : st.status === 'active' ? 'В работе' : 'Ожидает';
      const sel = state.selectedStageIdx === idx ? 'is-selected' : '';
      const statusHint = st.status === 'done' ? 'Этап завершён' : st.status === 'active' ? 'Текущий этап в работе' : 'Предстоящий этап';
      return `
        <div class="stage-item ${cls} ${sel}" data-stage-idx="${idx}" role="button" tabindex="0">
          <div class="stage-rail">
            <span class="stage-node stage-node-pie">${nodeSvg}</span>
            <span class="stage-line"></span>
          </div>
          <div class="stage-body">
            <div class="stage-row-top">
              <span class="stage-name">${escapeHtml(st.title)}</span>
              ${st.date ? `<span class="stage-date">${escapeHtml(st.date)}</span>` : `<span class="st-badge st-badge-xs ${badgeTone}">${badgeText}</span>`}
            </div>
            ${st.note ? `<div class="stage-note">${escapeHtml(st.note)}</div>` : ''}
            <div class="stage-inspect-hint">${statusHint}</div>
          </div>
        </div>
      `;
    }).join('');

    tlList.querySelectorAll('.stage-item').forEach((item) => {
      item.addEventListener('click', () => {
        const idx = Number(item.dataset.stageIdx);
        state.selectedStageIdx = state.selectedStageIdx === idx ? null : idx;
        tlList.querySelectorAll('.stage-item').forEach((el) => {
          el.classList.toggle('is-selected', Number(el.dataset.stageIdx) === state.selectedStageIdx);
        });
        // Glide route corridor pin smoothly to clicked milestone (or return to real active stage)
        const targetIdx = state.selectedStageIdx !== null ? state.selectedStageIdx : activeIdx;
        const targetPct = state.selectedStageIdx !== null
          ? Math.round(((targetIdx + 0.5) / total) * 100)
          : pct;
        const pClamp = Math.max(4, Math.min(96, targetPct));
        document.getElementById('rcDone').style.width = `calc(${pClamp}% - 6px)`;
        document.getElementById('rcPin').style.left = `${pClamp}%`;
        document.getElementById('activeStageTitle').textContent = stages[targetIdx]?.title || activeStage.title;
        document.getElementById('progressPct').textContent = `${targetPct}%`;
        document.getElementById('progressFill').style.width = `${targetPct}%`;
      });
    });

    // Contacts (desktop card + 1-tap Liquid Glass Support Sheet)
    const prefill = encodeURIComponent(`Здравствуйте! Вопрос по заказу #${order.code} (${order.title})`);
    document.getElementById('brandSiteLink').href = brand.siteUrl || 'https://car-blank.ru/';
    const tgHref = `${brand.managerTg}?text=${prefill}`;
    const waHref = `${brand.managerWa}?text=${prefill}`;
    const telHref = `tel:${brand.managerPhoneRaw || brand.managerPhone}`;
    document.getElementById('tgContactBtn').href = tgHref;
    document.getElementById('waContactBtn').href = waHref;
    const phoneBtn = document.getElementById('phoneContactBtn');
    phoneBtn.textContent = brand.managerPhone;
    phoneBtn.href = telHref;

    const sheetCode = document.getElementById('sheetOrderCode');
    if (sheetCode) sheetCode.textContent = `#${order.code}`;
    const sheetTg = document.getElementById('sheetTgBtn');
    const sheetWa = document.getElementById('sheetWaBtn');
    const sheetPhone = document.getElementById('sheetPhoneBtn');
    if (sheetTg) sheetTg.href = tgHref;
    if (sheetWa) sheetWa.href = waHref;
    if (sheetPhone) { sheetPhone.textContent = brand.managerPhone; sheetPhone.href = telHref; }

    renderFiles();
  }

  // =========================================================================
  // SWIPEABLE HERO CAROUSEL (Auto.ru / Airbnb native scroll-snap + HD lazy)
  // =========================================================================
  function getPhotoHd(p) {
    return p?.hdUrl || p?.fullUrl || p?.previewUrl || '';
  }

  function hydrateHeroAround(idx) {
    if (!heroTrack) return;
    const slides = heroTrack.querySelectorAll('.hero-slide img[data-src]');
    slides.forEach((img) => {
      const i = Number(img.dataset.idx);
      if (Math.abs(i - idx) <= 2 && !img.getAttribute('src')) {
        img.src = img.dataset.src;
      }
    });
  }

  function updateHeroIndicators(idx) {
    const total = state.heroPhotos.length;
    state.heroIdx = Math.max(0, Math.min(total - 1, idx));
    if (heroCounterTxt) heroCounterTxt.textContent = `${state.heroIdx + 1} / ${total}`;
    if (heroDots) {
      // Sliding 5-dot window (Instagram / Airbnb style)
      const maxDots = Math.min(total, 5);
      let start = 0;
      if (total > 5) {
        start = Math.max(0, Math.min(total - 5, state.heroIdx - 2));
      }
      heroDots.innerHTML = Array.from({ length: maxDots }, (_, k) => {
        const realIdx = start + k;
        const active = realIdx === state.heroIdx ? 'is-active' : '';
        const far = total > 5 && ((k === 0 && start > 0) || (k === maxDots - 1 && start + maxDots < total)) ? 'is-far' : '';
        return `<span class="hero-dot ${active} ${far}"></span>`;
      }).join('');
    }
    hydrateHeroAround(state.heroIdx);
  }

  function setupHeroCarousel(order, files) {
    const photos = (files.photos && files.photos.length)
      ? files.photos
      : [{ name: order.title, hdUrl: order.coverUrl || '/assets/demo-bmw-m4.webp', previewUrl: order.coverUrl || '/assets/demo-bmw-m4.webp', fullUrl: order.coverUrl || '/assets/demo-bmw-m4.webp' }];

    state.heroPhotos = photos;
    state.heroIdx = 0;

    if (!heroTrack) return;
    heroTrack.innerHTML = photos.map((p, i) => `
      <div class="hero-slide" data-hero-idx="${i}">
        <img data-idx="${i}" data-src="${escapeHtml(getPhotoHd(p))}" ${i <= 2 ? `src="${escapeHtml(getPhotoHd(p))}"` : ''} alt="${escapeHtml(p.name || order.title)}" />
      </div>
    `).join('');
    heroTrack.scrollLeft = 0;

    const multi = photos.length > 1;
    if (heroBottomBar) heroBottomBar.hidden = photos.length < 1;
    if (heroPrevBtn) heroPrevBtn.hidden = !multi;
    if (heroNextBtn) heroNextBtn.hidden = !multi;
    updateHeroIndicators(0);

    // Tap slide (without swipe) -> open 60fps Lightbox on that exact photo!
    heroTrack.querySelectorAll('.hero-slide').forEach((slide) => {
      slide.addEventListener('click', () => {
        const idx = Number(slide.dataset.heroIdx || 0);
        state.visiblePhotos = state.heroPhotos;
        openLightbox(idx);
      });
    });
  }

  let heroScrollRaf = 0;
  heroTrack?.addEventListener('scroll', () => {
    if (heroScrollRaf) return;
    heroScrollRaf = requestAnimationFrame(() => {
      heroScrollRaf = 0;
      const w = heroTrack.clientWidth || 1;
      const idx = Math.round(heroTrack.scrollLeft / w);
      if (idx !== state.heroIdx) updateHeroIndicators(idx);
    });
  }, { passive: true });

  heroPrevBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const next = Math.max(0, state.heroIdx - 1);
    heroTrack?.scrollTo({ left: next * (heroTrack.clientWidth || 1), behavior: 'smooth' });
  });
  heroNextBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const next = Math.min(state.heroPhotos.length - 1, state.heroIdx + 1);
    heroTrack?.scrollTo({ left: next * (heroTrack.clientWidth || 1), behavior: 'smooth' });
  });
  heroPhotoPill?.addEventListener('click', (e) => {
    e.stopPropagation();
    state.visiblePhotos = state.heroPhotos;
    openLightbox(state.heroIdx);
  });

  // =========================================================================
  // 60FPS NATIVE iOS FULLSCREEN LIGHTBOX (Direct swipe + Pinch/Double-Tap Zoom + Drag-to-Dismiss)
  // =========================================================================
  const preloadCache = new Set();
  function preloadPhotoHd(idx) {
    const n = state.visiblePhotos.length;
    if (!n) return;
    const item = state.visiblePhotos[(idx + n) % n];
    const url = getPhotoHd(item);
    if (!url || preloadCache.has(url)) return;
    preloadCache.add(url);
    const im = new Image();
    im.src = url;
  }

  const zoom = { scale: 1, tx: 0, ty: 0 };
  let zoomPillTimer = null;

  function applyZoomTransform(animated = false) {
    if (!lbZoomWrap) return;
    lbZoomWrap.style.transition = animated ? 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
    lbZoomWrap.style.transform = `translate3d(${zoom.tx}px, ${zoom.ty}px, 0) scale(${zoom.scale})`;
  }

  function clampZoomPan() {
    const rect = lbViewport?.getBoundingClientRect();
    if (!rect || zoom.scale <= 1) {
      zoom.tx = 0;
      zoom.ty = 0;
      return;
    }
    const maxX = (rect.width * (zoom.scale - 1)) / 2;
    const maxY = (rect.height * (zoom.scale - 1)) / 2;
    zoom.tx = Math.max(-maxX, Math.min(maxX, zoom.tx));
    zoom.ty = Math.max(-maxY, Math.min(maxY, zoom.ty));
  }

  function showZoomBadge(s) {
    if (!lbZoomPill) return;
    if (s <= 1.03) {
      lbZoomPill.hidden = true;
      return;
    }
    lbZoomPill.textContent = `${s.toFixed(1)}×`;
    lbZoomPill.hidden = false;
    clearTimeout(zoomPillTimer);
    zoomPillTimer = setTimeout(() => { lbZoomPill.hidden = true; }, 1100);
  }

  function resetZoom(animated = false) {
    zoom.scale = 1;
    zoom.tx = 0;
    zoom.ty = 0;
    applyZoomTransform(animated);
    if (lbZoomPill) lbZoomPill.hidden = true;
  }

  function syncFilmstrip() {
    const strip = document.getElementById('lbStrip');
    if (!strip) return;
    const key = state.visiblePhotos.map((p) => p.path || p.name).join('|');
    if (state.lbStripKey !== key) {
      state.lbStripKey = key;
      strip.innerHTML = state.visiblePhotos.map((p, i) => `
        <button type="button" class="lb-thumb ${i === state.lbIndex ? 'is-active' : ''}" data-lb-jump="${i}" aria-label="Фото ${i + 1}">
          <img src="${escapeHtml(p.thumbUrl || p.previewUrl)}" alt="" ${i > 22 ? 'loading="lazy"' : ''} />
        </button>
      `).join('');
      strip.querySelectorAll('[data-lb-jump]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          openLightbox(Number(b.dataset.lbJump));
        });
      });
    } else {
      strip.querySelectorAll('.lb-thumb').forEach((el, i) => {
        el.classList.toggle('is-active', i === state.lbIndex);
      });
    }
    strip.querySelector('.lb-thumb.is-active')?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }

  function openLightbox(idx) {
    const total = state.visiblePhotos.length;
    if (!total) return;
    state.lbIndex = ((idx % total) + total) % total;

    const curr = state.visiblePhotos[state.lbIndex];
    const prev = state.visiblePhotos[(state.lbIndex - 1 + total) % total];
    const next = state.visiblePhotos[(state.lbIndex + 1) % total];

    resetZoom(false);
    if (lbTrack) {
      lbTrack.style.transition = 'none';
      lbTrack.style.transform = 'translate3d(0, 0, 0)';
    }
    if (lbSlotCurr) {
      lbSlotCurr.style.transition = 'none';
      lbSlotCurr.style.transform = 'translate3d(0, 0, 0) scale(1)';
    }
    lightbox.style.setProperty('--lb-alpha', '0.96');

    lbImg.src = getPhotoHd(curr);
    if (lbImgPrev) lbImgPrev.src = total > 1 ? getPhotoHd(prev) : '';
    if (lbImgNext) lbImgNext.src = total > 1 ? getPhotoHd(next) : '';

    lbTitle.textContent = curr.name || 'Фото';
    lbCounter.textContent = `${state.lbIndex + 1} / ${total}`;
    lbDownloadBtn.href = curr.downloadUrl || curr.fullUrl || getPhotoHd(curr);
    if (lbProgressFill) lbProgressFill.style.width = `${Math.round(((state.lbIndex + 1) / total) * 100)}%`;

    syncFilmstrip();
    preloadPhotoHd(state.lbIndex - 2);
    preloadPhotoHd(state.lbIndex + 2);

    // Sync hero carousel smoothly in background if matching photos
    if (heroTrack && state.heroPhotos.length === total && state.heroIdx !== state.lbIndex) {
      heroTrack.scrollTo({ left: state.lbIndex * (heroTrack.clientWidth || 1), behavior: 'instant' });
      updateHeroIndicators(state.lbIndex);
    }

    lightbox.hidden = false;
    lightbox.classList.add('is-open');
    lightbox.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function slideLightbox(dir) {
    const total = state.visiblePhotos.length;
    if (total <= 1 || !lbTrack) {
      openLightbox(state.lbIndex + dir);
      return;
    }
    const w = lbViewport?.clientWidth || window.innerWidth;
    lbTrack.style.transition = 'transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)';
    lbTrack.style.transform = `translate3d(${dir > 0 ? -w : w}px, 0, 0)`;
    setTimeout(() => openLightbox(state.lbIndex + dir), 255);
  }

  function closeLightbox() {
    lightbox.hidden = true;
    lightbox.classList.remove('is-open', 'is-chrome-hidden');
    lightbox.setAttribute('aria-hidden', 'true');
    lightbox.style.setProperty('--lb-alpha', '0.96');
    resetZoom(false);
    document.body.style.overflow = '';
  }

  // Direct-manipulation multi-touch engine (Swipe / Vertical Drag-to-Dismiss / Pinch Zoom / Double-Tap Zoom / Single-Tap Chrome Toggle)
  const g = {
    mode: 'idle', // 'idle' | 'swipe' | 'dismiss' | 'pan' | 'pinch'
    startX: 0, startY: 0,
    lastX: 0, lastY: 0,
    startTime: 0,
    moved: false,
    initTx: 0, initTy: 0,
    pinchDist0: 0, pinchScale0: 1,
    lastTapAt: 0,
    tapTimer: null
  };

  function dist2(t0, t1) {
    return Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
  }

  lbViewport?.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      g.mode = 'pinch';
      g.moved = true;
      g.pinchDist0 = dist2(e.touches[0], e.touches[1]) || 1;
      g.pinchScale0 = zoom.scale;
      return;
    }
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    g.startX = g.lastX = t.clientX;
    g.startY = g.lastY = t.clientY;
    g.startTime = performance.now();
    g.moved = false;
    g.initTx = zoom.tx;
    g.initTy = zoom.ty;
    g.mode = zoom.scale > 1.03 ? 'pan' : 'pending';
    if (lbTrack) lbTrack.style.transition = 'none';
    if (lbSlotCurr) lbSlotCurr.style.transition = 'none';
    if (lbZoomWrap) lbZoomWrap.style.transition = 'none';
  }, { passive: false });

  lbViewport?.addEventListener('touchmove', (e) => {
    if (g.mode === 'pinch' && e.touches.length === 2) {
      e.preventDefault();
      const d = dist2(e.touches[0], e.touches[1]);
      zoom.scale = Math.max(1, Math.min(4, g.pinchScale0 * (d / g.pinchDist0)));
      clampZoomPan();
      applyZoomTransform(false);
      showZoomBadge(zoom.scale);
      return;
    }
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - g.startX;
    const dy = t.clientY - g.startY;
    g.lastX = t.clientX;
    g.lastY = t.clientY;

    if (Math.hypot(dx, dy) > 8) g.moved = true;

    if (g.mode === 'pending' && g.moved) {
      g.mode = Math.abs(dx) >= Math.abs(dy) ? 'swipe' : 'dismiss';
    }

    if (g.mode === 'swipe') {
      e.preventDefault();
      if (lbTrack) lbTrack.style.transform = `translate3d(${dx}px, 0, 0)`;
    } else if (g.mode === 'dismiss') {
      e.preventDefault();
      const scale = Math.max(0.76, 1 - Math.abs(dy) / 920);
      const alpha = Math.max(0.22, 0.96 - Math.abs(dy) / 420);
      if (lbSlotCurr) lbSlotCurr.style.transform = `translate3d(0, ${dy}px, 0) scale(${scale})`;
      lightbox.style.setProperty('--lb-alpha', alpha.toFixed(3));
    } else if (g.mode === 'pan') {
      e.preventDefault();
      zoom.tx = g.initTx + dx;
      zoom.ty = g.initTy + dy;
      clampZoomPan();
      applyZoomTransform(false);
    }
  }, { passive: false });

  lbViewport?.addEventListener('touchend', (e) => {
    if (g.mode === 'pinch') {
      if (e.touches.length < 2) {
        g.mode = 'idle';
        if (zoom.scale < 1.08) resetZoom(true);
        else { clampZoomPan(); applyZoomTransform(true); }
      }
      return;
    }

    const dx = g.lastX - g.startX;
    const dy = g.lastY - g.startY;
    const dt = Math.max(16, performance.now() - g.startTime);

    if (!g.moved && g.mode !== 'idle') {
      const now = performance.now();
      if (now - g.lastTapAt < 280) {
        // Double-tap -> toggle 2.4x zoom centered on tap point!
        clearTimeout(g.tapTimer);
        g.lastTapAt = 0;
        if (zoom.scale > 1.1) {
          resetZoom(true);
        } else {
          const rect = lbViewport.getBoundingClientRect();
          const ox = g.startX - (rect.left + rect.width / 2);
          const oy = g.startY - (rect.top + rect.height / 2);
          zoom.scale = 2.4;
          zoom.tx = -ox * 1.1;
          zoom.ty = -oy * 1.1;
          clampZoomPan();
          applyZoomTransform(true);
          showZoomBadge(zoom.scale);
        }
      } else {
        g.lastTapAt = now;
        g.tapTimer = setTimeout(() => {
          lightbox.classList.toggle('is-chrome-hidden');
        }, 250);
      }
      g.mode = 'idle';
      return;
    }

    if (g.mode === 'swipe') {
      const w = lbViewport.clientWidth || window.innerWidth;
      const vx = dx / dt;
      if (state.visiblePhotos.length > 1 && (Math.abs(dx) > w * 0.2 || Math.abs(vx) > 0.32)) {
        const dir = dx < 0 ? 1 : -1;
        lbTrack.style.transition = 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)';
        lbTrack.style.transform = `translate3d(${dir > 0 ? -w : w}px, 0, 0)`;
        setTimeout(() => openLightbox(state.lbIndex + dir), 245);
      } else {
        lbTrack.style.transition = 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)';
        lbTrack.style.transform = 'translate3d(0, 0, 0)';
      }
    } else if (g.mode === 'dismiss') {
      const vy = Math.abs(dy) / dt;
      if (Math.abs(dy) > 95 || vy > 0.45) {
        if (lbSlotCurr) {
          lbSlotCurr.style.transition = 'transform 0.2s ease, opacity 0.2s ease';
          lbSlotCurr.style.transform = `translate3d(0, ${dy > 0 ? 280 : -280}px, 0) scale(0.76)`;
          lbSlotCurr.style.opacity = '0';
        }
        lightbox.style.setProperty('--lb-alpha', '0');
        setTimeout(() => {
          if (lbSlotCurr) lbSlotCurr.style.opacity = '';
          closeLightbox();
        }, 190);
      } else {
        if (lbSlotCurr) {
          lbSlotCurr.style.transition = 'transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)';
          lbSlotCurr.style.transform = 'translate3d(0, 0, 0) scale(1)';
        }
        lightbox.style.setProperty('--lb-alpha', '0.96');
      }
    } else if (g.mode === 'pan') {
      clampZoomPan();
      applyZoomTransform(true);
    }

    g.mode = 'idle';
  }, { passive: true });

  // Desktop double-click zoom on photo
  lbViewport?.addEventListener('dblclick', (e) => {
    if (zoom.scale > 1.1) {
      resetZoom(true);
    } else {
      const rect = lbViewport.getBoundingClientRect();
      zoom.scale = 2.2;
      zoom.tx = -(e.clientX - (rect.left + rect.width / 2)) * 0.9;
      zoom.ty = -(e.clientY - (rect.top + rect.height / 2)) * 0.9;
      clampZoomPan();
      applyZoomTransform(true);
      showZoomBadge(zoom.scale);
    }
  });

  // Inline Video Player Modal
  const videoModal = document.getElementById('videoModal');
  const videoPlayer = document.getElementById('videoPlayer');
  const videoModalTitle = document.getElementById('videoModalTitle');
  const videoModalDl = document.getElementById('videoModalDl');

  function openVideoModal(idx) {
    const v = state.visibleVideos[idx];
    if (!v || !videoModal || !videoPlayer) return;
    videoModalTitle.textContent = v.name || 'Видеоосмотр';
    videoModalDl.href = v.downloadUrl || v.viewUrl;
    if (v.previewUrl) videoPlayer.poster = v.previewUrl;
    else videoPlayer.removeAttribute('poster');
    videoPlayer.src = v.viewUrl || v.downloadUrl;
    videoModal.hidden = false;
    videoModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    videoPlayer.play().catch(() => {});
  }

  function closeVideoModal() {
    if (!videoModal || !videoPlayer) return;
    videoPlayer.pause();
    videoPlayer.removeAttribute('src');
    videoPlayer.load();
    videoModal.hidden = true;
    videoModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  document.getElementById('closeVideoBtn')?.addEventListener('click', closeVideoModal);
  videoModal?.addEventListener('click', (e) => { if (e.target === videoModal) closeVideoModal(); });

  // Digital Delivery Pass modal wiring
  const passModal = document.getElementById('passModal');
  function openPassModal() {
    passModal.hidden = false;
    passModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }
  function closePassModal() {
    passModal.hidden = true;
    passModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }
  document.getElementById('openPassBtn')?.addEventListener('click', openPassModal);
  document.getElementById('closePassBtn')?.addEventListener('click', closePassModal);
  passModal?.addEventListener('click', (e) => { if (e.target === passModal) closePassModal(); });
  document.getElementById('passCopyLinkBtn')?.addEventListener('click', () => {
    const url = `${window.location.origin}/t/${state.data?.order?.code || orderCode}`;
    navigator.clipboard?.writeText(url);
    showToast('Ссылка трекера скопирована');
  });
  document.getElementById('passShareBtn')?.addEventListener('click', async () => {
    const ord = state.data?.order;
    const url = `${window.location.origin}/t/${ord?.code || orderCode}`;
    if (navigator.share) {
      try { await navigator.share({ title: `${ord?.title || 'Авто'} — CarBlank`, url }); return; } catch {}
    }
    navigator.clipboard?.writeText(url);
    showToast('Ссылка скопирована — можно отправить друзьям');
  });

  document.getElementById('lbCloseBtn').addEventListener('click', closeLightbox);
  document.getElementById('lbPrevBtn').addEventListener('click', () => slideLightbox(-1));
  document.getElementById('lbNextBtn').addEventListener('click', () => slideLightbox(1));
  document.addEventListener('keydown', (e) => {
    if (videoModal && !videoModal.hidden && e.key === 'Escape') {
      closeVideoModal();
      return;
    }
    if (lightbox.hidden) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') slideLightbox(-1);
    if (e.key === 'ArrowRight') slideLightbox(1);
  });

  async function fetchTracker(forceRefresh = false) {
    const qs = new URLSearchParams();
    if (isPreview || forceRefresh) qs.set('preview', '1');
    if (forceRefresh) qs.set('refresh', '1');
    const url = `/api/public/orders/${encodeURIComponent(orderCode)}${qs.toString() ? '?' + qs.toString() : ''}`;

    try {
      const res = await fetch(url);
      if (!res.ok) {
        loadingBox.hidden = true;
        notFoundBox.hidden = false;
        return;
      }
      const data = await res.json();
      loadingBox.hidden = true;
      notFoundBox.hidden = true;
      trackerContent.hidden = false;
      renderOrder(data);
      if (forceRefresh) showToast('Папка Яндекс.Диска обновлена');
    } catch {
      loadingBox.textContent = 'Не удалось подключиться к серверу трекера.';
    }
  }

  document.getElementById('refreshYdBtn').addEventListener('click', () => {
    showToast('Обновляем папку…');
    fetchTracker(true);
  });

  // Segmented Media Switcher (Photos / Videos / Docs)
  document.querySelectorAll('#mediaSegBar [data-media-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeMediaTab = btn.dataset.mediaTab;
      renderFiles();
    });
  });

  // Liquid Glass Support Sheet & Floating Bottom Dock
  const supportSheet = document.getElementById('supportSheet');
  function openSupportSheet() {
    if (!supportSheet) return;
    supportSheet.hidden = false;
    supportSheet.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }
  function closeSupportSheet() {
    if (!supportSheet) return;
    supportSheet.hidden = true;
    supportSheet.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }
  document.getElementById('closeSupportBtn')?.addEventListener('click', closeSupportSheet);
  supportSheet?.addEventListener('click', (e) => { if (e.target === supportSheet) closeSupportSheet(); });

  const dockBtns = document.querySelectorAll('#cbGlassDock [data-dock]');
  function setDockActive(key) {
    dockBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.dock === key));
  }
  dockBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.dock;
      if (target === 'support') {
        openSupportSheet();
        return;
      }
      setDockActive(target);
      if (target === 'hero') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (target === 'videos') {
        state.activeMediaTab = state.visibleVideos.length ? 'videos' : 'photos';
        renderFiles();
        document.getElementById('mediaSegBar')?.closest('section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (target === 'timeline') {
        document.getElementById('timelineList')?.closest('section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  fetchTracker(false);
})();
