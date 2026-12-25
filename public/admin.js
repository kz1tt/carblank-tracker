(() => {
  'use strict';

  const toastEl = document.getElementById('toast');
  const orderModal = document.getElementById('orderModal');
  const ydCheckResult = document.getElementById('ydCheckResult');
  const stagesEditor = document.getElementById('stagesEditor');

  let state = {
    orders: [],
    settings: {},
    templates: {},
    webhookLogs: [],
    editingCode: null,
    draftStages: []
  };

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.remove('is-show'), 2500);
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function timeAgo(iso) {
    if (!iso) return 'ещё не открывал';
    const diffMin = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (diffMin < 1) return 'только что';
    if (diffMin < 60) return `${diffMin} мин назад`;
    const h = Math.round(diffMin / 60);
    if (h < 24) return `${h} ч назад`;
    return `${Math.round(h / 24)} дн назад`;
  }

  function buildStages(templateKey, activeIdx = 0) {
    const tpl = state.templates[templateKey] || state.templates.korea || {};
    const list = Array.isArray(tpl) ? tpl : (tpl.stages || []);
    return list.map((title, i) => ({
      id: `st_${i + 1}`,
      title,
      date: '',
      note: '',
      status: i < activeIdx ? 'done' : i === activeIdx ? 'active' : 'pending'
    }));
  }

  function renderKpis() {
    const total = state.orders.length;
    const ready = state.orders.filter((o) => {
      const st = o.stages || [];
      return st.length && st[st.length - 1].status !== 'pending';
    }).length;
    const withYd = state.orders.filter((o) => !!o.yandexDiskUrl).length;
    const views = state.orders.reduce((acc, o) => acc + (o.views || 0), 0);

    document.getElementById('kpiGrid').innerHTML = `
      <div class="kpi-card">
        <div class="kpi-lbl">Активных трекеров</div>
        <div class="kpi-val">${total}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-lbl">На финише / выдаче</div>
        <div class="kpi-val kpi-val-accent">${ready}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-lbl">С папкой Яндекс.Диска</div>
        <div class="kpi-val">${withYd} / ${total}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-lbl">Просмотров клиентами</div>
        <div class="kpi-val">${views}</div>
      </div>
    `;
  }

  function statusPieSvg(pct, isDone = false, size = 14) {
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

  function renderOrders() {
    const list = document.getElementById('ordersList');
    if (state.orders.length) {
      document.getElementById('openDemoTrackerBtn').href = `/t/${state.orders[0].code}?preview=1`;
    }

    if (!state.orders.length) {
      list.innerHTML = `<div class="empty-box">Пока нет трекеров. Нажмите «+ Новый трекер», чтобы создать первую ссылку для клиента.</div>`;
      return;
    }

    list.innerHTML = state.orders.map((o) => {
      const stages = o.stages || [];
      let actIdx = stages.findIndex((s) => s.status === 'active');
      if (actIdx === -1) actIdx = Math.max(0, stages.length - 1);
      const curStage = stages[actIdx] || { title: '—' };
      const canAdvance = actIdx < stages.length - 1;
      const clientUrl = `${window.location.origin}/t/${o.code}`;
      const tgShare = `https://t.me/share/url?url=${encodeURIComponent(clientUrl)}&text=${encodeURIComponent(`Отслеживание вашего ${o.title} в CarBlank — статусы, фото и документы в одном месте:`)}`;

      const doneCnt = stages.filter((s) => s.status === 'done').length;
      const allDone = stages.length > 0 && doneCnt === stages.length;
      const pct = allDone ? 100 : Math.round(((actIdx + 0.5) / Math.max(1, stages.length)) * 100);
      const tone = allDone ? 'st-tone-green' : pct >= 60 ? 'st-tone-orange' : pct >= 35 ? 'st-tone-blue' : 'st-tone-amber';

      return `
        <article class="order-item">
          <div>
            <div class="oi-top">
              <span class="oi-code">#${esc(o.code)}</span>
              <span class="oi-title">${esc(o.title)} ${o.year ? esc(o.year) : ''}</span>
              ${o.bitrixDealId ? `<span class="mini-pill">Битрикс #${esc(o.bitrixDealId)}</span>` : ''}
            </div>
            <div class="oi-sub">
              <span>${esc(o.clientName || 'Клиент')}</span>
              <span>${esc(o.routeLabel || '')}</span>
              <span>Выдача: ${esc(o.eta || '—')}</span>
            </div>
          </div>

          <div class="oi-stage-box">
            <div class="st-badge ${tone}" style="max-width:100%;">
              ${statusPieSvg(pct, allDone, 14)}
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${allDone ? 'Готов к выдаче' : `Этап ${actIdx + 1}/${stages.length} · ${esc(curStage.title)}`}</span>
            </div>
            <div class="oi-meta-pills">
              <span class="mini-pill ${o.yandexDiskUrl ? 'mini-pill-yd' : ''}">
                ${o.yandexDiskUrl ? 'Яндекс.Диск подключён' : 'Яндекс.Диск не привязан'}
              </span>
              <span class="mini-pill">Просмотров: ${o.views || 0} (${timeAgo(o.lastViewedAt)})</span>
            </div>
          </div>

          <div class="oi-actions">
            ${canAdvance ? `<button class="btn btn-soft btn-xs" type="button" data-advance="${esc(o.code)}" data-next-idx="${actIdx + 1}">Следующий этап</button>` : ''}
            <button class="btn btn-ghost btn-xs" type="button" data-copy-link="${esc(clientUrl)}">Ссылка</button>
            <a class="btn btn-ghost btn-xs" href="${tgShare}" target="_blank" rel="noopener">В ТГ</a>
            <a class="btn btn-ghost btn-xs" href="/t/${esc(o.code)}?preview=1" target="_blank" rel="noopener">Открыть</a>
            <button class="btn btn-primary btn-xs" type="button" data-edit="${esc(o.code)}">Изменить</button>
          </div>
        </article>
      `;
    }).join('');

    list.querySelectorAll('[data-copy-link]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigator.clipboard?.writeText(btn.dataset.copyLink);
        showToast('Скрытая ссылка клиента скопирована');
      });
    });

    list.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const order = state.orders.find((x) => x.code === btn.dataset.edit);
        if (order) openOrderModal(order);
      });
    });

    list.querySelectorAll('[data-advance]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const code = btn.dataset.advance;
        const nextIdx = Number(btn.dataset.nextIdx);
        const res = await fetch(`/api/admin/orders/${encodeURIComponent(code)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ activeStageIndex: nextIdx })
        });
        if (res.ok) {
          showToast(`Заказ #${code} переведён на этап ${nextIdx + 1}`);
          await loadBootstrap();
        }
      });
    });
  }

  function renderBitrixTab() {
    const whUrl = `${window.location.origin}/api/webhooks/bitrix?token=${state.settings.webhookSecret || ''}`;
    document.getElementById('webhookUrlField').value = whUrl;

    const sel = document.getElementById('testOrderSelect');
    sel.innerHTML = state.orders.map((o) => `<option value="${esc(o.code)}">#${esc(o.code)} · ${esc(o.title)}</option>`).join('');

    const logsBox = document.getElementById('webhookLogsBox');
    if (!state.webhookLogs.length) {
      logsBox.innerHTML = `<div class="empty-box">Входящих сигналов от Битрикс24 пока нет. Нажмите «Проверить вебхук сейчас», чтобы протестировать обновление статуса.</div>`;
    } else {
      logsBox.innerHTML = state.webhookLogs.map((l) => `
        <div class="doc-row">
          <div class="doc-left">
            <div class="doc-ext">B24</div>
            <div class="doc-info">
              <div class="doc-name">${esc(l.source)}: #${esc(l.code)} → ${esc(l.stageId)}</div>
              <div class="doc-meta">Сделка #${esc(l.dealId)} · ${new Date(l.at).toLocaleString('ru-RU')}</div>
            </div>
          </div>
          <span class="mini-pill">${esc(l.action)}</span>
        </div>
      `).join('');
    }
  }

  function renderSettingsTab() {
    document.getElementById('setPhone').value = state.settings.managerPhone || '';
    document.getElementById('setPhoneRaw').value = state.settings.managerPhoneRaw || '';
    document.getElementById('setTg').value = state.settings.managerTg || '';
    document.getElementById('setWa').value = state.settings.managerWa || '';
    document.getElementById('setSite').value = state.settings.siteUrl || '';
    document.getElementById('setPublicBase').value = state.settings.publicBaseUrl || '';
    document.getElementById('setHideAdmin').checked = !!state.settings.hideAdminLinkOnClient;
    document.getElementById('setRequirePin').checked = !!state.settings.requireAdminPin;
  }

  function renderStagesEditor() {
    stagesEditor.innerHTML = state.draftStages.map((st, idx) => {
      const btnCls = st.status === 'active' ? 'is-active' : st.status === 'done' ? 'is-done' : '';
      return `
        <div class="st-edit-row" data-st-idx="${idx}">
          <button type="button" class="st-radio-btn ${btnCls}" data-set-active="${idx}" title="Сделать текущим этапом">${st.status === 'done' ? '✓' : idx + 1}</button>
          <input type="text" data-st-field="title" value="${esc(st.title)}" placeholder="Название этапа" />
          <input type="text" data-st-field="date" value="${esc(st.date)}" placeholder="Дата" />
          <input type="text" data-st-field="note" value="${esc(st.note)}" placeholder="Комментарий к этапу" />
        </div>
      `;
    }).join('');

    stagesEditor.querySelectorAll('[data-set-active]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const activeIdx = Number(btn.dataset.setActive);
        syncStagesFromDom();
        state.draftStages = state.draftStages.map((s, i) => ({
          ...s,
          status: i < activeIdx ? 'done' : i === activeIdx ? 'active' : 'pending'
        }));
        renderStagesEditor();
      });
    });
  }

  function syncStagesFromDom() {
    stagesEditor.querySelectorAll('.st-edit-row').forEach((row) => {
      const idx = Number(row.dataset.stIdx);
      if (!state.draftStages[idx]) return;
      state.draftStages[idx].title = row.querySelector('[data-st-field="title"]').value.trim();
      state.draftStages[idx].date = row.querySelector('[data-st-field="date"]').value.trim();
      state.draftStages[idx].note = row.querySelector('[data-st-field="note"]').value.trim();
    });
  }

  function openOrderModal(order = null) {
    state.editingCode = order ? order.code : null;
    document.getElementById('modalTitle').textContent = order ? `Редактировать трекер #${order.code}` : 'Новый клиентский трекер';
    document.getElementById('deleteOrderBtn').hidden = !order;

    const fCode = document.getElementById('fCode');
    fCode.value = order ? order.code : '';
    fCode.readOnly = !!order;

    document.getElementById('fTitle').value = order ? order.title : '';
    document.getElementById('fTemplate').value = order ? (order.template || 'korea') : 'korea';
    document.getElementById('fBitrixId').value = order ? (order.bitrixDealId || '') : '';
    document.getElementById('fClientName').value = order ? (order.clientName || '') : '';
    document.getElementById('fClientContact').value = order ? (order.clientPhone || '') : '';
    document.getElementById('fRoute').value = order ? (order.routeLabel || '') : 'Южная Корея → Владивосток → Санкт-Петербург';
    document.getElementById('fEta').value = order ? (order.eta || '') : '';
    document.getElementById('fYear').value = order ? (order.year || '') : '';
    document.getElementById('fPower').value = order ? (order.specs?.power || '') : '';
    document.getElementById('fEngine').value = order ? (order.specs?.engine || '') : '';
    document.getElementById('fMileage').value = order ? (order.specs?.mileage || '') : '';
    document.getElementById('fDrive').value = order ? (order.specs?.drive || '') : '';
    document.getElementById('fVin').value = order ? (order.specs?.vin || '') : '';
    document.getElementById('fYandexUrl').value = order ? (order.yandexDiskUrl || '') : '';
    document.getElementById('fNote').value = order ? (order.managerNote || '') : '';

    ydCheckResult.hidden = true;
    state.draftStages = order
      ? order.stages.map((s) => ({ ...s }))
      : buildStages('korea', 0);

    renderStagesEditor();
    orderModal.hidden = false;
    orderModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeOrderModal() {
    orderModal.hidden = true;
    orderModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  // Template switch rebuilds stages when creating new order
  document.getElementById('fTemplate').addEventListener('change', (e) => {
    const val = e.target.value;
    if (!state.editingCode) {
      state.draftStages = buildStages(val, 0);
      renderStagesEditor();
      const routeDefaults = {
        korea: 'Южная Корея → Владивосток → Санкт-Петербург',
        japan: 'Аукцион Япония → Владивосток → РФ',
        china: 'Китай → Таможня РФ → Город выдачи',
        europe: 'Европа / ОАЭ → Таможня → Москва / СПб',
        rf: 'Автоподбор по РФ · CarBlank'
      };
      document.getElementById('fRoute').value = routeDefaults[val] || '';
    }
  });

  // Live Yandex.Disk folder check inside modal
  document.getElementById('checkYdBtn').addEventListener('click', async () => {
    const url = document.getElementById('fYandexUrl').value.trim();
    if (!url) {
      ydCheckResult.className = 'yd-check-result yd-err';
      ydCheckResult.textContent = 'Вставьте публичную ссылку на папку Яндекс.Диска (https://disk.yandex.ru/d/...)';
      ydCheckResult.hidden = false;
      return;
    }
    ydCheckResult.className = 'yd-check-result';
    ydCheckResult.style.background = 'var(--surface-2)';
    ydCheckResult.textContent = 'Подключаемся к Яндекс.Диску и проверяем файлы…';
    ydCheckResult.hidden = false;

    try {
      const res = await fetch(`/api/ydisk?url=${encodeURIComponent(url)}&refresh=1`);
      const data = await res.json();
      ydCheckResult.style.background = '';
      if (!res.ok) {
        ydCheckResult.className = 'yd-check-result yd-err';
        ydCheckResult.textContent = `Ошибка: ${data.error || 'Папка недоступна (проверьте, включён ли доступ по ссылке)'}`;
      } else {
        ydCheckResult.className = 'yd-check-result yd-ok';
        ydCheckResult.textContent = `✓ Папка «${data.folderTitle}» подключена: ${data.photos.length} фото, ${data.videos.length} видео, ${data.docs.length} документов (папок: ${data.folders.length}).`;
      }
    } catch {
      ydCheckResult.className = 'yd-check-result yd-err';
      ydCheckResult.textContent = 'Не удалось связаться с сервером.';
    }
  });

  // Save order
  document.getElementById('orderForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    syncStagesFromDom();

    const payload = {
      code: document.getElementById('fCode').value.trim() || undefined,
      title: document.getElementById('fTitle').value.trim(),
      template: document.getElementById('fTemplate').value,
      bitrixDealId: document.getElementById('fBitrixId').value.trim(),
      clientName: document.getElementById('fClientName').value.trim(),
      clientPhone: document.getElementById('fClientContact').value.trim(),
      routeLabel: document.getElementById('fRoute').value.trim(),
      eta: document.getElementById('fEta').value.trim(),
      year: document.getElementById('fYear').value.trim(),
      specs: {
        power: document.getElementById('fPower').value.trim(),
        engine: document.getElementById('fEngine').value.trim(),
        mileage: document.getElementById('fMileage').value.trim(),
        drive: document.getElementById('fDrive').value.trim(),
        vin: document.getElementById('fVin').value.trim()
      },
      yandexDiskUrl: document.getElementById('fYandexUrl').value.trim(),
      managerNote: document.getElementById('fNote').value.trim(),
      stages: state.draftStages
    };

    const isEdit = !!state.editingCode;
    const url = isEdit ? `/api/admin/orders/${encodeURIComponent(state.editingCode)}` : '/api/admin/orders';
    const res = await fetch(url, {
      method: isEdit ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Ошибка сохранения');
      return;
    }

    closeOrderModal();
    showToast(isEdit ? `Трекер #${data.order.code} обновлён` : `Создан трекер #${data.order.code}`);
    await loadBootstrap();
  });

  document.getElementById('deleteOrderBtn').addEventListener('click', async () => {
    if (!state.editingCode) return;
    if (!confirm(`Удалить трекер #${state.editingCode}?`)) return;
    const res = await fetch(`/api/admin/orders/${encodeURIComponent(state.editingCode)}`, { method: 'DELETE' });
    if (res.ok) {
      closeOrderModal();
      showToast(`Трекер #${state.editingCode} удалён`);
      await loadBootstrap();
    }
  });

  // Tabs
  document.querySelectorAll('.admin-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.admin-tab').forEach((b) => b.classList.toggle('is-active', b === btn));
      const t = btn.dataset.tab;
      document.getElementById('tabOrders').hidden = t !== 'orders';
      document.getElementById('tabBitrix').hidden = t !== 'bitrix';
      document.getElementById('tabSettings').hidden = t !== 'settings';
    });
  });

  // Bitrix test button
  document.getElementById('copyWebhookBtn').addEventListener('click', () => {
    navigator.clipboard?.writeText(document.getElementById('webhookUrlField').value);
    showToast('URL вебхука скопирован');
  });

  document.getElementById('runBitrixTestBtn').addEventListener('click', async () => {
    const code = document.getElementById('testOrderSelect').value;
    const stage_id = document.getElementById('testStageSelect').value;
    const res = await fetch('/api/webhooks/bitrix/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, stage_id })
    });
    if (res.ok) {
      showToast(`Сигнал Битрикс24 (${stage_id}) обновлён для #${code}`);
      await loadBootstrap();
    }
  });

  // Settings save
  document.getElementById('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      managerPhone: document.getElementById('setPhone').value.trim(),
      managerPhoneRaw: document.getElementById('setPhoneRaw').value.trim(),
      managerTg: document.getElementById('setTg').value.trim(),
      managerWa: document.getElementById('setWa').value.trim(),
      siteUrl: document.getElementById('setSite').value.trim(),
      publicBaseUrl: document.getElementById('setPublicBase').value.trim(),
      hideAdminLinkOnClient: document.getElementById('setHideAdmin').checked,
      requireAdminPin: document.getElementById('setRequirePin').checked
    };
    const newPin = document.getElementById('setAdminPin').value.trim();
    if (newPin) payload.adminPin = newPin;

    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      showToast('Настройки сохранены');
      await loadBootstrap();
    }
  });

  document.getElementById('addStageBtn').addEventListener('click', () => {
    syncStagesFromDom();
    state.draftStages.push({
      id: `st_${state.draftStages.length + 1}`,
      title: 'Новый этап',
      date: '',
      note: '',
      status: 'pending'
    });
    renderStagesEditor();
  });

  document.getElementById('pinLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pin = document.getElementById('pinInput').value.trim();
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin })
    });
    if (res.ok) {
      document.getElementById('pinErr').hidden = true;
      document.getElementById('pinGate').hidden = true;
      document.getElementById('adminWorkspace').hidden = false;
      await loadBootstrap();
    } else {
      document.getElementById('pinErr').hidden = false;
    }
  });

  document.getElementById('newOrderBtn').addEventListener('click', () => openOrderModal(null));
  document.getElementById('closeModalBtn').addEventListener('click', closeOrderModal);
  document.getElementById('cancelModalBtn').addEventListener('click', closeOrderModal);
  orderModal.addEventListener('click', (e) => { if (e.target === orderModal) closeOrderModal(); });

  async function loadBootstrap() {
    const res = await fetch('/api/admin/bootstrap');
    if (res.status === 401) {
      document.getElementById('pinGate').hidden = false;
      document.getElementById('adminWorkspace').hidden = true;
      return;
    }
    document.getElementById('pinGate').hidden = true;
    document.getElementById('adminWorkspace').hidden = false;
    const data = await res.json();
    state.orders = data.orders || [];
    state.settings = data.settings || {};
    state.templates = data.templates || {};
    state.webhookLogs = data.webhookLogs || [];

    renderKpis();
    renderOrders();
    renderBitrixTab();
    renderSettingsTab();
  }

  loadBootstrap();
})();
