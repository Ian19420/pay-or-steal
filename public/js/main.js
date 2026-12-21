import {
  getToken,
  setToken,
  register,
  login,
  fetchMe,
  fetchProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  submitCheckout,
  fetchLeaderboard,
  fetchLogs,
  updateLogNote,
  deleteLog,
} from './api.js';
import { Cart } from './cart.js';
import {
  renderCategoryOptions,
  renderCategoryDatalist,
  renderProducts,
  renderCart,
  renderMobileCartBar,
  renderCatchRate,
  openCheckoutResultModal,
  renderLeaderboard,
  renderLogs,
  renderAdminProducts,
  openNoteDialog,
  openConfirmDialog,
  renderAuthArea,
  openAuthDialog,
  showToast,
} from './ui.js';

const DEFAULT_CATEGORIES = ['食品', '飲料', '日用', '3C'];

const cart = new Cart();
const productMap = new Map();
const logMap = new Map();
const knownCategories = new Set(DEFAULT_CATEGORIES);

let currentUser = null;
let currentLogs = [];
const isAdmin = () => Boolean(currentUser && currentUser.role === 'admin');

let allProducts = [];
let visibleProducts = [];
const filters = { category: 'ALL', q: '', sort: '' };
let searchTimer = null;
let isSubmitting = false;

let boardSort = 'stolen';
const logFilters = { outcome: 'ALL', q: '' };
let logSearchTimer = null;

let editingProductId = null;
let isAdminSubmitting = false;

const els = {
  authArea: document.getElementById('auth-area'),
  adminTabBtn: document.getElementById('tab-admin-btn'),
  tabBtns: document.querySelectorAll('.tab-btn'),
  views: {
    store: document.getElementById('view-store'),
    leaderboard: document.getElementById('view-leaderboard'),
    admin: document.getElementById('view-admin'),
  },
  searchInput: document.getElementById('search-input'),
  categorySelect: document.getElementById('category-select'),
  sortSelect: document.getElementById('sort-select'),
  productCount: document.getElementById('product-count'),
  productGrid: document.getElementById('product-grid'),
  modalRoot: document.getElementById('modal-root'),
  cart: {
    panelEl: document.getElementById('cart-panel'),
    backdropEl: document.getElementById('cart-backdrop'),
    openBtn: document.getElementById('open-cart-btn'),
    closeBtn: document.getElementById('close-cart-btn'),
    mobileCountEl: document.getElementById('mobile-cart-count'),
    mobileSubtotalEl: document.getElementById('mobile-cart-subtotal'),
    itemsEl: document.getElementById('cart-items'),
    countEl: document.getElementById('cart-count-text'),
    badgeEl: document.getElementById('cart-badge'),
    subtotalEl: document.getElementById('cart-subtotal'),
    catchRateSlot: document.getElementById('catch-rate-slot'),
    clearBtn: document.getElementById('clear-cart-btn'),
    payBtn: document.getElementById('btn-pay'),
    stealBtn: document.getElementById('btn-steal'),
  },
  board: {
    topThiefEl: document.getElementById('stat-top-thief'),
    topThiefSubEl: document.getElementById('stat-top-thief-sub'),
    unluckiestEl: document.getElementById('stat-unluckiest'),
    unluckiestSubEl: document.getElementById('stat-unluckiest-sub'),
    totalLossEl: document.getElementById('stat-total-loss'),
    totalLossSubEl: document.getElementById('stat-total-loss-sub'),
    tbodyEl: document.getElementById('leaderboard-tbody'),
    sortBtns: document.querySelectorAll('[data-board-sort]'),
    refreshBtn: document.getElementById('btn-refresh-board'),
  },
  logs: {
    searchInput: document.getElementById('log-search-input'),
    outcomeSelect: document.getElementById('log-outcome-select'),
    countEl: document.getElementById('log-count'),
    tbodyEl: document.getElementById('logs-tbody'),
  },
  admin: {
    form: document.getElementById('admin-product-form'),
    formTitle: document.getElementById('admin-form-title'),
    formError: document.getElementById('admin-form-error'),
    cancelEditBtn: document.getElementById('admin-cancel-edit'),
    resetBtn: document.getElementById('admin-reset-btn'),
    submitBtn: document.getElementById('admin-submit-btn'),
    nameInput: document.getElementById('prod-name'),
    categoryInput: document.getElementById('prod-category'),
    categoryDatalist: document.getElementById('category-datalist'),
    priceInput: document.getElementById('prod-price'),
    stockInput: document.getElementById('prod-stock'),
    riskInput: document.getElementById('prod-risk'),
    riskPreview: document.getElementById('prod-risk-preview'),
    imageInput: document.getElementById('prod-image'),
    emojiPicker: document.getElementById('emoji-picker'),
    countEl: document.getElementById('admin-product-count'),
    refreshBtn: document.getElementById('btn-refresh-admin'),
    tbodyEl: document.getElementById('admin-tbody'),
  },
};

