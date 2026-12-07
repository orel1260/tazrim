/* The dashboard's screens, shared by dashboard.html on the Mac and the phone app (PLAN.md 8.5).
   A plain script, not a module, so it also works inlined in a local file.
   start(D, HH): D = the data (contract v1, tazrim/contract/README.md), HH = display settings { bankName, cards: {label: display}, today? }.
   Every text from the data goes through esc() or textContent. No inline handlers (the app's CSP blocks them). */
function start(D, HH){
var BANK=HH.bankName;var BANKH; // BANKH: the same, escaped, for HTML // the card companies' debit account is not in the data files (assumption, shown in "מה לא בטוח")
var $=function(s){return document.getElementById(s)};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
BANKH=esc(BANK);
// hidden amounts (the eye button): every amount shows as dots. Kept per device, in the browser's own storage.
var HIDE=false;try{HIDE=localStorage.getItem('tazrim.hide')==='1'}catch(e){}
var DOTS='•••';
var f0=function(n){return HIDE?DOTS:Math.round(n).toLocaleString('en-US')};
var f2=function(n){return HIDE?DOTS:n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})};
// amounts inside ready-made sentences (insights written on the Mac): a number before ₪ or ←, or one with thousands commas
var hn=function(s){s=String(s==null?'':s);return HIDE?s.replace(/[+\-]?\d[\d,]*(\.\d+)?(?=\s*(₪|←))|\d{1,3}(,\d{3})+(\.\d+)?/g,DOTS):s};
var dm=function(d){var p=d.split('-');return +p[2]+'.'+ +p[1]};
var dmy=function(d){var p=d.split('-');return +p[2]+'.'+ +p[1]+'.'+p[0]};
var WD=['ראשון','שני','שלישי','רביעי','חמישי','שישי','שבת'];
var wd=function(d){return WD[new Date(d+'T00:00:00Z').getUTCDay()]};
var sum=function(a,k){return a.reduce(function(s,x){return s+(k?x[k]:x)},0)};
var PAL=['#FF9F0A','#FF2D92','#0071E3','#FF3B30','#AF52DE','#30B0C7','#34C759','#5856D6','#FFCC00','#A2845E','#8E8E93','#64D2FF','#BF5AF2','#FF6961','#32D74B','#C7A26B'];
var GREY='#8E8E93';
var TAX='מיסים וביטוח לאומי',UNC='לא מסווג';
var TYPE={credit:'אשראי',loan:'הלוואה',rent:'שכירות',transfer:'העברה'};
var TCOL={credit:'var(--accent)',loan:'var(--loan)',rent:'var(--rent)',transfer:'var(--xfer)'};
var kind=function(u){var k=u.source==='אשראי'?'credit':(u.type||'loan');return TYPE[k]?k:'other'}; // only known kinds reach a class name
var CARDNAME=HH.cards||{}; // label in code and Excel -> name on screen (household.json)
var cardName=function(c){var s=String(c);Object.keys(CARDNAME).forEach(function(k){if(CARDNAME[k]!==k)s=s.split(k).join(CARDNAME[k])});return s};
var short=function(n){return cardName(n.replace(': חיוב אשראי','')).replace(/^הלוואה /,'')};
var abroad=function(t){return t.cur&&t.cur!=='ILS'};
var color={};Object.keys(D.catOrder).forEach(function(c){color[c]=c===UNC?GREY:PAL[D.catOrder[c]%PAL.length]});

/* ---------- flow ---------- */
var MON=['ינו\'','פבר\'','מרץ','אפר\'','מאי','יוני','יולי','אוג\'','ספט\'','אוק\'','נוב\'','דצמ\''];
function monthYear(d){return MON[+d.slice(5,7)-1]+' '+d.slice(0,4)}
function subLabel(u){var k=kind(u);
  if(k==='credit'){var est=D.txns.filter(function(t){return t.charge===u.date&&t.company===short(u.name)&&t.status==='ממתין'});return est.length?'כולל '+f0(sum(est,'amount'))+' ₪ הערכה':'חיוב מחזור'}
  if(k==='rent')return 'כל חודש';
  if(k==='transfer')return 'הערכה';
  var f=D.fixed.filter(function(x){return x.name===u.name})[0];if(!f)return '';
  if(f.loanTable)return 'החלק שלך, 90%';
  if(f.end){var p=f.end.split('-');return 'עד '+MON[+p[1]-1]+' '+p[0]}
  return f.remaining!=null?'נשארו '+f.remaining+' תשלומים':'';
}
/* the top card: the big number, and under it 6 months of bars (approved 8.12.2026, option A of the Coffer ideas).
   The bars come from D.months: each calendar month's credit charges + fixed items, the current month counted the same way
   (so they compare like with like; the big number is the next 30 days). A month with no data is an empty dashed bar.
   Tapping a bar shows its amount in the line under the bars. */
var MONF=['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
function trendCard(tot,last,up){
  var curYm=(D.asOf||D.open.charge).slice(0,7),have={};
  (D.months||[]).forEach(function(m){have[m.ym]=m});
  var ms=[],y=+curYm.slice(0,4),mo=+curYm.slice(5,7);
  for(var i=5;i>=0;i--){var mm=mo-i,yy=y;while(mm<1){mm+=12;yy--}var ym=yy+'-'+(mm<10?'0':'')+mm,x=have[ym];
    ms.push({mi:mm-1,cur:i===0,amt:x?x.amount:null,partial:!!(x&&x.partial)})}
  var cur=ms[5],prev=ms[4],past=ms.filter(function(x){return !x.cur&&x.amt!=null&&!x.partial});
  var avg=past.length>=2?sum(past.map(function(x){return x.amt}))/past.length:null;
  var vals=ms.filter(function(x){return x.amt!=null}).map(function(x){return x.amt});
  var max=vals.length?Math.max.apply(null,vals):0,lo=vals.length?Math.min.apply(null,vals)*.8:0,H=64;
  var ht=function(a){return max>lo?Math.round(12+(a-lo)/(max-lo)*(H-12)):H};
  var chip='';
  if(cur.amt!=null&&prev.amt&&!prev.partial&&!cur.partial){var d=Math.round((cur.amt-prev.amt)/prev.amt*100);chip='<span class="tchip '+(d>0?'up':'down')+'">'+(d>0?'↑ ':d<0?'↓ ':'')+Math.abs(d)+'%</span>'}
  var nm=function(x){return MONF[x.mi]+' '+f0(x.amt)+' ₪'+(x.partial?' (חסרים ימים)':'')};
  var line=[];
  if(cur.amt!=null)line.push(nm(cur));
  if(prev.amt!=null)line.push(nm(prev));
  if(avg)line.push('ממוצע '+f0(avg)+' ₪');
  var h='<div class="card tcard" style="padding:24px 22px 20px"><div class="row" style="align-items:center"><div class="sub" style="font-size:15px">כמה צריך להיות ב'+BANKH+' עד '+dm(last)+'</div>'+chip+'</div>'+
    '<div class="big" style="margin-top:10px"><span data-count="'+Math.round(tot)+'">'+f0(tot)+'</span><small> ₪</small></div>';
  if(!vals.length)return h+'<div class="sub" style="margin-top:8px">'+f2(tot)+' ₪ מדויק</div></div>';
  h+='<div class="trend">';
  ms.forEach(function(x){
    if(x.amt==null)h+='<div class="tb none"><i></i><span>'+MON[x.mi]+'</span></div>';
    else h+='<button type="button" class="tb'+(x.cur?' on':'')+(x.partial?' part':'')+'" data-m="'+MONF[x.mi]+(x.partial?' (חסרים ימים)':'')+'" data-a="'+Math.round(x.amt)+'" aria-label="'+MONF[x.mi]+'"><i style="height:'+ht(x.amt)+'px"></i><span>'+MON[x.mi]+'</span></button>';
  });
  h+='</div><div class="sub tline">'+esc(line.join(' · '))+'</div></div>';
  return h;
}
if(!window.__tzTrend){window.__tzTrend=1;document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.tb[data-a]');if(!b)return;
  var c=b.closest('.tcard');Array.prototype.forEach.call(c.querySelectorAll('.tb'),function(x){x.classList.toggle('sel',x===b)});
  c.querySelector('.tline').textContent=b.getAttribute('data-m')+': '+(HIDE?DOTS:(+b.getAttribute('data-a')).toLocaleString('en-US'))+' ₪'})}
