const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,readdirSync,copyFileSync,mkdtempSync,realpathSync,rmSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {join,relative,isAbsolute}=require('node:path');
const {tmpdir}=require('node:os');
const {spawnSync}=require('node:child_process');
const root=join(__dirname,'..'),pins={"apps/web/public/workbenches/diagramspeak/app.js":{"name":"app.js","bytes":5995,"sha256":"ea28c2f9211c91df97fa6681a6f48e88561ab0e7c8738b53be136d8b0b85bb9d"},"apps/web/public/workbenches/diagramspeak/core.js":{"name":"core.js","bytes":7496,"sha256":"ddef05d9d7bd83cdd9a6db97f8d4e8ea41ea8650800955cc7341521ac3eacb05"},"apps/web/public/workbenches/diagramspeak/index.html":{"name":"index.html","bytes":3437,"sha256":"034d3dfcf5d9cd8c9056955780fcab1e401449dcfcf41aa6ec5c49eee2df6c3d"},"apps/web/public/workbenches/diagramspeak/LICENSE":{"name":"LICENSE","bytes":1072,"sha256":"80e84604ad37169eadbb79913e94ec200267f8c8b505fbe9c50a8ca00ef195b5"},"apps/web/public/workbenches/diagramspeak/README.md":{"name":"README.md","bytes":2937,"sha256":"a1933399833d08939531dbb472ec821ced45e1bbca547460780706a3d5690f9f"},"apps/web/public/workbenches/diagramspeak/style.css":{"name":"style.css","bytes":2094,"sha256":"d355f9283821b1db8f801be64274111e5f3bb318a6c81559c964bc65ba6ad8e9"},"tests/fixtures/seedbank/diagramspeak/test-cjs.fixture":{"name":"test.cjs","bytes":6707,"sha256":"2fd44e6fdab912d9d423d38290fd6d8bf2982f74b64d4d9d83ef2d1396692cbd"},"apps/web/public/workbenches/datamosaic/app.js":{"name":"app.js","bytes":3565,"sha256":"260377a256ac9a7978b111e90e16f6fb26499dabe18955964bcd80cf2405be04"},"apps/web/public/workbenches/datamosaic/core.js":{"name":"core.js","bytes":3953,"sha256":"65467b9f45d05327b164aa31c3319ccaf07185af6ed200d9d92266e599b496db"},"apps/web/public/workbenches/datamosaic/index.html":{"name":"index.html","bytes":2171,"sha256":"6dec790c39d9f981221b37bdb636adead28ee14b1e2f276cd55e8531bb7c0fea"},"apps/web/public/workbenches/datamosaic/LICENSE":{"name":"LICENSE","bytes":1071,"sha256":"91abff771fb4cf894f0ba581ff97258526663c665f703c7dc557fb48e538b586"},"apps/web/public/workbenches/datamosaic/README.md":{"name":"README.md","bytes":1766,"sha256":"f558e383fec0aed6f7f7217e7bade1ea1e167ecc63b772cf5558d7aec2f45c0f"},"apps/web/public/workbenches/datamosaic/style.css":{"name":"style.css","bytes":1661,"sha256":"103a5ad328fae28330052954435610204d03b09444d3504fea95718cd8b4b6e8"},"tests/fixtures/seedbank/datamosaic/test-cjs.fixture":{"name":"test.cjs","bytes":4460,"sha256":"41bd230d6b4fa06a02d2c88413d679beee5a05685f5f5e0a369d33cbb13be6a1"},"apps/web/public/workbenches/calendarlens/app.js":{"name":"app.js","bytes":3185,"sha256":"326a455806d1247dda25cfb2dae9020b40e9bf496cac95e94a1cdc97cf25e8d8"},"apps/web/public/workbenches/calendarlens/core.js":{"name":"core.js","bytes":7085,"sha256":"b350138607e146f999c582a595e766ada9d0110ac697b599c6a574f25f7d3483"},"apps/web/public/workbenches/calendarlens/index.html":{"name":"index.html","bytes":2257,"sha256":"20ce53f066a94f90da4a6e8bed1075460226c09bb23b5b76e824108d3f228775"},"apps/web/public/workbenches/calendarlens/LICENSE":{"name":"LICENSE","bytes":1071,"sha256":"91abff771fb4cf894f0ba581ff97258526663c665f703c7dc557fb48e538b586"},"apps/web/public/workbenches/calendarlens/README.md":{"name":"README.md","bytes":1922,"sha256":"649de07c92d62a5cf1be052686b380b74b21341312ae1f1365a69acba3d81d4a"},"apps/web/public/workbenches/calendarlens/style.css":{"name":"style.css","bytes":1661,"sha256":"103a5ad328fae28330052954435610204d03b09444d3504fea95718cd8b4b6e8"},"tests/fixtures/seedbank/calendarlens/test-cjs.fixture":{"name":"test.cjs","bytes":4169,"sha256":"e390bcce0d1d64a5b9cacd75d755d499bfde38c33396103b2d18baf94d5832ee"}};
for(const [slug,expected] of [['diagramspeak',6],['datamosaic',7],['calendarlens',4]]){
 test(slug+' exact reviewed source and separate static boundary',()=>{
  const home=join(root,'apps/web/public/workbenches',slug);
  assert.deepEqual(readdirSync(home).sort(),['LICENSE','README.md','app.js','core.js','index.html','style.css'].sort());
  for(const [p,f] of Object.entries(pins).filter(([p])=>p.includes('/'+slug+'/'))){let b=readFileSync(join(root,p));assert.equal(b.length,f.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),f.sha256);}
  assert.match(readFileSync(join(home,'index.html'),'utf8'),/connect-src 'none'/);
  assert.doesNotMatch(readFileSync(join(home,'app.js'),'utf8'),/\blocalStorage\b|\bpostMessage\s*\(|\bBroadcastChannel\b|\bfetch\s*\(|\bshowDirectoryPicker\b|\bindexedDB\b/);
 });
 test(slug+' exact retained standalone tests',()=>{
  const base=realpathSync(tmpdir()),dir=mkdtempSync(join(base,'phioffice-workbench-'+slug+'-'));
  try{for(const [p,f] of Object.entries(pins).filter(([p])=>p.includes('/'+slug+'/')))copyFileSync(join(root,p),join(dir,f.name));
   const env={...process.env};delete env.NODE_TEST_CONTEXT;
   const r=spawnSync(process.execPath,['--test','--test-reporter=spec','test.cjs'],{cwd:dir,env,encoding:'utf8',timeout:30000,windowsHide:true});
   assert.equal(r.status,0,r.stdout+r.stderr);assert.ok(r.stdout.includes('tests '+expected),r.stdout);assert.ok(r.stdout.includes('pass '+expected),r.stdout);assert.ok(r.stdout.includes('fail 0'),r.stdout);console.log(r.stdout);
  }finally{const actual=realpathSync(dir),rel=relative(base,actual);assert.ok(rel&&!rel.startsWith('..')&&!isAbsolute(rel)&&rel.startsWith('phioffice-workbench-'+slug+'-'));rmSync(actual,{recursive:true,force:true});}
 });
}
test('Suite links three separate local companions without changing readiness or native editor behavior',()=>{
 const s=readFileSync(join(root,'apps/web/src/App.jsx'),'utf8');
 for(const slug of ['diagramspeak','datamosaic','calendarlens'])assert.ok(s.includes("import.meta.env.BASE_URL + 'workbenches/"+slug+"/index.html'"));
 assert.match(s,/Separate local-session tools, not native editors or automated integrations/);
 assert.match(s,/name: 'PhiMap'[^\n]+status: 'planned'/);
 assert.match(s,/name: 'PhiFlow'[^\n]+status: 'planned'/);
 assert.match(s,/target="_blank" rel="noopener noreferrer">CalendarLens/);
});
