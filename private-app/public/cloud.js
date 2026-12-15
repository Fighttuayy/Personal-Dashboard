const cloud={base:structuredClone(cloudBootstrap),timer:null,busy:false,pending:false,blocked:false};
const personalDraft=()=>{const n=normalizeWorkspace(state);return {tasks:n.tasks,events:n.events,notes:n.notes,wishlist:n.wishlist,categories:n.categories,theme:n.theme,dashboardMode:n.dashboardMode,categoryFilter:n.categoryFilter};};
const snapshotDraft=()=>({personal:cloud.base.isOwner?{data:personalDraft()}:null,teams:state.teams.map(data=>({id:data.id,data}))});
async function cloudRequest(url,method='GET',data){const response=await fetch(url,{method,credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':cloudBootstrap.csrf},body:data===undefined?undefined:JSON.stringify(data)});if(response.status===401){location.replace('/login');throw Error('Session locked');}const result=response.status===204?null:await response.json();if(!response.ok){const error=Error(result.error||'Could not save');error.status=response.status;throw error;}return result;}
function syncLabel(text){$('saveState').textContent=text;document.querySelector('.storage-hint').textContent=text;}
function queueCloudSave(){cloud.pending=true;syncLabel('Unsaved changes');clearTimeout(cloud.timer);cloud.timer=setTimeout(flushCloud,450);}
function adoptCloud(fresh){cloud.base=structuredClone(fresh);if(fresh.personal)Object.assign(state,fresh.personal.data);state.teams=fresh.teams.map(t=>structuredClone(t.data));render();syncLabel('Synced · Private');}
async function flushCloud(){if(cloud.busy||cloud.blocked||cloud.refreshing)return;cloud.busy=true;cloud.pending=false;syncLabel('Saving…');try{
 if(cloud.base.isOwner){const data=personalDraft();if(JSON.stringify(data)!==JSON.stringify(cloud.base.personal.data)){const sent=structuredClone(data),saved=await cloudRequest('/api/personal','PUT',{version:cloud.base.personal.version,data});cloud.base.personal=saved;if(JSON.stringify(personalDraft())===JSON.stringify(sent))Object.assign(state,saved.data);}}
 for(const team of [...state.teams]){const previous=cloud.base.teams.find(t=>t.id===team.id);if(previous?.role==='viewer')continue;if(previous&&JSON.stringify(team)===JSON.stringify(previous.data))continue;const saved=await cloudRequest('/api/teams'+(previous?'/'+encodeURIComponent(team.id):''),previous?'PUT':'POST',{version:previous?.version,data:team});const index=cloud.base.teams.findIndex(t=>t.id===saved.id);if(index<0)cloud.base.teams.push(saved);else cloud.base.teams[index]=saved;const local=state.teams.findIndex(t=>t.id===team.id);if(local>=0&&JSON.stringify(state.teams[local])===JSON.stringify(team))state.teams[local]=structuredClone(saved.data);}
 syncLabel('Synced · Private');
 }catch(error){if(error.status===409){try{await reconcileCloud();}catch{cloud.pending=true;syncLabel('Not synced · Retry');}}else{cloud.pending=true;syncLabel('Not synced · Retry');toast(error.message);}}finally{cloud.busy=false;if(cloud.remotePending&&!cloud.blocked)await refreshRemote();if(cloud.pending&&!cloud.blocked)cloud.timer=setTimeout(flushCloud,5000);}}
async function reconcileCloud(){const fresh=await cloudRequest('/api/bootstrap'),draft=snapshotDraft(),old=cloud.base;cloud.conflictDraft=structuredClone(state);let conflicts=[];
 if(fresh.personal){const result=mergeWorkspace(old.personal?.data,draft.personal?.data,fresh.personal.data);Object.assign(state,result.value);conflicts.push(...result.conflicts);}
 const teams=[];for(const row of fresh.teams){const before=old.teams.find(t=>t.id===row.id),local=draft.teams.find(t=>t.id===row.id);if(row.role==='viewer'||!before||!local){teams.push(row.data);continue;}const result=mergeScopedTeam(before.data,local.data,row.data,row.role);teams.push(result.value);conflicts.push(...result.conflicts.map(p=>row.id+p));}
 for(const row of draft.teams)if(!old.teams.some(t=>t.id===row.id)&&!fresh.teams.some(t=>t.id===row.id))teams.push(row.data);
 const removed=old.teams.filter(t=>!fresh.teams.some(r=>r.id===t.id)&&draft.teams.some(r=>r.id===t.id&&JSON.stringify(r.data)!==JSON.stringify(t.data)));conflicts.push(...removed.map(t=>t.id+'/access-removed'));state.teams=teams;if(!fresh.isOwner)cloud.conflictDraft=structuredClone(state);cloud.base=structuredClone(fresh);cloud.blocked=conflicts.length>0;cloud.pending=true;
 $('syncConflict').classList.toggle('hidden',!cloud.blocked);$('syncConflictMessage').textContent=conflicts.length+' overlapping change(s). Export your draft before loading the latest version.';render();if(cloud.blocked)syncLabel('Conflict · Draft kept in memory');else queueCloudSave();}
$('keepCloudVersion').onclick=async()=>{if(!confirm('Discard this unsynced draft and load the latest cloud version? Export it first if needed.'))return;adoptCloud(await cloudRequest('/api/bootstrap'));cloud.blocked=false;cloud.pending=false;$('syncConflict').classList.add('hidden');};
function downloadPrivateDraft(){const blob=new Blob([JSON.stringify({schemaVersion:1,workspace:normalizeWorkspace(cloud.blocked&&cloud.conflictDraft?cloud.conflictDraft:state)},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='fortors-private-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('exportPendingDraft').onclick=downloadPrivateDraft;
$('lockWorkspace').onclick=async()=>{if((cloud.pending||cloud.blocked)&&!confirm('Unsynced changes will be lost. Sign out now?'))return;await cloudRequest('/api/lock','POST',{});location.replace('/login');};
window.addEventListener('beforeunload',e=>{if(cloud.pending||cloud.busy||cloud.blocked){e.preventDefault();e.returnValue='';}});
let activityAt=0;for(const type of ['pointerdown','keydown','touchstart'])document.addEventListener(type,e=>{if(!e.isTrusted||Date.now()-activityAt<60000)return;activityAt=Date.now();cloudRequest('/api/activity','POST',{}).catch(()=>{});},{passive:true});
const events=new EventSource('/api/events');events.addEventListener('changed',()=>{cloud.remotePending=true;refreshRemote();});
async function refreshRemote(){if(cloud.busy||cloud.blocked||cloud.refreshing)return;cloud.refreshing=true;cloud.remotePending=false;let retryDelay=250;try{await reconcileCloud();}catch{cloud.remotePending=true;retryDelay=5000;syncLabel('Connection interrupted · Draft kept');}finally{cloud.refreshing=false;if(cloud.pending&&!cloud.blocked)queueCloudSave();if(cloud.remotePending&&!cloud.blocked)setTimeout(refreshRemote,retryDelay);}}events.addEventListener('locked',()=>location.replace('/login'));events.onerror=()=>syncLabel('Reconnecting…');events.addEventListener('connected',()=>{if(!cloud.pending)syncLabel('Synced · Private');});
const originalCloudRender=render;render=function(){originalCloudRender();$('add').classList.toggle('hidden',view==='security');document.querySelector('.heading-actions').classList.toggle('hidden',view==='security');const owner=cloud.base.isOwner;document.body.classList.toggle('member-workspace',!owner);$('securityPanel').classList.toggle('hidden',view!=='security');if(view==='security'){for(const id of ['overview','workPanel','calendarPanel','displayView','overviewToolbar','todayPanel','notesPanel','deskFeature','teamsPanel'])$(id).classList.add('hidden');$('pageTitle').textContent=$('crumb').textContent='Security';$('add').classList.add('hidden');renderSecurity();}
 if(view==='teams'){const team=currentTeam(),role=cloud.base.teams.find(t=>t.id===team?.id)?.role||'owner';const notice=document.querySelector('.team-local-notice');if(notice)notice.innerHTML='<b>Private team workspace</b><span>Only invited members can access this team. Personal work and income stay private.</span>';const actions=document.querySelector('.team-actions');if(actions)actions.insertAdjacentHTML('afterbegin','<button class="team-secondary" type="button" id="manageMembers">Members</button>'+(role==='owner'?'<button class="primary" type="button" id="quickAddMember">+ Add member</button>':''));$('manageMembers')?.addEventListener('click',openMembers);$('quickAddMember')?.addEventListener('click',()=>openMembers({invite:true}));if(!owner)document.querySelectorAll('[data-team-action="new"],[data-team-action="settings"],[data-team-action="copy"]').forEach(el=>el.hidden=true);if(role==='viewer')$('teamsPanel').querySelectorAll('[data-team-edit],[data-team-status],[data-team-action="tasks"],[data-team-action="notes"],[data-team-action="links"]').forEach(el=>{el.disabled=true;el.setAttribute('aria-disabled','true');if(el.matches('[data-team-action]'))el.hidden=true;});}
 if(!owner){document.querySelectorAll('nav [data-view]').forEach(el=>el.hidden=!['teams','security'].includes(el.dataset.view));$('add').hidden=true;$('categoryFilter').hidden=true;$('manageTypes').hidden=true;$('import').hidden=true;$('export').hidden=true;}};
const originalCloudNavigate=navigate;navigate=function(next){if(!cloud.base.isOwner&&!['teams','security'].includes(next))return;originalCloudNavigate(next);};
const mobileMore=$('mobileMore');
const mobileNavigation=mobileMore.closest('nav');
const mobileViewport=matchMedia('(max-width: 650px)');
const securityNavigation=document.querySelector('aside [data-view="security"]');
function placeSecurityNavigation(){if(mobileViewport.matches){securityNavigation.setAttribute('data-mobile-secondary','');$('mobileNavExtra').append(securityNavigation);}else{securityNavigation.removeAttribute('data-mobile-secondary');document.querySelector('aside .side-bottom').append(securityNavigation);}}
placeSecurityNavigation();
function closeMobileNavigation(restoreFocus=false){
 if(mobileMore.getAttribute('aria-expanded')!=='true')return;
 mobileMore.setAttribute('aria-expanded','false');
 if(restoreFocus)mobileMore.focus();
}
mobileMore.onclick=()=>{
 if(mobileMore.getAttribute('aria-expanded')==='true')closeMobileNavigation();
 else mobileMore.setAttribute('aria-expanded','true');
};
document.addEventListener('click',event=>{
 if(!mobileNavigation.contains(event.target))closeMobileNavigation();
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape')closeMobileNavigation(mobileNavigation.contains(document.activeElement));
});
mobileViewport.addEventListener('change',()=>{closeMobileNavigation();placeSecurityNavigation();if(typeof syncTabIndicators==='function')syncTabIndicators();});
const navigateWithCloud=navigate;
navigate=function(next){
 const previous=view;
 navigateWithCloud(next);
 const selected=mobileNavigation.querySelector('button[data-view].active');
 mobileMore.setAttribute('aria-current',String(Boolean(selected?.hasAttribute('data-mobile-secondary'))));
 closeMobileNavigation(mobileViewport.matches&&$('mobileNavExtra').contains(document.activeElement)&&cloud.base.isOwner);
 if(mobileViewport.matches&&previous!==view)window.scrollTo(0,0);
};
let memberInviteMode='link',membersContext=null,membersIsOwner=false,memberInvitations=[];
function setMemberInviteMode(mode){memberInviteMode=mode;$('inviteUsesField').hidden=mode!=='link';$('inviteByLink').setAttribute('aria-pressed',String(mode==='link'));$('inviteByEmail').setAttribute('aria-pressed',String(mode==='email'));$('inviteEmailField').hidden=mode!=='email';$('inviteEmail').required=mode==='email';updateMemberInviteHelp();$('invitationResult').classList.add('hidden');}
function updateMemberInviteHelp(){const lifetime=$('inviteHours').selectedOptions[0].textContent;$('inviteHelp').textContent=(memberInviteMode==='link'?'Up to '+$('inviteMaxUses').value+' people. Each person joins with their verified Google email.':'Only this verified Google email can join · one use.')+' Expires in '+lifetime+'.';}
$('inviteHours').onchange=updateMemberInviteHelp;$('inviteMaxUses').onchange=updateMemberInviteHelp;
function showMemberInvite(){if(!membersIsOwner)return;$('inviteForm').hidden=false;$('invitationResult').classList.add('hidden');$('membersMessage').textContent='';$('inviteForm').scrollIntoView({block:'nearest',behavior:'smooth'});}
async function openMembers(options){const team=currentTeam();if(!team)return;membersContext=team.id;membersIsOwner=false;$('memberList').innerHTML='<p class="team-empty">Loading members…</p>';$('membersTeamName').textContent=team.name;$('membersMessage').textContent='';$('inviteForm').hidden=true;$('addMemberButton').hidden=true;$('pendingInvitations').hidden=true;$('invitationResult').classList.add('hidden');$('inviteForm').reset();setMemberInviteMode('link');$('copyInvitation').textContent='Copy link';if(!$('membersDialog').open)$('membersDialog').showModal();await refreshMembers();if(options?.invite===true)showMemberInvite();}
async function refreshMembers(){const id=membersContext;if(!id)return;try{const result=await cloudRequest('/api/teams/'+encodeURIComponent(id)+'/members');if(membersContext!==id||!$('membersDialog').open)return;memberInvitations=result.invites;membersIsOwner=result.role==='owner';$('addMemberButton').hidden=!membersIsOwner;if(!membersIsOwner){$('inviteForm').hidden=true;$('invitationResult').classList.add('hidden');}$('membersCount').textContent=result.members.length+' '+(result.members.length===1?'member':'members');$('memberList').innerHTML=result.members.map(m=>'<article class="member-row"><div class="member-identity"><strong>'+esc(m.name||'Member')+'</strong>'+(m.email?'<small>'+esc(m.email)+'</small>':'')+'</div><div class="member-controls">'+(membersIsOwner&&m.role!=='owner'?'<select data-member-role="'+esc(m.user_id)+'" aria-label="Access for '+esc(m.name||'member')+'"><option value="viewer" '+(m.role==='viewer'?'selected':'')+'>Viewer</option><option value="editor" '+(m.role==='editor'?'selected':'')+'>Editor</option></select><button type="button" class="member-remove" data-remove-member="'+esc(m.user_id)+'" aria-label="Remove '+esc(m.name||'member')+'" title="Remove member">×</button>':'<span class="member-role">'+esc(m.role)+'</span>')+'</div></article>').join('');const pending=result.invites.filter(i=>!i.used_at&&!i.revoked_at&&(i.use_count||0)<(i.max_uses||1)&&new Date(i.expires_at)>new Date());$('pendingInvitations').hidden=!membersIsOwner||!pending.length;$('pendingInvitesTitle').textContent='Active invitation links · '+pending.length;$('pendingInvitesList').innerHTML=pending.map(i=>'<article class="member-invite-row"><div><strong>'+esc(i.invite_kind==='link'?'Invite link':i.email||'Invite link')+'</strong><small>'+esc(i.role)+' · '+(i.use_count||0)+'/'+(i.max_uses||1)+' joined · '+(i.invite_kind==='link'&&(i.max_uses||1)===1&&i.email?'Reserved for '+esc(i.email)+' · ':'')+'Expires '+esc(new Date(i.expires_at).toLocaleString())+'</small></div><button type="button" class="digest-text-button" data-show-invite="'+esc(i.id)+'">'+(i.link_saved?'View / copy link':'Save existing link')+'</button><button type="button" class="digest-text-button" data-revoke-invite="'+esc(i.id)+'">Revoke</button></article><form data-restore-invite="'+esc(i.id)+'" hidden><label>Existing invitation URL<input type="url" required autocomplete="off" placeholder="https://…/join#invite=…"></label><p class="form-note">Paste the original URL once. This saves the same link without changing its access or expiry.</p><button type="submit" class="team-secondary">Save link</button></form>').join('');if(typeof refreshSelects==='function')refreshSelects();}catch(error){$('membersMessage').textContent=error.message;}}
$('addMemberButton').onclick=showMemberInvite;$('cancelMemberInvite').onclick=()=>{$('inviteForm').hidden=true;$('invitationResult').classList.add('hidden');};$('inviteByLink').onclick=()=>setMemberInviteMode('link');$('inviteByEmail').onclick=()=>setMemberInviteMode('email');
$('closeMembers').onclick=()=>$('membersDialog').close();$('inviteForm').onsubmit=async event=>{event.preventDefault();if(!membersIsOwner)return;const id=membersContext,button=$('createMemberInvite');button.disabled=true;$('membersMessage').textContent='';try{const result=await cloudRequest('/api/teams/'+encodeURIComponent(id)+'/invites','POST',{mode:memberInviteMode,email:memberInviteMode==='email'?$('inviteEmail').value:undefined,role:$('inviteRole').value,hours:Number($('inviteHours').value),maxUses:memberInviteMode==='link'?Number($('inviteMaxUses').value):1});if(membersContext!==id||!$('membersDialog').open)return;$('invitationLink').value=result.url;$('copyInvitation').textContent='Copy link';$('invitationResult').classList.remove('hidden');$('inviteForm').hidden=true;$('invitationExpiry').textContent=(result.max_uses>1?'Up to '+result.max_uses+' people':'One use')+' · expires '+new Date(result.expires_at).toLocaleString()+'. Share only with your intended team members.';await refreshMembers();}catch(error){$('membersMessage').textContent=error.message;}finally{button.disabled=false;}};
$('copyInvitation').onclick=async()=>{try{await navigator.clipboard.writeText($('invitationLink').value);$('copyInvitation').textContent='Copied';$('membersMessage').textContent='Invitation link copied.';}catch{$('invitationLink').focus();$('invitationLink').select();$('membersMessage').textContent='Select and copy this invitation link.';}};
async function handleMemberAction(event){const b=event.target.closest('button');if(!b||!membersIsOwner||!b.dataset.removeMember&&!b.dataset.revokeInvite)return;const id=membersContext,base='/api/teams/'+encodeURIComponent(id);try{if(b.dataset.removeMember){if(!confirm('Remove this member’s access to the team?'))return;b.disabled=true;await cloudRequest(base+'/members/'+encodeURIComponent(b.dataset.removeMember),'DELETE');}if(b.dataset.revokeInvite){b.disabled=true;await cloudRequest(base+'/invites/'+encodeURIComponent(b.dataset.revokeInvite),'DELETE');}await refreshMembers();}catch(error){$('membersMessage').textContent=error.message;b.disabled=false;}}
async function showSavedInvitation(id,url){const row=memberInvitations.find(i=>i.id===id);$('invitationLink').value=url;$('copyInvitation').textContent='Copy link';$('invitationResult').classList.remove('hidden');$('inviteForm').hidden=true;$('invitationExpiry').textContent=(row?(row.use_count||0)+'/'+(row.max_uses||1)+' joined · expires '+new Date(row.expires_at).toLocaleString():'Saved invitation link')+'.';}
$('pendingInvitesList').addEventListener('click',async event=>{const button=event.target.closest('[data-show-invite]');if(!button||!membersIsOwner)return;const id=button.dataset.showInvite,row=memberInvitations.find(i=>i.id===id);if(!row?.link_saved){const form=Array.from($('pendingInvitesList').querySelectorAll('[data-restore-invite]')).find(el=>el.dataset.restoreInvite===id);if(form){form.hidden=!form.hidden;if(!form.hidden)form.querySelector('input').focus();}return;}const context=membersContext;button.disabled=true;try{const result=await cloudRequest('/api/teams/'+encodeURIComponent(context)+'/invites/'+encodeURIComponent(id)+'/link');if(context===membersContext)showSavedInvitation(id,result.url);}catch(e){$('membersMessage').textContent=e.message;}finally{button.disabled=false;}});
$('pendingInvitesList').addEventListener('submit',async event=>{const form=event.target.closest('[data-restore-invite]');if(!form)return;event.preventDefault();if(!membersIsOwner)return;const context=membersContext,id=form.dataset.restoreInvite,button=form.querySelector('button');button.disabled=true;try{const result=await cloudRequest('/api/teams/'+encodeURIComponent(context)+'/invites/'+encodeURIComponent(id)+'/link','PUT',{url:form.querySelector('input').value.trim()});if(context!==membersContext)return;await refreshMembers();showSavedInvitation(id,result.url);$('membersMessage').textContent='Original invitation link saved. Access and expiry are unchanged.';}catch(e){$('membersMessage').textContent=e.message;}finally{button.disabled=false;}});
$('memberList').onclick=handleMemberAction;$('pendingInvitesList').onclick=handleMemberAction;$('memberList').onchange=async event=>{const select=event.target.closest('[data-member-role]');if(!select||!membersIsOwner)return;select.disabled=true;try{await cloudRequest('/api/teams/'+encodeURIComponent(membersContext)+'/members/'+encodeURIComponent(select.dataset.memberRole),'PATCH',{role:select.value});await refreshMembers();}catch(error){$('membersMessage').textContent=error.message;await refreshMembers();}};

function showDevicePreference(result){const checkbox=$('rememberCurrentDevice'),message=$('rememberDeviceStatus');if(!checkbox||!message)return;checkbox.checked=Boolean(result.rememberedUntil);checkbox.disabled=false;message.textContent=result.rememberedUntil?'Remembered until '+new Date(result.rememberedUntil).toLocaleString()+'. Lock or revoke this device at any time. Existing logins may expire sooner than 30 days.':'Not remembered. Locks after 30 minutes without activity.';}
async function loadDevicePreference(){try{showDevicePreference(await cloudRequest('/api/session/remember'));$('rememberCurrentDevice').onchange=async()=>{const checkbox=$('rememberCurrentDevice'),remember=checkbox.checked;checkbox.disabled=true;try{showDevicePreference(await cloudRequest('/api/session/remember','POST',{remember}));}catch(e){checkbox.checked=!remember;checkbox.disabled=false;$('rememberDeviceStatus').textContent=e.message;}};}catch(e){if($('rememberDeviceStatus'))$('rememberDeviceStatus').textContent=e.message;}}
function renderSecurity(){$('securityPanel').innerHTML='<section class="panel security-card"><h2>Account & access</h2><p>'+esc(cloudBootstrap.user.email)+' · Google sign-in</p><p>Choose how long this device stays signed in. Sign out and device revocation always take effect on the server.</p><label class="remember-device"><input type="checkbox" id="rememberCurrentDevice" disabled><span>Remember this device — up to 30 days</span></label><p id="rememberDeviceStatus" role="status">Loading device preference…</p><p><a href="/login?remember=1">Start a fresh 30-day Google login <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg></a></p><button class="team-secondary" id="loadSessions">Manage signed-in devices</button><div id="sessionList"></div></section>'+(cloud.base.isOwner?'<section class="panel security-card"><h2>Apple Calendar</h2><p>Sync deadlines and personal plans to a separate Google calendar, then enable that Google account in Apple Calendar on your iPhone.</p><p>Permission is limited to calendars created by this app. Amounts and private notes are excluded.</p><label>Event privacy<select id="calendarPrivacy"><option value="generic">Hide task and event titles</option><option value="titles">Show task titles</option></select></label><div class="security-actions"><button class="primary" id="calendarConsent">Allow Calendar access</button><button class="team-secondary" id="calendarConnect">Connect / update privacy</button><button class="team-secondary" id="calendarSync">Sync now</button><button class="team-secondary" id="calendarDisconnect">Stop syncing</button></div><p id="calendarStatus" role="status">Calendar access requires your separate Google consent.</p><p>On iPhone: Settings, Apps, Calendar, Calendar Accounts, Add Account, Google. Enable Calendars, then select Fortor’s Dashboard · Deadlines.</p></section>':'');loadDevicePreference();$('loadSessions').onclick=async()=>{try{const result=await cloudRequest('/api/sessions');$('sessionList').innerHTML=result.sessions.map(s=>'<article class="security-row"><span>'+esc(s.id===result.current?'This session':s.userAgent||'Other device')+(s.rememberedUntil?' · remembered until '+new Date(s.rememberedUntil).toLocaleDateString():' · 30-minute idle lock')+'</span><button data-revoke-session="'+esc(s.id)+'">Sign out</button></article>').join('');}catch(e){toast(e.message);}};$('sessionList').onclick=async e=>{const id=e.target.dataset.revokeSession;if(id){await cloudRequest('/api/sessions/'+encodeURIComponent(id),'DELETE');e.target.closest('article').remove();}};
 if(!cloud.base.isOwner)return;renderSheetsConnection();$('calendarConsent').onclick=async()=>{try{const response=await fetch('/api/auth/sign-in/social',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider:'google',callbackURL:'/','scopes':['https://www.googleapis.com/auth/calendar.app.created'],requestSignUp:false})});const result=await response.json();if(!response.ok||!result.url||new URL(result.url).hostname!=='accounts.google.com')throw Error('Could not start Calendar consent');location.assign(result.url);}catch(e){$('calendarStatus').textContent=e.message;}};
 for(const [id,url,method] of [['calendarConnect','/api/calendar/connect','POST'],['calendarSync','/api/calendar/sync','POST'],['calendarDisconnect','/api/calendar','DELETE']])$(id).onclick=async()=>{try{const result=await cloudRequest(url,method,{detail:$('calendarPrivacy').value});$('calendarStatus').textContent=result?.connected?'Calendar synced. Apple Calendar controls its own refresh timing.':'Sync stopped. Existing events remain in Google Calendar.';}catch(e){$('calendarStatus').textContent=e.message;}};cloudRequest('/api/calendar').then(({connection:c})=>{if(c){$('calendarPrivacy').value=c.detail;$('calendarStatus').textContent=c.last_error?'Last sync failed. Try Sync now.':c.enabled?'Connected · '+(c.last_synced_at?'last synced '+new Date(c.last_synced_at).toLocaleString():'not synced yet'):'Sync stopped.';}}).catch(e=>$('calendarStatus').textContent=e.message);}
let sheetsPanel;
const returnedFromSheets = cloud.base.isOwner && new URLSearchParams(location.search).get('integration') === 'sheets';
let resumeSheetsConnection = false;
if (returnedFromSheets) {
 try {
  resumeSheetsConnection = sessionStorage.getItem('fortor.sheets.request') === 'yes';
  sessionStorage.removeItem('fortor.sheets.request');
 } catch {}
}
render();syncLabel('Synced · Private');
window.cloudReady=true;


// This is a per-tab UI preference, never an authentication token. Credentials remain HttpOnly.
try{const preference=sessionStorage.getItem('fortor.remember.request');if(preference==='yes')cloudRequest('/api/session/remember','POST',{remember:true}).then(()=>{sessionStorage.removeItem('fortor.remember.request');toast('This device is remembered for up to 30 days.');}).catch(()=>toast('Remember device was not saved. Enable it in Security.'));else if(preference==='no')sessionStorage.removeItem('fortor.remember.request');}catch{}

function renderSheetsConnection() {
 if (sheetsPanel) {
  $('securityPanel').append(sheetsPanel);
  return;
 }
 const panel = document.createElement('section');
 sheetsPanel = panel;
 panel.className = 'panel security-card';
 panel.innerHTML = '<h2>Google Sheets</h2><p>Send personal tasks, clients, dates, statuses and amounts to a new Google Sheet. The All tab and work-type tabs update after saving. Managed tabs are rebuilt from your dashboard.</p><div class="security-actions"><button type="button" class="team-secondary" data-action="authorize">Allow Sheets access</button><button type="button" class="primary" data-action="connect">Create / connect sheet</button><button type="button" class="team-secondary" data-action="sync">Sync now</button><button type="button" class="team-secondary" data-action="disconnect">Stop syncing</button></div><p role="status">Checking connection…</p><a hidden target="_blank" rel="noopener noreferrer">Open Google Sheet <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg></a>';
 $('securityPanel').append(panel);
 const status = panel.querySelector('[role=status]');
 const link = panel.querySelector('a');
 const buttons = Array.from(panel.querySelectorAll('button'));
 function show(connection) {
  const id = connection?.spreadsheet_id;
  link.hidden = !id;
  if (id) link.href = 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(id) + '/edit';
  status.textContent = !connection ? 'Not connected.' : !connection.enabled ? 'Sync stopped.' : connection.last_error || (connection.last_synced_at ? 'Last synced ' + new Date(connection.last_synced_at).toLocaleString() : 'Connected.');
 }
 function setBusy(busy) {
  buttons.forEach(button => {button.disabled = busy;});
 }
 setBusy(true);
 cloudRequest('/api/sheets').then(result => show(result.connection))
  .catch(error => {status.textContent = error.message;})
  .finally(() => {
   setBusy(false);
   if (resumeSheetsConnection) {
    resumeSheetsConnection = false;
    void runAction('connect');
   }
  });
 async function runAction(action) {
  setBusy(true);
  status.textContent = action === 'connect' ? 'Connecting and syncing your Google Sheet…' : 'Working…';
  try {
   if (action === 'authorize') {
    const response = await fetch('/api/auth/sign-in/social',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider:'google',callbackURL:'/?integration=sheets',scopes:['https://www.googleapis.com/auth/drive.file'],additionalParams:{prompt:'select_account consent',access_type:'offline'},requestSignUp:false})});
    const result = await response.json();
    if (!response.ok) throw Error(result.message || 'Could not start Sheets consent.');
    if (!result.url || new URL(result.url).origin !== 'https://accounts.google.com') throw Error('Could not start Sheets consent.');
    try {sessionStorage.setItem('fortor.sheets.request','yes');} catch {}
    location.assign(result.url);
    return;
   }
   if (action === 'disconnect') {await cloudRequest('/api/sheets','DELETE');show((await cloudRequest('/api/sheets')).connection);}
   else show((await cloudRequest('/api/sheets/' + action,'POST',{})).connection);
  } catch (error) {status.textContent = error.message;}
  finally {setBusy(false);}
 }
 panel.onclick = event => {
  const button = event.target.closest('button[data-action]');
  if (button && !button.disabled) void runAction(button.dataset.action);
 };
}

if (returnedFromSheets) {
 const destination = new URL(location.href);
 destination.searchParams.delete('integration');
 history.replaceState(null, '', destination);
 navigate('security');
 document.querySelector('#securityPanel [data-action="connect"]')?.scrollIntoView({block:'center'});
}
