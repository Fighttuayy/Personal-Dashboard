const $=id=>document.getElementById(id), KEY='redline.workspace.v1';
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const now=new Date(),today=iso(now),money=n=>new Intl.NumberFormat('en-GB',{maximumFractionDigits:2}).format(n), dateLabel=s=>new Date(s+'T00:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'2-digit'});
const cloudBootstrap=JSON.parse(document.getElementById('workspaceBootstrap').textContent);
let state=emptyWorkspace(),storageAvailable=true,storageReadFailed=false;
if(cloudBootstrap.personal)Object.assign(state,cloudBootstrap.personal.data);
state.teams=cloudBootstrap.teams.map(team=>team.data);state=normalizeWorkspace(state);
let displayFocus=false;
let displayBlackBackground=false;
let displayTextBrightness=100;
let view=cloudBootstrap.user.isOwner?'overview':'teams', editing=null, calendarDate=new Date(now.getFullYear(),now.getMonth(),1);
const statuses=['ยังไม่เริ่ม','กำลังทำ','รอตรวจ','เสร็จแล้ว'];
const statusLabels={"ยังไม่เริ่ม":"Not started","กำลังทำ":"In progress","รอตรวจ":"In review","เสร็จแล้ว":"Done"};
if(!Array.isArray(state.categories)||!state.categories.length)state.categories=[{id:'freelance',name:'Freelance'},{id:'university',name:'University'}];
const categoryLabels=Object.fromEntries(state.categories.map(c=>[c.id,c.name]));
state.tasks=state.tasks.map(t=>{let id=t.category||state.categories[0].id;if(!categoryLabels[id]){state.categories.push({id,name:id});categoryLabels[id]=id;}return {...t,category:id};});
if(state.categoryFilter!=='all'&&!categoryLabels[state.categoryFilter])state.categoryFilter='all';
const scopedTasks=()=>state.tasks.filter(t=>state.categoryFilter==='all'||t.category===state.categoryFilter);
const typePalette=[['Rose','#d65b78'],['Orange','#e08a40'],['Gold','#c5a63b'],['Green','#469d80'],['Blue','#598de0'],['Violet','#a47bdb']];
function categoryColor(id){const stored=state.categories.find(c=>c.id===id)?.color;if(/^#[0-9a-f]{6}$/i.test(stored||''))return stored;if(id==='university')return '#a47bdb';if(id==='freelance')return '#d65b78';let hash=0;for(const char of String(id))hash=(hash*31+char.charCodeAt(0))>>>0;return typePalette[hash%typePalette.length][1];}
function categoryStyle(id){const color=categoryColor(id),rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)).join(',');return '--type-color:'+color+';--type-rgb:'+rgb;}
const typeBadge=t=>'<span class="type-tag" style="'+categoryStyle(t.category)+'">'+esc(categoryLabels[t.category]||'Unassigned')+'</span>';

function statusSelect(t){return '<select class="status-select '+statusClass(t.status)+'" data-status="'+esc(t.id)+'" aria-label="Status: '+esc(t.name)+'">'+statuses.map(s=>'<option value="'+s+'" '+(t.status===s?'selected':'')+'>'+statusLabels[s]+'</option>').join('')+'</select>';}
function statusClass(s){return {'กำลังทำ':'progress','รอตรวจ':'review','เสร็จแล้ว':'done'}[s]||'pending';}
const paths={expand:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',collapse:'<path d="M3 8h5V3m8 0v5h5M8 21v-5H3m13 5v-5h5"/>',overview:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',tasks:'<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18M8 15h1m6 0h1m-8 3h1"/>',income:'<path d="M3 17l6-6 4 4 8-10M15 5h6v6"/>',checklist:'<path d="M3 6l2 2 3-4m-5 9 2 2 3-4m-5 9 2 2 3-4M12 6h9m-9 7h9m-9 7h9"/>',board:'<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="10" rx="1.5"/><rect x="17" y="4" width="4" height="13" rx="1.5"/>',upload:'<path d="M12 17V3m-4 4 4-4 4 4M4 16v4h16v-4"/>',download:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',plus:'<path d="M12 5v14M5 12h14"/>',arrow:'<path d="M6 18 18 6M6 6h12v12"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',left:'<path d="m14 6-6 6 6 6"/>',right:'<path d="m10 6 6 6-6 6"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',moon:'<path d="M20 14A8.5 8.5 0 0 1 10 4a8.5 8.5 0 1 0 10 10Z"/>'};
const icon=n=>`<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">${paths[n]||paths.tasks}</svg>`;
document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon));
if(!['standard','todo','board','display'].includes(state.dashboardMode))state.dashboardMode='standard';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const days=s=>Math.round((new Date(s+'T00:00:00')-new Date(today+'T00:00:00'))/86400000);
function toast(t){$('toast').textContent=t;$('toast').classList.add('show');clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3000)}
function save(){if(window.cloudReady&&typeof queueCloudSave==='function')queueCloudSave();return true;}
function applyTheme(){document.body.classList.toggle('light',state.theme==='light');$('theme').innerHTML=icon(state.theme==='light'?'moon':'sun')+`<span>${state.theme==='light'?'Dark mode':'Light mode'}</span>`;$('theme').setAttribute('aria-label',state.theme==='light'?'Switch to dark mode':'Switch to light mode');}
function deductionNote(amount){return '<div class="net-deduction">After 3% deduction · ฿'+money(Math.round(amount*97)/100)+'</div>';}
const currentIncomeMonth = now.getFullYear() * 12 + now.getMonth();
let customIncomeRange = [currentIncomeMonth - 5, currentIncomeMonth];

