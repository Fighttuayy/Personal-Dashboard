let teamLogoDraft='',teamLogoBusy=false,teamLogoGeneration=0;
const personalBrand=document.querySelector('.brand'),personalBrandHTML=personalBrand.innerHTML,personalBrandLabel=personalBrand.getAttribute('aria-label'),personalPageTitle=document.title;
const teamFavicon=document.querySelector('link[rel="icon"]'),personalFavicon=teamFavicon?.getAttribute('href');
const neutralTeamIcon='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#191418"/><path d="M17 20h30v25H17zM25 17v6m14-6v6M25 31h14m-14 7h9" fill="none" stroke="#f7eef0" stroke-width="3" stroke-linecap="round"/></svg>');
let lastTeamBrand=null;
function renderTeamBranding(){
 const shared=view==='teams'||!cloud.base.isOwner,team=shared?(currentTeam()||{id:'',name:'Team workspace',logo:''}):null;
 if(team){const logo=workspaceTeamLogo(team.logo),key=JSON.stringify([team.id,team.name,logo]);personalBrand.classList.add('team-branded');personalBrand.setAttribute('aria-label',team.name+' · Team workspace');
  if(lastTeamBrand!==key){personalBrand.innerHTML='<span class="team-brand-content">'+(logo?'<img class="team-brand-image" src="'+esc(logo)+'" alt="'+esc(team.name)+'">':'<span class="team-brand-mark" aria-hidden="true">'+esc(Array.from(team.name.trim())[0]?.toLocaleUpperCase()||'T')+'</span><span class="team-brand-name">'+esc(team.name)+'</span>')+'</span>';if(teamFavicon)teamFavicon.setAttribute('href',logo||neutralTeamIcon);lastTeamBrand=key;}
  document.title=team.name+' · '+(view==='security'?'Security':'Team workspace');
  if(!cloud.base.isOwner){const notice=document.querySelector('.team-local-notice');if(notice)notice.innerHTML='<b>Shared team workspace</b><span>Only invited members can access this team.</span>';const footer=document.querySelector('.team-export-note');if(footer)footer.textContent='Shared work, notes and files for this team. Changes sync with team members.';}
 }else if(lastTeamBrand!==null){personalBrand.innerHTML=personalBrandHTML;personalBrand.classList.remove('team-branded');if(personalBrandLabel)personalBrand.setAttribute('aria-label',personalBrandLabel);document.title=personalPageTitle;if(teamFavicon&&personalFavicon)teamFavicon.setAttribute('href',personalFavicon);lastTeamBrand=null;}
}
function renderTeamLogoPreview(){const preview=$('teamLogoPreview');preview.innerHTML=teamLogoDraft?'<img src="'+esc(teamLogoDraft)+'" alt="Team logo preview">':'<span>Team name will be shown until you choose an image.</span>';$('clearTeamLogo').hidden=!teamLogoDraft;}
function resetTeamLogoDraft(logo=''){teamLogoGeneration++;teamLogoDraft=workspaceTeamLogo(logo);teamLogoBusy=false;$('teamLogoFile').value='';$('teamLogoStatus').textContent='';$('teamForm').querySelector('[type="submit"]').disabled=false;renderTeamLogoPreview();}
$('clearTeamLogo').onclick=()=>resetTeamLogoDraft('');
$('teamLogoFile').onchange=()=>{
 const file=$('teamLogoFile').files[0];if(!file)return;
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024){$('teamLogoStatus').textContent='Choose a PNG, JPG or WebP image up to 5 MB.';return;}
 const generation=++teamLogoGeneration,image=new Image(),objectUrl=URL.createObjectURL(file);teamLogoBusy=true;$('teamLogoStatus').textContent='Preparing image…';$('teamForm').querySelector('[type="submit"]').disabled=true;
 const finish=message=>{if(generation!==teamLogoGeneration)return;teamLogoBusy=false;$('teamLogoStatus').textContent=message;$('teamForm').querySelector('[type="submit"]').disabled=false;};
 image.onload=()=>{try{if(generation!==teamLogoGeneration)return;if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>25000000)throw Error('Choose a smaller image.');const canvas=document.createElement('canvas');let ready=false;
  for(let attempt=0;attempt<3;attempt++){const scale=Math.min(1,512/image.naturalWidth,256/image.naturalHeight)*Math.pow(.7,attempt);canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);try{teamLogoDraft=workspaceTeamLogo(canvas.toDataURL('image/webp',.85));ready=true;break;}catch{}}
  if(!ready)throw Error('Choose a smaller image.');renderTeamLogoPreview();finish('Image ready. Save team to apply it.');
 }catch(error){finish(error.message);}finally{URL.revokeObjectURL(objectUrl);}};
 image.onerror=()=>{URL.revokeObjectURL(objectUrl);finish('Could not read this image. Choose another PNG, JPG or WebP.');};image.src=objectUrl;
};
const renderBeforeTeamBranding=render;render=function(){renderBeforeTeamBranding();renderTeamBranding();};render();
