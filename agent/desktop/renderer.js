const $=id=>document.getElementById(id);
const api=window.started;
let current=null,busy=false,approvalId=null,deltaNode=null,activity=[],output='';
function state(text){$('state').textContent=text;}
function sync(){for(const id of ['new','kind','model','endpoint','key','write','stream'])$(id).disabled=busy;$('delete').disabled=busy||!current;$('run').disabled=busy||!current;$('task').disabled=busy||!current;$('stop').disabled=!busy;for(const b of $('sessions').querySelectorAll('button'))b.disabled=busy;}
function message(role,text){const div=document.createElement('div');div.className='message '+role;const h=document.createElement('h3');h.textContent=role==='user'?'YOU':role==='error'?'STATUS':'STARTED';const p=document.createElement('p');p.textContent=text;div.append(h,p);$('conversation').append(div);$('conversation').scrollTop=$('conversation').scrollHeight;return p;}
function display(s){current=s;$('title').textContent=s?.title||'Select a workspace';$('root').textContent=s?.root||'Choose a directory to begin.';$('root').title=s?.root||'';$('conversation').replaceChildren();for(const m of s?.history||[])message(m.role,m.content);if(!s?.history?.length){const e=document.createElement('div');e.className='empty';const h=document.createElement('h2');h.textContent='Software engineering, independently.';const p=document.createElement('p');p.textContent=s?'Describe a task in this workspace.':'Choose a directory to begin.';e.append(h,p);$('conversation').append(e);}deltaNode=null;activity=[];output='';$('activity').textContent='No tool activity.';$('terminal').textContent='No commands executed.';sync();}
async function refresh(){const list=await api.list();$('sessions').replaceChildren();for(const s of list){const b=document.createElement('button');b.className='session';b.setAttribute('aria-current',String(s.id===current?.id));const title=document.createElement('span');title.textContent=s.title;const date=document.createElement('small');date.textContent=new Date(s.updatedAt).toLocaleDateString();b.append(title,date);b.onclick=()=>act(async()=>display(await api.open(s.id)));$('sessions').append(b);}sync();}
async function act(fn){try{await fn();await refresh();}catch(e){state('Error');message('error',e.message);}}
$('new').onclick=()=>act(async()=>{const s=await api.newSession();if(s)display(s);});
$('delete').onclick=()=>act(async()=>{if(current&&await api.remove(current.id))display(null);});
$('stop').onclick=async()=>{state('Stopping…');try{await api.stop();}catch(e){message('error',e.message);}};
$('compose').onsubmit=async e=>{
 e.preventDefault();if(busy||!current)return;const task=$('task').value.trim(),model=$('model').value.trim();if(!task||!model){state('Enter a task and model ID');return;}
 if($('kind').value!=='ollama'||$('endpoint').value){if(!window.confirm('The selected endpoint receives the task, relevant session history, and tool results. Continue?'))return;}
 busy=true;sync();state('Running');$('task').value='';message('user',task);deltaNode=null;activity=[];output='';
 const payload={id:current.id,task,model,kind:$('kind').value,baseURL:$('endpoint').value.trim(),apiKey:$('key').value,write:$('write').checked,stream:$('stream').checked};$('key').value='';
 try{const r=await api.run(payload);if(r.session){current=r.session;$('title').textContent=current.title;}if(r.status==='stopped'){message('error','Stopped. Approved changes may remain on disk.');state('Stopped');}else state(r.status==='completed'?'Ready':'Step limit reached');}
 catch(e){state('Error');message('error',e.message);}
 finally{payload.apiKey='';busy=false;deltaNode=null;sync();await refresh().catch(e=>message('error',e.message));}
};
function finishApproval(allow){if(!approvalId)return;const id=approvalId;approvalId=null;if($('approval').open)$('approval').close();api.approve(id,allow).catch(e=>message('error',e.message));}
$('allow').onclick=()=>finishApproval(true);$('deny').onclick=()=>finishApproval(false);$('approval').oncancel=e=>{e.preventDefault();finishApproval(false);};
api.onEvent(e=>{
 if(e.type==='delta'){if(!deltaNode)deltaNode=message('assistant','');deltaNode.textContent+=e.text;$('conversation').scrollTop=$('conversation').scrollHeight;}
 if(e.type==='assistant'){if(deltaNode)deltaNode.textContent=e.text||deltaNode.textContent;else if(e.text)message('assistant',e.text);deltaNode=null;}
 if(e.type==='tool_start'||e.type==='tool'){activity.push((e.type==='tool_start'?'→ ':'· ')+e.name);$('activity').textContent=activity.slice(-50).join('\n');$('activity').style.whiteSpace='pre-wrap';if(e.output){output=(output+'\n'+e.output).slice(-48000);$('terminal').textContent=output;}}
 if(e.type==='approval'){approvalId=e.id;const a=e.action;$('approval-title').textContent=a.type==='write'?'Review file changes':'Review command';$('approval-detail').textContent=a.type==='write'?a.path:'Runs on your host with your OS permissions. Only approve commands you trust.';$('preview').replaceChildren();if(a.type==='write'){const frag=document.createDocumentFragment();for(const l of a.lines){const s=document.createElement('span');s.className=l.kind;s.textContent=(l.kind==='add'?'+ ':l.kind==='remove'?'- ':'  ')+l.text+'\n';frag.append(s);}$('preview').append(frag);}else $('preview').textContent=JSON.stringify([a.program,...a.args],null,2);if(!$('approval').open)$('approval').showModal();}
 if(e.type==='approval_closed'&&approvalId===e.id){approvalId=null;if($('approval').open)$('approval').close();}
});
display(null);refresh().catch(e=>message('error',e.message));