function setCartDrawerOpen(open) {
  els.cart.panelEl.classList.toggle('open', open);
  els.cart.backdropEl.classList.toggle('open', open);
  document.body.classList.toggle('drawer-open', open);
}

function applyAuthUI() {
  renderAuthArea(els.authArea, currentUser);
  els.adminTabBtn.classList.toggle('hidden', !isAdmin());

  if (!isAdmin() && els.views.admin.classList.contains('active')) {
    switchTab('store');
  }
  if (currentLogs.length > 0 || els.views.leaderboard.classList.contains('active')) {
    renderLogs(els.logs.tbodyEl, els.logs.countEl, currentLogs, isAdmin());
  }
}

function openAuth(initialMode = 'login') {
  openAuthDialog(els.modalRoot, {
    initialMode,
    onSubmit: async (mode, credentials) => {
      const data = mode === 'register' ? await register(credentials) : await login(credentials);
      setToken(data.token);
      currentUser = data.user;
      applyAuthUI();
      showToast(
        `${mode === 'register' ? '註冊成功' : '歡迎回來'}，${currentUser.username}！`,
        'success'
      );
    },
  });
}

function handleLogout() {
  setToken('');
  currentUser = null;
  resetAdminForm();
  applyAuthUI();
  showToast('已登出帳號');
}

async function initAuth() {
  if (getToken()) {
    try {
      const data = await fetchMe();
      currentUser = data.user;
    } catch {
      setToken('');
      currentUser = null;
    }
  }
  applyAuthUI();
}

function renderStoreView() {
  const summary = cart.getSummary(productMap);
  renderProducts(els.productGrid, els.productCount, visibleProducts, cart.getQtyMap());
  renderCart(els.cart, summary);
  renderMobileCartBar(
    { countEl: els.cart.mobileCountEl, subtotalEl: els.cart.mobileSubtotalEl },
    summary
  );
  renderCatchRate(els.cart.catchRateSlot, summary);

  if (isSubmitting) {
    els.cart.clearBtn.disabled = true;
    els.cart.payBtn.disabled = true;
    els.cart.stealBtn.disabled = true;
  }
}

function renderAdminView() {
  renderAdminProducts(els.admin.tbodyEl, els.admin.countEl, allProducts, editingProductId);
}

function setAdminFormError(message = '') {
  if (!message) {
    els.admin.formError.textContent = '';
    els.admin.formError.classList.add('hidden');
  } else {
    els.admin.formError.textContent = message;
    els.admin.formError.classList.remove('hidden');
  }
}

function syncRiskPreview() {
  const val = Number(els.admin.riskInput.value);
  if (Number.isFinite(val) && val >= 0.1 && val <= 0.9) {
    els.admin.riskPreview.textContent = `目前：${Math.round(val * 100)}%`;
  } else {
    els.admin.riskPreview.textContent = '範圍 0.1–0.9';
  }
}

