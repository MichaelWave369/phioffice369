const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,readdirSync,copyFileSync,mkdtempSync,realpathSync,rmSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {join,relative,isAbsolute}=require('node:path');
const {tmpdir}=require('node:os');
const {spawnSync}=require('node:child_process');
const root=join(__dirname,'..'),pins={"apps/web/public/workbenches/filenameclinic/app.js":{"name":"app.js","bytes":3218,"sha256":"14f52e0f8bb427b974e6f115b452515ac5634b74ca8d319a94c667b415831308"},"apps/web/public/workbenches/filenameclinic/core.js":{"name":"core.js","bytes":4477,"sha256":"0c5ccf87a74478b4c6520289b610b018b79e8e682549b5d916b59124b3d52fba"},"apps/web/public/workbenches/filenameclinic/index.html":{"name":"index.html","bytes":2295,"sha256":"742495f862fbb75747f0ce8be7c48e7cab49ba8653154a55fcf054282e664b5c"},"apps/web/public/workbenches/filenameclinic/LICENSE":{"name":"LICENSE","bytes":1071,"sha256":"91abff771fb4cf894f0ba581ff97258526663c665f703c7dc557fb48e538b586"},"apps/web/public/workbenches/filenameclinic/README.md":{"name":"README.md","bytes":1674,"sha256":"0f46be977cb24add8903a244e3cd38e2b6abceab622431aea9d41f9ecb3022d8"},"apps/web/public/workbenches/filenameclinic/style.css":{"name":"style.css","bytes":1661,"sha256":"103a5ad328fae28330052954435610204d03b09444d3504fea95718cd8b4b6e8"},"tests/fixtures/seedbank/filenameclinic/test-cjs.fixture":{"name":"test.cjs","bytes":4371,"sha256":"7da72cdcbadcce313b6a9c5291f1c3b4d3cbad92a5c93076d89aa23bb43c4160"}};
test('FileNameClinic exact reviewed source, no file operations or shared state',()=>{
 const home=join(root,'apps/web/public/workbenches/filenameclinic');
 assert.deepEqual(readdirSync(home).sort(),['LICENSE','README.md','app.js','core.js','index.html','style.css'].sort());
 for(const [p,f] of Object.entries(pins)){const b=readFileSync(join(root,p));assert.equal(b.length,f.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),f.sha256);}
 const html=readFileSync(join(home,'index.html'),'utf8'),app=readFileSync(join(home,'app.js'),'utf8');
 assert.match(html,/connect-src 'none'/);assert.doesNotMatch(html,/type=["']file["']/);
 assert.doesNotMatch(app,/\blocalStorage\b|\bpostMessage\s*\(|\bBroadcastChannel\b|\bfetch\s*\(|\bshowDirectoryPicker\b|\bshowOpenFilePicker\b|\bindexedDB\b/);
});
test('FileNameClinic exact retained standalone tests execute actual child',()=>{
 const base=realpathSync(tmpdir()),dir=mkdtempSync(join(base,'phioffice-filenameclinic-'));
 try {for(const [p,f] of Object.entries(pins))copyFileSync(join(root,p),join(dir,f.name));
  const env={...process.env};delete env.NODE_TEST_CONTEXT;
  const r=spawnSync(process.execPath,['--test','--test-reporter=spec','test.cjs'],{cwd:dir,env,encoding:'utf8',timeout:30000,windowsHide:true});
  assert.equal(r.status,0,r.stdout+r.stderr);assert.match(r.stdout,/tests 5(?:\r?\n|$)/);assert.match(r.stdout,/pass 5(?:\r?\n|$)/);assert.match(r.stdout,/fail 0(?:\r?\n|$)/);console.log(r.stdout);
 }finally{const actual=realpathSync(dir),rel=relative(base,actual);assert.ok(rel&&!rel.startsWith('..')&&!isAbsolute(rel)&&rel.startsWith('phioffice-filenameclinic-'));rmSync(actual,{recursive:true,force:true});}
});
test('PhiVault exposes a manual planning link without changing title rename or automating files',()=>{
 const s=readFileSync(join(root,'apps/web/src/components/PhiVaultLite.jsx'),'utf8');
 assert.match(s,/import\.meta\.env\.BASE_URL \+ 'workbenches\/filenameclinic\/index\.html'/);
 assert.match(s,/target="_blank" rel="noopener noreferrer">FileNameClinic/);
 assert.match(s,/No file selection, scan, rename, storage or automatic handoff/);
 assert.match(s,/existing title rename stays separate/);
});
