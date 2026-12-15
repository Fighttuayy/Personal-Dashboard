import {HttpError} from './security.mjs';

export const workPolicy=task=>task.access||{mode:'team',memberIds:[]};
export function canReadWork(task,userId,role){
 if(role==='owner')return true;
 if(!['editor','viewer'].includes(role))return false;
 const access=workPolicy(task);return access.mode==='team'||access.mode==='selected'&&Array.isArray(access.memberIds)&&access.memberIds.includes(userId);
}
export function scopedTeam(row,userId){
 if(row.role==='owner')return row;
 return {...row,data:{...row.data,tasks:(row.data.tasks||[]).filter(task=>canReadWork(task,userId,row.role))}};
}
// A member submits only their visible subset. Hidden work must survive every save unchanged.
export function scopedTeamWrite(previous,safe,raw,userId,role,memberIds=[]){
 const existing=new Map(previous.tasks.map(t=>[t.id,t])),incoming=new Map((raw.tasks||[]).map(t=>[t.id,t]));
 for(const task of safe.tasks){
  const before=existing.get(task.id),sent=incoming.get(task.id);
  if(before&&!canReadWork(before,userId,role))throw new HttpError(403,'You cannot modify this work.');
  if(before&&!Object.hasOwn(sent,'access')){if(Object.hasOwn(before,'access'))task.access=structuredClone(before.access);else delete task.access;}
  if(role!=='owner'){
   if(before&&JSON.stringify(workPolicy(before))!==JSON.stringify(workPolicy(task)))throw new HttpError(403,'Only the team owner can change work access.');
   if(!before)task.access={mode:'selected',memberIds:[userId]};
  }else if(task.access?.mode==='selected'&&(!before||JSON.stringify(workPolicy(before))!==JSON.stringify(workPolicy(task)))){
   const allowed=new Set(memberIds);if(task.access.memberIds.some(id=>!allowed.has(id)))throw new HttpError(400,'Choose current team members only. Refresh the member list.');
  }
 }
 if(role!=='owner'){
  const changed=new Map(safe.tasks.map(t=>[t.id,t]));
  safe.tasks=previous.tasks.flatMap(t=>!canReadWork(t,userId,role)?[t]:changed.has(t.id)?[changed.get(t.id)]:[]).concat(safe.tasks.filter(t=>!existing.has(t.id)));
 }
 return safe;
}