function renderFlow(){
  var up=D.upcoming,tot=sum(up,'amount');
  var last=up.length?up[up.length-1].date:D.window.to;
  var h='<div class="sub">חשבון '+BANKH+' · נמשך '+dmy(D.stamp)+'</div><h1>מה יורד בחודש הקרוב</h1>';
  var nIns=D.insights.items.filter(function(i){return i.isNew&&i.level==='alert'}).length;
  if(nIns)h+='<button class="ibanner" id="goIns">'+nIns+(nIns===1?' דבר לבדוק':' דברים לבדוק')+' מהמשיכה האחרונה<span>›</span></button>';
  h+=trendCard(tot,last,up);
  // group by day
  var days=[];up.forEach(function(u){var g=days[days.length-1];if(!g||g.date!==u.date){g={date:u.date,items:[]};days.push(g)}g.items.push(u)});
  // cumulative by date
  if(days.length){
    h+='<div class="card"><div style="font-weight:600;font-size:16px;margin-bottom:14px">מצטבר ב'+BANKH+' לפי תאריך</div>';
    var cum=0;
    days.forEach(function(g,i){cum+=sum(g.items,'amount');
      var labels=[];g.items.forEach(function(u){var k=TYPE[kind(u)]||'';if(labels.indexOf(k)<0)labels.push(k)});
      var what=i===0?labels.join(', '):'+ '+g.items.map(function(u){return short(u.name)}).join(', ');
      h+='<div style="margin-bottom:'+(i<days.length-1?16:0)+'px"><div class="row"><span><b style="font-size:18px">'+dm(g.date)+'</b> <span class="sub">'+esc(what)+'</span></span><b style="color:var(--accent)">'+f0(cum)+'</b></div><div class="bar"><i style="width:'+(tot?cum/tot*100:0).toFixed(1)+'%"></i></div></div>'});
    h+='</div>';
  }
  // KPIs
  var by=function(k){return up.filter(function(u){return kind(u)===k})};
  var cr=by('credit'),ln=by('loan'),rn=by('rent'),tr=by('transfer');
  var kpi=function(k,label,list,sub){return '<div class="kpi k-'+k+'"><div class="l"><span class="dot" style="background:'+TCOL[k]+'"></span>'+label+'</div><b>'+f0(sum(list,'amount'))+' ₪</b><span class="s">'+esc(sub)+'</span></div>'};
  var crDate=cr.length?cr[0].date:D.open.charge;
  h+='<div class="grid">'+
    kpi('credit','אשראי ב-'+dm(crDate),cr,cr.map(function(u){return short(u.name)+' '+f0(u.amount)}).join(' · ')||'אין חיוב בחודש הקרוב')+
    kpi('loan','הלוואות',ln,ln.map(function(u){return short(u.name)}).join(', ')||'—')+
    kpi('rent','שכירות',rn,rn.length?'ב-'+ +rn[0].date.slice(8)+' בחודש':'—')+
    kpi('transfer','העברה לחו"ל',tr,tr.length?'משתנה, הערכה':'—')+'</div>';
  // already left the account this month (cash withdrawals): not something to prepare for, but good to know
  var gone=D.txns.filter(function(t){return t.imm&&tKey(t)===OPENM}).sort(function(a,b){return a.date.localeCompare(b.date)});
  if(gone.length){
    h+='<div class="card"><div class="row"><b style="font-size:16px">כבר ירד מהחשבון</b><b class="amt" style="font-size:20px;color:var(--mute)">'+f0(sum(gone,'amount'))+' ₪</b></div>'+
       '<div class="sub" style="margin-top:4px">משיכות מזומן ב'+mName(OPENM)+'. ירדו מיד, ולכן לא נכללות בסכום שצריך להכין</div>';
    gone.forEach(function(t){h+='<div class="item"><div><div class="n">'+esc(t.desc)+'</div><div class="t">'+dmy(t.date)+' · '+esc(cardName(t.card))+'</div></div><b>'+f0(t.amount)+'</b></div>'});
    h+='</div>';
  }
  // timeline
  h+='<h2>ציר החיובים</h2>';
  var cum2=0;
  days.forEach(function(g,i){var s=sum(g.items,'amount');cum2+=s;
    // HH.today (the phone's date, given only by the app): a day already past shows grey, as "should have gone out"
    var past=HH.today&&g.date<HH.today;
    h+='<div class="day"'+(past?' style="opacity:.55"':'')+'><div class="d"><div class="c"><b>'+dm(g.date)+'</b><span>'+wd(g.date)+'</span></div>'+(i<days.length-1?'<div class="ln"></div>':'')+'</div>'+
       '<div class="card"><div class="row"><span class="sub">'+(past?'אמור היה לרדת':'יורד ביום הזה')+'</span><b style="font-size:24px;letter-spacing:-.02em" class="amt">'+f0(s)+' ₪</b></div>';
    g.items.forEach(function(u){var k=kind(u);
      h+='<div class="item"><div style="display:flex;align-items:center;min-width:0"><span class="tag t-'+k+'">'+(TYPE[k]||'קבועה')+'</span><div style="min-width:0"><div class="n">'+esc(short(u.name))+'</div>'+(subLabel(u)?'<div class="t">'+esc(subLabel(u))+'</div>':'')+'</div></div><b>'+f0(u.amount)+'</b></div>'});
    h+='<span class="cum">מצטבר ב'+BANKH+': '+f0(cum2)+' ₪</span></div></div>'});
  // rent + loans
  var rents=D.fixed.filter(function(x){return x.type==='rent'}),loans=D.fixed.filter(function(x){return x.type==='loan'}),xf=D.fixed.filter(function(x){return x.type==='transfer'});
  var amt=function(x){return x.next?x.next.amount:0};
  h+='<h2>שכירות והלוואות</h2>';
  rents.forEach(function(x,i){h+='<div class="card"'+(i===0?' style="margin-top:0"':'')+'><div class="row"><b style="font-size:17px">'+esc(x.name)+'</b><b style="font-size:24px;color:var(--rent-ink)" class="amt">'+f0(amt(x))+' ₪</b></div><div class="sub" style="margin-top:6px">'+(x.day?'ב-'+esc(x.day)+' בחודש · ':'')+'כ-'+f0(amt(x)*12)+' ₪ בשנה · '+(x.end?'עד '+esc(x.endLabel):'בלי תאריך סיום')+'</div></div>'});
  if(loans.length){
    h+='<div class="card"'+(rents.length?'':' style="margin-top:0"')+'><div class="row"><b style="font-size:17px">הלוואות</b><b style="font-size:20px;color:var(--loan-ink)" class="amt">'+f0(sum(loans.map(amt)))+' ₪ בחודש</b></div>';
    loans.forEach(function(x){var t=[];if(x.loanTable)t.push('לפי לוח סילוקין');if(x.remaining!=null)t.push('נשארו '+x.remaining+' תשלומים');
      h+='<div class="item"><div><div class="n">'+esc(short(x.name))+'</div><div class="t">'+esc(t.join(' · '))+'</div></div><div style="text-align:left"><b>'+f2(amt(x))+'</b><div class="t">'+(x.end?'עד '+esc(x.endLabel):'')+'</div></div></div>'});
    h+='</div>';
  }
  // installment purchases still running (computed on the Mac, insights.mjs)
  var IN=D.insights.installments;
  if(IN&&IN.list.length){
    h+='<h2>עסקאות בתשלומים</h2><div class="card" style="margin-top:0"><div class="row"><b style="font-size:17px">עוד '+f0(IN.total)+' ₪</b><b style="font-size:20px" class="amt">'+f0(IN.perMonth)+' ₪ בחודש</b></div>'+
       '<div class="sub" style="margin-top:4px">'+IN.list.length+(IN.list.length===1?' עסקה':' עסקאות')+' · '+(IN.list.length===1?'נגמרת':'האחרונה נגמרת')+' ב'+monthYear(IN.end)+'</div>';
    IN.list.forEach(function(x){
      h+='<div class="item"><div style="min-width:0"><div class="n">'+esc(x.name)+'</div><div class="t">'+esc(cardName(x.card)+' · נשארו '+x.left+' מתוך '+x.n+' · עד '+monthYear(x.end))+'</div></div><div style="text-align:left"><b>'+f2(x.total)+'</b><div class="t">'+f2(x.per)+' לתשלום</div></div></div>'});
    h+='</div>';
  }
  var fl=sum(loans.map(amt)),fr=sum(rents.map(amt)),fx=sum(xf.map(amt)),ft=fl+fr+fx;
  if(ft){var pc=function(v){return (v/ft*100).toFixed(1)};
    h+='<div class="card"><div style="font-weight:600;font-size:16px">הקבועות בחודש: '+f0(ft)+' ₪</div><div class="stack3">'+
      (fl?'<div style="width:'+pc(fl)+'%;background:var(--loan)"></div>':'')+(fr?'<div style="width:'+pc(fr)+'%;background:var(--rent)"></div>':'')+(fx?'<div style="width:'+pc(fx)+'%;background:var(--xfer)"></div>':'')+
      '</div><div class="sub" style="margin-top:10px;display:flex;flex-wrap:wrap;gap:12px">'+(fl?'<span>הלוואות '+pc(fl)+'%</span>':'')+(fr?'<span>שכירות '+pc(fr)+'%</span>':'')+(fx?'<span>העברה '+pc(fx)+'%</span>':'')+'</div></div>'}
  // uncertainty
  var un=[];
  if(D.open.charge>=D.window.from&&D.open.charge<=D.window.to)un.push('המחזור הפתוח של האשראי עדיין רץ: כל עסקה עד '+dmy(D.open.end)+' תעלה את החיוב של '+dm(D.open.charge)+'.');
  var pend=D.txns.filter(function(t){return t.status==='ממתין'});
  if(pend.length)un.push(pend.length+' עסקאות ממתינות ('+f2(sum(pend,'amount'))+' ₪) נספרו לפי הסכום המקורי, כהערכה.');
  D.fixed.forEach(function(x){if(x.uncertain)un.push(x.name+': '+hn(x.uncertain))});
  un.push('הנחה: האשראי והשכירות יורדים מ'+BANK+'. אין חיבור ליתרת העו"ש, לכן אין השוואה ליתרה בפועל.');
  h+='<div class="note"><b>מה לא בטוח</b><ul>'+un.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul></div>';
  $('flow').innerHTML=h;
  if($('goIns'))$('goIns').onclick=function(){show('ins')};
}

