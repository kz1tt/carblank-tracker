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
  const lbImg = document.getElementById('lbImg');
  const lbTitle = document.getElementById('lbTitle');
  const lbCounter = document.getElementById('lbCounter');
  const lbDownloadBtn = document.getElementById('lbDownloadBtn');

  let state = {
    data: null,
    activeFolder: 'ALL',
    visiblePhotos: [],
    visibleVideos: [],
    photosExpanded: false,
    lbIndex: 0,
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

    // Photos grid (show clean 6-tile preview on load when many photos; lightbox always navigates all!)
    const photosWrap = document.getElementById('photosWrap');
    const photoGrid = document.getElementById('photoGrid');
    const photosHeading = document.getElementById('photosHeading');
    const photosExpandBtn = document.getElementById('photosExpandBtn');
    const PREVIEW_LIMIT = 6;
    if (photos.length) {
      photosWrap.hidden = false;
      photosHeading.textContent = `Фотографии (${photos.length})`;
      const shown = state.photosExpanded || photos.length <= PREVIEW_LIMIT ? photos : photos.slice(0, PREVIEW_LIMIT);
      photoGrid.innerHTML = shown.map((p, idx) => `
        <button type="button" class="photo-tile" data-photo-idx="${idx}">
          <img src="${escapeHtml(p.previewUrl)}" alt="${escapeHtml(p.name)}" loading="lazy" />
          <span class="photo-tile-cap">${escapeHtml(p.name)}</span>
        </button>
      `).join('');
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
    if (videos.length) {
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
    if (docs.length) {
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
    } else if (!photos.length && !videos.length) {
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

    // Auto cover: prefer real Yandex.Disk first photo if custom coverUrl is empty or demo!
    const coverImg = document.getElementById('carCover');
    if (files.source === 'yandex' && files.photos.length > 0 && (!order.coverUrl || order.coverUrl.startsWith('/assets/demo-'))) {
      coverImg.src = files.photos[0].hdUrl || files.photos[0].fullUrl || files.photos[0].previewUrl;
    } else if (order.coverUrl) {
      coverImg.src = order.coverUrl;
    } else {
      coverImg.src = '/assets/demo-bmw-m4.webp';
    }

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
    stageBadge.className = allDone ? 'pill pill-green' : 'pill pill-accent';
    stageBadge.innerHTML = `<span class="live-dot"></span><span>${allDone ? 'Готов к выдаче' : `Этап ${activeIdx + 1} из ${total}`}</span>`;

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

    // Interactive Timeline list (click any stage to inspect & preview corridor position!)
    const tlList = document.getElementById('timelineList');
    tlList.innerHTML = stages.map((st, idx) => {
      const cls = st.status === 'done' ? 'stage-done' : st.status === 'active' ? 'stage-active' : 'stage-pending';
      const icon = st.status === 'done' ? '✓' : idx + 1;
      const sel = state.selectedStageIdx === idx ? 'is-selected' : '';
      const statusHint = st.status === 'done' ? 'Этап завершён' : st.status === 'active' ? 'Текущий этап в работе' : 'Предстоящий этап';
      return `
        <div class="stage-item ${cls} ${sel}" data-stage-idx="${idx}" role="button" tabindex="0">
          <div class="stage-rail">
            <span class="stage-node">${icon}</span>
            <span class="stage-line"></span>
          </div>
          <div class="stage-body">
            <div class="stage-row-top">
              <span class="stage-name">${escapeHtml(st.title)}</span>
              ${st.date ? `<span class="stage-date">${escapeHtml(st.date)}</span>` : ''}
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

    // Contacts
    const prefill = encodeURIComponent(`Здравствуйте! Вопрос по заказу #${order.code} (${order.title})`);
    document.getElementById('brandSiteLink').href = brand.siteUrl || 'https://car-blank.ru/';
    document.getElementById('tgContactBtn').href = `${brand.managerTg}?text=${prefill}`;
    document.getElementById('waContactBtn').href = `${brand.managerWa}?text=${prefill}`;
    const phoneBtn = document.getElementById('phoneContactBtn');
    phoneBtn.textContent = brand.managerPhone;
    phoneBtn.href = `tel:${brand.managerPhoneRaw || brand.managerPhone}`;

    renderFiles();
  }

  function openLightbox(idx) {
    if (!state.visiblePhotos.length) return;
    state.lbIndex = (idx + state.visiblePhotos.length) % state.visiblePhotos.length;
    const item = state.visiblePhotos[state.lbIndex];
    lbImg.src = item.hdUrl || item.previewUrl;
    lbTitle.textContent = item.name;
    lbCounter.textContent = `${state.lbIndex + 1} / ${state.visiblePhotos.length}`;
    lbDownloadBtn.href = item.downloadUrl || item.fullUrl;

    // Filmstrip thumbnails
    const strip = document.getElementById('lbStrip');
    if (strip) {
      strip.innerHTML = state.visiblePhotos.map((p, i) => `
        <button type="button" class="lb-thumb ${i === state.lbIndex ? 'is-active' : ''}" data-lb-jump="${i}">
          <img src="${escapeHtml(p.previewUrl)}" alt="" loading="lazy" />
        </button>
      `).join('');
      strip.querySelectorAll('[data-lb-jump]').forEach((b) => {
        b.addEventListener('click', () => openLightbox(Number(b.dataset.lbJump)));
      });
      strip.querySelector('.lb-thumb.is-active')?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }

    lightbox.hidden = false;
    lightbox.classList.add('is-open');
    lightbox.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    lightbox.hidden = true;
    lightbox.classList.remove('is-open');
    lightbox.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  // Mobile touch swipe inside lightbox
  let touchStartX = 0;
  lightbox.addEventListener('touchstart', (e) => { touchStartX = e.touches[0].clientX; }, { passive: true });
  lightbox.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 45) openLightbox(state.lbIndex + (dx < 0 ? 1 : -1));
  }, { passive: true });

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
  document.getElementById('lbPrevBtn').addEventListener('click', () => openLightbox(state.lbIndex - 1));
  document.getElementById('lbNextBtn').addEventListener('click', () => openLightbox(state.lbIndex + 1));
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox || e.target.classList.contains('lb-stage')) closeLightbox();
  });
  document.addEventListener('keydown', (e) => {
    if (videoModal && !videoModal.hidden && e.key === 'Escape') {
      closeVideoModal();
      return;
    }
    if (lightbox.hidden) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') openLightbox(state.lbIndex - 1);
    if (e.key === 'ArrowRight') openLightbox(state.lbIndex + 1);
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

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  fetchTracker(false);
})();
