# AI STOCK PRO 2.0 — Zero-cost starter

這是個人使用的雲端網站前端起始版。現在所有行情、評分、排行榜、題材強度均為示意資料，**不是即時行情，也不是投資建議**。

## 目前包含
- 全球總覽、台股、美股三個分頁
- 個股代號搜尋與預設觀察清單（含 2449 京元電子）
- 基本面／籌碼面／技術面健診版型
- 日、週、中期 TOP 10 版型
- 資金題材雷達版型
- 手機與桌面響應式介面

## 零成本雲端部署（Cloudflare Pages）
1. 解壓縮本專案。
2. 將資料夾內容推送到自己的 GitHub repository。
3. 登入 Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git。
4. 選擇 repository。
5. Framework preset 選 `None`；Build command 留空；Build output directory 設 `/`（或專案根目錄，依儀表板欄位要求）。
6. 部署後使用 Cloudflare 提供的 `pages.dev` 網址。

Cloudflare 免費方案與額度可能變更，部署前請確認官方條款。自訂網域通常另有註冊費。

## 行情 API 接線順序
### 台股
- 先註冊 Fugle，確認免費方案的即時行情權限、個人使用授權與限制。
- API key 不可放進 `app.js` 或任何公開前端檔案。
- 後續應以 Cloudflare Worker / Pages Functions 作為 server-side proxy，將密鑰放在 Cloudflare Secrets。
- 只有取得合法授權且確認免費額度可用後，才啟用即時串流。

### 美股
- 先註冊 Alpaca，確認免費 Basic/IEX 行情的可用性與個人使用條款。
- IEX 即時行情不是全美市場 SIP consolidated feed。
- API key 只放後端 Secret，不放前端。

## 建議後續架構
- 前端：本專案原生 HTML/CSS/JS，部署 Cloudflare Pages。
- 後端行情代理：Cloudflare Pages Functions / Workers。
- 串流：後端連接供應商 WebSocket，再以 WebSocket 或 SSE 傳給前端。
- 儲存：第一階段不保存個資；自選股可先存在瀏覽器本機。若需雲端同步，再評估免費資料庫額度。
- AI 評分：先以透明、可檢查的規則引擎計算；不要在缺少資料時產生假分數。

## 上線前注意
- 本版沒有後端、沒有行情 API、沒有真實新聞來源。
- 不要將供應商金鑰提交到 GitHub。
- 免費主機不保證永久免費或 100% uptime。
- 免費行情可能有標的數、請求頻率、交易所覆蓋與授權限制。
