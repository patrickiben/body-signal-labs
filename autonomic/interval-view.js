(function(){
  'use strict';
  function mount(el,live){
    el.innerHTML=`
      ${live?'<div class="ir-reading"><span data-source></span><span><strong data-score>—</strong> / 100</span></div>':''}
      <div data-trace hidden>
        <svg class="ir-plot" viewBox="0 0 300 80" role="img" aria-label="Response over the last 60 seconds">
          <path class="ir-grid" d="M2 4H298M2 40H298M2 76H298"/>
          <path data-plot/>
          <circle r="2.7"/>
        </svg>
        <div class="ir-time"><span>60 s ago</span><span>${live?'Now':'Cursor'}</span></div>
      </div>`;
  }
  function render(el,a){
    const score=el.querySelector('[data-score]');
    const ready=Number.isFinite(a.value);
    if(score){
      const device=a.track==='optical'?a.coverage:a.reference?.channels?.length===1?'Heart rate':'Live signals';
      el.querySelector('[data-source]').textContent=a.source==='synthetic'?'Demo':ready?device:
        a.phase==='calibrating'?'Calibrating':a.phase==='held'?'Signal paused':'Waiting for signals';
      score.textContent=ready?a.value.toFixed(1):'—';
    }
    const points=a.history||[], end=points.at(-1)?.timestamp;
    const trace=el.querySelector('[data-trace]');
    trace.hidden=!ready||points.length<2;
    if(trace.hidden)return;
    let prior=-Infinity,d='',x,y;
    for(const p of points){
      if(p.timestamp<end-60000||!Number.isFinite(p.value))continue;
      x=(298-(end-p.timestamp)*296/60000).toFixed(2);
      y=(76-p.value*.72).toFixed(2);
      d+=(p.timestamp-prior>(a.track==='optical'?2000:5000)?'M':'L')+x+' '+y;
      prior=p.timestamp;
    }
    el.querySelector('[data-plot]').setAttribute('d',d);
    const dot=el.querySelector('circle');
    dot.setAttribute('cx',x);dot.setAttribute('cy',y);
  }
  window.IntervalView=Object.freeze({mount,render});
})();
