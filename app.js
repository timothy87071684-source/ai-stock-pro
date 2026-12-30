const WATCH={tw:[{s:"2330",n:"台積電"},{s:"2449",n:"京元電子"},{s:"2317",n:"鴻海"},{s:"2382",n:"廣達"}],us:[{s:"NVDA",n:"NVIDIA"},{s:"GOOGL",n:"Alphabet"},{s:"AVGO",n:"Broadcom"},{s:"VRT",n:"Vertiv"}]};
const charts={};
function el(id){return document.getElementById(id)}
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function stockShell(m,s){
 const item=WATCH[m].find(x=>x.s===s.toUpperCase())||{s:s.toUpperCase(),n:"自訂觀察標的"};
 el(m+"-stock").innerHTML='<div class="stock-card"><article class="panel"><div class="stock-main"><div><div class="symbol">'+esc(item.s)+'</div><div class="company">'+esc(item.n)+'</div></div><div><div class="price" id="'+m+'-price">等待行情</div><div class="change" id="'+m+'-change">尚未取得資料</div></div></div><div class="data-meta" id="'+m+'-meta">資料來源：尚未連接｜時間：—</div><div class="health"><div><span>基本面</span><b>待接資料</b><span>財報與估值</span></div><div><span>籌碼面</span><b>待接資料</b><span>法人與成交</span></div><div><span>技術面</span><b>待計算</b><span>依歷史 OHLC 計算</span></div></div><p class="notice">目前不顯示模擬價格或假評分。取得合法行情及財務／籌碼資料後才會產生診斷。</p></article><article class="panel chart-panel"><div class="panel-title"><div><p class="eyebrow">TRADINGVIEW-STYLE CHART</p><h2>OHLC K 線與技術指標</h2></div><span class="tag amber" id="'+m+'-chart-status">等待資料</span></div><div class="chart-tools"><div class="intervals"><button class="interval-btn active" data-interval="1d" data-market="'+m+'">日線</button><button class="interval-btn" data-interval="1w" data-market="'+m+'">週線</button><button class="interval-btn" data-interval="1m" data-market="'+m+'">月線</button></div><div class="indicator-toggles"><label><input type="checkbox" data-indicator="ma20" checked> MA20</label><label><input type="checkbox" data-indicator="ma60" checked> MA60</label><label><input type="checkbox" data-indicator="rsi"> RSI14</label></div></div><div id="'+m+'-candles" class="tv-chart"></div><div id="'+m+'-rsi" class="rsi-chart hidden"></div><div class="chart-legend">TradingView Lightweight Charts · OHLC、成交量、MA20／MA60、RSI14</div></article></div>';
 loadBars(m,item.s,"1d");
}
function average(bars,p){return bars.map((b,i)=>i+1<p?null:{time:b.time,value:bars.slice(i-p+1,i+1).reduce((a,x)=>a+x.close,0)/p}).filter(Boolean)}
function calcRsi(bars,p){let out=[],g=0,l=0;for(let i=1;i<bars.length;i++){let d=bars[i].close-bars[i-1].close;g+=Math.max(d,0);l+=Math.max(-d,0);if(i>=p){if(i>p){let old=bars[i-p].close-bars[i-p-1].close;g-=Math.max(old,0);l-=Math.max(-old,0)}out.push({time:bars[i].time,value:100-100/(1+(l===0?100:g/l))})}}return out}
function resolveSymbol(m,input){
 const raw=String(input||"").trim().toUpperCase();
 const byName=WATCH[m].find(x=>x.s===raw||x.n.toUpperCase()===raw);
 const symbol=byName?byName.s:raw.replace(/\s+/g,"");
 if(m==="tw")return "TWSE:"+symbol.replace(/\.TW$/,"");
 const exchange=({VRT:"NYSE",TSM:"NYSE",NVDA:"NASDAQ",GOOGL:"NASDAQ",AVGO:"NASDAQ",MRVL:"NASDAQ"})[symbol]||"NASDAQ";
 return exchange+":"+symbol;
}
async function loadBars(m,s,interval){
 const root=el(m+"-candles"),tvSymbol=resolveSymbol(m,s);
 const period=interval==="1w"?"1W":interval==="1m"?"1M":"1D";
 root.innerHTML="";
 root.classList.add("tv-widget-host");
 const widget=document.createElement("div");
 widget.className="tradingview-widget-container";
 widget.style.width="100%";
 widget.style.height="100%";
 const mount=document.createElement("div");
 mount.className="tradingview-widget-container__widget";
 mount.style.width="100%";
 mount.style.height="100%";
 widget.appendChild(mount);
 const script=document.createElement("script");
 script.type="text/javascript";
 script.src="https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
 script.async=true;
 script.textContent=JSON.stringify({
  autosize:true,symbol:tvSymbol,interval:period,timezone:"Asia/Taipei",
  theme:"dark",style:"1",locale:"zh_TW",allow_symbol_change:true,
  calendar:false,hide_side_toolbar:false,hide_top_toolbar:false,
  support_host:"https://www.tradingview.com"
 });
 widget.appendChild(script);
 root.appendChild(widget);
 el(m+"-chart-status").textContent="載入 TradingView 圖表";
 el(m+"-price").textContent="以圖表報價為準";
 el(m+"-change").textContent="資料可能延遲，依交易所授權";
 el(m+"-meta").textContent="圖表代號："+tvSymbol+"｜TradingView 官方嵌入元件，非保證即時";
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
 charts[m]={price,rsi};price.timeScale().fitContent();rsi.timeScale().fitContent();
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
init("tw");init("us");
