export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatMoney(amount) {
  return `$${Number(amount || 0).toLocaleString('en-US')}`;
}

export function formatTime(isoString) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('zh-TW', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function getRiskClass(risk) {
  if (risk < 0.35) return 'risk-low';
  if (risk < 0.65) return 'risk-mid';
  return 'risk-high';
}

export function renderCategoryOptions(selectEl, categories, currentValue) {
  const options = ['<option value="ALL">全部分類</option>'];
  for (const cat of categories) {
    const safe = escapeHtml(cat);
    const selected = cat === currentValue ? ' selected' : '';
    options.push(`<option value="${safe}"${selected}>${safe}</option>`);
  }
  selectEl.innerHTML = options.join('');
}

export function renderCategoryDatalist(datalistEl, categories) {
  if (!datalistEl) return;
  datalistEl.innerHTML = categories
    .map((cat) => `<option value="${escapeHtml(cat)}"></option>`)
    .join('');
}

export function renderProducts(gridEl, countEl, products, cartQtyMap) {
  countEl.textContent = `共 ${products.length} 項商品`;

  if (products.length === 0) {
    gridEl.innerHTML = '<p class="empty-hint" style="grid-column:1/-1;">找不到符合條件的商品。</p>';
    return;
  }

  gridEl.innerHTML = products
    .map((p) => {
      const inCart = cartQtyMap.get(p._id) || 0;
      const soldOut = p.stock <= 0;
      const maxed = !soldOut && inCart >= p.stock;
      const riskPct = Math.round(p.risk * 100);
      const btnText = soldOut ? '已售完' : maxed ? '已達庫存上限' : '加入購物車';

      return `
        <article class="product-card${soldOut ? ' sold-out' : ''}">
          <div class="product-top">
            <span class="product-emoji">${escapeHtml(p.image || '📦')}</span>
            <span class="category-tag">${escapeHtml(p.category)}</span>
          </div>
          <h3 class="product-name">${escapeHtml(p.name)}</h3>
          <div class="product-meta">
            <span class="product-price">${formatMoney(p.price)}</span>
            <span class="product-stock">庫存 ${p.stock}</span>
          </div>
          <div class="risk-row">
            <div class="risk-label">
              <span>防盜風險</span>
              <span>${riskPct}%</span>
            </div>
            <div class="risk-bar">
              <div class="risk-fill ${getRiskClass(p.risk)}" style="width:${riskPct}%"></div>
            </div>
          </div>
          <button
            type="button"
            class="btn btn-primary"
            data-add-id="${escapeHtml(p._id)}"
            ${soldOut || maxed ? 'disabled' : ''}
          >${btnText}</button>
        </article>
      `;
    })
    .join('');
}

export function renderCart(elements, summary) {
  const { itemsEl, countEl, badgeEl, subtotalEl, clearBtn, payBtn, stealBtn } = elements;
  const isEmpty = summary.items.length === 0;

  countEl.textContent = `(${summary.totalQty} 件)`;
  badgeEl.textContent = String(summary.totalQty);
  badgeEl.classList.toggle('hidden', isEmpty);
  subtotalEl.textContent = formatMoney(summary.subtotal);
  clearBtn.disabled = isEmpty;
  payBtn.disabled = isEmpty;
  stealBtn.disabled = isEmpty;

  if (isEmpty) {
    itemsEl.innerHTML = '<p class="empty-hint">購物車是空的，挑幾樣商品吧。</p>';
    return;
  }

  itemsEl.innerHTML = summary.items
    .map(({ product, qty, lineTotal }) => {
      const id = escapeHtml(product._id);
      return `
        <div class="cart-item">
          <span class="cart-item-emoji">${escapeHtml(product.image || '📦')}</span>
          <div class="cart-item-info">
            <div class="cart-item-name">${escapeHtml(product.name)}</div>
            <div class="cart-item-price">${formatMoney(product.price)} × ${qty} = ${formatMoney(lineTotal)}</div>
          </div>
          <div class="qty-controls">
            <button type="button" class="qty-btn" data-dec-id="${id}" aria-label="減少數量">−</button>
            <span class="qty-value">${qty}</span>
            <button
              type="button"
              class="qty-btn"
              data-inc-id="${id}"
              aria-label="增加數量"
              ${qty >= product.stock ? 'disabled' : ''}
            >+</button>
          </div>
        </div>
      `;
    })
    .join('');
}

export function renderMobileCartBar({ countEl, subtotalEl }, summary) {
  if (!countEl || !subtotalEl) return;
  countEl.textContent = `(${summary.totalQty} 件)`;
  subtotalEl.textContent = formatMoney(summary.subtotal);
}

export function renderCatchRate(slotEl, summary) {
  if (!slotEl) return;
  if (summary.totalQty === 0) {
    slotEl.innerHTML = '';
    return;
  }

  const pct = Math.round(summary.catchRate * 100);
  const riskClass = getRiskClass(summary.catchRate);
  const estimatedFine = Math.round(summary.subtotal * 1.5);
  const extraPct = (summary.totalQty - 1) * 5;
  const bonusText = extraPct > 0 ? `含多件加權 +${extraPct}%（上限 90%）｜` : '';

  slotEl.innerHTML = `
    <div class="catch-rate-box">
      <div class="catch-rate-head">
        <span>若選擇偷竊，預估被抓率</span>
        <strong class="catch-rate-pct ${riskClass}-text">${pct}%</strong>
      </div>
      <div class="risk-bar">
        <div class="risk-fill ${riskClass}" style="width:${pct}%"></div>
      </div>
      <p class="catch-rate-hint">${bonusText}被捕罰款 1.5 倍：${formatMoney(estimatedFine)}</p>
    </div>
  `;
}

export function openCheckoutResultModal(modalRoot, payload, { onViewLeaderboard } = {}) {
  const { outcome, message, log } = payload;

  const metaMap = {
    PAID: {
      icon: '✅',
      title: '結帳完成',
      stockNote: '已由後端扣除商品庫存並寫入交易紀錄。',
      cls: 'outcome-paid',
    },
    STOLEN: {
      icon: '🕶️',
      title: '驚險得手！',
      stockNote: '已由後端扣除商品庫存並寫入案底紀錄。',
      cls: 'outcome-stolen',
    },
    CAUGHT: {
      icon: '🚨',
      title: '當場被捕！',
      stockNote: '警衛已沒收商品放回架上，庫存未扣除。',
      cls: 'outcome-caught',
    },
  };

  const meta = metaMap[outcome] || metaMap.PAID;
  const itemsHtml = (log.items || [])
    .map(
      (item) => `
        <li>
          <span>${escapeHtml(item.name)} × ${item.qty}</span>
          <span>${formatMoney(item.price * item.qty)}</span>
        </li>
      `
    )
    .join('');

  const catchRateRow =
    log.action === 'STEAL'
      ? `<div class="total-row"><span>判定被抓率（後端計算）</span><span>${Math.round(log.catchRate * 100)}%</span></div>`
      : '';

  const amountRow =
    outcome === 'CAUGHT'
      ? `<div class="total-row fine-highlight"><span>應繳罰款 (1.5×)</span><strong>${formatMoney(log.fineAmount)}</strong></div>`
      : `<div class="total-row"><span>實際付款</span><strong>${formatMoney(log.paidAmount)}</strong></div>`;

  const rawJson = escapeHtml(JSON.stringify(payload, null, 2));

  modalRoot.innerHTML = `
    <dialog id="checkout-dialog" class="result-dialog ${meta.cls}" aria-labelledby="result-title">
      <div class="result-dialog-inner">
        <div class="result-banner">
          <span class="result-icon" aria-hidden="true">${meta.icon}</span>
          <div>
            <h2 id="result-title">${meta.title}</h2>
            <p class="result-message">${escapeHtml(message)}</p>
          </div>
        </div>

        <div class="result-body">
          <div class="result-meta">
            <span>顧客：<strong>${escapeHtml(log.nickname)}</strong></span>
            <span>狀態：<code>${escapeHtml(outcome)}</code></span>
          </div>

          <ul class="receipt-list">${itemsHtml}</ul>

          <div class="result-totals">
            <div class="total-row">
              <span>商品小計</span>
              <span>${formatMoney(log.subtotal)}</span>
            </div>
            ${catchRateRow}
            ${amountRow}
          </div>

          <p class="stock-note">${meta.stockNote}</p>

          <details class="json-details">
            <summary>檢視後端 API 回應 JSON</summary>
            <pre><code>${rawJson}</code></pre>
          </details>
        </div>

        <div class="result-actions">
          <button type="button" class="btn btn-secondary" data-action="leaderboard">前往通緝榜</button>
          <button type="button" class="btn btn-primary" data-action="close">繼續逛商店</button>
        </div>
      </div>
    </dialog>
  `;

  const dialog = modalRoot.querySelector('#checkout-dialog');
  const closeBtn = dialog.querySelector('[data-action="close"]');
  const boardBtn = dialog.querySelector('[data-action="leaderboard"]');

  closeBtn.addEventListener('click', () => dialog.close());
  boardBtn.addEventListener('click', () => {
    dialog.close();
    if (typeof onViewLeaderboard === 'function') onViewLeaderboard();
  });

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });

  dialog.addEventListener('close', () => {
    modalRoot.innerHTML = '';
  });

  dialog.showModal();
}

