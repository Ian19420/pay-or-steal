import { fetchProducts } from './api.js';
import { Cart } from './cart.js';
import {
  renderCategoryOptions,
  renderProducts,
  renderCart,
  showToast,
} from './ui.js';

const NICKNAME_KEY = 'payorsteal_nickname';
const cart = new Cart();
const productMap = new Map();
const knownCategories = new Set(['食品', '飲料', '日用', '3C']);

let visibleProducts = [];
const filters = { category: 'ALL', q: '', sort: '' };
let searchTimer = null;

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
  cart: {
    itemsEl: document.getElementById('cart-items'),
    countEl: document.getElementById('cart-count-text'),
    badgeEl: document.getElementById('cart-badge'),
    subtotalEl: document.getElementById('cart-subtotal'),
    clearBtn: document.getElementById('clear-cart-btn'),
    payBtn: document.getElementById('btn-pay'),
    stealBtn: document.getElementById('btn-steal'),
  },
};

function renderStoreView() {
  const summary = cart.getSummary(productMap);
  renderProducts(els.productGrid, els.productCount, visibleProducts, cart.getQtyMap());
  renderCart(els.cart, summary);
}

async function loadProducts({ fullSync = false } = {}) {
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
      if (cart.syncWithProducts(productMap)) {
        showToast('部分購物車商品因庫存變動已自動調整', 'info');
      }
      visibleProducts = list;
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

function switchTab(tabName) {
  els.tabBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  Object.entries(els.views).forEach(([key, section]) => {
    section.classList.toggle('active', key === tabName);
  });
}

function bindEvents() {
  //暱稱持久化
  els.nicknameInput.value = localStorage.getItem(NICKNAME_KEY) || '';
  els.nicknameInput.addEventListener('input', (e) => {
    localStorage.setItem(NICKNAME_KEY, e.target.value.trim().slice(0, 20));
  });

  //分頁切換
  els.tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  //搜尋、分類、排序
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

  //商品卡：加入購物車
  els.productGrid.addEventListener('click', (e) => {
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

  //購物車：加減數量
  els.cart.itemsEl.addEventListener('click', (e) => {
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
    cart.clear();
    renderStoreView();
    showToast('已清空購物車');
  });

  // 結帳按鈕（PR #2 接上 POST /api/checkout）
  const pendingCheckout = () => showToast('結帳 API 將於 PR #2 串接', 'info');
  els.cart.payBtn.addEventListener('click', pendingCheckout);
  els.cart.stealBtn.addEventListener('click', pendingCheckout);
}

bindEvents();
loadProducts({ fullSync: true });