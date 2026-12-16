// Only invented inputs. The device-reported flags exercise the local admission
// rules in a disposable test browser. No device, vault, or network is used.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';

const entry=fileURLToPath(import.meta.url),root=path.dirname(path.dirname(entry));
const file=name=>path.join(root,name),out=process.argv[2];
const hash=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');
assert.equal(fs.realpathSync(entry),file('scripts/interval-ui.mjs'));
if(out){ assert(path.isAbsolute(out)); fs.mkdirSync(out,{mode:0o700}); }
const python=process.env.PYTHON || 'python3';
const fixture=String.raw`
import json, pathlib, sys
root=pathlib.Path(sys.argv[1])
assert root.is_absolute() and root.resolve()==root
sys.path.insert(0,str(root))
from bridge import features as F, test_features as test
assert pathlib.Path(F.__file__).resolve()==root/'bridge/features.py'
assert pathlib.Path(test.__file__).resolve()==root/'bridge/test_features.py'
class Invented(F.FeatureExtractor):
    def consume(self, row):
        return super().consume(dict(row, source="device-reported"))
template, emitted=test.feed(Invented(),seconds=161,hume=True)
print(json.dumps(dict(template=template,emitted=emitted,python=sys.executable),allow_nan=False))
`;
const child=spawnSync(python,['-IB','-S','-c',fixture,root],{encoding:'utf8',maxBuffer:5000000,cwd:root});
assert.equal(child.status,0,child.stderr||String(child.error));
const {template,emitted,python:actual}=JSON.parse(child.stdout);
if(path.isAbsolute(python))assert.equal(fs.realpathSync(actual),fs.realpathSync(python));
console.log({entry,sha:hash(entry),root,actual,producer:hash(file('bridge/features.py')),frames:emitted.length});
assert.equal(emitted.length,161);
const near=(x,y)=>assert(Number.isFinite(x)&&Math.abs(x-y)<1e-6,JSON.stringify({x,y}));
const P='pulse_rmssd_ms',S='pulse_sdnn_ms',E='eeg_beta_alpha',H='heart_rate_bpm';
assert.equal(template[H],73);
assert(Math.abs(template.quality[P].pulse_rate_bpm-72)<.05);
assert.equal(template.quality[P].corroboration,'optical-channel agreement');
near(template[E],4);

// Run the actual JS transport with a skewed clock that ticks on EVERY read.
let sink,stream,now=template.received_at-700;
const noop=()=>{},session='local-fixture';
const fake={__AUTONOMIC_RELAY__:{base:'/fixture/',session},TelemetryLive:{setRelayContext:noop,features:f=>sink=f},
  addEventListener:noop,dispatchEvent:noop,location:{href:'file:fixture'},setInterval:noop,
  CustomEvent:class {},Date:{now:()=>now++},EventSource:class {constructor(){stream=this}},
  fetch:async()=>({ok:true,json:async()=>({session,server_now:template.received_at})})};
fake.window=fake.document=fake;
vm.runInNewContext(fs.readFileSync(file('bridge/client.js'),'utf8'),fake);
await new Promise(resolve=>setImmediate(resolve));
stream.onmessage({data:JSON.stringify({kind:'features',payload:template,session,sequence:1})});
assert.equal(sink.origin_received_at-sink.received_at,700);
for(const key of [P,S,H,E,'motion']){
  assert.equal(sink.quality[key].received_at,sink.received_at);
  assert.equal(sink.quality[key].origin_received_at,template.received_at);
}
console.log('PASS receipt translation, no split clock');

