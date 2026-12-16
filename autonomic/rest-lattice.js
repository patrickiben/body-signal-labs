/* Rest scene. The estimate sets warmth and density. Newer session samples sit
   closer to the camera. A thin lens, differential rotation and ribbons of
   light surround the passage. Breath changes geometry independently of the
   measure. Float targets allow region-by-region luminance limiting. */
(function (root) {
  "use strict";
  const MAX_MOMENTS = 256;
  const VS = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = aPos * .5 + .5; gl_Position = vec4(aPos, 0., 1.); }`;
  const HEAD = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv; out vec4 o;
`;
  const SCENE_FS = HEAD + `
uniform vec2 uRes, uLens, uDrift;
uniform vec3 uCam;
uniform float uThetaE, uShadow, uWave, uWaveGain, uShift, uFirst, uMomentCount, uHashBase,
  uWarm, uFade, uTime, uGain, uPix, uStars, uBand, uDirect;
uniform int uPlanes, uSteps;
uniform sampler2D uMoments;

float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p, float octaves){ float a = .5, s = 0.;
  for (int i = 0; i < 4; i++) { if (float(i) >= octaves) break; s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; }
  return s; }

const vec3 ICE = vec3(.076,.58,1.), FIRE = vec3(1.,.376,.064), IRIS = vec3(.465,.117,.89);

mat2 rotate(float a) { float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
float bell(float x){return exp(-x*x);}
float fall(float x){return 1./(1.+x*x);}
float distLine(float x){return abs(fract(x+.5)-.5);}
vec3 temperature(float s){
  return s<0.?vec3(.43,.46,.76):mix(mix(ICE,vec3(.7,.36,.95),smoothstep(.02,.58,s)),FIRE,smoothstep(.45,.99,s));
}

// A ray hits each ribbon at a different depth. Evaluate in turns so the
// two sides of the angular seam share the same contours, including the knots.
vec3 weave(vec2 ray, float layer, float travel, float level, vec3 dye){
  vec2 p=rotate(layer*1.73+.16*sin(travel*.43+layer))*ray;
  float range=sqrt(dot(p,p)+.0003);
  float z=(.86+.33*layer)/range;
  vec2 n=p/range;
  float phi=atan(p.y,p.x+1e-8);
  float winding=phi+.26*z+.11*sin(.83*z+layer)-.085*travel;
  float side=cos(winding);
  float strength=smoothstep(-.62,.94,side);
  float along=18.*winding/6.28318531+.46*n.y+.48*layer;
  float across=2.75*log(1.+z)+1.55*n.x+.45*sin(2.*phi+layer+.4*z)+.54*travel;
  float a=distLine(along), b=distLine(across);
  float du=clamp(fwidth(along),.001,1.), dv=clamp(fwidth(across),.001,1.);
  // Use the unit vector for the angular derivative across atan's cut.
  if (du>.8) du=min(1.,length(fwidth(vec2(sin(winding),cos(winding))))*2.865);
  float x=.016+.53*du, y=.018+.55*dv;
  float strand=fall(a/x)*.016/x, gate=fall(b/y)*.018/y;
  float fringe=.011*fall(a/.135)+.011*fall(b/.13);
  float knot=fall(a/(x+.065))*fall(b/(y+.058));
  float pin=fall(a/(x+.004))*fall(b/(y+.005));
  float fold=cos(winding+.5*sin(.59*z-travel*.23)+.53*layer);
  float ridge=fall((fold-.78)/.083);
  float fine=distLine(3.*along+.19*n.x+.23*sin(.8*across));
  vec3 tint=layer<.5?ICE:layer<1.5?FIRE:IRIS;
  tint=mix(tint,dye,.08+.28*level);
  float light=(.17+.53*strength)*(.86+1.73*ridge);
  float weaveLight=.34*strand+.24*gate+fringe+.36*knot+.017*ridge;
  float silk=fall(fine/(.024+du))*(.024/(.024+du));
  float fog=exp(-z*.105)*smoothstep(.34,1.36,z);
  float flash=1.+uWaveGain*.87*bell((z-uWave)/1.7);
  return fog*light*flash*(tint*(weaveLight+(.028+.16*ridge)*silk)+mix(tint,vec3(1.),.58)*(1.72*pin+.068*knot));
}

// Drifting particles lie at a sequence of depths, so nearby ones pass
// overhead while the background sky remains at optical infinity.
vec3 motes(vec2 ray, float phase){
  vec3 dust=vec3(0.);
  float f=fract(phase), base=floor(phase);
  for(int i=0;i<6;i++){
    float z=float(i)+1.-f;
    vec2 point=(ray*z+uCam.xy)*3.9+(base+float(i))*vec2(8.3,18.9);
    vec2 cell=floor(point), j=h22(cell);
    vec2 offset=fract(point)-(.18+.64*h22(cell+5.2));
    vec2 rad=normalize(ray+vec2(.00001));
    float aa=min(length(fwidth(point)),.28);
    float w=.009+j.x*j.x*.014;
    float sigma=sqrt(w*w+.18*aa*aa);
    float tail=dot(offset,rad)/(.011+sigma);
    float crosswise=dot(offset,vec2(rad.y,-rad.x))/sigma;
    float m=tail*tail+crosswise*crosswise;
    float amp=smoothstep(.15,.88,z)*(1.-smoothstep(3.1,6.,z))*pow(j.y,4.);
    vec3 tint=mix(vec3(.46,.71,1.),vec3(1.,.77,.49),j.x);
    dust+=amp*tint*(1.45*exp(-m)+.085*exp(-m*.087))*w*w/(sigma*sigma);
  }
  return dust;
}

void main(){
  float side=min(uRes.x,uRes.y);
  vec2 p=(gl_FragCoord.xy-.5*uRes)/side*1.15;
  vec2 th=p-uLens;
  float r=length(th), ein=uThetaE, clock=uTime;
  float level=max(0.,uWarm);
  vec3 dye=temperature(uWarm);
  float power=uWarm<0.?1.07:.82+level*1.12;
  // Point-mass bending, followed by differential rotation as rays pass
  // the throat. The opposite sign gives the inverted image inside it.
  float rotation=(1.38+2.24*ein+.11*sin(clock*.135))/(1.+7.4*r*r)-.24;
  vec2 q=uLens+rotate(rotation)*th*(1.-ein*ein/max(r*r,1e-6));
  float captured=smoothstep(uShadow*ein*.72,uShadow*ein*1.26,r);
  float squeeze=clamp(length(fwidth(q))/max(length(fwidth(p)),1e-6),.05,60.);
  float pix=uPix*squeeze;
  vec3 d=normalize(vec3(q,1.));
  d.xz=rotate(-uDrift.x)*d.xz;
  d.yz=rotate(uDrift.y)*d.yz;
  float dz=max(d.z,.2);
  vec2 sv=d.xy/dz;
  float travel=clock*.41;
  vec3 col=vec3(0.);
  // Sweeping planes along three different axes. They share the lens,
  // with a closer band of filaments passing between it and the viewer.
  vec2 foreground=rotate(rotation*.76)*th+uLens+vec2(uDrift.x,-uDrift.y);
  col+=weave(foreground+vec2(.10,-.025),0.,travel,level,dye);
  col+=weave(sv+vec2(-.065,.074),1.,travel,level,dye);
  col+=weave(sv+vec2(.038,-.093),2.,travel,level,dye)*.64;
  col*=power;
  col+=motes(mix(foreground,sv,.36),travel)*(.7+.6*level);
  float w=.0031;
  vec2 home=floor(uCam.xy);
  // Moment layers: square frames of cross strands, one layer per moment, newest nearest.
  for (int k = 0; k < 64; k++) {
    if (k >= uPlanes) break;
    float z = .55 + float(k) + uShift;
    float t = (z - uCam.z) / dz;
    vec2 hp = uCam.xy + d.xy * t;
    if (dot(hp-uCam.xy,hp-uCam.xy)>48.) break;
    vec4 m = float(k) < uMomentCount ? texelFetch(uMoments, ivec2(k, 0), 0) : vec4(0.);
    bool encoded = m.g > .5;
    float fp = t * pix;
    float we = sqrt(w * w + .45 * fp * fp);
    float a = w / we;
    vec2 g = abs(hp - floor(hp + .5));
    vec2 cell = floor(hp);
    float key = uHashBase - float(k);
    float density = encoded ? .04 + .30 * m.r : .03;
    // Round caps extend through all four quadrants of a crossing.
    // The random transverse strands taper at both ends of their own segment.
    vec2 nearest=floor(hp+.5), rel=nearest-home;
    vec2 outside=max(abs(hp-home-.5)-.5,0.);
    bool insideX=rel.x==0.||rel.x==1., insideY=rel.y==0.||rel.y==1.;
    vec2 fade=smoothstep(vec2(0.),vec2(.072),g);
    float litX=max(insideY?bell(outside.x/we):0.,fade.x*step(h31(vec3(cell.x,nearest.y,key+.37)),density));
    float litY=max(insideX?bell(outside.y/we):0.,fade.y*step(h31(vec3(nearest.x,cell.y,key+.71)),density));
    float joint=(insideX&&insideY)?1.:step(h31(vec3(nearest,key+.28)),density);
    vec2 off=hp-uCam.xy;
    float radial=exp(-dot(off,off)/5.);
    float lx=a*bell(g.y/we)*litX, ly=a*bell(g.x/we)*litY;
    float dist2=dot(g,g)/(we*we);
    float node=joint*a*a*(exp(-dist2*.22)*2.7+.21*exp(-dist2*.012));
    vec3 c=encoded?temperature(m.r):mix(IRIS,ICE,.52);
    float bright=(encoded?.58+.57*m.r:.29)*radial;
    float fog=exp(-t*.086);
    float near=smoothstep(.3,1.26,t);
    float wave=1.+uWaveGain*bell((z-uWave)/1.45);
    float first=k==0?uFirst:1.;
    col+=(c*(lx+ly)*.39+mix(c,vec3(1.),.22)*node)*bright*fog*near*wave*first;
  }
  // Threads: long strands along depth through every layer, found by walking grid cells along
  // the ray's sideways path. Each thread is counted once, from the cell holding its closest point.
  float len2 = length(d.xy);
  if (len2 > 1e-4) {
    vec2 u = d.xy / len2, ro = uCam.xy;
    float smax = min(46. * len2, 8.6);
    vec2 cell = floor(ro);
    vec2 sgn = vec2(u.x >= 0. ? 1. : -1., u.y >= 0. ? 1. : -1.);
    vec2 inv = 1. / max(abs(u), vec2(1e-5));
    vec2 sNext = (cell + max(sgn, 0.) - ro) * sgn * inv;
    float sIn = 0.;
    for (int i = 0; i < 48; i++) {
      if (i >= uSteps || sIn > smax) break;
      float sOut = min(sNext.x, sNext.y);
      for (int c = 0; c < 4; c++) {
        vec2 P = cell + vec2(float(c & 1), float(c >> 1));
        vec2 rel = P - ro;
        float sc = dot(rel, u);
        if (sc <= 0. || sc < sIn || sc >= sOut) continue;
        float h = abs(rel.x * u.y - rel.y * u.x);
        float t = sc / len2;
        float z = uCam.z + t * d.z;
        float we = sqrt(w * w + .45 * (t * pix) * (t * pix));
        float I = (w / we) * exp(-h * h / (we * we));
        float strength = .35 + .65 * h21(P + 17.);
        float e = (z - uWave) / 1.5;
        float wave = 1. + uWaveGain * 1.2 * exp(-e * e);
        col += mix(ICE,dye,.4) * power * I * strength * exp(-t * .072 - dot(rel, rel) / 10.) * smoothstep(.3, 1.4, t) * wave * .28;
      }
      if (sNext.x < sNext.y) { sIn = sNext.x; cell.x += sgn.x; sNext.x += inv.x; }
      else { sIn = sNext.y; cell.y += sgn.y; sNext.y += inv.y; }
    }
  }

  // A deep background on the far side of the throat, visible even
  // in the shadow. Different parallax at each distance preserves depth.
  vec2 sky=rotate(-.37)*sv;
  vec2 hole=rotate(1.15+rotation*.64)*th/max(ein,.01);
  vec2 farRay=mix(hole,sky,captured);
  float y=sky.y+.048+.12*sin(sky.x*3.5+.04*clock);
  float cloud=fbm(sky*3.6+vec2(1.4,5.3),max(1.,uBand));
  float wisps=fbm(sky*13.+5.4*cloud,max(1.,uBand));
  float gas=bell((y+.21*(cloud-.51))/.139)*(.27+cloud)*(1.-.68*smoothstep(.25,.71,wisps));
  vec3 skyColor=mix(vec3(.21,.21,.66),mix(vec3(.73,.32,.47),dye,.44),cloud);
  col+=skyColor*power*(.089*gas+.007*cloud);
  float gap=length(sv);
  col+=dye*(.52*bell(gap/.031)+.066*bell(gap/.116))*(1.+.35*uWaveGain*smoothstep(8.,14.,uWave));
  float depth=length(hole);
  vec2 dust=rotate(.53+.47/(depth+.22))*hole;
  float streak=dust.y+.03*sin(dust.x*16.+clock*.115);
  float dustCloud=fbm(dust*21.+clock*.017,3.);
  vec3 beyond=mix(vec3(.095,.24,.75),vec3(.76,.38,.15),dustCloud);
  beyond*=.22*bell(streak/.074)*dustCloud+.36*bell(streak/.016)*bell(depth/.21);
  beyond+=vec3(.69,.78,1.)*(2.21*bell(depth/.011)+.25*bell(depth/.06));
  col=mix(beyond,col,captured);
  float pixel=min(.03,length(fwidth(farRay))*.707);
  for(int l=0;l<2;l++){
    if(float(l)>=uStars)break;
    float N=l==0?31.:83.;
    vec2 g=farRay*N+float(l)*41.7;
    vec2 id=floor(g), f=fract(g);
    vec2 hs=h22(id);
    vec2 pos=.22+.56*h22(id+3.1);
    float sigma=(l==0?.00095:.00052)*N;
    float se2=sigma*sigma+.42*pixel*pixel*N*N;
    float dd=dot(f-pos,f-pos)/se2;
    float b=(l==0?1.25:.54)*pow(hs.y,6.)*sigma*sigma/se2*(exp(-dd)+.064*exp(-dd*.096));
    vec3 tint=mix(vec3(.58,.77,1.),vec3(1.,.79,.57),h21(id+9.));
    col+=tint*b;
  }
  col*=mix(.56,1.,uGain)*mix(vec3(.85,.99,1.16),vec3(1.26,.93,.74),level)*(1.-.28*smoothstep(.38,1.08,length(p)));
  col=col*col/(col+vec3(.008)) + vec3(.0014,.002,.006);
  col = (1. - exp(-col * 1.1)) * uFade;
  if (uDirect > .5) {
    col = pow(col, vec3(1. / 2.2));
    col += (h21(gl_FragCoord.xy) - .5) / 255.;
  }
  o = vec4(col, 1.);
}`;
  // The limiter, as in the AV labs: each region may change luminance only so fast, either way.
  const LIMIT_FS = HEAD + `
uniform sampler2D uCur, uPrev; uniform float uLod, uMax;
void main(){
  float cur = dot(textureLod(uCur, vUv, uLod).rgb, vec3(.2126, .7152, .0722));
  float prev = texture(uPrev, vUv).r;
  o = vec4(prev + clamp(cur - prev, -uMax, uMax), cur, 0., 1.);
}`;
  const OUT_FS = HEAD + `
uniform sampler2D uScene, uLim;
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec3 c = textureLod(uScene, vUv, 0.).rgb;
  vec2 L = texture(uLim, vUv).rg;
  c *= clamp((L.x + .003) / (L.y + .003), .05, 4.);
  c = pow(min(c, vec3(1.)), vec3(1. / 2.2));
  o = vec4(c + (h21(gl_FragCoord.xy) - .5) / 255., 1.);
}`;

  function create(canvas) {
    let gl = null;
    try {
      gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false,
        premultipliedAlpha: false, preserveDrawingBuffer: true, powerPreference: "default" });
    } catch { gl = null; }
    if (!gl) return null;
    const floatTargets = !!gl.getExtension("EXT_color_buffer_float");
    function shader(type, source) {
      const s = gl.createShader(type);
      gl.shaderSource(s, source); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost())
        throw new Error(gl.getShaderInfoLog(s) || "shader failed");
      return s;
    }
    function program(fs) {
      const p = gl.createProgram();
      gl.attachShader(p, shader(gl.VERTEX_SHADER, VS));
      gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(p, 0, "aPos");
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
        throw new Error(gl.getProgramInfoLog(p) || "link failed");
      const cache = new Map();
      return { p, loc: (n) => (cache.has(n) ? cache.get(n) : (cache.set(n, gl.getUniformLocation(p, n)), cache.get(n))) };
    }
    let scene, limit, out;
    try {
      scene = program(SCENE_FS); limit = program(LIMIT_FS); out = program(OUT_FS);
    } catch { return null; }
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const moments = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, moments);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, MAX_MOMENTS, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const momentBytes = new Uint8Array(MAX_MOMENTS * 4);
    let momentCount = 0;
    function target(w, h, mip) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      const levels = mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
      gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA16F, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return ok ? { tex, fbo, w, h } : (gl.deleteTexture(tex), gl.deleteFramebuffer(fbo), null);
    }
    const free = (t) => { if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); } };
    let width = 0, height = 0, sceneT = null, limA = null, limB = null, lod = 0, fresh = true, limiter = false;
    function resize(w, h) {
      w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
      if (w === width && h === height) return;
      width = w; height = h; canvas.width = w; canvas.height = h;
      [sceneT, limA, limB].forEach(free);
      sceneT = limA = limB = null; limiter = false;
      if (floatTargets) {
        lod = Math.max(0, Math.floor(Math.log2(Math.max(w, h) / 24)));
        const lw = Math.max(1, w >> lod), lh = Math.max(1, h >> lod);
        sceneT = target(w, h, true); limA = target(lw, lh, false); limB = target(lw, lh, false);
        limiter = !!(sceneT && limA && limB);
      }
      fresh = true;
    }
    function setMoments(list, current) {
      // Slot 0 is the moment still being lived; later slots are committed moments, newest first.
      momentBytes.fill(0);
      const all = [current, ...list].slice(0, MAX_MOMENTS);
      all.forEach((m, i) => {
        if (!m || typeof m.value !== "number" || !Number.isFinite(m.value)) return;
        momentBytes[i * 4] = Math.round(Math.min(1, Math.max(0, m.value)) * 255);
        momentBytes[i * 4 + 1] = 255;
        momentBytes[i * 4 + 2] = m.synthetic ? 255 : 0;
      });
      momentCount = all.length;
      gl.bindTexture(gl.TEXTURE_2D, moments);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, MAX_MOMENTS, 1, gl.RGBA, gl.UNSIGNED_BYTE, momentBytes);
    }
    function render(u) {
      if (gl.isContextLost()) return false;
      gl.disable(gl.BLEND);
      gl.useProgram(scene.p);
      const L = scene.loc;
      gl.uniform2f(L("uRes"), width, height);
      gl.uniform2f(L("uLens"), u.lens[0], u.lens[1]);
      gl.uniform2f(L("uDrift"), u.drift[0], u.drift[1]);
      gl.uniform3f(L("uCam"), u.cam[0], u.cam[1], u.cam[2]);
      gl.uniform1f(L("uThetaE"), u.thetaE);
      gl.uniform1f(L("uShadow"), u.shadow);
      gl.uniform1f(L("uWave"), u.wave);
      gl.uniform1f(L("uWaveGain"), u.waveGain);
      gl.uniform1f(L("uShift"), u.shift);
      gl.uniform1f(L("uFirst"), u.first);
      gl.uniform1f(L("uMomentCount"), momentCount);
      gl.uniform1f(L("uHashBase"), u.hashBase);
      gl.uniform1f(L("uWarm"), u.warm);
      gl.uniform1f(L("uFade"), u.fade);
      gl.uniform1f(L("uTime"), u.time ?? 0);
      gl.uniform1f(L("uGain"), u.gain ?? 1);
      gl.uniform1f(L("uPix"), 1.15 / Math.min(width, height));
      gl.uniform1f(L("uStars"), u.stars);
      gl.uniform1f(L("uBand"), u.band);
      gl.uniform1f(L("uDirect"), limiter ? 0 : 1);
      gl.uniform1i(L("uPlanes"), u.planes);
      gl.uniform1i(L("uSteps"), u.steps);
      gl.uniform1i(L("uMoments"), 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, moments);
      gl.bindFramebuffer(gl.FRAMEBUFFER, limiter ? sceneT.fbo : null);
      gl.viewport(0, 0, width, height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!limiter) return true;
      gl.bindTexture(gl.TEXTURE_2D, sceneT.tex);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.useProgram(limit.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, limB.fbo);
      gl.viewport(0, 0, limB.w, limB.h);
      gl.uniform1i(limit.loc("uCur"), 0);
      gl.uniform1i(limit.loc("uPrev"), 1);
      gl.uniform1f(limit.loc("uLod"), lod);
      gl.uniform1f(limit.loc("uMax"), fresh ? 1e3 : u.maxStep);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, limA.tex);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      [limA, limB] = [limB, limA];
      fresh = false;
      gl.useProgram(out.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      gl.uniform1i(out.loc("uScene"), 0);
      gl.uniform1i(out.loc("uLim"), 1);
      gl.bindTexture(gl.TEXTURE_2D, limA.tex);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE0);
      return true;
    }
    return {
      resize, setMoments, render,
      restart: () => { fresh = true; },
      lost: () => gl.isContextLost(),
      info: () => ({ renderer: "webgl2", limiter, width, height, lod }),
    };
  }

  // Project the same lens in the opposite direction for a Canvas-only display.
  // The two roots of r² - beta*r - thetaE² give direct and inverted images.
  function draw2D(ctx, w, h, u, timeline) {
    const unit = Math.min(w, h) / 1.15, [lx, ly] = u.lens, ein = u.thetaE;
    const cx = w*.5 + unit*lx, cy = h*.5 - unit*ly, time = u.time || 0;
    const turn = 1.38 + 2.24*ein + .11*Math.sin(time*.135);
    const amount = Math.max(0, u.warm), power = u.warm < 0 ? .94 : .68 + amount*.99;
    const mix = (a,b,x) => a.map((v,i) => Math.round(v+(b[i]-v)*x));
    const ice=[72,182,255], fire=[255,158,74], iris=[181,116,255];
    const tint = v => v < 0 ? [149,154,240] : v < .5 ? mix(ice,iris,v*2) : mix(iris,fire,2*v-1);
    const dye=tint(u.warm);
    const rgba=(c,a) => "rgba("+c.join(",")+","+Math.min(1,Math.max(0,a))+")";
    const project = (x,y,other=false) => {
      x -= lx+u.drift[0]; y -= ly-u.drift[1];
      const beta=Math.sqrt(x*x+y*y+.0000001), disc=Math.sqrt(beta*beta+4*ein*ein);
      const r=.5*(beta+(other ? -disc : disc)), theta=.24-turn/(1+7.4*r*r);
      const s=Math.sin(theta), c=Math.cos(theta);
      return [cx+unit*(x*c-y*s)*r/beta, cy-unit*(y*c+x*s)*r/beta];
    };
    ctx.fillStyle="#080c1b"; ctx.fillRect(0,0,w,h);
    ctx.globalCompositeOperation="lighter";
    ctx.globalAlpha=u.fade*(.57+.43*(u.gain??1));
    const glow=(x,y,size,color,a) => {
      const g=ctx.createRadialGradient(x,y,0,x,y,size);
      g.addColorStop(0,rgba(color,a)); g.addColorStop(.28,rgba(color,a*.29)); g.addColorStop(1,rgba(color,0));
      ctx.fillStyle=g; ctx.fillRect(x-size,y-size,size*2,size*2);
    };
    const stroke=(color,width,alpha) => {
      for (const [scale,opacity] of [[9,.069],[3,.17],[1,1]]) {
        ctx.lineWidth=scale*width; ctx.strokeStyle=rgba(color,opacity*alpha); ctx.stroke();
      }
    };
    ctx.lineJoin=ctx.lineCap="round";
    const span=unit*ein;
    glow(cx,cy,span*4,dye,.105*power);
    // Stars at different depths pass at different apparent speeds.
    let seed=63421;
    const random=() => (seed=seed*16807%2147483647)/2147483647;
    for(let i=0;i<2180;i++) {
      const a=random()*Math.PI*2, d=.38+random()*2.45;
      const z=.5+((random()*6+6-(time*.41)%6)%6);
      const [x,y]=project(d*Math.cos(a)/z,d*Math.sin(a)/z,i%9===0);
      const size=.6+random()**4*1.45;
      const alpha=power*Math.min(1,z-.5,6.5-z)*size*.36;
      ctx.fillStyle=rgba(i%3?[162,198,255]:[255,202,170],alpha);
      ctx.fillRect(x,y,size,size);
      if(size>1.8)glow(x,y,size*4,[165,199,255],alpha*.48);
    }
    for(let layer=0;layer<3;layer++){
      const color=mix([ice,fire,iris][layer],dye,u.warm<0?.04:.08+.42*amount);
      const path=(a,z) => {
        const f=a+.085*time-.235*z+.28*Math.sin(z*.54+layer);
        const radius=(.9+layer*.29+.14*Math.sin(2*a+.29*z))/z;
        return project(Math.cos(f)*radius+.09*Math.sin(layer*2.3),
                       Math.sin(f)*radius-.064*Math.cos(layer*2.3),layer===2);
      };
      for(let i=0;i<22;i++){
        const a=i*Math.PI/11+layer*1.84;
        ctx.beginPath();
        for(let k=0;k<=128;k++){
          const z=.58*Math.exp(k*.027), [x,y]=path(a,z);
          if(k===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
        }
        const bright=(.25+.75*Math.cos(a*.5-layer+.1*time)**4)*power;
        stroke(color,(i%4?1:1.9)*Math.min(1.5,unit/600),bright*(layer===2?.35:.65));
      }
      for(let j=0;j<12;j++){
        const z=.85*Math.exp((j-(time*.23)%1)*.273);
        const wave=1+u.waveGain*Math.exp(-(((z-u.wave)/1.6)**2));
        const bright=power*wave*Math.min(1,Math.max(0,(z-.65)*3))*Math.max(0,1-z/17);
        ctx.beginPath();
        for(let k=0;k<=132;k++){
          const a=k*Math.PI/66+layer*1.84, [x,y]=path(a,z);
          if(k===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
          if(k%6===0 && k<132){
            const weight=bright*(.19+.76*Math.cos(.5*a-layer+.1*time)**4);
            glow(x,y,Math.max(3,unit*.028/z),color,weight);
            glow(x,y,Math.max(1.7,unit*.007/z),[255,248,237],weight);
          }
        }
        stroke(color,Math.max(.42,1.5/z),bright*.46);
      }
    }
    for(let j=Math.min(u.planes,28)-1;j>=0;j--){
      const m=j===0?timeline.current:timeline.list[j-1];
      const v=Number.isFinite(m?.value)?m.value:-1, z=.55+j+u.shift;
      const wave=1+u.waveGain*Math.exp(-(((z-u.wave)/1.5)**2));
      const alpha=(v<0?.14:.38+.55*v)*Math.exp(-z*.16)*wave*(j===0?u.first:1);
      const corners=[[0,0],[1,0],[1,1],[0,1],[0,0]];
      ctx.beginPath();
      for(let i=0;i<4;i++){
        const a=corners[i],b=corners[i+1];
        for(let k=0;k<32;k++){
          const [x,y]=project((a[0]+(b[0]-a[0])*k/32-u.cam[0])/z,(a[1]+(b[1]-a[1])*k/32-u.cam[1])/z);
          if(i+k===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
          if(k===0)glow(x,y,14/z,tint(v),alpha);
        }
      }
      ctx.closePath(); stroke(tint(v),Math.max(.55,2.15/z),alpha);
    }
    ctx.globalCompositeOperation="source-over";
    const aperture=ctx.createRadialGradient(cx,cy,0,cx,cy,span*.64);
    aperture.addColorStop(0,"#060919"); aperture.addColorStop(.49,"#08081a"); aperture.addColorStop(1,"rgba(7,8,26,0)");
    ctx.fillStyle=aperture;ctx.fillRect(cx-span,cy-span,span*2,span*2);
    glow(cx,cy,span*.28,[84,159,249],.42);glow(cx,cy,span*.064,[232,242,255],.97);
  }

  const api = Object.freeze({ create, draw2D, MAX_MOMENTS });
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RestLattice = api;
})(typeof window !== "undefined" ? window : globalThis);