/* ---------- spend ---------- */
// ---- months: a cycle is named after the month it is mostly spent in.
// The charge on 10.12 covers purchases 10.11–9.12, so it is "נובמבר". Max 2 (charged on the 1st) likewise.
var MONTHS=['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
function mKey(charge){var d=new Date(charge+'T00:00:00Z');d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-1);return d.toISOString().slice(0,7)}
function mName(k){return MONTHS[+k.slice(5,7)-1]}
var OPENM=mKey(D.open.charge);
var MKEYS=[];D.charges.forEach(function(c){var k=mKey(c.date);if(MKEYS.indexOf(k)<0)MKEYS.push(k)});MKEYS.sort();
var YEARS=[];MKEYS.forEach(function(k){var y=k.slice(0,4);if(YEARS.indexOf(y)<0)YEARS.push(y)});
function mTag(k){return k===OPENM?' (פתוח)':k>OPENM?' (עתידי)':''}
// year + month picker, like the card apps. st = {year, month:'all'|'YYYY-MM'}
function picker(st,allLabel){
  var h='<div class="periods">'+YEARS.map(function(y){return '<button data-y="'+y+'" aria-pressed="'+(st.year===y)+'">'+y+'</button>'}).join('')+'</div>';
  h+='<div class="periods"><button data-m="all" aria-pressed="'+(st.month==='all')+'">'+allLabel+'</button>'+
    MKEYS.filter(function(k){return k.slice(0,4)===st.year}).map(function(k){return '<button data-m="'+k+'" aria-pressed="'+(st.month===k)+'">'+mName(k)+mTag(k)+'</button>'}).join('')+'</div>';
  return h;
}
function bindPicker(root,st,redraw){
  Array.prototype.forEach.call(document.querySelectorAll(root+' [data-y]'),function(b){b.onclick=function(){st.year=b.getAttribute('data-y');st.month='all';redraw()}});
  Array.prototype.forEach.call(document.querySelectorAll(root+' [data-m]'),function(b){b.onclick=function(){st.month=b.getAttribute('data-m');redraw()}});
}
// cash withdrawals (imm) left the account on the day: their month is the cycle they were made in (10th..9th)
function tKey(t){if(!t.imm)return mKey(t.charge);var d=new Date(t.date+'T00:00:00Z');if(d.getUTCDate()<10){d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-1)}return d.toISOString().slice(0,7)}
function inPick(st,t){var k=tKey(t);return st.month==='all'?k.slice(0,4)===st.year:k===st.month}
var S={noTax:false,sel:null,hov:null,year:OPENM.slice(0,4),month:OPENM};
function periodTx(){return D.txns.filter(function(t){return inPick(S,t)})}
// a regular cycle: the charge on the 10th covers purchases from the 10th of the previous month to the 9th
function cycleRange(c){if(c.slice(8)!=='10')return null;var d=new Date(c+'T00:00:00Z');d.setUTCMonth(d.getUTCMonth()-1);var s=d.toISOString().slice(0,10);var e=new Date(c+'T00:00:00Z');e.setUTCDate(e.getUTCDate()-1);return dm(s)+'–'+dm(e.toISOString().slice(0,10))}
function periodLabel(){
  if(S.month==='all')return 'כל '+S.year;
  var ch=D.charges.filter(function(c){return mKey(c.date)===S.month}).map(function(c){return c.date});
  var main=ch.filter(function(c){return c.slice(8)==='10'})[0],other=ch.filter(function(c){return c!==main});
  return mName(S.month)+' '+S.month.slice(0,4)+(main?' · יורד ב-'+dm(main)+' (קניות '+cycleRange(main)+')':'')+(other.length?' · מקס 2 ב-'+other.map(dm).join(', '):'')+(S.month===OPENM?' · עוד מתעדכן':S.month>OPENM?' · עתידי, רק תשלומים':'');
}
function renderSpend(){
  var all=periodTx(),list=S.noTax?all.filter(function(t){return t.cat!==TAX}):all;
  var cats={};list.forEach(function(t){(cats[t.cat]=cats[t.cat]||[]).push(t)});
  var cl=Object.keys(cats).map(function(n){return {n:n,v:sum(cats[n],'amount'),c:color[n]||GREY}}).filter(function(x){return x.v>0}).sort(function(a,b){return (a.n===UNC)-(b.n===UNC)||b.v-a.v});
  var tot=sum(cl,'v'),max=Math.max.apply(null,cl.map(function(x){return x.v}).concat([1]));
  if(!S.sel||!cats[S.sel]){var nt=cl.filter(function(x){return x.n!==TAX});S.sel=nt.length?nt[0].n:(cl.length?cl[0].n:null)}
  var h='<div class="sub">פלייקארד + מקס · '+esc(periodLabel())+' · '+list.length+' עסקאות</div><h1>לאן הלך הכסף</h1>';
  h+=picker(S,'כל השנה');
  h+=wideCharts()+'<div class="narrow">'+paceCard()+'</div>';
  h+='<div class="card" style="text-align:center"><button class="pill" id="tog">'+(S.noTax?'הצג גם מיסים וביטוח לאומי':'הסתר מיסים וביטוח לאומי')+'</button>';
  // donut
  var C=2*Math.PI*125,acc=0,svg='';
  cl.forEach(function(x){var s0=acc/tot;acc+=x.v;var len=Math.max(x.v/tot*C-2.5,1);var on=(S.hov||S.sel)===x.n;
    svg+='<circle data-n="'+esc(x.n)+'" cx="155" cy="155" r="125" fill="none" stroke="'+x.c+'" stroke-width="'+(on?58:46)+'" stroke-dasharray="'+len.toFixed(2)+' '+(C-len).toFixed(2)+'" stroke-dashoffset="'+(-s0*C).toFixed(2)+'" transform="rotate(-90 155 155)" opacity="'+((S.hov&&S.hov!==x.n)?.45:1)+'"></circle>'});
  var hv=S.hov?cl.filter(function(x){return x.n===S.hov})[0]:null;
  h+='<div class="donut"><svg viewBox="0 0 310 310">'+svg+'</svg><div class="mid"><span class="a">'+esc(hv?hv.n:(S.noTax?'בלי מיסים':'סה"כ'))+'</span><span class="b">'+f0(hv?hv.v:tot)+' ₪</span><span class="c">'+(hv?(hv.v/tot*100).toFixed(1)+'%':'')+'</span></div></div>'+
     '<div class="sub">לחץ על פרוסה או על קטגוריה לפירוט</div></div>';
  // category list
  h+='<div class="card" style="padding:10px 8px">';
  cl.forEach(function(x){h+='<button class="cat" data-n="'+esc(x.n)+'" aria-pressed="'+(S.sel===x.n)+'"><div class="top"><span class="l"><span class="sw" style="background:'+x.c+'"></span>'+esc(x.n)+'</span><span><b class="amt">'+f0(x.v)+' ₪</b> <small>'+(x.v/tot*100).toFixed(1)+'%</small></span></div><div class="bar"><i style="width:'+(x.v/max*100).toFixed(0)+'%;background:'+x.c+'"></i></div></button>'});
  h+='</div>';
  // detail
  if(S.sel){var tx=cats[S.sel].slice().sort(function(a,b){return b.amount-a.amount}),st=sum(tx,'amount');
    h+='<div class="card" id="detail"><div class="row"><b style="font-size:19px;display:flex;align-items:center;gap:9px"><span class="dot" style="background:'+(color[S.sel]||GREY)+';width:12px;height:12px"></span>'+esc(S.sel)+'</b><b style="font-size:19px" class="amt">'+f2(st)+' ₪</b></div><div class="sub" style="margin:4px 0 8px">'+tx.length+' חיובים · מהגדול לקטן</div>';
    tx.forEach(function(t){h+=txRow(t,true)});h+='</div>'}
  // insights
  var ins=insights(all);
  if(ins.length){h+='<h2>מה שבולט</h2>';ins.forEach(function(i){h+='<div class="card ins"><div class="t"><span class="dot" style="background:'+i.c+'"></span>'+esc(i.t)+'</div><b>'+esc(i.v)+'</b><p>'+esc(i.x)+'</p></div>'})}
  h+='<div class="note"><b>מה לא בטוח:</b> הקטגוריות הן סיווג אוטומטי לפי categories.txt ולא של חברות האשראי. עסקאות ממתינות נספרות לפי הסכום המקורי, כהערכה.'+(S.month==='all'?' בשנה יש רק את מה שנמשך מאז שהמשיכה האוטומטית התחילה.':'')+'</div>';
  $('spend').innerHTML=h;
  $('tog').onclick=function(){S.noTax=!S.noTax;if(S.noTax&&S.sel===TAX)S.sel=null;S.hov=null;renderSpend()};
  bindPicker('#spend',S,function(){S.sel=null;S.hov=null;renderSpend()});
  Array.prototype.forEach.call(document.querySelectorAll('#spend [data-mk]'),function(b){b.onclick=function(){var k=b.getAttribute('data-mk');S.year=k.slice(0,4);S.month=k;S.sel=null;S.hov=null;renderSpend()}});
  Array.prototype.forEach.call(document.querySelectorAll('#spend [data-n]'),function(b){b.onclick=function(){S.sel=b.getAttribute('data-n');S.hov=S.sel;renderSpend();var d=$('detail');try{d.scrollIntoView({behavior:'smooth',block:'start'})}catch(e){}}});
}
// the month's pace against the last complete months (insights.mjs). Only on the open month.
function paceCard(){
  var P=D.insights.pace;if(!P||S.month!==OPENM)return '';
  if(P.avgSoFar==null)return '<div class="card"><div class="sub">קצב החודש: עוד אין מספיק חודשים מלאים להשוואה (צריך 2, יש '+P.months+').</div></div>';
  var pct=P.avgSoFar?Math.round((P.now-P.avgSoFar)/P.avgSoFar*100):0;
  var cls=pct>=10?'up':pct<=-10?'down':'',word=pct>=10?'יותר מהרגיל':pct<=-10?'פחות מהרגיל':'כמו הרגיל';
  var top=Math.max(P.avgTotal,P.projected||0,P.now,1);
  return '<div class="card pace"><div class="row"><span class="sub">קצב החודש · יום '+P.day+' מתוך '+P.days+'</span><span class="pchip '+cls+'">'+(pct>0?'+':'')+pct+'% · '+word+'</span></div>'+
    '<div class="row" style="margin-top:6px"><b style="font-size:26px;letter-spacing:-.02em" class="amt">'+f0(P.now)+' ₪</b><span class="sub">בממוצע עד היום: '+f0(P.avgSoFar)+' ₪</span></div>'+
    '<div class="bar pbar"><i style="width:'+Math.min(P.now/top*100,100).toFixed(1)+'%"></i><span class="tick" style="inset-inline-start:'+Math.min(P.avgSoFar/top*100,100).toFixed(1)+'%"></span></div>'+
    '<div class="sub" style="margin-top:8px">'+(P.projected!=null?'בקצב הזה החודש ייגמר בכ-'+f0(P.projected)+' ₪. ':'')+'חודש רגיל: כ-'+f0(P.avgTotal)+' ₪.</div>'+
    '<div class="sub" style="font-size:12px;margin-top:4px">לפי '+P.months+' החודשים המלאים האחרונים, לפי תאריך הקנייה. בלי מיסים, מזומן, טיולים ותשלומים ישנים.</div></div>';
}
// wide screens only (the Mac): spending per month (a bar picks the month) and the month's pace as a gauge.
// On the phone the screens stay as Orel approved them (7.12.2026); CSS hides .wide there and .narrow here.
function wideCharts(){
  var mt={};D.txns.forEach(function(t){if(t.cat===TAX)return;var k=tKey(t);if(k<=OPENM)mt[k]=(mt[k]||0)+t.amount});
  var ks=Object.keys(mt).sort().slice(-8),mx=Math.max.apply(null,ks.map(function(k){return mt[k]}).concat([1]));
  var h='<div class="wide"><div class="card"><div class="row"><b style="font-size:17px">הוצאות לפי חודש</b><span class="sub">בלי מיסים · לחיצה בוחרת חודש</span></div><div class="mbars">'+
    ks.map(function(k){return '<button type="button" data-mk="'+k+'" aria-pressed="'+(S.month===k)+'"><span class="col" style="height:'+(mt[k]/mx*100).toFixed(1)+'%"><em>'+f0(mt[k])+' ₪</em></span>'+MON[+k.slice(5)-1]+(k===OPENM?' ·':'')+'</button>'}).join('')+'</div></div>';
  var P=D.insights.pace;
  if(P&&P.avgSoFar!=null&&P.avgTotal){
    var pct=P.avgSoFar?Math.round((P.now-P.avgSoFar)/P.avgSoFar*100):0,top=P.avgTotal*1.4,g=Math.min(P.now/top,1),ga=Math.min(P.avgSoFar/top,1),L=Math.PI*100;
    var a=Math.PI*ga,mx2=130+100*Math.cos(a),my=120-100*Math.sin(a); // the average so far: a dot on the arc, filled from the right
    h+='<div class="card"><div class="row"><b style="font-size:17px">קצב החודש</b><span class="pchip '+(pct>=10?'up':pct<=-10?'down':'')+'">'+(pct>0?'+':'')+pct+'%</span></div>'+
      '<div class="gauge"><svg viewBox="0 0 260 140" aria-hidden="true"><path d="M30 120 A100 100 0 0 1 230 120" fill="none" stroke="var(--track)" stroke-width="18" stroke-linecap="round"/>'+
      '<path class="arc" d="M230 120 A100 100 0 0 0 30 120" fill="none" stroke="'+(pct>=10?'var(--hot)':'var(--good)')+'" stroke-width="18" stroke-linecap="round" stroke-dasharray="'+L.toFixed(1)+'" stroke-dashoffset="'+(L*(1-g)).toFixed(1)+'"/>'+
      '<circle cx="'+mx2.toFixed(1)+'" cy="'+my.toFixed(1)+'" r="6" fill="var(--ink)"/></svg>'+
      '<div class="gv"><b>'+f0(P.now)+' ₪</b><span>יום '+P.day+' מתוך '+P.days+'</span></div></div>'+
      '<div class="glegend"><span>ממוצע עד היום <b>'+f0(P.avgSoFar)+'</b></span><span>בקצב הזה <b>'+f0(P.projected)+'</b></span></div></div>';
  }else h+='<div class="card"><b style="font-size:17px">קצב החודש</b><div class="sub" style="margin-top:8px">עוד אין מספיק חודשים מלאים להשוואה'+(P?' (צריך 2, יש '+P.months+')':'')+'.</div></div>';
  return h+'</div>';
}
// the business screen (from the ☰ menu): its expenses and taxes in the chosen period (business.txt on the Mac)
var B={year:OPENM.slice(0,4),month:'all',open:false,kind:'t',body:'all'}; // kind: all | b (the business's expenses) | t (taxes). body: all | v | m | b
// taxes by body (Orel, 7.12.2026): the three bodies taxes are paid to in Israel, told apart by the payee's name
var TB=[{k:'v',n:'מע"מ',c:'#3F7DCB'},{k:'m',n:'מס הכנסה',c:'#D98A3D'},{k:'b',n:'ביטוח לאומי',c:'#4E9A6B'},{k:'x',n:'אחר',c:GREY}];
function taxBody(t){var d=t.desc||'';return /ביטוח\s*לאומי/.test(d)?'b':/מס\s*הכנסה/.test(d)?'m':/מע.?מ|מכס/.test(d)?'v':'x'}
function bizKey(){return B.kind==='t'&&B.body!=='all'?'biz:t:'+B.body:'biz:'+B.kind}
function renderTax(){
  var it={};((D.business&&D.business.t)||[]).forEach(function(i){it[i]=1});
  var yr=D.txns.filter(function(t){return it[t.id]&&tKey(t).slice(0,4)===B.year});
  var one=B.body==='all'?null:TB.filter(function(b){return b.k===B.body})[0];
  var mine=function(a){return one?a.filter(function(t){return taxBody(t)===one.k}):a};
  var bodies=TB.filter(function(b){return b.k!=='x'||yr.some(function(t){return taxBody(t)==='x'})});
  var h='<div class="sub">העסק · מיסים</div><h1>'+(one?esc(one.n):'מיסים')+'</h1>'+
    '<div class="periods" id="tbody"><button data-body="all" aria-pressed="'+!one+'">הכול</button>'+bodies.filter(function(b){return b.k!=='x'}).map(function(b){return '<button data-body="'+b.k+'" aria-pressed="'+(B.body===b.k)+'">'+esc(b.n)+'</button>'}).join('')+'</div>'+picker(B,'כל השנה');
  var per=mine(yr.filter(function(t){return inPick(B,t)})),tot=sum(per,'amount');
  var when=B.month==='all'?'ב-'+B.year:'ב'+mName(B.month)+' '+B.month.slice(0,4);
  h+='<div class="card"><div class="sub">שילמת '+(one?'ל'+esc(one.n):'למיסים')+' '+when+'</div><div class="amt" style="font-size:32px;font-weight:800">'+f0(tot)+' ₪</div>';
  if(!one)bodies.forEach(function(b){var v=sum(per.filter(function(t){return taxBody(t)===b.k}),'amount');
    h+='<div class="item"><div class="n"><span class="tdot" style="background:'+b.c+'"></span>'+esc(b.n)+'</div><b>'+f0(v)+' ₪'+(tot>0&&!HIDE?' · '+Math.round(v/tot*100)+'%':'')+'</b></div>'});
  else h+='<div class="sub" style="margin-top:6px">'+per.length+' חיובים</div>';
  h+='</div>';
  if(!yr.length)return h+'<div class="card"><div class="sub">אין תשלומי מיסים ב-'+B.year+'.</div></div>';
  if(B.month!=='all'){
    h+='<div class="card"><b style="font-size:17px">החיובים</b>';
    per.slice().sort(function(a,b){return b.date.localeCompare(a.date)}).forEach(function(t){h+=txRow(t,false)});
    h+=(per.length?'':'<div class="sub" style="padding-top:10px">אין חיובים בתקופה הזו</div>')+'</div>';
  }
  {
    var ms=[];for(var i=1;i<=12;i++)ms.push(B.year+'-'+(i<10?'0':'')+i);
    var cell=function(m,k){return sum(yr.filter(function(t){return tKey(t)===m&&(!k||taxBody(t)===k)}),'amount')};
    var cols=one?[one]:bodies,mx=Math.max.apply(null,ms.map(function(m){return sum(mine(yr.filter(function(t){return tKey(t)===m})),'amount')}).concat([1]));
    h+='<div class="card"><div class="row"><b style="font-size:17px">לפי חודש</b><span class="sub">לחיצה פותחת חודש</span></div><div class="tbars">'+
      ms.map(function(m){var tt=cols.reduce(function(s,b){return s+cell(m,b.k)},0);
        return '<button data-tm="'+m+'"'+(B.month===m?' class="on"':'')+' aria-label="'+esc(mName(m))+'"><span class="col" style="height:'+Math.round(tt/mx*118)+'px">'+cols.map(function(b){var v=cell(m,b.k);return v?'<i style="flex:'+v.toFixed(2)+';background:'+b.c+'"></i>':''}).join('')+'</span><span class="ml">'+esc(mName(m)).slice(0,3)+'</span></button>'}).join('')+'</div></div>';
    h+='<div class="card"><b style="font-size:17px">כרטסת '+B.year+'</b><table class="ttab"><tr><th>חודש</th>'+cols.map(function(b){return '<th>'+esc(b.n)+'</th>'}).join('')+(one?'':'<th>סה"כ</th>')+'</tr>'+
      ms.map(function(m){var vs=cols.map(function(b){return cell(m,b.k)}),tt=sum(vs);
        return '<tr data-tm="'+m+'"'+(B.month===m?' class="on"':'')+'><td>'+esc(mName(m))+'</td>'+vs.map(function(v){return '<td>'+(v?f0(v):'–')+'</td>'}).join('')+(one?'':'<td><b>'+(tt?f0(tt):'–')+'</b></td>')+'</tr>'}).join('')+
      '<tr class="tot"><td>שנה</td>'+cols.map(function(b){return '<td>'+f0(sum(yr.filter(function(t){return taxBody(t)===b.k}),'amount'))+'</td>'}).join('')+(one?'':'<td>'+f0(sum(yr,'amount'))+'</td>')+'</tr></table></div>';
  }
  return h;
}
function renderBiz(){
  if(B.kind==='t'){$('biz').innerHTML=renderTax();bindPicker('#biz',B,renderBiz);
    Array.prototype.forEach.call(document.querySelectorAll('#biz [data-body]'),function(b){b.onclick=function(){B.body=b.getAttribute('data-body');renderBiz();CUR=bizKey();markNav()}});
    Array.prototype.forEach.call(document.querySelectorAll('#biz [data-tm]'),function(b){b.onclick=function(){var m=b.getAttribute('data-tm');B.month=B.month===m?'all':m;renderBiz();window.scrollTo(0,0)}});
    return}
  var all=D.txns.filter(function(t){return inPick(B,t)});
  var h='<div class="sub">העסק · לפי business.txt במק</div><h1>'+(B.kind==='b'?'הוצאות העסק':B.kind==='t'?'מיסים וביטוח לאומי':'העסק')+'</h1>'+picker(B,'כל השנה');
  var BZ=D.business;
  if(!BZ||!(BZ.b.length||BZ.t.length))h+='<div class="card"><div class="sub">עוד אין הוצאות שמסומנות כשל העסק. מה נחשב עסק נקבע ב-business.txt במק.</div></div>';
  else h+=bizCard(all,BZ);
  $('biz').innerHTML=h;
  bindPicker('#biz',B,function(){renderBiz()});
  if($('bizTog'))$('bizTog').onclick=function(){B.open=!B.open;renderBiz()};
}
function bizCard(all,BZ){
  var ib={},it={};BZ.b.forEach(function(i){ib[i]=1});BZ.t.forEach(function(i){it[i]=1});
  var bb=all.filter(function(t){return ib[t.id]}),bt=all.filter(function(t){return it[t.id]});
  var h='<div class="card"><div class="row"><b style="font-size:17px">'+(B.month==='all'?'כל '+B.year:mName(B.month)+' '+B.month.slice(0,4))+'</b><b style="font-size:20px" class="amt">'+f0(sum(bb,'amount')+sum(bt,'amount'))+' ₪</b></div>'+
    '<div class="item"><div><div class="n">הוצאות העסק</div><div class="t">'+bb.length+' חיובים</div></div><b>'+f2(sum(bb,'amount'))+'</b></div>'+
    '<div class="item"><div><div class="n">מיסים וביטוח לאומי</div><div class="t">'+bt.length+' חיובים · תשלומי חובה, לא הוצאה</div></div><b>'+f2(sum(bt,'amount'))+'</b></div>';
  if(B.kind!=='all'){var one=B.kind==='b'?bb:bt;h+='<div style="margin-top:10px"></div>';one.slice().sort(function(a,b){return b.date.localeCompare(a.date)}).forEach(function(t){h+=txRow(t,false)});if(!one.length)h+='<div class="sub" style="padding-top:10px">אין חיובים בתקופה הזו</div>'}
  else if(bb.length+bt.length){h+='<button class="pill" id="bizTog" style="margin-top:10px">'+(B.open?'הסתר את החיובים':'הצג את החיובים')+'</button>';
    if(B.open)bb.concat(bt).sort(function(a,b){return b.date.localeCompare(a.date)}).forEach(function(t){h+=txRow(t,false)})}
  return h+'<div class="sub" style="margin-top:10px;font-size:12px">מה נחשב עסק: business.txt במק. רק מה שמובן מאליו, עוד בלי חישוב של הוצאה מוכרת.</div></div>';
}
function txRow(t,chip){
  return '<div class="tx"><span class="dt">'+dm(t.date)+'</span><span class="nm">'+esc(t.desc)+(chip?'':'<span class="cp">'+esc(t.cat)+'</span>')+
    '<div class="meta">'+esc(cardName(t.card))+(abroad(t)?' · '+f2(t.orig)+' '+esc(t.cur):'')+(t.inst?' · תשלום '+esc(t.inst):'')+(t.status==='ממתין'?' · ממתין, הערכה':'')+'</div></span>'+
    (chip?'<span class="ch">'+(abroad(t)?'בחו"ל':'בארץ')+'</span>':'')+'<b>'+f2(t.amount)+'</b></div>';
}
function insights(all){
  var out=[],tot=sum(all,'amount');if(!tot)return out;
  var tax=all.filter(function(t){return t.cat===TAX});
  if(tax.length){var s=sum(tax,'amount');out.push({c:color[TAX]||GREY,t:TAX,v:(s/tot*100).toFixed(1)+'%',x:f0(s)+' ₪ מתוך '+f0(tot)+' ₪. בלי זה, ההוצאות השוטפות הן כ-'+f0(tot-s)+' ₪.'})}
  var ab=all.filter(abroad);
  if(ab.length){var ds=ab.map(function(t){return t.date}).sort(),sa=sum(ab,'amount');out.push({c:'#0071E3',t:'הוצאות בחו"ל',v:f0(sa)+' ₪',x:'כ-'+(sa/tot*100).toFixed(0)+'% מהתקופה. '+ab.length+' עסקאות במט"ח, '+dm(ds[0])+'–'+dm(ds[ds.length-1])+'.'})}
  var subs=all.filter(function(t){return /מנויים/.test(t.cat)});
  if(subs.length){var key={},dup=[];subs.forEach(function(t){var k=t.desc.replace(/[^A-Za-zא-ת ]/g,'').split(' ')[0]+'|'+t.amount;(key[k]=key[k]||[]).push(t)});
    Object.keys(key).forEach(function(k){if(key[k].length>1)dup.push(key[k][0].desc.split(' ')[0]+' נגבה '+key[k].length+' פעמים ב-'+f2(key[k][0].amount)+' ₪')});
    out.push({c:color[subs[0].cat]||GREY,t:'מנויים ותקשורת',v:f0(sum(subs,'amount'))+' ₪',x:subs.length+' חיובים.'+''})}
  var cash=all.filter(function(t){return t.cat==='משיכת כספים'});
  if(cash.length)out.push({c:color['משיכת כספים']||GREY,t:'משיכות מזומן',v:f0(sum(cash,'amount'))+' ₪',x:cash.length+' משיכות. ירדו מיד מהחשבון ולא דרך חיוב האשראי.'});
  var un=all.filter(function(t){return t.cat===UNC});
  if(un.length)out.push({c:GREY,t:'לא מסווג',v:f0(sum(un,'amount'))+' ₪',x:un.length+' עסקאות: '+un.map(function(t){return t.desc}).filter(function(v,i,a){return a.indexOf(v)===i}).join(', ')+'. לכתוב "תסווג" ל-Claude Code.'});
  return out;
}

