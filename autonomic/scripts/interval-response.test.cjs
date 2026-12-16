'use strict';
const assert=require('node:assert/strict'), crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
assert.equal(fs.realpathSync(__filename),path.join(root,'scripts','interval-response.test.cjs'));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const files=['research-math.js','multivariate-engine.js','arousal-index.js','interval-response.js'];
const pins=['873b561e9a6c291b4268240c786b3e0297e29745a5bfed3dc3c41db9f5bd39ab','9376ef8fc1ab40e9ddc73d45e1265362895ee2b43c5cdc5e7c71189eeb48ae4a','f57dd49b5da0bbbc1089773eb47f643f25c3bd90d414ac1f9418d21318b2aaf8'];
const inputs=files.map(f=>sha(path.join(root,f)));
assert.deepEqual(inputs.slice(0,3),pins);
console.log(JSON.stringify({argv:process.argv,cwd:process.cwd(),entry:sha(__filename),inputs,node:process.version}));
const A=require('../interval-response.js');
for(const f of files)assert.equal(require.cache[path.join(root,f)].filename,path.join(root,f));
const p='pulse_rmssd_ms',s='pulse_sdnn_ms',e='eeg_beta_alpha',h='heart_rate_bpm';
const near=(a,b)=>assert(num(a)&&Math.abs(a-b)<1e-8,'expected '+b+' received '+a),num=Number.isFinite;
const origin=1820000000000;
function make(t,level=0,lag=0,hume=false,ee=true){
  const src='muse:athena:optical-channel-1',q=(source,stamp=t)=>({valid:true,source,received_at:stamp,source_kind:'device-reported'});
  const rate=68+level*.12;
  const opt={...q(src),pulse_rate_bpm:rate,corroboration:'optical-channel agreement',channel:1,protocol:'athena'};
  return {type:'features',source:'device-reported',received_at:t,heart_rate_bpm:hume?rate+3:rate,
    pulse_rmssd_ms:45-level*.2,pulse_sdnn_ms:55-level*.2,eeg_beta_alpha:ee?1+.006*level:null,motion:.01,
    quality:{[h]:q(hume?'hume:device-reported-heart-rate':src+':pulse-rate'),[p]:{...opt},[s]:{...opt},
      [e]:{...q('muse:athena:eeg:0,1',t-lag),valid:ee},motion:q('muse:accelerometer-vector-rms')}};
}
function fixture(hume=false,ee=true,drift=false){
  let stamp=origin;
  const model=A.create({now:()=>stamp});
  function push(level,ms=1000,lag=0,mutate=()=>{}){
    stamp+=ms;const f=make(stamp,level,lag,hume,ee);mutate(f);model.ingest(f);
    return model.snapshot();
  }
  for(let i=0;i<=120;i++){
    const v=push(drift&&i>=60?100:0);
    assert.equal(v.supported,null);
    assert.equal(v.reference.count,i+1);
    assert.equal(v.reference.ready,i===120);
  }
  return {push,model,read:(age=0)=>model.snapshot(stamp+age)};
}
for(const [hume,ee,lag] of [[false,true,0],[true,true,0],[false,false,0],[false,true,900],[true,true,900]]){
  const run=fixture(hume,ee);
  const trace=[];
  for(let j=0;j<=4;j++){
    const a=run.push(100,1000,j*lag);
    if(!j)assert.equal(a.supported,null);
    else near(a.supported,100*j*(1000-lag)/4000);
    trace.push([a.supported,a.span]);
  }
  console.log(JSON.stringify({hume,ee,lag,trace}));
  assert.equal(run.read(5001-4*lag).supported,null);
}
const drift=fixture(false,true,true);for(let i=0;i<5;i++)drift.push(100);
near(drift.read().supported,0);near(drift.read().high,100);
const run=fixture();run.push(100);near(run.push(100).supported,25);
for(const mutate of [f=>f.motion=.051,f=>f.quality[p].source_kind='synthetic',f=>f.quality[e].valid=false,
  f=>f.quality[s].received_at--,f=>f.quality.motion.received_at-=1000,f=>f.quality[h].source='wrong',
  f=>f.quality[p].pulse_rate_bpm+=1,f=>f.quality[p].corroboration='Hume pulse-rate agreement',
  f=>f.quality[p].origin_received_at=f.received_at-100]){
  assert.equal(run.push(100,1000,0,mutate).supported,null);
  assert.equal(run.push(100).supported,null);
  near(run.push(100).supported,25);
}
assert.equal(run.push(100,2001).supported,null);
near(run.push(100,2000).supported,50);
run.model.breakStream();assert.equal(run.read().reference.ready,false);
assert.equal(run.read().supported,null);
const d=fixture(true);
d.push(100);assert.equal(d.push(100,1000,0,f=>f[h]=140).supported,null);
const spike=fixture();spike.push(0);near(spike.push(100).supported,0);near(spike.push(0).supported,0);
// Direct threshold integral independent of shell widths, using integer input
// levels, so a sum over thresholds 1 through 100 is exact.
const irregular=fixture();let elapsed=0,obs=[],differences=0;
for(let i=0;i<105;i++){
  const dt=690+(251*i)%780,lag=(i*137)%440,level=(i*37+59)%101;
  elapsed+=dt;obs.push({elapsed,signal:elapsed-lag,level});
  const a=irregular.push(level,dt,lag);
  if(!i)continue;
  let total=0,frameTime=0;
  for(let u=1;u<=level;u++){
    let k=i;
    while(k>0&&obs[k].elapsed>elapsed-4000&&obs[k-1].level>=u)k--;
    frameTime+=Math.min(4000,elapsed-obs[k].elapsed);
    total+=Math.min(4000,elapsed-obs[k].elapsed,elapsed-lag-obs[k].signal);
  }
  near(a.supported,total/4000);
  assert(a.supported<=frameTime/4000+1e-8);
  if(frameTime/4000-a.supported>1e-6)differences++;
}
assert.equal(differences,37);
const long=fixture();
for(let j=0;j<64;j++)long.push(100);
const reading=()=>long.model.display({source:'device-reported'});
near(reading().sustainedSeconds,60);
long.push(100,2001);assert.equal(reading().value,null);
long.push(100);near(reading().sustainedSeconds,0);
console.log({checked:104,differences});
console.log('PASS independent levels, source, drift, stale, interruption, clock and single-spike cases');
