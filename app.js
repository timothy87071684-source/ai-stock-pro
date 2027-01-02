const WATCH={tw:[{s:"2330",n:"台積電"},{s:"2449",n:"京元電子"},{s:"2317",n:"鴻海"},{s:"2382",n:"廣達"}],us:[{s:"NVDA",n:"NVIDIA"},{s:"GOOGL",n:"Alphabet"},{s:"AVGO",n:"Broadcom"},{s:"VRT",n:"Vertiv"}]};
const charts={};
function el(id){return document.getElementById(id)}
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function stockShell(m,s){
 const item=WATCH[m].find(x=>x.s===s.toUpperCase())||{s:s.toUpperCase(),n:"自訂觀察標的"};
 el(m+"-stock").innerHTML='<div class="stock-card"><article class="panel"><div class="stock-main"><div><div class="symbol">'+esc(item.s)+'</div><div class="company">'+esc(item.n)+'</div></div><div><div class="price" id="'+m+'-price">等待行情</div><div class="change" id="'+m+'-change">尚未取得資料</div></div></div><div class="data-meta" id="'+m+'-meta">資料來源：尚未連接｜時間：—</div><div id="'+m+'-diagnosis" class="diagnosis"><div class="diagnosis-loading">正在載入基本面、籌碼面與技術面分析…</div></div></article><article class="panel chart-panel"><div class="panel-title"><div><p class="eyebrow">TRADINGVIEW-STYLE CHART</p><h2>OHLC K 線與技術指標</h2></div><span class="tag amber" id="'+m+'-chart-status">等待資料</span></div><div class="chart-tools"><div class="intervals"><button class="interval-btn active" data-interval="1d" data-market="'+m+'">日線</button><button class="interval-btn" data-interval="1w" data-market="'+m+'">週線</button><button class="interval-btn" data-interval="1m" data-market="'+m+'">月線</button></div><div class="indicator-toggles"><label><input type="checkbox" data-indicator="ma20" checked> MA20</label><label><input type="checkbox" data-indicator="ma60" checked> MA60</label><label><input type="checkbox" data-indicator="rsi"> RSI14</label></div></div><div id="'+m+'-candles" class="tv-chart"></div><div id="'+m+'-rsi" class="rsi-chart hidden"></div><div class="chart-legend">TradingView Lightweight Charts · OHLC、成交量、MA20／MA60、RSI14</div></article></div>';
 loadDiagnosis(m,item.s);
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
function renderDiagnosis(m,payload){
 const host=el(m+"-diagnosis");if(!host)return;
 if(!payload||!payload.ok){host.innerHTML='<div class="diagnosis-loading">健診資料暫時無法取得：'+esc(payload?.error||"請稍後重試")+'</div>';return;}
 const f=payload.fundamental||{},c=payload.chips||{},t=payload.technical||{};
 const score=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v))?Math.round(Number(v))+" / 100":"尚未評分";
 const metric=(label,value)=>'<div class="diagnosis-metric"><span>'+label+'</span><b>'+esc(value==null?"—":value)+'</b></div>';
 const card=(kind,title,scoreText,desc,body)=>'<section class="diagnosis-card"><div class="diagnosis-card-head"><div><small>'+kind+'</small><h3>'+title+'</h3></div><b class="diagnosis-score">'+scoreText+'</b></div><p>'+desc+'</p><div class="diagnosis-metrics">'+body+'</div></section>';
 const techBody=metric("收盤價",t.price)+metric("MA5 / MA20",t.ma5+" / "+t.ma20)+metric("MA60",t.ma60)+metric("RSI(14)",t.rsi14)+metric("MACD",t.macd)+metric("成交量／20日均量",t.volumeRatio==null?"—":t.volumeRatio+" 倍")+metric("近 5 日報酬",t.change5==null?"—":t.change5+"%")+metric("近 20 日報酬",t.change20==null?"—":t.change20+"%");
 const fundamentalBody=metric("本益比",f.pe)+metric("股價淨值比",f.pb)+metric("殖利率",f.dividendYield)+metric("營收年增率",f.revenueYoY)+metric("EPS／獲利趨勢",f.epsTrend);
 const chipsBody=metric("外資最近交易日",c.foreign5)+metric("投信最近交易日",c.trust5)+metric("自營商最近交易日",c.dealer5)+metric("融資變化",c.margin)+metric("融券變化",c.short);
 host.innerHTML='<div class="diagnosis-overview"><b>個股健診摘要</b><span>資料時間 '+esc(payload.fetchedAt||"—")+'</span></div><div class="diagnosis-grid">'+
 card("01 FUNDAMENTAL","基本面",score(f.score),f.summary||"財報與估值資料尚未接入；此區不以推估值代替正式數據。",fundamentalBody)+
 card("02 CHIP FLOW","籌碼面",score(c.score),c.summary||"法人買賣超、融資融券資料尚未取得；不以成交量假稱法人流向。",chipsBody)+
 card("03 TECHNICAL","技術面",score(t.score),t.summary||"依歷史日線計算趨勢、動能與量價指標。",techBody)+
 '</div><div class="diagnosis-verdict"><b>綜合判讀</b><p>'+esc(payload.verdict||"目前僅技術面有可計算資料；基本面與籌碼面資料補齊後，才會產生完整綜合評估。")+'</p><small>評分僅在個股健診頁顯示；非投資保證，資料不足時不強行計分。</small></div>';
}
async function loadDiagnosis(m,symbol){
 const host=el(m+"-diagnosis");if(host)host.innerHTML='<div class="diagnosis-loading">正在計算個股技術指標並整理分析欄位…</div>';
 try{
  const r=await fetch("/api/stock/diagnosis?market="+encodeURIComponent(m)+"&symbol="+encodeURIComponent(symbol),{cache:"no-store"});
  const data=await r.json();if(!r.ok||!data.ok)throw new Error(data.error||"個股健診服務暫時無法使用");
  renderDiagnosis(m,data);
 }catch(e){if(host)host.innerHTML='<div class="diagnosis-loading">健診暫時無法載入：'+esc(e.message)+'</div>';}
}
function renderRanking(m,payload){
 const host=el(m+"-ranking");if(!host)return;
 const rows=payload.data||[];
 if(!rows.length){host.innerHTML='<div class="empty-state">目前可用行情不足，暫時無法產生可靠名單。</div>';return;}
 host.innerHTML='<div class="ranking-note">依近期價格動能與成交量相對變化排序｜有效 '+payload.validCount+'/'+payload.universeCount+' 檔｜資料來源 '+esc(payload.source)+'。不含即時法人籌碼與完整財報估值，屬量價觀察名單，不保證未來表現。</div>'+rows.map((x,i)=>{
  const sign=v=>(v>=0?"+":"")+v.toFixed(2)+"%";
  const tone=x.change5>=0?"rank-score":"rank-loss";
  return '<article class="ranking-row"><span class="rank">'+String(i+1).padStart(2,"0")+'</span><div class="rank-name"><b>'+esc(x.name)+'</b><small>'+esc(x.ticker)+'｜成交量／20日均量 '+(x.volumeRatio==null?"—":x.volumeRatio.toFixed(2)+"倍")+'</small></div><div class="'+tone+'"><b>'+sign(x.change5)+'</b><small>5日</small></div><div class="ranking-returns"><span>1日 '+sign(x.change1)+'</span><span>20日 '+sign(x.change20)+'</span></div></article>';
 }).join("");
}
async function loadRanking(m){
 const host=el(m+"-ranking"),period=el(m+"-period")?.value||"week";
 if(host)host.innerHTML='<div class="empty-state">正在分析近期行情與成交量…</div>';
 try{
  const response=await fetch("/api/screener?market="+encodeURIComponent(m)+"&period="+encodeURIComponent(period),{cache:"no-store"});
  const payload=await response.json();if(!response.ok||!payload.ok)throw new Error(payload.error||"篩選服務暫時無法使用");
  renderRanking(m,payload);
 }catch(error){if(host)host.innerHTML='<div class="empty-state">觀察名單暫時無法載入：'+esc(error.message)+'</div>';}
}
function init(m){
 let input=el(m+"-symbol");stockShell(m,input.value.trim());
 loadRanking(m);
 el(m+"-period").addEventListener("change",()=>loadRanking(m));
 el(m+"-themes").innerHTML='<div class="empty-state">正在整理近期市場題材…</div>';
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
 const d=Object.fromEntries(data.map(x=>[x.id,x]));
 const ok=id=>d[id]&&Number.isFinite(Number(d[id].changePercent));
 const day=id=>ok(id)?Number(d[id].changePercent):null;
 const five=id=>d[id]?.fiveDayChangePercent!=null&&Number.isFinite(Number(d[id].fiveDayChangePercent))?Number(d[id].fiveDayChangePercent):null;
 let score=0,weight=0;const signals=[];
 const signal=(name,value,threshold,w,pos,neg,invert=false)=>{
  if(value===null||!Number.isFinite(value))return;
  let p=Math.abs(value)>=threshold?(value>0?w:-w):0;if(invert)p=-p;
  score+=p;weight+=w;signals.push({name,p,text:p>0?pos:p<0?neg:"訊號中性"});
 };
 signal("那斯達克期貨｜單日",day("nqf"),0.35,1,"成長股短線動能偏強","成長股短線動能轉弱");
 signal("那斯達克期貨｜五日",five("nqf"),1.2,1,"美股五日趨勢偏多","美股五日趨勢偏空");
 signal("費半｜單日",day("sox"),0.5,1,"半導體短線偏強","半導體短線承壓");
 signal("費半｜五日",five("sox"),1.5,1,"半導體中短線偏多","半導體中短線偏弱");
 signal("台指期｜單日",day("txf"),0.35,1,"台灣期貨盤勢偏強","台灣期貨盤勢偏弱");
 signal("台股現貨｜單日",day("tw"),0.35,1,"台股現貨偏強","台股現貨偏弱");
 if(ok("vix")){
  const v=Number(d.vix.price),vp=v>=30?-2:v>=25?-1.5:v<18?1:0;
  score+=vp;weight+=2;signals.push({name:"VIX｜波動水準",p:vp,text:v>=30?"高壓力區，防守優先":v>=25?"波動升高，降低追價":v<18?"波動偏低，情緒相對穩定":"中度波動，持續觀察"});
  signal("VIX｜單日變化",day("vix"),8,1,"VIX 回落，避險壓力緩和","VIX 急升，避險需求升溫",true);
 }
 const r=weight?score/weight:0;
 let regime="資料不足",cls="neutral",why="有效訊號不足，暫不做方向性判斷。";
 if(weight && signals.length>=4){
  if(r>=.38){regime="風險偏好上升｜偏多";cls="positive";why="跨市場趨勢偏正、風險情緒尚可；可選擇性布局，但不宜追高。";}
  else if(r>=.15){regime="溫和偏多｜選擇性布局";cls="positive";why="多方訊號略占優勢，但市場共識仍有限，優先挑選基本面與趨勢俱佳標的。";}
  else if(r<=-.38){regime="風險趨避｜防守優先";cls="caution";why="趨勢轉弱或波動壓力偏高，先控制曝險與槓桿，等待市場止穩。";}
  else if(r<=-.15){regime="偏弱震盪｜降低追價";cls="caution";why="空方訊號略占優勢，避免急於抄底，保留資金等待確認。";}
  else{regime="多空拉鋸｜中性觀察";why="訊號分歧，暫無明確方向優勢，以分批進出與風險控管為主。";}
 }
 const pos=signals.filter(x=>x.p>0).length,neg=signals.filter(x=>x.p<0).length;
 const agree=pos+neg?Math.round(Math.max(pos,neg)/(pos+neg)*100):0;
 const tw=[day("txf"),day("tw")].filter(x=>x!==null),twAvg=tw.length?tw.reduce((a,b)=>a+b,0)/tw.length:null;
 const twText=twAvg===null?"台股訊號不足":twAvg>=.35?"台股短線偏強":twAvg<=-.35?"台股短線偏弱":"台股短線整理";
 const soxText=ok("sox")?(day("sox")>=.5?"半導體當日偏強":day("sox")<=-.5?"半導體當日承壓":"半導體當日整理"):"費半資料不足";
 const v=ok("vix")?Number(d.vix.price):null;
 const riskText=v===null?"VIX 缺值，無法完整衡量避險需求":v>=30?"VIX ≥30：高壓力區，優先檢查回撤與槓桿":v>=25?"VIX 25–30：波動升高，避免追高與過度集中":v>=18?"VIX 18–25：中度波動，觀察是否續升":"VIX <18：波動偏低，但不代表沒有尾端風險";
 const fx=d.twdneer&&Number.isFinite(Number(d.twdneer.price))?"台幣廣義有效匯率 "+formatGlobalNumber(d.twdneer.price)+"（"+(d.twdneer.dataDate||"月份未提供")+"；月頻、2020=100）。"+(Number(d.twdneer.changePercent)<0?"月指數走弱。":Number(d.twdneer.changePercent)>0?"月指數走強。":"月變動不大。")+"僅作中期背景，不納入短線分數。":"台幣指數資料不足，不納入短線評分。";
 const advice=cls==="positive"?(r>=.38?"偏多策略：新資金分 3–4 批進場，優先大型、獲利品質佳且趨勢確認的標的；避免單一產業過度集中。":"選擇性布局：以相對強勢、財務穩健標的為主，小幅分批並保留現金，等待台股與費半同步確認。"):cls==="caution"?(r<=-.38?"防守策略：暫緩高波動標的加碼，降低槓桿與集中度，檢查停損及部位上限；等待 VIX 回落與指數止跌。":"降低追價：以小部位、分批為主，保留現金，等待那斯達克、費半及台股重新轉強。"):"中性策略：避免一次投入或押單一方向，採定期分批與再平衡，預先設定單一標的及產業曝險上限。";
 const trigger=cls==="positive"?"多方延續條件：那斯達克與費半五日動能維持正值，台指期／現貨同步走強，VIX 不急升。":cls==="caution"?"風險解除條件：VIX 回落、那斯達克與費半止跌轉強，台指期與現貨不再同步走弱。":"方向確認：觀察那斯達克與費半五日動能是否同向，並確認台指期與現貨同步性；VIX 急升則提高防守。";
 const alerts=[];
 if(day("txf")!==null&&day("txf")<=-1.5)alerts.push("台指期單日跌幅達 1.5%：留意台股開盤跳空及槓桿部位。");
 if(day("nqf")!==null&&day("nqf")<=-2)alerts.push("那斯達克期貨單日跌幅達 2%：成長股與高估值族群風險升高。");
 if(day("tw")!==null&&day("tw")<=-2)alerts.push("台股現貨單日跌幅達 2%：避免僅因跌深而攤平。");
 if(v!==null&&v>=25)alerts.push("VIX 高於 25：提高風險折扣並檢查部位集中度。");
 if(day("vix")!==null&&day("vix")>=10)alerts.push("VIX 單日上升 10% 以上：避險需求快速升溫。");
 if(day("sox")!==null&&day("sox")<=-2)alerts.push("費半單日跌幅達 2%：半導體供應鏈短線風險升高。");
 const host=el("global-market-brief");if(!host)return;
 const rows=signals.map(x=>'<div class="analysis-signal"><span>'+esc(x.name)+'</span><b class="'+(x.p>0?"signal-positive":x.p<0?"signal-negative":"signal-neutral")+'">'+esc(x.text)+'</b></div>').join("");
 host.innerHTML='<div class="brief-top"><b>全球市場策略與風險分析</b><span>跨市場規則模型｜非即時預測</span></div>'+
 '<div class="market-stance '+cls+'"><div><small>市場風險狀態</small><strong>'+esc(regime)+'</strong></div><p>'+esc(why)+'</p></div>'+
 '<div class="analysis-kpis"><div><small>綜合訊號分數</small><strong>'+(weight?(score>0?"+":"")+score.toFixed(1)+" / "+weight.toFixed(1):"—")+'</strong></div><div><small>多空訊號一致性</small><strong>'+(pos+neg?agree+"%":"資料不足")+'</strong></div><div><small>有效訊號</small><strong>'+signals.length+' 項</strong></div></div>'+
 '<div class="analysis-columns"><section class="analysis-card"><h3>市場結構判讀</h3><div class="analysis-signal"><span>台灣市場</span><b>'+esc(twText)+'</b></div><div class="analysis-signal"><span>半導體族群</span><b>'+esc(soxText)+'</b></div><div class="analysis-signal"><span>波動／避險</span><b>'+esc(riskText)+'</b></div><div class="analysis-signal"><span>匯率背景</span><b>'+esc(fx)+'</b></div></section><section class="analysis-card"><h3>投資策略建議</h3><p class="analysis-recommendation">'+esc(advice)+'</p><p>'+esc(trigger)+'</p><small>執行原則：分批進出、避免過度槓桿，設定單一標的與產業曝險上限。</small></section></div>'+
 '<section class="analysis-card analysis-signal-card"><h3>各項指標依據</h3>'+rows+'</section>'+
 '<div class="market-alerts"><b>風險警示</b>'+(alerts.length?'<ul>'+alerts.map(x=>'<li>'+esc(x)+'</li>').join("")+'</ul>':'<p>目前未觸發預設劇烈波動門檻；仍須留意資料延遲及突發事件。</p>')+'</div>'+
 '<div class="analysis-footnote">模型僅使用六欄資料：台指期、那斯達克期貨、台股現貨、費半、VIX、台幣指數。台幣指數為月頻資料，不參與短線評分；不同市場交易時段可能不一致。本分數是規則式風險摘要，未經完整歷史回測，不代表報酬預測或買賣保證。非個人化投資建議。</div>';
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
const GLOBAL_NEWS_STORAGE_KEY="ai-stock-pro-global-news-v1";
const GLOBAL_NEWS_RETENTION_MS=24*60*60*1000;
function mergeGlobalNewsHistory(incoming){
 const now=Date.now(),cutoff=now-GLOBAL_NEWS_RETENTION_MS;
 let saved=[];
 try{saved=JSON.parse(localStorage.getItem(GLOBAL_NEWS_STORAGE_KEY)||"[]");if(!Array.isArray(saved))saved=[];}catch(_){saved=[];}
 const merged=new Map();
 [...saved,...incoming].forEach(item=>{
  const published=Date.parse(item.publishedAt||"");
  if(!Number.isFinite(published)||published<cutoff||published>now+5*60*1000)return;
  const key=String(item.link||item.title||"").toLowerCase();
  if(!key)return;
  const previous=merged.get(key);
  if(!previous){
   merged.set(key,item);
  }else if(item.translationFailed){
   // 翻譯服務短暫失敗時，保留瀏覽器中已成功取得的繁中標題。
   const previousIsTranslated=!previous.translationFailed&&!String(previous.title||"").startsWith("（原文）")&&/[\u3400-\u9fff]/.test(String(previous.title||""));
   if(!previousIsTranslated)merged.set(key,item);
  }else{
   merged.set(key,item);
  }
 });
 const result=[...merged.values()].sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt));
 try{localStorage.setItem(GLOBAL_NEWS_STORAGE_KEY,JSON.stringify(result));}catch(error){console.warn("Unable to persist 24-hour news history:",error);}
 return result;
}
function renderGlobalNews(items){
 const host=el("global-news-feed");if(!host)return;
 if(!items.length){host.innerHTML='<div class="empty-state">最近 24 小時目前沒有符合條件的重大快訊。系統仍會每分鐘檢查來源。</div>';return;}
 host.innerHTML=items.map(item=>{
  const date=item.publishedAt?new Date(item.publishedAt):null;
  const validDate=date&&!Number.isNaN(date.getTime());
  const time=validDate?date.toLocaleString("zh-TW",{month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}):"時間未提供";
  const tone=item.sentiment==="偏多"?"bullish":item.sentiment==="偏空"?"bearish":"neutral";
  const original=item.originalTitle&&item.originalTitle!==item.title?'<details class="news-original"><summary>查看英文原文</summary><p>'+esc(item.originalTitle)+'</p></details>':"";
  const detail='<div class="news-impact-details"><span>影響程度：<b>'+esc(item.impact||"待評估")+'</b></span><span>影響市場：'+esc((item.impactMarkets||["待確認"]).join("、"))+'</span><span>相關產業：'+esc((item.impactSectors||["待確認"]).join("、"))+'</span><span>時間尺度：'+esc(item.horizon||"待觀察")+'</span><p>判斷依據：'+esc(item.sentimentReason||"標題資訊不足")+'</p><p>反向風險：'+esc(item.counterRisk||"仍須查證")+'</p><small>判斷信心：'+esc(item.confidence||"低")+'｜標題自動初判，非投資訊號</small></div>';
  return '<article class="live-news-item flash-news-item"><div class="live-news-meta"><span class="flash-badge">重大快訊</span><span class="news-category">'+esc(item.category||"全球重大事件")+'</span><time>'+esc(time)+'</time></div><a class="news-title-zh" href="'+esc(item.link)+'" target="_blank" rel="noopener noreferrer">'+esc(item.title)+'</a><div class="news-verdict '+tone+'"><b>'+esc(item.sentiment||"中性／待觀察")+'</b><span>影響程度 '+esc(item.impact||"待評估")+'｜'+esc(item.horizon||"待觀察")+'</span></div><details class="news-analysis"><summary>查看多空分析與影響範圍</summary>'+detail+'</details>'+original+'<div class="news-source">來源：'+esc(item.source||"新聞來源")+'</div></article>';
 }).join("");
}
function renderMoneyThemes(m,groups,meta){
 const host=el(m+"-themes");if(!host)return;
 const valid=(groups||[]).filter(g=>Number.isFinite(g.change5)&&Number.isFinite(g.change20)&&g.stockCount>0);
 if(!valid.length){host.innerHTML='<div class="empty-state">族群行情暫時不足，請稍後重新整理。</div>';return;}
 const ranked=[...valid].sort((a,b)=>b.change5-a.change5).slice(0,5);
 host.innerHTML='<div class="money-theme-note">依族群成分股近 5／20 個交易日平均報酬與上漲家數排序；數值為等權價格表現估算，不是實際法人買賣超或 ETF 資金流。資料來源：'+esc(meta?.source||"Yahoo Finance")+'。</div>'+ranked.map((g,i)=>{
  const tone=g.change5>=0?"theme-bull":"theme-bear";
  const stockNames={"2330.TW":"台積電","3711.TW":"日月光投控","2449.TW":"京元電子","6239.TW":"力成","2382.TW":"廣達","2317.TW":"鴻海","6669.TW":"緯穎","3231.TW":"緯創","3017.TW":"奇鋐","3324.TW":"雙鴻","2308.TW":"台達電","3653.TW":"健策","2408.TW":"南亞科","2344.TW":"華邦電","8299.TW":"群聯","2337.TW":"旺宏","2881.TW":"富邦金","2882.TW":"國泰金","2891.TW":"中信金","2886.TW":"兆豐金","2345.TW":"智邦","6442.TW":"光聖","4979.TW":"華星光","3081.TWO":"聯亞","1519.TW":"華城","1503.TW":"士電","1513.TW":"中興電","1609.TW":"大亞"};
  const leaders=(g.leaders||[]).map(s=>esc(stockNames[s.ticker]||s.name||s.ticker)+" "+(s.change5>=0?"+":"")+s.change5.toFixed(2)+"%").join("、");
  return '<article class="money-theme-card"><div class="money-theme-head"><b>'+String(i+1).padStart(2,"0")+'｜'+esc(g.name)+'</b><span>'+g.stockCount+'/'+g.total+' 檔有效</span></div><div class="money-theme-stats"><span class="'+tone+'">5日 '+(g.change5>=0?"+":"")+g.change5.toFixed(2)+'%</span><span>20日 '+(g.change20>=0?"+":"")+g.change20.toFixed(2)+'%</span><span>族群上漲家數 '+g.breadth5.toFixed(0)+'%</span></div><div class="money-theme-watch">5日領先股：'+(leaders||"資料不足")+'</div></article>';
 }).join("");
}
async function loadMoneyThemes(){
 try{
  const r=await fetch("/api/global/themes",{cache:"no-store"}),p=await r.json();
  if(!r.ok||!p.ok)throw new Error(p.error||"族群行情讀取失敗");
  renderMoneyThemes("tw",p.data?.tw,p);renderMoneyThemes("us",p.data?.us,p);
 }catch(error){
  for(const m of ["tw","us"]){const host=el(m+"-themes");if(host)host.innerHTML='<div class="empty-state">族群行情暫時無法取得：'+esc(error.message)+'</div>';}
 }
}
async function loadGlobalNews(){
 const host=el("global-news-feed"),stamp=el("global-news-updated"),button=el("global-news-refresh");
 if(button)button.disabled=true;
 if(host&& !host.dataset.loaded)host.innerHTML='<div class="empty-state">正在取得最新市場快訊…</div>';
 try{
  const response=await fetch("/api/global/news",{cache:"no-store"});
  const payload=await response.json();
  if(!response.ok||!payload.ok)throw new Error(payload.error||"新聞服務暫時無法使用");
  const newsHistory=mergeGlobalNewsHistory(payload.items||[]);
  renderGlobalNews(newsHistory);
  if(stamp){const feeds=payload.feeds||[];const ok=feeds.filter(feed=>!feed.error).length;const failed=feeds.filter(feed=>feed.error).map(feed=>feed.source+"："+feed.error);stamp.textContent="最近 24 小時 "+newsHistory.length+" 則｜來源 "+ok+"/"+feeds.length+" 正常｜最後檢查 "+new Date(payload.fetchedAt||Date.now()).toLocaleString("zh-TW",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false})+(failed.length?"｜異常："+failed.join("；"):"");}
  if(host)host.dataset.loaded="1";
 }catch(error){
  console.error("Global news error:",error);
  if(host)host.innerHTML='<div class="empty-state">快訊暫時無法載入，請稍後再試。<br>'+esc(error.message)+'</div>';
  if(stamp)stamp.textContent="更新失敗";
 }finally{if(button)button.disabled=false;}
}
function initGlobal(){
 const cachedNews=mergeGlobalNewsHistory([]);
 if(cachedNews.length){renderGlobalNews(cachedNews);const newsHost=el("global-news-feed");if(newsHost)newsHost.dataset.loaded="1";}
 loadGlobalQuotes();
 loadMoneyThemes();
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
