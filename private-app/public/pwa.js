(()=>{
 // Keep installed apps working; installation is available through the browser menu.
 if('serviceWorker' in navigator&&isSecureContext)navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}).catch(()=>{});
})();
