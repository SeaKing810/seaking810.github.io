/* NYC Firehouse Atlas • geographic district lookup and battalion box books */
(() => {
  "use strict";

  // Index each polygon separately. A city's islands and holes remain separate components.
  const cellsPerDegree = 100;
  const cell = value => Math.floor(value * cellsPerDegree);
  const key = (x,y) => x + "," + y;
  const indices = new Map();
  function polygonIndex(name, features) {
    if (indices.has(name)) return indices.get(name);
    const grid = new Map();
    for (const [value, geometry] of features()) {
      const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
      for (const rings of polygons) {
        let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
        for (const [x, y] of rings[0]) {
          west = Math.min(west,x); east = Math.max(east,x);
          south = Math.min(south,y); north = Math.max(north,y);
        }
        const polygon = {west, east, south, north, rings, value};
        for (let x = cell(west); x <= cell(east); x++) {
          for (let y = cell(south); y <= cell(north); y++) {
            const address = key(x,y);
            if (!grid.has(address)) grid.set(address, []);
            grid.get(address).push(polygon);
          }
        }
      }
    }
    indices.set(name,grid);
    return grid;
  }

  function insideRing(x,y,ring) {
    let inside = false;
    for (let i = 1; i < ring.length; i++) {
      const [ax,ay] = ring[i-1], [bx,by] = ring[i];
      if ((ay>y) !== (by>y) && x < ax + (y-ay)*(bx-ax)/(by-ay)) inside = !inside;
    }
    return inside;
  }

  function districtAt(grid,x,y) {
    const candidates = grid.get(key(cell(x),cell(y)));
    if (!candidates) return null;
    for (const {west,east,south,north,rings,value} of candidates) {
      if (x < west || x > east || y < south || y > north) continue;
      if (insideRing(x,y,rings[0]) && !rings.some((ring,i) => i>0 && insideRing(x,y,ring))) return value;
    }
    return null;
  }

  function battalions() {
    return polygonIndex("battalion", () => window.BATTALION_AREAS.features.map(f => [f.properties.number,f.geometry]));
  }
  function divisions() {
    return polygonIndex("division", () => window.FIRE_DIVISIONS.areas.features.map(f => [f.properties.division,f.geometry]));
  }
  function companies() {
    return polygonIndex("company", () => Object.entries(window.COMPANY_DISTRICTS).map(([name,entry]) =>
      [name,{type:"MultiPolygon",coordinates:entry[1]}]));
  }

  function at(lon,lat) {
    const point = {battalion:null, division:null, company:null};
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return point;
    point.battalion = districtAt(battalions(),lon,lat);
    point.division = districtAt(divisions(),lon,lat);
    point.company = districtAt(companies(),lon,lat);
    return point;
  }

  const books = new Map();
  function boxGroups(bn) {
    if (books.has(bn)) return books.get(bn);
    const bGrid = battalions(), cGrid = companies();
    const groups = new Map();
    for (const box of window.AtlasBoxes.list) {
      if (districtAt(bGrid,box.lon,box.lat) !== bn) continue;
      const name = districtAt(cGrid,box.lon,box.lat) || "District unavailable";
      if (!groups.has(name)) groups.set(name,[]);
      groups.get(name).push(box);
    }
    const sorted = [...groups].sort(([a],[b]) => a.localeCompare(b,"en",{numeric:true}));
    for (const [,boxes] of sorted) boxes.sort((a,b) => Number(a.number) - Number(b.number) || a.id.localeCompare(b.id));
    books.set(bn,sorted);
    return sorted;
  }

  const escapeHTML = text => String(text ?? "").replace(/[&<>"']/g,
    ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  function boxBook(number) {
    const bn = Number(number);
    if (!window.BATTALION_AREAS.features.some(f => f.properties.number===bn)) return false;
    const groups = boxGroups(bn);
    const total = groups.reduce((sum,[,boxes]) => sum+boxes.length,0);
    const sections = groups.map(([name,boxes]) => {
      const rows = boxes.map(box => {
        const url = window.AtlasBoxes.runCardURL?.(box) || "https://nyc.fdmaps.com/#box/"+encodeURIComponent(box.id.toLowerCase());
        return '<tr><th scope="row">'+escapeHTML(box.id)+'</th><td>'+escapeHTML(box.address)+'</td><td>'+escapeHTML(box.type)+'</td><td><a href="'+escapeHTML(url)+'" target="_blank" rel="noopener">Run card</a></td></tr>';
      }).join("");
      return "<section><h2>"+escapeHTML(name)+" <small> · "+boxes.length+" boxes</small></h2><table><thead><tr><th>Box</th><th>Location</th><th>System</th><th>FDMaps</th></tr></thead><tbody>"+rows+"</tbody></table></section>";
    }).join("");
    const style = 'body{max-width:52rem;margin:2rem auto;padding:0 1.1rem;color:#172e42;background:#fff;font:15px/1.45 system-ui,sans-serif}h1{font-size:clamp(25px,5vw,40px);letter-spacing:-.045em;margin:.35em 0}h2{font-size:19px;margin:1.6em 0 .4em;border-top:2px solid #163147;padding-top:.65em;break-after:avoid}h2 small{font-size:13px;font-weight:450}p{margin:.35em 0}a{color:#1a5475}.tools{display:flex;gap:1rem;margin:1rem 0}button{border:0;border-radius:5px;color:#fff;background:#153a50;padding:10px 13px;font:inherit;cursor:pointer}table{width:100%;border-collapse:collapse;text-align:left;font-size:13px}td,th{padding:6px 3px;border-bottom:1px solid #d2dce2;vertical-align:top}th{white-space:nowrap}td:last-child{white-space:nowrap}thead{background:#f1f5f5}tr{break-inside:avoid}footer{margin:1.5em 0;color:#425b68;font-size:12px}@media print{@page{margin:13mm}body{max-width:none;margin:0;padding:0;font-size:10pt}h1{font-size:21pt}h2{font-size:14pt}.tools{display:none}table{font-size:9pt}thead{display:table-header-group}td,th{padding:3px}a{color:inherit}}';
    const title = 'Battalion '+bn+' • Alarm box book';
    const markup = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><style>'+style+'</style></head><body><header><p>NYC Firehouse Atlas</p><h1>Battalion '+bn+' box book</h1><p>'+total.toLocaleString("en-US")+' physical alarm boxes grouped by geographic company district.</p><p>Box locations come from the October 2019 FDNY inventory. Districts use NYC Planning’s November 2026 boundaries. Run-card links open FDMaps’ unofficial reference.</p><div class="tools"><button id="printBook" type="button">Print / Save PDF</button><button id="closeBook" type="button">Close</button></div></header>'+sections+'<footer><a href="https://data.cityofnewyork.us/d/v57i-gtxb">FDNY alarm-box inventory</a> · <a href="https://www.nyc.gov/content/planning/pages/resources/datasets/fire-battalions-companies-divisions">NYC fire districts</a></footer></body></html>';
    const popup = window.open("","_blank");
    if (popup) {
      popup.opener = null;
      popup.document.open();
      popup.document.write(markup);
      popup.document.close();
      popup.document.getElementById("printBook").addEventListener("click",() => popup.print());
      popup.document.getElementById("closeBook").addEventListener("click",() => popup.close());
      return true;
    }
    // In mobile embedded browsers a separate tab may be unavailable.
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label",title);
    dialog.style.cssText = "width:96vw;height:90dvh;max-width:850px;border:0;border-radius:10px;padding:0";
    const frame = document.createElement("iframe");
    frame.title = title;
    frame.style.cssText = "width:100%;height:100%;border:0";
    frame.addEventListener("load",() => {
      const doc = frame.contentDocument;
      doc.getElementById("printBook").addEventListener("click",() => frame.contentWindow.print());
      doc.getElementById("closeBook").addEventListener("click",() => dialog.close());
    },{once:true});
    frame.srcdoc = markup;
    dialog.append(frame);
    dialog.addEventListener("close",() => dialog.remove(),{once:true});
    document.body.append(dialog);
    dialog.showModal();
    return true;
  }
  window.AtlasGeography = Object.freeze({at,boxBook});
})();
