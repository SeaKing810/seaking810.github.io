// Tourbook. Calendar keys are dates in New York, never instants in the phone's current zone.
const TB=(()=>{
const ranks=['Firefighter','Lieutenant','Captain','Battalion Chief','Deputy Chief','Deputy Assistant Chief','Assistant Chief','Chief of Department'];
const dateFmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const timeFmt=new Intl.DateTimeFormat('en-GB',{timeZone:'America/New_York',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const today=(now=new Date())=>{let m=Object.fromEntries(dateFmt.formatToParts(now).map(p=>[p.type,p.value]));return m.year+'-'+m.month+'-'+m.day};
const ms=d=>Date.parse(d+'T00:00:00Z');
const plus=(d,n)=>new Date(ms(d)+86400000*n).toISOString().slice(0,10);
const valid=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(ms(d))&&plus(d,0)===d;
const at=(person,d)=>person?.history.filter(x=>x.from<=d).sort((a,b)=>b.from.localeCompare(a.from))[0];
const key=(d,p)=>d+p, hrs=p=>p==='D'?9:15, other=dir=>dir==='in'?'out':'in';
const end=(d,p)=>p==='D'?d+'T18:00':plus(d,1)+'T09:00';
const done=(d,p,now=new Date())=>end(d,p)<=today(now)+'T'+timeFmt.format(now);
function base(g,d){
 if(!Number.isInteger(g)||g<1||g>25)return '';
 const z=((g-1-3*((ms(d)-ms('2026-12-31'))/86400000))%25+25)%25;
 return z<6?'D':z>=15&&z<21?'N':'';
}
function initial(){return {v:1,me:{id:'me',name:'',history:[]},prefs:{goal:18,weekend:false,pref24:true},crew:[],slots:{},marks:{},requests:[],opening:[],events:[]}}
const member=(s,id)=>s.crew.find(m=>m.id===id);
function legs(r){return [{day:r.day,p:r.p,dir:r.dir},...(r.mode==='swap'?[{day:r.back,p:r.bp,dir:other(r.dir)}]:[])]}
function stamp(s,r){
 return JSON.stringify(legs(r).map(l=>[s.me,member(s,r.who)].map(m=>{const a=at(m,l.day);return a?[a.rank,a.group,a.unit]:null})))
}
function baseSlot(s,d,p){
 const raw=s.slots[key(d,p)]||{},a=at(s.me,d);
 const kind=raw.kind&&raw.kind!=='auto'?raw.kind:(base(a?.group,d)===p?'regular':'');
 return {...raw,p,d,kind,unit:raw.detail||a?.unit||'',hours:raw.hours??hrs(p),type:raw.kind||'auto'};
}
function eligible(s,r){
 const m=member(s,r.who);
 if(!m||!['bank','repay','swap'].includes(r.mode)||!['in','out'].includes(r.dir))return 'Choose a member and agreement type.';
 for(const l of legs(r)){
  if(!valid(l.day)||!['D','N'].includes(l.p))return 'Choose a valid tour.';
  const a=at(s.me,l.day),b=at(m,l.day);
  if(!a||!b||!ranks.includes(a.rank)||a.rank!==b.rank)return 'Exact rank match required on every tour date.';
 }
 if(r.sig&&stamp(s,r)!==r.sig)return 'An assignment changed. Recheck both schedules and recreate this proposal.';
 return '';
}
function live(s,r){return r.step===3||(r.step>=0&&!eligible(s,r))}
function reserved(s,d,p,skip){return s.requests.find(r=>r!==skip&&r.step>=0&&legs(r).some(l=>l.day===d&&l.p===p))}
function slot(s,d,p){
 const b=baseSlot(s,d,p),r=reserved(s,d,p);
 if(r&&live(s,r)&&r.step>=2){
  let l=legs(r).find(a=>a.day===d&&a.p===p);
  return {...b,kind:l.dir==='in'?'mutual':'covered',unit:l.dir==='in'?at(member(s,r.who),d)?.unit||'':b.unit,r,worked:r.step===3&&l.dir==='in',hours:hrs(p)};
 }
 return {...b,r};
}
const duty=t=>['regular','ot','mutual'].includes(t.kind);
const free=t=>!t.kind||t.kind==='clear';
function blocked(s,d,p){
 const next=plus(d,1),hard=k=>['need','block'].includes(s.marks[k]);
 return s.events.some(e=>(e.start<=d&&e.end>=d&&(!e.p||e.p===p))||(p==='N'&&!e.p&&e.start===next))||hard(d)||(p==='N'&&hard(next));
}
function bank(s){
 const settled=new Set(s.requests.filter(r=>r.mode==='repay'&&r.step===3).map(r=>r.credit));
 const pending=new Set(s.requests.filter(r=>r.mode==='repay'&&r.step>=0&&r.step<3).map(r=>r.credit));
 return s.opening.concat(s.requests.filter(r=>r.mode==='bank'&&r.step===3)).map(r=>({id:r.id,day:r.day,who:r.who,p:r.p,dir:r.dir,rank:r.rank,settled:settled.has(r.id),held:pending.has(r.id)}));
}
function issue(s,r,override=false){
 const msg=eligible(s,r);
 if(msg)return msg;
 const m=member(s,r.who);
 if(r.mode==='swap'&&key(r.day,r.p)===key(r.back,r.bp))return 'The two legs must be different.';
 for(const l of legs(r)){
  const t=baseSlot(s,l.day,l.p),a=at(m,l.day);
  if(reserved(s,l.day,l.p,r))return 'There is already an agreement for this tour.';
  if(t.worked)return 'This tour is already logged.';
  if(l.dir==='out'&&t.kind!=='regular')return 'Select one of your regular tours for coverage.';
  if(l.dir==='in'&&(!free(t)||blocked(s,l.day,l.p)))return 'You are busy, unavailable or already working this tour.';
  if(!override&&a.group&&(base(a.group,l.day)===l.p)!==(l.dir==='in'))return 'Their base chart conflicts. Verify their actual schedule.';
 }
 if(r.mode==='repay'){
  const bal=bank(s).find(c=>c.id===r.credit);
  if(!bal||bal.who!==r.who||bal.dir===r.dir||bal.p!==r.p||bal.day>r.day||bal.settled||bal.rank!==at(s.me,r.day)?.rank||s.requests.some(o=>o!==r&&o.step>=0&&o.credit===bal.id))return 'No matching open balance for this member, rank and tour.';
 }
 return '';
}
function propose(s,r,override=false){
 if(s.requests.some(o=>o.id===r.id))throw Error('Duplicate request.');
 const e=issue(s,r,override);if(e)throw Error(e);
 s.requests.unshift({...r,override,sig:stamp(s,r),step:0,rank:at(s.me,r.day).rank,log:[new Date().toISOString()]});
}
function progress(s,id,expected,now=new Date()){
 const r=s.requests.find(x=>x.id===id);
 if(!r||r.step<0||r.step!==expected||r.step>2)throw Error('The agreement changed. Check its status.');
 const e=issue(s,r,r.override);if(e)throw Error(e);
 if(r.step===2&&!legs(r).every(l=>done(l.day,l.p,now)))throw Error('Wait until all tours have ended before confirming the work.');
 r.step++; r.log.push(now.toISOString());
}
function suggestions(s,d,p){
 if(!at(s.me,d)||baseSlot(s,d,p).kind!=='regular'||reserved(s,d,p))return [];
 const options=[];
 for(const m of s.crew){
  const h=at(m,d),t={day:d,p,dir:'out',who:m.id,mode:'bank'};
  if(!h?.group||issue(s,t))continue;
  const boost=at(s.me,d).partner===m.id?6:0;
  const credit=bank(s).find(b=>b.who===m.id&&b.dir==='in'&&b.p===p&&b.rank===h.rank&&!b.held&&!b.settled&&b.day<=d);
  if(credit)options.push({...t,mode:'repay',credit:credit.id,score:95+boost});
  let best;
  for(let n=1;n<=42;n++){
   const back=plus(d,n),bp=base(at(m,back)?.group,back);
   if(!bp||s.marks[back]==='prefer')continue;
   const swap={...t,mode:'swap',back,bp};
   if(issue(s,swap))continue;
   const adj=bp==='D'?[slot(s,back,'N'),slot(s,plus(back,-1),'N')]:[slot(s,back,'D'),slot(s,plus(back,1),'D')];
   const join=adj.some(a=>duty(a)&&!(a.d===d&&a.p===p));
   const weekend=[0,6].includes(new Date(ms(back)).getUTCDay());
   const score=55+boost+(join&&s.prefs.pref24?12:0)+(bp===p?6:0)-(weekend&&s.prefs.weekend?20:0)-n/5;
   if(!best||best.score<score)best={...swap,score,join};
  }
  if(best)options.push(best);
  options.push({...t,score:15+boost});
 }
 return options.sort((a,b)=>b.score-a.score);
}
function offers(s,d){
 const results=[];
 for(const m of s.crew){
  const p=base(at(m,d)?.group,d);
  if(!p)continue;
  const t={day:d,p,who:m.id,dir:'in',mode:'bank'};
  if(issue(s,t))continue;
  const owed=bank(s).find(c=>!c.settled&&!c.held&&c.dir==='out'&&c.who===m.id&&c.p===p&&c.day<=d&&c.rank===at(s.me,d)?.rank);
  const score=at(s.me,d)?.partner===m.id?1:0;
  if(owed)results.push({...t,mode:'repay',credit:owed.id,score:score+2});
  results.push({...t,score});
 }
 return results.sort((a,b)=>b.score-a.score);
}
function revise(s,person,entry){
 if(!valid(entry.from)||!ranks.includes(entry.rank)||!entry.unit?.trim()||!Number.isInteger(entry.group)||entry.group<0||entry.group>25)throw Error('Check rank, company, group and effective date.');
 const old=person.history;
 person.history=old.filter(a=>a.from!==entry.from).concat(entry).sort((a,b)=>a.from.localeCompare(b.from));
 if(s.requests.some(r=>r.step===3&&stamp(s,r)!==r.sig)){person.history=old;throw Error('This edit would change a completed mutual. Use a later effective date.')}
 if(person===s.me&&Object.entries(s.slots).some(([k,v])=>v.worked&&(!at(s.me,k.slice(0,10))||(['unit','group','rank'].some(x=>at({history:old},k.slice(0,10))?.[x]!==at(person,k.slice(0,10))?.[x]))))){person.history=old;throw Error('Use a date after recorded work so your log stays intact.')}
}
return {ranks,today,ms,timeFmt,plus,valid,at,key,hrs,other,end,done,base,initial,member,legs,stamp,baseSlot,eligible,live,reserved,slot,duty,free,blocked,bank,issue,propose,progress,suggestions,offers,revise};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=TB;
