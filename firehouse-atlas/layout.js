"use strict";

(() => {
  const get = id => document.getElementById(id);
  const shell = get("atlasShell");
  const indexButton = get("toggleIndex");
  const filterButton = get("filterButton");
  const filterOptions = get("filterOptions");
  const borough = get("borough");
  const search = get("search");
  const mobile = window.matchMedia("(max-width:800px)");
  const tools = Array.from(document.querySelectorAll("[data-tool]"));
  const boroughButtons = Array.from(document.querySelectorAll("[data-borough]"));
  let openTool = null;

  function setIndex(open) {
    shell.classList.toggle("index-closed", !open);
    indexButton.setAttribute("aria-expanded", String(open));
  }

  function closeTool() {
    if (!openTool) return;
    get(openTool.dataset.tool).hidden = true;
    openTool.setAttribute("aria-expanded", "false");
    openTool = null;
  }

  function updateScope() {
    const selected = borough.value;
    boroughButtons.forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.borough === selected));
    });
    get("mapHeading").textContent = (selected || "Citywide") + " map";
    const count = Array.from(filterOptions.querySelectorAll("select")).filter(select => select.value).length;
    const badge = get("filterCount");
    badge.hidden = !count;
    badge.textContent = count ? String(count) : "";
  }

  function showFilters(open) {
    filterOptions.hidden = !open;
    filterButton.setAttribute("aria-expanded", String(open));
  }

  indexButton.addEventListener("click", () => {
    const open = mobile.matches || shell.classList.contains("index-closed");
    setIndex(open);
    closeTool();
    if (open && mobile.matches) get("sidePanel").scrollIntoView({block:"start"});
    if (open && !mobile.matches) search.focus({preventScroll:true});
  });

  tools.forEach(button => {
    button.addEventListener("click", () => {
      const wasOpen = openTool === button;
      closeTool();
      if (wasOpen) return;
      const menu = get(button.dataset.tool);
      menu.hidden = false;
      button.setAttribute("aria-expanded", "true");
      openTool = button;
    });
  });

  document.addEventListener("click", event => {
    if (openTool && !openTool.contains(event.target) && !get(openTool.dataset.tool).contains(event.target)) closeTool();
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    if (openTool) {
      openTool.focus();
      closeTool();
    } else if (!filterOptions.hidden && filterOptions.contains(document.activeElement)) {
      showFilters(false);
      filterButton.focus();
    }
  });

  get("zoomMenu").addEventListener("click", event => {
    const button = event.target.closest("[data-scale]");
    if (!button) return;
    window.FireMap.setViewZoom(button.dataset.scale);
    openTool?.focus({preventScroll:true});
    closeTool();
  });
  filterButton.addEventListener("click", () => showFilters(filterOptions.hidden));
  filterOptions.addEventListener("change", updateScope);
  get("clearFilters").addEventListener("click", () => {
    updateScope();
    showFilters(false);
  });
  boroughButtons.forEach(button => {
    button.addEventListener("click", () => {
      window.AtlasApp?.resetFilters();
      borough.value = button.dataset.borough;
      borough.dispatchEvent(new Event("change", {bubbles:true}));
      window.FireMap.reset();
      updateScope();
      closeTool();
    });
  });

  function showSelection() {
    setIndex(true);
    showFilters(false);
    closeTool();
  }
  window.addEventListener("atlas:selection", showSelection);
  search.addEventListener("input", () => setIndex(true));
  updateScope();
})();
