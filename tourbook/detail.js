/* Tourbook · details use only the bundled public Atlas index. */
(function () {
  'use strict';
  const atlas = 'https://seaking810.github.io/firehouse-atlas/atlas.html';
  const endpoint = 'https://a841-dotweb01.nyc.gov/arcgis/rest/services/GAZETTEER/Parking_Regulation_Active/MapServer/0/query';
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
  const norm = s => String(s || '').toLowerCase().replace(/[.#\s]/g, '');
  const findHouse = unit => {
    let key = norm(unit);
    if (!key) return null;
    const codes = {e:'engine',eng:'engine',l:'ladder',lad:'ladder',tl:'ladder',r:'rescue',sq:'squad',s:'squad',b:'battalion',bc:'battalion',d:'division',div:'division'};
    key = key.replace(/^([a-z]+)0*(\d+)$/, (_, c, n) => (codes[c] || c) + n);
    const list = Array.isArray(window.HOUSES) ? window.HOUSES : [];
    return list.find(h => norm(h.id) === key || norm(h.name) === key || (h.units || []).some(u => norm(u) === key));
  };
  const coords = h => h && Number.isFinite(h.lat) && Number.isFinite(h.lon) &&
    h.lat > 40.4 && h.lat < 41 && h.lon > -74.4 && h.lon < -73.6;
  const btn = (id, label, focus) => '<button type="button" data-pk="' + id + '" class="' + (focus ? 'primary' : 'secondary') + '">' + esc(label) + '</button>';
  const link = (uri, label, focus) => '<a class="' + (focus ? 'primary' : 'secondary') + '" href="' + esc(uri) + '" target="_blank" rel="noreferrer noopener">' + esc(label) + '</a>';
  const localTime = (date, opts) => date.toLocaleString('en-US', {timeZone: 'America/New_York', ...opts});
  const displayDate = t => localTime(new Date(t), {month:'short', day:'numeric', year:'numeric'});
  const demoNotes=new Map();
  const sample=()=>window.TBDetail.owner==='sample';
  const readNote = key => {
    if(sample())return demoNotes.get(key)||{note:'',at:0,flag:false};
    try {
      const n = JSON.parse(localStorage.getItem(key) || '{}');
      return {note: String(n.note || '').slice(0, 800), at: Number.isFinite(n.at) && n.at > 0 && n.at <= Date.now() ? n.at : 0, flag: n.flag === true};
    } catch (_) { return {note:'',at:0,flag:false}; }
  };
  function status(n) {
    if (n.flag) return 'Change flagged · Recheck before relying on this note.';
    if (!n.at) return n.note ? 'Not checked yet' : 'No note saved';
    const days = Math.floor((Date.now() - n.at) / 86400000);
    return (days > 90 ? 'Outdated · ' : days > 30 ? 'Recheck · ' : '') + 'Last checked by you ' + displayDate(n.at);
  }
  function tourWindow(ymd, part) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return '';
    const start = new Date(ymd + 'T12:00:00Z');
    if (!Number.isFinite(+start) || start.toISOString().slice(0,10) !== ymd) return '';
    const brief = d => localTime(d, {weekday:'short',month:'short',day:'numeric'});
    const next = new Date(+start + 86400000);
    if (part === 'D') return brief(start) + ' · 9 AM – 6 PM';
    if (part === 'N' || part === '24') return brief(start) + (part === 'N' ? ', 6 PM – ' : ', 9 AM – ') + brief(next) + ', 9 AM';
    return brief(start) + ' · Confirm tour hours';
  }
  const css = '<style>' +
    '.tb-detail{display:grid;gap:16px;min-width:0;overflow-wrap:anywhere;text-align:left;color:var(--ink,#272823)}' +
    '.tb-detail section{display:grid;gap:9px;min-width:0;padding:0;margin:0;border:none;background:transparent}' +
    '.tb-detail section+section{padding-top:14px;border-top:1px solid var(--line,#dedbd2)}' +
    '.tb-detail p{margin:0;line-height:1.4}.tb-detail .pk-name{font-size:1.15rem;line-height:1.22;letter-spacing:-.02em}' +
    '.tb-detail .pk-address{font-size:.95rem;user-select:text;-webkit-user-select:text}' +
    '.tb-detail .pk-row{display:flex;flex-wrap:wrap;gap:7px}.tb-detail .pk-row>*{flex:1 1 auto;min-width:0}' +
    '.tb-detail a,.tb-detail button{display:flex;justify-content:center;align-items:center;text-align:center;text-decoration:none;min-height:44px;padding:9px 12px;width:auto;line-height:1.25;font-size:.9rem;font-weight:640;white-space:normal;border-radius:11px;cursor:pointer}' +
    '.tb-detail .secondary{color:var(--ink,#272823);background:var(--paper,#fcfaf5);border:1px solid var(--line,#dedbd2)}' +
    '.tb-detail .primary{background:var(--red,#a52c2d);color:white;border:1px solid transparent}' +
    '.tb-detail .muted{font-size:.86rem;line-height:1.45}.tb-detail [data-warn="yes"]{color:var(--red,#a52c2d);font-weight:650}' +
    '.tb-detail textarea{box-sizing:border-box;display:block;resize:vertical;margin:0;min-height:82px;width:100%;max-width:100%;padding:11px;border:1px solid var(--line,#dedbd2);border-radius:10px;font:inherit;font-size:16px;line-height:1.35;color:var(--ink,#272823);background:var(--paper,#fcfaf5)}' +
    '.tb-detail .pk-found:empty,.tb-detail .pk-msg:empty{display:none}.tb-detail details{margin:9px 0 0;padding:0;background:transparent;border:none}.tb-detail summary{cursor:pointer;padding:11px 0;font-size:.94rem;font-weight:600;line-height:1.35;min-height:44px}.tb-detail li{font-size:.9rem;line-height:1.45;margin:6px 0}.tb-detail ul{padding-left:1.25em;margin:0}.tb-detail button:disabled{cursor:wait;opacity:.65}' +
    '</style>';
  function html(unit, ymd, part) {
    const h = findHouse(unit);
    const id = h ? h.id : 'other-' + norm(unit);
    const key = 'tb:parking:v1:' + JSON.stringify([String(window.TBDetail.owner || ''),id]);
    const n = readNote(key);
    const address = h ? [h.address, h.borough, 'NY' + (h.zip ? ' ' + h.zip : '')].filter(Boolean).join(', ') : '';
    const dest = coords(h) ? h.lat + ',' + h.lon : address;
    const q = encodeURIComponent(dest);
    const time = tourWindow(ymd, part);
    return css + '<div class="tb-detail" data-note-key="' + esc(key) + '" data-atlas-id="' + esc(h && h.id) + '">' +
      '<section>' +
      (time ? '<p class="muted">' + esc(time) + ' · NY</p>' : '') +
      '<strong class="pk-name">' + esc(h ? h.name : unit || 'Other assignment') + '</strong>' +
      (h ?
        '<p class="pk-address">' + esc(address) + '</p>' +
        (h.note ? '<p class="muted">' + esc(h.note) + '</p>' : '') +
        '<div class="pk-row">' + link('https://maps.apple.com/?daddr=' + q + '&dirflg=d','Apple Maps',true) +
          link('https://www.google.com/maps/dir/?api=1&destination=' + q + '&travelmode=driving','Google Maps') + '</div>' +
        '<div class="pk-row">' + btn('copy','Copy address') + link(atlas + '#house/' + encodeURIComponent(h.id),'Firehouse Atlas') + '</div>' +
        '<p class="muted pk-msg" role="status"></p>' :
        '<p class="muted">No exact Atlas match. Confirm the destination with the house.</p>' + link(atlas, 'Look up firehouse')) +
      '</section><section><strong>Parking near quarters</strong>' +
      '<div class="pk-row">' + (coords(h) ? btn('lookup','Check signs within 100 m') : '') + link('https://nycdotsigns.net/','DOT sign map') + '</div>' +
      '<div class="pk-found" aria-live="polite"></div>' +
      '<p class="muted">Check posted signs and your permit for the full stay, including overtime. DOT data can miss temporary restrictions. Space availability is unknown.</p>' +
      '<div class="pk-row">' + link('https://portal.311.nyc.gov/article/?kanumber=KA-01011','Alternate side') +
       link('https://www.nyc.gov/html/dot/html/motorist/weektraf.shtml','Street closures') + '</div></section>' +
      '<section><label><strong>My parking note</strong><textarea rows="2" maxlength="800" placeholder="Parking tips or a backup option">' + esc(n.note) + '</textarea></label>' +
      '<p class="muted pk-status" role="status" data-warn="' + (n.flag || (n.at && Date.now()-n.at>30*86400000) ? 'yes' : 'no') + '">' + esc(status(n)) + '</p>' +
      '<div class="pk-row">' + btn('save','Save note',true) + btn('check','Confirm now') + btn('flag',n.flag?'Undo flag':'Flag change') + '</div>' +
      '<p class="muted">Saved only in this browser. Flags are personal. Leave out codes, plates and member details.</p></section></div>';
  }
  function nearby(h, result) {
    if (result.error || !Array.isArray(result.features)) throw Error('Unavailable');
    const blocks = new Map();
    for (const feature of result.features.slice(0,1000)) {
      const a=feature.attributes || {};
      if (!a.Sign_Description || !a.On_Street) continue;
      const block = [a.On_Street, a.Side_Of_Street && a.Side_Of_Street + ' side', [a.From_Street,a.To_Street].filter(Boolean).join(' – ')].filter(Boolean).join(' · ');
      const g=feature.geometry;
      const meters = g && Number.isFinite(g.x) && Number.isFinite(g.y) ? Math.hypot((g.x-h.lon)*84400,(g.y-h.lat)*111100) : Infinity;
      const group = blocks.get(block) || {block, distance:Infinity, signs:new Set()};
      group.distance = Math.min(group.distance,meters);
      group.signs.add([a.Sign_Description, a.Arrow_Direction && 'Arrow ' + a.Arrow_Direction].filter(Boolean).join(' · '));
      blocks.set(block, group);
    }
    if (!blocks.size) return '<p class="muted">No usable records returned. Check the DOT map and posted signs.</p>';
    const stamp=localTime(new Date(),{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
    return '<p class="muted">NYC DOT · Retrieved ' + esc(stamp) + ' NY · Grouped by block and side. ' +
      (result.exceededTransferLimit?'Partial results. ':'')+'Expand to see sign text.</p>' +
      [...blocks.values()].sort((a,b)=>a.distance-b.distance).map(g=>
        '<details><summary>' + esc(g.block) + '</summary><ul>' + [...g.signs].map(s=>'<li>' + esc(s) + '</li>').join('') + '</ul></details>').join('');
  }
  let release = null;
  function stop() { if(release) release(); release=null; }
  function mount(container) {
    stop();
    const root = container.matches && container.matches('.tb-detail') ? container : container.querySelector('.tb-detail');
    if (!root) return;
    const key=root.dataset.noteKey;
    const h=(window.HOUSES || []).find(x=>x.id === root.dataset.atlasId);
    const text=root.querySelector('textarea'), statusEl=root.querySelector('.pk-status');
    const found=root.querySelector('.pk-found'), info=root.querySelector('.pk-msg');
    let saved=readNote(key), alive=true, abort=null, timeout;
    function infoText(message, warning) {
      statusEl.textContent=message;
      statusEl.dataset.warn=warning?'yes':'no';
    }
    function dirty() {
      if(text.value.trim()!==saved.note) infoText('Unsaved changes',true);
      else infoText(status(saved), saved.flag || (saved.at && Date.now()-saved.at>30*86400000));
    }
    async function lookup(b) {
      if(!coords(h) || abort) return;
      b.disabled=true;
      found.textContent='Checking NYC DOT signs…';
      try {
        abort=new AbortController();
        timeout=setTimeout(()=>{ if(abort) abort.abort(); },10000);
        const query=new URLSearchParams({f:'json',where:'1=1',geometry:h.lon+','+h.lat,
          geometryType:'esriGeometryPoint',inSR:'4326',outSR:'4326',distance:'100',
          units:'esriSRUnit_Meter',spatialRel:'esriSpatialRelIntersects',returnGeometry:'true',
          outFields:'On_Street,Side_Of_Street,From_Street,To_Street,Sign_Description,Arrow_Direction'});
        const response=await fetch(endpoint+'?'+query.toString(), {signal:abort.signal,credentials:'omit',referrerPolicy:'no-referrer'});
        if(!response.ok) throw Error('Unavailable');
        const data=await response.json();
        if(alive) found.innerHTML=nearby(h,data);
      } catch (_) {
        if(alive) found.textContent='Sign lookup unavailable. Copy the address and check the DOT sign map.';
      } finally {
        clearTimeout(timeout);
        abort=null;
        if(alive) b.disabled=false;
      }
    }
    async function handle(event) {
      const b=event.target.closest('button[data-pk]');
      if(!b || !root.contains(b)) return;
      event.preventDefault();
      const action=b.dataset.pk;
      if(action==='lookup') return lookup(b);
      if(action==='copy' && info) {
        try {
          await navigator.clipboard.writeText(root.querySelector('.pk-address').textContent);
          info.textContent='Address copied.';
        } catch (_) { info.textContent='Press and hold the address above to copy it.'; }
        return;
      }
      if(!['save','check','flag'].includes(action)) return;
      const note=text.value.trim().slice(0,800);
      if(!note && action==='check') { infoText('Add a note before confirming it.',true); text.focus(); return; }
      const record={note, at:action==='check'?Date.now():note===saved.note?saved.at:0,
        flag:action==='check'?false:action==='flag'?!saved.flag:saved.flag};
      if(!note && action==='save') {record.at=0;record.flag=false;}
      try {
        if(sample()) demoNotes.set(key,record);
        else if(!record.note && !record.flag) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify(record));
        saved=record;
        text.value=note;
        root.querySelector('[data-pk="flag"]').textContent=saved.flag?'Undo flag':'Flag change';
        infoText((action==='save' && note?'Saved · ':'') + status(record),record.flag || (record.at && Date.now()-record.at>30*86400000));
      } catch (_) { infoText('Not saved. Allow local storage or copy the note before closing.',true); }
    }
    text.addEventListener('input',dirty);
    root.addEventListener('click',handle);
    release=()=>{alive=false;clearTimeout(timeout);if(abort)abort.abort();text.removeEventListener('input',dirty);root.removeEventListener('click',handle);};
  }
  window.TBDetail={html,mount,stop,resetSample:()=>demoNotes.clear()};
})();
