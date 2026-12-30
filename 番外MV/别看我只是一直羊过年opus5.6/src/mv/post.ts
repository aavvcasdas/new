import * as THREE from 'three';

/** 后期：移轴景深 + 泛光 + 调色 + 羊毛边 iris 转场 + 甩镜模糊 + 字幕层合成。单 pass 完成最终合成。 */
const VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

export interface PostState {
  focus: number; range: number; blur: number; // 景深
  whipX: number; whipY: number; // 甩镜
  irisR: number; irisX: number; irisY: number; irisCol: THREE.Color; // 羊毛 iris，irisR>=2 为全开
  flash: number; flashCol: THREE.Color; fade: number; sat: number; expo: number; warm: number; vig: number;
  punch: number; // 径向色散冲击
}

export class Post {
  rt: THREE.WebGLRenderTarget; a: THREE.WebGLRenderTarget; b: THREE.WebGLRenderTarget; c: THREE.WebGLRenderTarget; d: THREE.WebGLRenderTarget;
  quad: THREE.Mesh; scene = new THREE.Scene(); cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  bright: THREE.ShaderMaterial; blurM: THREE.ShaderMaterial; fin: THREE.ShaderMaterial;
  s: PostState = {
    focus: 6, range: 4, blur: 1, whipX: 0, whipY: 0, irisR: 3, irisX: 0.5, irisY: 0.5, irisCol: new THREE.Color('#fff6e6'),
    flash: 0, flashCol: new THREE.Color('#fff'), fade: 0, sat: 1, expo: 1, warm: 0, vig: 1, punch: 0,
  };
  constructor(private r: THREE.WebGLRenderer, w: number, h: number, private samples = 4) {
    const mk = (ww: number, hh: number) => new THREE.WebGLRenderTarget(ww, hh, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.a = mk(w >> 2, h >> 2); this.b = mk(w >> 2, h >> 2); this.c = mk(w >> 4, h >> 4); this.d = mk(w >> 4, h >> 4);
    this.bright = new THREE.ShaderMaterial({
      vertexShader: VS, depthTest: false, depthWrite: false, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() } },
      fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
      void main(){ vec3 c=vec3(0.); for(int i=-1;i<=1;i+=2) for(int j=-1;j<=1;j+=2){ vec3 s=min(texture2D(t,vUv+vec2(float(i),float(j))*px).rgb,vec3(6.)); float l=max(max(s.r,s.g),s.b); c+=s*smoothstep(.82,1.7,l); }
      gl_FragColor=vec4(c*.25,1.); }`,
    });
    this.blurM = new THREE.ShaderMaterial({
      vertexShader: VS, depthTest: false, depthWrite: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } },
      fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 d;
      void main(){ vec3 c=texture2D(t,vUv).rgb*.2; float w[4]; w[0]=.16; w[1]=.12; w[2]=.08; w[3]=.04; for(int i=0;i<4;i++){ vec2 o=d*(float(i)*1.6+1.2); c+=(texture2D(t,vUv+o).rgb+texture2D(t,vUv-o).rgb)*w[i]; } gl_FragColor=vec4(c,1.); }`,
    });
    this.fin = new THREE.ShaderMaterial({
      vertexShader: VS, depthTest: false, depthWrite: false,
      uniforms: {
        t: { value: null }, z: { value: null }, b1: { value: null }, b2: { value: null }, ov: { value: null }, ovOn: { value: 0 }, asp: { value: 16 / 9 }, near: { value: 0.1 }, far: { value: 200 },
        dof: { value: new THREE.Vector3() }, whip: { value: new THREE.Vector2() }, iris: { value: new THREE.Vector3() }, irisCol: { value: new THREE.Color() },
        flash: { value: 0 }, flashCol: { value: new THREE.Color() }, fade: { value: 0 }, sat: { value: 1 }, expo: { value: 1 }, warm: { value: 0 }, vig: { value: 1 }, punch: { value: 0 }, time: { value: 0 },
      },
      fragmentShader: `varying vec2 vUv; uniform sampler2D t,z,b1,b2,ov; uniform float ovOn,asp,near,far,flash,fade,sat,expo,warm,vig,punch,time; uniform vec3 dof,iris,irisCol,flashCol; uniform vec2 whip;
      float dep(vec2 u){ float d=texture2D(z,u).x*2.-1.; return 2.*near*far/(far+near-d*(far-near)); }
      float coc(float d){ return clamp((abs(d-dof.x)-dof.y*.35)/dof.y,0.,1.)*dof.z; }
      float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      vec3 tone(vec3 x){ x*=.92; vec3 a=x*(x*1.95+.05)/(x*(x*1.72+.62)+.12); return clamp(a,0.,1.); }
      void main(){
        vec2 uv=vUv; vec3 col; float d0=dep(uv); float c0=coc(d0);
        vec3 acc=texture2D(t,uv).rgb; float w=1.;
        if(abs(whip.x)+abs(whip.y)>.002){ for(int i=1;i<14;i++){ float k=(float(i)/13.-.5); acc+=min(texture2D(t,uv+whip*k).rgb,vec3(4.)); w+=1.; } }
        else { float mr=.0095*dof.z; float jit=h(gl_FragCoord.xy)*6.28; for(int i=0;i<24;i++){ float f=float(i)+.5; float r=sqrt(f/24.); float a=f*2.39996+jit*.12; vec2 o=vec2(cos(a),sin(a)*asp)*r*mr; float ds=dep(uv+o); float cs=coc(ds); float lim=ds>d0?min(cs,c0*1.0+.0):cs; float ww=smoothstep(r*dof.z-.12,r*dof.z+.12,lim)*step(.001,dof.z); vec3 s=min(texture2D(t,uv+o).rgb,vec3(5.)); acc+=s*ww; w+=ww; } }
        col=acc/w;
        if(punch>.001){ vec2 q=(uv-.5)*punch*.03; col.r=mix(col.r,texture2D(t,uv+q).r,.8); col.b=mix(col.b,texture2D(t,uv-q).b,.8); }
        col+=texture2D(b1,uv).rgb*.32+texture2D(b2,uv).rgb*.42;
        col*=expo; col=tone(col);
        float l=dot(col,vec3(.3,.59,.11)); col=mix(vec3(l),col,1.1*sat);
        col*=mix(vec3(1.),vec3(1.05,1.,.92),warm);
        col=mix(col,col*col*(3.-2.*col),.18);
        vec2 v=(uv-.5)*vec2(1.,.85); col*=1.-vig*.55*smoothstep(.28,.85,length(v));
        col=pow(col,vec3(1./2.2));
        col=mix(col,flashCol,flash);
        if(iris.z<2.4){ vec2 p=(uv-iris.xy)*vec2(asp,1.); float a=atan(p.y,p.x); float r=length(p); float sc=abs(sin(a*9.+time*.8))*.07+abs(sin(a*17.-time*.5))*.03; float e=iris.z-sc*min(1.,iris.z*2.); float m=smoothstep(e-.004,e+.004,r); float sh=smoothstep(e+.0,e+.09,r); vec2 wq=p*26.; vec2 wi=floor(wq); float wd=9.; for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){ vec2 g=wi+vec2(float(i),float(j)); vec2 o=g+.5+(vec2(h(g),h(g+31.))-.5)*.7; wd=min(wd,length(wq-o)); } float fz=smoothstep(.25,.95,wd)*.075+.02*sin(wd*26.); col*=1.-.35*smoothstep(e-.06,e,r)*(1.-m); col=mix(col,irisCol*(.86+.14*sh)-fz,m); }
        col+=(h(uv*917.+fract(time)*7.)-.5)*.014;
        col*=1.-fade;
        if(ovOn>.5){ vec4 o=texture2D(ov,uv); col=mix(col,o.rgb/max(o.a,.001),o.a); }
        gl_FragColor=vec4(col,1.);
      }`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.fin); this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  size(w: number, h: number) { this.rt.setSize(w, h); this.a.setSize(w >> 2, h >> 2); this.b.setSize(w >> 2, h >> 2); this.c.setSize(w >> 4, h >> 4); this.d.setSize(w >> 4, h >> 4); this.fin.uniforms.asp.value = w / h; }
  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, time: number, ov: THREE.Texture | null) {
    const r = this.r, s = this.s, u = this.fin.uniforms;
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam);
    this.bright.uniforms.t.value = this.rt.texture; this.bright.uniforms.px.value.set(1 / this.rt.width, 1 / this.rt.height); this.pass(this.bright, this.a);
    const bl = (from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, x: number, y: number) => { this.blurM.uniforms.t.value = from.texture; this.blurM.uniforms.d.value.set(x / to.width, y / to.height); this.pass(this.blurM, to); };
    bl(this.a, this.b, 1, 0); bl(this.b, this.a, 0, 1); bl(this.a, this.c, 1, 0); bl(this.c, this.d, 0, 1); bl(this.d, this.c, 1.7, 0); bl(this.c, this.d, 0, 1.7);
    u.t.value = this.rt.texture; u.z.value = this.rt.depthTexture; u.b1.value = this.a.texture; u.b2.value = this.d.texture; u.ov.value = ov; u.ovOn.value = ov ? 1 : 0;
    u.near.value = cam.near; u.far.value = cam.far; u.dof.value.set(s.focus, s.range, s.blur); u.whip.value.set(s.whipX, s.whipY); u.iris.value.set(s.irisX, s.irisY, s.irisR);
    u.irisCol.value.copy(s.irisCol).convertLinearToSRGB(); u.flash.value = s.flash; u.flashCol.value.copy(s.flashCol).convertLinearToSRGB(); u.fade.value = s.fade; u.sat.value = s.sat; u.expo.value = s.expo; u.warm.value = s.warm; u.vig.value = s.vig; u.punch.value = s.punch; u.time.value = time;
    this.pass(this.fin, null);
  }
}
