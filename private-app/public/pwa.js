(()=>{
 let installPrompt=null;
 const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 const dialog=document.createElement('dialog');dialog.id='installAppDialog';
 dialog.innerHTML='<div class="modal-head"><h2>Keep Fortor close.</h2><button type="button" class="icon-button" id="closeInstallApp" aria-label="Close installation help">×</button></div><p>Your dashboard, in its own app window. Same Google sign-in. Same private workspace.</p><button type="button" class="primary" id="installAppNative" hidden>Install on this device</button><section><h3>iPhone / iPad</h3><p>Open this website in Safari → Share → Add to Home Screen. Keep <b>Open as Web App</b> on, then tap Add.</p></section><section><h3>Android / computer</h3><p>Use your browser’s menu → Install app or Add to Home screen. If an install button appears above, you can use it directly.</p></section><p class="form-note">You may need to sign in the first time you open the app. Internet is required to load and sync work; closing the app does not remove your cloud data.</p><p id="installAppStatus" role="status"></p>';
 document.body.append(dialog);
 const button=document.createElement('button');button.type='button';button.id='installApp';
 const nav=document.querySelector('#mobileNavExtra');
 if(nav){button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4"/></svg><span>Install app</span>';nav.append(button);}
 else {button.textContent='Install app';button.className='team-secondary';document.querySelector('.access-card')?.append(button);}
 button.onclick=()=>dialog.showModal();
 const nativeButton=document.getElementById('installAppNative'),status=document.getElementById('installAppStatus');
 document.getElementById('closeInstallApp').onclick=()=>dialog.close();
 nativeButton.onclick=async()=>{
  if(!installPrompt)return;nativeButton.disabled=true;
  try{const prompt=installPrompt;installPrompt=null;await prompt.prompt();const choice=await prompt.userChoice;status.textContent=choice.outcome==='accepted'?'App installation started. Look for Fortor on your device.':'You can install later from your browser’s menu.';}
  catch{status.textContent='Use your browser’s Install app menu to continue.';}
  finally{nativeButton.hidden=true;nativeButton.disabled=false;}
 };
 addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;nativeButton.hidden=standalone();});
 addEventListener('appinstalled',()=>{installPrompt=null;nativeButton.hidden=true;status.textContent='Fortor is installed on this device.';});
 const update=()=>{button.hidden=standalone();};update();matchMedia('(display-mode: standalone)').addEventListener('change',update);
 if('serviceWorker' in navigator&&isSecureContext)navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}).catch(()=>{status.textContent='App setup could not finish. Refresh while online and try again.';});
})();
