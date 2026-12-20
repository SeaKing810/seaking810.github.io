/* A complete, versioned snapshot keeps bundled reference data consistent offline. */
if(location.hostname!=="127.0.0.1" && location.hostname!=="localhost" && "serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load",()=>{
    navigator.serviceWorker.register("./sw.js", {updateViaCache:"none"}).catch(()=>{});
  });
}