/* ---------- insights ---------- */
var ICOL={abroad:['var(--xfer-soft)','var(--xfer-ink)'],dup:['var(--xfer-soft)','var(--xfer-ink)'],missing:['var(--rent-soft)','var(--rent-ink)'],up:['var(--rent-soft)','var(--rent-ink)'],
  trip:['var(--accent-soft)','var(--accent-ink)'],newsub:['var(--accent-soft)','var(--accent-ink)'],newso:['var(--accent-soft)','var(--accent-ink)'],large:['var(--purple-soft)','var(--purple-ink)'],
  inst:['var(--teal-soft)','var(--teal-ink)'],jump:['var(--pink-soft)','var(--pink-ink)'],down:['var(--loan-soft)','var(--loan-ink)']};
function icard(i){var c=ICOL[i.type]||['var(--soft)','var(--ink)'];
  return '<div class="card icard"><div class="top"><span class="ichip" style="background:'+c[0]+';color:'+c[1]+'">'+esc(i.label)+'</span>'+(i.isNew&&i.level==='alert'?'<span class="inew">חדש</span>':'')+'<span class="sub" style="margin-inline-start:auto">'+dm(i.date)+'</span></div>'+
    '<div class="ti">'+esc(cardName(i.title))+'</div><div class="am">'+f0(i.amount)+' ₪</div><p>'+esc(hn(cardName(i.text)))+'</p></div>';
}
function renderIns(){
  var I=D.insights,items=I.items,nNew=items.filter(function(i){return i.isNew&&i.level==='alert'}).length;
  var b=$('badge');if(nNew){b.textContent=nNew;b.hidden=false}
  var h='<div class="sub">נמשך '+dmy(D.stamp)+' · '+(nNew?nNew+' חדשים לבדיקה':'אין חדש לבדיקה')+'</div><h1>תובנות</h1>';
  var al=items.filter(function(i){return i.level==='alert'}),inf=items.filter(function(i){return i.level!=='alert'});
  h+='<h2>דורש בדיקה</h2>';
  if(!al.length)h+='<div class="card" style="margin-top:0"><div class="sub">אין חריגים. הכל נראה רגיל.</div></div>';
  al.forEach(function(i){h+=icard(i)});
  if(inf.length){h+='<h2>לידיעה</h2>';inf.forEach(function(i){h+=icard(i)})}
  // subscriptions and standing orders
  var subs=I.subs.filter(function(x){return !x.stale}),pm=sum(subs,'perMonth');
  var ups=subs.filter(function(x){return x.prev!=null&&x.perMonth>x.prev}),upY=sum(ups.map(function(x){return (x.perMonth-x.prev)*12}));
  if(I.subs.length){
    h+='<h2>מנויים והוראות קבע</h2><div class="card" style="margin-top:0"><div class="row"><b style="font-size:17px">'+subs.length+' מנויים והוראות קבע</b><b style="font-size:20px" class="amt">'+f0(pm)+' ₪ בחודש</b></div><div class="sub" style="margin-top:4px">כ-'+f0(pm*12)+' ₪ בשנה (חישוב לפי החיוב האחרון)</div>'+
      (ups.length?'<div class="sub" style="margin-top:4px;color:var(--rent-ink)">'+ups.length+(ups.length===1?' התייקר':' התייקרו')+' בחיוב האחרון: עוד '+f0(upY)+' ₪ בשנה</div>':'');
    I.subs.forEach(function(x){var t=[cardName(x.card)];if(x.standing)t.push('הוראת קבע');if(x.count>1)t.push(x.count+' חיובים');if(x.note)t.push(x.note);if(x.stale)t.push('לא ירד בחיוב האחרון');
      var ch=x.prev!=null&&!x.stale?(x.perMonth>x.prev?'<span class="tag t-rent">התייקר מ-<span class="amt">'+f2(x.prev)+'</span></span>':'<span class="tag t-loan">הוזל מ-<span class="amt">'+f2(x.prev)+'</span></span>'):'';
      h+='<div class="item"'+(x.stale?' style="opacity:.55"':'')+'><div style="min-width:0"><div class="n">'+esc(x.name)+'</div>'+(ch?'<div style="margin-top:3px">'+ch+'</div>':'')+'<div class="t">'+esc(t.join(' · '))+'</div></div><div style="text-align:left"><b>'+f2(x.perMonth)+'</b><div class="t">'+f0(x.perYear)+' ₪ בשנה</div></div></div>'});
    h+='</div>';
  }
  var un=[];
  if(I.hidden.length)un.push('לא מסומנים כי הם ידועים לך (known.txt): '+I.hidden.map(function(k){return k.word+', '+k.note}).join(' · ')+'.');
  if(I.coverage.completeCycles.length<2)un.push('השוואות בין חודשים (מנוי חדש, התייקרות, מנוי שלא ירד, קפיצה בקטגוריה) יתחילו אחרי שיצטברו לפחות שני חיובים מלאים. כרגע: '+I.coverage.completeCycles.length+'.');
  un.push('הלוואות ושכירות יורדות מהבנק ולא מהאשראי, ולכן לא נבדק אם ירדו בפועל.');
  h+='<div class="note"><b>מה לא בטוח</b><ul>'+un.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul></div>';
  $('ins').innerHTML=h;
}

