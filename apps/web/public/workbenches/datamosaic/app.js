"use strict";
const C=DataMosaic,$=s=>document.getElementById(s);let table=null,rev=0,sourceDirty=false,prepared=null;
function invalidate(){rev++;prepared=null;$("json").value="";$("download").disabled=true;}
function status(s){$("status").textContent=s;}
const sample='item,score,tag\nA,2,blue\nB,0,blue\nC,,NULL\nD,-1.25,"line\nbreak"\nE,=2+2,red\n';
function render(){let host=$("cards");host.replaceChildren();$("summary").textContent=table?table.rows.length+" records / "+table.header.length+" columns; descriptive observations only.":"No table loaded.";if(table)for(const x of C.profile(table)){let box=document.createElement("article");box.className="card";for(const [tag,txt] of [["h3",x.header],["p","Blank: "+x.blank+" | present: "+x.present+" | distinct: "+x.distinct],["p","Bounded numeric: "+x.numeric+" | other: "+x.other],["p",x.numeric?"Numeric subset: min "+x.minMilli+"/1000; max "+x.maxMilli+"/1000; mean exactly "+x.sumMilli+"/"+(1000*x.numeric):"No bounded numeric values"],["p","Most frequent exact nonblank values: "+(x.top.map(([v,n])=>JSON.stringify(v)+" × "+n).join("; ")||"None")]]){let el=document.createElement(tag);el.textContent=txt;box.append(el);}host.append(box);}
for(const k of ["csv","backup"])$(k).disabled=!table||sourceDirty;}
function set(t,txt){table=t;sourceDirty=false;invalidate();if(txt!==null)$("source").value=txt;render();}
$("source").addEventListener("input",()=>{sourceDirty=true;invalidate();render();status("Draft changed; apply or discard before exporting.");});
$("apply").onclick=()=>{try{set(C.parse($("source").value),$("source").value);status("Table admitted.");}catch(e){status("Refused: "+e.message+"; previous table preserved.");}};
$("sample").onclick=()=>{set(C.parse(sample),sample);status("Synthetic sample only.");};
$("discard").onclick=()=>{set(table,table?"":null);$("source").value="";status("Draft cleared; loaded table preserved.");};
$("clear").onclick=()=>{if(table&&!confirm("Clear loaded table?"))return;set(null,"");status("Cleared.");};
function download(text,name,type){let a=document.createElement("a"),u=URL.createObjectURL(new Blob([text],{type}));a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),500);}
$("csv").onclick=()=>{if(table&&!sourceDirty)download(C.csv(table),"datamosaic-safe.csv","text/csv;charset=utf-8");};
$("backup").onclick=async()=>{try{let n=rev;let out=await C.backup(table);if(n!==rev||sourceDirty)throw Error("stale export");$("json").value=out;prepared={rev:n,raw:out};$("download").disabled=false;status("Backup ready; it contains all table cells.");}catch(e){status("Refused: "+e.message)}};
$("download").onclick=()=>{if(table&&!sourceDirty&&prepared&&prepared.rev===rev&&$("json").value===prepared.raw)download(prepared.raw,"datamosaic.json","application/json");};
for(const k of ["file","format"])$(k).addEventListener("change",()=>{invalidate();status("Selection changed; previous backup revoked.");});
$("import").onclick=async()=>{try{let n=rev,f=$("file").files[0],mode=$("format").value;if(!f||sourceDirty)throw Error("select file and resolve draft");let cap=mode==="csv"?800000:2000000;if(f.size<1||f.size>cap)throw Error("file byte cap");let raw=C.decode(await f.arrayBuffer(),cap);let t=mode==="csv"?C.parse(raw):await C.restore(raw);if(n!==rev||sourceDirty||$("file").files[0]!==f||$("format").value!==mode)throw Error("stale import");if(table&&!confirm("Replace loaded table?"))return;set(t,mode==="csv"?raw:"");status("Imported.");}catch(e){status("Refused: "+e.message+"; previous table preserved.");}};
render();
