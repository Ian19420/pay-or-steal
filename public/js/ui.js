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

  // 點擊遮罩背景關閉
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });

  dialog.addEventListener('close', () => {
    modalRoot.innerHTML = '';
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