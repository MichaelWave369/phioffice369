'use strict';
(()=>{const C=DiagramSpeak,$=id=>document.getElementById(id);let g=C.empty(),revision=0,nodeDirty=false,edgeDirty=false,editing=null,prepared=null;
function el(tag,s,cls){const e=document.createElement(tag);e.textContent=s??'';if(cls)e.className=cls;return e}
function status(s){$('status').textContent=s}
function run(fn){try{const v=fn();if(v&&typeof v.catch==='function')v.catch(e=>status(e.message))}catch(e){status(e.message)}}
function clean(){if(nodeDirty||edgeDirty)throw Error('Apply or discard both drafts first')}
function invalidate(){revision++;prepared=null;$('json').value='';$('download').disabled=true}
function options(){for(const id of ['from','to']){const e=$(id),old=e.value;e.replaceChildren();for(const n of g.nodes){let o=el('option',n.id+' — '+n.label);o.value=n.id;e.append(o)}e.value=g.nodes.some(n=>n.id===old)?old:(g.nodes[0]?.id??'')}}
function resetNode(){nodeDirty=false;editing=null;$('node-id').value='';$('node-id').disabled=false;$('node-label').value='';$('save-node').textContent='Add node'}
function resetEdge(){edgeDirty=false;options();$('edge-label').value=''}
function render(){const r=C.describe(g),nodes=$('nodes'),edges=$('edges');nodes.replaceChildren();edges.replaceChildren();$('summary').textContent=r.mode+' / '+r.nodes.length+' nodes / '+r.edges.length+' edges / '+r.components.length+' components (direction ignored for grouping) / '+r.nodes.filter(x=>x.isolated).length+' isolated / cycle '+(r.cycle?'YES':'NO');$('description').value=C.text(g);$('mode').value=g.mode;
 for(const n of r.nodes){const card=el('div',undefined,'card');card.append(el('strong',n.id+' — '+n.label),el('p',n.isolated?'ISOLATED':r.mode==='DIRECTED'?'Outgoing '+n.out.length+' / incoming '+n.incoming.length:'Neighbor entries '+n.out.length));const edit=el('button','Edit label'),del=el('button','Remove node');edit.addEventListener('click',()=>run(()=>{clean();editing=n.id;$('node-id').value=n.id;$('node-id').disabled=true;$('node-label').value=n.label;$('save-node').textContent='Update label';nodeDirty=true;invalidate()}));del.addEventListener('click',()=>run(()=>{clean();if(confirm('Remove this unconnected node?'))commit(C.removeNode(g,n.id))}));card.append(edit,del);nodes.append(card)}
 for(const e of r.edges){const c=el('div',undefined,'card');c.append(el('strong',e.from+(g.mode==='DIRECTED'?' → ':' — ')+e.to),el('p',e.label));const b=el('button','Remove edge');b.addEventListener('click',()=>run(()=>{clean();if(confirm('Remove this edge?'))commit(C.removeEdge(g,e.from,e.to))}));c.append(b);edges.append(c)}
 if(!r.nodes.length)nodes.append(el('p','No nodes.'));if(!r.edges.length)edges.append(el('p','No edges.'))}
function commit(next){g=C.normalize(next);resetNode();resetEdge();invalidate();render();status('Committed declared diagram. No execution or accessibility verification.')}
for(const id of ['node-id','node-label'])$(id).addEventListener('input',()=>{nodeDirty=true;invalidate();status('Node draft pending.')});
for(const id of ['from','to','edge-label'])$(id).addEventListener('input',()=>{edgeDirty=true;invalidate();status('Edge draft pending.')});
$('mode').addEventListener('change',()=>run(()=>{try{clean();commit(C.setMode(g,$('mode').value))}catch(e){$('mode').value=g.mode;throw e}}));
$('save-node').addEventListener('click',()=>run(()=>{if(edgeDirty)throw Error('Resolve edge draft first');const n={id:$('node-id').value,label:$('node-label').value};if(editing!==null&&n.id!==editing)throw Error('Stale node ID');commit(editing!==null?C.editNode(g,n):C.addNode(g,n))}));
$('save-edge').addEventListener('click',()=>run(()=>{if(nodeDirty)throw Error('Resolve node draft first');commit(C.addEdge(g,{from:$('from').value,to:$('to').value,label:$('edge-label').value}))}));
$('discard-node').addEventListener('click',()=>{resetNode();invalidate();status('Node draft discarded.')});
$('discard-edge').addEventListener('click',()=>{resetEdge();invalidate();status('Edge draft discarded.')});
$('sample').addEventListener('click',()=>run(()=>{if(confirm('Replace diagram and drafts with invented example?'))commit(C.sample())}));
$('clear').addEventListener('click',()=>run(()=>{if(confirm('Replace diagram and drafts with empty graph? Export first.'))commit(C.empty())}));
function download(data,type,name){const url=URL.createObjectURL(new Blob([data],{type})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)}
$('text-export').addEventListener('click',()=>run(()=>{clean();download(C.text(g),'text/plain','diagram-speak.txt')}));
$('csv').addEventListener('click',()=>run(()=>{clean();download(C.csv(g),'text/csv','diagram-speak.csv')}));
$('backup').addEventListener('click',()=>run(async()=>{clean();const r=revision,raw=await C.backup(g);if(r!==revision)throw Error('Diagram changed during backup');prepared=raw;$('json').value=raw;$('download').disabled=false;$('file-status').textContent='Prepared exact backup. No authority.'}));
$('download').addEventListener('click',()=>run(()=>{clean();if(!prepared)throw Error('Prepare current backup first');download(prepared,'application/json','diagram-speak.json')}));
$('file').addEventListener('change',()=>{revision++;$('file-status').textContent='File selected, not applied.'});
$('import').addEventListener('click',()=>run(async()=>{const f=$('file').files[0];if(!f||f.size>C.MAX_BYTES)throw Error('Choose backup up to 64 KiB');const r=revision;let next;try{next=await C.restore(C.decode(new Uint8Array(await f.arrayBuffer())))}catch(e){$('file-status').textContent='Refused; diagram unchanged: '+e.message;return}if(r!==revision||$('file').files[0]!==f)throw Error('Diagram or selection changed during verification');if(!confirm('Validated bytes. Replace current diagram and drafts?'))return;if(r!==revision||$('file').files[0]!==f)throw Error('Diagram changed; import refused');commit(next);$('file-status').textContent='Diagram restored. Declared structure only.'}));
resetNode();resetEdge();render();
})();
