const WATCH={tw:[{s:"2330",n:"台積電"},{s:"2449",n:"京元電子"},{s:"2317",n:"鴻海"},{s:"2382",n:"廣達"}],us:[{s:"NVDA",n:"NVIDIA"},{s:"GOOGL",n:"Alphabet"},{s:"AVGO",n:"Broadcom"},{s:"VRT",n:"Vertiv"}]};
const charts={};
function el(id){return document.getElementById(id)}
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function stockShell(m,s){
 const item=WATCH[m].find(x=>x.s===s.toUpperCase())||{s:s.toUpperCase(),n:"自訂觀察標的"};
 el(m+"-stock").innerHTML='<div class="stock-card"><article class="panel"><div class="stock-main"><div><div class="symbol">'+esc(item.s)+'</div><div class="company">'+esc(item.n)+'</div></div><div><div class="price" id="'+m+'-price">等待行情</div><div class="change" id="'+m+'-change">尚未取得資料</div></div></div><div class="data-meta" id="'+m+'-meta">資料來源：尚未連接｜時間：—</div><div class="health"><div><span>基本面</span><b>待接資料</b><span>財報與估值</span></div><div><span>籌碼面</span><b>待接資料</b><span>法人與成交</span></div><div><span>技術面</span><b>待計算</b><span>依歷史 OHLC 計算</span></div></div><p class="notice">目前不顯示模擬價格或假評分。取得合法行情及財務／籌碼資料後才會產生診斷。</p></article><article class="panel chart-panel"><div class="panel-title"><div><p class="eyebrow">TRADINGVIEW-STYLE CHART</p><h2>OHLC K 線與技術指標</h2></div><span class="tag amber" id="'+m+'-chart-status">等待資料</span></div><div class="chart-tools"><div class="intervals"><button class="interval-btn active" data-interval="1d" data-market="'+m+'">日線</button><button class="interval-btn" data-interval="1w" data-market="'+m+'">週線</button><button class="interval-btn" data-interval="1m" data-market="'+m+'">月線</button></div><div class="indicator-toggles"><label><input type="checkbox" data-indicator="ma20" checked> MA20</label><label><input type="checkbox" data-indicator="ma60" checked> MA60</label><label><input type="checkbox" data-indicator="rsi"> RSI14</label></div></div><div id="'+m+'-candles" class="tv-chart"></div><div id="'+m+'-rsi" class="rsi-chart hidden"></div><div class="chart-legend">TradingView Lightweight Charts · OHLC、成交量、MA20／MA60、RSI14</div></article></div>';
 if(m==="tw"){el("tw-candles").innerHTML='<div class="chart-empty"><b>台股圖表已改為點選載入</b><small>選擇上方「日線、週線或月線」即可開啟 TradingView 圖表；暫時不呼叫 Fugle API。</small></div>';el("tw-chart-status").textContent="待點選載入";el("tw-price").textContent="請由圖表查看";el("tw-change").textContent="TradingView 價格資訊依交易所授權";el("tw-meta").textContent="台股圖表：點選日／週／月線後載入";}else{loadBars(m,item.s,"1d");}
}
function average(bars,p){return bars.map((b,i)=>i+1<p?null:{time:b.time,value:bars.slice(i-p+1,i+1).reduce((a,x)=>a+x.close,0)/p}).filter(Boolean)}
function calcRsi(bars,p){let out=[],g=0,l=0;for(let i=1;i<bars.length;i++){let d=bars[i].close-bars[i-1].close;g+=Math.max(d,0);l+=Math.max(-d,0);if(i>=p){if(i>p){let old=bars[i-p].close-bars[i-p-1].close;g-=Math.max(old,0);l-=Math.max(-old,0)}out.push({time:bars[i].time,value:100-100/(1+(l===0?100:g/l))})}}return out}
function resolveSymbol(m,input){
 const raw=String(input||"").trim().toUpperCase();
 const byName=WATCH[m].find(x=>x.s===raw||x.n.toUpperCase()===raw);
 const symbol=byName?byName.s:raw.replace(/\s+/g,"");
 if(m==="tw"){
  if(symbol.includes(":"))return symbol;
  if(/\.TWO$/.test(symbol))return "TPEX:"+symbol.replace(/\.TWO$/,"");
  if(/\.TW$/.test(symbol))return "TWSE:"+symbol.replace(/\.TW$/,"");
  const tpexSymbols=new Set(["6488"]);
  return (tpexSymbols.has(symbol)?"TPEX:":"TWSE:")+symbol;
 }
 if(symbol.includes(":"))return symbol;
 const exchange=({VRT:"NYSE",TSM:"NYSE",NVDA:"NASDAQ",GOOGL:"NASDAQ",AVGO:"NASDAQ",MRVL:"NASDAQ"})[symbol]||"NASDAQ";
 return exchange+":"+symbol;
}
const quoteTimers={};
let twActiveInterval="1d";
async function updateTwQuote(symbol){
 const r=await fetch("/api/market/tw/quote?symbol="+encodeURIComponent(symbol),{cache:"no-store"});
 const q=await r.json();
 if(!r.ok)throw new Error(q.error||"Fugle 報價讀取失敗");
 const price=q.lastPrice??q.closePrice;
 el("tw-price").textContent=price==null?"尚無成交價":Number(price).toLocaleString("zh-TW",{maximumFractionDigits:2});
 const change=q.change??(q.previousClose!=null&&price!=null?price-q.previousClose:null);
 const pct=q.changePercent;
 el("tw-change").textContent=change==null?"報價已取得":(change>0?"+":"")+Number(change).toFixed(2)+(pct==null?"":" ("+Number(pct).toFixed(2)+"%)");
 const bids=(q.bids||[]).slice(0,5).map(x=>x.price).join(" / ");
 const asks=(q.asks||[]).slice(0,5).map(x=>x.price).join(" / ");
 el("tw-meta").textContent="Fugle 即時報價｜更新："+(q.lastUpdated?new Date(q.lastUpdated).toLocaleTimeString("zh-TW"):"—")+(bids||asks?"｜買 "+(bids||"—")+"｜賣 "+(asks||"—"):"");
 if(twActiveInterval==="1d"&&charts.tw?.candle&&q.lastPrice!=null&&q.openPrice!=null){const day=String(q.date||new Date().toISOString()).slice(0,10);charts.tw.candle.update({time:day,open:Number(q.openPrice),high:Number(q.highPrice??q.lastPrice),low:Number(q.lowPrice??q.lastPrice),close:Number(q.lastPrice)});}
 return q;
}
async function loadBars(m,s,interval){
 const root=el(m+"-candles");
 if(m==="us"||m==="tw"){
  const tvSymbol=resolveSymbol(m,s),period=interval==="1w"?"1W":interval==="1m"?"1M":"1D";
  const params=new URLSearchParams({symbol:tvSymbol,interval:period,theme:"dark",style:"1",locale:"zh_TW",toolbarbg:"101a2a",hide_top_toolbar:"0",hide_side_toolbar:"0",allow_symbol_change:"1",save_image:"0",details:"1",hotlist:"0",calendar:"0",withdateranges:"1"});
  root.innerHTML="";
  const frame=document.createElement("iframe");frame.className="tradingview-frame";frame.title="TradingView "+tvSymbol+" K線圖";frame.src="https://www.tradingview.com/widgetembed/?"+params.toString();frame.loading="lazy";frame.referrerPolicy="strict-origin-when-cross-origin";frame.allowFullscreen=true;root.appendChild(frame);
  el(m+"-chart-status").textContent="TradingView";el(m+"-price").textContent="以圖表報價為準";el(m+"-change").textContent="資料可能延遲，依交易所授權";el(m+"-meta").textContent="圖表代號："+tvSymbol+"｜TradingView 嵌入圖表，非保證即時";
  return;
 }
 const symbol=String(s||"").trim().toUpperCase();
 twActiveInterval=interval;
 root.innerHTML='<div class="chart-loading">正在載入 Fugle 台股行情…</div>';
 el("tw-chart-status").textContent="Fugle 載入中";
 try{
  const response=await fetch("/api/market/tw/bars?symbol="+encodeURIComponent(symbol)+"&interval="+encodeURIComponent(interval),{cache:"no-store"});
  const payload=await response.json();
  if(!response.ok)throw new Error(payload.error||"歷史 K 線讀取失敗");
  const bars=(payload.data||[]).map(b=>({time:b.date.slice(0,10),open:Number(b.open),high:Number(b.high),low:Number(b.low),close:Number(b.close),volume:Number(b.volume||0)})).filter(b=>Number.isFinite(b.close));
  if(!bars.length)throw new Error("目前沒有可顯示的 K 線資料");
  draw("tw",bars);
  el("tw-chart-status").textContent="Fugle "+({ "1d":"日線","1w":"週線","1m":"月線"}[interval]||"行情");
  const q=await updateTwQuote(symbol);
  const today=q.date?String(q.date).slice(0,10):new Date().toISOString().slice(0,10);
  if(interval==="1d"&&q.lastPrice!=null){
   const last=bars[bars.length-1];
   if(last.time===today){last.close=Number(q.lastPrice);last.high=Math.max(last.high,Number(q.highPrice??q.lastPrice));last.low=Math.min(last.low,Number(q.lowPrice??q.lastPrice));}
   else if(q.openPrice!=null){bars.push({time:today,open:Number(q.openPrice),high:Number(q.highPrice??q.lastPrice),low:Number(q.lowPrice??q.lastPrice),close:Number(q.lastPrice),volume:Number(q.total?.tradeVolume||0)});}
   draw("tw",bars);
  }
  if(quoteTimers.tw)clearInterval(quoteTimers.tw);
  quoteTimers.tw=setInterval(()=>updateTwQuote(symbol).catch(err=>{el("tw-chart-status").textContent="報價更新失敗";console.error(err)}),15000);
 }catch(error){
  console.error("Fugle Taiwan market data error:",error);
  root.innerHTML='<div class="chart-loading">台股行情載入失敗：'+esc(error.message)+'。請確認 Cloudflare 已部署 Worker，且 FUGLE_API_KEY Secret 已設定。</div>';
  el("tw-chart-status").textContent="行情載入失敗";
 }
}
function draw(m,bars){
 let root=el(m+"-candles"),rr=el(m+"-rsi");root.innerHTML="";rr.innerHTML="";
 if(charts[m]){charts[m].price.remove();charts[m].rsi.remove()}
 let price=LightweightCharts.createChart(root,{width:root.clientWidth,height:340,layout:{background:{color:"#101a2a"},textColor:"#aebdd0"},grid:{vertLines:{color:"#26364d"},horzLines:{color:"#26364d"}},timeScale:{timeVisible:true,borderColor:"#26364d"}});
 let candle=price.addSeries(LightweightCharts.CandlestickSeries,{upColor:"#ff647c",downColor:"#36c99a",borderUpColor:"#ff647c",borderDownColor:"#36c99a",wickUpColor:"#ff647c",wickDownColor:"#36c99a"});
 candle.setData(bars.map(({time,open,high,low,close})=>({time,open,high,low,close})));
 let vol=price.addSeries(LightweightCharts.HistogramSeries,{priceFormat:{type:"volume"},priceScaleId:"volume"});vol.priceScale().applyOptions({scaleMargins:{top:.82,bottom:0}});
 vol.setData(bars.map(b=>({time:b.time,value:b.volume,color:b.close>=b.open?"rgba(255,100,124,.45)":"rgba(54,201,154,.45)"})));
 let ma20=price.addSeries(LightweightCharts.LineSeries,{color:"#f5c15d",lineWidth:2,priceLineVisible:false,lastValueVisible:false}),ma60=price.addSeries(LightweightCharts.LineSeries,{color:"#65b9ff",lineWidth:2,priceLineVisible:false,lastValueVisible:false});
 ma20.setData(average(bars,20));ma60.setData(average(bars,60));
 let rsi=LightweightCharts.createChart(rr,{width:rr.clientWidth,height:135,layout:{background:{color:"#101a2a"},textColor:"#aebdd0"},grid:{vertLines:{color:"#26364d"},horzLines:{color:"#26364d"}}});
 let rs=rsi.addSeries(LightweightCharts.LineSeries,{color:"#b18cff",lineWidth:2,priceLineVisible:false});rs.setData(calcRsi(bars,14));
 root.parentElement.querySelectorAll("[data-indicator]").forEach(x=>x.addEventListener("change",()=>{if(x.dataset.indicator==="ma20")ma20.applyOptions({visible:x.checked});if(x.dataset.indicator==="ma60")ma60.applyOptions({visible:x.checked});if(x.dataset.indicator==="rsi")rr.classList.toggle("hidden",!x.checked)}));
 new ResizeObserver(()=>{price.applyOptions({width:root.clientWidth});rsi.applyOptions({width:rr.clientWidth})}).observe(root);
 charts[m]={price,rsi,candle};price.timeScale().fitContent();rsi.timeScale().fitContent();
}
function init(m){
 let input=el(m+"-symbol");stockShell(m,input.value.trim());
 el(m+"-ranking").innerHTML='<div class="empty-state">真實行情、財報及籌碼資料接通並完成品質檢查後，才會產生日／週／中期觀察名單。</div>';
 el(m+"-themes").innerHTML='<div class="empty-state">待接入真實成交量、產業分類及資金資料；目前不顯示示意強度分數。</div>';
 el(m+"-search").addEventListener("click",()=>stockShell(m,input.value.trim()||"—"));
 input.addEventListener("keydown",event=>{if(event.key==="Enter")stockShell(m,input.value.trim()||"—")});
 document.querySelectorAll("#"+m+" [data-symbol]").forEach(b=>b.addEventListener("click",()=>{input.value=b.dataset.symbol;stockShell(m,b.dataset.symbol)}));
 document.querySelectorAll("#"+m+" [data-interval]").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll("#"+m+" [data-interval]").forEach(x=>x.classList.remove("active"));b.classList.add("active");loadBars(m,input.value.trim(),b.dataset.interval)}));
}
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));document.querySelectorAll(".page").forEach(x=>x.classList.remove("active"));b.classList.add("active");el(b.dataset.tab).classList.add("active")}));