function resetAdminForm() {
  editingProductId = null;
  els.admin.form.reset();
  els.admin.riskInput.value = '0.3';
  els.admin.imageInput.value = '📦';
  els.admin.formTitle.textContent = '新增商品';
  els.admin.submitBtn.textContent = '上架商品';
  els.admin.cancelEditBtn.classList.add('hidden');
  setAdminFormError('');
  syncRiskPreview();
  renderAdminView();
}

function startEditProduct(product) {
  editingProductId = product._id;
  els.admin.nameInput.value = product.name;
  els.admin.categoryInput.value = product.category;
  els.admin.priceInput.value = String(product.price);
  els.admin.stockInput.value = String(product.stock);
  els.admin.riskInput.value = String(product.risk);
  els.admin.imageInput.value = product.image || '📦';
  els.admin.formTitle.textContent = `編輯商品：${product.name}`;
  els.admin.submitBtn.textContent = '儲存變更';
  els.admin.cancelEditBtn.classList.remove('hidden');
  setAdminFormError('');
  syncRiskPreview();
  renderAdminView();
  els.admin.form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  els.admin.nameInput.focus();
}

async function loadProducts({ fullSync = false, silentSync = false } = {}) {
  try {
    const query = fullSync ? {} : filters;
    const list = await fetchProducts(query);

    if (fullSync) {
      allProducts = list;
      productMap.clear();
      knownCategories.clear();
      for (const c of DEFAULT_CATEGORIES) knownCategories.add(c);
      for (const p of list) {
        productMap.set(p._id, p);
        knownCategories.add(p.category);
      }

      if (filters.category !== 'ALL' && !knownCategories.has(filters.category)) {
        filters.category = 'ALL';
      }

      const categoryList = [...knownCategories];
      renderCategoryOptions(els.categorySelect, categoryList, filters.category);
      renderCategoryDatalist(els.admin.categoryDatalist, categoryList);

      const adjusted = cart.syncWithProducts(productMap);
      if (adjusted && !silentSync) {
        showToast('部分購物車商品因庫存變動已自動調整', 'info');
      }

      const hasFilter =
        filters.category !== 'ALL' || filters.q.trim() !== '' || filters.sort !== '';
      visibleProducts = hasFilter ? await fetchProducts(filters) : list;
      renderAdminView();
    } else {
      for (const p of list) {
        productMap.set(p._id, p);
        knownCategories.add(p.category);
      }
      visibleProducts = list;
    }

    renderStoreView();
  } catch (err) {
    els.productCount.textContent = '載入失敗';
    showToast(err.message, 'error');
  }
}

async function loadLeaderboard() {
  try {
    const data = await fetchLeaderboard(boardSort);
    renderLeaderboard(els.board, data, boardSort);
  } catch (err) {
    els.board.tbodyEl.innerHTML =
      '<tr><td colspan="7" class="empty-cell">通緝榜載入失敗</td></tr>';
    showToast(err.message, 'error');
  }
}

async function loadLogs() {
  try {
    const list = await fetchLogs(logFilters);
    currentLogs = list;
    logMap.clear();
    for (const log of list) {
      logMap.set(log._id, log);
    }
    renderLogs(els.logs.tbodyEl, els.logs.countEl, list, isAdmin());
  } catch (err) {
    els.logs.countEl.textContent = '載入失敗';
    els.logs.tbodyEl.innerHTML =
      '<tr><td colspan="7" class="empty-cell">紀錄載入失敗</td></tr>';
    showToast(err.message, 'error');
  }
}

function loadLeaderboardPage() {
  return Promise.all([loadLeaderboard(), loadLogs()]);
}

