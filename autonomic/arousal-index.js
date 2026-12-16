/* Robust pulse and EEG projection with a fixed personal baseline. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./multivariate-engine.js'));
  else root.IntervalArousal = factory(root.TelemetryMultivariate);
})(globalThis, function (original) {
  'use strict';
  if (original?.modelVersion !== 'multivariate-1') throw Error('Missing sensor analysis module');
  const modelVersion = 'interval-iai-2';
  const keys = ['heart_rate_bpm','pulse_rmssd_ms','pulse_sdnn_ms','eeg_beta_alpha'];
  const direction = [1,-1,-1,1], floors = [3,5,5,.15];
  const maxGap = 2000;
  const sorted = xs => xs.slice().sort((a,b) => a-b);
  const median = a => (a[(a.length-1)>>1]+a[a.length>>1])/2;
  const positive = x => Math.max(0,x);

  function fit(rows) {
    return rows[0].x.map((_,j) => {
      const center = median(sorted(rows.map(row => row.x[j])));
      const deviations = sorted(rows.map(row => Math.abs(row.x[j]-center)));
      return {key:keys[j], center, scale:Math.max(floors[j],1.4826*median(deviations)),
        quiet:deviations[Math.ceil(.9*rows.length)-1]};
    });
  }
  function project(x,anchor) {
    const signed = anchor.map(({center,scale,quiet},j) => {
      const d = direction[j]*(x[j]-center);
      return Math.sign(d)*Math.min(1,positive(Math.abs(d)-quiet)/(4*scale));
    });
    const [rate,rmssd,sdnn,eeg=null] = signed;
    const optical = (rate+(rmssd+sdnn)/2)/2;
    const response = eeg===null ? positive(optical) :
      (positive((optical+eeg)/2)+positive(Math.min(optical,eeg)))/2;
    return {signed,optical,eeg,response:100*response};
  }
  function create({now=Date.now,synthetic=false}={}) {
    const source=synthetic?'synthetic':'device-reported';
    const legacy=original.create({now,synthetic});
    let train,anchors,current,until,last,receipt,eegReceipt,reason,sampleAt;
    function interrupt() {
      current=null;sampleAt=null;until=-Infinity;train=[];
    }
    function reset() {
      legacy.reset();interrupt();anchors=null;reason='';
      last=receipt=eegReceipt=-Infinity;
    }
    reset();
    function hold(message,t=now()) {
      reason=message;interrupt();
      if(t>last && legacy.ingest({source,received_at:t,motion:1,quality:{}})) last=t;
      else if(!anchors) legacy.reset();
      return false;
    }
    function ingest(frame) {
      const stamp=now(),t=frame?.received_at;
      if(frame?.type!=='features'||frame.source!==source||!Number.isFinite(t)||t<=last)return false;
      if(t>stamp+100||t<stamp-5000)return hold('Waiting for current data',stamp);
      const q=frame.quality||{};
      const fresh=k=>q[k]?.valid===true && Number.isFinite(q[k].received_at) &&
        q[k].received_at<=Math.min(t,stamp)+100 && q[k].received_at>=stamp-5000 &&
        typeof q[k].source==='string' && !!q[k].source.trim() && q[k].source.length<=200 &&
        (synthetic || q[k].source_kind==='device-reported');
      const [hr,pulse,sd,eeg]=keys.map(k=>q[k]);
      if((!synthetic&&!fresh('motion'))||!Number.isFinite(frame.motion)||frame.motion<0||frame.motion>.05)
        return hold('Keep still · checking motion',t);
      if(!keys.slice(0,3).every(fresh))
        return hold('Waiting for two agreeing optical channels · 32 s of quiet data',t);
      const optical=/^muse:(athena|classic|unknown):optical-channel-\d+$/.exec(pulse.source);
      if((!synthetic&&(!optical||hr.source!==pulse.source+':pulse-rate'||sd.source!==pulse.source||
          pulse.corroboration!=='optical-channel agreement'))||
          hr.received_at!==pulse.received_at||sd.received_at!==pulse.received_at||
          pulse.received_at<=receipt||!Number.isFinite(frame.heart_rate_bpm)||
          frame.heart_rate_bpm<25||frame.heart_rate_bpm>240||
          ![frame.pulse_rmssd_ms,frame.pulse_sdnn_ms].every(v=>Number.isFinite(v)&&v>=0&&v<=500))
        return hold('Optical support missing or repeated',t);
      const eegOK=fresh(keys[3]) && (synthetic||(eeg.source.startsWith('muse:'+optical[1]+':eeg:') &&
        /^[0-3](,[0-3]){1,3}$/.test(eeg.source.split(':')[3]) && eeg.source.split(':').length===4 &&
        new Set(eeg.source.split(':')[3].split(',')).size===eeg.source.split(':')[3].split(',').length)) &&
        eeg.received_at>eegReceipt && Number.isFinite(frame.eeg_beta_alpha) &&
        frame.eeg_beta_alpha>=.000001 && frame.eeg_beta_alpha<=1000;
      const f={...frame,resp_rate_brpm:null,eeg_beta_alpha:eegOK?frame.eeg_beta_alpha:null};
      if(!legacy.ingest(f))return false;
      last=t;
      const snap=legacy.snapshot(stamp), ref=snap.reference;
      if(!ref.ready) anchors=null;
      if(snap.phase!=='ready' && snap.phase!=='calibrating') {
        interrupt();reason='Signal held · check fit and stay still';return true;
      }
      if(snap.research.received_at!==t)return true;
      receipt=pulse.received_at;
      const hasEEG=ref.channels.includes(keys[3]);
      if(hasEEG)eegReceipt=eeg.received_at;
      const x=keys.slice(0,hasEEG?4:3).map(k=>f[k]);
      if(!anchors && train[0]?.t!==ref.start)interrupt();
      const contiguous=current!==null && Math.max(stamp,t)<=until && t-sampleAt<=maxGap;
      until=Math.min(t,receipt,synthetic?t:q.motion.received_at,hasEEG?eegReceipt:t)+5000;
      sampleAt=t;reason='';
      if(!anchors){
        train.push({t,x});current=null;
        if(!ref.ready)return true;
        if(train.length!==ref.count||train[0].t!==ref.start||t!==ref.end)
          throw Error('Calibration observations differ from the frozen reference');
        const mid=(ref.start+ref.end)/2;
        anchors=[train,train.filter(r=>r.t<mid),train.filter(r=>r.t>=mid)].map(fit);
        train=[];
        return true;
      }
      current={views:anchors.map(a=>project(x,a)),contiguous};
      return true;
    }
    function snapshot(stamp=now()) {
      const v1=legacy.snapshot(stamp),r=v1.reference;
      const live=stamp<=until && v1.phase==='ready' && sampleAt===v1.research.received_at;
      const estimate=live && current ? structuredClone(current) : null;
      const phase=live ? (estimate?.contiguous?'ready':'warming') :
        (v1.phase==='ready'||(v1.phase==='calibrating'&&stamp>until)?'held':v1.phase);
      const {ready,progress,seconds,requiredSeconds,requiredSamples,channels,resetNeeded,start,end,count}=r;
      return {modelVersion,source,phase,sampleAt,until,reason,
        reference:{ready,progress,seconds,requiredSeconds,requiredSamples,channels,resetNeeded,start,end,count,
          anchors:anchors?structuredClone(anchors):null},
        estimate};
    }
    return Object.freeze({ingest,snapshot,reset,hold});
  }
  return Object.freeze({modelVersion,create});
});
