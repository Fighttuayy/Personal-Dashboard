(()=>{
 const background=document.querySelector('.workspace-background');if(!background)return;
 const display=document.getElementById('displayView');
 const relocate=()=>{const target=document.fullscreenElement||document.body;if(background.parentNode!==target)target.prepend(background);};
 document.addEventListener('fullscreenchange',relocate);
 if(display)new MutationObserver(()=>{if(document.fullscreenElement===display)relocate();}).observe(display,{childList:true});
})();
