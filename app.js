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
async function loadBars(m,s,interval){
 el(m+"-chart-status").textContent="連線中";
 try{
  let res=await fetch("/api/market/"+m+"/bars?symbol="+encodeURIComponent(s)+"&interval="+interval+"&limit=240");
  if(!res.ok)throw Error(res.status===404?"後端行情 API 尚未部署":"行情服務暫時無法使用");
  let data=await res.json();if(!Array.isArray(data.bars)||!data.bars.length)throw Error("資料來源尚未回傳 K 線");
  let bars=data.bars.map(b=>({time:typeof b.time==="number"?b.time:Math.floor(new Date(b.time).getTime()/1000),open:+b.open,high:+b.high,low:+b.low,close:+b.close,volume:+(b.volume||0)})).filter(b=>Number.isFinite(b.time)&&[b.open,b.high,b.low,b.close].every(Number.isFinite));
  if(!bars.length)throw Error("K 線資料格式不正確");
  draw(m,bars);
  let last=bars[bars.length-1],prev=bars[bars.length-2],currency=data.currency||(m==="tw"?"TWD":"USD");
  el(m+"-price").textContent=(currency==="TWD"?"NT$":"$")+last.close.toLocaleString("en-US",{maximumFractionDigits:2});
  el(m+"-change").textContent=prev?((last.close/prev.close-1)*100).toFixed(2)+"%":"—";
  el(m+"-meta").textContent="來源："+(data.source||"未標示")+"｜更新："+(data.updatedAt||"時間未提供");
  el(m+"-chart-status").textContent="已載入";
 }catch(e){
  el(m+"-chart-status").textContent="尚未連接";
  el(m+"-candles").innerHTML='<div class="chart-empty"><b>尚未取得真實行情</b><span>'+esc(e.message)+'</span><small>完成三竹 API 授權及 Cloudflare 後端設定後，這裡才會顯示真實 OHLC K 線。</small></div>';
  el(m+"-price").textContent="等待行情";el(m+"-change").textContent="不顯示模擬數字";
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
 charts[m]={price,rsi};price.timeScale().fitContent();rsi.timeScale().fitContent();
}
function init(m){
 let input=el(m+"-symbol");stockShell(m,input.value.trim());
 el(m+"-ranking").innerHTML='<div class="empty-state">真實行情、財報及籌碼資料接通並完成品質檢查後，才會產生日／週／中期觀察名單。</div>';
 el(m+"-themes").innerHTML='<div class="empty-state">待接入真實成交量、產業分類及資金資料；目前不顯示示意強度分數。</div>';
 el(m+"-search").addEventListener("click",()=>stockShell(m,input.value.trim()||"—"));
 document.querySelectorAll("#"+m+" [data-symbol]").forEach(b=>b.addEventListener("click",()=>{input.value=b.dataset.symbol;stockShell(m,b.dataset.symbol)}));
 document.querySelectorAll("#"+m+" [data-interval]").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll("#"+m+" [data-interval]").forEach(x=>x.classList.remove("active"));b.classList.add("active");loadBars(m,input.value.trim(),b.dataset.interval)}));
}
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));document.querySelectorAll(".page").forEach(x=>x.classList.remove("active"));b.classList.add("active");el(b.dataset.tab).classList.add("active")}));
init("tw");init("us");