function incomeMonthKey(index) {
 const year = String(Math.floor(index / 12)).padStart(4, '0');
 const month = String(index % 12 + 1).padStart(2, '0');
 return year + '-' + month;
}

function incomeMonthIndex(value) {
 if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value) || value.startsWith('0000')) return NaN;
 return Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7)) - 1;
}

const incomeModes = {
 all:'Received + expected',
 received:'Received',
 outstanding:'All unpaid',
 awaiting:'Completed · awaiting payment',
 unfinished:'Unfinished · unpaid'
};

function incomeEntries(tasks, mode) {
 const entries = [];
 for (const task of tasks) {
  if ((mode === 'all' || mode === 'received') && task.paid > 0) {
   entries.push({task, date:task.paidDate, amount:task.paid, received:true});
  }
  const balance = task.amount - task.paid;
  const done = task.status === 'เสร็จแล้ว';
  if (balance > 0 && (mode === 'all' || mode === 'outstanding' ||
   (mode === 'awaiting' && done) || (mode === 'unfinished' && !done))) {
   entries.push({task, date:task.due, amount:balance, received:false});
  }
 }
 return entries;
}

function renderIncomeChart(tasks, mode) {
 const period = $('incomePeriod').value;
 const ranges = {
  year: [now.getFullYear() * 12, now.getFullYear() * 12 + 11],
  six: [currentIncomeMonth - 5, currentIncomeMonth],
  month: [currentIncomeMonth, currentIncomeMonth],
  custom: customIncomeRange
 };
 const [start, end] = ranges[period] || ranges.six;
 const step = Math.ceil((end - start + 1) / 12);
 const values = Array(Math.ceil((end - start + 1) / step)).fill(0);
 const entries = incomeEntries(tasks, mode).filter(entry => {
  const month = incomeMonthIndex(entry.date?.slice(0, 7) || '');
  if (!(month >= start && month <= end)) return false;
  values[Math.floor((month - start) / step)] += entry.amount;
  return true;
 });
 const max = Math.max(...values, 1);
 const showYear = Math.floor(start / 12) !== Math.floor(end / 12);
 const monthLabel = (index, year) => new Date(incomeMonthKey(index) + '-01T12:00:00')
  .toLocaleDateString('en-GB', {month:'short', ...(year ? {year:'2-digit'} : {})});
 $('chart').innerHTML = values.map((value, i) => {
  const first = start + i * step;
  const last = Math.min(end, first + step - 1);
  const label = monthLabel(first, showYear);
  const detail = first === last ? monthLabel(first, true) : monthLabel(first, true) + ' – ' + monthLabel(last, true);
  return `<div class="bar-col" title="${esc(detail)} · ฿${money(value)}"><div class="bar" style="height:${Math.max(1,value/max*82)}%"><b>${money(value)}</b></div><span>${esc(label)}</span></div>`;
 }).join('');
 const total = values.reduce((sum, value) => sum + value, 0);
 $('chartTotal').innerHTML = '<small>฿</small>' + money(total) + deductionNote(total);
 $('incomeRange').hidden = period !== 'custom';
 $('incomeGrouping').hidden = step === 1;
 $('incomeGrouping').textContent = 'Bars group up to ' + step + ' months each.';
 $('incomeLegend').textContent = incomeModes[mode];
 return entries;
}

$('incomeFrom').value = incomeMonthKey(customIncomeRange[0]);
$('incomeTo').value = incomeMonthKey(customIncomeRange[1]);
$('incomePeriod').onchange = () => render();
$('incomeMode').onchange = () => render();
$('incomeRange').oninput = () => $('incomeTo').setCustomValidity('');
$('incomeRange').onsubmit = event => {
 event.preventDefault();
 const from = incomeMonthIndex($('incomeFrom').value);
 const to = incomeMonthIndex($('incomeTo').value);
 const message = !Number.isFinite(from) || !Number.isFinite(to) ? 'Enter both months as YYYY-MM.'
  : from > to ? 'The end month must be on or after the start month.' : '';
 $('incomeTo').setCustomValidity(message);
 if (!$('incomeTo').reportValidity()) return;
 customIncomeRange = [from, to];
 render();
};

