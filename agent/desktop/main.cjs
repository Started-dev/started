const {app,BrowserWindow,ipcMain,dialog}=require('electron');
const path=require('node:path');const fs=require('node:fs/promises');const {pathToFileURL}=require('node:url');const {randomUUID}=require('node:crypto');
const page=pathToFileURL(path.join(__dirname,'index.html')).href;
let win,store,active=null,pending=null;
const send=(event)=>{if(win&&!win.isDestroyed())win.webContents.send('started:event',event);};
const trusted=e=>{if(!win||e.sender!==win.webContents||e.senderFrame?.url!==page||e.senderFrame!==win.webContents.mainFrame)throw Error('Untrusted caller.');};
const idle=()=>{if(active)throw Error('A task is running. Stop it first.');};
const route=(name,fn)=>ipcMain.handle('started:'+name,async(e,...args)=>{trusted(e);return fn(...args);});
function approval(action,signal,lineDiff){
 if(signal.aborted)return Promise.resolve(false);
 return new Promise(resolve=>{
  const id=randomUUID();let timer;
  const finish=allow=>{clearTimeout(timer);signal.removeEventListener('abort',abort);pending=null;send({type:'approval_closed',id});resolve(allow);};
  const abort=()=>finish(false);
  pending={id,finish};signal.addEventListener('abort',abort,{once:true});timer=setTimeout(abort,180000);
  const preview=action.type==='write'?{type:'write',path:action.path,lines:lineDiff(action.before,action.after)}:action;
  send({type:'approval',id,action:preview});
 });
}
async function boot(){
 const [{runAgent},{provider},{workspace},{sessions},{lineDiff}]=await Promise.all(['agent','providers','tools','sessions','diff'].map(n=>import('../src/'+n+'.js')));
 store=sessions(path.join(app.getPath('userData'),'sessions'));
 route('list',()=>store.list());
 route('open',id=>{idle();return store.load(id);});
 route('new',async()=>{idle();const r=await dialog.showOpenDialog(win,{properties:['openDirectory'],title:'Choose a development workspace'});if(r.canceled)return null;idle();return store.create(await fs.realpath(r.filePaths[0]));});
 route('remove',async id=>{idle();const r=await dialog.showMessageBox(win,{type:'question',buttons:['Cancel','Delete'],defaultId:0,cancelId:0,message:'Delete this local session?',detail:'Workspace files are not removed.'});if(r.response===1){idle();await store.remove(id);return true;}return false;});
 route('approve',(id,allow)=>{if(pending?.id!==id||typeof allow!=='boolean')return false;pending.finish(allow);return true;});
 route('stop',()=>{active?.controller.abort();return Boolean(active);});
 route('run',async(input)=>{
  idle();
  if(!input||typeof input.task!=='string'||!input.task.trim()||input.task.length>32000||typeof input.model!=='string'||input.model.length>256)throw Error('Enter a task and supported model ID.');
  if(!['ollama','openai','anthropic'].includes(input.kind))throw Error('Unsupported model provider.');
  if(input.baseURL&&(typeof input.baseURL!=='string'||input.baseURL.length>2048))throw Error('Invalid endpoint.');
  if(input.apiKey&&(typeof input.apiKey!=='string'||input.apiKey.length>8192))throw Error('Invalid API key.');
  const controller=new AbortController();active={controller};
  let session;
  try{
   session=await store.load(input.id);
   const apiKey=input.apiKey||process.env.STARTED_API_KEY||(input.kind==='anthropic'?process.env.ANTHROPIC_API_KEY:input.kind==='openai'?process.env.OPENAI_API_KEY:undefined);
   const p=provider({kind:input.kind,model:input.model.trim(),baseURL:input.baseURL||undefined,apiKey});
   const history=session.history.slice();
   session.history.push({role:'user',content:input.task.trim()});if(session.title==='New session')session.title=input.task.trim().slice(0,80);
   session=await store.save(session);
   const execute=await workspace(session.root,{write:input.write===true,signal:controller.signal,approve:action=>approval(action,controller.signal,lineDiff)});
   const result=await runAgent({provider:p,task:input.task.trim(),execute,history,stream:input.stream!==false,signal:controller.signal,onEvent:send});
   session.history.push({role:'assistant',content:result.text||'(No text returned.)'});
   session=await store.save(session);
   return {status:result.status,session};
  }catch(e){
   if(controller.signal.aborted)return {status:'stopped',session};
   throw Error(String(e.message||'Task failed.').slice(0,500));
  }finally{if(pending)pending.finish(false);active=null;}
 });
 const create=()=>{
  win=new BrowserWindow({width:1250,height:850,minWidth:760,minHeight:550,title:'Started',backgroundColor:'#171717',webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',e=>e.preventDefault());
  win.webContents.session.setPermissionRequestHandler((_wc,_permission,cb)=>cb(false));
  win.webContents.session.setPermissionCheckHandler(()=>false);
  win.on('close',()=>active?.controller.abort());
  win.on('closed',()=>{win=null;});
  win.loadFile(path.join(__dirname,'index.html'));
 };
 create();app.on('activate',()=>{if(!win)create();});
}
if(!app.requestSingleInstanceLock())app.quit();else{app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});app.whenReady().then(boot).catch(e=>{console.error(e);app.quit();});app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});}