export function renderLeaderboard(elements, data, sortBy) {
  const {
    topThiefEl,
    topThiefSubEl,
    unluckiestEl,
    unluckiestSubEl,
    totalLossEl,
    totalLossSubEl,
    tbodyEl,
  } = elements;

  const { summary = {}, leaderboard = [] } = data || {};
  const { totalLoss = 0, topThief = null, unluckiest = null } = summary;

  if (topThief) {
    topThiefEl.textContent = topThief.nickname;
    topThiefSubEl.textContent = `得手 ${formatMoney(topThief.stolenTotal)}（${topThief.stolenCount} 次）`;
  } else {
    topThiefEl.textContent = '尚無大盜';
    topThiefSubEl.textContent = '目前無人偷竊得手';
  }

  if (unluckiest) {
    unluckiestEl.textContent = unluckiest.nickname;
    unluckiestSubEl.textContent = `被捕 ${unluckiest.caughtCount} 次（罰款 ${formatMoney(unluckiest.fineTotal)}）`;
  } else {
    unluckiestEl.textContent = '尚無案底';
    unluckiestSubEl.textContent = '目前無人當場被捕';
  }

  totalLossEl.textContent = formatMoney(totalLoss);
  totalLossSubEl.textContent = `共統計 ${leaderboard.length} 位顧客`;

  if (leaderboard.length === 0) {
    tbodyEl.innerHTML = '<tr><td colspan="7" class="empty-cell">目前沒有任何交易紀錄。</td></tr>';
    return;
  }

  const medals = ['🥇', '🥈', '🥉'];
  tbodyEl.innerHTML = leaderboard
    .map((p, idx) => {
      const rankLabel = idx < 3 ? `<span class="rank-medal">${medals[idx]}</span>` : `#${idx + 1}`;
      const stolenCls = sortBy === 'stolen' ? 'metric-active amber-text' : '';
      const caughtCls = sortBy === 'caught' ? 'metric-active red-text' : '';

      return `
        <tr>
          <td class="rank-cell">${rankLabel}</td>
          <td><strong>${escapeHtml(p.nickname)}</strong></td>
          <td class="${stolenCls}">${p.stolenCount} 次 / <strong>${formatMoney(p.stolenTotal)}</strong></td>
          <td class="${caughtCls}">${p.caughtCount} 次 / <strong>${formatMoney(p.fineTotal)}</strong></td>
          <td class="green-text">${formatMoney(p.paidTotal)}</td>
          <td>${p.attempts} 次</td>
          <td class="muted-cell">${formatTime(p.lastActive)}</td>
        </tr>
      `;
    })
    .join('');
}

