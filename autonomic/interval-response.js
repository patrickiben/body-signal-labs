(function(root, factory) {
  if(typeof module==='object' && module.exports)
    module.exports=factory(require('./arousal-index.js'),require('./multivariate-engine.js'));
  else root.TelemetryResponse=factory(root.IntervalArousal,root.TelemetryMultivariate);
})(globalThis, function(V2,V1){
  'use strict';
  if(V2.modelVersion!=='interval-iai-2'||V1.modelVersion!=='multivariate-1')throw Error('Unexpected Telemetry engines');
  const version='telemetry-support-1';
  const num=Number.isFinite, P='pulse_rmssd_ms', S='pulse_sdnn_ms', H='heart_rate_bpm', E='eeg_beta_alpha';
  const median=xs=>{const v=xs.slice().sort((a,b)=>a-b);return (v[(v.length-1)>>1]+v[v.length>>1])/2};

  // For every superlevel set, require the current connected run to span
  // time on ALL clocks. Compute the integral by summing nested shells.
  function integrate(rows){
    const end=rows.at(-1);
    if(!end||rows.length<2)return null;
    const floors=end.levels.slice(), sums=floors.map(()=>0);
    let prior=0;
    for(let k=rows.length-2;k>=0;k--){
      const row=rows[k];
      const duration=Math.min(4000,...end.clocks.map((t,i)=>t-row.clocks[i]));
      for(let j=0;j<sums.length;j++){
        floors[j]=Math.min(floors[j],row.levels[j]);
        sums[j]+=floors[j]*(duration-prior)/4000;
      }
      prior=duration;
      if(duration===4000)break;
    }
    const values=sums.map(x=>Math.min(100,x));
    return {values,low:Math.min(...values),high:Math.max(...values),span:prior};
  }
  function museFrame(f,synthetic){
    if(synthetic)return f;
    const q=f.quality||{},p=q[P],s=q[S],h=q[H];
    if(q.motion?.source!=='muse:accelerometer-vector-rms')return null;
    const match=/^muse:(classic|athena|unknown):optical-channel-([0-9]|1[0-5])$/.exec(p?.source);
    if(!match||p.source!==s?.source||p.corroboration!=='optical-channel agreement'||
       s.corroboration!=='optical-channel agreement'||s.received_at!==p.received_at||
       p.source_kind!=='device-reported'||s.source_kind!=='device-reported'||
       !p.valid||!s.valid||p.channel!==+match[2]||s.channel!==p.channel||
       p.protocol!==match[1]||s.protocol!==p.protocol||!num(p.pulse_rate_bpm)||
       s.pulse_rate_bpm!==p.pulse_rate_bpm)return null;
    if(h?.source===p.source+':pulse-rate'){
      if(f[H]!==p.pulse_rate_bpm)return null;
      return f;
    }
    if(h?.source!=='hume:device-reported-heart-rate'||h.source_kind!=='device-reported'||
       h.valid!==true||!num(f[H])||f[H]<25||f[H]>240||!num(h.received_at)||
       h.received_at>f.received_at+100||f.received_at-h.received_at>5000||
       Math.abs(f[H]-p.pulse_rate_bpm)>Math.max(8,.15*f[H]))return null;
    return {...f,[H]:p.pulse_rate_bpm,quality:{...q,[H]:{...p,source:p.source+':pulse-rate'}}};
  }
  // Local clock for freshness and frame time. Also preserve unshifted,
  // server-side receipts when the relay has translated clocks.
  function clocks(f,withEEG,synthetic){
    const q=f.quality, pulse=q[P], motion=synthetic?f:q.motion;
    const picked=[f,pulse,motion,...(withEEG?[q[E]]:[])];
    let times=picked.map(v=>v?.received_at);
    if(!times.every(num))return null;
    const origins=picked.map(v=>v?.origin_received_at);
    if(origins.some(x=>x!=null)){
      if(!origins.every(num))return null;
      const offset=origins[0]-times[0];
      if(origins.some((t,i)=>Math.abs(t-times[i]-offset)>1)||
         q[S]?.origin_received_at!==origins[1]||q[H]?.origin_received_at!==origins[1])return null;
      times=times.concat(origins);
    }
    return times;
  }
  function create({now=Date.now,synthetic=false,demo=false}={}){
    let v2,internalNow,seed,selected,rows,previous,result,history,error,token;
    function reset(preview=false){
      v2=V2.create({synthetic,now:()=>internalNow??now()});
      seed=preview&&synthetic;selected=seed;previous=result=null;
      rows=[];history=[];error='';token=null;
    }
    reset(demo);
    function clearRun(why){
      rows=[];result=null;history=[];error=why;
    }
    function breakStream(){
      const active=selected;reset(false);selected=active;
    }
    function ingest(input){
      const t=input?.received_at;
      if(!num(t)||input.source!==(synthetic?'synthetic':'device-reported'))return;
      const q=input.quality||{};
      if(!selected&&!synthetic&&q.motion?.source==='muse:accelerometer-vector-rms'&&
         /^muse:.*:optical-channel-/.test(q[P]?.source||''))selected=true;
      if(seed){
        // Fixed synthetic prelude, derived from the first observation time.
        // Replay uses the same generator. No prelude on personal sessions.
        seed=false;
        try{
          for(let i=122;i>=1;i--){
            internalNow=t-i*1000;
            ingest(V1.demoFrame(internalNow,0));
          }
        }finally{internalNow=null}
      }
      const f=museFrame(input,synthetic);
      if(!f){
        if(selected)v2.hold('Waiting for two agreeing Muse optical channels',t);
        clearRun('Needs two agreeing Muse optical channels');previous=null;
        return;
      }
      const ok=v2.ingest(f),s=v2.snapshot();
      if(!ok||!s.estimate){
        clearRun(s.reason||'');previous=null;token=null;return;
      }
      if(s.sampleAt!==t)return; // ignored fast frame
      const stamp=clocks(f,s.reference.channels.includes(E),synthetic);
      const key=s.reference.start+'|'+s.reference.channels.join();
      if(key!==token){clearRun('');previous=null;token=key}
      if(!stamp){clearRun('Inconsistent receipt times');previous=null;return}
      const gaps=previous&&previous.length===stamp.length?stamp.map((x,i)=>x-previous[i]):null;
      if(!gaps||gaps.some(x=>x>2000||x<=0)||!s.estimate.contiguous){
        clearRun(gaps?.some(x=>x<=0||x>2000)?'Signal timing interrupted. Rebuilding the four-second window.':'');
        if(gaps?.some(x=>x<=0))return; // keep the high-water mark
      }
      previous=stamp;
      rows.push({clocks:stamp,levels:s.estimate.views.map(v=>v.response)});
      while(rows.length>1&&rows[1].clocks[0]<=t-4000)rows.shift();
      result=integrate(rows);
      if(result&&s.phase==="ready"){
        error='';
        history.push({timestamp:t,value:result.low});
        history=history.filter(row=>row.timestamp>=t-70000).slice(-145);
      }
    }
    function snapshot(at=now()){
      const s=v2.snapshot(at), supported=s.phase==='ready'?result:null;
      return {selected,reference:s.reference,phase:s.phase,reason:error||s.reason,
        supported:supported?.low??null,high:supported?.high??null,span:supported?.span??null,
        sampleAt:s.sampleAt};
    }
    function display(original,at=now(),info=snapshot(at)){
      if(!info.selected)return original;
      const value=info.supported, ready=num(value), ref=info.reference;
      const phase=ready?'ready':info.phase==='ready'?'held':info.phase;
      const series=ready?history.map(p=>({...p})):[];
      let sustainedSeconds=0;
      for(let i=series.length-1;i>=0 && series[i].value>=68;i--)
        sustainedSeconds=(series.at(-1).timestamp-series[i].timestamp)/1000;
      const recent=series.filter(p=>at-p.timestamp<=10000),prior=series.filter(p=>at-p.timestamp>=50000&&at-p.timestamp<=70000);
      const delta=recent.length>=3&&prior.length>=3?median(recent.map(p=>p.value))-median(prior.map(p=>p.value)):null;
      return {modelVersion:version,source:original.source,track:'optical',sustainedSeconds,
        phase,value,label:'Sustained change',history:series,reference:ref,
        reason:info.reason||(phase==='warming'?'Collecting a second observation':phase==='stale'||phase==='held'?'Waiting for fresh, aligned signals':
          !ready?'Waiting for Muse optical data':''),
        coverage:ref.channels.includes(E)?'Pulse + EEG':'Pulse only',
        trend:{delta,direction:delta===null?'unavailable':delta>2?'rising':delta< -2?'falling':'steady'}};
    }
    return Object.freeze({ingest,snapshot,display,reset,breakStream});
  }
  return Object.freeze({create,version});
});