function formatGlobalNumber(value){
 return Number(value).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
}
function renderGlobalBrief(data){
 const byId=Object.fromEntries(data.map(item=>[item.id,item]));
 const valid=id=>byId[id]?.changePercent!=null&&Number.isFinite(Number(byId[id].changePercent));
 const pct=id=>Number(byId[id].changePercent);
 const five=id=>byId[id]?.fiveDayChangePercent!=null&&Number.isFinite(Number(byId[id].fiveDayChangePercent))?Number(byId[id].fiveDayChangePercent):null;
 const usIds=["nqf"].filter(valid);
 const usAvg=usIds.length?usIds.reduce((sum,id)=>sum+pct(id),0)/usIds.length:null;
 const usText=usAvg===null?"那斯達克期貨：資料不足":"那斯達克期貨："+(usAvg>0?"+":"")+usAvg.toFixed(2)+"%";
 const twText=valid("tw")?"台股現貨："+(pct("tw")>0.15?"偏強":pct("tw")< -0.15?"偏弱":"震盪")+"（"+(pct("tw")>0?"+":"")+pct("tw").toFixed(2)+"%）":"台股現貨：資料不足";
 const soxText=valid("txf")?"台指期全："+(pct("txf")>0?"+":"")+pct("txf").toFixed(2)+"%":"台指期全：資料不足";
 const vixLevel=valid("vix")?Number(byId.vix.price):null;
 const risk=vixLevel===null?"VIX：資料不足":vixLevel>=30?"VIX 高於 30，市場壓力偏高":vixLevel>=25?"VIX 高於 25，波動風險升高":pct("vix")>=8?"VIX 單日明顯上升，避險情緒升溫":pct("vix")<=-8?"VIX 明顯回落，避險情緒降溫":"VIX 水準與日變化未顯示明顯警訊";
 const twdStrength=valid("twdneer")?(pct("twdneer")>=0.15?"台幣指數上升，台幣相對貿易夥伴走強":pct("twdneer")<=-0.15?"台幣指數下降，台幣相對貿易夥伴走弱":"台幣指數變動不大"):"台幣 NEER：資料不足";
 const fiveIds=["nqf"].filter(id=>five(id)!==null);
 const fiveAvg=fiveIds.length?fiveIds.reduce((sum,id)=>sum+five(id),0)/fiveIds.length:null;
 const fiveText=fiveAvg===null?"那斯達克期貨五日動能：資料不足":"那斯達克期貨五日變化 "+(fiveAvg>0?"+":"")+fiveAvg.toFixed(2)+"%";
 const alerts=[];
 if(valid("txf")&&pct("txf")<=-1.5)alerts.push("台指期全單日跌幅達 1.5% 以上");
 if(valid("nqf")&&pct("nqf")<=-2)alerts.push("那斯達克期全單日跌幅達 2% 以上");
 
 if(valid("tw")&&pct("tw")<=-2)alerts.push("台灣加權指數單日跌幅達 2% 以上");
 if(valid("vix")&&vixLevel>=25)alerts.push("VIX 已達 25，波動風險升高");
 if(valid("vix")&&pct("vix")>=10)alerts.push("VIX 單日上升 10% 以上");
 if(valid("twdneer")&&pct("twdneer")<=-0.5)alerts.push("台幣指數明顯走弱");
 let stance="中性觀望",stanceClass="neutral",stanceWhy="不同市場交易時間不一致，應分開觀察；目前訊號未形成明確共識。";
 if(usAvg!==null&&usAvg>=0.5&&(vixLevel===null||vixLevel<25)){stance="那斯達克期貨偏強";stanceClass="positive";stanceWhy="那斯達克期貨上漲，且 VIX 未達高波動門檻；台指期另行觀察。";}
 else if((usAvg!==null&&usAvg<=-1)||(vixLevel!==null&&vixLevel>=25)){stance="那斯達克期貨／風險情緒偏弱";stanceClass="caution";stanceWhy="那斯達克期貨走弱或 VIX 偏高；台指期另行觀察。";}
 const host=el("global-market-brief");if(!host)return;
 host.innerHTML='<div class="brief-top"><b>全球市場方向與風險判讀</b><span>分市場判讀，避免混用不同交易日；非投資建議</span></div><div class="market-stance '+stanceClass+'"><div><small>美股風險偏好</small><strong>'+stance+'</strong></div><p>'+stanceWhy+'</p></div><div class="brief-grid">'+[usText,twText,soxText].map(line=>'<div class="brief-item">'+esc(line)+'</div>').join("")+'</div><div class="brief-risk"><b>美股五日動能：</b>'+esc(fiveText)+'<br><b>波動風險：</b>'+esc(risk)+'<br><b>台幣指數環境：</b>'+esc(twdStrength)+'</div><div class="market-alerts"><b>市場警示</b>'+(alerts.length?'<ul>'+alerts.map(x=>'<li>'+esc(x)+'</li>').join("")+'</ul>':'<p>目前未觸發預設的劇烈波動警示。</p>')+'</div>';
}
let globalQuoteTimer=null,globalQuoteClockTimer=null,globalQuoteLastChecked=0,globalQuoteLoading=false;
const GLOBAL_QUOTE_REFRESH_MS=15000;
function updateGlobalQuoteClock(){
 const status=el("global-data-status");if(!status)return;
 if(!globalQuoteLastChecked){status.textContent="行情資料載入中…";return;}
 const elapsed=Math.max(0,Math.floor((Date.now()-globalQuoteLastChecked)/1000));
 status.textContent="行情檢查時間："+new Date(globalQuoteLastChecked).toLocaleTimeString("zh-TW",{hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false})+"｜距上次檢查 "+elapsed+" 秒｜每 15 秒自動檢查一次（非保證即時報價）";
}
async function loadGlobalQuotes(){
 if(globalQuoteLoading)return;
 globalQuoteLoading=true;
 const status=el("global-data-status");
 try{
  const response=await fetch("/api/global/markets",{cache:"no-store"});
  const payload=await response.json();
  if(!response.ok||!payload.ok)throw new Error(payload.error||"全球行情服務暫時無法使用");
  const usable=(payload.data||[]).filter(item=>!item.error);
  renderGlobalBrief(usable);
  (payload.data||[]).forEach(item=>{
   const host=el("global-quote-"+item.id);if(!host)return;
   if(item.error){host.innerHTML='<span class="quote-unavailable">暫時無法取得報價</span><small class="quote-five-day">'+esc(item.error)+'</small>';return;}
   const positive=Number(item.change)>=0;
   const change=item.change==null?"—":(item.id==="twdneer"?"月變動 ":"")+(positive?"+":"")+formatGlobalNumber(item.change);
   const pct=item.changePercent==null?"—":(positive?"+":"")+Number(item.changePercent).toFixed(2)+"%";
   const subline=item.id==="tw"?(item.marketState==="REGULAR"?"證交所盤中行情 · "+(item.dataDate||"日期未提供")+" "+(item.marketTime||""):"證交所官方收盤 · "+(item.dataDate||"日期未提供")):item.id==="twdneer"?(item.source||"BIS NEER")+" · "+(item.dataDate||"日期未提供")+" · 月頻指數（2020=100，非即時匯率）":(item.marketTimeISO?"資料時間 "+new Date(item.marketTimeISO).toLocaleString("zh-TW",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false})+" · "+({REGULAR:"交易中",PRE:"盤前",POST:"盤後",CLOSED:"已收盤"}[item.marketState]||"時間狀態未知"):"資料時間未提供");
   host.innerHTML='<strong>'+formatGlobalNumber(item.price)+'</strong><span class="'+(positive?"quote-up":"quote-down")+'">'+change+' ('+pct+')<small class="quote-five-day">'+esc(subline)+'</small></span>';
  });
  globalQuoteLastChecked=Date.now();updateGlobalQuoteClock();
 }catch(error){
  console.error("Global market data error:",error);
  globalQuoteLastChecked=Date.now();if(status)status.textContent="全球行情暫時無法取得｜上次檢查 "+new Date(globalQuoteLastChecked).toLocaleTimeString("zh-TW",{hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false})+"｜15 秒後重試";
  ["txf","nqf","tw","sox","vix","twdneer"].forEach(id=>{const host=el("global-quote-"+id);if(host)host.innerHTML='<span class="quote-unavailable">報價暫不可用</span>'});
 }finally{globalQuoteLoading=false;}
}
let globalNewsTimer=null;
function renderGlobalNews(items){
 const host=el("global-news-feed");if(!host)return;
 if(!items.length){host.innerHTML='<div class="empty-state">目前沒有符合重大事件條件的快訊。系統仍會每分鐘檢查來源；沒有快訊不代表市場沒有變化。</div>';return;}
 host.innerHTML=items.map(item=>{
  const date=item.publishedAt?new Date(item.publishedAt):null;
  const validDate=date&&!Number.isNaN(date.getTime());
  const time=validDate?date.toLocaleString("zh-TW",{month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}):"時間未提供";
  const tone=item.sentiment==="偏多"?"bullish":item.sentiment==="偏空"?"bearish":"neutral";
  const original=item.originalTitle&&item.originalTitle!==item.title?'<details class="news-original"><summary>查看英文原文</summary><p>'+esc(item.originalTitle)+'</p></details>':"";
  return '<article class="live-news-item flash-news-item"><div class="live-news-meta"><span class="flash-badge">重大快訊</span><span class="news-category">'+esc(item.category||"全球重大事件")+'</span><time>'+esc(time)+'</time></div><a class="news-title-zh" href="'+esc(item.link)+'" target="_blank" rel="noopener noreferrer">'+esc(item.title)+'</a><div class="news-verdict '+tone+'"><b>'+esc(item.sentiment||"中性／待觀察")+'</b><span>'+esc(item.sentimentReason||"自動關鍵字初判")+'</span></div>'+original+'<div class="news-source">來源：'+esc(item.source||"CNBC")+'</div></article>';
 }).join("");
}
async function loadGlobalNews(){
 const host=el("global-news-feed"),stamp=el("global-news-updated"),button=el("global-news-refresh");
 if(button)button.disabled=true;
 if(host&& !host.dataset.loaded)host.innerHTML='<div class="empty-state">正在取得最新市場快訊…</div>';
 try{
  const response=await fetch("/api/global/news",{cache:"no-store"});
  const payload=await response.json();
  if(!response.ok||!payload.ok)throw new Error(payload.error||"新聞服務暫時無法使用");
  renderGlobalNews(payload.items||[]);
  if(stamp)stamp.textContent="最後檢查 "+new Date(payload.fetchedAt||Date.now()).toLocaleString("zh-TW",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false});
  if(host)host.dataset.loaded="1";
 }catch(error){
  console.error("Global news error:",error);
  if(host)host.innerHTML='<div class="empty-state">快訊暫時無法載入，請稍後再試。<br>'+esc(error.message)+'</div>';
  if(stamp)stamp.textContent="更新失敗";
 }finally{if(button)button.disabled=false;}
}
function initGlobal(){
 loadGlobalQuotes();
 if(globalQuoteTimer)clearInterval(globalQuoteTimer);
 if(globalQuoteClockTimer)clearInterval(globalQuoteClockTimer);
 globalQuoteTimer=setInterval(loadGlobalQuotes,GLOBAL_QUOTE_REFRESH_MS);
 globalQuoteClockTimer=setInterval(updateGlobalQuoteClock,1000);
 loadGlobalNews();
 const refresh=el("global-news-refresh");
 if(refresh)refresh.addEventListener("click",loadGlobalNews);
 if(globalNewsTimer)clearInterval(globalNewsTimer);
 globalNewsTimer=setInterval(loadGlobalNews,60*1000);
}

initGlobal();init("tw");init("us");
