import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
const sensitive = /(^|[\\/])(?:\.git|\.ssh|\.aws|\.npmrc|\.env(?:\.[^\\/]*)?|node_modules|\.started)(?:[\\/]|$)|\.(?:pem|key|p12)$/i;
const schema=(name,description,properties,required)=>({type:'function',function:{name,description,parameters:{type:'object',properties,required,additionalProperties:false}}});
const str={type:'string'};
export const definitions=[schema('list_files','List entries in a workspace directory.',{path:str},[]),schema('read_file','Read a UTF-8 workspace file (max 128 KiB).',{path:str},['path']),schema('write_file','Write a complete UTF-8 file in the workspace after authorization.',{path:str,content:str},['path','content']),schema('run_command','Run a program with explicit arguments after user authorization. No shell.',{program:str,args:{type:'array',items:str}},['program','args'])];
export async function workspace(root,{write=false,approve=async()=>false,signal}={}){
  root=await fs.realpath(root);
  const inside=p=>{const rel=path.relative(root,p);return rel!== '..'&&!rel.startsWith('..'+path.sep)&&!path.isAbsolute(rel)&&!sensitive.test(rel);};
  async function resolve(input='.',missing=false){
    if(typeof input!=='string'||path.isAbsolute(input)||sensitive.test(input)) throw Error('Invalid or protected path.');
    const target=path.resolve(root,input);
    if(!inside(target)) throw Error('Path is outside workspace or protected.');
    let cursor=root;
    for(const segment of path.relative(root,target).split(path.sep).filter(Boolean)){
      cursor=path.join(cursor,segment);
      try{if((await fs.lstat(cursor)).isSymbolicLink()) throw Error('Symlink paths are not supported.');}
      catch(e){if(e.code==='ENOENT'&&missing) continue;throw e;}
    }
    return target;
  }
  return async (name,a)=>{
    signal?.throwIfAborted();
    if(!a||typeof a!=='object') throw Error('Invalid tool arguments.');
    switch(name){
      case 'list_files':{const p=await resolve(a.path??'.');return (await fs.readdir(p,{withFileTypes:true})).filter(e=>!sensitive.test(e.name)&&!e.isSymbolicLink()).slice(0,500).map(e=>e.name+(e.isDirectory()?'/':'')).join('\n');}
      case 'read_file':{const p=await resolve(a.path);const s=await fs.stat(p);if(!s.isFile()||s.size>131072)throw Error('Not a supported file or too large.');return (await fs.readFile(p,'utf8')).slice(0,131072);}
      case 'write_file':{if(!write)throw Error('Write access disabled. Start with --write to enable.');if(typeof a.content!=='string'||Buffer.byteLength(a.content)>131072)throw Error('Invalid or oversized content.');const p=await resolve(a.path,true);let before=null;try{const stat=await fs.stat(p);if(!stat.isFile()||stat.size>131072)throw Error('Existing file is too large or not regular.');before=await fs.readFile(p,'utf8');}catch(e){if(e.code!=='ENOENT')throw e;}if(!await approve({type:'write',path:a.path,bytes:Buffer.byteLength(a.content),before,after:a.content}))throw Error('User declined write.');signal?.throwIfAborted();await fs.mkdir(path.dirname(p),{recursive:true});await resolve(a.path,true);await fs.writeFile(p,a.content,{flag:'w'});return 'File written: '+a.path;}
      case 'run_command':{if(!write)throw Error('Command execution disabled.');if(typeof a.program!=='string'||!/^[\w.-]+$/.test(a.program)||!Array.isArray(a.args)||a.args.some(x=>typeof x!=='string')||a.args.length>100)throw Error('Invalid command.');if(!await approve({type:'command',program:a.program,args:a.args}))throw Error('User declined command.');signal?.throwIfAborted();return run(a.program,a.args,root,signal);}
      default:throw Error('Unknown tool: '+name);
    }
  };
}
function run(program,args,cwd,signal){return new Promise((resolve,reject)=>{
  const env=Object.fromEntries(['PATH','Path','HOME','USERPROFILE','SystemRoot','TMP','TEMP','LANG'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
  const child=spawn(program,args,{cwd,env,shell:false,stdio:['ignore','pipe','pipe'],windowsHide:true,signal});
  let output='';const append=b=>{output=(output+b.toString()).slice(-24000);};
  child.stdout.on('data',append);child.stderr.on('data',append);const timer=setTimeout(()=>child.kill('SIGKILL'),30000);
  child.on('error',e=>{clearTimeout(timer);reject(e);});child.on('close',(code,signal)=>{clearTimeout(timer);resolve(JSON.stringify({code,signal,output}));});
});}