/* ---------- transactions ---------- */
var L={q:'',year:OPENM.slice(0,4),month:'all'};
function renderList(){
  var h='<div class="sub">'+D.txns.length+' עסקאות · '+dmy(D.range.from)+'–'+dmy(D.range.to)+'</div><h1>עסקאות</h1>'+
    '<div class="card"><input type="search" id="q" placeholder="חיפוש בית עסק, קטגוריה או סכום" value="'+esc(L.q)+'">'+picker(L,'כל השנה')+'</div><div class="card" id="res"></div>';
  $('list').innerHTML=h;
  $('q').oninput=function(e){L.q=e.target.value;results()};
  bindPicker('#list',L,renderList);
  results();
}
function results(){
  var q=L.q.trim().toLowerCase();
  var r=D.txns.filter(function(t){return inPick(L,t)&&(!q||(t.desc+' '+t.cat+' '+t.card+' '+t.amount).toLowerCase().indexOf(q)>=0)}).sort(function(a,b){return b.date.localeCompare(a.date)||b.amount-a.amount});
  var h='<div class="row" style="margin-bottom:6px"><span class="sub">'+r.length+' עסקאות</span><b class="amt">'+f2(sum(r,'amount'))+' ₪</b></div>';
  r.slice(0,400).forEach(function(t){h+=txRow(t,false)});
  if(r.length>400)h+='<div class="sub" style="padding-top:10px">מוצגות 400 הראשונות. אפשר לצמצם בחיפוש.</div>';
  $('res').innerHTML=r.length?h:'<div class="sub">אין תוצאות</div>';
}

