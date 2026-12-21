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

export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);

  setTimeout(() => {
    el.remove();
  }, 2600);
}