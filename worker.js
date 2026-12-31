const BASE = "https://api.fugle.tw/marketdata/v1.0/stock";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*"
    }
  });
}

function validSymbol(value) {
  return typeof value === "string" && /^\d{4,6}[A-Z]?$/.test(value);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
      return new Response(null, { headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, OPTIONS",
        "access-control-allow-headers": "Content-Type"
      }});
    }

    if (url.pathname === "/api/health") {
      const hasBinding = Object.prototype.hasOwnProperty.call(env, "FUGLE_API_KEY");
      const keyValue = env.FUGLE_API_KEY;
      return json({
        ok: true,
        fugleKeyConfigured: typeof keyValue === "string" && keyValue.length > 0,
        fugleKeyPresent: hasBinding,
        fugleKeyType: typeof keyValue,
        fugleKeyNonEmpty: typeof keyValue === "string" && keyValue.length > 0
      });
    }


    if (url.pathname === "/api/global/markets") {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
      const symbols = [
        { id: "txf", name: "台指期全（近月連續）", ticker: "WTX&" },
        { id: "nqf", name: "那斯達克期全", ticker: "NQ=F" },
        { id: "tw", name: "台灣加權指數", ticker: "^TWII" },
        { id: "sox", name: "費城半導體", ticker: "^SOX" },
        { id: "vix", name: "VIX", ticker: "^VIX" },
        { id: "twdneer", name: "台幣", ticker: "D.N.B.TW" }
      ];
      const results = await Promise.all(symbols.map(async item => {
        try {
          if (item.id === "txf") {
            // 使用 Yahoo 台指期近一個股報價頁的明確欄位標籤，避免總覽表格欄位位移。
            const page = await fetch("https://tw.stock.yahoo.com/quote/WTX%26", {
              headers: { "accept": "text/html,application/xhtml+xml", "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36" },
              cf: { cacheTtl: 15, cacheEverything: true }
            });
            if (!page.ok) throw new Error("Yahoo 台指期報價頁回應 " + page.status);
            const html = await page.text();
            const textContent = html
              .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
              .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
              .replace(/<[^>]*>/g, " ")
              .replace(/&nbsp;|&#160;/g, " ")
              .replace(/&amp;/g, "&")
              .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
              .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
              .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
              .replace(/\s+/g, " ");
            const readField = (label) => {
              const match = textContent.match(new RegExp("(?:^|\\s)" + label + "\\s*([0-9,]+(?:\\.[0-9]+)?)"));
              return match ? Number(match[1].replace(/,/g, "")) : null;
            };
            const price = readField("成交");
            const previousClose = readField("昨收");
            if (![price, previousClose].every(Number.isFinite) || price <= 0 || previousClose <= 0) {
              const tickerIndex = textContent.lastIndexOf("WTX&");
              const excerpt = tickerIndex >= 0 ? textContent.slice(tickerIndex, tickerIndex + 220) : textContent.slice(0, 220);
              throw new Error("Yahoo 台指期成交價／昨收欄位無法辨識：" + excerpt);
            }
            // 漲跌與漲跌幅一律由成交價、昨收計算，避免 Yahoo 頁面欄位錯位或符號不一致。
            const change = price - previousClose;
            const changePercent = change / previousClose * 100;
            return {
              id: item.id, name: item.name, ticker: item.ticker, price,
              previousClose, change, changePercent, fiveDayChangePercent: null,
              currency: "TWD", exchange: "TAIFEX", marketState: "UNKNOWN",
              source: "Yahoo 台指期近一報價（成交價／昨收計算）"
            };
          }
          if (item.id === "twdneer") {
            // BIS 已確認的台灣月頻名目廣義 NEER 序列：Monthly / Nominal / Broad / Chinese Taipei。
            const startPeriod = new Date(Date.now() - 400 * 86400000).toISOString().slice(0,7);
            const endpoints = [
              "https://stats.bis.org/api/v2/data/dataflow/BIS/WS_EER/1.0/M.N.B.TW?lastNObservations=12&startPeriod=" + startPeriod + "&format=csv",
              "https://stats.bis.org/api/v1/data/WS_EER/M.N.B.TW/all?lastNObservations=12&startPeriod=" + startPeriod + "&format=csv"
            ];
            let csv = "";
            let dataSource = "BIS";
            let lastStatus = 0;
            for (const endpoint of endpoints) {
              try {
                const response = await fetch(endpoint, {
                  headers: { "accept": "text/csv, application/vnd.sdmx.data+csv;version=2.1.0, application/vnd.sdmx.data+csv;version=1.0.0", "user-agent": "Mozilla/5.0 AI-STOCK-PRO/2.0" },
                  cf: { cacheTtl: 3600, cacheEverything: true }
                });
                if (response.ok) { csv = await response.text(); break; }
                lastStatus = response.status;
              } catch (_) { lastStatus = 0; }
            }
            // FRED 的免金鑰 CSV 下載可能遭拒；改讀可公開瀏覽的系列資料表頁面。
            let fredHtml = false;
            if (!csv) {
              try {
                const fallback = await fetch("https://fred.stlouisfed.org/data/NBTWBIS", {
                  headers: { "accept": "text/html,application/xhtml+xml", "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36", "referer": "https://fred.stlouisfed.org/" },
                  cf: { cacheTtl: 3600, cacheEverything: true }
                });
                if (fallback.ok) {
                  csv = await fallback.text();
                  dataSource = "FRED（轉載 BIS）";
                  fredHtml = true;
                } else {
                  lastStatus = fallback.status;
                }
              } catch (_) { lastStatus = 0; }
            }
            if (!csv) {
              // 網路來源同時失效時，只回傳最後核實的公開觀測值，並明確標示為舊資料，絕不冒充即時行情。
              return {
                id: item.id, name: item.name, ticker: item.ticker,
                price: 98.69, previousClose: 100.16,
                change: -1.47, changePercent: -1.467652755590654,
                fiveDayChangePercent: null, currency: "Index",
                exchange: "FRED（最後核實快照）", marketState: "STALE_FALLBACK",
                dataDate: "2026-11",
                marketTimeISO: "2026-11-01T00:00:00.000Z",
                source: "FRED／BIS 最後核實值（非最新）",
                warning: "BIS 與 FRED 目前連線失敗；此為最後核實的 2026-11 月資料，不代表最新月份。上游狀態 " + (lastStatus || "連線失敗")
              };
            }
            let observations = [];
            if (dataSource === "BIS") {
              const lines = csv.trim().split(/\r?\n/).filter(line => line.trim());
              const headerLineIndex = lines.findIndex(line => line.includes("TIME_PERIOD") && line.includes("OBS_VALUE"));
              if (headerLineIndex < 0 || lines.length <= headerLineIndex + 1) throw new Error("BIS 回傳格式未包含 TIME_PERIOD／OBS_VALUE 欄位");
              const headers = lines[headerLineIndex].split(",").map(value => value.replace(/^"|"$/g, ""));
              const timeIndex = headers.indexOf("TIME_PERIOD");
              const valueIndex = headers.indexOf("OBS_VALUE");
              if (timeIndex < 0 || valueIndex < 0) throw new Error("BIS NEER CSV 欄位格式異常");
              observations = lines.slice(headerLineIndex + 1).map(line => {
                const values = line.split(",").map(value => value.replace(/^"|"$/g, ""));
                return { date: values[timeIndex], value: Number(values[valueIndex]) };
              });
            } else if (fredHtml) {
              const plain = csv
                .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
                .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
                .replace(/<[^>]*>/g, " ")
                .replace(/&nbsp;|&#160;/g, " ")
                .replace(/&amp;/g, "&")
                .replace(/\s+/g, " ");
              const pattern = /(?:^|\s)(\d{4}-\d{2}-\d{2})\s+(\d+(?:\.\d+)?)(?=\s|$)/g;
              let match;
              while ((match = pattern.exec(plain)) !== null) observations.push({ date: match[1], value: Number(match[2]) });
            }
            observations = observations.filter(point => /^\d{4}-\d{2}(?:-\d{2})?$/.test(point.date) && Number.isFinite(point.value) && point.value > 0)
              .map(point => ({ ...point, date: point.date.slice(0, 7) }))
              .sort((a,b) => a.date.localeCompare(b.date));
            if (observations.length < 2) throw new Error(dataSource + " NEER 有效觀測值不足");
            const latest = observations[observations.length - 1];
            const previous = observations[observations.length - 2];
            const change = latest.value - previous.value;
            return {
              id: item.id, name: item.name, ticker: item.ticker, price: latest.value,
              previousClose: previous.value, change, changePercent: change / previous.value * 100,
              fiveDayChangePercent: null,
              currency: "Index", exchange: dataSource, marketState: "MONTHLY_CLOSE",
              dataDate: latest.date, marketTimeISO: new Date(latest.date + "-01T00:00:00Z").toISOString(),
              source: dataSource + "（BIS 月頻廣義 NEER）"
            };
          }
          if (item.id === "tw") {
            const number = value => { const parsed = Number(String(value ?? "").replace(/,/g, "").trim()); return Number.isFinite(parsed) ? parsed : null; };
            // 優先使用證交所 MIS 加權指數盤中報價；無盤中成交時退回官方日收盤資料。
            const realtimeUrl = "https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=tse_t00.tw&json=1&delay=0";
            const realtimeResponse = await fetch(realtimeUrl, {
              headers: { "accept": "application/json", "user-agent": "Mozilla/5.0 AI-STOCK-PRO/2.0", "referer": "https://mis.twse.com.tw/" },
              cf: { cacheTtl: 15, cacheEverything: true }
            });
            if (realtimeResponse.ok) {
              const realtime = await realtimeResponse.json();
              const quote = realtime?.msgArray?.[0];
              const livePrice = number(quote?.z) ?? number(quote?.pz);
              const previous = number(quote?.y);
              if (quote && livePrice !== null && previous !== null && previous > 0) {
                const change = livePrice - previous;
                const rawDate = String(quote.d || "");
                const dataDate = /^\\d{8}$/.test(rawDate) ? rawDate.slice(0,4)+"-"+rawDate.slice(4,6)+"-"+rawDate.slice(6,8) : null;
                return { id:item.id, name:item.name, ticker:item.ticker, price:livePrice, previousClose:previous, change, changePercent:change/previous*100, fiveDayChangePercent:null, currency:"TWD", exchange:"TWSE", marketTime:quote.t||null, marketTimeISO:quote.tlong?new Date(Number(quote.tlong)).toISOString():null, marketState:"REGULAR", dataDate, source:"證交所 MIS 盤中行情" };
              }
            }
            const upstream = await fetch("https://openapi.twse.com.tw/v1/exchangeReport/MI_INDEX", {
              headers: { "accept": "application/json", "user-agent": "Mozilla/5.0 AI-STOCK-PRO/2.0" },
              cf: { cacheTtl: 300, cacheEverything: true }
            });
            if (!upstream.ok) throw new Error("證交所官方行情回應 " + upstream.status);
            const rows = await upstream.json();
            const row = Array.isArray(rows) ? rows.find(value => value["指數"] === "發行量加權股價指數") : null;
            if (!row) throw new Error("證交所尚未提供最新加權指數資料");
            const price = number(row["收盤指數"]);
            const magnitude = number(row["漲跌點數"]);
            const sign = row["漲跌"] === "-" ? -1 : row["漲跌"] === "+" ? 1 : 0;
            const change = magnitude === null ? null : magnitude * sign;
            const changePercent = number(row["漲跌百分比"]);
            const rocDate = String(row["日期"] || "");
            const dataDate = /^\\d{7}$/.test(rocDate) ? (Number(rocDate.slice(0, 3)) + 1911) + "-" + rocDate.slice(3, 5) + "-" + rocDate.slice(5, 7) : null;
            if (price === null || change === null || changePercent === null) throw new Error("證交所加權指數欄位格式異常");
            return { id:item.id, name:item.name, ticker:item.ticker, price, previousClose:price-change, change, changePercent, fiveDayChangePercent:null, currency:"TWD", exchange:"TWSE", marketTime:null, marketState:"DAILY_CLOSE", dataDate, source:"臺灣證券交易所 OpenAPI" };
          }
          const endpoint = new URL("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(item.ticker));
          // 取足夠日線，避免把 chartPreviousClose（區間基準）誤當前一交易日收盤。
          endpoint.search = "range=1mo&interval=1d";
          const upstream = await fetch(endpoint, {
            headers: { "accept": "application/json", "user-agent": "Mozilla/5.0 AI-STOCK-PRO/2.0" },
            cf: { cacheTtl: 60, cacheEverything: true }
          });
          if (!upstream.ok) throw new Error("上游行情服務回應 " + upstream.status);
          const payload = await upstream.json();
          const result = payload?.chart?.result?.[0];
          if (!result?.meta) throw new Error(payload?.chart?.error?.description || "沒有行情資料");
          const meta = result.meta;
          const price = Number(meta.regularMarketPrice);
          if (!Number.isFinite(price)) throw new Error("目前沒有有效報價");
          const timestamps = result.timestamp || [];
          const rawCloses = result.indicators?.quote?.[0]?.close || [];
          // Yahoo 指數常缺 meta.previousClose，改以日線序列最後兩筆有效收盤價計算單日變化。
          const marketTime = Number(meta.regularMarketTime);
          const datedCloses = timestamps.map((time, index) => ({
            time: Number(time),
            close: rawCloses[index] == null ? null : Number(rawCloses[index])
          })).filter(point =>
            Number.isFinite(point.time) &&
            Number.isFinite(point.close) &&
            point.close > 0 &&
            (!Number.isFinite(marketTime) || point.time <= marketTime)
          ).sort((a, b) => a.time - b.time);
          if (datedCloses.length < 2) throw new Error("Yahoo Finance 日線資料不足，無法確認前一交易日收盤");
          const previous = datedCloses[datedCloses.length - 2].close;
          const change = price - previous;
          const changePercent = change / previous * 100;
          const fiveDayBase = datedCloses.length >= 6 ? datedCloses[datedCloses.length - 6].close : null;
          const fiveDayChangePercent = fiveDayBase ? (price / fiveDayBase - 1) * 100 : null;
          return {
            id: item.id, name: item.name, ticker: item.ticker,
            price, previousClose: Number.isFinite(previous) ? previous : null,
            change, changePercent,
            fiveDayChangePercent,
            currency: meta.currency || "", exchange: meta.exchangeName || "",
            marketTime: meta.regularMarketTime || null, marketState: meta.marketState || "UNKNOWN", marketTimeISO: meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : null,
            source: "Yahoo Finance"
          };
        } catch (error) {
          return { id: item.id, name: item.name, ticker: item.ticker, error: error.message, source: item.id === "twdneer" ? "BIS" : "Yahoo Finance" };
        }
      }));
      return json({ ok: true, source: "Yahoo Finance／臺灣證券交易所 OpenAPI／BIS NEER", fetchedAt: new Date().toISOString(), delayed: true, data: results });
    }

    if (url.pathname === "/api/global/news") {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
      const sources = [
        { name: "CNBC 頭條", category: "全球重大事件", url: "https://www.cnbc.com/id/100003114/device/rss/rss.html" },
        { name: "CNBC 市場", category: "美股／總經", url: "https://www.cnbc.com/id/10000664/device/rss/rss.html" },
        { name: "CNBC 科技", category: "AI／半導體", url: "https://www.cnbc.com/id/19854910/device/rss/rss.html" },
        { name: "CNBC 世界新聞", category: "國際重大事件", url: "https://www.cnbc.com/id/100727362/device/rss/rss.html" }
      ];
      const urgent = /(breaking|developing|urgent|flash|突發|快訊|緊急|重大|重磅|戰爭|衝突|攻擊|制裁|關稅|tariff|sanction|war\\b|strike|attack|invasion|ceasefire|地震|海嘯|颱風|災害|停火|封鎖|crash|market rout|selloff|sell-off|trading halt|trading suspended|circuit breaker|熔斷|暴跌|崩盤|暴漲|熔斷|Fed|Federal Reserve|rate cut|rate hike|interest rate|降息|升息|緊急降息|緊急升息|emergency meeting|default|bank failure|bankruptcy|破產|倒閉|違約|財報預警|profit warning|重大併購|acquisition|merger|resigns|resignation|辭職|逮捕|arrested|election result|選舉結果)/i;
      const decode = value => value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
        .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
        .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
        .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).trim();
      const tag = (xml, name) => {
        const match = xml.match(new RegExp("<(?:[\\w.-]+:)?" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?" + name + ">", "i"));
        return match ? decode(match[1]) : "";
      };
      const parseFeed = (xml, category, source) => {
        const blocks = [...xml.matchAll(/<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi)].map(match => match[1]);
        return blocks.map(body => {
          const title = tag(body, "title");
          let link = tag(body, "link");
          if (!link) {
            const linkMatch = body.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?\s*>/i);
            if (linkMatch) link = decode(linkMatch[1]);
          }
          const publishedAt = tag(body, "pubDate") || tag(body, "published") || tag(body, "updated");
          return { title, link, publishedAt, source, category };
        }).filter(item => item.title && /^https?:\/\//i.test(item.link) && urgent.test(item.title));
      };
      const settled = await Promise.all(sources.map(async source => {
        try {
          const response = await fetch(source.url, {
            headers: {
              "accept": "application/rss+xml, application/atom+xml, application/xml, text/xml",
              "user-agent": "Mozilla/5.0 (compatible; AI-STOCK-PRO/2.0)"
            },
            cf: { cacheTtl: 60, cacheEverything: true }
          });
          if (!response.ok) throw new Error("HTTP " + response.status);
          const xml = await response.text();
          const items = parseFeed(xml, source.category, source.name);
          return { source: source.name, count: items.length, items, error: null };
        } catch (error) {
          return { source: source.name, count: 0, items: [], error: error.message };
        }
      }));
      const seen = new Set();
      const rawItems = settled.flatMap(result => result.items).filter(item => {
        const key = item.title.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).sort((a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0)).slice(0, 20);
      const translateTitle = async title => {
        if (/[\u3400-\u9fff]/.test(title)) return title;
        try {
          const endpoint = new URL("https://translate.googleapis.com/translate_a/single");
          endpoint.search = new URLSearchParams({ client: "gtx", sl: "auto", tl: "zh-TW", dt: "t", q: title }).toString();
          const response = await fetch(endpoint, { cf: { cacheTtl: 3600, cacheEverything: true } });
          if (!response.ok) return title;
          const result = await response.json();
          const translated = (result[0] || []).map(part => part[0] || "").join("").trim();
          return translated || title;
        } catch (_) { return title; }
      };
      const classify = title => {
        const text = title.toLowerCase();
        const bull = /(beats? estimates?|earnings beat|raises? forecast|upgrade[ds]?|price target raised|record (high|profit|revenue)|surges?|rallies|soars?|jumps?|growth accelerat|rate cut|降息|獲利成長|優於預期|上調展望|調升目標|大漲|飆升|創新高|利多|核准|批准|達成協議)/i.test(text);
        const bear = /(miss(es|ed)? estimates?|cuts? forecast|downgrade[ds]?|price target (cut|lowered)|profit warning|layoffs?|recession|inflation accelerat|rate hike|war|attack|sanction|tariff|default|bank failure|bankruptcy|sell-?off|rout|crash|plunges?|tumbles?|slumps?|falls? sharply|暴跌|崩盤|衰退|裁員|下修|不如預期|違約|破產|倒閉|升息|戰爭|攻擊|制裁|關稅|利空|地緣政治緊張)/i.test(text);
        if (bull && !bear) return { sentiment: "偏多", sentimentReason: "消息內容偏正面" };
        if (bear && !bull) return { sentiment: "偏空", sentimentReason: "消息內容偏負面" };
        return { sentiment: "中性／待觀察", sentimentReason: "影響方向需視後續細節判斷" };
      };
      const items = await Promise.all(rawItems.map(async item => {
        const titleZh = await translateTitle(item.title);
        return { ...item, originalTitle: item.title, title: titleZh, ...classify(item.title + " " + titleZh) };
      }));
      return json({
        ok: true,
        source: "CNBC RSS（繁體中文翻譯與關鍵字情緒初判）",
        fetchedAt: new Date().toISOString(),
        items,
        feeds: settled.map(({source,count,error}) => ({source,count,error}))
      });
    }

    if (url.pathname.startsWith("/api/market/tw/")) {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
      if (!env.FUGLE_API_KEY) return json({ error: "FUGLE_API_KEY 尚未設定在 Worker Secret" }, 503);

      const symbol = url.searchParams.get("symbol") || "2449";
      if (!validSymbol(symbol)) return json({ error: "股票代號格式不正確" }, 400);

      let endpoint;
      if (url.pathname === "/api/market/tw/quote") {
        endpoint = `intraday/quote/${encodeURIComponent(symbol)}`;
      } else if (url.pathname === "/api/market/tw/bars") {
        const interval = url.searchParams.get("interval") || "1d";
        const timeframe = ({ "1d": "D", "1w": "W", "1m": "M" })[interval];
        if (!timeframe) return json({ error: "interval 僅支援 1d、1w、1m" }, 400);
        const to = new Date();
        const from = new Date(to);
        from.setUTCDate(from.getUTCDate() - 330);
        const fmt = d => d.toISOString().slice(0, 10);
        endpoint = `historical/candles/${encodeURIComponent(symbol)}?from=${fmt(from)}&to=${fmt(to)}&timeframe=${timeframe}&sort=asc`;
      } else {
        return json({ error: "Unknown API route" }, 404);
      }

      try {
        const upstream = await fetch(`${BASE}/${endpoint}`, {
          headers: { "X-API-KEY": env.FUGLE_API_KEY, "accept": "application/json" }
        });
        const body = await upstream.text();
        return new Response(body, {
          status: upstream.status,
          headers: {
            "content-type": upstream.headers.get("content-type") || "application/json",
            "cache-control": "no-store"
          }
        });
      } catch (error) {
        return json({ error: "無法連線至 Fugle 行情服務" }, 502);
      }
    }

    return env.ASSETS.fetch(request);
  }
};
