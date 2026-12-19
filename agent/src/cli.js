#!/usr/bin/env node
import {parseArgs} from 'node:util';
import {createInterface} from 'node:readline/promises';
import {provider} from './providers.js';
import {workspace} from './tools.js';
import {runAgent} from './agent.js';
const help='Started 0.2.0 — Software engineering, independently.\n\nUsage: started-agent [--provider openai|anthropic|ollama] [--model ID] [--base-url URL] [--root DIR] [--steps N] [--write] [--stream] "task"\n\nRead-only by default. --write enables individually approved edits and commands.\nSet STARTED_API_KEY or OPENAI_API_KEY / ANTHROPIC_API_KEY.\nSet STARTED_MODEL, STARTED_PROVIDER, STARTED_BASE_URL as defaults.\nNo account or gateway required.\n';
let rl;
try{
 const {values:v,positionals}=parseArgs({allowPositionals:true,options:{help:{type:'boolean',short:'h'},provider:{type:'string'},model:{type:'string'},'base-url':{type:'string'},root:{type:'string'},steps:{type:'string'},write:{type:'boolean'},stream:{type:'boolean'}}});
 if(v.help||!positionals.length){console.log(help);}else{
  const kind=v.provider||process.env.STARTED_PROVIDER||'ollama';
  const p=provider({kind,model:v.model||process.env.STARTED_MODEL,baseURL:v['base-url']||process.env.STARTED_BASE_URL,apiKey:process.env.STARTED_API_KEY||(kind==='anthropic'?process.env.ANTHROPIC_API_KEY:kind==='openai'?process.env.OPENAI_API_KEY:undefined)});
  const approve=async action=>{if(!process.stdin.isTTY)return false;rl??=createInterface({input:process.stdin,output:process.stderr});return (await rl.question(JSON.stringify(action.type==='write'?{type:action.type,path:action.path,bytes:action.bytes}:action)+'\nAllow? [y/N] ')).trim().toLowerCase()==='y';};
  const execute=await workspace(v.root||process.cwd(),{write:v.write,approve});
  let streamed=false;const result=await runAgent({stream:v.stream,provider:p,task:positionals.join(' '),execute,maxSteps:Number(v.steps||12),onEvent:e=>{if(e.type==='delta'){streamed=true;process.stdout.write(e.text);}if(e.type==='tool_start')console.error('\n[tool]',e.name);}});
  if(!streamed||result.status!=='completed')console.log(result.text);else process.stdout.write('\n');if(result.status!=='completed')process.exitCode=2;
 }
}catch(e){console.error('Started:',e.message);process.exitCode=1;}finally{rl?.close();}
