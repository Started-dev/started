// Bounded line-level diff for previews. Fall back to full replacement for large files.
export function lineDiff(before,after){
 const a=before===null?[]:before.split('\n'), b=after.split('\n');
 if(a.length*b.length>250000)return [...a.map(text=>({kind:'remove',text})),...b.map(text=>({kind:'add',text}))];
 const dp=Array.from({length:a.length+1},()=>new Uint32Array(b.length+1));
 for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)dp[i][j]=a[i]===b[j]?1+dp[i+1][j+1]:Math.max(dp[i+1][j],dp[i][j+1]);
 const out=[];let i=0,j=0;
 while(i<a.length||j<b.length){
  if(i<a.length&&j<b.length&&a[i]===b[j]){out.push({kind:'same',text:a[i++]});j++;}
  else if(i<a.length&&(j===b.length||dp[i+1][j]>=dp[i][j+1]))out.push({kind:'remove',text:a[i++]});
  else out.push({kind:'add',text:b[j++]});
 }return out;
}
