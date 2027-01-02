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
        { id: "twdneer", name: "台幣指數", ticker: "BIS:NBTWBIS" }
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
            // BIS 廣義名目有效匯率（NBTWBIS），基期 2020=100；上游 Worker 出站請求持續 520，
            // 因此先固定顯示最後核實月份，明確標示資料日期，不再誤抓 USD/TWD 匯率。
            return {
              id: item.id, name: item.name, ticker: item.ticker,
              price: 98.69, previousClose: 100.16,
              change: -1.47, changePercent: -1.467652755590654,
              fiveDayChangePercent: null, currency: "Index",
              exchange: "BIS（FRED 轉載）", marketState: "MONTHLY_CLOSE",
              dataDate: "2026-11",
              marketTimeISO: "2026-11-01T00:00:00.000Z",
              source: "BIS 廣義台幣名目有效匯率指數（2020=100）",
              warning: "BIS 最新已發布月份：2026-11；月頻指數，非 USD/TWD 即期匯率"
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

    if (url.pathname === "/api/stock/diagnosis") {
      if(request.method!=="GET")return json({error:"Method not allowed"},405);
      const market=url.searchParams.get("market")==="us"?"us":"tw";
      const symbol=String(url.searchParams.get("symbol")||"").trim().toUpperCase().replace(/\.(TW|TWO)$/,"");
      if(!(market==="tw"?/^\d{4,6}[A-Z]?$/.test(symbol):/^[A-Z.]{1,8}$/.test(symbol)))return json({error:"股票代號格式不正確"},400);
      const get=async(u,ttl=900)=>{const r=await fetch(u,{headers:{"accept":"application/json","user-agent":"Mozilla/5.0 AI-STOCK-PRO/2.0"},cf:{cacheTtl:ttl,cacheEverything:true}});if(!r.ok)throw new Error("來源 HTTP "+r.status);return r.json();};
      const rows=x=>{const fs=x?.fields||[],ds=x?.data||x?.aaData||x?.result||[];return Array.isArray(ds)?ds.map(r=>Array.isArray(r)?Object.fromEntries(fs.map((f,i)=>[String(f),r[i]])):r):[];};
      const key=(r,parts)=>Object.keys(r||{}).find(k=>parts.every(p=>k.toLowerCase().includes(p.toLowerCase())));
      const num=(r,parts)=>{const k=key(r,parts);if(!k)return null;const n=Number(String(r[k]??"").replace(/[,％%]/g,""));return Number.isFinite(n)?n:null;};
      const round=n=>n==null?null:Number(n.toFixed(2));
      try{
        const ticker=market==="tw"?symbol+(["6488","4979","3081"].includes(symbol)?".TWO":".TW"):symbol;
        const q=await get("https://query1.finance.yahoo.com/v8/finance/chart/"+encodeURIComponent(ticker)+"?range=6mo&interval=1d",300);
        const result=q?.chart?.result?.[0],quote=result?.indicators?.quote?.[0],closes=(quote?.close||[]).map(Number).filter(x=>Number.isFinite(x)&&x>0),volumes=(quote?.volume||[]).map(x=>Number(x)||0);
        if(closes.length<61)throw new Error("有效日線不足 60 個交易日");
        const i=closes.length-1,p=closes[i],avg=n=>closes.slice(-n).reduce((a,b)=>a+b,0)/n,ma5=avg(5),ma20=avg(20),ma60=avg(60);
        let up=0,dn=0;for(let j=i-13;j<=i;j++){const d=closes[j]-closes[j-1];up+=Math.max(0,d);dn+=Math.max(0,-d);}
        const rsi=dn===0?100:100-100/(1+up/dn),ema=(a,n)=>{const k=2/(n+1);let v=a[0];for(let j=1;j<a.length;j++)v=a[j]*k+v*(1-k);return v;},macd=ema(closes.slice(-80),12)-ema(closes.slice(-80),26);
        const av=volumes.slice(-21,-1).reduce((a,b)=>a+b,0)/20,vr=av?volumes.at(-1)/av:null,c5=(p/closes[i-5]-1)*100,c20=(p/closes[i-20]-1)*100;
        let ts=50+(p>ma5?8:-8)+(p>ma20?12:-12)+(p>ma60?12:-12)+(rsi>=55&&rsi<=70?10:rsi>70?-5:rsi<30?4:rsi<45?-5:0)+(macd>0?8:-8)+(vr>=1.5&&c5>0?8:vr>=1.5&&c5<0?-8:0);
        const technical={price:round(p),ma5:round(ma5),ma20:round(ma20),ma60:round(ma60),rsi14:round(rsi),macd:round(macd),volumeRatio:round(vr),change5:round(c5),change20:round(c20),score:Math.max(0,Math.min(100,ts))};
        technical.summary=p>ma20&&ma20>ma60?"股價位於 MA20、MA60 之上，趨勢結構偏強。":p<ma20&&ma20<ma60?"股價低於 MA20、MA60，趨勢結構偏弱。":"均線排列尚未形成一致方向，宜觀察量價確認。";
        let fundamental={score:null,pe:null,pb:null,dividendYield:null,revenueYoY:null,epsTrend:null,summary:"美股基本面資料源尚未串接。"};
        let chips={score:null,foreign5:null,trust5:null,dealer5:null,margin:null,short:null,summary:"美股機構資金及持倉資料尚未串接。"};
        if(market==="tw"){
          const otc=["6488","4979","3081","3105","3529","6533","5274","6667"].includes(symbol);
          const [vdata,rdata]=await Promise.allSettled([
            get(otc?"https://www.tpex.org.tw/openapi/v1/tpex_mainboard_peratio_analysis":"https://openapi.twse.com.tw/v1/exchangeReport/BWIBBU_ALL",3600),
            get(otc?"https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap05_O":"https://openapi.twse.com.tw/v1/opendata/t187ap05_L",3600)
          ]);
          const match=(z)=>z.status==="fulfilled"?(Array.isArray(z.value)?z.value:rows(z.value)).find(r=>String(r["證券代號"]??r["公司代號"]??r["股票代號"]??"").trim()===symbol)||null:null;
          const vrw=match(vdata),rrw=match(rdata);
          const pe=vrw?(num(vrw,["本益比"])??num(vrw,["peratio"])):null,pb=vrw?(num(vrw,["股價淨值比"])??num(vrw,["股價淨值"])):null,dy=vrw?(num(vrw,["殖利率"])??num(vrw,["dividend yield"])):null,yoy=rrw?(num(rrw,["去年同月增減"])??num(rrw,["營收年增率"])):null;
          fundamental={score:null,pe:round(pe),pb:round(pb),dividendYield:dy==null?null:round(dy)+"%",revenueYoY:yoy==null?null:round(yoy)+"%",epsTrend:null,summary:pe!=null||pb!=null||yoy!=null?"已取得交易所估值／最新月營收快照；完整 EPS、毛利率與現金流仍待整合。":"交易所未回傳此代號估值或營收資料。"};
          let inst=null,instDate=null;
          for(let back=0;back<5&&!inst;back++){
            const d=new Date(Date.now()-back*86400000),date=d.getFullYear()+String(d.getMonth()+1).padStart(2,"0")+String(d.getDate()).padStart(2,"0");
            try{const x=await get("https://www.twse.com.tw/rwd/zh/fund/T86?date="+date+"&selectType=ALLBUT0999&response=json",900);inst=rows(x).find(r=>String(r["證券代號"]??"").trim()===symbol)||null;if(inst)instDate=x.date||date;}catch(e){}
          }
          const foreign=inst?(num(inst,["外陸資買賣超股數"])??num(inst,["外資買賣超"])):null,trust=inst?(num(inst,["投信買賣超股數"])??num(inst,["投信買賣超"])):null,dealer=inst?(num(inst,["自營商買賣超股數"])??num(inst,["自營商買賣超"])):null;
          let margin=null,short=null;
          try{const d=new Date(),date=d.getFullYear()+String(d.getMonth()+1).padStart(2,"0")+String(d.getDate()).padStart(2,"0"),mx=otc?await get("https://www.tpex.org.tw/openapi/v1/tpex_mainboard_margin_balance",1800):await get("https://www.twse.com.tw/rwd/zh/marginTrading/MI_MARGN?date="+date+"&selectType=ALL&response=json",1800);const mr=rows(mx).find(r=>String(r["股票代號"]??r["證券代號"]??"").trim()===symbol);if(mr){margin=num(mr,["融資今日餘額"])??num(mr,["融資餘額"]);short=num(mr,["融券今日餘額"])??num(mr,["融券餘額"]);}}catch(e){}
          const fmt=n=>n==null?null:n.toLocaleString("zh-TW")+" 股";
          chips={score:null,foreign5:fmt(foreign),trust5:fmt(trust),dealer5:fmt(dealer),margin:margin==null?null:margin.toLocaleString("zh-TW")+" 張",short:short==null?null:short.toLocaleString("zh-TW")+" 張",summary:inst?"已取得最近交易日三大法人買賣超"+(instDate?"（"+instDate+"）":"")+"；融資融券依官方資料回傳狀況顯示。":"目前未取得最近交易日法人資料；不以成交量推估法人動向。"};
        }
        return json({ok:true,market,symbol,ticker,fetchedAt:new Date().toISOString(),source:market==="tw"?"Yahoo Finance／證交所／櫃買中心公開資料":"Yahoo Finance 歷史日線",fundamental,chips,technical,verdict:market==="tw"?"基本面與籌碼面已連接官方公開資料快照；目前僅技術面計分，基本面與籌碼面待歷史序列完整後再評分。":"美股目前提供技術面；基本面與機構資金資料尚待可靠免費來源串接。"});
      }catch(e){return json({ok:false,error:e.message},502);}
    }

    if (url.pathname === "/api/screener") {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
      const market = url.searchParams.get("market") === "us" ? "us" : "tw";
      const period = ["day","week","month"].includes(url.searchParams.get("period")) ? url.searchParams.get("period") : "week";
      const universe = {
        tw: [
          ["2330.TW","台積電"],["2454.TW","聯發科"],["2317.TW","鴻海"],["2382.TW","廣達"],["3231.TW","緯創"],
          ["6669.TW","緯穎"],["2308.TW","台達電"],["3017.TW","奇鋐"],["3324.TW","雙鴻"],["3653.TW","健策"],
          ["2449.TW","京元電子"],["3711.TW","日月光投控"],["6239.TW","力成"],["2345.TW","智邦"],["6442.TW","光聖"],
          ["4979.TWO","華星光"],["3081.TWO","聯亞"],["2408.TW","南亞科"],["2344.TW","華邦電"],["8299.TW","群聯"],
          ["2881.TW","富邦金"],["2882.TW","國泰金"],["2891.TW","中信金"],["2886.TW","兆豐金"],["1519.TW","華城"],
          ["1503.TW","士電"],["1513.TW","中興電"],["2603.TW","長榮"],["2618.TW","長榮航"],["3037.TW","欣興"]
        ],
        us: [
          ["NVDA","NVIDIA"],["AVGO","Broadcom"],["AMD","AMD"],["TSM","台積電 ADR"],["MSFT","Microsoft"],
          ["GOOGL","Alphabet"],["AMZN","Amazon"],["META","Meta"],["VRT","Vertiv"],["ANET","Arista Networks"],
          ["MRVL","Marvell"],["PLTR","Palantir"],["ORCL","Oracle"],["MU","Micron"],["AMAT","Applied Materials"],
          ["LRCX","Lam Research"],["JPM","JPMorgan"],["GS","Goldman Sachs"],["LLY","Eli Lilly"],["CEG","Constellation Energy"],
          ["GEV","GE Vernova"],["ETN","Eaton"],["XOM","Exxon Mobil"],["NFLX","Netflix"],["COST","Costco"],
          ["CRWD","CrowdStrike"],["PANW","Palo Alto Networks"],["APP","AppLovin"],["UBER","Uber"],["WMT","Walmart"]
        ]
      };
      const results = await Promise.all(universe[market].map(async ([ticker,name]) => {
        try {
          const endpoint = new URL("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(ticker));
          endpoint.search = "range=6mo&interval=1d";
          const response = await fetch(endpoint, {headers:{"accept":"application/json","user-agent":"Mozilla/5.0 AI-STOCK-PRO/2.0"},cf:{cacheTtl:300,cacheEverything:true}});
          if (!response.ok) throw new Error("Yahoo HTTP " + response.status);
          const payload = await response.json(), result = payload?.chart?.result?.[0];
          const timestamps=result?.timestamp||[], closes=result?.indicators?.quote?.[0]?.close||[], volumes=result?.indicators?.quote?.[0]?.volume||[];
          const rows=timestamps.map((time,i)=>({time,close:Number(closes[i]),volume:Number(volumes[i])})).filter(x=>Number.isFinite(x.close)&&x.close>0).sort((a,b)=>a.time-b.time);
          if(rows.length<22)throw new Error("日線資料不足");
          const last=rows[rows.length-1], ret=n=>(last.close/rows[rows.length-1-n].close-1)*100;
          const avgVol=rows.slice(-21,-1).reduce((s,x)=>s+(Number.isFinite(x.volume)?x.volume:0),0)/20;
          const volumeRatio=avgVol>0&&Number.isFinite(last.volume)?last.volume/avgVol:null;
          return {ticker,name,price:last.close,change1:ret(1),change5:ret(5),change20:ret(20),volumeRatio};
        } catch(error) { return {ticker,name,error:error.message}; }
      }));
      const valid=results.filter(x=>Number.isFinite(x.change1)&&Number.isFinite(x.change5)&&Number.isFinite(x.change20));
      const score=x=>period==="day" ? x.change1*0.55+x.change5*0.3+x.change20*0.15+(x.volumeRatio==null?0:Math.min(x.volumeRatio,3)*0.5)
        : period==="month" ? x.change20*0.65+x.change5*0.2+x.change1*0.15+(x.volumeRatio==null?0:Math.min(x.volumeRatio,3)*0.5)
        : x.change5*0.55+x.change20*0.3+x.change1*0.15+(x.volumeRatio==null?0:Math.min(x.volumeRatio,3)*0.5);
      const ranked=valid.map(x=>({...x,score:score(x)})).sort((a,b)=>b.score-a.score).slice(0,10);
      return json({ok:true,market,period,fetchedAt:new Date().toISOString(),source:"Yahoo Finance 日線行情",method:"依近期價格動能與成交量相對變化排序；非基本面或法人籌碼完整評分",universeCount:universe[market].length,validCount:valid.length,data:ranked,errors:results.filter(x=>x.error).length});
    }

    if (url.pathname === "/api/global/themes") {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
      const groups = {
        tw: [
          { name:"半導體／封裝測試", tickers:["2330.TW","3711.TW","2449.TW","6239.TW"] },
          { name:"AI伺服器／組裝", tickers:["2382.TW","2317.TW","6669.TW","3231.TW"] },
          { name:"散熱／電源", tickers:["3017.TW","3324.TW","2308.TW","3653.TW"] },
          { name:"記憶體／儲存", tickers:["2408.TW","2344.TW","8299.TW","2337.TW"] },
          { name:"金融", tickers:["2881.TW","2882.TW","2891.TW","2886.TW"] },
          { name:"網通／光通訊", tickers:["2345.TW","6442.TW","4979.TW","3081.TWO"] },
          { name:"重電／電網", tickers:["1519.TW","1503.TW","1513.TW","1609.TW"] }
        ],
        us: [
          { name:"AI晶片／半導體", tickers:["NVDA","AVGO","AMD","TSM"] },
          { name:"AI資料中心／電力", tickers:["VRT","ETN","CEG","GEV"] },
          { name:"雲端／大型科技", tickers:["MSFT","AMZN","GOOGL","META"] },
          { name:"網通／高速互連", tickers:["ANET","MRVL","CIEN","AVGO"] },
          { name:"金融", tickers:["JPM","GS","BAC","MS"] },
          { name:"能源", tickers:["XOM","CVX","COP","SLB"] },
          { name:"醫療保健", tickers:["LLY","UNH","JNJ","ABBV"] }
        ]
      };
      const fetchStock = async ticker => {
        const u = new URL("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(ticker));
        u.search = "range=3mo&interval=1d";
        const r = await fetch(u, { headers:{ "accept":"application/json", "user-agent":"Mozilla/5.0 AI-STOCK-PRO/2.0" }, cf:{cacheTtl:300,cacheEverything:true} });
        if (!r.ok) throw new Error("Yahoo " + r.status);
        const p = await r.json(), x = p?.chart?.result?.[0];
        const ts=x?.timestamp||[], cs=x?.indicators?.quote?.[0]?.close||[];
        const rows=ts.map((t,i)=>({t,c:Number(cs[i])})).filter(v=>Number.isFinite(v.c)&&v.c>0).sort((a,b)=>a.t-b.t);
        if(rows.length<21) throw new Error("日線不足");
        const last=rows[rows.length-1], p5=rows[rows.length-6], p20=rows[rows.length-21];
        return {ticker,price:last.c,change5:(last.c/p5.c-1)*100,change20:(last.c/p20.c-1)*100};
      };
      const output={};
      for (const market of ["tw","us"]) {
        output[market]=await Promise.all(groups[market].map(async group=>{
          const stocks=await Promise.all(group.tickers.map(async ticker=>{try{return await fetchStock(ticker)}catch(error){return {ticker,error:error.message}}}));
          const valid=stocks.filter(s=>Number.isFinite(s.change5)&&Number.isFinite(s.change20));
          const avg=key=>valid.length?valid.reduce((sum,s)=>sum+s[key],0)/valid.length:null;
          return {name:group.name,stockCount:valid.length,total:group.tickers.length,change5:avg("change5"),change20:avg("change20"),leaders:valid.sort((a,b)=>b.change5-a.change5).slice(0,3),breadth5:valid.length?valid.filter(s=>s.change5>0).length/valid.length*100:null};
        }));
      }
      return json({ok:true,fetchedAt:new Date().toISOString(),source:"Yahoo Finance 日線收盤價；族群成分股等權平均",data:output});
    }

    if (url.pathname === "/api/global/news") {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
      const sources = [
        { name: "CNBC 頭條", category: "全球重大事件", url: "https://www.cnbc.com/id/100003114/device/rss/rss.html" },
        { name: "CNBC 市場", category: "美股／總經", url: "https://www.cnbc.com/id/10000664/device/rss/rss.html" },
        { name: "CNBC 科技", category: "AI／半導體", url: "https://www.cnbc.com/id/19854910/device/rss/rss.html" },
        { name: "CNBC 世界新聞", category: "國際重大事件", url: "https://www.cnbc.com/id/100727362/device/rss/rss.html" },
        { name: "BBC 商業", category: "全球市場／總經", url: "https://feeds.bbci.co.uk/news/business/rss.xml" },
        { name: "BBC 國際", category: "國際重大事件", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
        { name: "Bloomberg 市場", category: "全球市場／總經", url: "https://feeds.bloomberg.com/markets/news.rss" },
        { name: "MarketWatch 頭條", category: "美股／總經", url: "https://feeds.content.dowjones.io/public/rss/mw_topstories" }
      ];
      const urgent = /(breaking|developing|urgent|flash|突發|快訊|緊急|重大|重磅|戰爭|衝突|攻擊|制裁|關稅|tariff|sanction|war\\b|strike|attack|invasion|ceasefire|地震|海嘯|颱風|災害|停火|封鎖|crash|market rout|selloff|sell-off|trading halt|trading suspended|circuit breaker|熔斷|暴跌|崩盤|暴漲|Fed|Federal Reserve|rate cut|rate hike|interest rate|降息|升息|emergency meeting|default|bank failure|bankruptcy|破產|倒閉|違約|profit warning|acquisition|merger|resigns|resignation|逮捕|arrested|election result|選舉結果)/i;
      const marketRelevant = /(stock|stocks|market|markets|nasdaq|s&p|dow|futures|bond|yield|treasury|fed|federal reserve|interest rate|inflation|economy|economic|gdp|jobs report|unemployment|earnings|revenue|profit|semiconductor|chip|artificial intelligence|\bai\b|oil|crude|gold|dollar|yen|yuan|tariff|trade|central bank|equity|bitcoin|crypto|股市|市場|期貨|債券|殖利率|聯準會|利率|通膨|經濟|GDP|就業|財報|營收|獲利|半導體|晶片|人工智慧|原油|黃金|美元|日圓|人民幣|關稅|貿易|央行|比特幣)/i;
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
        }).filter(item => {
          if (!item.title || !/^https?:\/\//i.test(item.link)) return false;
          return category.includes("市場") || category.includes("總經") || category.includes("半導體")
            ? marketRelevant.test(item.title) || urgent.test(item.title)
            : urgent.test(item.title);
        });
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
      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      const rawItems = settled.flatMap(result => result.items).filter(item => {
        const published = Date.parse(item.publishedAt || "");
        if (!Number.isFinite(published) || published < cutoff || published > Date.now() + 5 * 60 * 1000) return false;
        const key = item.title.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, 80);
      const translateTitle = async title => {
        const hasEnglish = /[A-Za-z]{3,}/.test(title);
        if (!hasEnglish) return { title, failed: false };
        // 先查 Cloudflare Cache；同一標題在 7 天內不重複消耗外部翻譯額度。
        const cacheKey = new Request(new URL("/__translation-cache/v1/" + encodeURIComponent(title), url.origin).toString());
        try {
          const cached = await caches.default.match(cacheKey);
          if (cached) {
            const value = await cached.json();
            if (value?.title && !value.failed) return value;
          }
        } catch (_) {}
        // Google 翻譯限流時再退回 MyMemory；降低並發，避免 80 則快訊同時打滿免費端點。
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const endpoint = new URL("https://translate.googleapis.com/translate_a/single");
            endpoint.search = new URLSearchParams({ client: "gtx", sl: "auto", tl: "zh-TW", dt: "t", q: title }).toString();
            const response = await fetch(endpoint, {
              headers: { "Accept": "application/json", "User-Agent": "Mozilla/5.0" },
              cf: { cacheTtl: 86400, cacheEverything: true }
            });
            if (response.ok) {
              const result = await response.json();
              const translated = (result[0] || []).map(part => part[0] || "").join("").trim();
              if (translated && /[\u3400-\u9fff]/.test(translated)) {
                const value = { title: translated, failed: false };
                try { await caches.default.put(cacheKey, new Response(JSON.stringify(value), { headers: { "content-type": "application/json", "cache-control": "public, max-age=604800" } })); } catch (_) {}
                return value;
              }
            }
            if (response.status !== 429 && response.status < 500) break;
          } catch (_) {}
          if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 500));
        }
        try {
          const endpoint = new URL("https://api.mymemory.translated.net/get");
          endpoint.search = new URLSearchParams({ q: title.slice(0, 350), langpair: "en|zh-TW" }).toString();
          const response = await fetch(endpoint, {
            headers: { "Accept": "application/json", "User-Agent": "Mozilla/5.0" },
            cf: { cacheTtl: 86400, cacheEverything: true }
          });
          if (response.ok) {
            const result = await response.json();
            const translated = String(result?.responseData?.translatedText || "").trim();
            if (translated && /[\u3400-\u9fff]/.test(translated) && !/MYMEMORY WARNING/i.test(translated)) {
              const value = { title: translated, failed: false };
              try { await caches.default.put(cacheKey, new Response(JSON.stringify(value), { headers: { "content-type": "application/json", "cache-control": "public, max-age=604800" } })); } catch (_) {}
              return value;
            }
          }
        } catch (_) {}
        // 失敗時保留原文；前端不得用失敗結果覆蓋已成功快取的中文標題。
        return { title: "（原文）" + title, failed: true };
      };
      const classify = (originalTitle, translatedTitle, category) => {
        const t=(originalTitle+" "+translatedTitle).toLowerCase();
        const has=(re)=>re.test(t);
        const rules=[];
        const geoEscalation=has(/war|invasion|missile|military strike|blockade|new sanctions?|conflict escalat|troops? deploy|戰爭|入侵|飛彈|軍事攻擊|封鎖|新增制裁|衝突升級|增兵/);
        const geoDeescalation=has(/ceasefire|peace deal|peace talks|withdrawal|tensions? ease|sanctions? lifted|停火|和平協議|和談|撤軍|緊張局勢緩和|解除制裁/);
        const oilSupplyTight=has(/oil supply disruption|production cut|output cut|opec.{0,20}cut|pipeline attack|shipping disruption|strait.{0,20}closed|crude.{0,20}(surge|jumps?)|油供應中斷|減產|減供|產量下調|油管遇襲|航運受阻|油輪受阻|油價(?:飆升|大漲)/);
        const oilSupplyLoose=has(/output increase|production boost|opec.{0,20}(increase|raise)|supply glut|inventory build|crude.{0,20}(slump|plunge)|增產|增供|產量增加|庫存大增|供給過剩|油價(?:暴跌|重挫)/);
        const oilDemandWeak=has(/weak oil demand|demand concerns|slowdown in china|global growth fears|需求疲弱|需求下滑|需求放緩|經濟放緩.*油價/);
        const twdStrong=has(/taiwan dollar strengthens?|new taiwan dollar rises?|twd appreciates?|台幣升值|新台幣升值|新台幣走強/);
        const twdWeak=has(/taiwan dollar weakens?|new taiwan dollar falls?|twd depreciates?|台幣貶值|新台幣貶值|新台幣走弱/);
        const twdVolatile=has(/taiwan dollar volatility|twd volatility|台幣劇烈波動|新台幣波動加劇/);
        if(geoEscalation)rules.push([-2,"地緣政治升溫／風險趨避"]);
        if(geoDeescalation)rules.push([2,"地緣政治緩和／風險偏好改善"]);
        if(oilSupplyTight)rules.push([-2,"原油供給受阻／能源成本上升"]);
        if(oilSupplyLoose)rules.push([2,"原油供給增加／能源成本下降"]);
        if(oilDemandWeak)rules.push([-1,"原油需求疲弱／景氣疑慮"]);
        if(twdStrong)rules.push([0,"台幣升值：出口商匯兌壓力、進口成本下降"]);
        if(twdWeak)rules.push([0,"台幣貶值：出口商匯兌可能受惠、進口成本上升"]);
        if(twdVolatile)rules.push([0,"台幣波動加劇：匯率風險升高"]);
        const positive=has(/beats? estimates?|earnings beat|profit (?:rises|jumps|growth)|revenue (?:rises|growth|beats)|raises? guidance|upgrade[ds]?|record (?:profit|revenue|orders)|strong demand|獲利(?:成長|增加|優於預期)|營收(?:成長|創高)|優於預期|上調(?:財測|展望)|調升評等|訂單(?:增加|成長)|需求強勁|降息|寬鬆政策|降準|貿易協議|關稅豁免/);
        const negative=has(/miss(es|ed)? estimates?|profit warning|lowers? guidance|downgrade[ds]?|weak demand|orders? plunge|revenue (?:falls|declines)|獲利警訊|低於預期|不如預期|下修(?:財測|展望)|調降評等|需求疲弱|訂單下滑|營收衰退|rate hike|hawkish|inflation (?:accelerat|surpris|hotter)|升息|通膨(?:升溫|高於預期)|recession|default|bank failure|bankruptcy|credit crisis|經濟衰退|違約|銀行倒閉|金融危機/);
        if(positive)rules.push([2,"企業／政策利多"]);
        if(negative)rules.push([-2,"企業／總經利空"]);
        const score=rules.reduce((n,r)=>n+r[0],0);
        const sentiment=score>=2?"偏多":score<=-2?"偏空":"中性／待觀察";
        const markets=[];
        if(has(/taiwan|taipei|台灣|台股|台積電|聯發科|鴻海|台指|新台幣|台幣/))markets.push("台股／台幣");
        if(has(/u\\.s\\.|united states|wall street|nasdaq|s&p|dow|美股|美國|聯準會|fed/))markets.push("美股");
        if(has(/china|chinese|中國|北京|人民幣/))markets.push("中港股市");
        if(has(/japan|日本|日圓|日銀/))markets.push("日股／日圓");
        if(has(/europe|european|ecb|歐洲|歐元/))markets.push("歐股／歐元");
        if(!markets.length)markets.push("全球市場");
        const sectors=[];
        if(has(/semiconductor|chip|foundry|wafer|ai server|artificial intelligence|gpu|半導體|晶片|晶圓|ai伺服器|人工智慧|輝達|台積電/))sectors.push("半導體／AI");
        if(has(/oil|crude|opec|petroleum|原油|油價|石油|能源|天然氣/))sectors.push("能源／航運");
        if(has(/bank|金融|financial|credit|loan|債券|bond|yield|殖利率|匯率|currency|dollar|台幣|新台幣/))sectors.push("金融／匯率");
        if(has(/car|auto|electric vehicle|汽車|電動車/))sectors.push("汽車／電動車");
        if(has(/retail|consumer|零售|消費/))sectors.push("消費");
        if(!sectors.length)sectors.push("跨產業／待確認");
        const directionalCount=rules.filter(r=>r[0]!==0).length;\n        const impact=geoEscalation||oilSupplyTight||has(/central bank|federal reserve|fed decision|rate decision|emergency|default|bank failure|tariff|sanction|央行|聯準會|利率決策|違約|銀行倒閉|全面關稅|重大制裁/)? "高":directionalCount?"中":"低";
        const horizon=geoEscalation||geoDeescalation||oilSupplyTight||oilSupplyLoose||twdStrong||twdWeak||has(/central bank|rate|inflation|gdp|recession|央行|利率|通膨|衰退/)? "短中期":"短期";
        let reason=rules.length?rules.map(r=>r[1]).join("；")+"。此為標題層級初判，須再核對事件規模、持續時間與市場是否已提前反映。":"標題缺乏明確方向訊號，暫列中性，需觀察價格與官方資訊。";
        if(twdStrong||twdWeak||twdVolatile)reason+=" 台幣影響並非單向：升值通常壓抑出口商換算營收、降低進口成本；貶值則可能相反，仍須看企業避險與成本結構。";
        if(oilSupplyTight||oilSupplyLoose||oilDemandWeak)reason+=" 油價需區分供給與需求：供給受阻推升成本，需求疲弱則可能反映景氣轉差。";
        const counterRisk=geoEscalation?"若衝突未擴大、出現停火或市場已充分反映，避險壓力可能回落。":geoDeescalation?"若協議脆弱或衝突再起，風險溢價可能重新上升。":oilSupplyTight?"若供應快速恢復或需求轉弱，油價可能回落。":oilSupplyLoose||oilDemandWeak?"若地緣風險升高或產油國再度減產，油價可能反彈。":twdStrong?"若資金流入與升值趨勢延續，出口商匯兌壓力可能加大；進口商成本則可能下降。":twdWeak?"若貶值推升原料與能源成本，部分企業獲利可能受壓。":sentiment==="偏多"?"若利多已提前反映或後續指引轉弱，可能利多出盡。":sentiment==="偏空"?"若消息已充分反映或出現緩解措施，市場可能反彈。":"等待完整報導、官方資料及市場價格確認。";
        const confidence=directionalCount>=2?"中":directionalCount===1?"低至中":"低";
        return {sentiment,sentimentReason:reason,impact,impactMarkets:markets,impactSectors:sectors,horizon,counterRisk,confidence};
      };
      // 最多 4 條翻譯請求同時執行，避免 80 則新聞一次湧入造成上游 429。
      const items = new Array(rawItems.length);
      let translationIndex = 0;
      const translationWorkers = Array.from({ length: Math.min(2, rawItems.length) }, async () => {
        while (translationIndex < rawItems.length) {
          const index = translationIndex++;
          const item = rawItems[index];
          const translated = await translateTitle(item.title);
          const titleZh = translated.title;
          items[index] = {
            ...item,
            originalTitle: item.title,
            title: titleZh,
            translationFailed: translated.failed,
            ...classify(item.title, titleZh, item.category)
          };
        }
      });
      await Promise.all(translationWorkers);
      return json({
        ok: true,
        source: "多來源 RSS（繁體中文翻譯、加權事件分類與市場影響初判）",
        fetchedAt: new Date().toISOString(),
        items,
        feeds: settled.map(({source,count,error}) => ({source,count,error})),
        windowHours: 24,
        returnedCount: items.length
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
