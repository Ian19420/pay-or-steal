import {
  fetchProducts,
  submitCheckout,
  fetchLeaderboard,
  fetchLogs,
  updateLogNote,
  deleteLog,
} from './api.js';
import { Cart } from './cart.js';
import {
  renderCategoryOptions,
  renderProducts,
  renderCart,
  renderCatchRate,
  openCheckoutResultModal,
  renderLeaderboard,
  renderLogs,
  openNoteDialog,
  openConfirmDialog,
  showToast,
} from './ui.js';

const NICKNAME_KEY = 'payorsteal_nickname';
const cart = new Cart();
const productMap = new Map();
const logMap = new Map();
const knownCategories = new Set(['食品', '飲料', '日用', '3C']);

let visibleProducts = [];
const filters = { category: 'ALL', q: '', sort: '' };
let searchTimer = null;
let isSubmitting = false;

let boardSort = 'stolen';
const logFilters = { outcome: 'ALL', q: '' };
let logSearchTimer = null;

const els = {
  nicknameInput: document.getElementById('nickname-input'),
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
};

function renderStoreView() {
  const summary = cart.getSummary(productMap);
  renderProducts(els.productGrid, els.productCount, visibleProducts, cart.getQtyMap());
  renderCart(els.cart, summary);
  renderCatchRate(els.cart.catchRateSlot, summary);

  if (isSubmitting) {
    els.cart.clearBtn.disabled = true;
    els.cart.payBtn.disabled = true;
    els.cart.stealBtn.disabled = true;
  }
}

async function loadProducts({ fullSync = false, silentSync = false } = {}) {
  try {
    const query = fullSync ? {} : filters;
    const list = await fetchProducts(query);

    if (fullSync) {
      productMap.clear();
      for (const p of list) {
        productMap.set(p._id, p);
        knownCategories.add(p.category);
      }
      renderCategoryOptions(els.categorySelect, [...knownCategories], filters.category);

      const adjusted = cart.syncWithProducts(productMap);
      if (adjusted && !silentSync) {
        showToast('部分購物車商品因庫存變動已自動調整', 'info');
      }

      const hasFilter =
        filters.category !== 'ALL' || filters.q.trim() !== '' || filters.sort !== '';
      visibleProducts = hasFilter ? await fetchProducts(filters) : list;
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
    logMap.clear();
    for (const log of list) {
      logMap.set(log._id, log);
    }
    renderLogs(els.logs.tbodyEl, els.logs.countEl, list);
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

  isSubmitting = true;
  els.cart.clearBtn.disabled = true;
  els.cart.payBtn.disabled = true;
  els.cart.stealBtn.disabled = true;
  els.cart.payBtn.textContent = action === 'PAY' ? '結帳中...' : '老實付錢';
  els.cart.stealBtn.textContent = action === 'STEAL' ? '判定中...' : '直接偷走';

  try {
    const nickname = els.nicknameInput.value.trim().slice(0, 20) || '匿名顧客';
    const items = cart.items.map((i) => ({ productId: i.productId, qty: i.qty }));

    const result = await submitCheckout({ nickname, action, items });

    cart.clear();
    await loadProducts({ fullSync: true, silentSync: true });

    openCheckoutResultModal(els.modalRoot, result, {
      onViewLeaderboard: () => switchTab('leaderboard'),
    });
  } catch (err) {
    showToast(err.message, 'error');
    if (err.status === 409 || err.status === 404) {
      await loadProducts({ fullSync: true, silentSync: true });
    }
  } finally {
    isSubmitting = false;
    els.cart.payBtn.textContent = '老實付錢';
    els.cart.stealBtn.textContent = '直接偷走';
    renderStoreView();
  }
}

function switchTab(tabName) {
  els.tabBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  Object.entries(els.views).forEach(([key, section]) => {
    section.classList.toggle('active', key === tabName);
  });

  if (tabName === 'leaderboard') {
    loadLeaderboardPage();
  }
}

function bindEvents() {
  // 暱稱持久化
  els.nicknameInput.value = localStorage.getItem(NICKNAME_KEY) || '';
  els.nicknameInput.addEventListener('input', (e) => {
    localStorage.setItem(NICKNAME_KEY, e.target.value.trim().slice(0, 20));
  });

  // 分頁切換
  els.tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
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
            throw err;
          }
        },
      });
    }
  });
}

bindEvents();
loadProducts({ fullSync: true });
