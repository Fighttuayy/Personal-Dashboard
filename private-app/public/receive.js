(()=>{
 const token=location.hash.slice(1);
 // The fragment is sent only in the capability request body, never in an HTTP URL.
 const $=id=>document.getElementById(id);
 async function load(){
  try{
   const response=await fetch('/api/send/shared',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),credentials:'omit'});
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'This link is unavailable.');
   const item=result.item;
   $('receiveTitle').textContent=item.title||item.filename||'A message for you.';
   $('receiveStatus').textContent='Available until '+new Date(item.shareExpiresAt).toLocaleString();
   $('receiveContent').hidden=false;
   if(item.kind==='text'){
    $('receiveMessage').textContent=item.body;$('receiveCopy').hidden=false;
    $('receiveCopy').onclick=async()=>{
     try{await navigator.clipboard.writeText(item.body);$('receiveStatus').textContent='Text copied.';}
     catch{$('receiveStatus').textContent='Select the message to copy it.';}
    };
   }else{
    $('receiveDetails').textContent=(item.size/1048576).toFixed(1)+' MB';
    $('receiveToken').value=token;$('receiveDownload').hidden=false;
   }
  }catch(error){$('receiveStatus').textContent=error.message;}
 }
 void load();
})();