function render(){syncCategoryControls();applyTheme();$('categoryFilter').value=state.categoryFilter;$('taskCount').textContent=state.tasks.filter(t=>t.status!=='เสร็จแล้ว').length;
 const scoped=scopedTasks(),finance=scoped;
 const active=scoped.filter(t=>t.status!=='เสร็จแล้ว'),currentMonth=today.slice(0,7),received=finance.filter(t=>t.paidDate?.startsWith(currentMonth)).reduce((a,t)=>a+t.paid,0),outstanding=finance.reduce((a,t)=>a+Math.max(0,t.amount-t.paid),0);
 const cards=[['Open tasks',active.length,'tasks','tasks'],['Due this week',active.filter(t=>days(t.due)>=0&&days(t.due)<=7).length,'tasks','calendar'],['Received this month','฿'+money(received),'','income',received],['Outstanding','฿'+money(outstanding),'','income',outstanding]];
 $('stats').innerHTML=cards.map(([label,value,unit,symbol,netBase])=>`<div class="stat"><div class="stat-top">${label}<span>${icon(symbol)}</span></div><strong>${value}<em>${unit}</em></strong>${netBase===undefined?'':deductionNote(netBase)}</div>`).join('');
 const isIncome = view === 'income';
 $('incomeModeControl').hidden = !isIncome;
 const entries = renderIncomeChart(finance, isIncome ? $('incomeMode').value : 'received');
 // A partial payment can contribute both amounts. Prefer the due date for the single task row.
 const incomeRows = new Map(entries.map(entry=>[entry.task.id,entry]));
 const tableTasks = isIncome ? [...incomeRows.values()].sort((a,b)=>
  Number(a.received)-Number(b.received) ||
  (a.received ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date))
 ).map(entry=>entry.task) : scoped;
 $('taskDateHeading').textContent = isIncome ? 'Payment / due date' : 'Due date';
 $('deadlines').innerHTML=active.sort((a,b)=>a.due.localeCompare(b.due)).slice(0,3).map(t=>{let d=new Date(t.due+'T00:00:00'),n=days(t.due);return `<div class="deadline" role="button" tabindex="0" data-id="${t.id}"><div class="date-box"><b>${d.getDate()}</b><small>${d.toLocaleDateString('en-GB',{month:'short'})}</small></div><div class="deadline-info"><b>${esc(t.name)}</b><small>${esc(t.client||'Personal project')}</small></div><span class="days ${n<=2?'urgent':''}">${n<0?-n+'d overdue':n===0?'Today':n===1?'Tomorrow':'In '+n+'d'}</span></div>`}).join('')||'<div class="empty">No upcoming deadlines</div>';
 $('overview').classList.toggle('hidden',view!=='overview'&&view!=='income');$('workPanel').classList.toggle('hidden',view==='calendar');$('calendarPanel').classList.toggle('hidden',view!=='calendar');
 const mode=view==='overview'?state.dashboardMode:'standard';
 $('displayView').classList.toggle('hidden',mode!=='display');$('workPanel').classList.toggle('hidden',view==='calendar'||mode==='display');$('overview').classList.toggle('hidden',mode==='display'||(view!=='overview'&&view!=='income'));document.body.classList.toggle('layout-display',mode==='display');if(mode==='display')renderDisplay();
 $('listTitle').textContent=view==='income'?'Income by task':mode==='todo'?'To-do list':mode==='board'?'Task board':'All tasks';
 const names={overview:'Overview',tasks:'All tasks',calendar:'Calendar',income:'Income'};$('crumb').textContent=names[view];$('pageTitle').textContent=names[view];
 $('overviewToolbar').classList.toggle('hidden',view!=='overview');$('analytics').classList.toggle('hidden',mode!=='standard');
 $('standardTable').classList.toggle('hidden',mode!=='standard');$('todoView').classList.toggle('hidden',mode!=='todo');$('boardView').classList.toggle('hidden',mode!=='board');$('workPanel').classList.toggle('board-view',mode==='board');
 document.body.classList.toggle('layout-todo',view==='overview'&&mode==='todo');document.body.classList.toggle('layout-board',view==='overview'&&mode==='board');
 document.querySelectorAll('[data-layout]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.layout===mode)));
 const q=$('search').value.toLowerCase(),filter=$('filter').value;const rows=tableTasks.filter(t=>(t.name+' '+t.client).toLowerCase().includes(q)&&(filter==='all'||t.status===filter));
 if (!isIncome) rows.sort((a,b)=>(a.status==='เสร็จแล้ว')-(b.status==='เสร็จแล้ว')||a.due.localeCompare(b.due));
 $('taskRows').innerHTML=rows.map(t=>`<tr data-id="${t.id}" tabindex="0" aria-label="Edit ${esc(t.name)}"><td><span class="task-name">${esc(t.name)}</span><span class="task-client">${esc(t.client||'Personal project')}</span></td><td>${typeBadge(t)}</td><td>${statusSelect(t)}</td><td class="${!isIncome&&days(t.due)<0&&t.status!=='เสร็จแล้ว'?'overdue':''}">${dateLabel(isIncome ? incomeRows.get(t.id).date : t.due)}</td><td class="money">฿${money(t.amount)}</td><td class="paid">฿${money(t.paid)}${isIncome ? '<span class="task-client">' + (t.amount > t.paid ? '฿' + money(t.amount - t.paid) + ' outstanding' : 'Paid in full') + '</span>' : ''}</td><td class="row-arrow"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg></td></tr>`).join('')||'<tr><td colspan="7" class="empty">No tasks found</td></tr>';$('rowCount').textContent=`${rows.length} / ${tableTasks.length}`;renderFocusViews(rows,mode);renderCalendar();if(typeof refreshSelects==='function')refreshSelects();}
