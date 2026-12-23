/* Map selection, search and sharing for public places outside the FDNY directory. */
(() => {
  "use strict";
  const app = window.AtlasApp, map = window.FireMap, state = app.state;
  const boxes = window.AtlasBoxes, geo = window.AtlasGeography;
  const el = id => document.getElementById(id);
  const checked = id => !!el(id)?.checked;
  const esc = text => String(text ?? "").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const link = (url,label) => /^https:\/\//.test(url||"") ? '<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>' : '';
  const types={box:"Alarm box",landmark:"Historic firehouse",former:"Former firehouse",facility:"Facility",volunteer:"Volunteer fire company",airport:"Airport fire rescue",address:"Address",location:"Your location"};
  const histories=(window.ATLAS_HISTORY||[]).map(r=>({...r,id:r.id||r.kind+"-"+r.lat+"-"+r.lon,label:r.name}));
  const facilities=window.ATLAS_FACILITIES||[];
  const places=[...histories,...facilities];
  const houseById=new Map(window.ATLAS.houses.map(h=>[h.id,h]));
  const placesById=new Map(places.map(p=>[p.id,p]));
  const layerIds={former:"showHistoryFormer",landmark:"showHistoryLandmarks",airport:"showAirport",facility:"showFacilities",volunteer:"showVolunteer"};
  const allBoxes=boxes.list;
  for(const box of allBoxes)box.kind="box";
  let target=null, searchKey="", searchRows=[], request=null;
  function geographicMatch(item) {
    if(state.borough && item.borough!==state.borough)return false;
    if(!state.battalion&&!state.division)return true;
    const district=geo.at(item.lon,item.lat);
    return (!state.division||String(district.division)===state.division)&&(!state.battalion||String(district.battalion)===state.battalion);
  }
  let boxFilterKey="", filteredBoxes=[];
  function layers() {
    if(el("printBoxBook"))el("printBoxBook").disabled=!state.battalion;
    const filterKey=JSON.stringify([state.borough,state.division,state.battalion]);
    if(checked("showBoxes") && boxFilterKey!==filterKey) {
      filteredBoxes=allBoxes.filter(geographicMatch);boxFilterKey=filterKey;
    }
    const history=places.filter(p=>(checked(layerIds[p.kind])||p.isLandmark&&checked("showHistoryLandmarks"))&&geographicMatch(p));
    map.setOverlays({history,boxes:checked("showBoxes")?filteredBoxes:[],battalions:checked("showBattalions"),companies:checked("showCompanies"),target,onSelect:select});
  }
  function route(kind,id) {
    const url=new URL(location.href);
    const parts=new URLSearchParams();
    if(kind && state.year!=="2025")parts.set("year",state.year);
    if(kind && state.metric!=="runs")parts.set("metric",state.metric);
    if(kind==="house" && state.district)parts.set("unit",state.district);
    url.hash=kind&&id?kind+"/"+encodeURIComponent(id)+(parts.size?"?"+parts:""):"";
    if(url.href!==location.href)history.replaceState(null,"",url);
  }
  function clearTarget() {
    const hadTarget=!!target;
    target=null;route();
    if(hadTarget)layers();
  }
  function concealSearch() {
    el("exploreResults").hidden=true;
    if(request){request.abort();request=null;}
  }
  function select(item) {
    if(!item)return;
    concealSearch();
    if(!item.kind && boxes.byId.has(item.id)) item=boxes.byId.get(item.id);
    if(item.houseId && houseById.has(item.houseId)) {
      app.resetFilters();app.selectHouse(item.houseId,null);return;
    }
    // Clear a text filter so surrounding houses remain visible around the selected point.
    if(state.query || state.borough && item.borough && state.borough!==item.borough)app.resetFilters();
    app.selectPlace(item);
    target=item;layers();map.locate(item);
    if(item.kind==="box"||placesById.has(item.id))route(item.kind==="box"?"box":"site",item.id);
    el("status").textContent="Selected "+(item.label||item.name);
  }
  function detailActions(canShare=true) {
    return '<div class="atlas-place-actions">'+(canShare?'<button data-copy-place type="button">Copy link</button>':'')+'<button type="button" data-print-place>Print / PDF</button></div>';
  }
  function distance(a,b) {
    const dx=(a.lon-b.lon)*52.4,dy=(a.lat-b.lat)*69;
    return Math.hypot(dx,dy);
  }
  function nearest(items,to,count) {
    return items.map(item=>({item,miles:distance(item,to)})).sort((a,b)=>a.miles-b.miles).slice(0,count);
  }
  function placeHeading(item) {
    const kind=types[item.kind]||"Map location";
    return '<button class="back-button" data-back type="button">‹ Back to directory</button><div class="place-kind">'+esc(kind)+'</div><h2 class="panel-title" id="panelTitle" tabindex="-1">'+esc(item.name||item.label)+'</h2><p class="detail-address">'+esc([item.address,item.borough].filter(Boolean).join(" · "))+'</p>';
  }
  function renderPlace(item) {
    const listed=placesById.has(item.id);
    el("sideHeader").innerHTML=placeHeading(item)+(listed?app.streetViewLink(item):"")
      +detailActions(item.kind==="box"||listed);
    const district=geo.at(item.lon,item.lat);
    const areas=[district.division&&"Division "+district.division,district.battalion&&"Battalion "+district.battalion,district.company].filter(Boolean);
    const nearby=item.kind==="box"?[]:nearest(allBoxes,item,1);
    const quarters=nearest(window.ATLAS.houses,item,3);
    const closest=nearby.map(({item:b,miles})=>'<button type="button" class="place-row" data-open-box="'+esc(b.id)+'"><strong>'+esc(b.label+" · "+b.borough)+'</strong><span>'+esc(b.address)+' · '+miles.toFixed(2)+' mi</span></button>').join('');
    const owner=district.company && window.ATLAS.houses.find(h=>h.units.includes(district.company));
    const companyButton=owner?'<button type="button" class="map-unit" data-go-company="'+esc(district.company)+'">Show '+esc(district.company)+' on map</button>':'';
    const houses=quarters.map(({item:h,miles})=>'<button class="place-row" type="button" data-go-house="'+esc(h.id)+'"><strong>'+esc(h.name)+'</strong><span>'+esc(h.address)+' · '+miles.toFixed(2)+' mi</span></button>').join('');
    el("sideBody").innerHTML='<div class="detail-body place-detail">'+
      (item.kind==="box"?boxes.card(item,state.year):'<p>'+esc(item.description||'')+'</p>')+
      (areas.length?'<h3>Administrative districts</h3><p>'+esc(areas.join(" · "))+'</p>'+companyButton:'')+
      (closest?'<h3>Closest listed alarm box</h3>'+closest:'')+
      '<h3>Nearby firehouses</h3><p class="fine-print">Straight-line distance to listed quarters.</p>'+houses+
      (item.source?'<p class="detail-source">'+link(item.source,"View source")+'</p>':'')+'</div>';
  }
  function enrichHouse(h) {
    const building=window.ATLAS_BUILDINGS?.[h.id];
    const reports=histories.filter(p=>p.houseId===h.id);
    const content=[];
    if(building?.yearBuilt)content.push('<p>City building record · '+esc(building.yearBuilt)+'</p>');
    if(building?.stories)content.push('<p>Floors in the building · '+esc(building.stories)+'</p>');
    if(building)content.push('<p>'+link(building.source,"Building record")+(building.storiesSource?' · '+link(building.storiesSource,"Tax lot record"):'')+'</p>');
    for(const record of reports)content.push('<h4>'+esc(record.protection||record.name)+'</h4><p>'+esc(record.description)+'</p><p>'+link(record.source,"Historical record")+'</p>');
    for(const entry of building?.history||[])content.push('<p>'+esc(entry.unit)+' is listed at these quarters in '+esc(entry.year)+'. '+link(entry.source,"Company location history")+'</p>');
    const unitLinks=h.units.filter(unit=>window.ATLAS_UNIT_HISTORY?.[unit]).map(unit=>link(window.ATLAS_UNIT_HISTORY[unit],unit));
    if(unitLinks.length)content.push('<h4>Company histories</h4><p>'+unitLinks.join(' · ')+'</p>');
    const wrapper=el("sideBody").querySelector(".detail-body");
    if(content.length)wrapper.insertAdjacentHTML("beforeend",'<details class="breakdown building-fold"><summary>Building and history</summary>'+content.join("")+'</details>');
    el("sideHeader").insertAdjacentHTML("beforeend",detailActions());
    const bn=app.jurisdiction(h).battalion;
    if(bn)el("sideHeader").querySelector(".geographic-division")?.append(" · Battalion "+bn+" area");
  }
  function showHits(rows,addressOption,message="") {
    searchRows=rows;
    const result=el("exploreResults");
    result.innerHTML=rows.map((p,i)=>'<button class="place-row" type="button" data-result="'+i+'"><strong>'+esc(p.name||p.label)+'</strong><span>'+esc([types[p.kind],p.address,p.borough].filter(Boolean).join(" · "))+'</span></button>').join("")+
      (message?'<p role="status">'+esc(message)+'</p>':'')+
      (addressOption?'<button class="lookup-address" type="button" data-lookup>Find this address in NYC</button>':'');
    result.hidden=!result.innerHTML;
  }
  function renderSearch() {
    const query=state.query.trim(), key=JSON.stringify([query,state.borough,state.division,state.battalion]);
    if(state.place||state.selectedId||!query){searchKey="";concealSearch();return;}
    if(key===searchKey)return;
    if(request){request.abort();request=null;}
    searchKey=key;
    const matching=boxes.search(query,state.borough,45).filter(geographicMatch).slice(0,10);
    if(query.length>=3) {
      const needle=query.toLowerCase();
      matching.push(...places.filter(p=>geographicMatch(p)&&[p.name,p.address].some(s=>s?.toLowerCase().includes(needle))).slice(0,5));
    }
    const addressOption=!app.hasExactNickname() && query.length>=3 && !boxes.parseNumber(query) && !/^(?:ladder|engine|squad|rescue|battalion|[elr]|sq)\s*#?\s*\d+$/i.test(query);
    showHits(matching,addressOption);
  }
  async function lookup() {
    if(request)request.abort();
    const controller=new AbortController(), key=searchKey;
    request=controller;
    showHits([],false,"Looking up the address…");
    const results=await window.AtlasAddress.search(state.query,state.borough,controller.signal);
    if(key!==searchKey || controller.signal.aborted)return;
    const filtered=results.filter(geographicMatch);
    showHits(filtered,!filtered.length,filtered.length?"":"No address found. Try the street number, street name and borough.");
  }
  el("exploreResults").addEventListener("click",event=>{
    const action=event.target.closest("button");if(!action)return;
    if(action.hasAttribute("data-lookup"))lookup();
    else if(action.hasAttribute("data-result"))select(searchRows[Number(action.dataset.result)]);
  });
  async function copyLink(button) {
    try {await navigator.clipboard.writeText(location.href);button.textContent="Link copied";}
    catch {window.prompt("Copy this atlas link",location.href);}
  }
  el("sidePanel").addEventListener("click",event=>{
    const button=event.target.closest("button");if(!button)return;
    if(button.hasAttribute("data-copy-place"))copyLink(button);
    else if(button.hasAttribute("data-print-place")) {
      const notes=Array.from(el("sideBody").querySelectorAll("details:not([open])"));
      notes.forEach(node=>node.open=true);
      document.body.classList.add("print-place");
      window.addEventListener("afterprint",()=>{document.body.classList.remove("print-place");notes.forEach(node=>node.open=false);},{once:true});
      window.print();
    } else if(button.dataset.goCompany) {
      const name=button.dataset.goCompany;
      const h=window.ATLAS.houses.find(record=>record.units.includes(name));
      if(h){app.resetFilters();app.selectHouse(h.id,name);}
    } else if(button.dataset.goHouse) {
      app.resetFilters();app.selectHouse(button.dataset.goHouse,null);
    } else if(button.dataset.openBox)select(boxes.byId.get(button.dataset.openBox));
  });
  function selectBattalion(value) {
    state.battalion=value;app.backToDirectory();
    if(value){const feature=window.BATTALION_AREAS.features.find(f=>String(f.properties.number)===value);
      if(feature?.properties.labelPoint) {
        const [lon,lat]=feature.properties.labelPoint;map.locate({lon,lat});map.setViewZoom("neighborhood");
      }
    }else map.reset();
  }
  const battalions=window.BATTALION_AREAS.features.map(f=>Number(f.properties.number)).sort((a,b)=>a-b);
  for(const n of battalions)el("battalionFilter").add(new Option("Battalion "+n,String(n)));
  el("battalionFilter").addEventListener("change",e=>{selectBattalion(e.target.value);layers();});
  el("printBoxBook").addEventListener("click",()=>{
    if(!state.battalion){el("status").textContent="Choose a battalion to print its box book.";el("battalionFilter").focus();return;}
    geo.boxBook(Number(state.battalion));
  });
  for(const id of [...Object.values(layerIds),"showBoxes","showBattalions","showCompanies","showHouses"]) {
    el(id)?.addEventListener("change",()=>{layers();if(id==="showHouses"||id==="showFacilities")app.draw();});
  }
  for(const id of ["borough","division"])el(id).addEventListener("change",layers);
  el("clearFilters").addEventListener("click",layers);
  el("baseStyle").addEventListener("change",e=>map.setBaseStyle(e.target.value));
  el("myLocation").addEventListener("click",()=>{
    const feedback=el("exploreResults");
    function note(text){feedback.hidden=false;feedback.innerHTML='<p role="status">'+esc(text)+'</p>';}
    if(!navigator.geolocation){note("Location is unavailable in this browser.");return;}
    note("Finding your location…");
    navigator.geolocation.getCurrentPosition(({coords})=>{
      if(coords.latitude<40.46||coords.latitude>40.93||coords.longitude< -74.27||coords.longitude> -73.69) {
        note("Your location is outside the NYC map.");return;
      }
      select({kind:"location",id:"here",name:"Your location",label:"Your location",lat:coords.latitude,lon:coords.longitude});
    },error=>note(error.code===1?"Location access is off. You can enter an address in the search field.":"Location unavailable. Try an address in the search field."),{timeout:12000,maximumAge:60000});
  });
  function restoreLink() {
    let part,id;
    const [path,query]=location.hash.slice(1).split("?");
    const opts=new URLSearchParams(query);
    try{[part,id]=path.split('/').map(decodeURIComponent);}catch{return;}
    if(!id)return;
    for(const key of ["year","metric"]) {
      const value=opts.get(key), field=el(key);
      if(value && Array.from(field.options).some(option=>option.value===value)){
        field.value=value;state[key]=value;
      }
    }
    if(part==="house"&&houseById.has(id)){const unit=opts.get("unit"),h=houseById.get(id);
      app.resetFilters();app.selectHouse(id,h.units.includes(unit)?unit:null);}
    else if(part==="box"&&boxes.byId.has(id.toUpperCase()))select(boxes.byId.get(id.toUpperCase()));
    else if(part==="site"&&placesById.has(id))select(placesById.get(id));
  }
  window.AtlasExplore={clearTarget,route,renderPlace,renderSearch,enrichHouse,layers};
  window.addEventListener("atlas:mapScope",event=>{
    const {kind,value}=event.detail||{};
    const field=el({borough:"borough",division:"division",battalion:"battalionFilter"}[kind]);
    if(!field || !Array.from(field.options).some(o=>o.value===String(value)))return;
    app.resetFilters();field.value=String(value);
    field.dispatchEvent(new Event("change",{bubbles:true}));
    if(kind!=="battalion")map.reset();
    window.dispatchEvent(new CustomEvent("atlas:selection",{detail:{scope:kind}}));
  });
  window.addEventListener("hashchange",restoreLink);
  el("guideBody").insertAdjacentHTML("afterbegin",'<h3>Explore the map</h3><p>Search a company or enter a box number such as BOX 2653. Choose a borough when a number repeats. Select Find this address to send an address to NYC Planning GeoSearch. Your current position is processed on this device.</p><p>Box locations come from FDNY’s 2019 public inventory. Each links to an unofficial FDMaps travel-time run card. The Layers menu includes November 2026 battalions, company districts, historic quarters, airport fire rescue and volunteer companies. Street, building and historical records have their own dates and sources.</p>');
  el("guideBody").insertAdjacentHTML("beforeend",'<h3>Offline use and sources</h3><p>After the first full online load, the atlas stores its directory, street map, boundaries, local box directory and building records on this device when your browser supports offline storage. Satellite imagery, online address lookup and external run cards require a connection.</p><ul><li>'+link("https://data.cityofnewyork.us/d/v57i-gtxb","FDNY physical alarm boxes")+' and '+link("https://data.cityofnewyork.us/d/8m42-w767","fire incident records")+'</li><li>'+link("https://www.nyc.gov/content/planning/pages/resources/datasets/fire-battalions-companies-divisions","NYC Planning fire districts")+' and '+link("https://geosearch.planninglabs.nyc/docs/","NYC Planning GeoSearch")+'</li><li>'+link("https://data.cityofnewyork.us/d/gpmc-yuvp","Landmarks Preservation Commission building records")+' and '+link("https://www.nyfd.com/cityhist.pdf","Fire Company Locations of New York City")+'</li><li>'+link("https://vfanyc.org/departments/","Volunteer Firefighters Association of the City of New York")+'</li></ul>');
  map.setBaseStyle(el("baseStyle").value);
  layers();app.draw();restoreLink();
})();
