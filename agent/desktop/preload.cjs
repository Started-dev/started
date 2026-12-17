const {contextBridge,ipcRenderer}=require('electron');
const invoke=(name,...args)=>ipcRenderer.invoke('started:'+name,...args);
contextBridge.exposeInMainWorld('started',{
 list:()=>invoke('list'),open:id=>invoke('open',id),newSession:()=>invoke('new'),remove:id=>invoke('remove',id),
 run:input=>invoke('run',input),stop:()=>invoke('stop'),approve:(id,allow)=>invoke('approve',id,allow),
 onEvent:cb=>{const fn=(_e,data)=>cb(data);ipcRenderer.on('started:event',fn);return ()=>ipcRenderer.removeListener('started:event',fn);}
});
