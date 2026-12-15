function workspaceTeamLogoScale(value){if(value===undefined||value===null)return 100;if(!Number.isInteger(value)||value<50||value>250)throw Error('Logo size must be between 50% and 250%.');return value;}
function workspaceTeamLogo(value){
 if(value===undefined||value===null||value==='')return '';
 if(typeof value!=='string'||value.length>175000)throw Error('Choose a smaller team logo.');
 const match=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);if(!match)throw Error('Team logos must be PNG, JPEG or WebP images.');
 let bytes;try{bytes=atob(match[2]);}catch{throw Error('Invalid team logo.');}
 if(bytes.length>131072)throw Error('Choose a smaller team logo.');
 const valid=match[1]==='png'?bytes.startsWith('\x89PNG\r\n\x1a\n'):match[1]==='jpeg'?bytes.startsWith('\xff\xd8\xff'):bytes.startsWith('RIFF')&&bytes.slice(8,12)==='WEBP';
 if(!valid)throw Error('Invalid team logo.');return value;
}
function emptyWorkspace(){return {schemaVersion:1,tasks:[],events:[],notes:[],wishlist:[],teams:[],categories:[{id:'freelance',name:'Freelance'},{id:'university',name:'University'}],categoryFilter:'all',theme:'dark',dashboardMode:'standard'};}
function workspaceDate(value,optional=false){
 if(optional&&(value===''||value==null))return '';
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error('A deadline or payment date is invalid.');
 const d=new Date(value+'T12:00:00');
 if(Number.isNaN(d.getTime())||d.getFullYear()!==Number(value.slice(0,4))||d.getMonth()+1!==Number(value.slice(5,7))||d.getDate()!==Number(value.slice(8,10)))throw Error('A deadline or payment date is invalid.');
 return value;
}
function workspaceText(value,max,required=false){
 if(value==null)value='';
 if(typeof value!=='string'||value.length>max||(required&&!value.trim()))throw Error('A name or text field is invalid.');
 return value;
}
function workspaceId(value){if(typeof value!=='string'||!/^[-a-zA-Z0-9_]{1,150}$/.test(value)||['__proto__','constructor','prototype'].includes(value))throw Error('A record has an invalid ID.');return value;}
function workspaceColor(value){if(typeof value!=='string'||!/^#[0-9a-fA-F]{6}$/.test(value))throw Error('A work type color is invalid.');return value.toLowerCase();}
function workspaceList(value,max=10000){if(value==null)return [];if(!Array.isArray(value)||value.length>max)throw Error('A collection in this backup is invalid or too large.');return value;}
function workspaceStatus(value){if(!['ยังไม่เริ่ม','กำลังทำ','รอตรวจ','เสร็จแล้ว'].includes(value))throw Error('A task status is invalid.');return value;}
function workspaceTimestamp(value){if(value==null)return new Date().toISOString();if(typeof value!=='string'||Number.isNaN(Date.parse(value)))throw Error('A saved date is invalid.');return new Date(value).toISOString();}
function workspaceAmount(value){if(!['number','string'].includes(typeof value)||!Number.isFinite(Number(value))||Number(value)<0||Number(value)>1e12)throw Error('A payment amount is invalid.');return Number(value);}
function workspaceUnique(items){const ids=new Set();for(const item of items){if(ids.has(item.id))throw Error('This backup contains duplicate record IDs.');ids.add(item.id);}return items;}
function workspaceLink(value){try{const url=new URL(value);if(!['https:','http:'].includes(url.protocol)||url.username||url.password)throw Error();return url.href;}catch(e){throw Error('A team link is invalid. Use an http or https URL.');}}
function workspaceReminder(value){
 if(value==null)return undefined;
 if(typeof value!=='object'||Array.isArray(value)||typeof value.time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(value.time)||![0,30,60,1440,2880,10080].includes(value.minutes))throw Error('A reminder is invalid.');
 return {time:value.time,minutes:value.minutes,...(value.acknowledgedAt?{acknowledgedAt:workspaceTimestamp(value.acknowledgedAt)}:{})};
}
function reminderInstant(entry){return entry.reminder?Date.parse(entry.due+'T'+entry.reminder.time+':00+07:00')-entry.reminder.minutes*60000:null;}
const MAX_TASK_MILESTONES=50;
function taskCalendarEntries(task){
 return [task,...(task.milestones||[]).map(milestone=>({
  ...task, due:milestone.due, name:milestone.name+' · '+task.name, milestoneId:milestone.id,reminder:milestone.reminder
 }))];
}
function classDateMatches(series,date){return date>=series.date&&date<=series.recurrence.until&&series.recurrence.weekdays.includes(new Date(date+'T12:00:00Z').getUTCDay());}
function classOccurrences(series,includeSkipped=false){
 if(!series.recurrence||series.archived)return [];
 const result=[],exceptions=new Map(series.recurrence.exceptions.map(e=>[e.id,e])),excluded=new Set(series.recurrence.excludedDates);
 for(let d=new Date(series.date+'T12:00:00Z'),end=Date.parse(series.recurrence.until+'T12:00:00Z');d.getTime()<=end;d.setUTCDate(d.getUTCDate()+1)){
  const original=d.toISOString().slice(0,10);if(!classDateMatches(series,original))continue;
  const change=exceptions.get(original),skipped=change?.cancelled===true||(!change&&excluded.has(original));if(skipped&&!includeSkipped)continue;
  const time=change?.time??series.time,reminder=change&&Object.hasOwn(change,'reminder')?change.reminder:series.reminder;
  result.push({...series,...change,id:'class_'+series.id+'_'+original,seriesId:series.id,occurrenceDate:original,date:change?.date||original,time,reminder:reminder?{...reminder,time}:undefined,skipped,completed:change?.completed===true,recurrence:undefined});
 }
 return result;
}
function personalCalendarEntries(events=[],includeCompleted=false){return events.filter(e=>!e.archived).flatMap(e=>e.recurrence?classOccurrences(e):[e]).filter(e=>includeCompleted||!e.completed).map(e=>({...e,name:e.title,due:e.date,status:e.completed?'เสร็จแล้ว':'ยังไม่เริ่ม',kind:'personal'}));}
function workspaceRecurrence(value,start){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('A class schedule is invalid.');
 const until=workspaceDate(value.until),span=(Date.parse(until+'T12:00:00Z')-Date.parse(start+'T12:00:00Z'))/86400000;
 if(span<0||span>366)throw Error('Choose a class date range of up to one year.');
 const weekdays=[...new Set(workspaceList(value.weekdays,7))].sort();if(!weekdays.length||weekdays.some(d=>!Number.isInteger(d)||d<0||d>6))throw Error('Choose at least one class day.');
 const excludedDates=[...new Set(workspaceList(value.excludedDates,366).map(d=>workspaceDate(d)))].sort();
 const exceptions=workspaceUnique(workspaceList(value.exceptions,400).map(e=>{
  const time=workspaceTime(e?.time),duration=e?.duration;if(!time||!Number.isInteger(duration)||duration<1||duration>720)throw Error('A class time is invalid.');
  return {id:workspaceDate(e?.id),date:workspaceDate(e?.date),time,duration,location:workspaceText(e?.location,250),cancelled:e?.cancelled===true,completed:e?.completed===true,...(Object.hasOwn(e,'reminder')?{reminder:e.reminder===null?null:workspaceReminder(e.reminder)}:{})};
 }));return {until,weekdays,excludedDates,exceptions};
}
function workspaceTime(value){if(value===''||value==null)return '';if(typeof value!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))throw Error('An event time is invalid.');return value;}
function workspaceTeamLink(link){const type=['slides','delivery','reference','files','other'].includes(link?.type)?link.type:'other';return {id:workspaceId(link?.id),title:workspaceText(link?.title,150,true),url:workspaceLink(link?.url),type};}
function workspaceWorkAccess(value){if(!value||typeof value!=='object'||Array.isArray(value)||!['team','selected'].includes(value.mode))throw Error('Choose who can access this work.');const memberIds=[...new Set(workspaceList(value.memberIds,1000).map(workspaceId))].sort();return {mode:value.mode,memberIds:value.mode==='selected'?memberIds:[]};}
function workspaceTeamTask(task){return {id:workspaceId(task.id),...(Object.hasOwn(task,'access')?{access:workspaceWorkAccess(task.access)}:{}),title:workspaceText(task.title,150,true),due:workspaceDate(task.due),status:workspaceStatus(task.status),assignee:workspaceText(task.assignee,80),description:workspaceText(task.description,5000),milestones:workspaceUnique(workspaceList(task.milestones,200).map(m=>({id:workspaceId(m?.id),title:workspaceText(m?.title,150,true),due:workspaceDate(m?.due),done:m?.done===true}))),notes:workspaceUnique(workspaceList(task.notes,200).map(note=>({id:workspaceId(note?.id),title:workspaceText(note?.title,150,true),body:workspaceText(note?.body,20000)}))),songs:workspaceUnique(workspaceList(task.songs,200).map(song=>({id:workspaceId(song?.id),title:workspaceText(song?.title,150,true),assignee:workspaceText(song?.assignee,80),status:workspaceStatus(song?.status||'ยังไม่เริ่ม'),due:workspaceDate(song?.due,true),stage:workspaceText(song?.stage,80),notes:workspaceText(song?.notes,5000)}))),checklist:workspaceUnique(workspaceList(task.checklist,200).map(check=>({id:workspaceId(check?.id),title:workspaceText(check?.title,250,true),done:check?.done===true,assignee:workspaceText(check?.assignee,80)}))),links:workspaceUnique(workspaceList(task.links,100).map(workspaceTeamLink))};}
function normalizeWorkspace(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||!Array.isArray(raw.tasks))throw Error('Choose a Fortor dashboard JSON backup.');
 if(raw.schemaVersion!=null&&raw.schemaVersion!==1)throw Error('This backup needs a newer version of the dashboard.');
 const result=emptyWorkspace();
 if(raw.categories!=null&&workspaceList(raw.categories,500).length)result.categories=workspaceUnique(raw.categories.map(c=>({id:workspaceId(c.id),name:workspaceText(c.name,40,true),...(c.color==null?{}:{color:workspaceColor(c.color)})})));
 const categoryIds=new Set(result.categories.map(c=>c.id));
 result.tasks=workspaceUnique(workspaceList(raw.tasks).filter(t=>t&&!t.isMock&&!/^mock-fortor-\d+$/.test(String(t.id))).map(t=>{
  const category=workspaceId(t.category||result.categories[0].id);
  if(!categoryIds.has(category)){result.categories.push({id:category,name:category});categoryIds.add(category);}
  const amount=workspaceAmount(t.amount??0),paid=workspaceAmount(t.paid??0);
  if(paid>amount)throw Error('A received amount exceeds the project value.');
  const task={id:workspaceId(t.id),name:workspaceText(t.name,150,true),client:workspaceText(t.client,100),category,due:workspaceDate(t.due),status:workspaceStatus(t.status),amount,paid,paidDate:workspaceDate(t.paidDate,true),notes:workspaceText(t.notes,100000)};
  if(paid>0&&!task.paidDate)throw Error('A paid task is missing its payment date.');
  if(t.reminder!=null)task.reminder=workspaceReminder(t.reminder);
  if(t.previousStatus!=null)task.previousStatus=workspaceStatus(t.previousStatus);
  const milestones=workspaceUnique(workspaceList(t.milestones,MAX_TASK_MILESTONES).map(item=>({
   id:workspaceId(item?.id),name:workspaceText(item?.name,100,true).trim(),due:workspaceDate(item?.due),...(item?.reminder==null?{}:{reminder:workspaceReminder(item.reminder)})
  })));
  if(milestones.length)task.milestones=milestones;
  return task;
 }));
 result.events=workspaceUnique(workspaceList(raw.events).map(e=>{
  const time=workspaceTime(e.time),duration=e.duration??60;
  if(e.recurrence?(!time||!Number.isInteger(duration)||duration<1||duration>720):![15,30,60,90,120,180,240,480].includes(duration))throw Error('An event duration is invalid.');
  const reminder=e.reminder==null?undefined:workspaceReminder(e.reminder);
  if(time&&reminder)reminder.time=time;
  return {id:workspaceId(e.id),title:workspaceText(e.title,150,true).trim(),date:workspaceDate(e.date),time,duration,location:workspaceText(e.location,250),notes:workspaceText(e.notes,20000),completed:e.completed===true,archived:e.archived===true,...(e.recurrence?{recurrence:workspaceRecurrence(e.recurrence,workspaceDate(e.date)),color:workspaceColor(e.color||'#668ddd')}:{ }),...(reminder?{reminder}:{})};
 }));
 if(result.events.filter(e=>e.recurrence).length>50||result.events.reduce((n,e)=>n+(e.recurrence?classOccurrences(e).length:1),0)>5000)throw Error('Too many calendar occurrences. Use a shorter class date range.');
 result.wishlist=workspaceUnique(workspaceList(raw.wishlist,1000).map(item=>({id:workspaceId(item?.id),title:workspaceText(item?.title,150,true).trim(),price:item?.price==null||item.price===''?null:workspaceAmount(item.price),url:item?.url?workspaceLink(workspaceText(item.url,2000)):'',notes:workspaceText(item?.notes,5000),priority:['high','normal','low'].includes(item?.priority)?item.priority:'normal',acquired:item?.acquired===true,updatedAt:workspaceTimestamp(item?.updatedAt)})));
 result.notes=workspaceUnique(workspaceList(raw.notes).map(n=>({id:workspaceId(n.id),title:workspaceText(n.title,120,true),body:workspaceText(n.body,20000),...(n.bodyFormat==='markdown'?{bodyFormat:'markdown'}:{}),updatedAt:workspaceTimestamp(n.updatedAt)})));
 result.teams=workspaceUnique(workspaceList(raw.teams,500).map(team=>({
  id:workspaceId(team.id),name:workspaceText(team.name,80,true),logo:workspaceTeamLogo(team.logo),logoLight:workspaceTeamLogo(team.logoLight),logoScale:workspaceTeamLogoScale(team.logoScale),description:workspaceText(team.description,1000),updatedAt:workspaceTimestamp(team.updatedAt),
  tasks:workspaceUnique(workspaceList(team.tasks).map(workspaceTeamTask)),
  notes:workspaceUnique(workspaceList(team.notes).map(n=>({id:workspaceId(n.id),title:workspaceText(n.title,150,true),body:workspaceText(n.body,20000),...(n.bodyFormat==='markdown'?{bodyFormat:'markdown'}:{})}))),
  links:workspaceUnique(workspaceList(team.links).map(l=>({id:workspaceId(l.id),title:workspaceText(l.title,150,true),url:workspaceLink(l.url)})))
 })));
 result.theme=raw.theme==='light'?'light':'dark';
 result.dashboardMode=['standard','todo','board','display'].includes(raw.dashboardMode)?raw.dashboardMode:'standard';
 result.categoryFilter=categoryIds.has(raw.categoryFilter)?raw.categoryFilter:'all';
 if(result.teams.some(t=>t.id===raw.selectedTeamId))result.selectedTeamId=raw.selectedTeamId;
 return result;
}

export {emptyWorkspace,normalizeWorkspace,workspaceDate,workspaceId,taskCalendarEntries,reminderInstant,personalCalendarEntries,classDateMatches,classOccurrences};