const browser=await chromium.launch({headless:true}),errors=[];
async function open(name){
  const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(/^https?:/,r=>{errors.push('unexpected network');return r.abort()});
  await page.clock.install({time:new Date('2026-01-01T12:00:00Z')});
  await page.goto(pathToFileURL(file(name)).href);
  await page.clock.pauseAt(new Date('2026-01-01T12:01:00Z'));
  return page;
}
async function feed(page,rows){
  return page.evaluate(rows=>{
    const clock=Date.now,offset=clock()-rows.at(-1).received_at;
    try{
      for(const row of rows){
        for(const r of [row,...Object.values(row.quality)]){
          if(!Number.isFinite(r.received_at))continue;
          r.origin_received_at=r.received_at;r.received_at+=offset;
        }
        row.source='device-reported';Date.now=()=>row.received_at;
        TelemetryLive.receive({type:'heart_rate',device:'hume',source:row.source,heart_rate_bpm:row.heart_rate_bpm,received_at:Date.now()});
        if(!TelemetryLive.features(row))throw Error('unexpected rejected fixture '+row.received_at);
      }
      const {interval,arousal,original}=TelemetryLive.getState();
      return {interval,arousal,hr:original.components.find(c=>c.key==='heart_rate_bpm')?.value};
    }finally{Date.now=clock}
  },rows);
}
async function shot(page,name){
  if(out)await page.screenshot({path:path.join(out,name+'.png')});
}
try{
  // Exercise Rest's live sampling loop and label with controlled test probabilities.
  const rest=await open('Autonomic_Telemetry_Console.html');
  await rest.evaluate(()=>{
    TelemetryLive.setRestTier('min');
    document.getElementById('rest-mode').click();
    TelemetryLive.status({device:'hume',state:'streaming'});
    const send=()=>TelemetryLive.receive({device:'hume',type:'heart_rate',source:'device-reported',
      received_at:Date.now(),heart_rate_bpm:68});
    send();
    setInterval(send,1000);
    window.testP=null;
    AutonomicGuideMath.guidePhaseLocking=()=>({valid:true,p:window.testP});
    AutonomicGuideMath.fitGuideAwareNetwork=()=>({guide:[{amplitude:3,peakAtS:2}]});
  });
  for(let i=0;i<61;i++)await rest.clock.fastForward(1000);
  for(const [p,status,label] of [
    [null,'checking','Checking your heart'],
    [0.001999,'in-step','Heart in step'],
    [0.002,'not-in-step','Heart not in step'],
    [0.005,'not-in-step','Heart not in step'],
  ]){
    await rest.evaluate(value=>{window.testP=value},p);
    for(let i=0;i<10;i++)await rest.clock.fastForward(1000);
    const actual=await rest.evaluate(()=>{
      const line=document.getElementById('rest-guide');
      return [TelemetryLive.getVisualState().guideHeart?.status,!line.hidden && line.textContent];
    });
    assert.equal(actual[0],status);
    assert.ok(actual[1] && actual[1].startsWith(label));
  }
  await rest.close();
  console.log('PASS Rest label below, at and above the timing threshold and while checking');

  const page=await open('Autonomic_Telemetry_Console.html');
  const raw=await feed(page,emitted);
  console.log('Analytic waveform stream',raw.interval.phase,raw.interval.reason,raw.interval.reference.count,raw.interval.reference.channels,raw.arousal.value);
  assert.equal(raw.arousal.modelVersion,'telemetry-support-1');
  assert.equal(raw.arousal.phase,'ready');assert(raw.interval.reference.channels.includes(E));
  assert.equal(raw.hr,73);
  assert(Math.abs(raw.interval.reference.anchors[0][0].center-72)<.05);
  await page.reload();
  // Keep the extractor's metadata, replace values with a known step response.
  const rows=Array.from({length:126},(_,i)=>{
    const f=structuredClone(template),j=i-121,high=j>=0;
    f.received_at+=1000*i;
    for(const q of Object.values(f.quality))q.received_at=f.received_at;
    f[H]=high?83:71; f[P]=high?25:45; f[S]=high?35:55; f[E]=high?1.6:1;
    for(const k of [P,S])f.quality[k].pulse_rate_bpm=high?80:68;
    f.quality[E].received_at-=Math.max(0,j)*250;
    return f;
  });
  const live=await feed(page,rows);
  near(live.interval.supported,75);
  assert.equal(live.interval.span,3000);assert.equal(live.hr,83);
  near(live.arousal.value,75);
  await page.clock.runFor(64);
  const score=page.locator('#arousal-value');
  assert.equal(await score.innerText(),'75');
  await page.locator('#rest-mode').click();
  near(await page.evaluate(()=>TelemetryLive.getState().restStartValue),75);
  await page.keyboard.press('Escape');
  await page.locator('#arousal-button').click();
  const menu=page.locator('#arousal-sheet');
  const privateLabels=/\b(?:V1|V2|V2\.1|Interval|Original V1)\b|compare responses|drive the light/i;
  assert.equal(await menu.locator('select,[data-key]').count(),0);
  assert.doesNotMatch(await menu.ariaSnapshot(),privateLabels);
  assert.equal(await menu.locator('[data-score]').innerText(),'75.0');
  assert.match(await menu.locator('[data-plot]').getAttribute('d'),/298\.00 22\.00$/);
  await shot(page,'response');
  await page.setViewportSize({width:390,height:844});
  assert(await page.locator('#arousal-sheet').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await shot(page,'mobile');
  const download=page.waitForEvent('download');
  await page.locator('#export-live-session').click();
  const sessionData=JSON.parse(fs.readFileSync(await (await download).path(),'utf8'));
  assert(!Object.hasOwn(sessionData.response,'mode'));assert.equal(sessionData.frames.length,126);
  if(out)fs.writeFileSync(path.join(out,'invented-fixture-only.json'),JSON.stringify(sessionData),{flag:'wx',mode:0o600});
  const lab=await open('Autonomic_Telemetry_Signal_Lab.html');
  const replay=()=>lab.evaluate(s=>TelemetryMultivariateReplay.openSession(s),sessionData);
  const result=await replay();
  assert.deepEqual(result.interval,live.interval);
  near(result.display.value,75);
  for(const [index,expected] of [[120,null],[121,null],[122,18.75],[125,75]]){
    const state=await lab.evaluate(i=>TelemetryMultivariateReplay.seek(i),index);
    if(expected===null)assert.equal(state.display.value,null);else near(state.display.value,expected);
  }
  assert.equal(await lab.locator('#lab-interval select').count(),0);
  assert.doesNotMatch(await lab.locator('#multivariate-replay').ariaSnapshot(),privateLabels);
  assert.equal(await lab.locator('#multi-value').innerText(),'75');
  assert.match(await lab.locator('#lab-interval [data-plot]').getAttribute('d'),/298\.00 22\.00$/);
  sessionData.frames.at(-1).quality[S].received_at--;
  const rejected=await replay();assert.equal(rejected.display.value,null);
  assert.equal(rejected.interval.selected,true);
  await page.clock.runFor(5600);assert.equal(await score.innerText(),'—');
  assert.deepEqual(errors,[]);
  console.log('PASS waveform → features → Work/Rest, Hume 83 vs Muse 80, one 75-point reading with 3 seconds of shared support, export, causal replay, mismatched support, stale and offline');
} finally { await browser.close() }
