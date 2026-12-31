(function(root){"use strict";
const SCHEMA="datamosaic.backup.v1",MAX=200000;
function req(x,m){if(!x)throw Error(m);}
function str(x,n){return typeof x==="string"&&x.length<=n&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\uD800-\uDFFF]/u.test(x)}
function exact(x,keys){return x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).join("|")===keys.join("|")}
function validate(t){req(exact(t,["header","rows"])&&Array.isArray(t.header)&&t.header.length>=1&&t.header.length<=24&&Array.isArray(t.rows)&&t.rows.length<=500,"table shape");for(const h of t.header)req(str(h,80)&&h.trim()===h&&h!==""&&!/[\r\n\t]/.test(h),"invalid header");req(new Set(t.header.map(h=>h.toLowerCase())).size===t.header.length,"duplicate header");let size=0;for(const r of t.rows){req(Array.isArray(r)&&r.length===t.header.length,"row width");for(const v of r){req(str(v,1000),"invalid cell");size+=v.length;}}req(size<=MAX,"cell data cap");return {header:t.header.slice(),rows:t.rows.map(r=>r.slice())}}
function parse(s){req(typeof s==="string"&&s.length>0&&s.length<=MAX&&s.charCodeAt(0)!==0xfeff,"CSV text cap or BOM");let all=[],r=[],v="",mode=0,ended=false;
function field(){r.push(v);req(r.length<=24,"column cap");v="";mode=0;}
function row(){field();all.push(r);req(all.length<=501,"row cap");r=[];ended=true;}
for(let i=0;i<s.length;i++){let c=s[i];ended=false;if(mode===2){if(c==='"'){if(s[i+1]==='"'){v+='"';i++;}else mode=3;}else v+=c;req(v.length<=1000,"cell cap");continue;}if(c===','){field();continue;}if(c==='\r'||c==='\n'){if(c==='\r'){req(s[++i]==='\n',"bare CR outside quote");}row();continue;}req(mode!==3,"unexpected character after quote");if(c==='"'){req(mode===0,"unexpected quote");mode=2;}else{mode=1;v+=c;req(v.length<=1000,"cell cap");}}
req(mode!==2,"unterminated quote");if(!ended)row();return validate({header:all[0],rows:all.slice(1)})}
function milli(s){if(!/^-?(?:0|[1-9]\d{0,5})(?:\.\d{1,3})?$/.test(s)||s==="-0")return null;let neg=s[0]==="-",parts=(neg?s.slice(1):s).split("."),n=Number(parts[0])*1000+Number((parts[1]||"").padEnd(3,"0"));return neg&&n?-n:n;}
function profile(t){t=validate(t);return t.header.map((h,i)=>{let blank=0,nums=[],freq=new Map();for(const row of t.rows){let v=row[i];if(v===""){blank++;continue;}freq.set(v,(freq.get(v)||0)+1);let n=milli(v);if(n!==null)nums.push(n);}let top=[...freq].sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:a[0]>b[0]?1:0)).slice(0,8);return {header:h,rows:t.rows.length,blank,present:t.rows.length-blank,distinct:freq.size,top,numeric:nums.length,other:t.rows.length-blank-nums.length,minMilli:nums.length?Math.min(...nums):null,maxMilli:nums.length?Math.max(...nums):null,sumMilli:nums.length?nums.reduce((a,b)=>a+b,0):null};});}
function safe(s){return /^[\s\u0000-\u001f]*[=+\-@]/u.test(s)||/^[\t\r\n]/.test(s)?"'"+s:s}
function csv(t){t=validate(t);return [t.header,...t.rows].map(r=>r.map(v=>'"'+safe(v).replace(/"/g,'""')+'"').join(",")).join("\r\n")+"\r\n";}
const hex=a=>Array.from(new Uint8Array(a),b=>b.toString(16).padStart(2,"0")).join("");
async function digest(s){return hex(await globalThis.crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))}
async function backup(t){let payload={schema:SCHEMA,authority:"NONE",table:validate(t)};return JSON.stringify({...payload,sha256:await digest(JSON.stringify(payload))});}
async function restore(s){req(typeof s==="string"&&s.length<=2000000,"backup cap");let x=JSON.parse(s);req(exact(x,["schema","authority","table","sha256"])&&x.schema===SCHEMA&&x.authority==="NONE","backup schema");let t=validate(x.table);req(await backup(t)===s,"noncanonical or invalid backup");return t;}
function decode(b,max=2000000){req(b instanceof ArrayBuffer&&b.byteLength>0&&b.byteLength<=max,"file byte cap");return new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(b);}
const api={parse,validate,milli,profile,csv,backup,restore,decode};if(typeof module==="object")module.exports=api;else root.DataMosaic=api;
})(globalThis);