export function renderLogs(tbodyEl, countEl, logs, isAdmin = false) {
  countEl.textContent = `顯示 ${logs.length} 筆紀錄`;

  if (logs.length === 0) {
    tbodyEl.innerHTML = '<tr><td colspan="7" class="empty-cell">找不到符合條件的紀錄。</td></tr>';
    return;
  }

  const badgeMap = {
    PAID: { text: '誠實付款', cls: 'badge-paid' },
    STOLEN: { text: '偷竊得手', cls: 'badge-stolen' },
    CAUGHT: { text: '當場被捕', cls: 'badge-caught' },
  };

  tbodyEl.innerHTML = logs
    .map((log) => {
      const id = escapeHtml(log._id);
      const badge = badgeMap[log.outcome] || { text: log.outcome, cls: '' };
      const itemsText = (log.items || [])
        .map((i) => `${escapeHtml(i.name)} ×${i.qty}`)
        .join('、');

      let detailLine = '';
      if (log.outcome === 'PAID') {
        detailLine = `<span class="green-text">實付 ${formatMoney(log.paidAmount)}</span>`;
      } else if (log.outcome === 'STOLEN') {
        detailLine = `<span class="amber-text">實付 $0（風險 ${Math.round((log.catchRate || 0) * 100)}%）</span>`;
      } else if (log.outcome === 'CAUGHT') {
        detailLine = `<span class="red-text">罰款 ${formatMoney(log.fineAmount)}（風險 ${Math.round((log.catchRate || 0) * 100)}%）</span>`;
      }

      const noteHtml = log.note
        ? `<span class="note-text">${escapeHtml(log.note)}</span>`
        : '<span class="note-empty">無備註</span>';

      return `
        <tr>
          <td class="muted-cell nowrap">${formatTime(log.createdAt)}</td>
          <td class="nowrap"><strong>${escapeHtml(log.nickname)}</strong></td>
          <td class="nowrap"><span class="outcome-badge ${badge.cls}">${badge.text}</span></td>
          <td class="items-cell">${itemsText || '-'}</td>
          <td class="nowrap">
            <div>小計 ${formatMoney(log.subtotal)}</div>
            <div class="sub-line">${detailLine}</div>
          </td>
          <td class="note-cell">${noteHtml}</td>
          <td class="action-cell nowrap">
            ${
              isAdmin
                ? `<button type="button" class="btn-ghost btn-xs" data-edit-note-id="${id}">備註</button>
                    <button type="button" class="btn-ghost btn-xs btn-danger-ghost" data-delete-log-id="${id}">銷案</button>`
                : '<span class="muted-cell">僅限店長</span>'
            }
          </td>
        </tr>
      `;
    })
    .join('');
}

