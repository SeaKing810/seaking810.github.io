// NYC Planning GeoSearch uses the city's Property Address Directory.
// https://geosearch.planninglabs.nyc/docs/
(() => {
  "use strict";
  const boroughs = ["Bronx", "Brooklyn", "Manhattan", "Queens", "Staten Island"];
  const cache = new Map();

  function normalize(text) {
    const endings = { ave: "avenue", blvd: "boulevard", dr: "drive", ln: "lane", pl: "place", rd: "road", st: "street" };
    return String(text || "").toLowerCase().replace(/[.,]/g, " ").replace(/\b(ave|blvd|dr|ln|pl|rd|st)\b/g, word => endings[word]).replace(/\s+/g, " ").trim();
  }

  function atQuarters(query, borough) {
    const needle = normalize(query);
    return (window.ATLAS?.houses || []).filter(h => (!borough || borough === h.borough) &&
      normalize(h.address + " " + h.borough + " " + (h.zip || "")).includes(needle))
      .slice(0, 8).map(h => ({
        id: "addr-" + h.id, name: h.address, label: h.address + ", " + h.borough,
        borough: h.borough, lat: h.lat, lon: h.lon, kind: "address"
      }));
  }

  async function search(query, borough, signal) {
    const text = String(query || "").trim().slice(0, 160);
    if (text.length < 3 || signal?.aborted) return [];
    const area = boroughs.includes(borough) ? borough : "";
    const key = area + "|" + normalize(text);
    if (cache.has(key)) return cache.get(key);
    const local = atQuarters(text, area);
    const controller = new AbortController();
    const cancel = () => controller.abort();
    const timeout = setTimeout(cancel, 5500);
    signal?.addEventListener("abort", cancel, {once:true});
    try {
      const terms = area && !text.toLowerCase().includes(area.toLowerCase()) ? text + ", " + area : text;
      const params = new URLSearchParams({text: terms, size:"12"});
      const response = await fetch("https://geosearch.planninglabs.nyc/v2/search?" + params, {signal:controller.signal, credentials:"omit", referrerPolicy:"no-referrer"});
      if (!response.ok) return local;
      const payload = await response.json();
      const results = [], seen = new Set();
      const houseNumber = /^\s*(\d+(?:-\d+)?[a-z]?)\s/i.exec(text)?.[1]?.toUpperCase();
      for (const {geometry, properties:p} of payload.features || []) {
        if (!p?.name || !p.borough || !boroughs.includes(p.borough) || (area && area !== p.borough)) continue;
        if (houseNumber && p.housenumber && houseNumber !== String(p.housenumber).toUpperCase()) continue;
        const [lon, lat] = geometry?.coordinates || [];
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 40.46 || lat > 40.93 || lon < -74.27 || lon > -73.69) continue;
        const label = p.name + ", " + p.borough;
        if (seen.has(label)) continue;
        seen.add(label);
        results.push({id: "addr-" + (p.gid || p.id || label), name:p.name, label, borough:p.borough, lat, lon, kind:"address"});
        if (results.length === 8) break;
      }
      if (!results.length) return local;
      if (cache.size >= 60) cache.delete(cache.keys().next().value);
      cache.set(key, results);
      return results;
    } catch {
      return signal?.aborted ? [] : local;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", cancel);
    }
  }

  window.AtlasAddress = {search, attribution: {name:"NYC Planning GeoSearch", url:"https://geosearch.planninglabs.nyc/docs/"}};
})();
