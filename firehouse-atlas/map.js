(() => {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const projection = (lon, lat) => [(Number(lon) + 74) * 52.4, (40.7 - lat) * 69.0];
  const emptyBounds = () => [Infinity, Infinity, -Infinity, -Infinity];
  const extend = (b, x, y) => { b[0]=Math.min(b[0],x); b[1]=Math.min(b[1],y); b[2]=Math.max(b[2],x); b[3]=Math.max(b[3],y); };
  const validBounds = b => Number.isFinite(b[0]) && Number.isFinite(b[3]);
  const clamp = (v, low, high) => Math.max(low,Math.min(high,v));
  const colors = ["#f8df8b","#f6ac59","#f47947","#e84b48"];
  const missingColor = "#aebcc5";
  const thresholds = {runs:[2000,4000,6000],fires:[300,500,700],allHands:[40,70,100]};
  const categories = {runs:"runs",fires:"fires",allHands:"all-hands or higher"};
  const format = n => n.toLocaleString("en-US");
  function metricKey(value) {
    const key = String(value||"runs").toLowerCase().replace(/[^a-z]/g,"");
    if(key.includes("hand")) return "allHands";
    if(key==="fires" || key==="fire") return "fires";
    return "runs";
  }
  function color(v, metric) {
    if(!Number.isFinite(v)) return missingColor;
    const limits=thresholds[metricKey(metric)];
    return colors[limits.filter(limit=>v>=limit).length];
  }
  function legend(metric) {
    const [low,mid,high] = thresholds[metricKey(metric)];
    const labels=["<"+format(low), format(low)+"–"+format(mid-1), format(mid)+"–"+format(high-1), format(high)+"+","No data"];
    return [...colors,missingColor].map((color,index)=>({color,label:labels[index]}));
  }
  function svgElement(tag, attrs={}, parent) {
    const el=document.createElementNS(NS,tag);
    Object.entries(attrs).forEach(([key,value])=>el.setAttribute(key,value));
    if(parent)parent.append(el);
    return el;
  }
  function caption(parent, css, value) {
    const el=svgElement("text",{class:css},parent);
    el.textContent=value;return el;
  }
  function compile(feature) {
    const geo=feature.geometry;
    if(!geo || !["MultiPolygon","Polygon"].includes(geo.type)) return null;
    const polygons=geo.type==="Polygon"?[geo.coordinates]:geo.coordinates;
    const bounds=emptyBounds(), commands=[];
    let biggest=-1, center=null;
    for(const polygon of polygons) {
      for(const [index,ring] of polygon.entries()) {
        if(ring.length<3)continue;
        let area=0,cx=0,cy=0;
        const points=ring.map(([lon,lat])=>projection(lon,lat));
        for(let i=0;i<points.length;i++) {
          const [x,y]=points[i], [tx,ty]=points[(i+1)%points.length];
          extend(bounds,x,y);
          commands.push((i?"L":"M")+x.toFixed(3)+" "+y.toFixed(3));
          const product=x*ty-tx*y;
          area+=product;cx+=(x+tx)*product;cy+=(y+ty)*product;
        }
        commands.push("Z");
        if(index===0 && Math.abs(area)>biggest && Math.abs(area)>.00001) {
          biggest=Math.abs(area);center=[cx/(3*area),cy/(3*area)];
        }
      }
    }
    return validBounds(bounds)?{d:commands.join(""),bounds,center,name:feature.properties?.name,type:feature.properties?.type}:null;
  }
  function divisionFootprints(geometry) {
    const pieces=geometry.type==="Polygon"?[geometry.coordinates]:geometry.coordinates;
    return pieces.map(piece=>{
      const bounds=emptyBounds();
      const rings=piece.map(ring=>ring.map(point=>{
        const p=projection(...point);
        extend(bounds,...p);return p;
      }));
      return {bounds,rings};
    });
  }
  function ringContains(ring,x,y) {
    let inside=false;
    for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
      const [x1,y1]=ring[i],[x2,y2]=ring[j];
      if((y1>y)!==(y2>y) && x<(x2-x1)*(y-y1)/(y2-y1)+x1)inside=!inside;
    }
    return inside;
  }
  function inFootprints(pieces,x,y) {
    return pieces.some(({bounds:[l,t,r,b],rings})=>
      x>=l && x<=r && y>=t && y<=b && ringContains(rings[0],x,y) && !rings.slice(1).some(hole=>ringContains(hole,x,y)));
  }
  function houseSymbol(house) {
    const units=house.h?.units || [];
    if(units.some(name=>/^(Squad|Rescue|Marine|Hazmat) \d/.test(name)))return "specialty";
    if(units.some(name=>name.startsWith("Ladder ")))return "ladder";
    if(units.some(name=>name.startsWith("Engine ")))return "engine";
    return "facility";
  }
  const unitPrefix={Engine:"E",Ladder:"L",Squad:"SQ",Rescue:"R",Marine:"M",Hazmat:"HM"};
  function houseTag(house) {
    const names=(house.h?.units||[]).map(name=>name.match(/^(Engine|Ladder|Squad|Rescue|Marine|Hazmat) (\d+)$/)).filter(Boolean);
    if(names.length)return names.map(([,kind,num])=>unitPrefix[kind]+num).join(" / ");
    return house.label;
  }
  function pointIndex(records) {
    const cells=new Map();
    for(const record of records || []) {
      if(record.lat==null||record.lon==null||!Number.isFinite(+record.lat+ +record.lon))continue;
      const point=projection(+record.lon,+record.lat);
      const key=Math.floor(point[0])+","+Math.floor(point[1]);
      if(!cells.has(key))cells.set(key,[]);
      cells.get(key).push({record,point});
    }
    return cells;
  }
  function pointsInView(cells,left,top,right,bottom) {
    const visible=[];
    for(let col=Math.floor(left);col<=Math.floor(right);col++) {
      for(let row=Math.floor(top);row<=Math.floor(bottom);row++) {
        for(const entry of cells.get(col+","+row)||[]) {
          const [x,y]=entry.point;
          if(x>=left&&x<=right&&y>=top&&y<=bottom)visible.push(entry);
        }
      }
    }
    return visible;
  }
  function scopeButton(element,kind,value) {
    element.setAttribute("data-scope",kind);
    element.setAttribute("data-scope-value",value);
    element.setAttribute("role","button");
    element.setAttribute("tabindex","0");
    const name=kind==="borough"?value:kind+" "+value;
    element.setAttribute("aria-label","Browse "+name+" firehouses");
    return element;
  }
  const boroughLabels=[
    ["Manhattan",-73.977,40.788],["Bronx",-73.864,40.857],["Brooklyn",-73.961,40.646],
    ["Queens",-73.817,40.735],["Staten Island",-74.154,40.594]
  ];
  const waterLabels=[["Upper Bay",-74.049,40.658],["Lower Bay",-74.052,40.540],["Atlantic Ocean",-73.828,40.537],["Long Island Sound",-73.784,40.862]];
  class AtlasMap {
    legend(metric) { return legend(metric); }
    init(container, boroughs, onSelect, neighborhoods, context, divisions) {
      this.el=container;
      this.streetIndex=new Map();
      container.classList.add("fire-map");
      container.replaceChildren();
      this.onSelect=onSelect;
      this.houses=[];this.options={};this.lastArea=null;
      this.pointers=new Map();this.suppressClick=false;
      this.svg=svgElement("svg",{class:"fm-scene",width:"100%",height:"100%",role:"group","aria-label":"Interactive New York City firehouse map. Use the arrow keys to pan and plus or minus to zoom.","tabindex":0},container);
      this.contextLayer=svgElement("g",{"aria-hidden":true},this.svg);
      this.landLayer=svgElement("g",{"aria-hidden":true},this.svg);
      this.ntaLayer=svgElement("g",{"aria-hidden":true},this.svg);
      this.imageryLayer=svgElement("g",{"aria-hidden":true,"pointer-events":"none"},this.svg);
      this.tiles=new Map();
      this.baseStyle="streets";
      this.el.dataset.basemap=this.baseStyle;
      this.roadLayer=svgElement("g",{"aria-hidden":true,"pointer-events":"none"},this.svg);
      this.roads=[false,true].map(major=>svgElement("path",{class:major?"fm-street fm-arterial":"fm-street","vector-effect":"non-scaling-stroke"},this.roadLayer));
      this.battalionLayer=svgElement("g",{class:"fm-battalions","aria-hidden":true,"pointer-events":"none"},this.svg);
      this.roadText=svgElement("g",{"aria-hidden":true,"pointer-events":"none"},this.svg);
      this.divisionLayer=svgElement("g",{"aria-hidden":true,"pointer-events":"none"},this.svg);
      this.allCompaniesLayer=svgElement("g",{"aria-hidden":true,"pointer-events":"none"},this.svg);
      this.companyLayer=svgElement("g",{"aria-hidden":true,"pointer-events":"none"},this.svg);
      this.companyText=svgElement("g",{"aria-hidden":true,"pointer-events":"none"},this.svg);
      this.companyCache=new Map();
      this.companyAreas=[];
      this.labelBase=svgElement("g",{"aria-hidden":true},this.svg);
      this.overlayLayer=svgElement("g",{"aria-label":"Additional map locations"},this.svg);
      this.overlayState={};
      this.boxIndex=new Map();
      this.overlayNodes=new Map();
      this.markerLayer=svgElement("g",{"aria-label":"Firehouses"},this.svg);
      this.labelTop=svgElement("g",{"pointer-events":"none"},this.svg);
      this.highlightLayer=svgElement("g",{"aria-label":"Selected map location"},this.svg);
      this.cityBounds=emptyBounds();this.boroughs=new Map();
      for(const feat of boroughs?.features||[]) {
        const g=compile(feat); if(!g)continue;
        const el=svgElement("path",{class:"fm-land",d:g.d,"fill-rule":"evenodd","vector-effect":"non-scaling-stroke"},this.landLayer);
        this.boroughs.set(g.name,{...g,el});
        extend(this.cityBounds,...g.bounds.slice(0,2));extend(this.cityBounds,...g.bounds.slice(2,4));
      }
      if(!validBounds(this.cityBounds))this.cityBounds=[-14,-17,17,15];
      this.neighborhoods=[];
      for(const feat of neighborhoods?.features||[]) {
        const g=compile(feat); if(!g)continue;
        svgElement("path",{class:"fm-neighborhood fm-landuse-"+g.type,d:g.d,"vector-effect":"non-scaling-stroke"},this.ntaLayer);
        if(g.center && g.type==="0")this.neighborhoods.push(g);
      }
      if(context)this.addContext(context);
      this.boroughText=boroughLabels.map(([n,x,y])=>({p:projection(x,y),el:scopeButton(caption(this.labelTop,"fm-borough",n.toUpperCase()),"borough",n)}));
      this.regionText=[["NEW JERSEY",-74.19,40.779],["LONG ISLAND",-73.72,40.776],["Jersey City",-74.071,40.72],["Newark",-74.174,40.728],["Yonkers",-73.871,40.944]].map(([name,x,y])=>({p:projection(x,y),el:caption(this.labelBase,"fm-context-label",name)}));
      this.waterText=waterLabels.map(([n,x,y])=>({p:projection(x,y),el:caption(this.labelBase,"fm-water-label",n)}));
      this.ntaText=svgElement("g",{"pointer-events":"none"},this.labelBase);
      this.battalionText=svgElement("g",{"pointer-events":"none"},this.labelTop);
      this.divisionText=svgElement("g",{"pointer-events":"none"},this.labelTop);
      this.divisions=new Map();this.divisionLabels=[];
      for(const feature of divisions?.features||[]) {
        const g=compile(feature);if(!g) continue;
        const number=String(feature.properties.division);
        const path=svgElement("path",{class:"fm-division",d:g.d,"data-division":number,"fill-rule":"evenodd","vector-effect":"non-scaling-stroke"},this.divisionLayer);
        const pieces=divisionFootprints(feature.geometry);
        this.divisions.set(number,{path,bounds:g.bounds});
        const points=feature.properties.labelPoints || (feature.properties.labelPoint?[feature.properties.labelPoint]:[]);
        for(const [index,coord] of points.entries()) {
          const group=svgElement("g",{class:"fm-division-label","data-division":number},this.divisionText);
          scopeButton(group,"division",number);
          const width=number.length===1?23:29;
          svgElement("rect",{x:-width/2,y:-8,width,height:16,rx:4},group);
          caption(group,"fm-division-number","D"+number);
          this.divisionLabels.push({group,number,priority:index,point:projection(...coord),pieces,half:width/2});
        }
      }
      this.divisionLabels.sort((a,b)=>a.priority-b.priority);
      this.tip=document.createElement("div");this.tip.className="fm-tip";this.tip.hidden=true;container.append(this.tip);
      this.credit=document.createElement("a");this.credit.className="fm-credit";this.credit.href="https://www.usgs.gov/programs/national-geospatial-program/national-map";this.credit.target="_blank";this.credit.rel="noopener";this.credit.hidden=true;container.append(this.credit);
      this.scale=document.createElement("div");this.scale.className="fm-scale";this.scale.setAttribute("aria-hidden","true");
      this.scaleText=document.createElement("span");this.scaleBar=document.createElement("span");this.scaleBar.className="fm-scale-bar";this.scale.append(this.scaleText,this.scaleBar);container.append(this.scale);
      this.zoomReadout=document.createElement("span");this.zoomReadout.className="fm-zoom-level";container.append(this.zoomReadout);
      const controls=document.createElement("div");controls.className="fm-controls";controls.setAttribute("role","group");controls.setAttribute("aria-label","Map navigation");container.append(controls);
      const control=(label,path,handler)=>{
        const btn=document.createElement("button");btn.type="button";btn.className="fm-control";btn.title=label;btn.setAttribute("aria-label",label);
        const icon=svgElement("svg",{viewBox:"0 0 24 24","aria-hidden":true},btn);svgElement("path",{d:path},icon);
        btn.addEventListener("click",handler);controls.append(btn);return btn;
      };
      this.plus=control("Zoom in","M12 5v14M5 12h14",()=>this.zoom(1.5));
      this.minus=control("Zoom out","M5 12h14",()=>this.zoom(1/1.5));
      control("Fit map to selected area","M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5",()=>this.reset());
      this.hookEvents();
      this.width=0;this.height=0;this.nodes=new Map();
      this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(container);this.resize();
      return this;
    }
    addContext(data) {
      this.contextLayer.replaceChildren();
      for (const feature of data?.features||[]) {
        const g=compile(feature);
        if(g) svgElement("path",{class:"fm-context",d:g.d,"fill-rule":"evenodd","vector-effect":"non-scaling-stroke"},this.contextLayer);
      }
    }
    loadRoads() {
      if(this.loadingRoads)return;
      this.loadingRoads=true;
      fetch("roads.json").then(r=>r.json()).then(rows=>{
        this.streetLines=rows.map(([name,major,...flat])=>{
          const p=[],bounds=emptyBounds();
          let length=0;
          // TIGER/Line coordinates in 1/100000 degree units relative to the map origin.
          for(let i=0;i<flat.length;i+=2) {
            const x=flat[i]*.000524,y=-flat[i+1]*.00069;
            if(i)length+=Math.hypot(x-p.at(-1)[0],y-p.at(-1)[1]);
            p.push([x,y]);extend(bounds,x,y);
          }
          const d="M"+p.map(([x,y])=>x.toFixed(4)+" "+y.toFixed(4)).join("L");
          return {name,major,p,bounds,d,length};
        }).sort((a,b)=>b.major-a.major||b.length-a.length);
        // Spatial bins keep panning local to the streets around the viewport.
        for(const line of this.streetLines) {
          const [left,top,right,bottom]=line.bounds;
          for(let x=Math.floor(left/3);x<=Math.floor(right/3);x++) {
            for(let y=Math.floor(top/3);y<=Math.floor(bottom/3);y++) {
              const key=x+","+y;
              if(!this.streetIndex.has(key))this.streetIndex.set(key,[]);
              this.streetIndex.get(key).push(line);
            }
          }
        }
        this.render();
      }).catch(()=>{this.loadingRoads=false;});
    }
    drawRoads(transform,occupied,pins) {
      this.roadText.replaceChildren();
      if(!this.streetLines) {this.loadRoads();return;}
      this.roadLayer.setAttribute("transform",transform);
      const [left,top]=this.world(0,0),[right,bottom]=this.world(this.width,this.height);
      const minCol=Math.floor(left/3),maxCol=Math.floor(right/3),minRow=Math.floor(top/3),maxRow=Math.floor(bottom/3);
      const level=this.k<32?0:this.k<68?1:2;
      const streetKey=[minCol,maxCol,minRow,maxRow,level].join("|");
      if(this.streetKey!==streetKey) {
        const nearby=new Set(),paths=[[],[]];
        for(let x=minCol;x<=maxCol;x++)for(let y=minRow;y<=maxRow;y++) {
          for(const line of this.streetIndex.get(x+","+y)||[])nearby.add(line);
        }
        this.nearbyRoads=[...nearby].filter(line=>line.major || !level&&line.length>3.4 || level===1&&line.length>1 || level===2);
        this.nearbyRoads.sort((a,b)=>b.major-a.major||b.length-a.length);
        for(const line of this.nearbyRoads)paths[line.major].push(line.d);
        this.roads.forEach((path,i)=>path.setAttribute("d",paths[i].join("")));
        this.streetKey=streetKey;
      }
      this.roadLayer.dataset.level=level;
      if(level===0)return;
      const used=new Set(),boxes=[];
      const maxLabels=Math.round(this.width*this.height/14800);
      for(const {name,major,p,bounds:[l,t,r,b],length} of this.nearbyRoads) {
        if(l>right||r<left||b<top||t>bottom)continue;
        if(used.size>=maxLabels||length*this.k<75||used.has(name)||!name||this.k<65&&!major)continue;
        // Only label a street where there is room on a visible, nearly straight run.
        const half=3+name.length*2.9;
        for(let i=1;i<p.length;i++) {
          let [ax,ay]=this.screen(...p[i-1]),[bx,by]=this.screen(...p[i]);
          const dx=bx-ax,dy=by-ay,span=Math.hypot(dx,dy);
          if(span<half*2+6)continue;
          const wx=Math.abs(dx)/span*half+9,wy=Math.abs(dy)/span*half+9;
          const at=clamp(((this.width/2-ax)*dx+(this.height/2-ay)*dy)/(span*span),half/span,1-half/span);
          const x=ax+at*dx,y=ay+at*dy;
          if(x<wx+3||x>this.width-wx-3||y<wy+3||y>this.height-wy-3||x>this.width-65-wx&&y>this.height-160-wy||x<95+wx&&y>this.height-35-wy)continue;
          if(pins.some(a=>Math.abs(a.x-x)<wx+11&&Math.abs(a.y-y)<wy+11))continue;
          if(occupied.some(([u,v,w])=>Math.abs(u-x)<w+wx+6&&Math.abs(v-y)<wy+11))continue;
          if(boxes.some(([u,v,w,h])=>Math.abs(u-x)<w+wx+15&&Math.abs(v-y)<wy+h+14))continue;
          const angle=Math.atan2(dy,dx)*180/Math.PI;
          const el=caption(this.roadText,major?"fm-street-name fm-arterial-name":"fm-street-name",name);
          el.setAttribute("transform","translate("+x+" "+y+") rotate("+(angle>90?angle-180:angle< -90?angle+180:angle)+")");
          used.add(name);boxes.push([x,y,wx,wy]);break;
        }
      }
    }
    setCompanyAreas(areas,selected) {
      const key=JSON.stringify([selected,areas.map(a=>a.unit)]);
      if(this.companyKey===key)return;
      this.companyKey=key;
      this.companyLayer.replaceChildren();
      this.companyText.replaceChildren();
      this.companyBounds=null;
      this.companyAreas=[];
      const pin=this.nodes.get(selected);
      if(!pin)return;
      const b=emptyBounds();
      extend(b,...pin.p);
      for(const {unit,feature,color,short} of areas) {
        if(!this.companyCache.has(unit)) {
          const g=compile(feature);
          if(!g)continue;
          const point=feature.properties.labelPoint;
          this.companyCache.set(unit,{...g,pieces:divisionFootprints(feature.geometry),point:point?projection(...point):g.center});
        }
        const g=this.companyCache.get(unit);
        extend(b,...g.bounds.slice(0,2));extend(b,...g.bounds.slice(2,4));
        const attrs={d:g.d,"fill-rule":"evenodd","vector-effect":"non-scaling-stroke"};
        svgElement("path",{...attrs,class:"fm-district-edge"},this.companyLayer);
        svgElement("path",{...attrs,class:"fm-district",fill:color,stroke:color,"data-unit":unit},this.companyLayer);
        const label=caption(this.companyText,"fm-unit-label",short);
        label.setAttribute("fill",color);
        this.companyAreas.push({g,label});
      }
      if(this.companyAreas.length)this.companyBounds=b;
      else this.companyBounds=[pin.p[0]-1.65,pin.p[1]-1.65,pin.p[0]+1.65,pin.p[1]+1.65];
    }
    boundsForView() {
      if(this.companyBounds)return this.companyBounds;
      const d=this.divisions.get(String(this.options.division))?.bounds;
      const b=this.boroughs.get(this.options.borough)?.bounds;
      if(!d || !b)return d || b || this.cityBounds;
      const combined=emptyBounds();
      for(const house of this.houses)extend(combined,...projection(+house.lon,+house.lat));
      if(validBounds(combined)) {
        const margin=.8;
        return [combined[0]-margin,combined[1]-margin,combined[2]+margin,combined[3]+margin];
      }
      const intersection=[Math.max(d[0],b[0]),Math.max(d[1],b[1]),Math.min(d[2],b[2]),Math.min(d[3],b[3])];
      return intersection[2]>intersection[0] && intersection[3]>intersection[1]?intersection:b;
    }
    fitScale(bounds) {
      const insetX=this.companyBounds?Math.min(64,this.width*.18):Math.min(40,this.width*.075);
      const insetY=this.companyBounds?Math.min(45,this.height*.115):Math.min(32,this.height*.07);
      return Math.min((this.width-2*insetX)/Math.max(.1,bounds[2]-bounds[0]),(this.height-2*insetY)/Math.max(.1,bounds[3]-bounds[1]));
    }
    resize() {
      const width=Math.round(this.el.clientWidth),height=Math.round(this.el.clientHeight);
      if(!width||!height||(width===this.width && height===this.height))return;
      const oldFit=this.width&&this.height?this.fitScale(this.boundsForView()):null;
      this.width=width;this.height=height;
      this.svg.setAttribute("viewBox","0 0 "+width+" "+height);
      this.minK=this.fitScale(this.cityBounds)*.84;this.maxK=Math.max(850,this.minK*22,Math.min(width,height)*1.9);
      if(oldFit && this.k) {this.k=clamp(this.k*this.fitScale(this.boundsForView())/oldFit,this.minK,this.maxK);this.render();}
      else this.reset();
    }
    reset() {
      if(!this.width||!this.height)return;
      const b=this.boundsForView();
      this.k=clamp(this.fitScale(b),this.minK,this.maxK);
      // Leave space on the right for the stacked touch controls on narrow phones.
      const shift=this.companyBounds?Math.max(0,68-this.width*.18):0;
      this.cx=(b[0]+b[2])/2+shift/this.k;this.cy=(b[1]+b[3])/2;this.render();
    }
    localPoint(e) {const rect=this.svg.getBoundingClientRect();return [e.clientX-rect.left,e.clientY-rect.top];}
    world(x,y) {return [this.cx+(x-this.width/2)/this.k,this.cy+(y-this.height/2)/this.k];}
    screen(x,y) {return [(x-this.cx)*this.k+this.width/2,(y-this.cy)*this.k+this.height/2];}
    zoom(factor,x=this.width/2,y=this.height/2) {
      if(!this.k)return;
      const [wx,wy]=this.world(x,y),k=clamp(this.k*factor,this.minK,this.maxK);
      this.cx=wx-(x-this.width/2)/k;this.cy=wy-(y-this.height/2)/k;this.k=k;this.render();
    }
    focus(house) {
      if(!house || !this.width || !this.height || house.lat==null || house.lon==null)return;
      const [x,y]=projection(+house.lon,+house.lat);if(!Number.isFinite(x+y))return;
      this.cx=x;this.cy=y;this.k=clamp(Math.max(this.k,Math.min(this.width,this.height)/4.6),this.minK,this.maxK);this.render();
    }
    draw(houses,options={}) {
      const active=document.activeElement?.closest?.(".fm-house")?.dataset.id;
      this.houses=houses.filter(h=>h.lon!=null && h.lat!=null && Number.isFinite(+h.lon) && Number.isFinite(+h.lat));
      this.options=options;this.nodes=new Map();this.markerLayer.replaceChildren();
      const selected=String(options.selectedId??"");
      const sorted=[...this.houses].sort((a,b)=>Number(String(a.id)===selected)-Number(String(b.id)===selected));
      const selectionVisible=sorted.some(h=>String(h.id)===selected);
      for(const [i,h] of sorted.entries()) {
        const id=String(h.id),isSelected=id===selected;
        const value=(h.value==null||!Number.isFinite(h.value))?"No published figure":format(h.value)+" "+categories[metricKey(options.metric)];
        const location=this.divisions.has(String(h.division))?" · Division "+h.division:"";
        const label=h.label+(h.nickname?" · "+h.nickname:"")+location+" · "+value;
        const group=svgElement("g",{class:"fm-house",role:"button",tabindex:(isSelected || (!selectionVisible && i===0))?0:-1,"aria-label":label,"aria-pressed":String(isSelected),"data-id":id},this.markerLayer);
        const hit=svgElement("circle",{class:"fm-hit"},group);
        const type=houseSymbol(h);
        group.setAttribute("data-symbol",type);
        const halo=svgElement("circle",{class:"fm-halo"},group);
        const symbol=svgElement("g",{class:"fm-symbol"},group);
        const attrs={class:"fm-dot",fill:color(h.value,options.metric),"vector-effect":"non-scaling-stroke"};
        if(type==="ladder")svgElement("rect",{...attrs,x:-.94,y:-.94,width:1.88,height:1.88,rx:.22},symbol);
        else if(type==="specialty")svgElement("path",{...attrs,d:"M0 -1.26L1.26 0 0 1.26 -1.26 0Z"},symbol);
        else {
          svgElement("circle",{...attrs,r:1},symbol);
          if(type==="facility")svgElement("circle",{class:"fm-facility-center",r:.38},symbol);
        }
        const tag=caption(group,"fm-house-tag",houseTag(h));
        this.nodes.set(id,{house:h,p:projection(+h.lon,+h.lat),group,hit,halo,symbol,tag,label});
      }
      for(const [name,b] of this.boroughs) b.el.classList.toggle("fm-dim",this.boroughs.has(options.borough)&&name!==options.borough);
      this.divisionLayer.style.display=options.showDivisions===false?"none":"";
      this.divisionText.style.display=this.divisionLayer.style.display;
      const chosen=String(options.division||"");
      for(const [id,division] of this.divisions) {
        division.path.classList.toggle("fm-division-selected",id===chosen);
        division.path.classList.toggle("fm-division-muted",!!chosen && id!==chosen);
        if(id===chosen)this.divisionLayer.append(division.path);
      }
      this.setCompanyAreas(options.areas||[],selected);
      const area=(options.borough||"")+"|"+chosen+"|"+this.companyKey;
      if(this.lastArea!==area) {this.lastArea=area;this.reset();}
      else this.render();
      if(active && this.nodes.has(active))this.nodes.get(active).group.focus({preventScroll:true});
    }
    render() {
      if(!this.k)return;
      this.tip.hidden=true;
      const b=this.cityBounds,px=this.width/this.k*.25,py=this.height/this.k*.25;
      this.cx=clamp(this.cx,b[0]-px,b[2]+px);this.cy=clamp(this.cy,b[1]-py,b[3]+py);
      const [ox,oy]=this.screen(0,0),transform="translate("+ox+" "+oy+") scale("+this.k+")";
      this.companyLayer.setAttribute("transform",transform);
      this.divisionLayer.setAttribute("transform",transform);this.landLayer.setAttribute("transform",transform);this.ntaLayer.setAttribute("transform",transform);this.contextLayer.setAttribute("transform",transform);
      const radius=clamp(3.9+Math.log2(this.k/this.minK)*.84,3.7,7);
      const pins=[];
      for(const node of this.nodes?.values()||[]) {
        const [x,y]=this.screen(...node.p),inView=x>-12&&x<this.width+12&&y>-12&&y<this.height+12;
        node.group.style.display=inView?"":"none";if(!inView)continue;
        node.group.setAttribute("transform","translate("+x.toFixed(2)+" "+y.toFixed(2)+")");
        const r=radius+(String(node.house.id)===String(this.options.selectedId)?1.2:0);
        pins.push({x,y,node,r,selected:String(node.house.id)===String(this.options.selectedId)});
        node.hit.setAttribute("r",Math.max(8,r+3));node.symbol.setAttribute("transform","scale("+r+")");node.halo.setAttribute("r",r+3);
        node.tag.style.display="none";
      }
      const occupied=pins.filter(p=>p.selected).map(p=>[p.x,p.y,13]);
      for(const {g,label} of this.companyAreas) {
        label.style.display="none";
        if(!g.point)continue;
        const [ax,ay]=this.screen(...g.point),half=label.textContent.length*4.4;
        for(const [dx,dy] of [[0,0],[0,-26],[0,26],[-37,0],[37,0],[25,-23],[-25,-23],[25,23],[-25,23],[0,-48],[0,48]]) {
          const x=ax+dx,y=ay+dy;
          if(x<half+6||x>this.width-half-6||y<15||y>this.height-25||x>this.width-half-60&&y>this.height-160)continue;
          if(pins.some(p=>Math.abs(x-p.x)<half+14&&Math.abs(y-p.y)<21))continue;
          if(occupied.some(([a,b,w])=>Math.abs(x-a)<half+w+5&&Math.abs(y-b)<22))continue;
          if(![0,-half,half].every(offset=>inFootprints(g.pieces,...this.world(x+offset,y))))continue;
          label.setAttribute("x",x);label.setAttribute("y",y);label.style.display="";
          occupied.push([x,y,half]);break;
        }
      }
      this.drawImagery(transform);
      this.setCompanyLayer(this.overlayState.companies && this.k>=35);
      this.allCompaniesLayer.setAttribute("transform",transform);
      this.drawOverlayPoints(pins,occupied);
      this.labelBoroughs(occupied,pins);
      if(this.options.showDivisions!==false)this.positionDivisionLabels(occupied,pins);
      this.labelBattalions(occupied,pins);
      for(const {p,el} of [...this.waterText,...this.regionText]) {
        const [x,y]=this.screen(...p);
        el.setAttribute("x",x);el.setAttribute("y",y);const margin=el.textContent.length*3.5;
        const visible=x>margin&&x+margin<this.width&&y>16&&y<this.height-12
          && !occupied.some(([lx,ly,lw])=>Math.abs(x-lx)<margin+lw+4 && Math.abs(y-ly)<17);
        el.style.display=visible?"":"none";
        if(visible)occupied.push([x,y,margin]);
      }
      if(this.overlayState.showHouseLabels!==false)this.labelHouses(pins,occupied);
      this.ntaText.replaceChildren();
      if(this.k>this.minK*2.8)for(const n of this.neighborhoods) {
        if(n.name.length>31)continue;
        const [x,y]=this.screen(...n.center),size=n.name.length*3.1;
        if(x<size+5||x>this.width-size-5||y<16||y>this.height-28||occupied.some(([lx,ly,lw])=>Math.abs(x-lx)<size+lw+10 && Math.abs(y-ly)<26))continue;
        const el=caption(this.ntaText,"fm-neighborhood-label",n.name);el.setAttribute("x",x);el.setAttribute("y",y);occupied.push([x,y,size]);
      }
      this.battalionLayer.setAttribute("transform",transform);
      this.zoomReadout.textContent="Z"+Math.round(Math.log2(this.k*74));
      this.drawRoads(transform,occupied,pins);
      const distance=[.05,.1,.25,.5,1,2,5,10,20].filter(m=>m*this.k<Math.min(84,this.width*.23)).pop()||.05;
      this.scaleText.textContent=distance+" mi";this.scaleBar.style.width=(distance*this.k)+"px";
      this.plus.disabled=this.k>=this.maxK-.001;this.minus.disabled=this.k<=this.minK+.001;
    }
    setBaseStyle(name) {
      const normalized=String(name||"streets").toLowerCase();
      this.baseStyle=["light","streets","dark","satellite"].includes(normalized)?normalized:"streets";
      this.el.dataset.basemap=this.baseStyle;
      if(this.baseStyle!=="satellite") {
        this.imageryLayer.replaceChildren();
        this.tiles.clear();
        this.el.classList.remove("fm-has-imagery");
      }
      this.credit.hidden=this.baseStyle!=="satellite";
      this.credit.textContent="Imagery · USGS The National Map";
      this.render();
    }
    drawImagery(transform) {
      if(this.baseStyle!=="satellite")return;
      this.imageryLayer.setAttribute("transform",transform);
      const zoom=clamp(Math.round(Math.log2(this.k*74)),5,16);
      const size=2**zoom;
      const col=x=>Math.floor(((x/52.4-74)+180)/360*size);
      const row=y=>Math.floor((1-Math.asinh(Math.tan((40.7-y/69)*Math.PI/180))/Math.PI)/2*size);
      const position=(column,rowIndex)=>projection(column/size*360-180,Math.atan(Math.sinh(Math.PI*(1-2*rowIndex/size)))*180/Math.PI);
      const [left,top]=this.world(0,0),[right,bottom]=this.world(this.width,this.height);
      const keep=new Set();
      for(let x=col(left);x<=col(right);x++)for(let y=row(top);y<=row(bottom);y++) {
        const key=zoom+"/"+y+"/"+x;
        keep.add(key);
        if(this.tiles.has(key))continue;
        const [u,v]=position(x,y),[r,b]=position(x+1,y+1);
        const img=svgElement("image",{x:u,y:v,width:r-u+.002,height:b-v+.002,preserveAspectRatio:"none"},this.imageryLayer);
        this.tiles.set(key,img);
        img.addEventListener("load",()=>{
          if(img.isConnected && this.baseStyle==="satellite")this.el.classList.add("fm-has-imagery");
        });
        img.addEventListener("error",()=>{
          if(img.isConnected && this.baseStyle==="satellite")this.credit.textContent="Imagery unavailable here · Street map shown";
        });
        img.setAttribute("href","https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/"+key);
      }
      for(const [key,img] of this.tiles)if(!keep.has(key)){img.remove();this.tiles.delete(key);}
    }
    setCompanyLayer(enabled) {
      this.allCompaniesLayer.style.display=enabled?"":"none";
      if(!enabled || this.allCompaniesLayer.childElementCount)return;
      // One path limits SVG overhead while retaining every ring in the published layer.
      const paths=[];
      for(const [labelPoint,coordinates] of Object.values(window.COMPANY_DISTRICTS||{})) {
        const area=compile({geometry:{type:"MultiPolygon",coordinates}});
        if(area)paths.push(area.d);
      }
      svgElement("path",{d:paths.join(""),class:"fm-company-grid","vector-effect":"non-scaling-stroke"},this.allCompaniesLayer);
    }
    labelBoroughs(occupied,pins) {
      for(const {p,el} of this.boroughText) {
        const [ax,ay]=this.screen(...p);
        const half=el.textContent.length*(this.width<600?3.9:4.7);
        el.style.display="none";
        // Prefer the borough's anchor, with space for companies in dense neighborhoods.
        let best,score=Infinity;
        for(const [dx,dy] of [[0,0],[0,13],[0,-13],[-16,0],[16,0],[-20,14],[20,-14],[-24,-12],[24,14],[-30,0],[30,0],[0,-30],[0,30]]) {
          const x=ax+dx,y=ay+dy;
          if(x<half+5||x>this.width-half-5||y<18||y>this.height-28||x>this.width-half-62&&y>this.height-160)continue;
          if(occupied.some(([u,v,w])=>Math.abs(u-x)<half+w+5 && Math.abs(v-y)<19))continue;
          const collisions=pins.filter(pin=>Math.abs(pin.x-x)<half+4 && Math.abs(pin.y-y)<13);
          if(collisions.some(pin=>pin.selected))continue;
          const cost=collisions.length*1000+Math.hypot(dx,dy);
          if(cost<score){best=[x,y];score=cost;}
          if(cost===0)break;
        }
        if(!best)continue;
        const [x,y]=best;
        el.setAttribute("x",x);el.setAttribute("y",y);el.style.display="";
        occupied.push([x,y,half]);
      }
    }
    labelBattalions(occupied,pins) {
      if(!this.battalionLabels)return;
      const visible=this.overlayState.battalions && this.k>=33;
      this.battalionText.style.display=visible?"":"none";
      if(!visible)return;
      for(const {point,label} of this.battalionLabels) {
        const [x,y]=this.screen(...point),w=13;
        const clear=x>20&&x<this.width-20&&y>18&&y<this.height-22
          &&!(x>this.width-70&&y>this.height-160)
          &&!occupied.some(([ax,ay,aw])=>Math.abs(x-ax)<w+aw+5&&Math.abs(y-ay)<19)
          &&!pins.some(pin=>Math.abs(pin.x-x)<w+7&&Math.abs(pin.y-y)<14);
        label.style.display=clear?"":"none";
        if(clear){label.setAttribute("x",x);label.setAttribute("y",y);occupied.push([x,y,w]);}
      }
    }
    setOverlays(layers={}) {
      if("boxes" in layers && layers.boxes!==this.overlayState.boxes)this.boxIndex=pointIndex(layers.boxes);
      this.overlayState={...this.overlayState,...layers};
      if(this.overlayState.battalions && !this.battalionLayer.childElementCount) {
        this.battalionLabels=[];
        for(const feature of window.BATTALION_AREAS?.features || []) {
          const region=compile(feature);
          if(feature.properties.labelPoint)this.battalionLabels.push({
            point:projection(...feature.properties.labelPoint),
            label:scopeButton(caption(this.battalionText,"fm-battalion-number","B"+feature.properties.number),"battalion",feature.properties.number)
          });
          if(region)svgElement("path",{d:region.d,class:"fm-battalion","data-number":feature.properties.number,"vector-effect":"non-scaling-stroke"},this.battalionLayer);
        }
      }
      this.battalionLayer.style.display=this.overlayState.battalions?"":"none";
      this.render();
    }
    locate(record) {
      if(record?.lat==null || record?.lon==null || !Number.isFinite(+record.lat+ +record.lon))return;
      [this.cx,this.cy]=projection(record.lon,record.lat);
      if(record.id||record.kind||record.label||record.name)this.overlayState.target=record;
      this.k=clamp(Math.max(this.k,Math.min(this.width,this.height)/1.4),this.minK,this.maxK);
      this.render();
    }
    setViewZoom(preset) {
      if(!this.width || !this.height)return;
      if(preset==="city") {
        const [left,top,right,bottom]=this.cityBounds;
        this.cx=(left+right)/2;this.cy=(top+bottom)/2;
        this.k=clamp(this.fitScale(this.cityBounds),this.minK,this.maxK);
      } else if(preset==="borough" && this.boroughs.has(this.options.borough)) {
        const bounds=this.boroughs.get(this.options.borough).bounds;
        this.cx=(bounds[0]+bounds[2])/2;this.cy=(bounds[1]+bounds[3])/2;
        this.k=clamp(this.fitScale(bounds),this.minK,this.maxK);
      } else {
        const span={borough:12,neighborhood:3.5,street:.7}[preset];
        if(!span)return;
        this.k=clamp(Math.min(this.width,this.height)/span,this.minK,this.maxK);
      }
      this.render();
    }
    labelHouses(pins,occupied) {
      if(this.k<26)return;
      // Reserve space for nearby symbols before placing labels on either side.
      for(const {x,y,r,node,selected} of pins) {
        if(this.k<42 && !selected && pins.length>70)continue;
        const text=node.tag.textContent;
        const half=text.length*3.1+3;
        const positions=[[r+half+4,-3],[-r-half-4,-3],[0,-r-11],[0,r+11]];
        for(const [dx,dy] of positions) {
          const cx=x+dx,cy=y+dy;
          if(cx-half<5||cx+half>this.width-5||cy<12||cy>this.height-28)continue;
          if(cx>this.width-half-65 && cy>this.height-160)continue;
          if(occupied.some(([u,v,w])=>Math.abs(u-cx)<w+half+6&&Math.abs(v-cy)<17))continue;
          if(pins.some(p=>Math.abs(p.x-cx)<half+4&&Math.abs(p.y-cy)<10))continue;
          node.tag.setAttribute("x",dx);
          node.tag.setAttribute("y",dy);
          node.tag.style.display="";
          occupied.push([cx,cy,half]);
          break;
        }
      }
    }
    drawOverlayPoints(pins,occupied) {
      const layers=this.overlayState;
      if(!layers)return;
      const [left,top]=this.world(-16,-16),[right,bottom]=this.world(this.width+16,this.height+16);
      const points=[];
      const target=layers.target;
      if(this.k>=92 && this.boxIndex.size) {
        for(const hit of pointsInView(this.boxIndex,left,top,right,bottom))points.push({...hit,kind:"box"});
      }
      for(const record of layers.history||[]) {
        const point=projection(record.lon,record.lat);
        if(point[0]>=left && point[0]<=right && point[1]>=top && point[1]<=bottom)points.push({record,point,kind:record.kind});
      }
      if(target && target.lon!=null && target.lat!=null)points.push({record:target,point:projection(target.lon,target.lat),kind:target.kind||"place",selected:true});
      const seen=new Set();
      for(const {record,point,kind,selected} of points) {
        if(!selected && target && record.id===target.id && record.lat===target.lat && record.lon===target.lon)continue;
        const key=[kind,record.id||record.name||record.label,record.lon,record.lat,!!selected].join("|");
        seen.add(key);
        let node=this.overlayNodes.get(key);
        if(!node) {
          const group=svgElement("g",{class:"fm-overlay"+(selected?" fm-overlay-selected":""),"data-overlay":key,"data-kind":kind,role:"button",tabindex:selected?0:-1,"aria-label":record.name||record.label||"Map location"},selected?this.highlightLayer:this.overlayLayer);
          const stem=svgElement("path",{class:"fm-overlay-stem"},group);
          svgElement("circle",{r:selected?14:8,fill:"transparent"},group);
          if(selected)svgElement("circle",{class:"fm-target-halo",r:11},group);
          const small=kind==="box",shape=svgElement("g",{class:"fm-overlay-symbol"},group);
          if(kind==="landmark")svgElement("path",{d:"M0 -7L2 -2.1L7 -2L3 1.3L4.2 6L0 3.5L-4.2 6L-3 1.3L-7 -2L-2 -2.1Z"},shape);
          else if(kind==="former")svgElement("path",{d:"M-6 0L0 -6L6 0V6H-6Z"},shape);
          else if(kind==="airport")svgElement("path",{d:"M-1 -6H1L2 -1L6 2V3L1 2V5L3 6V7L0 6L-3 7V6L-1 5V2L-6 3V2L-2 -1Z"},shape);
          else if(kind==="volunteer")svgElement("path",{d:"M0 -6L6 -4V0Q6 4 0 7Q-6 4 -6 0V-4Z"},shape);
          else if(kind==="facility")svgElement("rect",{x:-5,y:-5,width:10,height:10,rx:2},shape);
          else if(small && record.type==="BARS")svgElement("circle",{class:"fm-bars",r:3.6},shape);
          else if(small)svgElement("rect",{x:-3.5,y:-3.5,width:7,height:7,rx:1},shape);
          else svgElement("circle",{r:5},shape);
          const label=record.name||record.label||"Map location";
          const tip=svgElement("title",{},group);tip.textContent=label;
          const tag=small?caption(group,"fm-box-number",record.number):null;
          if(tag){tag.setAttribute("x","0");tag.setAttribute("y","-9");}
          node={record,p:point,label,group,stem,tag};
          this.overlayNodes.set(key,node);
        }
        const [baseX,y]=this.screen(...point);
        const collides=kind!=="box" && !selected && pins.some(p=>Math.abs(p.x-baseX)<9 && Math.abs(p.y-y)<9);
        const x=baseX+(collides?14:0);
        node.stem.setAttribute("d",collides?"M-14 0H0":"");
        node.group.setAttribute("transform","translate("+x.toFixed(1)+" "+y.toFixed(1)+")");
        if(node.tag) {
          const showNumber=this.k>=300 && x>16 && x<this.width-16 && y>23 && y<this.height-20
            && !occupied.some(([u,v,w])=>Math.abs(u-x)<w+15 && Math.abs(v-y+9)<16)
            && !pins.some(pin=>Math.abs(pin.x-x)<23 && Math.abs(pin.y-y+9)<14);
          node.tag.style.display=showNumber?"":"none";
          if(showNumber)occupied.push([x,y-9,14]);
        }
        if(kind!=="box"||selected)occupied.push([x,y,selected?12:6]);
      }
      for(const [key,node] of this.overlayNodes)if(!seen.has(key)){node.group.remove();this.overlayNodes.delete(key);}
    }
    positionDivisionLabels(occupied,pins) {
      const selected=String(this.options.division||"");
      const near=selected ? [...this.divisionLabels].sort((a,b)=>Number(b.number===selected)-Number(a.number===selected)) : this.divisionLabels;
      const used=new Map();
      const offsets=[[0,0],[0,-7],[0,7],[-8,0],[8,0],[-7,-7],[7,-7],[-7,7],[7,7],[0,-14],[0,14],[-14,0],[14,0]];
      for(const label of near) {
        const {group,number,point,half,pieces}=label;
        group.style.display="none";
        const [ax,ay]=this.screen(...point),shown=used.get(number)||[];
        let best=null,minOverlap=Infinity;
        for(const [dx,dy] of offsets) {
          const x=ax+dx,y=ay+dy;
          if(x<half+3 || x>this.width-half-3 || y<11 || y>this.height-12)continue;
          if(x>this.width-62-half && y>this.height-159 || x<90 && y>this.height-32)continue;
          if(shown.length && this.k<35 || shown.some(([px,py])=>Math.hypot(x-px,y-py)<110))continue;
          if(occupied.some(([ox,oy,oh])=>Math.abs(x-ox)<half+oh+3 && Math.abs(y-oy)<19))continue;
          if((dx||dy) && !inFootprints(pieces,...this.world(x,y)))continue;
          let overlap=0;
          for(const pin of pins) {
            if(Math.abs(x-pin.x)>half+3 || Math.abs(y-pin.y)>11)continue;
            if(pin.selected){overlap=Infinity;break;}
            overlap++;
          }
          if(overlap<minOverlap){minOverlap=overlap;best=[x,y];}
          if(overlap===0)break;
        }
        if(!best)continue;
        const [x,y]=best;
        group.style.display="";group.classList.toggle("fm-division-label-selected",number===selected);
        group.setAttribute("transform","translate("+x.toFixed(2)+" "+y.toFixed(2)+")");
        occupied.push([x,y,half]);shown.push(best);used.set(number,shown);
      }
    }
    hookEvents() {
      const svg=this.svg;
      const hit=e=>{
        const label=e.target.closest?.("[data-scope]");
        if(label)return {scope:label.dataset.scope,value:label.dataset.scopeValue};
        return this.overlayNodes.get(e.target.closest?.(".fm-overlay")?.dataset.overlay)
        || this.nodes?.get(e.target.closest?.(".fm-house")?.dataset.id);
      };
      const select=node=>{
        if(node?.scope)this.el.dispatchEvent(new CustomEvent("atlas:mapScope",{bubbles:true,detail:{kind:node.scope,value:node.value}}));
        else if(node?.record)this.overlayState.onSelect?.(node.record);
        else if(node?.house)this.onSelect?.(node.house.id);
      };
      const show=node=>{
        if(!node?.p||this.pointers.size)return;
        this.tip.textContent=node.label;this.tip.hidden=false;
        const [x,y]=this.screen(...node.p),w=this.tip.offsetWidth,h=this.tip.offsetHeight;
        this.tip.style.left=clamp(x-w/2,4,Math.max(4,this.width-w-4))+"px";
        this.tip.style.top=clamp(y-h-10,4,Math.max(4,this.height-h-4))+"px";
      };
      svg.addEventListener("pointerover",e=>{if(e.pointerType!=="touch")show(hit(e));});
      svg.addEventListener("pointerout",e=>{if(!e.relatedTarget || !e.target.closest?.(".fm-house,.fm-overlay")?.contains(e.relatedTarget))this.tip.hidden=true;});
      svg.addEventListener("focusin",e=>show(hit(e)));svg.addEventListener("focusout",()=>{this.tip.hidden=true;});
      const startGesture=()=>{
        const points=[...this.pointers.values()];
        if(!points.length) {this.gesture=null;return;}
        const [a,b]=points;
        const mid=b?[(a[0]+b[0])/2,(a[1]+b[1])/2]:a;
        this.gesture={mid,world:this.world(...mid),k:this.k,dist:b?Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1])):1};
      };
      svg.addEventListener("pointerdown",e=>{
        if(e.button!==0||!this.k)return;
        const p=this.localPoint(e);
        if(!this.pointers.size) {
          this.suppressClick=false;this.downNode=hit(e);this.downPoint=p;
        } else this.suppressClick=true;
        this.tip.hidden=true;this.pointers.set(e.pointerId,p);svg.setPointerCapture(e.pointerId);startGesture();
      });
      svg.addEventListener("pointermove",e=>{
        if(!this.pointers.has(e.pointerId)||!this.gesture)return;
        const p=this.localPoint(e);
        if(Math.hypot(p[0]-this.downPoint[0],p[1]-this.downPoint[1])>3)this.suppressClick=true;
        this.pointers.set(e.pointerId,p);
        if(!this.suppressClick)return;
        svg.classList.add("fm-dragging");
        const [a,b]=[...this.pointers.values()], gesture=this.gesture;
        const mid=b?[(a[0]+b[0])/2,(a[1]+b[1])/2]:a;
        this.k=b?clamp(gesture.k*Math.hypot(a[0]-b[0],a[1]-b[1])/gesture.dist,this.minK,this.maxK):gesture.k;
        this.cx=gesture.world[0]-(mid[0]-this.width/2)/this.k;this.cy=gesture.world[1]-(mid[1]-this.height/2)/this.k;this.render();
      });
      const finish=e=>{
        if(!this.pointers.has(e.pointerId))return;
        this.pointers.delete(e.pointerId);
        if(svg.hasPointerCapture(e.pointerId))svg.releasePointerCapture(e.pointerId);
        if(!this.pointers.size) {
          svg.classList.remove("fm-dragging");
          if(e.type==="pointerup"&&!this.suppressClick)select(this.downNode);
          this.downNode=null;
        }
        startGesture();
      };
      svg.addEventListener("pointerup",finish);svg.addEventListener("pointercancel",finish);svg.addEventListener("lostpointercapture",finish);
      svg.addEventListener("click",e=>{if(e.detail===0)select(hit(e));});
      svg.addEventListener("wheel",e=>{
        if(!this.k)return;
        e.preventDefault();this.zoom(Math.exp(-clamp(e.deltaY,-100,100)*.006),...this.localPoint(e));
      },{passive:false});
      svg.addEventListener("keydown",e=>{
        const node=hit(e);let used=true;
        if((e.key==="Enter"||e.key===" ")&&node) select(node);
        else if(e.key==="+"||e.key==="=")this.zoom(1.5);
        else if(e.key==="-")this.zoom(1/1.5);
        else if(e.key==="Home")this.reset();
        else if(e.key==="Escape") {this.tip.hidden=true;svg.focus();}
        else if(["ArrowUp","ArrowDown","ArrowRight","ArrowLeft"].includes(e.key)) {
          const dx=e.key==="ArrowRight"?1:e.key==="ArrowLeft"?-1:0,dy=e.key==="ArrowDown"?1:e.key==="ArrowUp"?-1:0;
          if(node?.p) {
            let nearest=null,score=Infinity;
            for(const candidate of this.nodes.values()){
              const x=candidate.p[0]-node.p[0],y=candidate.p[1]-node.p[1],ahead=x*dx+y*dy;
              if(ahead<=0)continue;
              const deviation=Math.abs(x*dy-y*dx),cost=ahead+deviation*2.5;
              if(cost<score){score=cost;nearest=candidate;}
            }
            if(nearest) {
              if(nearest.group.style.display==="none"){this.cx=nearest.p[0];this.cy=nearest.p[1];this.render();}
              node.group.setAttribute("tabindex",-1);nearest.group.setAttribute("tabindex",0);nearest.group.focus({preventScroll:true});
            }
          } else {this.cx+=dx*55/this.k;this.cy+=dy*55/this.k;this.render();}
        } else used=false;
        if(used)e.preventDefault();
      });
    }
  }
  window.FireMap=new AtlasMap();
})();