export function renderAdminProducts(tbodyEl, countEl, products, editingId) {
  if (!tbodyEl || !countEl) return;
  countEl.textContent = `共 ${products.length} 項商品`;

  if (products.length === 0) {
    tbodyEl.innerHTML = '<tr><td colspan="7" class="empty-cell">目前沒有商品，請從上方表單上架。</td></tr>';
    return;
  }

  tbodyEl.innerHTML = products
    .map((p) => {
      const id = escapeHtml(p._id);
      const isEditing = p._id === editingId;
      const riskPct = Math.round(p.risk * 100);
      const riskClass = getRiskClass(p.risk);
      const stockBadge =
        p.stock === 0
          ? '<span class="stock-pill stock-zero">售完 (0)</span>'
          : p.stock <= 2
            ? `<span class="stock-pill stock-low">${p.stock} 件</span>`
            : `<span class="stock-pill">${p.stock} 件</span>`;

      return `
        <tr class="${isEditing ? 'row-editing' : ''}">
          <td class="admin-emoji-cell">${escapeHtml(p.image || '📦')}</td>
          <td class="nowrap">
            <strong>${escapeHtml(p.name)}</strong>
            ${isEditing ? '<span class="editing-tag">編輯中</span>' : ''}
          </td>
          <td class="nowrap"><span class="category-tag">${escapeHtml(p.category)}</span></td>
          <td class="nowrap"><strong>${formatMoney(p.price)}</strong></td>
          <td class="nowrap">${stockBadge}</td>
          <td class="nowrap">
            <span class="${riskClass}-text"><strong>${riskPct}%</strong></span>
            <span class="muted-cell">(${Number(p.risk).toFixed(2)})</span>
          </td>
          <td class="action-cell nowrap">
            <button type="button" class="btn-ghost btn-xs btn-restock-ghost" data-restock-id="${id}">+5 補貨</button>
            <button type="button" class="btn-ghost btn-xs" data-edit-product-id="${id}">編輯</button>
            <button type="button" class="btn-ghost btn-xs btn-danger-ghost" data-delete-product-id="${id}">下架</button>
          </td>
        </tr>
      `;
    })
    .join('');
}

