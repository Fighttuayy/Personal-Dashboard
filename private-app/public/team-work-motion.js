// Explicit panel motion for team work; native dialogs still own focus and access.
function teamWorkMotion(dialog){
 let animation=null,closing=false;
 const reduced=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 function clear(){if(animation){animation.onfinish=null;animation.cancel();animation=null;}closing=false;dialog.classList.remove('is-work-closing');}
 function open(){clear();dialog.dataset.workMotion='';if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
  if(reduced()||typeof dialog.animate!=='function')return;
  animation=dialog.animate([{opacity:0,transform:'translate3d(0,8px,0)'},{opacity:1,transform:'translate3d(0,0,0)'}],{duration:240,easing:'cubic-bezier(.16,1,.3,1)',fill:'both'});
  const current=animation;current.onfinish=()=>{if(animation===current){current.cancel();animation=null;}};
 }
 function close(){if(!dialog.open||closing)return;if(reduced()||typeof dialog.animate!=='function'){clear();dialog.close();return;}
  const style=getComputedStyle(dialog),start={opacity:style.opacity,transform:style.transform};clear();closing=true;dialog.classList.add('is-work-closing');
  animation=dialog.animate([start,{opacity:0,transform:'translate3d(0,4px,0)'}],{duration:150,easing:'cubic-bezier(.4,0,1,1)',fill:'both'});
  const current=animation;current.onfinish=()=>{if(animation!==current)return;dialog.close();clear();};
 }
 dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
 dialog.addEventListener('close',()=>{if(!dialog.open)clear();});
 return {open,close};
}
