const TW=[
 {s:"2330",n:"台積電",p:"示意行情",c:"+2.40%",score:94},
 {s:"2449",n:"京元電子",p:"示意行情",c:"+3.25%",score:89},
 {s:"2317",n:"鴻海",p:"示意行情",c:"+1.10%",score:86},
 {s:"2382",n:"廣達",p:"示意行情",c:"+2.08%",score:84},
 {s:"3017",n:"奇鋐",p:"示意行情",c:"+4.10%",score:82},
 {s:"2308",n:"台達電",p:"示意行情",c:"+1.80%",score:80},
 {s:"3661",n:"世芯-KY",p:"示意行情",c:"+1.50%",score:78},
 {s:"3711",n:"日月光投控",p:"示意行情",c:"+1.20%",score:77},
 {s:"3037",n:"欣興",p:"+2.10%",score:75},
 {s:"3653",n:"健策",p:"示意行情",c:"+1.70%",score:73}
];
const US=[
 {s:"NVDA",n:"NVIDIA",p:"示意行情",c:"+2.50%",score:96},
 {s:"GOOGL",n:"Alphabet",p:"示意行情",c:"+1.80%",score:92},
 {s:"AVGO",n:"Broadcom",p:"示意行情",c:"+2.10%",score:90},
 {s:"MRVL",n:"Marvell",p:"示意行情",c:"+3.20%",score:87},
 {s:"VRT",n:"Vertiv",p:"示意行情",c:"+1.60%",score:85},
 {s:"MSFT",n:"Microsoft",p:"示意行情",c:"+1.20%",score:83},
 {s:"AMZN",n:"Amazon",p:"示意行情",c:"+1.40%",score:81},
 {s:"AMD",n:"AMD",p:"示意行情",c:"+2.20%",score:79},
 {s:"TSLA",n:"Tesla",p:"示意行情",c:"+0.90%",score:76},
 {s:"ANET",n:"Arista Networks",p:"示意行情",c:"+1.30%",score:74}
];
const THEMES=[["AI 半導體",92],["AI 伺服器",86],["散熱與液冷",78],["電力能源",72],["機器人自動化",65]];
function chartSvg(){const pts=[145,135,143,120,126,105,112,82,90,62,68,45];const points=pts.map((y,i)=>`${12+i*29},${y}`).join(" ");return `<svg class="chart" viewBox="0 0 350 175" preserveAspectRatio="none"><defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#42d6a0" stop-opacity=".28"/><stop offset="1" stop-color="#42d6a0" stop-opacity="0"/></linearGradient></defs>${[40,80,120,160].map(y=>`<line x1="0" y1="${y}" x2="350" y2="${y}" stroke="#26364d" stroke-dasharray="3 5"/>`).join("")}<polygon points="12,170 ${points} 331,170" fill="url(#fill)"/><polyline points="${points}" fill="none" stroke="#42d6a0" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`}
function renderStock(market,symbol){const list=market==="tw"?TW:US;const item=list.find(x=>x.s.toUpperCase()===symbol.toUpperCase())||{s:symbol.toUpperCase(),n:"自訂觀察標的",p:"等待行情來源",c:"—",score:0};const node=document.querySelector(`#${market}-stock`);node.innerHTML=`<div class="stock-card"><article class="panel"><div class="stock-main"><div><div class="symbol">${item.s}</div><div class="company">${item.n}</div></div><div><div class="price">${item.p}</div><div class="change">${item.c}</div></div></div><div class="score"><div class="scoreline"><span>AI 綜合評分（展示用）</span><b>${item.score||"—"}/100</b></div><div class="bar"><i style="width:${item.score}%"></i></div></div><div class="health"><div><span>基本面</span><b>${item.score?Math.min(99,item.score-1):"—"}</b><span>財報與估值</span></div><div><span>籌碼面</span><b>${item.score?Math.max(0,item.score-8):"—"}</b><span>法人與成交</span></div><div><span>技術面</span><b>${item.score?Math.min(99,item.score-4):"—"}</b><span>趨勢與動能</span></div></div></article><article class="panel"><div class="panel-title"><div><p class="eyebrow">PRICE ACTION</p><h2>走勢預覽</h2></div><span class="tag amber">示意圖</span></div><div class="chart-wrap">${chartSvg()}</div><div class="chart-label"><span>過去交易日</span><span>最新（非即時）</span></div><p class="company">正式串接後顯示 OHLC K 線、成交量、MA、MACD、RSI、KD。</p></article></div>`}
function renderRanking(market,period){const list=market==="tw"?TW:US;const labels={day:"極短線",week:"短線",month:"中期"};document.querySelector(`#${market}-ranking`).innerHTML=list.map((x,i)=>`<div class="ranking-row"><span class="rank">${String(i+1).padStart(2,"0")}</span><div class="rank-name"><b>${x.s} · ${x.n}</b><small>${labels[period]}觀察｜示意評分，非實際推薦</small></div><span class="rank-score">${x.score}</span></div>`).join("")}
function renderThemes(market){document.querySelector(`#${market}-themes`).innerHTML=THEMES.map(([n,v])=>`<div class="theme-row"><div class="theme-top"><b>${n}</b><span>${v} / 100</span></div><div class="bar"><i style="width:${v}%"></i></div></div>`).join("")}
function initMarket(market){const input=document.querySelector(`#${market}-symbol`);renderStock(market,input.value);renderRanking(market,"day");renderThemes(market);document.querySelector(`#${market}-search`).addEventListener("click",()=>renderStock(market,input.value.trim()||"—"));document.querySelector(`#${market}-period`).addEventListener("change",e=>renderRanking(market,e.target.value));document.querySelectorAll(`#${market} [data-symbol]`).forEach(b=>b.addEventListener("click",()=>{input.value=b.dataset.symbol;renderStock(market,b.dataset.symbol)}));}
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));document.querySelectorAll(".page").forEach(x=>x.classList.remove("active"));b.classList.add("active");document.querySelector(`#${b.dataset.tab}`).classList.add("active")}));
initMarket("tw");initMarket("us");