function badge(status){return `<span class="badge ${{'กำลังทำ':'progress','รอตรวจ':'review','เสร็จแล้ว':'done'}[status]||''}">${statusLabels[status]||esc(status)}</span>`;}
function renderFocusViews(rows,mode){
 if(mode==='todo'){
 const done=rows.filter(t=>t.status==='เสร็จแล้ว').length,percent=rows.length?Math.round(done/rows.length*100):0;
 const groups=[['Overdue',rows.filter(t=>t.status!=='เสร็จแล้ว'&&days(t.due)<0)],['Today',rows.filter(t=>t.status!=='เสร็จแล้ว'&&days(t.due)===0)],['Up next',rows.filter(t=>t.status!=='เสร็จแล้ว'&&days(t.due)>0)],['Completed',rows.filter(t=>t.status==='เสร็จแล้ว')]];
 $('todoView').innerHTML=`<div class="focus-summary"><p><b>${done}</b> / ${rows.length} completed</p><div class="progress-track" role="progressbar" aria-label="Task progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><span style="width:${percent}%"></span></div></div>`+groups.filter(([,tasks])=>tasks.length).map(([label,tasks])=>`<section class="todo-group"><div class="todo-group-title">${label}<small>${tasks.length}</small></div>${tasks.map(t=>`<div class="todo-row ${t.status==='เสร็จแล้ว'?'completed':''}"><input class="task-check" type="checkbox" data-complete="${t.id}" aria-label="Complete: ${esc(t.name)}" ${t.status==='เสร็จแล้ว'?'checked':''}><button class="todo-detail" data-id="${t.id}"><b>${esc(t.name)}</b><small>${esc(t.client||'Personal project')} · ${esc(categoryLabels[t.category])}</small></button>${badge(t.status)}<span class="todo-date ${days(t.due)<0&&t.status!=='เสร็จแล้ว'?'overdue':''}">${dateLabel(t.due)}</span><span class="todo-amount">฿${money(t.amount)}</span></div>`).join('')}</section>`).join('')+(rows.length?'':'<div class="empty">No tasks found</div>');
 }
 if(mode==='board')$('boardView').innerHTML=statuses.map(s=>{const tasks=rows.filter(t=>t.status===s);return `<section class="board-column"><div class="column-head">${badge(s)}<small>${tasks.length}</small></div>${tasks.map(t=>`<article class="board-card"><button class="card-edit" data-id="${t.id}"><b>${esc(t.name)}</b><small>${esc(t.client||'Personal project')}</small></button><div class="card-type">${typeBadge(t)}</div><div class="card-meta"><span class="${days(t.due)<0&&t.status!=='เสร็จแล้ว'?'overdue':''}">${dateLabel(t.due)}</span><span>฿${money(t.amount)}</span></div>${statusSelect(t)}</article>`).join('')||'<div class="column-empty">No tasks</div>'}</section>`}).join('');
}
function animateView(){const target=$('workPanel');target.classList.remove('view-enter');void target.offsetWidth;target.classList.add('view-enter');}
function setLayout(mode){if(!['standard','todo','board','display'].includes(mode))return;state.dashboardMode=mode;save();render();animateView();}
function changeTaskStatus(id,status){const t=state.tasks.find(t=>t.id===id);if(!t||!statuses.includes(status))return;if(status==='เสร็จแล้ว'&&t.status!=='เสร็จแล้ว')t.previousStatus=t.status;t.status=status;save();render();}
function renderCalendar(){
 const year=calendarDate.getFullYear(), month=calendarDate.getMonth();
 const first=new Date(year,month,1).getDay(), count=new Date(year,month+1,0).getDate();
 const byDate=new Map();
 for(const entry of [...scopedTasks().flatMap(taskCalendarEntries),...personalCalendarEntries(state.events||[],true)]){
  if(!byDate.has(entry.due))byDate.set(entry.due,[]);
  byDate.get(entry.due).push(entry);
 }
 for(const list of byDate.values())list.sort((a,b)=>(a.time||'').localeCompare(b.time||''));
 const eventButton=entry=>entry.kind==='personal'?'<button type="button" class="cal-task cal-personal '+(entry.seriesId?'cal-class ':'')+(entry.completed?'cal-event-done':'')+'" '+(entry.seriesId?'data-class-series="'+esc(entry.seriesId)+'" data-class-date="'+esc(entry.occurrenceDate)+'" style="--type-color:'+esc(entry.color)+';--type-rgb:'+esc([1,3,5].map(i=>parseInt(entry.color.slice(i,i+2),16)).join(','))+'"':'data-personal-event="'+esc(entry.id)+'"')+' title="'+esc(entry.name)+'">'+esc(entry.time?entry.time+' · ':'')+esc(entry.name)+'</button>':'<button type="button" class="cal-task '+(entry.milestoneId?'cal-milestone':'')+'" style="'+categoryStyle(entry.category)+'" data-id="'+esc(entry.id)+'" title="'+esc(entry.name)+'">'+esc(entry.name)+'</button>';
 $('monthTitle').textContent=calendarDate.toLocaleDateString('en-GB',{month:'long',year:'numeric'});
 let grid=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day=>'<div class="weekday">'+day+'</div>').join('');
 let agenda='';
 for(let i=0;i<Math.ceil((first+count)/7)*7;i++){
  const day=i-first+1;
  if(day<1||day>count){grid+='<div class="cal-day"></div>';continue;}
  const date=new Date(year,month,day), key=iso(date);
  const events=(byDate.get(key)||[]).map(eventButton).join('');
  grid+='<div class="cal-day '+(key===today?'today':'')+'"><button type="button" class="cal-day-add" data-event-date="'+key+'" aria-label="Add event on '+key+'">'+day+' <span aria-hidden="true">＋</span></button>'+events+'</div>';
  if(events){
   const label=date.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'});
   agenda+='<section class="agenda-day"><h3><time datetime="'+key+'">'+label+'</time>'+(key===today?' <span>Today</span>':'')+'</h3>'+events+'</section>';
  }
 }
 $('calendar').innerHTML=grid;
 $('mobileAgenda').innerHTML=agenda||'<p class="empty">No plans this month. Add an event or choose a date.</p>';
 $('calendarLegend').innerHTML=state.categories.filter(c=>state.categoryFilter==='all'||c.id===state.categoryFilter).map(c=>typeBadge({category:c.id})).join('')+'<span class="type-tag cal-personal-key">Personal plans</span><span class="type-tag cal-class-key">Classes</span>';
}
function updatePaymentFields() {
 const task = state.tasks.find(t => t.id === editing);
 const partial = task && task.paid > 0 && task.paid < task.amount;
 const fullyPaid = $('paid').checked && Number($('amount').value) > 0;
 $('paymentDateField').hidden = !fullyPaid;
 $('paidDate').required = fullyPaid;
 $('paidDate').disabled = !fullyPaid;
 if (fullyPaid && !$('paidDate').value) $('paidDate').value = today;
 $('partialPaymentNote').hidden = !partial || fullyPaid;
 $('partialPaymentNote').textContent = partial ? 'Previously received: ฿' + money(task.paid) + '. Mark paid in full when the balance arrives.' : '';
 $('amount').setCustomValidity('');
}
function openEditor(id) {
 editing = id || null;
 const task = state.tasks.find(t => t.id === id);
 $('taskForm').reset();
 setReminderFields($('taskReminder'),task?.reminder);
 $('taskMilestones').replaceChildren();
 for(const milestone of task?.milestones||[]) addTaskMilestone(milestone);
 $('addTaskMilestone').disabled=$('taskMilestones').children.length>=MAX_TASK_MILESTONES;
 $('modalTitle').textContent = task ? 'Task details' : 'New task';
 const defaults = {category:state.categories[0].id,due:today,status:'ยังไม่เริ่ม',amount:0};
 for (const key of ['name','client','category','due','status','amount','paidDate','notes']) $(key).value = task?.[key] ?? defaults[key] ?? '';
 $('paid').checked = Boolean(task && task.amount > 0 && task.paid >= task.amount);
 updatePaymentFields();
 $('delete').classList.toggle('hidden', !task);
 $('editor').showModal();
 if (typeof refreshSelects === 'function') refreshSelects();
}
function addTaskMilestone(milestone={}) {
 const list=$('taskMilestones');
 if(list.children.length>=MAX_TASK_MILESTONES)return;
 const row=document.createElement('div');
 row.className='task-milestone';
 row.dataset.milestoneId=milestone.id||crypto.randomUUID();
 row.innerHTML='<label>Milestone name<input required maxlength="100" placeholder="e.g. Send first draft"></label><label>Date<input required type="date"></label><button type="button" class="icon-button" aria-label="Remove milestone">×</button>';
 const [name,due]=row.querySelectorAll('input');
 name.value=milestone.name||'';
 due.value=milestone.due||'';
 name.oninput=()=>name.setCustomValidity('');
 const reminder=document.createElement('div');reminder.className='reminder-fields';row.append(reminder);setReminderFields(reminder,milestone.reminder);
 row.querySelector('button').onclick=()=>{
  row.remove();
  $('addTaskMilestone').disabled=false;
  $('addTaskMilestone').focus();
 };
 list.append(row);
 $('addTaskMilestone').disabled=list.children.length>=MAX_TASK_MILESTONES;
 return name;
}
$('addTaskMilestone').onclick=()=>addTaskMilestone()?.focus();
$('paid').addEventListener('change', () => {
 const task = state.tasks.find(t => t.id === editing);
 if ($('paid').checked && task?.paid > 0 && task.paid < task.amount) $('paidDate').value = today;
 updatePaymentFields();
});
$('amount').addEventListener('input', updatePaymentFields);
$('taskForm').addEventListener('submit', event => {
 event.preventDefault();
 const previous = state.tasks.find(t => t.id === editing);
 const amount = Number($('amount').value), name = $('name').value.trim();
 if (!name) { $('name').focus(); return; }
 const milestones=[];
 for(const row of $('taskMilestones').children){
  const [label,due]=row.querySelectorAll('input');
  if(!label.value.trim()){
   label.setCustomValidity('Enter a milestone name.');
   label.reportValidity();
   return;
  }
  const reminder=readReminderFields(row.querySelector('.reminder-fields'));
  milestones.push({id:row.dataset.milestoneId,name:label.value.trim(),due:due.value,...(reminder?{reminder}:{})});
 }
 const partial = previous && previous.paid > 0 && previous.paid < previous.amount ? previous.paid : 0;
 const fullyPaid = $('paid').checked && amount > 0;
 const paid = fullyPaid ? amount : partial;
 if (!Number.isFinite(amount) || amount < paid || amount > 1e12) {
  $('amount').setCustomValidity('Enter a valid project value at least as large as the amount already received.');
  $('amount').reportValidity();
  return;
 }
 const task = {
  ...previous, id:editing || crypto.randomUUID(), name,
  category:categoryLabels[$('category').value] ? $('category').value : state.categories[0].id,
  client:$('client').value.trim(), due:$('due').value, status:$('status').value,
  amount, paid, paidDate:fullyPaid ? $('paidDate').value : partial ? previous.paidDate : '',
  notes:$('notes').value
 };
 const reminder=readReminderFields($('taskReminder'));
 if(reminder)task.reminder=reminder;else delete task.reminder;
 if(milestones.length)task.milestones=milestones;
 else delete task.milestones;
 if (editing) state.tasks = state.tasks.map(t => t.id === editing ? task : t);
 else state.tasks.push(task);
 save();
 $('editor').close();
 render();
 if (storageAvailable) toast('Task saved');
});
$('add').onclick=()=>openEditor();$('close').onclick=()=>$('editor').close();$('delete').onclick=()=>{if(!confirm('Delete this task and its payment details?'))return;state.tasks=state.tasks.filter(t=>t.id!==editing);save();$('editor').close();render();toast('Task deleted')};
let themeTransition=null;
$('theme').onclick=()=>{if(themeTransition)return;const change=()=>{state.theme=state.theme==='light'?'dark':'light';applyTheme();save();};if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&typeof document.startViewTransition==='function'){themeTransition=document.startViewTransition(change);themeTransition.finished.catch(()=>{}).finally(()=>{themeTransition=null;});}else{change();if(!matchMedia('(prefers-reduced-motion: reduce)').matches){document.body.classList.remove('theme-fading');void document.body.offsetWidth;document.body.classList.add('theme-fading');setTimeout(()=>document.body.classList.remove('theme-fading'),450);}}};
function navigate(next){view=next;document.querySelectorAll('[data-view]').forEach(x=>x.classList.toggle('active',x.dataset.view===next));render();animateView();}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>navigate(b.dataset.view));document.querySelectorAll('[data-layout]').forEach(b=>b.onclick=()=>setLayout(b.dataset.layout));document.querySelector('.brand').onclick=e=>{e.preventDefault();navigate('overview')};$('search').oninput=render;$('filter').onchange=render;$('categoryFilter').onchange=()=>{state.categoryFilter=$('categoryFilter').value;save();render()};
document.addEventListener('change',e=>{if(e.target.matches('[data-complete]')){const t=state.tasks.find(x=>x.id===e.target.dataset.complete);if(t)changeTaskStatus(t.id,e.target.checked?'เสร็จแล้ว':statuses.includes(t.previousStatus)&&t.previousStatus!=='เสร็จแล้ว'?t.previousStatus:'ยังไม่เริ่ม');}if(e.target.matches('[data-status]'))changeTaskStatus(e.target.dataset.status,e.target.value);});
document.addEventListener('click',e=>{if(e.target.closest('[data-status]'))return;const row=e.target.closest('[data-id]');if(row)openEditor(row.dataset.id)});document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-id]')){e.preventDefault();openEditor(e.target.dataset.id)}});
$('prevMonth').onclick=()=>{calendarDate.setDate(1);calendarDate.setMonth(calendarDate.getMonth()-1);renderCalendar()};$('nextMonth').onclick=()=>{calendarDate.setDate(1);calendarDate.setMonth(calendarDate.getMonth()+1);renderCalendar()};
$('export').onclick=()=>{const blob=new Blob([JSON.stringify({...normalizeWorkspace(state),exportedAt:new Date().toISOString()},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`fortor-backup-${today}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Backup exported')};
$('today').textContent=now.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'});render();$('saveState').textContent='Connecting…';

function renderDisplay(){
 const displayDay=iso(new Date()),displayDays=value=>Math.round((new Date(value+'T00:00:00')-new Date(displayDay+'T00:00:00'))/86400000);
 const tasks=scopedTasks(),open=tasks.filter(t=>t.status!=='เสร็จแล้ว').sort((a,b)=>a.due.localeCompare(b.due)),dueToday=open.filter(t=>displayDays(t.due)===0),overdue=open.filter(t=>displayDays(t.due)<0),done=tasks.length-open.length;
 const urgent=open.filter(t=>displayDays(t.due)<=0),priority=urgent.length?urgent:open.filter(t=>t.due===open[0]?.due),priorityIds=new Set(priority.map(t=>t.id)),remaining=open.filter(t=>!priorityIds.has(t.id));
 const lane=(label,list)=>'<section class="display-lane"><div class="display-lane-head"><h2>'+label+'</h2><span>'+list.length+'</span></div>'+list.slice(0,6).map(t=>'<button class="display-task" data-id="'+esc(t.id)+'"><div><b>'+esc(t.name)+'</b><small>'+esc(t.client||'Personal project')+' · '+esc(categoryLabels[t.category])+'</small></div><div class="display-task-meta">'+badge(t.status)+'<time class="'+(displayDays(t.due)<0?'overdue':'')+'">'+dateLabel(t.due)+'</time></div></button>').join('')+(list.length>6?'<div class="display-more">+'+(list.length-6)+' more in All tasks</div>':'')+(list.length?'':'<div class="display-empty">All clear</div>')+'</section>';
 $('displayView').innerHTML='<div class="display-controls"><span>DISPLAY</span><div><span class="fullscreen-hint">Esc to exit</span><label id="displayTextBrightnessControl" class="display-text-brightness" hidden><span>Text brightness</span><input id="displayTextBrightness" type="range" min="40" max="100" step="1" value="100"><output id="displayTextBrightnessValue" for="displayTextBrightness">100%</output></label><button class="fullscreen-button" id="displayBlackBackground" type="button" aria-pressed="false" hidden>Black background</button><button class="fullscreen-button" id="displayFullscreen" type="button" aria-pressed="false">Full screen <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg></button></div></div><div class="display-top"><div><div class="display-eyebrow"><i></i> WORKSPACE / LIVE</div><div class="display-clock" id="displayClock"></div><div class="display-date" id="displayDate"></div></div><div class="display-score"><strong>'+done+'<span> / '+tasks.length+'</span></strong><small>tasks completed</small><div class="progress-track"><span style="width:'+(tasks.length?Math.round(done/tasks.length*100):0)+'%"></span></div></div></div><div class="display-metrics"><div><strong>'+open.length+'</strong><span>Open tasks</span></div><div><strong>'+dueToday.length+'</strong><span>Due today</span></div><div><strong>'+overdue.length+'</strong><span>Overdue</span></div><div><strong>'+open.filter(t=>t.status==='รอตรวจ').length+'</strong><span>In review</span></div></div><div class="display-grid">'+lane('Priority',priority)+lane('In progress',remaining.filter(t=>t.status==='กำลังทำ'))+lane('Up next',remaining.filter(t=>t.status!=='กำลังทำ'))+'</div>';updateDisplayClock();$('displayFullscreen').onclick=toggleDisplayFullscreen;$('displayBlackBackground').onclick=toggleDisplayBlackBackground;$('displayTextBrightness').oninput=updateDisplayTextBrightness;syncDisplayFullscreen();
}
function updateDisplayClock(){const clock=$('displayClock');if(!clock)return;const d=new Date();clock.textContent=d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit'});$('displayDate').textContent=d.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'});}
if(typeof setInterval==='function')setInterval(()=>{if(view!=='overview'||state.dashboardMode!=='display')return;if(iso(new Date())!==today&&document.fullscreenElement!==$('displayView')&&!displayFocus){location.reload();return}updateDisplayClock();},1000);

function syncCategoryControls(){const current=$('category').value;const options=state.categories.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('');$('category').innerHTML=options;$('category').value=categoryLabels[current]?current:state.categories[0].id;$('categoryFilter').innerHTML='<option value="all">All work</option>'+options;$('categoryFilter').value=state.categoryFilter;}
function validateTypeName(raw,exceptId){const name=String(raw).trim();if(!name)return {error:'Enter a name.'};if(name.length>40)return {error:'Keep the name under 40 characters.'};if(state.categories.some(c=>c.id!==exceptId&&c.name.toLocaleLowerCase()===name.toLocaleLowerCase()))return {error:'This work type already exists.'};return {name};}
function addWorkType(raw){const result=validateTypeName(raw);if(result.error)return result;const category={id:'type-'+crypto.randomUUID(),name:result.name};state.categories.push(category);categoryLabels[category.id]=category.name;save();render();return {category};}
function renameWorkType(id,raw,color){const category=state.categories.find(c=>c.id===id);if(!category)return {error:'Work type not found.'};const result=validateTypeName(raw,id);if(result.error)return result;if(color!=null&&!/^#[0-9a-f]{6}$/i.test(color))return {error:'Choose a valid color.'};category.name=result.name;if(color!=null)category.color=color.toLowerCase();categoryLabels[id]=result.name;save();render();return {category};}
function renderTypeManager(){ $('typeRows').innerHTML=state.categories.map(c=>{const count=state.tasks.filter(t=>t.category===c.id).length,color=categoryColor(c.id);return '<form class="type-edit-row" data-rename-type="'+esc(c.id)+'"><label><span>'+count+' linked '+(count===1?'task':'tasks')+'</span><input aria-label="Rename '+esc(c.name)+'" name="typeName" value="'+esc(c.name)+'" maxlength="40" required></label><button type="submit" class="type-save">Save</button><div class="type-color-options"><label class="type-color-label">Color<input type="color" name="typeColor" aria-label="Color for '+esc(c.name)+'" value="'+color+'"></label>'+typePalette.map(([name,hex])=>'<button type="button" class="type-color-swatch" data-type-color="'+hex+'" style="--swatch:'+hex+'" aria-label="'+name+' for '+esc(c.name)+'" aria-pressed="'+(hex===color)+'"></button>').join('')+'</div></form>';}).join('');}
$('typeRows').addEventListener('click',e=>{const swatch=e.target.closest('[data-type-color]');if(!swatch)return;const form=swatch.closest('form');form.elements.typeColor.value=swatch.dataset.typeColor;form.querySelectorAll('[data-type-color]').forEach(b=>b.setAttribute('aria-pressed',String(b===swatch)));});
$('typeRows').addEventListener('input',e=>{if(e.target.name!=='typeColor')return;const form=e.target.closest('form');form.querySelectorAll('[data-type-color]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.typeColor===e.target.value)));});

function openTypeManager(){if(typeof closeDropdown==='function')closeDropdown();renderTypeManager();$('typeMessage').textContent='Names and colors update all linked tasks and Calendar.';$('typesManager').showModal();}
$('manageTypes').onclick=openTypeManager;$('manageTypesFromEditor').onclick=openTypeManager;$('closeTypes').onclick=()=>$('typesManager').close();
$('addTypeForm').addEventListener('submit',e=>{e.preventDefault();const result=addWorkType($('newTypeName').value);if(result.error){$('typeMessage').textContent=result.error;return;}$('newTypeName').value='';renderTypeManager();$('typeMessage').textContent='Work type added.';});
$('typeRows').addEventListener('submit',e=>{const form=e.target.closest('[data-rename-type]');if(!form)return;e.preventDefault();const result=renameWorkType(form.dataset.renameType,form.elements.typeName.value,form.elements.typeColor.value);if(result.error){$('typeMessage').textContent=result.error;return;}renderTypeManager();$('typeMessage').textContent='Updated everywhere.';});

function syncDisplayFullscreen(){
 const panel=$('displayView'),active=document.fullscreenElement===panel||displayFocus;
 const b=$('displayFullscreen'),darkButton=$('displayBlackBackground');
 if(b){
  b.innerHTML=(active?'Exit full screen':'Full screen')+icon(active?'collapse':'expand');
  b.setAttribute('aria-pressed',String(active));
  b.setAttribute('aria-label',active?'Exit full screen display':'Open full screen display');
 }
 panel.classList.toggle('display-monochrome',active&&displayBlackBackground);
 panel.style.setProperty('--display-ink',String(Math.round(displayTextBrightness*255/100)));
 const brightness=$('displayTextBrightnessControl');
 if(brightness){
  brightness.hidden=!(active&&displayBlackBackground);
  $('displayTextBrightness').value=displayTextBrightness;
  $('displayTextBrightnessValue').value=displayTextBrightness+'%';
 }
 if(darkButton){
  darkButton.hidden=!active;
  darkButton.setAttribute('aria-pressed',String(displayBlackBackground));
  darkButton.textContent=displayBlackBackground?'Restore background':'Black background';
 }
 if(typeof requestAnimationFrame==='function')requestAnimationFrame(fitDisplayToScreen);
}
function toggleDisplayBlackBackground(){
 displayBlackBackground=!displayBlackBackground;
 syncDisplayFullscreen();
}
function updateDisplayTextBrightness(event){
 const value=Number(event.target.value);
 if(!Number.isFinite(value))return;
 displayTextBrightness=Math.min(100,Math.max(40,value));
 $('displayView').style.setProperty('--display-ink',String(Math.round(displayTextBrightness*255/100)));
 $('displayTextBrightnessValue').value=displayTextBrightness+'%';
}
function enterDisplayFocus(){displayFocus=true;document.body.classList.add('display-focus');syncDisplayFullscreen();}
function exitDisplayFocus(){displayFocus=false;document.body.classList.remove('display-focus');syncDisplayFullscreen();}
async function toggleDisplayFullscreen(){if(document.fullscreenElement){try{await document.exitFullscreen();}catch(e){toast('Press Esc to exit full screen');}return;}if(displayFocus){exitDisplayFocus();return;}if(typeof closeDropdown==='function')closeDropdown();const panel=$('displayView');if(typeof panel.requestFullscreen==='function'){try{await panel.requestFullscreen();syncDisplayFullscreen();return;}catch(e){/* Embedded browsers can restrict native full screen. */}}enterDisplayFocus();}
document.addEventListener('fullscreenchange',()=>{syncDisplayFullscreen();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&displayFocus){e.preventDefault();exitDisplayFocus();}});
function fitDisplayToScreen(){
 const panel=$('displayView'),active=document.fullscreenElement===panel||displayFocus;
 panel.querySelectorAll('.display-lane').forEach(lane=>{
  const tasks=Array.from(lane.querySelectorAll('.display-task')),total=Number(lane.querySelector('.display-lane-head>span').textContent);
  let more=lane.querySelector('.display-more');if(!more){more=document.createElement('div');more.className='display-more';lane.append(more);}
  tasks.forEach(t=>t.style.display='');more.style.display=total>tasks.length?'block':'none';more.textContent='+'+(total-tasks.length)+' more in All tasks';
  if(!active)return;
  // Reserve a visible count before measuring rows, so hidden work is always signposted.
  more.style.display='block';more.textContent='+'+total+' more in All tasks';
  const bottom=lane.getBoundingClientRect().bottom-(parseFloat(getComputedStyle(lane).paddingBottom)||0),reserve=more.offsetHeight+6;
  let shown=0,overflow=false;for(const task of tasks){if(overflow||task.getBoundingClientRect().bottom>bottom-reserve){task.style.display='none';overflow=true;}else shown++;}
  more.textContent='+'+(total-shown)+' more in All tasks';more.style.display=shown<total?'block':'none';
 });
}
if(typeof window.addEventListener==='function')window.addEventListener('resize',()=>{if(typeof requestAnimationFrame==='function')requestAnimationFrame(fitDisplayToScreen);});