export function openNoteDialog(modalRoot, { nickname, currentNote = '', onSave }) {
  modalRoot.innerHTML = `
    <dialog id="note-dialog" class="app-dialog" aria-labelledby="note-dialog-title">
      <form id="note-form" class="dialog-inner">
        <div class="dialog-header">
          <h2 id="note-dialog-title">編輯警衛備註</h2>
          <p class="dialog-sub">顧客：${escapeHtml(nickname)}</p>
        </div>

        <div class="dialog-body">
          <label class="field-label" for="note-textarea">
            <span>備註內容（留空可清除）</span>
            <span id="note-char-count" class="char-count">0 / 100</span>
          </label>
          <textarea
            id="note-textarea"
            class="field-textarea"
            rows="3"
            maxlength="100"
            placeholder="例如：累犯、監視器死角、已繳交罰款..."
          ></textarea>
        </div>

        <div class="result-actions">
          <button type="button" class="btn btn-secondary" data-action="cancel">取消</button>
          <button type="submit" class="btn btn-primary" data-action="save">儲存備註</button>
        </div>
      </form>
    </dialog>
  `;

  const dialog = modalRoot.querySelector('#note-dialog');
  const form = dialog.querySelector('#note-form');
  const textarea = dialog.querySelector('#note-textarea');
  const countEl = dialog.querySelector('#note-char-count');
  const cancelBtn = dialog.querySelector('[data-action="cancel"]');
  const saveBtn = dialog.querySelector('[data-action="save"]');

  textarea.value = currentNote;
  const syncCount = () => {
    countEl.textContent = `${textarea.value.length} / 100`;
  };
  syncCount();
  textarea.addEventListener('input', syncCount);

  cancelBtn.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    modalRoot.innerHTML = '';
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    saveBtn.disabled = true;
    saveBtn.textContent = '儲存中...';
    try {
      await onSave(textarea.value.trim());
      dialog.close();
    } catch {
      saveBtn.disabled = false;
      saveBtn.textContent = '儲存備註';
    }
  });

  dialog.showModal();
  textarea.focus();
  textarea.setSelectionRange(textarea.value.length, textarea.value.length);
}

export function openConfirmDialog(
  modalRoot,
  { title, message, confirmText = '確認', danger = false, onConfirm }
) {
  modalRoot.innerHTML = `
    <dialog id="confirm-dialog" class="app-dialog" aria-labelledby="confirm-dialog-title">
      <div class="dialog-inner">
        <div class="dialog-header">
          <h2 id="confirm-dialog-title">${escapeHtml(title)}</h2>
        </div>
        <div class="dialog-body">
          <p class="confirm-message">${escapeHtml(message)}</p>
        </div>
        <div class="result-actions">
          <button type="button" class="btn btn-secondary" data-action="cancel">取消</button>
          <button
            type="button"
            class="btn ${danger ? 'btn-danger' : 'btn-primary'}"
            data-action="confirm"
          >${escapeHtml(confirmText)}</button>
        </div>
      </div>
    </dialog>
  `;

  const dialog = modalRoot.querySelector('#confirm-dialog');
  const cancelBtn = dialog.querySelector('[data-action="cancel"]');
  const confirmBtn = dialog.querySelector('[data-action="confirm"]');

  cancelBtn.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    modalRoot.innerHTML = '';
  });

  confirmBtn.addEventListener('click', async () => {
    confirmBtn.disabled = true;
    confirmBtn.textContent = '處理中...';
    try {
      await onConfirm();
      dialog.close();
    } catch {
      confirmBtn.disabled = false;
      confirmBtn.textContent = confirmText;
    }
  });

  dialog.showModal();
}

export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);

  setTimeout(() => {
    el.remove();
  }, 3000);
}
export function renderAuthArea(containerEl, user) {
  if (!containerEl) return;
  if (!user) {
    containerEl.innerHTML = `
      <button type="button" class="btn-ghost" data-auth-open="login">登入</button>
      <button type="button" class="btn btn-primary btn-sm" data-auth-open="register">註冊</button>
    `;
    return;
  }

  const roleLabel = user.role === 'admin' ? '店長' : '顧客';
  const roleCls = user.role === 'admin' ? 'role-admin' : 'role-user';
  containerEl.innerHTML = `
    <span class="user-pill">
      <span class="role-badge ${roleCls}">${roleLabel}</span>
      <strong>${escapeHtml(user.username)}</strong>
    </span>
    <button type="button" class="btn-ghost" data-auth-logout>登出</button>
  `;
}

