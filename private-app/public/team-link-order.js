(function(root){
 function reorder(items,id,index,expected){
  const ids=items.map(i=>i.id);
  if(new Set(ids).size!==ids.length||!ids.includes(id)||!Number.isInteger(index))throw Error('Invalid link order.');
  if(expected&&(expected.length!==ids.length||expected.some((value,i)=>value!==ids[i])))throw Error('Links changed while you were moving them. Try again.');
  const result=items.filter(i=>i.id!==id);result.splice(Math.max(0,Math.min(index,result.length)),0,items.find(i=>i.id===id));return result;
 }
 function dropIndex(rects,center){return rects.filter(r=>center>r.top+r.height/2).length;}
 root.teamLinkOrder={reorder,dropIndex};
})(globalThis);
if(typeof document!=='undefined')(()=>{
 const dialog=teamWorkDialog,api=teamLinkOrder;
 const previousCard=teamWorkLinkCard;
 teamWorkLinkCard=function(link,edit){return previousCard(link,edit).replace('<div class="team-job-link">','<div class="team-job-link" data-work-link="'+esc(link.id)+'">'+(edit?'<button type="button" class="team-link-grip" data-link-grip="'+esc(link.id)+'" aria-label="Move link: '+esc(link.title)+'" title="Drag to reorder. Arrow keys move; Home / End jump."><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h.01M16 5h.01M8 12h.01M16 12h.01M8 19h.01M16 19h.01"/></svg></button>':''));};
 let drag=null,frame=null,animations=[],ignoreClick=false;
 const rows=()=>Array.from(dialog.querySelectorAll('[data-work-link]'));
 const handle=id=>Array.from(dialog.querySelectorAll('[data-link-grip]')).find(el=>el.dataset.linkGrip===id);
 const context=()=>{const {team,task}=teamWorkRecord();return {team,task,key:team?.id+'/'+task?.id};};
 const announce=text=>{let status=dialog.querySelector('#teamLinkOrderStatus');if(!status){status=document.createElement('p');status.id='teamLinkOrderStatus';status.className='team-link-order-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');const section=dialog.querySelector('[data-work-link]')?.closest('section');section?.append(status);}if(status)status.textContent=text;};
 const cancelAnimations=()=>{animations.forEach(a=>a.cancel());animations=[];};
 function clear(){
  const old=drag;drag=null;if(frame!==null){cancelAnimationFrame(frame);frame=null;}
  dialog.classList.remove('team-links-dragging');for(const row of rows()){row.classList.remove('is-link-dragging','link-drop-before','link-drop-after');row.style.removeProperty('transform');}
  if(old?.grip.hasPointerCapture?.(old.pointerId))old.grip.releasePointerCapture(old.pointerId);
  return old;
 }
 function valid(d){const value=context();return dialog.open&&d.row.isConnected&&value.key===d.key&&teamWorkCanEdit(value.team?.id)&&JSON.stringify(value.task?.links.map(i=>i.id))===JSON.stringify(d.ids);}
 function commit(d,index,positions){
  const current=context();if(current.key!==d.key||!teamWorkCanEdit(current.team?.id))return false;
  const before=positions||new Map(rows().map(r=>[r.dataset.workLink,r.getBoundingClientRect().top]));
  const saved=saveTeamWorkMutation(task=>{task.links=api.reorder(task.links,d.id,index,d.ids);});
  if(saved){
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches)for(const row of rows()){const box=row.getBoundingClientRect(),raw=(before.get(row.dataset.workLink)??box.top)-box.top,delta=Math.max(-box.height-12,Math.min(box.height+12,raw));if(Math.abs(delta)>1&&row.animate)animations.push(row.animate([{transform:'translateY('+delta+'px)'},{transform:'none'}],{duration:190,easing:'cubic-bezier(.2,.8,.2,1)'}));}
   handle(d.id)?.focus({preventScroll:true});announce('Link moved to position '+(index+1)+' of '+d.ids.length+'. Saving with the team.');
  }
  return saved;
 }
 function position(){
  const d=drag;if(!d||!d.moved)return;if(!valid(d)){clear();announce('Links changed. Move cancelled; try again.');return;}
  const delta=d.y-d.startY+dialog.scrollTop-d.scrollTop;d.row.style.transform='translateY('+delta+'px)';
  const others=rows().filter(r=>r!==d.row);d.index=api.dropIndex(others.map(r=>r.getBoundingClientRect()),d.top+d.height/2+d.y-d.startY);
  for(const row of others)row.classList.remove('link-drop-before','link-drop-after');
  if(others[d.index])others[d.index].classList.add('link-drop-before');else others.at(-1)?.classList.add('link-drop-after');
 }
 function scrollFrame(){
  frame=null;if(!drag?.moved)return;
  const box=dialog.getBoundingClientRect(),d=drag,edge=58;
  const step=d.y<box.top+edge?-Math.min(14,(box.top+edge-d.y)/3):d.y>box.bottom-edge?Math.min(14,(d.y-box.bottom+edge)/3):0;
  if(step){dialog.scrollTop+=step;position();}
  if(drag?.moved)frame=requestAnimationFrame(scrollFrame);
 }
 dialog.addEventListener('pointerdown',event=>{
  const grip=event.target.closest('[data-link-grip]');if(!grip||event.button!==0||event.isPrimary===false)return;
  const {team,task,key}=context();if(!task||!teamWorkCanEdit(team.id)||task.links.length<2)return;
  clear();cancelAnimations();const row=grip.closest('[data-work-link]'),box=row.getBoundingClientRect();
  drag={grip,row,pointerId:event.pointerId,id:grip.dataset.linkGrip,ids:task.links.map(i=>i.id),key,startY:event.clientY,y:event.clientY,scrollTop:dialog.scrollTop,top:box.top,height:box.height,index:task.links.findIndex(i=>i.id===grip.dataset.linkGrip),moved:false};
  event.preventDefault();grip.focus({preventScroll:true});grip.setPointerCapture(event.pointerId);
 });
 dialog.addEventListener('pointermove',event=>{
  const d=drag;if(!d||d.pointerId!==event.pointerId)return;d.y=event.clientY;
  if(!d.moved&&Math.abs(d.y-d.startY)<5)return;
  if(!d.moved){d.moved=true;dialog.classList.add('team-links-dragging');d.row.classList.add('is-link-dragging');announce('Moving link. Release to place; Escape cancels.');frame=requestAnimationFrame(scrollFrame);}
  event.preventDefault();position();
 },{passive:false});
 dialog.addEventListener('pointerup',event=>{if(!drag||event.pointerId!==drag.pointerId)return;const okay=valid(drag),positions=new Map(rows().map(r=>[r.dataset.workLink,r.getBoundingClientRect().top])),d=clear();if(!d.moved)return;ignoreClick=true;setTimeout(()=>{ignoreClick=false;},0);event.preventDefault();if(!okay){announce('Move cancelled because the links changed.');return;}if(d.ids.indexOf(d.id)!==d.index)commit(d,d.index,positions);else announce('Link order unchanged.');});
 for(const type of ['pointercancel','lostpointercapture'])dialog.addEventListener(type,event=>{if(drag?.pointerId===event.pointerId){clear();announce('Move cancelled.');}});
 dialog.addEventListener('click',event=>{if(ignoreClick&&event.target.closest('[data-work-link]')){event.preventDefault();event.stopImmediatePropagation();}},{capture:true});
 dialog.addEventListener('keydown',event=>{
  if(drag&&event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();clear();announce('Move cancelled.');return;}
  const grip=event.target.closest('[data-link-grip]');if(!grip||!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
  event.preventDefault();const {team,task,key}=context();if(!task||!teamWorkCanEdit(team.id))return;
  const ids=task.links.map(i=>i.id),id=grip.dataset.linkGrip,from=ids.indexOf(id),to=Math.max(0,Math.min(ids.length-1,event.key==='Home'?0:event.key==='End'?ids.length-1:from+(event.key==='ArrowUp'?-1:1)));
  cancelAnimations();if(to!==from)commit({id,ids,key},to);else announce('Already at the '+(to===0?'first':'last')+' position.');
 },{capture:true});
 dialog.addEventListener('close',()=>{clear();cancelAnimations();});
 window.addEventListener('blur',()=>{if(drag){clear();announce('Move cancelled.');}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&drag)clear();});
 new MutationObserver(()=>{if(drag&&!valid(drag)){clear();announce('Links changed. Move cancelled; try again.');}}).observe(dialog,{childList:true,subtree:true});
})();
