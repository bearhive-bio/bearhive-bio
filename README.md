# 阿熊老師的環境生態研究室 — 教學網站

高中生物教師個人教學網站。純靜態網站（HTML + CSS + JS），可直接部署到 GitHub Pages。

---

## 檔案結構

```
bearhive-bio/
├── index.html          # 主頁面（含全部樣式與互動邏輯）
├── data.js             # 所有文字內容（改文案只需要改這個檔）
├── images/
│   └── og-cover.png    # 社群分享封面圖（1200×630）
├── robots.txt          # 搜尋引擎爬取規則
├── sitemap.xml         # 網站地圖
└── README.md           # 本文件
```

**只有 `index.html` 和 `data.js` 是必要的**，其餘為 SEO 與分享預覽加分項。

---

## 推上 GitHub Pages 的步驟

### 方法一：網頁介面（不需要 Git 指令）

1. 開啟 https://github.com/bearhive-bio/bearhive-bio
2. 點 **Add file → Upload files**
3. 把 `index.html`、`data.js`、`robots.txt`、`sitemap.xml` 拖進去
4. 建立 `images` 資料夾，把 `og-cover.png` 上傳進去
5. 下方填 commit 訊息（例如 `更新網站內容與 SEO`），點 **Commit changes**
6. 到 **Settings → Pages**，確認 Source 是 `Deploy from a branch`、Branch 是 `main`、資料夾是 `/ (root)`
7. 等 1–2 分鐘，開啟 https://bearhive-bio.github.io/bearhive-bio/

### 方法二：Git 指令

```bash
git clone https://github.com/bearhive-bio/bearhive-bio.git
cd bearhive-bio

# 把本壓縮檔解開後的所有檔案複製進來（覆蓋舊檔）
cp -r /path/to/bearhive-bio-site/* .

git add .
git commit -m "更新網站內容、SEO 標籤與 Formspree 表單"
git push origin main
```

推上去後 GitHub Pages 約 1–2 分鐘自動更新。

---

## ⚠️ 上線前必改的三個地方

### 1. 備援信箱（重要）

`data.js` 第 313 行左右：

```js
fallbackEmail: "your-email@example.com",
```

**這是預設的佔位信箱，一定要改成你實際會收信的信箱。**
當 Formspree 送出失敗時，表單會顯示「或直接寄信到 <這個信箱>」的可點擊連結。如果留著 `your-email@example.com`，家長點下去會寄到不存在的地址。

改成例如：

```js
fallbackEmail: "bear.teacher@school.edu.tw",
```

### 2. 確認 Formspree 端點已啟用

`data.js` 第 311 行：

```js
formspreeEndpoint: "https://formspree.io/f/mzerldrn",
```

端點已填入。請到 https://formspree.io 登入，確認這個表單狀態是 **Active**，並確認通知信箱正確。

**建議同時做兩件事：**
- 在 Formspree 後台開啟**額度警示信**（免費方案 50 則／月，超過會停止投遞）
- 把通知信箱設成**兩個**（學校 + 個人），免費方案支援 2 個

### 3. 換上真實照片（選用但強烈建議）

目前網站沒有真實照片，全靠內建 SVG 線稿。要換成實照，把圖片放進 `images/` 資料夾，然後在 `data.js` 對應欄位填路徑：

```js
// 首屏主視覺
hero: { image: "images/hero.jpg" }

// 圖鑑項目
fieldGuides: [
  { ..., image: "images/guide-01.jpg" }
]

// 學生作品
works: [
  { ..., image: "images/work-01.jpg" }
]

// 大頭照
about: { avatar: "images/avatar.jpg" }
```

留空或路徑不存在時，會自動退回內建插畫，不會破圖。

---

## 表單行為說明

| 情況 | 使用者看到 |
|---|---|
| 送出成功 | ✅ 已送出，我會盡快回覆 |
| Formspree 回傳錯誤（如額度用完） | ⚠️ 送出失敗（附錯誤原因），請稍後再試，或直接寄信到備援信箱 |
| 網路斷線 | ⚠️ 網路連線異常，訊息沒有送出，請稍後再試，或直接寄信到備援信箱 |
| 端點未設定 | ⚠️ 表單尚未啟用，目前無法送出。請直接以 Email 聯絡老師 |

**不會假裝成功。** 失敗時一定顯示錯誤，並提供 mailto 備援連結。

信件主旨自動帶「網站提問｜學生／校外訪客」。若提問者填了信箱，會自動帶 `_replyto`，你收到信可以直接按回覆。

防機器人使用 Formspree 內建 honeypot 欄位 `_gotcha`（視覺隱藏、`tabindex="-1"`、`aria-hidden`），真人看不到也不會填。

---

## SEO 設定說明

已包含：

- `canonical`、`og:type`、`og:site_name`、`og:locale`、`og:title`、`og:description`、`og:url`、`og:image`（含 width／height／alt）
- `twitter:card`（summary_large_image）、`twitter:title`、`twitter:description`、`twitter:image`、`twitter:image:alt`
- `author`、`robots`（index, follow, max-image-preview:large）、`theme-color`
- **JSON-LD 結構化資料**：`Person`（含 jobTitle、knowsAbout 六項專長、worksFor）＋ `WebSite` ＋ `EducationalOrganization`，以 `@graph` 串接
- `robots.txt`、`sitemap.xml`

**若你的網域不是 `bearhive-bio.github.io/bearhive-bio/`**（例如之後綁自訂網域），需要同步修改這幾處：

- `index.html` 的 `canonical`、`og:url`、`og:image`、`twitter:image`
- `robots.txt` 的 `Sitemap:` 行
- `sitemap.xml` 的 `<loc>`

---

## 修改內容的方式

**所有文字都在 `data.js`**，改文案不需要碰 `index.html`。

`data.js` 的結構：

```js
const SITE_DATA = {
  site:    { ... },   // 網站標題、副標、導覽
  hero:    { ... },   // 首屏
  courses: [ ... ],   // 數位教室（課程與教材）
  tools:   [ ... ],   // 實用套件
  notes:   [ ... ],   // 生物筆記
  fieldGuides: [ ... ], // 博物圖鑑
  works:   [ ... ],   // 學生作品
  qa:      { ... },   // 線上提問設定
  about:   { ... }    // 關於老師
};
```

改完存檔、重新整理瀏覽器即可看到變化（本機測試建議用 `python3 -m http.server` 起一個伺服器，直接開檔案可能因 CORS 讀不到 `data.js`）。

---

## 本機預覽

```bash
cd bearhive-bio
python3 -m http.server 8000
# 開啟 http://localhost:8000
```

---

## 已知限制

- **純靜態網站**：沒有後端、沒有資料庫。提問表單靠 Formspree 轉寄，網站本身不儲存任何資料。
- **Formspree 免費方案 50 則／月**：超過會停止投遞。若提問量穩定超過，需升級（$15/月起）或改用其他服務。
- **`focus-visible` 樣式為 none**：鍵盤操作時看不到焦點框。若在意無障礙，可在 CSS 補上 `:focus-visible { outline: 2px solid #C27832; outline-offset: 2px; }`。
- **未支援 `prefers-reduced-motion`**：對動畫敏感的訪客無法關閉轉場。