/* ---------- tabs ---------- */
/* ---------- navigation ----------
   One list for the side menu (wide screens) and the ☰ menu (phone). To add a screen, or a sub-item under a topic
   (Orel, 7.12.2026: "more things under the business, later"), add a line here. tab: also a tab at the bottom of the
   phone. go: the screen, or screen:sub-view. kids: sub-items, shown under their topic (open or closed, remembered). */
var NAV=[
  {go:'flow',label:'תזרים',ic:'↧',tab:1},
  {go:'spend',label:'הוצאות',ic:'◔',tab:1},
  {go:'ins',label:'תובנות',ic:'✦',tab:1,badge:1},
  {go:'list',label:'עסקאות',ic:'⌕',search:1},
  {key:'biz',label:'העסק',ic:'▣',kids:[{go:'biz:t',label:'מיסים'},{go:'biz:t:v',label:'מע"מ',dot:'#3F7DCB',k2:1},{go:'biz:t:m',label:'מס הכנסה',dot:'#D98A3D',k2:1},{go:'biz:t:b',label:'ביטוח לאומי',dot:'#4E9A6B',k2:1},{go:'biz:all',label:'סיכום'}]}
  // "הוצאות העסק" (biz:b) waits for fully / partly recognised expenses (Orel, 7.12.2026)
];
var CUR='flow';
var OPEN={};try{OPEN=JSON.parse(localStorage.getItem('tazrim.nav')||'{}')||{}}catch(e){}
function navHtml(inMenu){
  var h='<form class="msearch" role="search" data-search><button type="submit" aria-label="חיפוש">🔍</button><input type="search" placeholder="חיפוש עסקאות" enterkeyhint="search" autocomplete="off" aria-label="חיפוש עסקאות"></form>';
  NAV.forEach(function(n){
    if(inMenu&&(n.tab||n.search))return; // on the phone: the tabs are below, and the search box above stands for "עסקאות"
    if(n.kids){var op=OPEN[n.key]!==false;
      h+='<button class="nv" type="button" data-grp="'+esc(n.key)+'" aria-expanded="'+op+'"><span class="ic">'+esc(n.ic)+'</span>'+esc(n.label)+'<span class="chev">▾</span></button>'+
         '<div class="nsub"'+(op?'':' hidden')+'>'+n.kids.map(function(k){return '<button class="nv'+(k.k2?' k2':'')+'" type="button" data-go="'+esc(k.go)+'">'+(k.dot?'<span class="tdot" style="background:'+k.dot+'"></span>':'')+esc(k.label)+'</button>'}).join('')+'</div>';
    }else h+='<button class="nv" type="button" data-go="'+esc(n.go)+'"><span class="ic">'+esc(n.ic)+'</span>'+esc(n.label)+(n.badge?'<span class="cnt" data-badge hidden></span>':'')+'</button>';
  });
  return h;
}
function buildNav(){
  var sd=$('side'),mn=$('menu');
  if(sd)sd.innerHTML='<div class="brand"><span class="logo">₪</span>תזרים</div>'+navHtml(false)+'<div class="sfoot">'+(HH.today?'האפליקציה':'הדשבורד במק')+'</div>';
  if(mn)mn.innerHTML=navHtml(true);
  [sd,mn].forEach(function(root){if(!root)return;
    Array.prototype.forEach.call(root.querySelectorAll('[data-go]'),function(b){b.onclick=function(){go(b.getAttribute('data-go'))}});
    Array.prototype.forEach.call(root.querySelectorAll('[data-grp]'),function(b){b.onclick=function(e){e.stopPropagation();var k=b.getAttribute('data-grp');OPEN[k]=b.getAttribute('aria-expanded')!=='true';
      try{localStorage.setItem('tazrim.nav',JSON.stringify(OPEN))}catch(x){}buildNav();markNav()}});
    // 🔍 search: opens the transactions screen with what was typed (empty = all of this year)
    var f=root.querySelector('[data-search]');if(f)f.onsubmit=function(e){e.preventDefault();var q=f.querySelector('input');L.q=q.value;q.blur();q.value='';renderList();go('list')};
  });
  var n=D.insights.items.filter(function(i){return i.isNew&&i.level==='alert'}).length;
  Array.prototype.forEach.call(document.querySelectorAll('[data-badge]'),function(b){b.textContent=n;b.hidden=!n});
}
function markNav(){
  Array.prototype.forEach.call(document.querySelectorAll('[data-go]'),function(b){b.setAttribute('aria-current',String(b.getAttribute('data-go')===CUR))});
  Array.prototype.forEach.call(document.querySelectorAll('[role=tab]'),function(b){b.setAttribute('aria-selected',b.getAttribute('data-tab')===CUR.split(':')[0])});
  if($('menuBtn'))$('menuBtn').classList.toggle('on',!/^(flow|spend|ins)$/.test(CUR));
}
function go(g){
  var p=g.split(':');
  if(p[0]==='biz'){B.kind=p[1]||B.kind||'t';B.body=p[2]||'all';g=bizKey();renderBiz()}
  show(p[0]);CUR=g;markNav();
}
function show(id){
  ['flow','spend','ins','list','biz'].forEach(function(s){if($(s))$(s).hidden=s!==id});
  CUR=id==='biz'?bizKey():id;
  if($('menu'))$('menu').hidden=true;
  if($('menuBtn'))$('menuBtn').setAttribute('aria-expanded','false');
  markNav();
  try{history.replaceState(null,'','#'+id)}catch(e){}
  window.scrollTo(0,0);
}
Array.prototype.forEach.call(document.querySelectorAll('[role=tab]'),function(b){b.onclick=function(){show(b.getAttribute('data-tab'))}});
var mb=$('menuBtn'),mn=$('menu');
if(mb&&mn){
  mb.onclick=function(e){e.stopPropagation();mn.hidden=!mn.hidden;mb.setAttribute('aria-expanded',String(!mn.hidden))};
  if(!window.__tazrimMenu){window.__tazrimMenu=1;document.addEventListener('click',function(e){var m=$('menu'),b=$('menuBtn');if(m&&!m.hidden&&!m.contains(e.target)&&e.target!==b){m.hidden=true;b.setAttribute('aria-expanded','false')}})}
}
// first draw: cards rise in, big numbers count up (not on later redraws, not with hidden amounts or reduced motion)
var calm=false;try{calm=matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){}
document.body.classList.add('anim');setTimeout(function(){document.body.classList.remove('anim')},1200);
renderFlow();renderSpend();renderIns();renderList();if($('biz'))renderBiz();buildNav();markNav();
if(!HIDE&&!calm)Array.prototype.forEach.call(document.querySelectorAll('[data-count]'),function(el){var to=+el.getAttribute('data-count'),t0=null;
  function st(t){t0=t0||t;var p=Math.min((t-t0)/900,1),e=1-Math.pow(1-p,3);el.textContent=Math.round(to*e).toLocaleString('en-US');if(p<1)requestAnimationFrame(st)}requestAnimationFrame(st)});
var hb=$('hideBtn');
function eye(){if(!hb)return;hb.textContent=HIDE?'🙈':'👁';hb.setAttribute('aria-pressed',String(HIDE));hb.setAttribute('aria-label',HIDE?'הצגת סכומים':'הסתרת סכומים')}
if(hb){eye();hb.onclick=function(){HIDE=!HIDE;try{localStorage.setItem('tazrim.hide',HIDE?'1':'0')}catch(e){}eye();renderFlow();renderSpend();renderIns();renderList();if($('biz'))renderBiz()}}
$('foot').textContent='נבנה מקומית מהנתונים שנמשכו ב-'+dmy(D.stamp)+' · הקובץ לא שולח מידע לשום מקום';
var h0=(location.hash||'').slice(1);if(h0==='spend'||h0==='list'||h0==='ins')show(h0);else if(/^biz(:[a-z]+){0,2}$/.test(h0))go(h0);
}
