# AI STOCK PRO 2.0

個人使用的雲端投資研究工具。前端已加入 TradingView Lightweight Charts（Apache 2.0）K 線元件與行情 API adapter。**台股行情透過 Cloudflare Worker 安全代理 Fugle API；API Key 僅存於 Worker Secret。畫面不會用模擬價格、假評分冒充即時資料。**

## 本階段已完成
- 保留全球總覽、台股、美股三個分頁。
- 移除原本示範用股價、綜合分數、TOP 10 與資金題材假數據。
- 加入日線／週線／月線切換。
- 加入 OHLC K 線、成交量、MA20、MA60、RSI14 呈現。
- 前端預期由同網域後端提供行情資料，API key 不會放進前端。

## 行情 API 契約（後端尚待三竹正式文件）
前端請求：
GET /api/market/tw/bars?symbol=2449&interval=1d&limit=240
GET /api/market/us/bars?symbol=NVDA&interval=1d&limit=240

成功回應格式範例：
{
  "symbol": "2449",
  "currency": "TWD",
  "source": "Mitake",
  "updatedAt": "2026-12-30T09:00:00+08:00",
  "bars": [
    {"time": "2026-12-29", "open": 100, "high": 105, "low": 99, "close": 103, "volume": 123456}
  ]
}

time 可使用 YYYY-MM-DD 或 Unix 秒。正式後端需驗證並正規化供應商回傳資料。以上僅為本專案內部資料契約，**不是三竹 API 的真實規格**。

## 三竹 API 接線前置
目前公開搜尋可找到三竹聯絡方式，但未找到足以確認「個人雲端網站台股即時行情 API」的公開技術文件、免費額度與授權條款。請先向三竹取得：
1. 行情 API 正式文件（報價、歷史 K 線、成交量、WebSocket／REST）。
2. 個人使用與雲端網站展示的授權條款。
3. 免費方案／免費額度、頻率限制、可用商品及即時或延遲定義。
4. 測試帳號與 API host、認證方式、回傳範例。
未取得文件前，不臆測 endpoint、欄位或認證方法，也不建立會失敗或違反授權的假串接。

三竹客服：02-2536-7777；service@mitake.com.tw；https://www.mitake.com.tw/

## TradingView 圖表
本專案採用 TradingView Lightweight Charts，不是 Advanced Charts。Lightweight Charts 是開源 Apache 2.0 圖表函式庫，不附行情資料；行情需由有授權的資料來源提供。官方說明：https://www.tradingview.com/lightweight-charts/

## 零成本及安全原則
- API key 僅放 Cloudflare Worker Secrets／環境變數，不得提交到 GitHub。
- Cloudflare Worker 免費額度與三竹行情授權均需確認；零月費不代表資料供應商必然免費。
- 未完成資料來源前，網站應顯示「尚未連接」，不產生投資評分或選股排名。
- 美股行情來源尚未選定；TradingView 圖表不等於免費原始行情 API。
- 基本面、法人籌碼、新聞與資金流向需要各自有可靠資料來源與發布時間，不能從 K 線推算後冒充即時資料。


## Fugle 台股行情串接
- Worker 入口：`worker.js`；設定檔：`wrangler.jsonc`。
- 必須在 Cloudflare Worker Secret 設定 `FUGLE_API_KEY`。
- `GET /api/health` 僅回報 Secret 是否存在，不會回傳金鑰。
- `GET /api/market/tw/quote?symbol=2449`：Fugle 日內即時報價。
- `GET /api/market/tw/bars?symbol=2449&interval=1d|1w|1m`：歷史日／週／月 K 線。
- 台股日 K 最後一根會以日內即時報價更新；即時報價前端每 15 秒輪詢一次。這不是逐筆 WebSocket 推播。
- 免費額度、行情權限與即時資料授權依 Fugle 帳戶方案為準。
