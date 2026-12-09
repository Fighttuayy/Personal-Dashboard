// Explicit panel motion for team work; native dialogs still own focus and access.
function teamWorkMotion(dialog){
 let animation=null,closing=false,origin={x:0,y:16};
 const reduced=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 function clear(){if(animation){animation.onfinish=null;animation.cancel();animation=null;}closing=false;dialog.classList.remove('is-work-closing');}
 function open(source){clear();dialog.dataset.workMotion='';if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
  const bounds=dialog.getBoundingClientRect(),from=source?.getBoundingClientRect();origin=from?{x:Math.max(-48,Math.min(48,from.left+from.width/2-bounds.left-bounds.width/2)),y:Math.max(-64,Math.min(64,from.top+from.height/2-bounds.top-bounds.height/2))}:{x:0,y:20};
  if(reduced()||typeof dialog.animate!=='function')return;
  animation=dialog.animate([{opacity:0,transform:'translate3d('+origin.x+'px,'+origin.y+'px,0) scale(.94)'},{opacity:1,transform:'translate3d(0,0,0) scale(1)'}],{duration:360,easing:'cubic-bezier(.16,1,.3,1)',fill:'both'});
  const current=animation;current.onfinish=()=>{if(animation===current){current.cancel();animation=null;}};
 }
 function close(){if(!dialog.open||closing)return;if(reduced()||typeof dialog.animate!=='function'){clear();dialog.close();return;}
  const style=getComputedStyle(dialog),start={opacity:style.opacity,transform:style.transform};clear();closing=true;dialog.classList.add('is-work-closing');
  animation=dialog.animate([start,{opacity:0,transform:'translate3d('+origin.x*.35+'px,'+origin.y*.35+'px,0) scale(.97)'}],{duration:180,easing:'cubic-bezier(.4,0,1,1)',fill:'both'});
  const current=animation;current.onfinish=()=>{if(animation!==current)return;dialog.close();clear();};
 }
 dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
 dialog.addEventListener('close',()=>{if(!dialog.open)clear();});
 return {open,close};
}
