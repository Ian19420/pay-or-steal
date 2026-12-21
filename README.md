# Pay or Steal｜良心商店互動式全端系統

一個以「自助良心商店」為主題的互動式全端 Web 應用程式。使用者可瀏覽商品、篩選排序並加入購物車，結帳時選擇 **「老實付錢（PAY）」** 或 **「直接偷走（STEAL）」**——後端會依據商品風險值與總件數即時計算被捕機率、執行原子庫存扣減，並將結果同步寫入通緝榜與交易案底紀錄；管理者（店長）則可透過後台進行商品 CRUD、一鍵補貨與紀錄備註／銷案。

* **線上部署網址（Render）：** [https://pay-or-steal.onrender.com](https://pay-or-steal.onrender.com)
* **健康檢查端點：** [https://pay-or-steal.onrender.com/api/health](https://pay-or-steal.onrender.com/api/health)

> **提示：** 本專案使用 Render 免費方案，服務閒置 15 分鐘以上會自動休眠，首次開啟或重新喚醒約需 **30–50 秒**冷啟動時間。

### 評分與展示用測試帳號

| 角色 | 帳號（username） | 密碼（password） | 權限範圍 |
| :--- | :--- | :--- | :--- |
| **店長（Admin）** | `admin` | `admin123` | 全部功能（含店長後台商品管理、紀錄備註與銷案） |
| **一般顧客（User）** | `demo` | `user123` | 瀏覽、結帳（`PAY` / `STEAL`）、查看通緝榜 |

*(亦可直接於頁面右上角點擊「註冊」建立新帳號，註冊帳號預設一律為 `user` 角色。)*

---

## 核心功能與技術特色

* **前端（Frontend）**
  * **4 個核心功能視圖（SPA）：** 商店主頁、通緝榜與案底紀錄、店長管理後台、登入／註冊彈窗。
  * **AJAX 非同步更新：** 使用原生 `fetch` 與 ES Modules（`api.js`、`cart.js`、`ui.js`、`main.js`）串接 API，操作不需重新載入頁面。
  * **表單驗證與 RWD：** 具備前端輸入欄位驗證與錯誤提示，並針對行動裝置提供滑出式購物車抽屜（Drawer）。
* **後端（Backend）**
  * **完整 RESTful API：** 涵蓋 `GET`、`POST`、`PATCH`、`DELETE` 四種操作，統一回傳 JSON 格式與對應 HTTP 狀態碼。
  * **身份驗證與權限控管（JWT + RBAC）：** 使用 `bcryptjs` 雜湊密碼、`jsonwebtoken` 簽發 7 天期 Token；透過 `requireAuth` 與 `requireAdmin` 中介軟體區分公開、一般登入與店長權限。
  * **結帳防呆與一致性：** 被捕率與金額統一於後端計算；結帳時合併重複 `productId`、僅在 `PAID` / `STOLEN` 時使用條件更新原子扣庫存（`CAUGHT` 沒收不扣庫存），若中途庫存不足或寫入失敗則自動回補（Rollback）。
* **資料庫（MongoDB Atlas）**
  * 設計 `users`、`products`、`logs` 三個具關聯性的 Collections，並透過 `logs` 的 Aggregation Pipeline 即時彙整通緝榜與店家總損失統計。
  * 交易紀錄保留當下商品快照（`productId`、`name`、`price`、`qty`），確保日後商品改價或下架不影響歷史紀錄。

---

## 系統架構圖

前後端整合於同一個 Render Node.js Web Service（由 Express `express.static` 託管 `public/`，與 `/api/*` 同源無需額外設定 CORS），資料庫託管於 MongoDB Atlas。

```mermaid
flowchart LR
    U["使用者瀏覽器<br/>HTML / CSS / Vanilla JS (ES Modules)"]

    subgraph Render["Render Web Service (Node.js)"]
        S["Express Static<br/>託管 public/ 靜態頁面"]
        M["Auth Middleware<br/>JWT 驗證 (requireAuth / requireAdmin)"]
        R["RESTful API Routes<br/>/api/auth, /api/products<br/>/api/checkout, /api/logs"]
    end

    subgraph Atlas["MongoDB Atlas (pay-or-steal)"]
        DB_U[("users<br/>帳號與雜湊密碼")]
        DB_P[("products<br/>商品與即時庫存")]
        DB_L[("logs<br/>交易快照與案底")]
    end

    U -- "HTTPS 載入頁面" --> S
    U -- "Fetch API (JSON + Bearer Token)" --> M
    M --> R
    R --> DB_U
    R --> DB_P
    R --> DB_L
```

---

## 資料庫 Schema 與關聯

資料庫名稱為 `pay-or-steal`，包含 3 個 Collections：

```mermaid
erDiagram
    USERS ||--o{ LOGS : "userId"
    PRODUCTS ||--o{ LOGS : "items.productId"

    USERS {
        ObjectId _id PK
        string username UK
        string passwordHash
        string role
        Date createdAt
    }

    PRODUCTS {
        ObjectId _id PK
        string name
        string category
        number price
        number stock
        number risk
        string image
        Date createdAt
    }

    LOGS {
        ObjectId _id PK
        ObjectId userId FK
        string nickname
        string action
        string outcome
        array items
        number subtotal
        number paidAmount
        number fineAmount
        number catchRate
        string note
        Date createdAt
    }
```

* **`users`**：`username` 建立唯一索引（unique index）；`passwordHash` 為 `bcryptjs` 加密結果；`role` 為 `"user"` 或 `"admin"`。
* **`products`**：`risk` 為單件基礎防盜風險（`0.1`–`0.9`）；結帳時實際被捕率為 `min(0.9, maxRisk + 0.05 × (totalQty - 1))`。
* **`logs`**：透過 `userId` 關聯 `users._id`，並於 `items` 陣列中保留 `productId`（關聯 `products._id`）與下單當下的商品名稱、單價、數量快照。`outcome` 為 `"PAID"`、`"STOLEN"` 或 `"CAUGHT"`；`CAUGHT` 罰款為小計的 `1.5` 倍。

---

## 技術棧

| 層級 | 使用技術 |
| :--- | :--- |
| **前端** | HTML5、CSS3（RWD / Dialog）、Vanilla JavaScript（ES Modules） |
| **後端** | Node.js、Express.js |
| **認證與安全** | JSON Web Token（`jsonwebtoken`）、`bcryptjs`、環境變數隔離（`dotenv`） |
| **資料庫** | MongoDB Atlas（官方 `mongodb` Node.js Driver） |
| **部署與維運** | Render（Web Service + `render.yaml`）、GitHub Flow（PR & Code Review） |

---

## 專案目錄結構

```text
pay-or-steal/
├── middleware/
│   └── auth.js          # JWT 簽發、requireAuth、requireAdmin
├── routes/
│   ├── auth.js          # 註冊、登入、取得當前使用者
│   ├── products.js      # 商品查詢、新增、編輯／補貨、下架
│   ├── checkout.js      # 結帳判定、原子扣庫存與失敗回補
│   └── logs.js          # 案底紀錄查詢、通緝榜彙整、備註／銷案
├── public/
│   ├── index.html       # 主頁面（商店／通緝榜／店長後台）
│   ├── style.css        # 全站樣式、彈窗與 RWD 抽屜排版
│   └── js/
│       ├── api.js       # Fetch 封裝與 Bearer Token 夾帶
│       ├── cart.js      # 購物車狀態管理與庫存同步
│       ├── ui.js        # DOM 渲染、對話框與 Toast 提示
│       └── main.js      # 頁面狀態控制與事件綁定
├── db.js                # MongoDB 連線封裝
├── seed.js              # 初始資料腳本（帳號、8 筆商品、8 筆紀錄）
├── server.js            # Express 進入點、路由掛載與健康檢查
├── render.yaml          # Render 部署設定檔
├── .env.example         # 環境變數範本（不含機密）
└── package.json
```

---

## 環境設定與本機啟動步驟

### 事前準備
* 已安裝 Node.js（建議 v18 以上）與 npm。
* 已建立 MongoDB Atlas 叢集（或本機 MongoDB），並在 Atlas **Network Access** 加入目前 IP（若需供 Render 連線請加入 `0.0.0.0/0`）。

### 啟動流程

1. **複製專案並安裝套件**
   ```bash
   git clone https://github.com/Ian19420/pay-or-steal.git
   cd pay-or-steal
   npm install
   ```

2. **建立環境變數檔案**
   ```bash
   cp .env.example .env
   ```
   開啟 `.env` 填入實際設定（`.env` 已被 `.gitignore` 排除，切勿提交至 Git）：
   ```env
   PORT=3000
   NODE_ENV=development
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/pay-or-steal?retryWrites=true&w=majority
   JWT_SECRET=please_replace_with_a_long_random_string
   ```

3. **寫入初始資料（會清空現有資料並重建）**
   ```bash
   npm run seed
   ```
   執行成功會建立 `admin`、`demo` 等預設帳號、8 筆商品與 8 筆關聯紀錄。

4. **啟動伺服器**
   ```bash
   npm run dev    # 開發模式（需已設定 nodemon）
   # 或
   npm start      # 正式啟動
   ```
   開啟瀏覽器前往 `http://localhost:3000`，或訪問 `http://localhost:3000/api/health` 確認回傳 `{"ok": true, ...}`。

---

## API 文件摘要

受保護的端點須於 Request Header 夾帶 `Authorization: Bearer <token>`。

| 方法 | 路徑 | 權限 | 說明 |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | 公開 | 伺服器健康檢查（回傳執行環境與時間） |
| `POST` | `/api/auth/register` | 公開 | 註冊新帳號（強制為 `user` 角色），回傳 JWT |
| `POST` | `/api/auth/login` | 公開 | 帳號密碼登入，回傳 JWT 與使用者資訊 |
| `GET` | `/api/auth/me` | 需登入 | 驗證 Token 並回傳目前登入者資訊 |
| `GET` | `/api/products` | 公開 | 取得商品列表（支援 `?category=`、`&q=`、`&sort=`） |
| `POST` | `/api/products` | 僅限 Admin | 新增商品 |
| `PATCH` | `/api/products/:id` | 僅限 Admin | 編輯商品欄位，或傳入 `{ "restock": 5 }` 一鍵補貨 |
| `DELETE` | `/api/products/:id` | 僅限 Admin | 下架商品 |
| `POST` | `/api/checkout` | 需登入 | 執行結帳（`action`: `"PAY"` / `"STEAL"`、`items`） |
| `GET` | `/api/logs` | 公開 | 取得最新 30 筆紀錄（支援 `?outcome=`、`&q=`） |
| `GET` | `/api/logs/leaderboard` | 公開 | 彙整通緝榜與總損失統計（`?by=stolen` / `caught`） |
| `PATCH` | `/api/logs/:id` | 僅限 Admin | 更新該筆紀錄的警衛備註 |
| `DELETE` | `/api/logs/:id` | 僅限 Admin | 刪除紀錄（銷案）並同步影響通緝榜統計 |

**常見狀態碼：** `200 / 201` 成功、`400` 欄位格式錯誤、`401` 未登入或 Token 無效、`403` 權限不足（非 Admin）、`404` 資源不存在、`409` 帳號重複或庫存不足。

---

## 團隊分工與 Git 工作流

本組為 **2 人團隊**，共同分擔前端、後端、資料庫、DevOps 與文件管理所有項目。專案採用 **Feature Branch 工作流**，除初期專案初始化直接提交至 `main` 外，後續功能與修正皆透過獨立分支發起 Pull Request，並由另一位成員審查（Code Review）後合併，同時搭配 GitHub Issues 追蹤待辦項目。

| 成員（GitHub） | 主要負責領域 | 對應分支 / PR |
| :--- | :--- | :--- |
| **01457021** (`@Ian19420`) | 後端架構與資料庫設計、身份驗證與權限控管、店長後台與 RWD、MongoDB Atlas 與 Render 雲端部署 | 初始 `main`、PR #1 *feat: 建立前端商店頁面、篩選排序與購物車持久化*、PR #4 *feat: add admin CRUD, mobile RWD, docs, and fix checkout message*、PR #8 *feat: add JWT authentication, user roles, and route protection*、PR #9 *chore: 新增 Render 部署設定、環境變數範例與伺服器健康檢查優化*、PR #7 *docs: add architecture diagrams, schema, API auth table, and AI usage notes* |
| **01457055** (`@01233-gh`) | 前端核心頁面與介面互動、API 介接、Code Review| PR #2 *feat: integrate checkout API, catch rate bar, and result dialog*、PR #3 *feat: add leaderboard, transaction logs, note editing, and log deletion* |

---

## AI 工具使用說明

本專案在開發過程中適度使用 AI 工具作為輔助開發與除錯夥伴，所有產出皆經由團隊成員閱讀、調整並實際測試驗證後才合併進主分支。

| 使用階段 | AI 輔助內容 | 實際範例與人工驗證方式 |
| :--- | :--- | :--- |
| **架構與骨架規劃** | 討論三集合關聯設計、RESTful API 規格與 JWT 權限切分（`requireAuth` / `requireAdmin`） | 確認註冊端點強制指定 `user` 角色、結帳由後端讀取 Token 與計算風險，避免前端偽造 |
| **除錯與問題排查** | 協助定位錯誤原因與修正方案 | 1. 修正 `routes/checkout.js` 結算訊息誤用一般引號而非反引號，導致 `${cleanNickname}` 直接輸出的問題。<br>2. 排查 MongoDB Atlas 連線出現 `SSL alert number 80`與資料庫名稱路徑設定。 |
| **程式碼健壯性** | 檢視邊界條件與併發風險 | 於 `checkout.js` 加入重複 `productId` 合併、原子扣庫存條件更新，以及寫入紀錄失敗時的庫存回補邏輯，並透過本機與 Render 端對端測試驗證 |
| **文件與部署整理** | 整理 `.env.example`、`render.yaml` 與 `README.md` 結構與 Mermaid 語法 | 確認無任何真實密碼或金鑰進入版控，並於 GitHub 頁面檢視 Mermaid 架構圖與 ER 圖渲染正常 |