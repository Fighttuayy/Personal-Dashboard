(()=>{
 const isTeamOwner=id=>cloud.base.teams.find(t=>t.id===id)?.role==='owner'||(!cloud.base.teams.some(t=>t.id===id)&&cloud.base.isOwner);
 const policy=task=>task?.access||{mode:'team',memberIds:[]};
 const scopeLabel=(task,owner)=>policy(task).mode==='team'?'Everyone in this team':owner?(policy(task).memberIds.length?'Assigned · '+policy(task).memberIds.length+' '+(policy(task).memberIds.length===1?'member':'members'):'Only you'):'Assigned to you';
 const people='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6m2 5a5 5 0 0 1 3 4v2"/></svg>';
 const dialog=document.createElement('dialog');dialog.id='workAccessDialog';document.body.append(dialog);
 let selection=null,loadGeneration=0;
 async function openAccess(){
  const {team,task}=teamWorkRecord();if(!task||!isTeamOwner(team.id))return;
  const generation=++loadGeneration;selection={teamId:team.id,taskId:task.id,original:JSON.stringify(policy(task))};
  dialog.innerHTML='<form id="workAccessForm"><div class="modal-head"><div><h2>Who can access?</h2><p class="work-access-title">'+esc(task.title)+'</p></div><button type="button" class="icon-button" data-access-close aria-label="Close work access"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div><p class="form-note">Access includes this work’s links, notes, checklist, milestones and PDFs. You always have access.</p><div class="work-access-modes"><label><input type="radio" name="workAccessMode" value="selected" '+(policy(task).mode==='selected'?'checked':'')+'><span>Selected members<small>Only you and the people you choose.</small></span></label><label><input type="radio" name="workAccessMode" value="team" '+(policy(task).mode==='team'?'checked':'')+'><span>Everyone in this team<small>Includes members who join later.</small></span></label></div><fieldset id="workAccessMembers"><legend>Assign members</legend><p>Loading team members…</p></fieldset><p class="form-note">Their team role still controls editing: Editor can edit; Viewer can only view. Team-wide resources remain shared with the team.</p><p id="workAccessError" class="form-note" role="alert"></p><div class="work-access-footer"><button type="button" class="team-secondary" data-access-close>Cancel</button><button type="submit" class="primary" id="saveWorkAccess" disabled>Save access</button></div></form>';
  dialog.showModal();
  const refresh=()=>{$('workAccessMembers').disabled=dialog.querySelector('input[name=workAccessMode]:checked').value!=='selected';};
  dialog.querySelectorAll('input[name=workAccessMode]').forEach(el=>el.onchange=refresh);
  try{
   const result=await cloudRequest('/api/teams/'+encodeURIComponent(team.id)+'/members');if(!dialog.open||generation!==loadGeneration)return;
   if(result.role!=='owner')throw Error('Only the team owner can assign work.');
   const members=result.members.filter(m=>m.role!=='owner');
   $('workAccessMembers').innerHTML='<legend>Assign members</legend>'+members.map(m=>'<label class="work-access-member"><input type="checkbox" name="workAccessMember" value="'+esc(m.user_id)+'" '+(policy(task).memberIds.includes(m.user_id)?'checked':'')+'><span><strong>'+esc(m.name||m.email||'Team member')+'</strong><small>'+esc(m.email||'')+'</small></span><span class="work-access-role">'+(m.role==='editor'?'Editor':'Viewer')+'</span></label>').join('')+(!members.length?'<p>No members yet. Invite people to the team first. Selected members with nobody checked means only you.</p>':'');
   refresh();$('saveWorkAccess').disabled=false;
  }catch(error){if(dialog.open&&generation===loadGeneration)$('workAccessError').textContent=error.message;}
 }
 dialog.addEventListener('click',e=>{if(e.target.closest('[data-access-close]'))dialog.close();});
 dialog.addEventListener('close',()=>{loadGeneration++;selection=null;});
 dialog.addEventListener('submit',e=>{
  e.preventDefault();const {team,task}=teamWorkRecord();if(!selection||!task||team.id!==selection.teamId||task.id!==selection.taskId||!isTeamOwner(team.id))return;
  if(JSON.stringify(policy(task))!==selection.original){$('workAccessError').textContent='Work access changed on another device. Close and reopen this dialog.';return;}
  const mode=dialog.querySelector('input[name=workAccessMode]:checked').value,memberIds=mode==='selected'?Array.from(dialog.querySelectorAll('input[name=workAccessMember]:checked')).map(el=>el.value).sort():[];
  if(saveTeamWorkMutation(work=>{work.access={mode,memberIds};})){dialog.close();teamWorkDialog.querySelector('[data-work-access-open]')?.focus({preventScroll:true});toast('Work access updated · saving to team');}
 });
 teamWorkDialog.addEventListener('click',e=>{if(e.target.closest('[data-work-access-open]'))openAccess();});
 const previousDetail=renderTeamWorkDetail;
 renderTeamWorkDetail=function(){const changed=previousDetail();const {team,task}=teamWorkRecord();if(!task){dialog.close();return changed;}if(changed===false)return changed;
  const meta=teamWorkDialog.querySelector('.team-job-meta');if(meta){const span=document.createElement('span');span.className='work-access-scope';span.textContent=scopeLabel(task,isTeamOwner(team.id));meta.append(span);if(isTeamOwner(team.id))meta.insertAdjacentHTML('beforeend','<button type="button" class="team-secondary work-access-button" data-work-access-open>'+people+'Who can access</button>');}return changed;};
 const previousSave=saveTeamItem;
 saveTeamItem=function(teamId,kind,data,id=null){if(kind==='tasks'&&!id)data={...data,access:{mode:'selected',memberIds:isTeamOwner(teamId)?[]:[cloudBootstrap.user.id]}};return previousSave(teamId,kind,data,id);};
 const previousOpen=openTeamItem;
 openTeamItem=function(kind,id=null){previousOpen(kind,id);$('teamItemEditor').querySelector('.work-access-new-note')?.remove();if(kind==='tasks'&&!id)$('teamTaskFields').insertAdjacentHTML('afterend','<p class="form-note work-access-new-note">New work is private to '+(isTeamOwner(state.selectedTeamId)?'you':'you and the team owner')+'. '+(isTeamOwner(state.selectedTeamId)?'Open the work and choose Who can access to assign members.':'The owner can assign other members later.')+'</p>');};
 const previousRender=render;
 render=function(){previousRender();if(!cloud.base.isOwner){cloudBootstrap.teams=structuredClone(cloud.base.teams);$('workspaceBootstrap')?.remove();}if(view==='teams'){const team=currentTeam();if(team&&team.tasks.length===0&&!isTeamOwner(team.id)){const empty=$('teamsPanel').querySelector('.team-job-empty');if(empty)empty.innerHTML='<h3>No work available yet</h3><p>Your team owner can assign work to you.</p>';}if(team)for(const row of $('teamsPanel').querySelectorAll('[data-team-work-open]')){const task=team.tasks.find(t=>t.id===row.dataset.teamWorkOpen);if(task&&!row.querySelector('.work-access-scope')){const small=document.createElement('small');small.className='work-access-scope';small.textContent=scopeLabel(task,isTeamOwner(team.id));row.querySelector('.team-job-title')?.append(small);}}}
  // Remove cached file metadata after a work becomes unavailable in this session.
  if(typeof teamPdfCache!=='undefined')for(const key of teamPdfCache.keys()){let c;try{c=JSON.parse(key);}catch{continue;}if(!state.teams.some(t=>t.id===c[0]&&t.tasks.some(w=>w.id===c[1])))teamPdfCache.delete(key);}
 };
 render();
})();
