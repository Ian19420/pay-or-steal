# Pay or Steal｜良心商店模擬器

一個結合「標準電商 CRUD」與「後端機率結算」的全端網頁應用程式。顧客在結帳時可選擇 **老實付錢 (`PAY`)** 或 **直接偷走 (`STEAL`)**；所有金額、被抓機率與庫存扣減皆由後端統一計算並寫入 MongoDB，同時透過 Aggregation Pipeline 即時彙整通緝榜。

## 功能特色

- **商店與購物車**：支援關鍵字防抖搜尋、分類篩選、價格／風險排序、庫存上限防呆，以及購物車與顧客暱稱的 `localStorage` 持久化。
- **PAY / STEAL 結算**：
  - `PAY`：扣除庫存，寫入交易紀錄。
  - `STOLEN`：扣除庫存，實付 `$0`，計入商店累計損失。
  - `CAUGHT`：警衛沒收**不扣庫存**，處以商品小計 `1.5` 倍罰款。
  - 被抓率公式（上限 `90%`）：`min(0.90, max(risk) + 0.05 * (totalQty - 1))`。
  - 結帳彈窗使用原生 `<dialog>`，可展開檢視後端原始 JSON 回應。
- **通緝榜與交易紀錄**：透過 MongoDB `$group` Aggregation 即時統計最狂大盜、最倒楣慣犯與商店總損失；支援排序切換、暱稱搜尋、狀態篩選、編輯警衛備註（`PATCH`）與銷案刪除（`DELETE`）。
- **店長後台管理**：支援商品新增、編輯、一鍵 `+5` 補貨與下架確認；表單具備 HTML5 驗證與後端型別檢查，且歷史紀錄保留商品名稱與價格快照，不受後續改價或下架影響。
- **防超賣與安全性**：使用原子條件更新（`stock: { $gte: qty }`）搭配失敗補償回補（Compensating Rollback）；前端渲染一律經過 `escapeHtml` 防止 XSS。
- **響應式設計 (RWD)**：桌機版為雙欄排版搭配固定側欄購物車，手機版自動轉為單欄與底部浮動購物車抽屜。

## 技術棧

- **前端**：HTML5（語意化標籤、表單驗證、`<dialog>`、`<datalist>`）、CSS3（Flexbox、Grid、CSS Variables、Media Queries）、Vanilla JavaScript（ES Modules、`fetch`、`async/await`、事件委派）
- **後端**：Node.js、Express.js（含 `express.static` 託管前端）
- **資料庫**：MongoDB（官方 `mongodb` 原生驅動）
- **版本控制**：Git / GitHub Feature Branch + Pull Request 流程

## 快速啟動

1. 安裝相依套件：
   ```bash
   npm install