async function handleCheckout(action) {
  if (isSubmitting || cart.items.length === 0) return;

  if (!currentUser) {
    showToast('請先登入或註冊後再結帳', 'info');
    openAuth('login');
    return;
  }

  isSubmitting = true;
  els.cart.clearBtn.disabled = true;
  els.cart.payBtn.disabled = true;
  els.cart.stealBtn.disabled = true;
  els.cart.payBtn.textContent = action === 'PAY' ? '結帳中...' : '老實付錢';
  els.cart.stealBtn.textContent = action === 'STEAL' ? '判定中...' : '直接偷走';

  try {
    const items = cart.items.map((i) => ({ productId: i.productId, qty: i.qty }));
    const result = await submitCheckout({ action, items });

    cart.clear();
    setCartDrawerOpen(false);
    await loadProducts({ fullSync: true, silentSync: true });

    openCheckoutResultModal(els.modalRoot, result, {
      onViewLeaderboard: () => switchTab('leaderboard'),
    });
  } catch (err) {
    showToast(err.message, 'error');
    if (err.status === 401) {
      setToken('');
      currentUser = null;
      applyAuthUI();
    } else if (err.status === 409 || err.status === 404) {
      await loadProducts({ fullSync: true, silentSync: true });
    }
  } finally {
    isSubmitting = false;
    els.cart.payBtn.textContent = '老實付錢';
    els.cart.stealBtn.textContent = '直接偷走';
    renderStoreView();
  }
}

async function handleAdminFormSubmit(e) {
  e.preventDefault();
  if (isAdminSubmitting || !isAdmin()) return;

  setAdminFormError('');

  const name = els.admin.nameInput.value.trim();
  const category = els.admin.categoryInput.value.trim();
  const price = Number(els.admin.priceInput.value);
  const stock = Number(els.admin.stockInput.value);
  const risk = Number(els.admin.riskInput.value);
  const image = els.admin.imageInput.value.trim() || '📦';

  if (!name || name.length > 40) {
    return setAdminFormError('商品名稱為必填（最多 40 字）。');
  }
  if (!category || category.length > 20) {
    return setAdminFormError('商品分類為必填（最多 20 字）。');
  }
  if (!Number.isFinite(price) || price <= 0) {
    return setAdminFormError('單價必須是大於 0 的數字。');
  }
  if (!Number.isInteger(stock) || stock < 0) {
    return setAdminFormError('庫存必須是大於等於 0 的整數。');
  }
  if (!Number.isFinite(risk) || risk < 0.1 || risk > 0.9) {
    return setAdminFormError('防盜風險必須介於 0.1 到 0.9 之間。');
  }

  const payload = {
    name,
    category,
    price: Math.round(price),
    stock,
    risk: Number(risk.toFixed(2)),
    image: image.slice(0, 8),
  };

  isAdminSubmitting = true;
  els.admin.submitBtn.disabled = true;
  const isEdit = Boolean(editingProductId);
  els.admin.submitBtn.textContent = isEdit ? '儲存中...' : '上架中...';

  try {
    if (isEdit) {
      await updateProduct(editingProductId, payload);
      showToast(`已更新「${payload.name}」`, 'success');
    } else {
      await createProduct(payload);
      showToast(`已上架「${payload.name}」`, 'success');
    }

    resetAdminForm();
    await loadProducts({ fullSync: true, silentSync: true });
  } catch (err) {
    setAdminFormError(err.message);
    showToast(err.message, 'error');
    if (err.status === 401) {
      setToken('');
      currentUser = null;
      applyAuthUI();
    }
  } finally {
    isAdminSubmitting = false;
    els.admin.submitBtn.disabled = false;
    els.admin.submitBtn.textContent = editingProductId ? '儲存變更' : '上架商品';
  }
}

function switchTab(tabName) {
  if (tabName === 'admin' && !isAdmin()) {
    showToast('此頁面僅限店長（admin）存取', 'error');
    return;
  }

  setCartDrawerOpen(false);
  els.tabBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  Object.entries(els.views).forEach(([key, section]) => {
    section.classList.toggle('active', key === tabName);
  });

  if (tabName === 'leaderboard') {
    loadLeaderboardPage();
  } else if (tabName === 'admin') {
    loadProducts({ fullSync: true, silentSync: true });
  }
}

