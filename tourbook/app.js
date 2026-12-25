(()=>{
'use strict';
const $=(x,el=document)=>el.querySelector(x), main=$('#main'),sheet=$('#sheet'),top=$('#top');
const {at,today,ms,plus,key,hrs,slot,base,duty,member,eligible,legs,blocked,free,done,bank}=TB;
const storeKey='ny.tourbook.v1', fresh=()=>TB.initial(), id=()=>crypto.randomUUID?.()||Math.random().toString(36).slice(2);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let s,day=today(),tab=0,period=day.slice(0,7),playing=false,lock=false,stamp='',timer,searchList=[], proposals=[],draft;
const units=window.HOUSES.flatMap(h=>h.units).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
const tour=p=>p==='D'?'Day':'Night', times=p=>p==='D'?'9 AM – 6 PM':'6 PM – 9 AM next day',pts=['D','N'];
const marks={need:'Need off',prefer:'Prefer off',ot:'Open to OT',bank:'Willing to bank',block:'Unavailable'};
const types={regular:'Regular',ot:'Overtime',leave:'Leave',mutual:'Mutual',covered:'Covered',clear:'Off'};
const date=(d,opt={month:'short',day:'numeric'})=>new Date(ms(d)).toLocaleDateString('en-US',{...opt,timeZone:'UTC'});
const long=d=>date(d,{weekday:'short',month:'short',day:'numeric'}),full=d=>date(d,{month:'short',day:'numeric',year:'numeric'}), mn=d=>date(d,{month:'long',year:'numeric'});
const ym=d=>d.slice(0,7), range=(start,n)=>Array.from({length:n},(_,i)=>plus(start,i));
function month(m,n=0){const d=new Date(ms(m+'-01'));d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,7)}
function dates(m){return range(m+'-01',new Date(ms(month(m,1)+'-01')-86400000).getUTCDate())}
function sum(a,fn){return +a.reduce((v,x)=>v+fn(x),0).toFixed(2)}
const commands={calendar:'M4 6h16v15H4z M4 10h16 M8 3v5 M16 3v5 M8 14h2 M14 14h2 M8 17h2',swap:'M3 7h17l-4-4 M21 17H4l4 4',hours:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l4 2',pin:'M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13z M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',profile:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-2a8 5 0 0 1 16 0v2',plus:'M12 5v14 M5 12h14',prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',close:'M6 6l12 12M6 18 18 6',check:'M4 12l5 5L20 6',day:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0 M12 1v2 M12 21v2 M1 12h2 M21 12h2 M4 4l2 2 M18 18l2 2 M4 20l2-2 M18 6l2-2',night:'M21 14A9 9 0 0 1 10 3 9.3 9.3 0 1 0 21 14Z',star:'m12 2 3 6.4 7 1-5 5 1.1 7L12 18l-6.1 3.4 1.1-7-5-5 7-1z',share:'M12 16V2m-4 4 4-4 4 4 M6 10H4v11h16V10h-2',list:'M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1'};
const icon=i=>`<svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${commands[i]}"/></svg>`;
const b=(label,act,cls='secondary',extra='')=>`<button type="button" data-a="${esc(act)}" class="${cls}" ${extra}>${label}</button>`;
const ib=(name,action,title)=>b(icon(name),action,'icon',`aria-label="${title}"`);
const opts=(items,sel)=>Object.entries(items).map(([v,t])=>`<option value="${esc(v)}" ${String(sel)===v?'selected':''}>${esc(t)}</option>`).join('');
const label=(text,inner)=>`<label>${text}${inner}</label>`;
const field=(title,k,val='',type='text',extra='')=>label(title,`<input name="${k}" type="${type}" value="${esc(val)}" ${extra}>`);
const sel=(title,k,val,items)=>label(title,`<select name="${k}">${opts(items,val)}</select>`);
const toggle=(text,k,v=false)=>`<label class="tick"><input type="checkbox" name="${k}" ${v?'checked':''}><span>${text}</span></label>`;
const unit=(title,k,val='',required=false)=>label(title,`<input name="${k}" list="units" maxlength="72" autocapitalize="words" autocomplete="off" placeholder="e.g. Engine 165" value="${esc(val)}" ${required?'required':''}>`);
const dl=()=>`<datalist id="units">${units.map(u=>`<option value="${esc(u)}"></option>`).join('')}</datalist>`;
function unitName(v){let n=v.trim().replace(/^([elrsb])\s*0*(\d+)$/i,(_,k,num)=>({e:'Engine',l:'Ladder',s:'Squad',r:'Rescue',b:'Battalion'})[k.toLowerCase()]+' '+num);return units.find(u=>u.toLowerCase()===n.toLowerCase())||n}
const form=(id,body,submit)=>`<form data-form="${id}" class="stack">${body}<div class="error" role="alert" hidden></div><button type="submit" class="primary wide">${submit}</button></form>`;
const pair=(a,c)=>`<div class="pair">${a}${c}</div>`;
const h=(eyebrow,title)=>`<div><div class="over">${eyebrow}</div><h1>${title}</h1></div>`;
const note=t=>`<p class="muted">${t}</p>`;
const row=(a,c='',end='')=>`<div class="row"><div><strong>${a}</strong>${c?`<small>${c}</small>`:''}</div>${end}</div>`;
const tag=(t,kind='')=>`<span class="tag ${kind}">${t}</span>`;
const panel=(name,inside)=>`<section class="box"><h2>${name}</h2>${inside}</section>`;
const dict=a=>Object.fromEntries(a.map(q=>[q,q]));
const members=()=>Object.fromEntries(s.crew.map(m=>[m.id,m.name]));
const name=w=>esc(member(s,w)?.name||'No partner');
const pickRank=(v)=>sel('Rank','rank',v,dict(TB.ranks));
const pickGroup=v=>sel('Group','group',v,{'0':'Manual chart',...Object.fromEntries(Array.from({length:25},(_,i)=>[i+1,'Group '+(i+1)]))});
const houseLogo='<img class="mark" alt="" src="door.svg">';
const brand=`<div class="brand">${houseLogo}<div>Tourbook<small>New York • Tour planner</small></div></div>`;
const info='Personal planner · Verify your assignment against the current department chart.';
function toast(text){clearTimeout(timer);const el=$('#toast');el.textContent=text;el.classList.add('show');timer=setTimeout(()=>el.classList.remove('show'),3700)}
function save(){
 if(playing)return;
 if(lock)throw Error('This copy is read-only. Check local storage or restore your backup.');
 try{if((localStorage.getItem(storeKey)||'')!==stamp)throw Error('Schedule changed in another tab. Reload before editing.');
 const json=JSON.stringify(s);localStorage.setItem(storeKey,json);stamp=json}
 catch(e){throw Error(e.message||'Storage unavailable. Export a backup.')}
}
function change(fn,msg='Saved'){
 const setupDone=!!s.me.history.length,prev=JSON.stringify(s);try{fn();save()}catch(e){s=JSON.parse(prev);throw e}
 close();render();if(!setupDone)window.scrollTo(0,0);if(msg)toast(playing?'Sample · '+msg:msg);
}
function open(title,body){
 TBDetail.stop();sheet.innerHTML=`<div class="sheethead"><h2 id="cap">${title}</h2>${ib('close','close','Close')}</div><div class="sheetbody">${body}<p class="fail" role="alert" hidden></p></div>`;
 if(!sheet.open)sheet.showModal();sheet.scrollTop=0;
}
function close(){TBDetail.stop();if(sheet.open)sheet.close();sheet.replaceChildren()}
function err(e){
 const f=$(sheet.open?'#sheet .error':'main .error')||$('#sheet .fail');
 if(f){f.hidden=false;f.textContent=e.message;f.scrollIntoView({block:'nearest'})}else toast(e.message)
}
const setupFields=(a={rank:'Firefighter',group:1},n='')=>field('First name or nickname','name',n,'text','required maxlength="38" placeholder="Your name"')+pair(pickRank(a.rank),pickGroup(a.group))+unit('Assigned company or unit','unit',a.unit,true);
function setup(){
 top.innerHTML=`<header><div class="bar">${brand}</div></header>`;
 main.innerHTML=`<div class="start"><div class="intro">${h('Member setup','Your tour book')}<p>Choose your group to build a calendar. Add a partner now or later in Profile.</p><div id="preview"></div></div><div class="box setup">${form('start',setupFields()+field('Assignment effective from','from',ym(today())+'-01','date','required')+`<details><summary>Mutual partner <small>Optional</small></summary><div class="stack">${field('Partner’s name','partner','','text','maxlength="38"')+pair(sel('Partner’s rank','prank','Firefighter',dict(TB.ranks)),pickGroup(0).replace('name="group"','name="pg"').replace('Manual chart','Unknown / manual'))+unit('Partner’s company','pu')}${note('Exact rank required. Choose a group for automatic suggestions.')}</div></details>`+note('Saved on this device only. No badge number or sign-in required.'),'Build my calendar')}${b('Explore a sample schedule','demo','text wide')}</div>${dl()}</div><footer>${info} ${b('Restore a backup','restore','text')}</footer>`;
 preview()
}
function preview(){
 const g=Number($('main [name=group]').value),from=$('main [name=from]').value,d=range(TB.valid(from)&&from>today()?from:today(),26).find(d=>base(g,d)&&!done(d,base(g,d)));
 $('#preview').innerHTML=`<div class="over">Chart preview · ${g?'Group '+g:'Manual'}</div><h2>${d?long(d)+' · '+tour(base(g,d))+' tour':'Set your own tours'}</h2><p>${d?times(base(g,d)):'For schedules outside the 25-group rotation'}</p>`
}
function sample(){
 playing=true;s=fresh();const from=plus(today(),-45),g=1;
 s.me={name:'Taylor',id:'me',history:[{from,group:g,rank:'Firefighter',unit:'Engine 165',partner:'a'}]};
 s.crew=[['Alex','a',16,'Firefighter'],['Sam','s',11,'Firefighter'],['Chris','c',8,'Lieutenant']].map(([name,id,group,rank])=>({name,id,history:[{from,group,rank,unit:'Engine 165'}]}));
 const upcoming=range(plus(today(),1),28).filter(k=>base(g,k));day=upcoming[0];period=ym(day);
 s.slots[key(day,base(g,day))]={kind:'auto',detail:'Ladder 8'};
 const d=upcoming.find((x,i)=>i>0&&base(16,x)!==base(g,x));s.marks[d]='need';
 s.opening=[{id:'credit',day:plus(today(),-3),p:base(g,d),dir:'in',who:'a',rank:'Firefighter'}];
 render();window.scrollTo(0,0)
}
function render(){
 if(!s.me.history.length)return setup();
 const a=at(s.me,today())||s.me.history[0];
 const buttons=['Schedule','Mutuals','Hours','Details'].map((n,i)=>b(icon(['calendar','swap','hours','pin'][i])+n,'page:'+i,'navitem',tab===i?'aria-current="page"':'')).join('');
 top.innerHTML=`<header><div class="bar">${brand}<nav>${buttons}</nav>${b(icon('profile')+'<span>Profile</span>','profile','profile','aria-label="Profile and preferences"')}</div></header>${playing?'<div class="demo">Sample mode · Changes are temporary '+b('Exit sample','exit','text')+'</div>':''}`;
 main.innerHTML=(lock?note('Storage unavailable. Your records are protected from overwriting.'):'')+[calendar,mutuals,hours,details][tab]()+`<footer>${esc(s.me.name)} · ${esc(a.rank)} · ${esc(a.unit)} · ${a.group?'Group '+a.group:'Manual chart'}<br>Local to this device · New York time</footer>`;
 if(tab===3)search('');
}
function tiles(d){return pts.map(p=>slot(s,d,p))}
function nextTour(){
 const now=today();for(const d of range(plus(now,-1),63))for(const t of tiles(d))if(duty(t)&&!done(d,t.p)&&!t.worked)return t;
}
function hero(){
 const t=nextTour();
 if(!t)return `<div class="hero"><div class="over">On your chart</div><h2>No upcoming tours</h2>${b('Add a tour','edit:'+day+':D','white')}</div>`;
 const {d,p}=t, active=d+'T'+(p==='D'?'09:00':'18:00')<=today()+'T'+TB.timeFmt.format(new Date());
 return `<div class="hero"><div class="over">${icon(p==='D'?'day':'night')} ${active?'Current':'Next'} tour · ${t.detail?'Detail':types[t.kind]}</div><h2>${long(d)} · ${tour(p)}</h2><p>${times(p)}</p><div class="hero-actions">${b(icon('pin')+esc(t.unit),'detail:'+key(d,p),'white')}${b('View tour','go:'+d,'ghost')}</div></div>`;
}
function monthHead(m,k){return `<div class="line"><h2>${mn(m+'-01')}</h2><div class="controls">${ib('prev',k+':-1','Previous month')}${b('Today',k+':0','text')}${ib('next',k+':1','Next month')}</div></div>`}
function grid(){
 const m=ym(day),start=m+'-01',days=dates(m),first=new Date(ms(start)).getUTCDay();
 const cells=days.map(d=>{
  const list=tiles(d),events=s.events.filter(e=>e.start<=d&&d<=e.end);
  const active=list.filter(t=>duty(t)||t.kind==='leave'||t.kind==='covered');
  const text=active.map(t=>t.kind==='leave'?'LV':t.kind==='covered'?'Out':t.kind==='ot'?'OT':t.kind==='mutual'?'MX':t.p);
  const code=text.length===2&&text[0]==='D'&&text[1]==='N'?'24':text.join('·');
  const tag=text.includes('OT')?'ot':text.includes('MX')?'mx':text.includes('Out')||text.includes('LV')?'leave':text[0]==='N'?'night':'day';
  const flag=!!(s.marks[d]||events.length||list.some(t=>t.r&&t.r.step<2||t.detail));
  return `<button type="button" data-a="go:${d}" class="cell ${d===day?'selected':''} ${d===today()?'today':''}" aria-pressed="${d===day}" aria-label="${esc(long(d)+' '+active.map(t=>tour(t.p)+' '+types[t.kind]).join(', ')+' '+(marks[s.marks[d]]||''))}"><b>${Number(d.slice(-2))}</b>${flag?'<i></i>':''}<span class="${code?tag:''}">${code}</span></button>`;
 }).join('');
 return `<section class="box cal">${monthHead(m,'month')}<div class="week">${['S','M','T','W','T','F','S'].map(q=>'<small>'+q+'</small>').join('')}${'<div></div>'.repeat(first)}${cells}</div><div class="key"><span><b class="day">D</b> Day</span><span><b class="night">N</b> Night</span><span><b class="ot">OT</b> Overtime</span><span><b class="dot"></b> Plans</span></div></section>`
}
function agenda(d){
 const tasks=s.events.filter(e=>e.start<=d&&d<=e.end),a=at(s.me,d);
 const rows=tiles(d).filter(t=>!free(t)).map(t=>{
 const {p}=t,r=t.r,state=r?(eligible(s,r)?'Review change':r.step<2?'Approval pending':name(r.who)):'';
 return row(tour(p)+' · '+types[t.kind]+(t.worked?' ✓':''),times(p)+'<br>'+esc(t.unit)+(state?'<br>'+state:'')+(blocked(s,d,p)&&duty(t)?'<br><b class="alert">Schedule conflict</b>':''),b(r?'Review':'Edit',r?'req:'+r.id:'edit:'+d+':'+p))+
 (t.kind==='regular'&&!t.worked&&!r?`<div class="actions">${!done(d,p)?b('Find coverage','find:'+d+':'+p,'text'):b('Confirm hours','edit:'+d+':'+p,'text')}${t.detail?b('Parking','detail:'+key(d,p),'text'):''}</div>`:'');
 }).join('');
 const last=slot(s,plus(d,-1),'N');
 return `<section class="box"><div class="line"><h2>${long(d)}</h2>${b(icon('plus')+'Add','add:'+d,'primary')}</div>${duty(last)?note('Night tour from '+date(last.d)+' ends at 9 AM.'):''}${rows||note(a?'No tours starting today.':'Before your first assignment.')}${tasks.map(e=>row(esc(e.title),e.p?tour(e.p)+' tour':'All day',b('Edit','event:'+e.id))).join('')}<div class="actions">${b(icon('star')+(marks[s.marks[d]]||'Set a wish'),'wish:'+d,s.marks[d]?'soft':'secondary')}${b('Obligation','event:new:'+d,'secondary')}</div></section>`
}
function calendar(){
 const pending=s.requests.filter(r=>r.step>=0&&r.step<3).length,unlogged=range(plus(today(),-14),15).flatMap(tiles).filter(t=>duty(t)&&!t.r&&!t.worked&&done(t.d,t.p));
 return `<div class="layout"><div class="stack">${hero()}${pending?b(pending+' mutual'+(pending===1?'':'s')+' in progress','page:1','soft wide'):''}${unlogged.length?b(icon('check')+'Review '+unlogged.length+' recent tours','recent','secondary wide'):''}</div><div class="stack">${grid()}${agenda(day)}</div></div>`
}

function profile(){
 const a=at(s.me,today());
 open('My profile',`<div class="stack">${row(esc(s.me.name),a?esc(a.rank)+' · '+esc(a.unit)+' · '+(a.group?'Group '+a.group:'Manual'):'Assignment pending',b('Edit','person:me'))}
 ${a?row('Mutual partner',name(a.partner)+(a.partner&&at(member(s,a.partner),today())?.rank!==a.rank?' · Different rank, matching paused':''),b('Change','person:me')):''}
 ${b('Assignments & changes','history:me','secondary wide')+b('Manage my crew','crew','secondary wide')}
 <h3>Preferences</h3>${form('prefs',field('Monthly OT goal in hours','goal',s.prefs.goal,'number','min="0" max="744" step=".25" required')+toggle('Favor 24-hour combinations','pref24',s.prefs.pref24)+toggle('Protect weekends when ranking swaps','weekend',s.prefs.weekend),'Save preferences')}
 <h3>My data</h3>${note('Records stay in this browser. Save a backup before clearing storage, changing phones or moving to a Home Screen app.')}
 ${b('Export calendar month','ical','secondary wide')}
 ${!playing?pair(b('Back up','backup'),b('Restore','restore')):''}
 <details><summary>About the chart</summary>${note(info+' This projects a 25-group rotation. Use Manual for other charts. Each night is shown on its start date. The hours shown are nominal tour hours. Group and rank are self-reported.')}
 <p><a href="https://www.nyc.gov/assets/fdny/downloads/pdf/about/do/2026/115_sup_129_2026_eoe.pdf" target="_blank" rel="noreferrer">Group date reference</a> · <a href="https://fdnycalendarapp.com/store-copy.html" target="_blank" rel="noreferrer">Chart reference</a></p>${note('Independent personal planner. No access to department staffing or payroll. Public firehouse directory from NYC Firehouse Atlas.')}
 </details></div>`)
}
function crew(){
 open('My crew',`<div class="stack">${note('Add people you coordinate with. Enter their actual group for matching. Use Manual if unknown.')}${s.crew.map(m=>{let a=at(m,today());return row(esc(m.name),a?esc(a.rank)+' · '+esc(a.unit)+' · '+(a.group?'Group '+a.group:'Manual'):'Future assignment',b('Manage','history:'+m.id))}).join('')}${b(icon('plus')+'Add member','person:new','primary wide')}${b('My profile','profile','text')}</div>`)
}
function history(w){
 const person=w==='me'?s.me:member(s,w);
 open('Assignment history',`<div class="stack"><h3>${esc(person.name)}</h3>${note('The latest assignment effective on a tour’s date controls eligibility. Updating the same date replaces that entry.')}
 ${[...person.history].reverse().map(a=>row(full(a.from)+' · '+esc(a.rank),esc(a.unit)+' · '+(a.group?'Group '+a.group:'Manual')+(w==='me'?'<br>Partner · '+name(a.partner):''),b('Edit','person:'+w+':'+a.from))).join('')}
 ${b('New assignment','person:'+w,'primary wide')}</div>`)
}
function partnerChoices(rank,when){
 return {'':'No partner',...Object.fromEntries(s.crew.filter(m=>at(m,when)?.rank===rank).map(m=>[m.id,m.name]))}
}
function person(w,d){
 const m=w==='me'?s.me:member(s,w),a=at(m,d||today())||m?.history[0]||{rank:(at(s.me,today())||s.me.history[0]).rank,group:0,unit:(at(s.me,today())||s.me.history[0]).unit};
 const when=d||(w==='new'?s.me.history[0].from:!at(m,today())?a.from:today());
 open(w==='me'?'Edit profile':m?'Edit member':'Add member',form('person:'+w,setupFields(a,m?.name)+
 field('Effective from','from',when,'date','required '+(d?'readonly':''))+
 (w==='me'?sel('Mutual partner','partner',a.partner||'',partnerChoices(a.rank,when))+note('Only members with your rank on this date are listed. Add partners in My crew.'):'')+note('Use the start date of the assignment. A same-date entry replaces that date only. Saved work stays intact.'),
 'Save '+(w==='me'?'profile':'member'))+dl())
}
function edit(d,p,overtime=false){
 const t=slot(s,d,p);
 if(t.r)return requestView(t.r.id);
 const complete=done(d,p),cur=base(at(s.me,d)?.group,d)===p;
 open(tour(p)+' tour · '+date(d),form('slot:'+d+':'+p,
 note(times(p)+' · '+hrs(p)+' h'+(overtime?' · Only save an assigned OT tour.':''))+sel('Assignment','kind',overtime?'ot':t.type,{auto:'Follow chart · '+(cur?'Regular':'Off'),regular:'Regular tour',ot:'Overtime',leave:'Approved leave',clear:'Off duty'})+
 unit('Detail location, if assigned','detail',t.detail)+note('A detail changes where you report. Your tour is counted once.')+
 field('Hours','hours',t.hours,'number','min=".25" max="24" step=".25" required')+
 (complete?toggle('I worked these hours','worked',t.worked)+toggle('OT hours matched to a pay stub','paid',t.paid):note('You can confirm worked hours when the tour ends.'))+
 field('Notes','note',t.note,'text','maxlength="150" placeholder="Optional"'),
 'Save tour')+dl()+ (t.detail?b('View parking & directions','detail:'+key(d,p),'text wide'):''))
}
function add(d){
 open('Plan '+long(d),`<div class="stack">${pts.map(p=>{const t=slot(s,d,p);return row(tour(p)+' · '+hrs(p)+' h',types[t.kind]||'Off',b(t.r?'Review':free(t)?'Add tour':'Edit','edit:'+d+':'+p))}).join('')}${b('Request or offer a mutual','manual:'+d)}${b('Set availability or wish','wish:'+d)}${b('Add obligation','event:new:'+d)}</div>`)
}
function wish(d){open('Wish list',form('wish',pair(field('From','start',d,'date','required'),field('Through','end',d,'date','required'))+sel('Preference','mark',s.marks[d]||'need',{'':'Remove preference',...marks})+note('Private wishes guide matching. Need off and Unavailable block new coverage offers. Your assignment stays in effect until changed.'),'Update wish list'))}
function eventView(w,d){
 const e=s.events.find(x=>x.id===w)||{start:d,end:d};
 open('Personal obligation',form('event:'+w,field('Title','title',e.title,'text','maxlength="70" required placeholder="Training, medical, vacation…"')+pair(field('From','start',e.start,'date','required'),field('Through','end',e.end,'date','required'))+sel('Protect','p',e.p||'',{'':'Full calendar day',D:'Day tour',N:'Night tour'})+note('Prevents new incoming mutuals in this window. Record approved leave separately on the tour.'),'Save obligation')+(e.id?b('Remove obligation','removeEvent:'+w,'text wide'):''))
}
const modes={bank:'Bank a tour',repay:'Repay a tour',swap:'Exchange tours'},statuses=['Proposed','Member agreed','Approval recorded','Worked & confirmed'];
const desc=r=>legs(r).map(l=>(l.dir==='out'?'They cover':'You cover')+' '+full(l.day)+' · '+tour(l.p)).join('<br>');
const status=r=>r.step<0?'Cancelled':r.step!==3&&eligible(s,r)?'Review required':statuses[r.step];
function mutuals(){
 const wishes=Object.keys(s.marks).filter(d=>d>=today()).sort();
 const match=[];
 for(const d of wishes){
  if(!['need','prefer','block'].includes(s.marks[d]))continue;
  for(const t of [slot(s,plus(d,-1),'N'),...tiles(d)]){
   if(t.kind==='regular'&&!t.r&&!t.worked&&!done(t.d,t.p)&&!match.some(x=>x.d===t.d&&x.p===t.p))match.push({...t,reason:(t.d===d?'':'Ends '+date(d)+' · ')+marks[s.marks[d]]});
  }
 }
 const req=s.requests.filter(r=>r.step>=0&&r.step<3),past=s.requests.filter(r=>r.step===3||r.step===-1);
 const list=rs=>rs.map(r=>row(name(r.who)+' · '+modes[r.mode],desc(r)+`<br><b class="red">${status(r)}</b>`,b('View','req:'+r.id))).join('');
 return `<div class="line">${h('Plan coverage','Mutuals')}${b(icon('plus')+'New','manual:'+day,'primary')}</div>
 <div class="layout"><div class="stack">${panel('My crew',row((s.crew.length||'No')+' member'+(s.crew.length===1?'':'s'),'Partner · '+name(at(s.me,today())?.partner),b('Manage','crew'))+note('Coverage requires matching ranks on each tour date. Confirm actual availability with the member.'))}
 ${panel('Wish list',wishes.slice(0,10).map(d=>row(long(d),marks[s.marks[d]],(s.marks[d]==='bank'?b('Find tours','offer:'+d,'text'):s.marks[d]==='ot'?b('Add OT','ot:'+d,'text'):'')+b('Edit','wish:'+d))).join('')+(wishes.length>10?note('Showing the next 10. Edit later dates on your calendar.'):'')+b(icon('plus')+'Add dates','wish:'+day,'text wide'))}</div>
 <div class="stack">${panel('Coverage options',match.length?match.slice(0,8).map(t=>row(long(t.d)+' · '+tour(t.p),t.reason,b('Find match','find:'+t.d+':'+t.p))).join(''):note('Mark a scheduled day as Need off or Prefer off to find coverage.'))}
 ${panel('Open requests',list(req)||note('No open requests.'))}
 ${past.length?panel('History',list(past)):''}</div></div>`
}
function find(d,p){
 proposals=TB.suggestions(s,d,p);
 open('Cover '+long(d),`<div class="stack">${note(tour(p)+' tour · '+times(p)+' · '+esc(at(s.me,d)?.rank||'No active assignment'))}
 ${proposals.length?proposals.slice(0,12).map((r,j)=>row(name(r.who)+' · '+modes[r.mode],r.mode==='bank'?'You owe a '+tour(p).toLowerCase()+' after confirmation.':r.mode==='repay'?'Uses a matching day or night already owed.':'Work '+long(r.back)+' · '+tour(r.bp)+(r.join?' · Adjacent tour':''),b('Review','pick:'+j))).join(''):note('No same-rank matches on file with compatible group schedules. Add a crew member or verify an arrangement manually.')}
 ${note('Suggestions use projected charts over the next 42 days. Check both actual schedules and eligibility.')}
 ${b('Make my own proposal','manual:'+d+':'+p)}${b('Manage my crew','crew','text')}</div>`)
}
function willing(d,ot){
 const time=long(d);
 if(ot){
  const options=tiles(d).filter(t=>free(t)&&!t.r&&!blocked(s,d,t.p)&&at(s.me,d)&&!done(d,t.p));
  return open('Overtime · '+time,`<div class="stack">${note('Record overtime once assigned. This does not send an OT request.')+ (options.length?options.map(t=>row(tour(t.p)+' tour',times(t.p),b('Add OT','addot:'+d+':'+t.p))).join(''):note('No open tours on your calendar. Check your schedule and obligations.'))}</div>`);
 }
 proposals=TB.offers(s,d).filter(t=>!done(d,t.p));
 open('Offer coverage · '+time,`<div class="stack">${note('Matches your open time to same-rank members scheduled on their group charts. Confirm with the member.')}
 ${proposals.map((r,i)=>row(name(r.who)+' · '+tour(r.p),r.mode==='repay'?'Return a tour you owe':'Bank '+hrs(r.p)+' h after confirmation',b('Review','pick:'+i))).join('')||note('No compatible projected tours. Check your crew and any personal obligations.')}
 ${b('Make my own proposal','manual:'+d)+b('Manage my crew','crew','text')}</div>`);
}
function manual(d,p){
 if(!s.crew.length)return crew();
 const ref=at(s.me,d),part=p||base(ref?.group,d)||'D';
 open('New agreement',form('manual',pair(field('Tour date','day',d,'date','required'),sel('Tour','p',part,{D:'Day',N:'Night'}))+
 sel('Coverage','dir',free(slot(s,d,part))?'in':'out',{out:'They cover me',in:'I cover them'})+
 '<div id="same"></div>'+sel('Arrangement','mode','bank',modes)+'<div id="trade"></div>'+
 toggle('I verified the member’s actual availability if their group chart differs.','override')+
 note('A chart correction cannot override rank, existing duty or other agreements.'),
 'Review agreement'));manualUpdate(true)
}
function manualUpdate(all){
 const el=$('form',sheet),f=Object.fromEntries(new FormData(el));
 if(all){
 const a=at(s.me,f.day), compatible=s.crew.filter(m=>a&&at(m,f.day)?.rank===a.rank);
 $('#same').innerHTML=sel('Member · '+esc(a?.rank||'No assignment'),'who',f.who||a?.partner,compatible.length?Object.fromEntries(compatible.map(m=>[m.id,m.name])):{'':'No same-rank member'});
 }
 const who=el.elements.who.value;
 $('#trade').innerHTML=f.mode==='swap'?pair(field('Return date','back',f.back||(TB.valid(f.day)?plus(f.day,1):''),'date','required'),sel('Return tour','bp',f.bp||f.p,{D:'Day',N:'Night'})):f.mode==='repay'?sel('Open balance','credit','',{'':'Select a matching tour',...Object.fromEntries(bank(s).filter(x=>!x.held&&!x.settled&&x.who===who&&x.p===f.p&&x.dir!==f.dir&&x.rank===at(s.me,f.day)?.rank).map(x=>[x.id,full(x.day)+' · '+tour(x.p)]))}):'';
}
function review(r,override=false){
 let error=TB.issue(s,r,override);if(error)throw Error(error);
 draft={...r,id:id(),override};
 open('Review agreement',`<div class="stack">${h(modes[r.mode],name(r.who))}${note(desc(r))}${note('Both members · '+esc(at(s.me,r.day).rank))}${note(r.mode==='bank'?(r.dir==='out'?'You will owe them':'They will owe you')+' one '+tour(r.p).toLowerCase()+' after work is confirmed.':r.mode==='swap'?'Each leg stays on the chart for the member covering it.':'Reserves this balance until work is confirmed or the proposal is cancelled.')}${b('Save proposal','propose','primary wide')}${note('Personal record only. You can share the proposal after saving.')}</div>`)
}
function requestView(w){
 const r=s.requests.find(o=>o.id===w),err=r.step>=0&&r.step<3?TB.issue(s,r,r.override):'';
 const steps=['Record member agreement','Record required approval','Confirm completed work'];
 const confirmText=['The other member confirmed this exact arrangement.','I verified that the required approval was given outside Tourbook.','Both members confirmed the agreed work was completed.'];
 let stage=r.step===2&&!legs(r).every(l=>done(l.day,l.p))?note('Confirmation opens once all agreed tours have ended.'):r.step>=0&&r.step<3?form('progress:'+w+':'+r.step,toggle(confirmText[r.step],'ok'),steps[r.step]):'';
 open('Mutual record',`<div class="stack">${h(modes[r.mode],name(r.who))}${note(desc(r))}<div>${tag(status(r))}</div>
 ${err?`<p class="alert">${esc(err)} Check the calendar before relying on this proposal.</p>`:stage}
 ${r.step>=0&&r.step<3?(!err&&r.step===0?b(icon('share')+'Share proposal','share:'+w):'')+b('Cancel agreement','cancel:'+w,'text'):''}
 <details><summary>Activity</summary>${r.log.map((t,i)=>row(i===r.log.length-1&&r.step<0?'Cancelled':statuses[i],new Date(t).toLocaleString('en-US',{timeZone:'America/New_York'}))).join('')}</details>
 ${note('Member and approval acknowledgments are recorded by you. Tourbook does not submit staffing requests.')}</div>`)
}
function opening(){
 if(!s.crew.length)return crew();
 open('Existing tour balance',form('balance',sel('Member','who','',members())+sel('Direction','dir','in',{in:'They owe me',out:'I owe them'})+pair(field('Tour worked','day',plus(today(),-1),'date',`required max="${today()}"`),sel('Tour','p','D',{D:'Day · 9 h',N:'Night · 15 h'}))+toggle('Both of us held the selected matching rank at the time, and we agree this balance is open.','ok')+note('For older balances, add both members’ correct assignment history first.'),'Add balance'))
}


function hours(){
 const sched=dates(period).flatMap(tiles).filter(duty);
 const regular=sched.filter(t=>t.kind==='regular'),ot=sched.filter(t=>t.kind==='ot'),worked=a=>sum(a.filter(t=>t.worked),t=>t.hours);
 const accounts=bank(s),openBal=accounts.filter(c=>!c.settled);
 const stat=(name,n)=>`<div><small>${name}</small><strong>${n} <em>h</em></strong></div>`;
 const view=a=>a.map(t=>row(date(t.d)+' · '+tour(t.p)+' / '+types[t.kind],esc(t.unit)+' · '+t.hours+' h'+(t.worked?t.kind==='ot'?(t.paid?' · Matched':' · Verify pay'):' · Worked':' · Planned'),b(t.r?'View':'Edit','edit:'+t.d+':'+t.p))).join('');
 const total=worked(ot),goal=s.prefs.goal;
 const rec=c=>row(name(c.who)+' · '+(c.dir==='in'?'Owes you':'You owe')+' '+hrs(c.p)+' h',full(c.day)+' · '+tour(c.p)+(c.held?' · Reserved':''),c.held?tag('Pending'):b('Settle','repay:'+c.id));
 return `${h('Personal log','Hours & balances')}<div class="layout"><div class="stack"><section class="box">${monthHead(period,'period')}<div class="stat">${stat('Regular worked',worked(regular))+stat('OT worked',total)}</div>
 ${goal?`<div class="progress"><span style="width:${Math.min(100,total*100/goal)}%"></span></div>${note(total+' of '+goal+' h OT goal')}`:''}
 ${row('Regular planned', 'Includes completed tours',sum(regular,t=>t.hours)+' h')+row('OT planned','Includes completed OT',sum(ot,t=>t.hours)+' h')+row('OT to check','Worked, not matched to a pay stub',worked(ot.filter(t=>!t.paid))+' h')+row('Mutuals worked','Separate from payroll',worked(sched.filter(t=>t.kind==='mutual'))+' h')}
 ${b('Add or edit hours','chooseDate','primary wide')}</section>
 ${panel('Tour log',view(sched)||note('No scheduled work.'))}</div>
 <div class="stack">${panel('Tour bank',note('All dates · Personal balances by member')+'<div class="stat">'+stat('Owed to you',sum(openBal.filter(c=>c.dir==='in'),c=>hrs(c.p)))+stat('You owe',sum(openBal.filter(c=>c.dir==='out'),c=>hrs(c.p)))+'</div>'+openBal.map(rec).join('')+b(icon('plus')+'Existing balance','opening','secondary wide')+note('Each credit stays linked to its member, rank and original day or night tour.')+accounts.filter(c=>c.settled).map(c=>row(name(c.who)+' · Returned',full(c.day)+' · '+tour(c.p))).join(''))}
 ${panel('Overtime',note('Compare your confirmed OT with each pay stub. Mark matching entries in the tour log. This is a personal record, separate from payroll.')+b('Change OT target','profile','text'))}</div></div>`
}
function details(){
 let upcoming=range(plus(today(),-1),90).flatMap(tiles).filter(t=>duty(t)&&t.detail&&!done(t.d,t.p));
 const a=at(s.me,today());
 return `${h('NYC firehouse atlas','Details')}<div class="layout"><div class="stack">${panel('My houses',(a?row(esc(a.unit),'Home company',b('Open','home')):'')+upcoming.map(t=>row(esc(t.unit),long(t.d)+' · '+tour(t.p),b('Open','detail:'+key(t.d,t.p)))).join('')+b(icon('plus')+'Add detail','newdetail','primary wide'))}
 ${note('Public directory snapshot. Confirm temporary quarters and any member parking arrangements directly with the house.')}</div><div class="box"><h2>Find a firehouse</h2><input id="search" type="search" aria-label="Find a firehouse" placeholder="Unit, address or borough" autocomplete="off"><div id="results"></div></div></div>`
}
function search(q){
 const norm=t=>t.toLowerCase().replace(/[^a-z0-9]/g,'');
 const n=norm(unitName(q)),matches=window.HOUSES.filter(h=>h.units.some(u=>norm(u).includes(n))||norm(h.name+h.address+h.borough+h.zip).includes(n)).sort((a,c)=>Number(c.units.some(u=>norm(u)===n))-Number(a.units.some(u=>norm(u)===n)));
 searchList=matches;$('#results').innerHTML=note(matches.length+' locations'+(matches.length>12?' · First 12 shown':''))+matches.slice(0,12).map((h,i)=>row(esc(h.name),esc(h.address)+' · '+esc(h.borough),b('View','lookup:'+i))).join('');
}
function showDetail(unit,d='',p='X'){
 TBDetail.owner=playing?'sample':'private';
 open('Directions & parking',TBDetail.html(unit,d,p));TBDetail.mount(sheet)
}
function download(name,body,type){
 let a=document.createElement('a');const url=URL.createObjectURL(new Blob([body],{type}));a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function ical(){
 const clean=t=>String(t).replaceAll('\\','\\\\').replace(/[\r\n]+/g,' ').replace(/[,;]/g,x=>'\\'+x),key=d=>d.replaceAll('-','');
 const exportMonth=tab===2?period:ym(day),now=new Date().toISOString().replace(/[:-]/g,'').split('.')[0]+'Z';
 let out=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Tourbook//Personal planner//EN','BEGIN:VTIMEZONE','TZID:America/New_York','BEGIN:DAYLIGHT','DTSTART:20070311T020000','RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU','TZOFFSETFROM:-0500','TZOFFSETTO:-0400','END:DAYLIGHT','BEGIN:STANDARD','DTSTART:20071104T020000','RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU','TZOFFSETFROM:-0400','TZOFFSETTO:-0500','END:STANDARD','END:VTIMEZONE'];
 const list=dates(exportMonth).flatMap(tiles).filter(duty);
 for(let t of list){
 let night=t.p==='N';
 out.push('BEGIN:VEVENT','UID:tb-'+t.d+'-'+t.p+'@tourbook.local','DTSTAMP:'+now,'DTSTART;TZID=America/New_York:'+key(t.d)+(night?'T180000':'T090000'),'DTEND;TZID=America/New_York:'+key(night?plus(t.d,1):t.d)+(night?'T090000':'T180000'),'SUMMARY:'+clean(tour(t.p)+' · '+types[t.kind]+' · '+t.unit),'END:VEVENT')
 }
 if(!list.length)throw Error('No duty tours in the selected calendar month.');
 download('Tourbook-'+exportMonth+'.ics',out.concat(['END:VCALENDAR','']).join('\r\n'),'text/calendar;charset=utf-8')
}
function checkImport(t){
 if(!t||t.v!==1||!Array.isArray(t.me?.history)||!t.me.history.length||!Array.isArray(t.crew)||!Array.isArray(t.requests)||!Array.isArray(t.opening)||!Array.isArray(t.events)||!Number.isFinite(t.prefs?.goal))return false;
 const safeID=w=>typeof w==='string'&&/^[a-zA-Z0-9-]{1,70}$/.test(w);
 for(const p of [t.me,...t.crew]){
 if(!safeID(p.id)||typeof p.name!=='string'||!Array.isArray(p.history)||!p.history.length||p.history.some(a=>!TB.valid(a.from)||!TB.ranks.includes(a.rank)||!Number.isInteger(a.group)||a.group<0||a.group>25||typeof a.unit!=='string'))return false;
 }
 if(new Set(t.crew.map(x=>x.id)).size!==t.crew.length)return false;
 for(const [k,v] of Object.entries(t.slots))if(!TB.valid(k.slice(0,-1))||!pts.includes(k.slice(-1))||!['auto','ot','regular','clear','leave'].includes(v.kind)||!Number.isFinite(v.hours)||v.hours<=0||v.hours>24)return false;
 for(const [d,v] of Object.entries(t.marks))if(!TB.valid(d)||!Object.hasOwn(marks,v))return false;
 for(const e of t.events)if(!safeID(e.id)||!TB.valid(e.start)||!TB.valid(e.end))return false;
 for(const r of [...t.requests,...t.opening])if(!safeID(r.id)||!member(t,r.who)||!TB.valid(r.day)||!pts.includes(r.p)||!['in','out'].includes(r.dir)||!TB.ranks.includes(r.rank))return false;
 for(const r of t.requests)if(!Array.isArray(r.log)||![-1,0,1,2,3].includes(r.step)||!Object.hasOwn(modes,r.mode)||legs(r).some(l=>!TB.valid(l.day)||!pts.includes(l.p))||(r.step===3&&eligible(t,r)))return false;
 return true
}
function restore(){open('Restore backup',`<div class="stack">${note('Select your Tourbook JSON backup. Restoring replaces the planner in this browser. Parking notes remain separate.')}<input type="file" id="file" accept=".json,application/json"><div id="confirmRestore"></div></div>`)}
let restoreData;
function confirmRecent(){
 const ts=range(plus(today(),-14),15).flatMap(tiles).filter(t=>duty(t)&&!t.r&&!t.worked&&done(t.d,t.p));
 open('Confirm recent tours',form('recent',note('Select only tours worked as shown. Edit any exceptions on the calendar first.')+ts.map(t=>toggle(full(t.d)+' · '+tour(t.p)+' · '+t.hours+' h · '+esc(t.unit),key(t.d,t.p))).join(''),'Log selected tours'))
}
function startProfile(f){
 const data=fresh(),from=f.from||ym(today())+'-01';
 data.me.name=f.name.trim();if(!data.me.name)throw Error('Enter a name.');
 const partner=f.partner.trim()?id():'';
 if(partner){
 if(f.prank!==f.rank)throw Error('Your mutual partner must hold your exact rank.');
 const other={name:f.partner.trim(),id:partner,history:[]};
 TB.revise(data,other,{from,rank:f.prank,unit:unitName(f.pu)||unitName(f.unit),group:+f.pg});data.crew.push(other);
 }
 TB.revise(data,data.me,{from,rank:f.rank,unit:unitName(f.unit),group:+f.group,partner});s=data;day=from>today()?from:today();period=ym(day);
}
function manage(f,w){
 const p=w==='me'?s.me:w==='new'?{id:id(),history:[]}:member(s,w);
 const a={rank:f.rank,from:f.from,group:+f.group,unit:unitName(f.unit),partner:f.partner||''};
 if(!f.name.trim())throw Error('Enter a name.');
 if(a.partner&&at(member(s,a.partner),a.from)?.rank!==a.rank)throw Error('Choose a partner with the same rank on that date, or select No partner.');
 TB.revise(s,p,a);p.name=f.name.trim();if(w==='new')s.crew.push(p)
}
function saveSlot(f,d,p){
 if(!at(s.me,d))throw Error('Set your first assignment date in Profile before logging this tour.');
 if(TB.reserved(s,d,p))throw Error('Resolve this mutual first.');
 const type=f.kind==='auto'?(base(at(s.me,d).group,d)===p?'regular':'clear'):f.kind;
 const active=['regular','ot'].includes(type);
 if(!active&&(f.worked||f.detail.trim()))throw Error('Select Regular or Overtime for worked hours or a detail.');
 if(f.worked&&!done(d,p))throw Error('Wait until this tour has ended.');
 if(f.paid&&(!f.worked||type!=='ot'))throw Error('Only a worked OT tour can match a pay stub.');
 s.slots[key(d,p)]={kind:f.kind,detail:unitName(f.detail),worked:!!f.worked,hours:+f.hours,note:f.note.trim(),paid:!!f.paid};day=d
}
function rangeCheck(f){
 if(!TB.valid(f.start)||!TB.valid(f.end)||f.start>f.end||plus(f.start,365)<f.end)throw Error('Choose an end date within one year of the start.');
}
function saveOpening(f){
 const a=at(s.me,f.day);
 if(!f.ok||!a||at(member(s,f.who),f.day)?.rank!==a.rank)throw Error('Confirm the balance and matching ranks. Check both assignment start dates.');
 if(!done(f.day,f.p))throw Error('This tour has not ended.');
 if([...s.opening,...s.requests.filter(r=>r.step>=0)].some(r=>r.day===f.day&&r.p===f.p))throw Error('This tour is already recorded.');
 s.opening.push({id:id(),who:f.who,day:f.day,p:f.p,dir:f.dir,rank:a.rank});
}
function submit(act,f){
 const [cmd,w,p]=act.split(':');
 switch(cmd){
  case 'start':return change(()=>startProfile(f),'Calendar created');
  case 'person':return change(()=>manage(f,w),'Assignment saved');
  case 'prefs':return change(()=>s.prefs={goal:+f.goal,weekend:!!f.weekend,pref24:!!f.pref24});
  case 'slot':return change(()=>saveSlot(f,w,p));
  case 'recent':return change(()=>{
    if(!Object.keys(f).length)throw Error('Select the tours you worked.');
    for(const k of Object.keys(f)){const t=slot(s,k.slice(0,10),k[10]);if(duty(t)&&!t.r&&!t.worked&&done(t.d,t.p))s.slots[k]={kind:'auto',...s.slots[k],hours:t.hours,worked:true}}
  },'Worked hours logged');
  case 'wish':rangeCheck(f);return change(()=>{for(let d=f.start;d<=f.end;d=plus(d,1))if(!f.mark)delete s.marks[d];else s.marks[d]=f.mark;day=f.start});
  case 'event':rangeCheck(f);if(!f.title.trim())throw Error('Enter a title.');return change(()=>{s.events=s.events.filter(e=>e.id!==w);s.events.push({...f,id:w==='new'?id():w});day=f.start});
  case 'progress':if(!f.ok)throw Error('Acknowledge this step to continue.');return change(()=>TB.progress(s,w,+p),'Record updated');
  case 'manual':return review({who:f.who,day:f.day,p:f.p,mode:f.mode,dir:f.dir,back:f.back,bp:f.bp,credit:f.credit},!!f.override);
  case 'balance':return change(()=>saveOpening(f));
  case 'repay':{
   const c=bank(s).find(i=>i.id===w);
   return review({day:f.day,p:c.p,who:c.who,dir:TB.other(c.dir),mode:'repay',credit:w},!!f.override)
  }
  case 'select':day=f.day;return edit(f.day,f.p);
  case 'setDetail':return change(()=>{const t=slot(s,f.day,f.p),unit=unitName(f.unit);
   if(!unit||!duty(t)||t.r)throw Error('Choose an assigned regular or OT tour and a destination. Add the tour to your calendar first.');
   const k=key(f.day,f.p);s.slots[k]={kind:'auto',hours:t.hours,...s.slots[k],detail:unit};day=f.day},'Detail saved');
 }
}
document.addEventListener('submit',e=>{const a=e.target.dataset.form;if(!a)return;e.preventDefault();try{submit(a,Object.fromEntries(new FormData(e.target)))}catch(x){err(x)}});
document.addEventListener('change',async e=>{
 const {name:k,form:el}=e.target;
 try{
 if(el?.dataset.form==='start'&&['group','from'].includes(k))preview();
 if(el?.dataset.form==='start'&&k==='rank')el.elements.prank.value=e.target.value;
 if(el?.dataset.form==='person:me'&&['rank','from'].includes(k)){
 const fields=el.elements;
 fields.partner.innerHTML=opts(partnerChoices(fields.rank.value,fields.from.value),fields.partner.value)
 }
 if(el?.dataset.form==='manual'&&['day','mode','who','p','dir'].includes(k))manualUpdate(k==='day');
 if(e.target.id==='file'){
  restoreData=null;$('#confirmRestore').innerHTML='';
  const file=e.target.files[0];if(!file||file.size>5000000)throw Error('Choose a valid backup under 5 MB.');
  const data=JSON.parse(await file.text());if(!checkImport(data))throw Error('Invalid backup. No changes made.');
  restoreData=data;$('#confirmRestore').innerHTML=row(esc(data.me.name),data.requests.length+' mutuals')+b('Replace local planner','confirmRestore','primary wide')
 }
 }catch(x){err(x)}
});
document.addEventListener('input',e=>{if(e.target.id==='search')search(e.target.value)});


async function click(cmd,w,p){
 switch(cmd){
 case 'demo':return sample();
 case 'exit':TBDetail.resetSample();$('#toast').classList.remove('show');playing=false;tab=0;day=today();period=ym(day);s=fresh();window.scrollTo(0,0);return render();
 case 'close':return close();
 case 'profile':return profile();
 case 'crew':return crew();
 case 'history':return history(w);
 case 'person':return person(w,p);
 case 'page':tab=+w;close();render();window.scrollTo(0,0);return;
 case 'month':day=+w?month(ym(day),+w)+'-01':today();return render();
 case 'period':period=+w?month(period,+w):ym(today());return render();
 case 'go':day=w;tab=0;render();if(innerWidth<720)document.querySelector('.cal + .box')?.scrollIntoView({block:'nearest'});return;
 case 'add':return add(w);
 case 'edit':return edit(w,p);
 case 'wish':return wish(w);
 case 'event':return eventView(w,p);
 case 'removeEvent':return open('Remove obligation?',note('Remove this commitment from the planner?')+b('Remove','confirmEvent:'+w,'primary wide'));
 case 'confirmEvent':return change(()=>s.events=s.events.filter(e=>e.id!==w),'Obligation removed');
 case 'recent':return confirmRecent();
 case 'find':return find(w,p);
 case 'pick':return review(proposals[+w]);
 case 'manual':return manual(w,p);
 case 'offer':return willing(w,false);
 case 'ot':return willing(w,true);
 case 'addot':return edit(w,p,true);
 case 'propose':{
 const rec=draft;change(()=>{TB.propose(s,rec,rec.override);tab=1},'Proposal saved');return requestView(rec.id)
 }
 case 'req':return requestView(w);
 case 'cancel':return open('Cancel agreement?',note('Only do this if you have confirmed any required cancellation outside the app. The original schedule will return and any held balance will be released.')+b('Record cancellation','cancelled:'+w,'primary wide'));
 case 'cancelled':return change(()=>{const r=s.requests.find(x=>x.id===w);if(r.step<0||r.step>2)throw Error('Already closed.');r.step=-1;r.log.push(new Date().toISOString())},'Cancellation recorded');
 case 'share':{
 const r=s.requests.find(x=>x.id===w);if(r.step!==0||TB.issue(s,r,r.override))throw Error('Review the agreement before sharing.');
 const message=s.me.name+' · '+modes[r.mode]+' proposal\n'+legs(r).map(l=>(l.dir==='out'?'Can you cover my ':'I can cover your ')+tour(l.p).toLowerCase()+' tour on '+full(l.day)+(l.dir==='out'?'?':'.')).join('\n')+'\nPlease confirm availability. Subject to required approval.';
 if(navigator.share)return navigator.share({text:message});
 return open('Share proposal',note('Copy this message to send it to the member.')+`<textarea readonly rows="6">${esc(message)}</textarea>`);
 }
 case 'opening':return opening();
 case 'repay':{
 const c=bank(s).find(x=>x.id===w),dir=TB.other(c.dir);
 const next=range(today(),60).find(d=>!TB.issue(s,{who:c.who,day:d,p:c.p,mode:'repay',dir,credit:w})&&!done(d,c.p));
 return open('Repay a '+tour(c.p).toLowerCase(),form('repay:'+w,note(name(c.who)+(dir==='out'?' will cover your tour.':' will be covered by you.'))+field('Repayment date','day',next||today(),'date','required')+note(next?'First compatible date on the projected charts.':'Select a verified date with matching ranks.')+toggle('I verified their availability if their base chart differs.','override'),'Review proposal'))
 }
 case 'chooseDate':return open('Add or edit hours',form('select',field('Tour date','day',ym(today())===period?today():period+'-01','date','required')+sel('Tour','p','D',{D:'Day',N:'Night'}),'Open tour'));
 case 'newdetail':{const t=nextTour();return open('Add detail',form('setDetail',pair(field('Date','day',t?.d||today(),'date','required'),sel('Tour','p',t?.p||'D',{D:'Day',N:'Night'}))+unit('Assigned destination','unit','',true)+note('Select an existing tour to change where you report.'),'Save detail')+dl())}
 case 'detail':return showDetail(slot(s,w.slice(0,10),w[10]).unit,w.slice(0,10),w[10]);
 case 'lookup':return showDetail(searchList[+w].id);
 case 'home':return showDetail(at(s.me,today()).unit);
 case 'backup':download('Tourbook-'+today()+'.json',JSON.stringify(s),'application/json');return toast('Planner backup · Private parking notes stay here');
 case 'ical':return ical();
 case 'restore':return restore();
 case 'confirmRestore':if(restoreData&&checkImport(restoreData))return change(()=>{s=restoreData;restoreData=null;tab=0;day=today()},'Restored');
 }
}
document.addEventListener('click',e=>{const el=e.target.closest('[data-a]');if(el)click(...el.dataset.a.split(':')).catch(x=>{if(x.name!=='AbortError')err(x)})});
sheet.addEventListener('cancel',()=>TBDetail.stop());
sheet.addEventListener('click',e=>{if(e.target===sheet&&e.clientY<sheet.getBoundingClientRect().top)close()});
let seen=today();
function refresh(){
 if(!playing&&!sheet.open){const now=today();if(seen!==now){if(day===seen)day=now;seen=now;render()}}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
window.addEventListener('storage',e=>{if(e.key===storeKey&&!playing&&e.newValue!==stamp)toast('Schedule changed in another tab. Reload before editing.')});
try{stamp=localStorage.getItem(storeKey)||'';s=stamp?JSON.parse(stamp):fresh();if(stamp&&!checkImport(s))throw Error('Invalid record')}
catch(e){lock=true;s=fresh()}
render();
if(lock)toast('Local storage unavailable. No saved records will be overwritten.');
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{});
})();
