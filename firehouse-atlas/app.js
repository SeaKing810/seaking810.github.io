"use strict";
(() => {
  const {houses, stats, boroughs, neighborhoods} = window.ATLAS;
  const divisionData = window.FIRE_DIVISIONS;
  const divisionOf = h => divisionData.houses[h.id];
  const divisionLabel = h => "Division " + divisionOf(h);
  const byId = new Map(houses.map(h => [h.id, h]));
  const home = new Map();
  for (const h of houses) for (const name of h.units) home.set(name, h);
  const el = id => document.getElementById(id);
  const safe = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const format = v => v == null ? "—" : v.toLocaleString("en-US");
  const textSort = (a,b) => a.localeCompare(b,"en",{numeric:true});
  const labels = {runs:"Runs", fires:"Fires", allHands:"All-hands or higher"};
  const fieldFor = {runs:"runs", fires:"fires", allHands:"allhands"};
  const abbreviations = {Engine:"E", Ladder:"L", Squad:"SQ", Rescue:"R", Battalion:"B", Division:"D", Marine:"M", Hazmat:"HM"};
  const unitTypes = ["Engine","Ladder","Squad","Rescue","Marine","Hazmat","Battalion","Division","Special"];
  const typesLabel = {Hazmat:"Hazmat", Special:"Special units"};
  const boroughNames = ["Bronx","Brooklyn","Manhattan","Queens","Staten Island"];
  const yearRows = Object.fromEntries(Object.entries(stats).map(([year,rows]) => [year,new Map(rows.map(row=>[row.name,row]))]));
  const state = {year:el("year").value, metric:"runs", borough:"", division:"", showDivisions:true, type:"", query:"", view:"houses", selectedId:null, selectedUnit:null, district:null};
  const comparisonLimit = 10;
  const comparison = new Set();
  const geographyByHouse = new Map();
  function jurisdiction(h) {
    if (!geographyByHouse.has(h.id)) geographyByHouse.set(h.id, window.AtlasGeography?.at(h.lon,h.lat)||{});
    return geographyByHouse.get(h.id);
  }
  const bnFor = h=>jurisdiction(h).battalion;
  function selectionChanged(detail) {
    window.dispatchEvent(new CustomEvent("atlas:selection",{detail}));
  }
  function forgetSelection() {
    if(state.selectedId || state.place || state.selectedUnit) window.AtlasExplore?.clearTarget();
    state.place=null;state.selectedId=null;state.selectedUnit=null;state.district=null;
  }
  let displayedHouses = [], displayedUnits = [], scrollMemory = 0;
  function canonical(s) {
    return String(s ?? "").normalize("NFKD").toLowerCase()
      .replace(/\b(?:engine|ladder|squad|rescue|battalion|division|marine|tower ladder)\s+(?:company\s+)?(?=\d)/g, word => ({engine:"e",ladder:"l",squad:"sq",rescue:"r",battalion:"b",division:"d",marine:"m","tower ladder":"l"}[word.trim().replace(/\s+company$/,"")] || word))
      .replace(/\b(eng|lad|tl|e|l|sq|r|b|d|m)\s*[-#.]?\s*0*(\d+)\b/g, (_,kind,n)=>({eng:"e",lad:"l",tl:"l"}[kind] || kind)+n)
      .replace(/[’']/g,"").replace(/[\u0300-\u036f]/g,"")
      .replace(/[^a-z0-9]+/g," ").trim();
  }
  const queries = new Map();
  function indexed(value) {
    if (!queries.has(value)) queries.set(value,canonical(value));
    return queries.get(value);
  }
  function matches(haystack,words) {
    return words.every(w => /^(?:e|l|sq|r|b|d|m)\d+$/.test(w) || /^\d+$/.test(w)
      ? haystack.split(" ").includes(w)
      : haystack.includes(w));
  }
  function aliases(row) {
    return row.number == null ? row.name : row.name+" "+(abbreviations[row.type] || row.type)+row.number+" "+row.number;
  }
  // Names are attached to a building. Only an explicitly attributed name
  // narrows a match to one resident company, keeping the pin metric honest.
  const directory = window.ATLAS_NICKNAMES || {houses:{}, sources:[]};
  const nicknameStatus = {former:"Former", reported:"Community name", building:"Building"};
  const nicknames = h => directory.houses[h?.id] || [];
  const forCompany = (n,unit) => n.unit ? n.unit===unit : /^(Engine|Ladder|Squad|Rescue|Marine|Hazmat) /.test(unit);
  const nameIndex = new Map();
  for(const list of Object.values(directory.houses)) for(const n of list) {
    nameIndex.set(n,[n.name,...(n.aliases||[])].map(name=>indexed(name.replace(/&/g," and "))));
  }
  const nameKey = s=>canonical(s.replace(/&/g," and ")).replace(/^the /,"");
  function exactNickname(n,key) {
    return key && nameIndex.get(n).some(v=>v.replace(/^the /,"")===key);
  }
  function nicknameMatches(n,words) {
    return words.length && nameIndex.get(n).some(s=>matches(s,words));
  }
  function shortScope(n) {
    const company=n.unit?.replace(/^(Engine|Ladder|Squad|Rescue|Marine) (\d+)$/,(_,kind,num)=>abbreviations[kind]+num);
    return [company,nicknameStatus[n.status]].filter(Boolean).join(" ");
  }
  function nicknameText(h,unit=null) {
    const list=nicknames(h).filter(n=>!unit||forCompany(n,unit));
    if(!list.length)return "";
    const words=canonical(state.query).split(" ").filter(Boolean);
    const key=nameKey(state.query);
    const exact=list.filter(n=>exactNickname(n,key));
    const hits=exact.length?exact:list.filter(n=>nicknameMatches(n,words));
    const seen=new Set();
    // Keep one name per company in compact views, surfacing a matching alias first.
    return (hits.length?hits:list).filter(n=>{
      const group=n.unit||"house";
      if(seen.has(group))return false;
      seen.add(group);return true;
    }).map(n=>(n.status?nicknameStatus[n.status]+" · ":"")+n.name).join("  /  ");
  }
  function nicknameLine(h,unit) {
    const text=nicknameText(h,unit);
    return text?'<span class="row-nickname">'+safe(text)+'</span>':"";
  }
  function nicknameBlock(h,list=nicknames(h)) {
    const groups=new Map();
    for(const n of list) {
      const key=shortScope(n);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(n.name);
    }
    if(!groups.size)return "";
    return '<div class="house-nicknames" role="group" aria-label="Nicknames">'+[...groups].map(([label,names])=>
      '<div>'+(label?'<span class="nickname-scope">'+safe(label)+'</span> ':"")+safe(names.join(" · "))+'</div>'
    ).join("")+'</div>';
  }
  // Keep the directory and comparisons text-only. A detail view requests just
  // the selected house's artwork, with no map URL or search terms in the referrer.
  function patchIdentity(h) {
    const photos=window.ATLAS_PATCHES?.[h?.id];
    if(!photos?.length)return nicknameBlock(h);
    const names=nicknames(h);
    const tile=(photo,i,caption=false)=>{
      const label=safe(photo.units.join(" / "));
      return '<button type="button" class="patch-tile" aria-label="View patch for '+label+'" aria-haspopup="dialog" data-patch-house="'+safe(h.id)+'" data-patch-index="'+i+'">'
        +'<span class="patch-frame"><img alt="" referrerpolicy="no-referrer" decoding="async" src="'+safe(photo.src)+'">'
        +'<span class="patch-missing">View source</span><svg class="ui-icon" aria-hidden="true"><use href="#i-zoom"/></svg></span>'
        +(caption?'<span class="patch-unit">'+label+'</span>':'')+'</button>';
    };
    const paired=photos.length>1;
    if(paired && names.every(n=>n.unit && photos.some(p=>p.units.includes(shortScope({unit:n.unit}))))) {
      const groups=photos.map(p=>names.filter(n=>p.units.includes(shortScope({unit:n.unit}))));
      if(groups.every(list=>list.length))return '<div class="patch-identity paired">'+photos.map((p,i)=>
        '<div class="patch-row">'+tile(p,i)+nicknameBlock(h,groups[i])+'</div>').join("")+'</div>';
    }
    const strip=photos.map((p,i)=>tile(p,i,paired || (h.name.includes(" / ") && p.units.length===1))).join("");
    return '<div class="patch-identity'+(paired?' paired':'')+'"><div class="patch-row"><div class="patch-strip">'+strip+'</div>'
      +(nicknameBlock(h)||'<span class="patch-hint">View patch</span>')+'</div></div>';
  }
  function showPatch(id,index) {
    const photos=window.ATLAS_PATCHES?.[id], photo=photos?.[index], h=byId.get(id);
    if(!photo || !h)return;
    const dialog=el("patchDialog"), label=photo.units.join(" / ");
    el("patchTitle").textContent=h.name;
    el("patchBody").innerHTML='<div class="patch-art"><img alt="'+safe(label)+' patch or logo" referrerpolicy="no-referrer" src="'+safe(photo.src)+'">'
      +'<p class="patch-missing">Image unavailable. Try the collection link below when you’re online.</p></div>'
      +'<p class="patch-caption">'+safe(label)+(label==="L116"?' · Historical design with former Engine 261':'')+'</p>'
      +'<a href="'+safe(photo.href)+'" target="_blank" rel="noopener noreferrer">Source · '+safe(photo.credit)+' ↗</a>';
    if(!dialog.open)dialog.showModal();
  }
  // Ask Maps for the nearest panorama on demand. Panoramas can change over
  // time, so use the pin coordinates and leave the initial heading to Maps.
  function streetViewLink(place) {
    if(!Number.isFinite(place?.lat)||!Number.isFinite(place?.lon)||
       Math.abs(place.lat)>90||Math.abs(place.lon)>180)return "";
    const viewpoint=encodeURIComponent(place.lat+","+place.lon);
    const url="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint="+viewpoint;
    return '<a class="street-view" href="'+safe(url)+'" target="_blank" rel="noopener noreferrer">'
      +'<svg class="ui-icon" aria-hidden="true"><use href="#i-panorama"/></svg>'
      +'Google Street View<span class="sr-only"> near '+safe(place.name)+' (opens Google Maps)</span>'
      +'<svg class="ui-icon" aria-hidden="true"><use href="#i-external"/></svg></a>';
  }
  // Only the selected address requests an exterior, never the full directory.
  // Keep the source and license available even if the photo host is offline.
  function housePhoto(h,large=false) {
    const photo=window.ATLAS_HOUSE_PHOTOS?.[h?.id];
    if(!photo)return "";
    const source=safe(photo.href), external=' target="_blank" rel="noopener noreferrer"';
    const label=safe(h.name), alt=safe(photo.note||("Exterior of "+h.name+" at "+h.address));
    const image='<img alt="'+alt+'" decoding="async" referrerpolicy="no-referrer" src="'+safe(photo.src)+'">';
    const license=photo.licenseURL && photo.licenseURL!==photo.href
      ?'<a href="'+safe(photo.licenseURL)+'"'+external+'>'+safe(photo.license)+'</a>':safe(photo.license);
    return '<figure class="house-photo"><div class="photo-frame">'
      +(large?'<a href="'+source+'"'+external+' aria-label="Open original photo of '+label+'">'+image+'</a>'
        :'<button type="button" aria-label="Enlarge photo of '+label+'" aria-haspopup="dialog" data-exterior="'+safe(h.id)+'">'
          +image+'<span class="photo-zoom"><svg class="ui-icon" aria-hidden="true"><use href="#i-zoom"/></svg></span></button>')
      +'<span class="photo-missing">Photo unavailable · <a href="'+source+'"'+external+'>Open original ↗</a></span></div>'
      +'<figcaption>'+(photo.note?'<span class="photo-note">'+safe(photo.note)+'</span>':'')
      +(photo.year?'<time datetime="'+safe(photo.year)+'">'+safe(photo.year)+'</time> · ':'')
      +'<a href="'+source+'"'+external+'>'+safe(photo.credit)+' ↗</a>'+(license?' · '+license:'')+'</figcaption></figure>';
  }
  function showExterior(id) {
    const h=byId.get(id),figure=housePhoto(h,true);
    if(!figure)return;
    el("exteriorTitle").textContent=h.name;
    el("exteriorAddress").textContent=h.address+" · "+h.borough;
    el("exteriorBody").innerHTML=figure+streetViewLink(h);
    el("exteriorDialog").showModal();
  }
  function nicknameSources(h) {
    const names=nicknames(h);
    if(!names.length)return "";
    return '<details class="breakdown nickname-sources"><summary>Nickname sources</summary>'
      +'<p>Local names vary by company and era. A company number identifies a name specific to that unit.</p>'
      +names.map(n=>'<p><b>'+safe([shortScope(n),n.name].filter(Boolean).join(" · "))+'</b><br>'
        +n.refs.map(ref=>{
          const [label,url]=directory.sources[ref];
          return '<a target="_blank" rel="noopener noreferrer" href="'+safe(url)+'">'+safe(label)+'</a>';
        }).join(" · ")+'</p>').join("")+'</details>';
  }
  function houseIndex(h) { return indexed([h.name,h.address,h.area,h.borough,...h.units].join(" ")); }
  function visibleRows() { return yearRows[state.year]; }
  function metricValue(row) { return row?.[fieldFor[state.metric]] ?? null; }
  function descending(a,b) { return (b ?? -1) - (a ?? -1); }
  function ranked(rows) { return [...rows].sort((a,b)=>descending(metricValue(a),metricValue(b)) || textSort(a.name,b.name)); }
  function classifyRows(h, words, rows, key) {
    if (state.battalion && String(jurisdiction(h).battalion)!==state.battalion) return null;
    if (state.borough && h.borough !== state.borough) return null;
    if (state.division && String(divisionOf(h)) !== state.division) return null;
    const residents = h.units.map(name=>rows.get(name)).filter(Boolean);
    const candidates = residents.filter(r=>!state.type || r.type===state.type);
    if (!candidates.length && (state.type || residents.length)) return null;
    const directMatches = words.length ? candidates.filter(r=>matches(indexed(aliases(r)), words)) : candidates;
    const exact=words.length ? nicknames(h).filter(n=>exactNickname(n,key)) : [];
    const hits=exact.length ? exact : words.length ? nicknames(h).filter(n=>nicknameMatches(n,words)) : [];
    const nameMatches=hits.length ? candidates.filter(r=>hits.some(n=>forCompany(n,r.name))) : [];
    const nicknameHit=hits.length && (nameMatches.length || !state.type && hits.some(n=>!n.unit));
    if (!directMatches.length && words.length && !nicknameHit && !matches(houseIndex(h),words)) return null;
    const active = ranked(directMatches.length ? directMatches : nameMatches.length ? nameMatches : candidates);
    const value = metricValue(active[0]);
    return {id:h.id, lon:h.lon, lat:h.lat, borough:h.borough, division:divisionOf(h), label:h.name, nickname:nicknameText(h), exactName:!!(nicknameHit && exact.length), h, active, value};
  }
  function populate() {
    const rows = visibleRows();
    const normalized = canonical(state.query);
    const words = normalized ? normalized.split(" ") : [];
    const key = nameKey(state.query);
    displayedHouses = houses.map(h=>classifyRows(h, words, rows, key)).filter(Boolean)
      .sort((a,b)=>descending(a.value,b.value) || textSort(a.label,b.label));
    // Avoid incidental substring matches (e.g. "Ten House" matching StaTEN).
    // Keep single-word geographic searches such as Bushwick available.
    if ((words.length>1 || key.length<=3) && displayedHouses.some(x=>x.exactName))
      displayedHouses = displayedHouses.filter(x=>x.exactName);
    const allowedHouses = new Set(displayedHouses.map(x=>x.id));
    displayedUnits = ranked([...rows.values()].filter(row=>{
      if (state.type && row.type!==state.type) return false;
      const h = home.get(row.name);
      if (!h) return !state.borough && !state.division && !state.battalion && matches(indexed(aliases(row)),words);
      if (!allowedHouses.has(h.id)) return false;
      if (!words.length) return true;
      if (matches(indexed(aliases(row)), words)) return true;
      if (nicknames(h).some(n=>forCompany(n,row.name)&&nicknameMatches(n,words))) return true;
      const physical = indexed([h.address,h.area,h.borough].join(" "));
      if (matches(physical,words)) return true;
      return words.length>1 && matches(houseIndex(h),words);
    }));
  }
  function shortName(r) { return abbreviations[r.type] && r.number!=null ? abbreviations[r.type]+r.number : r.name; }
  function option(select,value,label) { select.add(new Option(label,value)); }
  boroughNames.forEach(b=>option(el("borough"),b,b));
  divisionData.areas.features.forEach(({properties})=>option(el("division"),String(properties.division),properties.name));
  unitTypes.forEach(t=>option(el("unitType"),t,typesLabel[t] || t));
  const requestedDivision = new URLSearchParams(window.location.search).get("division");
  if (Array.from(el("division").options).some(item => item.value === requestedDivision)) {
    state.division = requestedDivision;
    el("division").value = requestedDivision;
  }
  function syncDivisionLink() {
    const url = new URL(window.location.href);
    if (state.division) url.searchParams.set("division", state.division);
    else url.searchParams.delete("division");
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);
  }
  const map = window.FireMap;
  map.init(el("mapCanvas"),boroughs,id=>selectHouse(id,null),neighborhoods,window.ATLAS.context,divisionData.areas);

  const districtByName=new Map(Object.entries(window.COMPANY_DISTRICTS||{}).map(([name,[labelPoint,coordinates]])=>
    [name,{geometry:{type:"MultiPolygon",coordinates},properties:{labelPoint}}]));
  function districtsAt(h) {
    let engineCount=0;
    return h.units.filter(unit=>districtByName.has(unit)).map(unit=>{
      const [kind,num]=unit.split(" ");
      const color=kind==="Ladder"?"#a6c8ff":kind==="Engine"&&engineCount++?"#ffadd6":"#ffda73";
      return {unit,short:abbreviations[kind]+num,color,feature:districtByName.get(unit)};
    });
  }
  function districtControls(h) {
    el("districtStrip").hidden=!h;
    if(!h)return [];
    // On small screens the details are below the map. Keep the same photo
    // accessible beside the district controls without scrolling the map away.
    const thumbnail=el("mapPhoto"), photo=window.ATLAS_HOUSE_PHOTOS?.[h.id];
    if(thumbnail.dataset.exterior!==h.id){
      thumbnail.hidden=!photo;
      thumbnail.dataset.exterior=h.id;
      thumbnail.setAttribute("aria-label","View house photo of "+h.name);
      thumbnail.innerHTML=photo?'<img alt="" referrerpolicy="no-referrer" src="'+safe(photo.src)+'"><svg class="ui-icon" aria-hidden="true"><use href="#i-zoom"/></svg>':"";
    }
    const choices=districtsAt(h);
    const active=state.district;
    const visible=choices.filter(d=>!active||d.unit===active);
    const options=el("districtOptions");
    const current=options.contains(document.activeElement)?document.activeElement.dataset.district:null;
    const multi=choices.length>1;
    const title=multi?"Company districts":"Company district";
    el("districtTitle").textContent=choices.length?title:"Location only";
    options.classList.toggle("is-triple",choices.length>2);
    options.innerHTML=(multi?'<button type="button" data-district="" aria-pressed="'+(!active)+'">All</button>':"")
      +choices.map(({unit,color,short})=>{
        const key='<i aria-hidden="true" style="--key:'+color+'"></i>';
        if(!multi&&visible.length)return '<span>'+key+safe(unit)+'</span>';
        return '<button type="button" data-district="'+safe(unit)+'" aria-label="Show '+safe(unit)+' district" aria-pressed="'+(unit===active)+'">'
          +key+'<b class="abbr">'+safe(short)+'</b><b class="full">'+safe(unit)+'</b></button>';
      }).join("");
    if(current!=null)Array.from(options.children).find(b=>b.dataset.district===current)?.focus({preventScroll:true});
    const who=active||h.name;
    el("districtNote").textContent=visible.length
      ?"NYC administrative districts. These lines don’t show first-due coverage."
      :"NYC publishes no company district for "+who+"."+(choices.length?" Select another company at this house to see its district.":"");
    return visible;
  }
  function markSelection() {
    const chosen=byId.get(state.selectedId);
    const areas=districtControls(chosen);
    const pins=displayedHouses.filter(({h})=>{
      const facility = /Command|Academy/.test(h.name)&&!h.units.some(n=>/^(Engine|Ladder|Squad|Rescue|Marine) \d/.test(n));
      return el(facility?"showFacilities":"showHouses")?.checked!==false || h.id===state.selectedId;
    });
    map.draw(pins,{selectedId:chosen?.id ?? null,areas,metric:state.metric,borough:state.borough,division:state.division,showDivisions:state.showDivisions});
  }
  function renderLegend() {
    el("legend").innerHTML=map.legend(state.metric).map(item=>
      '<span><i aria-hidden="true" style="background:'+safe(item.color)+'"></i>'+safe(item.label)+'</span>').join("");
  }
  // Set company names like the numbered plates on a station house. Preserve
  // the complete name for the other facilities and the accessible button text.
  function stationPlates(title) {
    return title.split(" / ").map(name=>{
      const unit=/^(Engine|Ladder|Squad|Rescue|Marine|Battalion|Division) (\d+)$/.exec(name);
      if(!unit)return '<span class="station-name">'+safe(name)+'</span>';
      return '<span class="station-plate"><span class="plate-type">'+safe(unit[1])+'</span> <b>'+unit[2]+'</b></span>';
    }).join('<span class="plate-separator"> / </span>');
  }
  function listRows() {
    const asHouse=state.view==="houses", items=asHouse?displayedHouses:displayedUnits;
    const metricName=labels[state.metric];
    const groupByBattalion=asHouse && state.borough && !state.query && !state.battalion;
    if(groupByBattalion)items.sort((a,b)=>(jurisdiction(a.h).battalion||99)-(jurisdiction(b.h).battalion||99));
    let previousBattalion;
    el("sideHeader").innerHTML='<h2 class="panel-title" id="panelTitle" tabindex="-1">'+(state.division?'Division '+safe(state.division)+' directory':'Directory')+'</h2>'
      +'<div class="seg" aria-label="Directory view"><button type="button" data-view="houses" aria-pressed="'+asHouse+'">Houses <span>'+displayedHouses.length+'</span></button>'
      +'<button type="button" data-view="units" aria-pressed="'+(!asHouse)+'">Units <span>'+displayedUnits.length+'</span></button></div>'
      +'<div class="column-head"><span>'+(asHouse?'Firehouse':'Unit')+'</span><span>'+safe(metricName)+' ↓</span></div>';
    if (!items.length) {
      if(asHouse && displayedUnits.length) {
        el("sideBody").innerHTML='<div class="empty"><h3>Unit found</h3><p>The matching unit records have no verified location on the map.</p><button class="back-button" data-view="units">View matching units</button></div>';
        return;
      }
      if(state.query && !el("exploreResults").hidden && el("exploreResults").querySelector("button[data-result]")){
        el("sideBody").innerHTML='<div class="empty"><p>Choose a place from the search results above.</p></div>';return;
      }
      el("sideBody").innerHTML='<div class="empty"><h3>No matches</h3><p>Try a nickname, company number, street, or a different filter.</p><button class="back-button" data-clear>Clear filters</button></div>';
    } else {
      el("sideBody").innerHTML=items.map(item=>{
        const h=asHouse?item.h:home.get(item.name);
        const title=asHouse?h.name:item.name, val=asHouse?item.value:metricValue(item);
        const location=h ? divisionLabel(h)+(bnFor(h)?" · Bn "+bnFor(h):"")+" · "+h.borough+" · "+h.address : "Quarters unverified";
        const driver=asHouse&&item.active?.length ? shortName(item.active[0]) : "";
        const bn=h&&jurisdiction(h).battalion;
        const section=groupByBattalion && previousBattalion!==bn ? '<div class="bn-section"><strong>'+safe(bn?'Battalion '+bn:'Other locations')+'</strong>'+(bn?'<button type="button" data-print-bn="'+bn+'">Print box book</button>':'')+'</div>' : '';
        previousBattalion=bn;
        return section+'<button type="button" class="house-row" '+(asHouse?'data-house="'+safe(h.id)+'"':'data-unit="'+safe(item.name)+'"')+'>'
          +'<span class="row-main"><span class="row-title">'+stationPlates(title)+'</span>'+nicknameLine(h,asHouse?null:item.name)+'<span class="row-address">'+safe(location)+'</span></span>'
          +'<span class="row-value">'+format(val)+(driver?'<small>'+safe(driver)+'</small>':'')+'</span></button>';
      }).join("");
    }
  }
  function showDetail(h, singleUnit) {
    const rows=visibleRows();
    const residents=h ? h.units.map(n=>rows.get(n)).filter(Boolean) : [rows.get(singleUnit)].filter(Boolean);
    const missing=h ? h.units.filter(n=>!rows.has(n)) : [];
    const ordered=[...residents].sort((a,b)=>unitTypes.indexOf(a.type)-unitTypes.indexOf(b.type)||textSort(a.name,b.name));
    const head=h?h.name:singleUnit;
    const affiliations = new Set(ordered.filter(r=>r.type==="Engine"||r.type==="Ladder").map(r=>window.ATLAS.commands[r.name]).filter(Boolean).map(c=>"Division "+c.division+" · Battalion "+c.battalion));
    const affiliation = affiliations.size===1 ? [...affiliations][0] : "";
    const sourceLinks = h ? [...new Set([...(h.sources||[]),...Object.values(h.unitSources||{}).flat(),...ordered.map(r=>window.ATLAS.commands[r.name]?.source).filter(Boolean)])] : [];
    const describeSource = url => {
      if(url.includes("open-house")) return "FDNY Open House locations";
      if(url.includes("nyc.gov") && url.includes("sup_")) return "FDNY company command assignments";
      if(url.includes("Firehouse-Listing")) return "NYC Open Data firehouse directory";
      if(url.includes("Facilities-Database")) return "NYC City Planning facilities directory";
      if(url.includes("fdnewyork.com")) return "FDNewYork firehouse listings";
      if(url.includes("stationboss")) return "StationBoss firehouse directory";
      return new URL(url).hostname.replace("www.","");
    };
    el("sideHeader").innerHTML='<button type="button" class="back-button" data-back>‹ Back to directory</button>'
      +'<div class="detail-head"><h2 class="panel-title" id="panelTitle" tabindex="-1">'+safe(head)+'</h2></div>'
      +patchIdentity(h)
      +'<p class="detail-address">'+safe(h?[h.address,h.borough].filter(Boolean).join(" · "):"Quarters unverified")+'</p>'
      +(h?.area?'<p class="detail-area">'+safe(h.area)+'</p>':"")
      +housePhoto(h)
      +streetViewLink(h)
      +(h?'<p class="geographic-division">'+safe(divisionLabel(h))+' area</p>':"")
      +(affiliation?'<p class="command-line">Engine/ladder command · '+safe(affiliation)+'</p>':"")
      +(h?'<div class="house-actions"><button type="button" class="compare-pick" data-compare="'+safe(h.id)+'">+ Compare house</button><a href="https://maps.apple.com/?ll='+h.lat+','+h.lon+'&amp;q='+encodeURIComponent(h.name)+'" target="_blank" rel="noopener">Street map</a></div>':"");
    const th='<th scope="col">Unit</th><th scope="col">Runs</th><th scope="col">Fires</th><th scope="col">All-hands<small>or higher</small></th>';
    const tableRows=ordered.map(row=>{
      const name=safe(row.name);
      const label=districtByName.has(row.name)?'<button class="map-unit" type="button" aria-label="Map '+name+' district" data-district="'+name+'">'+name+'</button>':name;
      return '<tr'+(row.name===(state.district||state.selectedUnit)?' class="chosen-unit"':'')+'><th scope="row">'+label+'</th><td>'+format(row.runs)+'</td><td>'+format(row.fires)+'</td><td>'+format(row.allhands)+'</td></tr>';
    }).join("");
    const breakdown=ordered.map(row=>'<tr><th scope="row">'+safe(row.name)+'</th><td>'+format(row.ems)+'</td><td>'+format(row.emergencies)+'</td></tr>').join("");
    const noteList=ordered.filter(row=>row.note).map(row=>'<p><b>'+safe(row.name)+'.</b> '+safe(row.note)+'</p>').join("");
    el("sideBody").innerHTML='<div class="detail-body"><div class="detail-section-title"><h3>Company activity</h3><span>'+state.year+'</span></div>'
      +(ordered.length?'<table class="units-table"><thead><tr>'+th+'</tr></thead><tbody>'+tableRows+'</tbody></table>'
        +'<details class="breakdown"><summary>Emergency breakdown</summary><table class="units-table"><thead><tr><th scope="col">Unit</th><th scope="col">Medical</th><th scope="col">Emergencies</th></tr></thead><tbody>'+breakdown+'</tbody></table><p>Medical runs are shown separately for engines. A dash means the source gives no separate count.</p></details>'
        :'<p class="detail-notes">No annual unit figures were matched to this facility.</p>')
      +(missing.length?'<p class="detail-notes"><b>Additional listed units</b><br>'+safe(missing.join(", "))+' · No separate annual entry.</p>':"")
      +(noteList?'<div class="detail-notes note-alert"><b>Published figures</b>'+noteList+'</div>':'')
      +(h?.note?'<div class="detail-notes"><b>Location note</b><p>'+safe(h.note)+'</p>'+(h.source?'<a href="'+safe(h.source)+'" target="_blank" rel="noopener">Location reference</a>':'')+'</div>':'')
      +(h?.unitNotes?Object.entries(h.unitNotes).map(([name,note])=>'<p class="detail-notes"><b>'+safe(name)+'.</b> '+safe(note)+'</p>').join(""):"")
      +(!h?'<p class="detail-notes">'+safe(window.ATLAS.unverified[singleUnit] || "This unit’s quarters could not be verified for the map.")+'</p>':"")
      +nicknameSources(h)
      +(sourceLinks.length?'<details class="breakdown"><summary>Location and assignment sources</summary><ul>'+sourceLinks.map(url=>'<li><a href="'+safe(url)+'" target="_blank" rel="noopener">'+safe(describeSource(url))+'</a></li>').join("")+'</ul></details>':"")
      +'<p class="detail-source">Source · <a target="_blank" rel="noopener" href="https://www.fdnewyork.com/randw_'+state.year.slice(2)+'.asp">'+state.year+' Runs and Workers</a></p></div>';
    if(h) updateCompareButton();
  }
  function draw() {
    populate();markSelection();renderLegend();
    const h=byId.get(state.selectedId);
    window.AtlasExplore?.renderSearch();
    if(state.place)window.AtlasExplore.renderPlace(state.place); else if(h||state.selectedUnit) showDetail(h,state.selectedUnit); else listRows();
    if(h)window.AtlasExplore?.enrichHouse(h);
    el("clearSearch").hidden=!state.query;
    el("clearFilters").disabled=!(state.query||state.type||state.borough||state.division||state.battalion||h||state.selectedUnit||state.place);
    el("factHouses").textContent=houses.length;
    el("factUnits").textContent=visibleRows().size;
    el("status").textContent=h?"Selected "+h.name:displayedHouses.length+" "+(displayedHouses.length===1?"house":"houses")+" and "+displayedUnits.length+" "+(displayedUnits.length===1?"unit":"units")+" match.";
  }
  function syncSelectionRoute() {
    if(state.selectedId)window.AtlasExplore?.route("house",state.selectedId);
    else if(state.place?.kind==="box")window.AtlasExplore?.route("box",state.place.id);
  }
  function focusHeading() { el("panelTitle")?.focus({preventScroll:true}); }
  function revealDistricts() {
    const strip=el("districtStrip");
    if(window.matchMedia("(max-width: 800px)").matches||strip.getBoundingClientRect().top<0||
      el("mapCanvas").getBoundingClientRect().bottom>window.innerHeight)strip.scrollIntoView({block:"start"});
  }
  function selectDistrict(name) {
    state.district=name||null;
    state.selectedUnit=state.district;
    markSelection();
    for(const button of el("sideBody").querySelectorAll("button[data-district]"))
      button.closest("tr").classList.toggle("chosen-unit",button.dataset.district===name);
    el("status").textContent=name?name+" district selected":"Showing all company districts at this house";
    map.reset();
    window.AtlasExplore?.route("house",state.selectedId);
    revealDistricts();
  }
  function backToDirectory() {
    forgetSelection();
    draw();
    if(displayedHouses.length===1)map.focus(displayedHouses[0]);
    el("sideBody").scrollTop=scrollMemory;focusHeading();
  }
  el("districtStrip").addEventListener("click",e=>{
    const b=e.target.closest("button");
    if(b?.dataset.exterior)showExterior(b.dataset.exterior);
    else if(b?.hasAttribute("data-back"))backToDirectory();
    else if(b?.hasAttribute("data-district"))selectDistrict(b.dataset.district);
  });
  function selectHouse(id, unit) {
    if(!byId.has(id)) return;
    if(!state.selectedId)scrollMemory=el("sideBody").scrollTop;
    const match=displayedHouses.find(item=>item.id===id);
    const direct=match?.active.length===1?match.active[0]:null;
    const words=canonical(state.query).split(" ").filter(Boolean);
    const filtered=direct&&(state.type||words.length&&(matches(indexed(aliases(direct)),words)
      || nicknames(match.h).some(n=>n.unit===direct.name&&nicknameMatches(n,words))));
    window.AtlasExplore?.clearTarget();
    state.place=null;state.selectedId=id;state.selectedUnit=unit;
    state.district=unit||(filtered?direct.name:null);
    draw();el("sideBody").scrollTop=0;
    el("sidePanel").parentElement.scrollTop=0;
    map.reset();
    focusHeading();
    window.AtlasExplore?.route("house",id);
    selectionChanged({house:byId.get(id)});
  }
  function selectUnit(name) {
    const h=home.get(name);
    if(h) { selectHouse(h.id,name);return; }
    scrollMemory=el("sideBody").scrollTop;forgetSelection();state.selectedUnit=name;draw();el("sideBody").scrollTop=0;focusHeading();
  }
  function resetFilters() {
    state.query="";state.type="";state.borough="";state.division="";state.battalion="";el("battalionFilter").value="";
    el("search").value="";el("borough").value="";el("unitType").value="";el("division").value="";
    syncDivisionLink();filterChanged();map.reset();
  }
  function filterChanged() {
    forgetSelection();scrollMemory=0;
    draw();el("sideBody").scrollTop=0;
  }
  el("sidePanel").addEventListener("click",event=>{
    const b=event.target.closest("button");if(!b)return;
    if(b.dataset.patchHouse) showPatch(b.dataset.patchHouse,Number(b.dataset.patchIndex));
    else if(b.dataset.exterior) showExterior(b.dataset.exterior);
    else if(b.dataset.printBn) window.AtlasGeography.boxBook(Number(b.dataset.printBn));
    else if(b.dataset.compare) toggleComparison(b.dataset.compare);
    else if(b.hasAttribute("data-back")) backToDirectory();
    else if(b.hasAttribute("data-district"))selectDistrict(b.dataset.district);
    else if(b.dataset.view){state.view=b.dataset.view;draw();el("sideBody").scrollTop=0;el("sideHeader").querySelector('[aria-pressed="true"]').focus({preventScroll:true});}
    else if(b.dataset.house) selectHouse(b.dataset.house,null);
    else if(b.dataset.unit) selectUnit(b.dataset.unit);
    else if(b.hasAttribute("data-clear")) resetFilters();
  });
  el("search").addEventListener("input",e=>{state.query=e.target.value;filterChanged();if(displayedHouses.length===1)map.focus(displayedHouses[0]);else if(!state.query)map.reset();});
  el("clearSearch").onclick=()=>{el("search").value="";state.query="";filterChanged();map.reset();el("search").focus();};
  el("clearFilters").onclick=resetFilters;
  el("division").onchange=e=>{
    state.division=e.target.value;
    syncDivisionLink();filterChanged();
  };
  el("showDivisions").onchange=e=>{
    state.showDivisions=e.target.checked;
    markSelection();
  };
  el("borough").onchange=e=>{state.borough=e.target.value;state.battalion="";el("battalionFilter").value="";filterChanged();};
  el("unitType").onchange=e=>{state.type=e.target.value;filterChanged();};
  el("year").onchange=e=>{state.year=e.target.value;draw();syncSelectionRoute();};
  el("metric").onchange=e=>{state.metric=e.target.value;draw();syncSelectionRoute();el("sideBody").scrollTop=0;};
  function updateCompareButton() {
    const button=el("sidePanel").querySelector("[data-compare]");
    if(!button) return;
    const selected=comparison.has(button.dataset.compare);
    button.disabled=!selected && comparison.size>=comparisonLimit;
    button.setAttribute("aria-pressed",String(selected));
    button.textContent=selected?"Remove from comparison":button.disabled?"Remove a house to add another":"+ Compare house";
  }
  function renderComparisonTray(added=false) {
    const count=comparison.size, picks=el("comparePicks"), open=el("openComparison");
    const previousTop=picks.scrollTop;
    el("compareTray").hidden=!count;
    el("compareCount").textContent=count+" of "+comparisonLimit+" selected";
    open.disabled=count<2;
    open.textContent=count<2?"Choose another house":"Compare "+count+" houses";
    picks.innerHTML=[...comparison].map(id=>{
      const name=byId.get(id).name;
      const label=name.replace(/\b(Engine|Ladder|Squad|Rescue|Marine|Battalion|Division) (\d+)\b/g,(_,kind,num)=>abbreviations[kind]+num);
      return '<button type="button" class="tray-chip" data-remove="'+safe(id)+'" title="'+safe(name)+'" aria-label="Remove '+safe(name)+'">'+safe(label)+' <span aria-hidden="true">×</span></button>';
    }).join("");
    picks.scrollTop=added?picks.scrollHeight:previousTop;
    updateCompareButton();
  }
  function toggleComparison(id) {
    if(comparison.delete(id)) return renderComparisonTray();
    if(!byId.has(id) || comparison.size>=comparisonLimit) return;
    comparison.add(id);
    renderComparisonTray(true);
  }
  function showComparison() {
    const rows=visibleRows();
    el("compareTitle").textContent="House comparison · "+comparison.size;
    el("compareBody").innerHTML='<p class="compare-intro">'+state.year+' annual responses by unit. Companies from the same house can attend the same incident.</p>'+[...comparison].map(id=>{
      const h=byId.get(id);
      const resident=h.units.map(n=>rows.get(n)).filter(Boolean);
      return '<section class="compare-house"><h3>'+safe(h.name)+'</h3>'+nicknameBlock(h)+'<p>'+safe(divisionLabel(h)+' · '+h.borough+' · '+h.address)+'</p>'
        +(resident.length?'<table class="units-table"><thead><tr><th>Unit</th><th>Runs</th><th>Fires</th><th>All-hands<small>or higher</small></th></tr></thead><tbody>'+resident.map(r=>'<tr><th scope="row">'+safe(r.name)+(r.note?' *':'')+'</th><td>'+format(r.runs)+'</td><td>'+format(r.fires)+'</td><td>'+format(r.allhands)+'</td></tr>').join("")+'</tbody></table>':'<p>No annual activity matched.</p>')
        +(resident.some(r=>r.note)?'<p class="compare-flag">* Published runs differ from the sum of the categories.</p>':'')+'</section>';
    }).join("");
    el("comparison").showModal();
    el("compareBody").scrollTop=0;
  }
  function focusComparisonSource() {
    (el("sidePanel").querySelector("[data-compare]") || el("panelTitle"))?.focus({preventScroll:true});
  }
  el("comparePicks").addEventListener("click",e=>{
    const button=e.target.closest("[data-remove]");
    if(!button) return;
    const picks=el("comparePicks"), index=[...picks.children].indexOf(button);
    toggleComparison(button.dataset.remove);
    if(!comparison.size) focusComparisonSource();
    else (picks.children[index] || picks.lastElementChild).focus({preventScroll:true});
  });
  el("clearComparison").onclick=()=>{
    comparison.clear();
    renderComparisonTray();
    focusComparisonSource();
  };
  el("openComparison").onclick=()=>{if(comparison.size>=2)showComparison();};
  el("closeComparison").onclick=()=>el("comparison").close();
  el("comparison").addEventListener("click",e=>{if(e.target===el("comparison"))el("comparison").close();});
  document.addEventListener("error",event=>{
    const img=event.target;
    if(img.matches?.("#mapPhoto img"))img.parentElement.hidden=true;
    if(img.matches?.(".photo-frame img"))img.closest(".photo-frame").classList.add("no-photo");
    if(img.matches?.(".patch-frame img, .patch-art img"))img.parentElement.classList.add("no-image");
  },true);
  el("closeExterior").onclick=()=>el("exteriorDialog").close();
  el("exteriorDialog").addEventListener("click",e=>{if(e.target===e.currentTarget)e.currentTarget.close();});
  el("exteriorDialog").addEventListener("close",()=>el("exteriorBody").replaceChildren());
  el("closePatch").onclick=()=>el("patchDialog").close();
  el("patchDialog").addEventListener("click",e=>{if(e.target===e.currentTarget)e.currentTarget.close();});
  el("patchDialog").addEventListener("close",()=>el("patchBody").replaceChildren());
  function showGuide() { const dialog=el("guide"); if(typeof dialog.showModal==="function")dialog.showModal();else dialog.setAttribute("open","");}
  el("openGuide").onclick=showGuide; el("footerGuide").onclick=showGuide;
  el("closeGuide").onclick=()=>el("guide").close();
  el("guide").addEventListener("click",e=>{if(e.target===el("guide"))el("guide").close();});
  window.AtlasApp = {
    state, draw, selectHouse, backToDirectory, resetFilters, jurisdiction, streetViewLink,
    hasExactNickname:()=>displayedHouses.some(x=>x.exactName),
    selectPlace(place) {
      forgetSelection();
      state.place=place;
      draw(); el("sideBody").scrollTop=0;
      selectionChanged({place});
    }
  };
  const unresolved=stats["2025"].filter(r=>!home.has(r.name)).map(r=>r.name);
  el("guideBody").innerHTML='<h3>Which year am I looking at?</h3><p>2025 is the newest complete calendar year of company figures verified as of December 7, 2026. Use the year selector for the same measures in 2024. The location directory applies to both years.</p>'
    +'<h3>How do I find a nickname?</h3><p>Try <b>Ten House</b>, <b>Westerleigh Wolfpack</b> or <b>Blue Thunder</b>. A house can have several names. Open it for the full list and expand <b>Nickname sources</b> for references. A label such as L83 ties a name to one company. Searching that name shows its activity on the pin.</p>'
    +'<p>These are local traditions. Names can change over time, and some are known only from community accounts. A missing name means there was no reliable match. The directory draws on <a href="https://nycfirewire.net/firehouse-profile/" target="_blank" rel="noopener">NYC Fire Wire</a>, the <a href="https://firebellclub.org/nick-names/" target="_blank" rel="noopener">Fire Bell Club of New York</a> and individual company records.</p>'
    +'<h3>When were the house photos taken?</h3><p>Tap a photo to enlarge it. The year below the photo is the date it was taken, when known. The activity year selector only changes company statistics. Buildings, signs and assignments may have changed since the photo was taken. Seasonal marine locations show the docks or marina.</p>'
    +'<p>Each photo links to its source. Images load from outside sites when you open a location and may be unavailable offline. Photo credits and licenses stay with the image.</p>'
    +'<h3>How do I explore the block?</h3><p>Choose <b>Google Street View</b> below a house photo or in the enlarged view. Google Maps opens the nearest available panorama. Drag to look around and follow the arrows along the street. Imagery may be older or start on a nearby road, especially at airports and waterfront sites. Street View needs an internet connection.</p>'
    +'<h3>Where do the patches come from?</h3><p>Tap a patch beside a nickname to enlarge it and open the source collection. Some companies share a design. Others have their own. Photos load from external collections when you open a house and require a connection. Designs can change, and some images show older patches.</p>'
    +'<h3>How do I compare houses?</h3><p>Open a house and select <b>+ Compare house</b>. Choose 2 to '+comparisonLimit+' houses, then open the comparison. Use × to remove a pick or <b>Clear all</b> to start over.</p>'
    +'<h3>What does a pin mean?</h3><p>One pin marks one listed facility. Color shows the highest count among the units matching your filters there. The small unit label in each directory row tells you whose count it is. Open the house to compare everyone quartered there.</p>'
    +'<h3>Do the outlines show first-due areas?</h3><p>No. Select a pin or a house to see <a href="https://www.nyc.gov/content/planning/pages/resources/datasets/fire-battalions-companies-divisions" target="_blank" rel="noopener">NYC’s administrative fire company districts</a> (26D, November 2026). At shared quarters, select a company to isolate its outline or choose All. A company can be quartered outside its district.</p>'
    +'<p>FDNY uses <a href="https://www.nyc.gov/assets/fdny/downloads/pdf/about/admin-award-2013.pdf#page=14" target="_blank" rel="noopener">assignments by alarm box or street address</a>. You cannot determine who responds first from these outlines. Use the atlas for general orientation only.</p>'
    +'<p>The December 9, 2026 check matched 197 engines, 143 ladders and 8 squads at 211 locations. The city layer omits separate districts for rescues, marine companies and other specialty units. The map shows the same districts for both activity years.</p>'
    +'<h3>How do division areas work?</h3><p>The outlines show the nine fire divisions in the city’s <a href="https://data.cityofnewyork.us/d/68m2-uzcb" target="_blank" rel="noopener">Fire Divisions dataset</a> (release 26C, November 2026). Each mapped address is matched to its geographic division. The Division area filter shows houses and resident units at those addresses. Company command assignments appear separately in the house details. Special operations units can serve across division lines.</p>'
    +'<dl class="definitions"><dt>Runs</dt><dd>The published total responses for one unit. Several companies can respond to the same incident, so the sum measures company responses. An incident can appear in more than one company’s count.</dd><dt>Fires</dt><dd>Responses the annual table classifies as fires. This is broader than working structural fires.</dd><dt>All-hands or higher</dt><dd>The published count for that unit at incidents reported at the all-hands level or above. Read it separately from total runs. Use this column on its own when comparing companies.</dd><dt>Emergency breakdown</dt><dd>The source separates medical runs and other emergencies for engines. For most other units, it gives a single emergencies count. A dash means the source provides no separate value.</dd></dl>'
    +'<h3>What is covered?</h3><p>All '+stats["2025"].length+' units in the annual report are in the Units directory, including engines, ladders, squads, rescues, marine and special units, battalions, and divisions. The location list combines published permanent quarters with separately identified specialty and seasonal sites. A facility without matched activity is shown in gray.</p>'
    +(unresolved.length?'<details><summary>Units with unverified quarters ('+unresolved.length+')</summary><p>'+safe(unresolved.join(", "))+'. Their activity is searchable under Units.</p></details>':'')
    +'<p>Firehouse addresses refer to listed quarters. The map does not track dispatch locations or indicate whether a unit is currently in service. Neighborhood names come from City Planning statistical areas.</p>'
    +'<h3>Published discrepancies</h3><p>In 2025, Engine 50, Engine 65, Engine 307, Ladder 111, and Division 14 have category totals that differ from their published runs. The original figures are preserved and flagged in those unit records.</p>'
    +'<h3>Sources</h3><ul class="sources"><li><a href="https://www2.census.gov/geo/tiger/TIGER2025/ROADS/" target="_blank" rel="noopener">2025 Census TIGER/Line roads</a> · Street names and simplified road lines for the five boroughs.</li><li><a href="https://www.fdnewyork.com/rnwindex.asp" target="_blank" rel="noopener">Runs and Workers archive</a> · Credits the FDNY Bureau of Operations. Annual tables for <a href="https://www.fdnewyork.com/randw_25.asp" target="_blank" rel="noopener">2025</a> and <a href="https://www.fdnewyork.com/randw_24.asp" target="_blank" rel="noopener">2024</a>.</li><li><a href="https://data.cityofnewyork.us/d/hc8x-tcnd" target="_blank" rel="noopener">NYC Open Data firehouse listing</a> · Base addresses and coordinates. Cross-checked with the <a href="https://www.fdnyfoundation.org/2026-fdny-open-house/" target="_blank" rel="noopener">October 2026 FDNY Open House</a> list and the <a href="https://www.fdnewyork.com/add_main.asp" target="_blank" rel="noopener">firehouse directory</a>.</li><li><a href="https://data.cityofnewyork.us/d/gthc-hcne" target="_blank" rel="noopener">Borough shorelines</a> and <a href="https://data.cityofnewyork.us/d/9nt8-h7nd" target="_blank" rel="noopener">neighborhood tabulation areas</a> · NYC Department of City Planning, November 2026 release. Surrounding land and water come from the <a href="https://www.census.gov/geographies/mapping-files/2025/geo/carto-boundary-file.html" target="_blank" rel="noopener">2025 U.S. Census Bureau boundaries</a> and TIGER/Line hydrography.</li></ul>';
  draw();
})();