export function openAuthDialog(modalRoot, { initialMode = 'login', onSubmit }) {
  let mode = initialMode === 'register' ? 'register' : 'login';

  modalRoot.innerHTML = `
    <dialog id="auth-dialog" class="app-dialog" aria-labelledby="auth-dialog-title">
      <form id="auth-form" class="dialog-inner">
        <div class="dialog-header">
          <h2 id="auth-dialog-title">登入帳號</h2>
          <div class="auth-tabs" role="tablist">
            <button type="button" class="auth-tab" data-mode="login">登入</button>
            <button type="button" class="auth-tab" data-mode="register">註冊新帳號</button>
          </div>
        </div>

        <div class="dialog-body">
          <div class="form-field">
            <label class="field-label" for="auth-username">
              <span>帳號（將顯示於通緝榜）</span>
              <span class="field-hint">2–20 字</span>
            </label>
            <input
              id="auth-username"
              type="text"
              class="form-input"
              required
              minlength="2"
              maxlength="20"
              autocomplete="username"
              placeholder="請輸入帳號"
            />
          </div>

          <div class="form-field">
            <label class="field-label" for="auth-password">
              <span>密碼</span>
              <span class="field-hint">至少 6 字</span>
            </label>
            <input
              id="auth-password"
              type="password"
              class="form-input"
              required
              minlength="6"
              maxlength="50"
              autocomplete="current-password"
              placeholder="請輸入密碼"
            />
          </div>

          <p id="auth-error" class="form-error hidden" role="alert"></p>
          <p id="auth-demo-hint" class="auth-demo-hint">
            展示測試帳號：店長 <code>admin / admin123</code>｜顧客 <code>demo / user123</code>
          </p>
        </div>

        <div class="result-actions">
          <button type="button" class="btn btn-secondary" data-action="cancel">取消</button>
          <button type="submit" id="auth-submit-btn" class="btn btn-primary">登入</button>
        </div>
      </form>
    </dialog>
  `;

  const dialog = modalRoot.querySelector('#auth-dialog');
  const form = dialog.querySelector('#auth-form');
  const titleEl = dialog.querySelector('#auth-dialog-title');
  const tabBtns = dialog.querySelectorAll('.auth-tab');
  const usernameInput = dialog.querySelector('#auth-username');
  const passwordInput = dialog.querySelector('#auth-password');
  const errorEl = dialog.querySelector('#auth-error');
  const hintEl = dialog.querySelector('#auth-demo-hint');
  const cancelBtn = dialog.querySelector('[data-action="cancel"]');
  const submitBtn = dialog.querySelector('#auth-submit-btn');

  const syncMode = () => {
    const isLogin = mode === 'login';
    titleEl.textContent = isLogin ? '登入帳號' : '註冊新帳號';
    submitBtn.textContent = isLogin ? '登入' : '註冊並登入';
    passwordInput.autocomplete = isLogin ? 'current-password' : 'new-password';
    hintEl.classList.toggle('hidden', !isLogin);
    errorEl.classList.add('hidden');
    tabBtns.forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  };

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.mode;
      syncMode();
    });
  });

  cancelBtn.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    modalRoot.innerHTML = '';
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorEl.classList.add('hidden');
    submitBtn.disabled = true;
    submitBtn.textContent = mode === 'login' ? '登入中...' : '註冊中...';

    try {
      await onSubmit(mode, {
        username: usernameInput.value.trim(),
        password: passwordInput.value,
      });
      dialog.close();
    } catch (err) {
      errorEl.textContent = err.message;
      errorEl.classList.remove('hidden');
      submitBtn.disabled = false;
      submitBtn.textContent = mode === 'login' ? '登入' : '註冊並登入';
    }
  });

  syncMode();
  dialog.showModal();
  usernameInput.focus();
}