function bindEvents() {
  // 登入 / 註冊 / 登出
  els.authArea.addEventListener('click', (e) => {
    const openBtn = e.target.closest('[data-auth-open]');
    const logoutBtn = e.target.closest('[data-auth-logout]');
    if (openBtn) {
      openAuth(openBtn.dataset.authOpen);
    } else if (logoutBtn) {
      handleLogout();
    }
  });

  // 分頁切換
  els.tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // 手機版購物車抽屜
  els.cart.openBtn.addEventListener('click', () => setCartDrawerOpen(true));
  els.cart.closeBtn.addEventListener('click', () => setCartDrawerOpen(false));
  els.cart.backdropEl.addEventListener('click', () => setCartDrawerOpen(false));
  document.addEventListener('keydown', (e) => {
    if (
      e.key === 'Escape' &&
      els.cart.panelEl.classList.contains('open') &&
      !els.modalRoot.querySelector('dialog[open]')
    ) {
      setCartDrawerOpen(false);
    }
  });

  // 商店：搜尋、分類、排序
  els.searchInput.addEventListener('input', (e) => {
    filters.q = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadProducts(), 250);
  });

  els.categorySelect.addEventListener('change', (e) => {
    filters.category = e.target.value;
    loadProducts();
  });

  els.sortSelect.addEventListener('change', (e) => {
    filters.sort = e.target.value;
    loadProducts();
  });

  // 商品卡：加入購物車（事件委派）
  els.productGrid.addEventListener('click', (e) => {
    if (isSubmitting) return;
    const btn = e.target.closest('[data-add-id]');
    if (!btn) return;
    const product = productMap.get(btn.dataset.addId);
    if (!product) return;

    const result = cart.add(product);
    if (!result.ok) {
      showToast(result.reason, 'error');
      return;
    }
    renderStoreView();
  });

  // 購物車：加減數量
  els.cart.itemsEl.addEventListener('click', (e) => {
    if (isSubmitting) return;
    const decBtn = e.target.closest('[data-dec-id]');
    const incBtn = e.target.closest('[data-inc-id]');
    if (decBtn) {
      const id = decBtn.dataset.decId;
      const product = productMap.get(id);
      cart.changeQty(id, -1, product ? product.stock : 0);
      renderStoreView();
    } else if (incBtn) {
      const id = incBtn.dataset.incId;
      const product = productMap.get(id);
      if (product) {
        cart.changeQty(id, 1, product.stock);
        renderStoreView();
      }
    }
  });

  els.cart.clearBtn.addEventListener('click', () => {
    if (isSubmitting) return;
    cart.clear();
    renderStoreView();
    showToast('已清空購物車');
  });

  // 結帳：老實付錢 / 直接偷走
  els.cart.payBtn.addEventListener('click', () => handleCheckout('PAY'));
  els.cart.stealBtn.addEventListener('click', () => handleCheckout('STEAL'));

  // 通緝榜：排序切換與重新整理
  els.board.sortBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextSort = btn.dataset.boardSort;
      if (nextSort === boardSort) return;
      boardSort = nextSort;
      els.board.sortBtns.forEach((b) =>
        b.classList.toggle('active', b.dataset.boardSort === boardSort)
      );
      loadLeaderboard();
    });
  });

  els.board.refreshBtn.addEventListener('click', async () => {
    await loadLeaderboardPage();
    showToast('已更新通緝榜與紀錄');
  });

  // 紀錄：搜尋與狀態篩選
  els.logs.searchInput.addEventListener('input', (e) => {
    logFilters.q = e.target.value;
    clearTimeout(logSearchTimer);
    logSearchTimer = setTimeout(() => loadLogs(), 250);
  });

  els.logs.outcomeSelect.addEventListener('change', (e) => {
    logFilters.outcome = e.target.value;
    loadLogs();
  });

  // 紀錄表格：編輯備註與銷案（事件委派）
  els.logs.tbodyEl.addEventListener('click', (e) => {
    if (!isAdmin()) return;
    const editBtn = e.target.closest('[data-edit-note-id]');
    const deleteBtn = e.target.closest('[data-delete-log-id]');

    if (editBtn) {
      const log = logMap.get(editBtn.dataset.editNoteId);
      if (!log) return;

      openNoteDialog(els.modalRoot, {
        nickname: log.nickname,
        currentNote: log.note || '',
        onSave: async (note) => {
          try {
            await updateLogNote(log._id, note);
            showToast('已更新警衛備註', 'success');
            await loadLogs();
          } catch (err) {
            showToast(err.message, 'error');
            if (err.status === 401) {
              setToken('');
              currentUser = null;
              applyAuthUI();
            }
            throw err;
          }
        },
      });
    } else if (deleteBtn) {
      const log = logMap.get(deleteBtn.dataset.deleteLogId);
      if (!log) return;

      openConfirmDialog(els.modalRoot, {
        title: '確認銷案（刪除紀錄）',
        message: `確定要刪除「${log.nickname}」的這筆 ${log.outcome} 紀錄嗎？刪除後通緝榜統計也會同步更新，且無法復原。`,
        confirmText: '確認銷案',
        danger: true,
        onConfirm: async () => {
          try {
            await deleteLog(log._id);
            showToast('已成功銷案並更新統計', 'success');
            await loadLeaderboardPage();
          } catch (err) {
            showToast(err.message, 'error');
            if (err.status === 401) {
              setToken('');
              currentUser = null;
              applyAuthUI();
            }
            throw err;
          }
        },
      });
    }
  });

  // 店長後台：表單與 Emoji 快選
  els.admin.form.addEventListener('submit', handleAdminFormSubmit);
  els.admin.riskInput.addEventListener('input', syncRiskPreview);
  els.admin.cancelEditBtn.addEventListener('click', resetAdminForm);
  els.admin.resetBtn.addEventListener('click', resetAdminForm);

  els.admin.emojiPicker.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-emoji]');
    if (!btn) return;
    els.admin.imageInput.value = btn.dataset.emoji;
  });

  els.admin.refreshBtn.addEventListener('click', async () => {
    await loadProducts({ fullSync: true, silentSync: true });
    showToast('已重新載入商品清單');
  });

  // 店長後台：補貨、編輯、下架（事件委派）
  els.admin.tbodyEl.addEventListener('click', async (e) => {
    if (!isAdmin()) return;
    const restockBtn = e.target.closest('[data-restock-id]');
    const editBtn = e.target.closest('[data-edit-product-id]');
    const deleteBtn = e.target.closest('[data-delete-product-id]');

    if (restockBtn) {
      const id = restockBtn.dataset.restockId;
      const product = productMap.get(id);
      if (!product) return;

      restockBtn.disabled = true;
      try {
        const updated = await updateProduct(id, { restock: 5 });
        showToast(`「${product.name}」已補貨 +5（目前 ${updated.stock} 件）`, 'success');
        if (editingProductId === id) {
          els.admin.stockInput.value = String(updated.stock);
        }
        await loadProducts({ fullSync: true, silentSync: true });
      } catch (err) {
        showToast(err.message, 'error');
        if (err.status === 401) {
          setToken('');
          currentUser = null;
          applyAuthUI();
        }
        restockBtn.disabled = false;
      }
    } else if (editBtn) {
      const product = productMap.get(editBtn.dataset.editProductId);
      if (product) startEditProduct(product);
    } else if (deleteBtn) {
      const product = productMap.get(deleteBtn.dataset.deleteProductId);
      if (!product) return;

      openConfirmDialog(els.modalRoot, {
        title: '確認下架商品',
        message: `確定要下架「${product.name}」嗎？此操作不會影響過去已寫入的交易歷史紀錄（快照已保留），但無法復原。`,
        confirmText: '確認下架',
        danger: true,
        onConfirm: async () => {
          try {
            await deleteProduct(product._id);
            showToast(`已下架「${product.name}」`, 'success');
            if (editingProductId === product._id) {
              resetAdminForm();
            }
            await loadProducts({ fullSync: true, silentSync: true });
          } catch (err) {
            showToast(err.message, 'error');
            if (err.status === 401) {
              setToken('');
              currentUser = null;
              applyAuthUI();
            }
            throw err;
          }
        },
      });
    }
  });
}

bindEvents();
syncRiskPreview();
initAuth();
loadProducts({ fullSync: true });