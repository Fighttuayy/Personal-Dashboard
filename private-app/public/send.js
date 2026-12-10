const sendState={items:[],loading:false,file:null,uploadId:null,uploading:false,shareId:null};
const sendPanel=$('sendPanel');
sendPanel.innerHTML=`
 <div class="send-intro"><div><h2>Between your devices.</h2><p>Keep a message or file here. Open it on your other device, or share one item with a private link.</p></div><button type="button" class="team-secondary" id="sendRefresh">Refresh</button></div>
 <div class="send-compose">
  <form class="panel send-card" id="sendTextForm"><h3>Send a message</h3><label>Title <span class="muted">(optional)</span><input id="sendTitle" maxlength="150" placeholder="A quick note, a link…"></label><label>Message<textarea id="sendBody" rows="5" maxlength="100000" required placeholder="Paste something to pick up on another device"></textarea></label><button class="primary" id="sendTextSubmit">Save to my inbox</button></form>
  <form class="panel send-card" id="sendFileForm"><h3>Send a file</h3><label class="send-drop" id="sendDrop"><span aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m-4 4 4-4 4 4M5 15v5h14v-5"/></svg></span><b id="sendFileLabel">Choose or drop a file</b><small>Up to 100 MB · Stored in your Google Drive</small><input id="sendFile" type="file"></label><progress id="sendProgress" max="100" value="0" hidden></progress><p id="sendUploadStatus" role="status"></p><div class="send-file-actions"><button class="primary" id="sendFileSubmit" disabled>Upload file</button><button type="button" class="team-secondary" id="sendDriveAccess">Allow Drive access</button></div></form>
 </div>
 <p id="sendMessage" role="status"></p>
 <section class="panel send-inbox"><div class="panel-heading"><h2>My inbox</h2><label class="send-search">Search<input id="sendSearch" type="search" placeholder="Find a message or file"></label></div><div id="sendItems" aria-live="polite"></div></section>
 <dialog id="sendShareDialog"><div class="modal-head"><h2>Share this item</h2><button class="icon-button" id="sendShareClose" type="button" aria-label="Close sharing">×</button></div><p>Anyone with this link can open this item until it expires. You can revoke the link at any time.</p><label>Link expires<select id="sendShareHours"><option value="1">In 1 hour</option><option value="24" selected>In 1 day</option><option value="168">In 7 days</option></select></label><button class="primary" id="sendCreateLink" type="button">Create link</button><div id="sendLinkResult" hidden><label>Private link<input id="sendLink" readonly></label><button class="team-secondary" id="sendCopyLink" type="button">Copy link</button><p id="sendLinkExpiry"></p></div><p id="sendShareStatus" role="status"></p></dialog>
`;
const sendSize=size=>size<1024?size+' B':size<1048576?(size/1024).toFixed(1)+' KB':(size/1048576).toFixed(1)+' MB';
function renderSendItems(){
 const query=$('sendSearch').value.trim().toLowerCase();
 const items=sendState.items.filter(item=>(item.title+' '+item.filename+' '+item.body).toLowerCase().includes(query));
 $('sendItems').innerHTML=items.map(item=>{
  const file=item.kind==='file',shared=item.shareExpiresAt&&new Date(item.shareExpiresAt)>new Date();
  return '<article class="send-item" data-send-id="'+esc(item.id)+'"><div class="send-item-heading"><div><h3>'+esc(item.title||item.filename||'Message')+'</h3><small>'+new Date(item.createdAt).toLocaleString()+(file?' · '+sendSize(item.size):'')+'</small></div><span class="send-kind">'+(file?'File':'Text')+'</span></div>'+
   (file?'':'<p class="send-text">'+noteLinks(item.body)+'</p>')+
   '<div class="send-item-actions">'+(file?'<a class="team-secondary" href="/api/send/'+encodeURIComponent(item.id)+'/download">Download</a>':'<button type="button" class="team-secondary" data-send-action="copy">Copy text</button>')+
   '<button type="button" class="team-secondary" data-send-action="share">Share link</button>'+
   (shared?'<button type="button" class="team-secondary" data-send-action="revoke">Revoke link</button><small>Link expires '+new Date(item.shareExpiresAt).toLocaleString()+'</small>':'')+
   '<button type="button" class="send-remove" data-send-action="remove">Remove</button></div></article>';
 }).join('')||'<p class="send-empty">'+(query?'No matching items.':'Your inbox is ready. Save your first message or file above.')+'</p>';
}
async function loadSendItems(){
 if(sendState.loading||!cloud.base.isOwner)return;
 sendState.loading=true;
 try{
  const result=await cloudRequest('/api/send');
  if(JSON.stringify(result.items)!==JSON.stringify(sendState.items)){
   sendState.items=result.items;renderSendItems();
  }
 }
 catch(error){$('sendMessage').textContent=error.message;}
 finally{sendState.loading=false;}
}
$('sendRefresh').onclick=loadSendItems;
$('sendSearch').oninput=renderSendItems;
$('sendTextForm').onsubmit=async event=>{
 event.preventDefault();const button=$('sendTextSubmit');button.disabled=true;
 try{
  await cloudRequest('/api/send/text','POST',{title:$('sendTitle').value,body:$('sendBody').value});
  $('sendTextForm').reset();$('sendMessage').textContent='Saved. Open Send on your other device to pick it up.';
  await loadSendItems();
 }catch(error){$('sendMessage').textContent=error.message;}finally{button.disabled=false;}
};
function chooseSendFile(file){
 if(sendState.uploading)return;
 if(!file)return;
 if(file.size>100*1024*1024){$('sendUploadStatus').textContent='Choose a file up to 100 MB.';return;}
 sendState.file=file;sendState.uploadId=null;
 $('sendFileLabel').textContent=file.name+' · '+sendSize(file.size);
 $('sendFileSubmit').disabled=false;$('sendProgress').hidden=true;$('sendUploadStatus').textContent='';
}
$('sendFile').onchange=()=>chooseSendFile($('sendFile').files[0]);
for(const type of ['dragover','drop'])$('sendDrop').addEventListener(type,event=>{
 event.preventDefault();
 if(type==='drop')chooseSendFile(event.dataTransfer.files[0]);
});
function uploadSendFile(file,id){
 return new Promise((resolve,reject)=>{
  const request=new XMLHttpRequest();
  request.open('POST','/api/send/uploads/'+encodeURIComponent(id));
  request.setRequestHeader('Content-Type','application/octet-stream');
  request.setRequestHeader('X-CSRF-Token',cloudBootstrap.csrf);
  request.timeout=660000;
  request.upload.onprogress=event=>{
   if(!event.lengthComputable)return;
   $('sendProgress').value=Math.round(event.loaded/event.total*100);
   $('sendUploadStatus').textContent=event.loaded===event.total?'Finishing upload…':'Uploading · '+$('sendProgress').value+'%';
  };
  request.onload=()=>{
   let result;try{result=JSON.parse(request.responseText);}catch{}
   if(request.status>=200&&request.status<300)resolve(result);
   else reject(Error(result?.error||'Upload failed. Click Retry upload.'));
  };
  request.onerror=request.ontimeout=()=>reject(Error('Connection interrupted. Click Retry upload.'));
  request.send(file);
 });
}
$('sendFileForm').onsubmit=async event=>{
 event.preventDefault();if(!sendState.file||sendState.uploading)return;
 sendState.uploading=true;$('sendFileSubmit').disabled=true;$('sendFile').disabled=true;
 $('sendProgress').hidden=false;$('sendProgress').value=0;$('sendUploadStatus').textContent='Preparing upload…';
 try{
  if(!sendState.uploadId){
   const {item}=await cloudRequest('/api/send/uploads','POST',{filename:sendState.file.name,size:sendState.file.size});
   sendState.uploadId=item.id;
  }
  await uploadSendFile(sendState.file,sendState.uploadId);
  $('sendUploadStatus').textContent='Uploaded. Ready on your other devices.';
  $('sendFileForm').reset();$('sendFileLabel').textContent='Choose or drop a file';
  sendState.file=null;sendState.uploadId=null;$('sendFileSubmit').textContent='Upload file';
  await loadSendItems();
 }catch(error){$('sendUploadStatus').textContent=error.message;$('sendFileSubmit').textContent='Retry upload';}
 finally{sendState.uploading=false;$('sendFile').disabled=false;$('sendFileSubmit').disabled=!sendState.file;}
};
$('sendDriveAccess').onclick=async()=>{
 try{
  const response=await fetch('/api/auth/sign-in/social',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider:'google',callbackURL:'/?integration=send',scopes:['https://www.googleapis.com/auth/drive.file'],additionalParams:{prompt:'select_account consent',access_type:'offline'},requestSignUp:false})});
  const result=await response.json();
  if(!response.ok||!result.url||new URL(result.url).origin!=='https://accounts.google.com')throw Error(result.message||'Could not start Google Drive consent.');
  location.assign(result.url);
 }catch(error){$('sendUploadStatus').textContent=error.message;}
};
$('sendItems').onclick=async event=>{
 const action=event.target.closest('[data-send-action]')?.dataset.sendAction;
 if(!action)return;
 const row=event.target.closest('[data-send-id]'),item=sendState.items.find(value=>value.id===row.dataset.sendId);
 if(!item)return;
 try{
  if(action==='copy'){await navigator.clipboard.writeText(item.body);toast('Text copied');}
  if(action==='share'){
   sendState.shareId=item.id;$('sendLinkResult').hidden=true;$('sendLink').value='';$('sendShareStatus').textContent='';
   $('sendShareDialog').showModal();refreshSelects();
  }
  if(action==='revoke'){await cloudRequest('/api/send/'+encodeURIComponent(item.id)+'/share','DELETE');await loadSendItems();toast('Link revoked');}
  if(action==='remove'){
   if(!confirm('Remove this item from Send and revoke its link? Uploaded files stay in your private Google Drive.'))return;
   await cloudRequest('/api/send/'+encodeURIComponent(item.id),'DELETE');await loadSendItems();
  }
 }catch(error){$('sendMessage').textContent=error.message;}
};
$('sendShareClose').onclick=()=>$('sendShareDialog').close();
$('sendCreateLink').onclick=async()=>{
 const button=$('sendCreateLink');button.disabled=true;
 try{
  const result=await cloudRequest('/api/send/'+encodeURIComponent(sendState.shareId)+'/share','POST',{hours:Number($('sendShareHours').value)});
  $('sendLink').value=result.url;$('sendLinkResult').hidden=false;
  $('sendLinkExpiry').textContent='Expires '+new Date(result.expiresAt).toLocaleString();
  $('sendShareStatus').textContent='Creating a new link revokes the previous link.';
  await loadSendItems();
 }catch(error){$('sendShareStatus').textContent=error.message;}finally{button.disabled=false;}
};
$('sendCopyLink').onclick=async()=>{
 try{await navigator.clipboard.writeText($('sendLink').value);$('sendShareStatus').textContent='Link copied. Share it with your recipient.';}
 catch{$('sendLink').select();$('sendShareStatus').textContent='Select and copy this link.';}
};
const renderBeforeSend=render;
renderSendItems();
let wasSend=false;
render=function(){
 renderBeforeSend();const active=view==='send'&&cloud.base.isOwner;
 sendPanel.classList.toggle('hidden',!active);
 if(active){
  for(const id of ['overview','workPanel','calendarPanel','displayView','overviewToolbar','todayPanel','notesPanel','deskFeature','teamsPanel','securityPanel'])$(id).classList.add('hidden');
  $('pageTitle').textContent=$('crumb').textContent='Send';
  $('add').hidden=true;document.querySelector('.heading-actions').hidden=true;
  if(!wasSend)void loadSendItems();
 }else{
  $('add').hidden=!cloud.base.isOwner;
  document.querySelector('.heading-actions').hidden=false;
 }
 wasSend=active;
};
setInterval(()=>{if(view==='send'&&!document.hidden)void loadSendItems();},8000);
window.addEventListener('focus',()=>{if(view==='send')void loadSendItems();});
if(cloud.base.isOwner&&new URLSearchParams(location.search).get('integration')==='send'){
 const url=new URL(location.href);url.searchParams.delete('integration');history.replaceState(null,'',url);navigate('send');
}
render();
