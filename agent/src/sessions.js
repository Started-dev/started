import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
const isId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
const cleanHistory=history=>history.filter(m=>['user','assistant'].includes(m.role)&&typeof m.content==='string').slice(-40).map(m=>({role:m.role,content:m.content.slice(0,32000)}));
export function sessions(dir){
 const location=id=>{if(!isId(id))throw Error('Invalid session ID.');return path.join(dir,id+'.json');};
 async function load(id){return JSON.parse(await fs.readFile(location(id),'utf8'));}
 return {
  async create(root){const now=new Date().toISOString();const s={id:randomUUID(),root,title:'New session',createdAt:now,updatedAt:now,history:[]};await this.save(s);return s;},
  async save(s){await fs.mkdir(dir,{recursive:true,mode:0o700});const safe={id:s.id,root:s.root,title:String(s.title).slice(0,100),createdAt:s.createdAt,updatedAt:new Date().toISOString(),history:cleanHistory(s.history)};const dest=location(s.id),tmp=dest+'.'+randomUUID()+'.tmp';try{await fs.writeFile(tmp,JSON.stringify(safe,null,2),{mode:0o600,flag:'wx'});await fs.rename(tmp,dest);}finally{await fs.rm(tmp,{force:true});}return safe;},
  load,
  async list(){let names;try{names=await fs.readdir(dir);}catch(e){if(e.code==='ENOENT')return [];throw e;}const result=[];for(const n of names.filter(n=>n.endsWith('.json')).slice(0,1000)){try{const {history,...s}=await load(n.slice(0,-5));result.push(s);}catch{}}return result.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));},
  async remove(id){await fs.rm(location(id),{force:true});}
 };
}
