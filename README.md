# 阿熊老師的環境生態研究室 · 個人教學網站

## 檔案說明
- `index.html` — 網站主體（版型、樣式、互動邏輯）
- `data.js` — **所有網站內容都在這裡**，改文字不用動 index.html

## 如何推上 GitHub Pages
1. 把 `index.html` 與 `data.js` 兩個檔案放到 repo `bearhive-bio/bearhive-bio` 的根目錄（覆蓋原本的 index.html）。
2. commit 並 push：
   ```
   git add index.html data.js
   git commit -m "建立教學網站內容"
   git push origin main
   ```
3. 到 repo → Settings → Pages，確認 Source 為 `main` 分支 `/ (root)`。
4. 約 1 分鐘後開啟 https://bearhive-bio.github.io/bearhive-bio/

## 如何修改內容
打開 `data.js`，每個區塊都有中文註解：
- `site` 網站名稱
- `hero` 首屏標題、簡介、公告
- `philosophy` 教學理念三張卡片與結語
- `courses` 課程與教材資源（點卡片會開彈窗列出資源）
- `tools` 實用套件
- `notes` 生物筆記（`content` 是段落陣列）
- `gallery` 博物圖鑑
- `studentWorks` 學生作品
- `qa` 線上提問與 FAQ
- `about` 關於老師

## 待你補上的地方
1. **圖片**：`hero.image`、`gallery[].image`、`studentWorks[].image`、`about.avatar` 目前留空，會自動顯示內建插畫。填入圖片路徑（例如 `images/hero.jpg`）即可換成實照。
2. **教材連結**：`courses[].resources[].url` 目前是 `#`，請填入 Google Drive 或雲端連結。
3. **提問表單**：`qa.formspreeEndpoint` 留空時為示範模式（不會真的送出）。若要真的收信，請到 formspree.io 申請一個表單端點填入。
4. **Email**：`about.socialLinks` 中的 `teacher@example.com` 請改成你的信箱。
