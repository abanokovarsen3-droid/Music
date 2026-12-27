/* Fallback OffscreenCanvas for older iOS / Safari (<16.4) */
if(typeof window.OffscreenCanvas==="undefined"){window.OffscreenCanvas=function(w,h){var c=document.createElement("canvas");c.width=w;c.height=h;return c;};}
(()=>{var{PI:ri,abs:Bt,cos:En,exp:kn,max:Rn,min:Tn,sign:Ln,sin:An,sqrt:Bn,tanh:si}=Math,C=class{value;target;velocity=0;timing;constructor(e,t){this.value=this.target=e,this.timing=t}to(e,t=this.timing,i=0){this.timing=t,this.velocity+=(e-this.target)*(2*ri/t[0])**2*i,this.target=e}jump(e){this.value=this.target=e,this.velocity=0}step(e,t=.001){let[i,o]=this.timing,r=2*ri/i,s=o*r,a=this.value-this.target,l=this.velocity+s*a,h=kn(-s*e);if(o<1){let c=r*Bn(1-o*o),[d,u]=[En(c*e),An(c*e)],f=a*d+l/c*u;this.value=this.target+h*f,this.velocity=h*(l*d-c*a*u-s*f)}else{let c=a+l*e;this.value=this.target+h*c,this.velocity=h*(l-s*c)}return Bt(this.value-this.target)>t||Bt(this.velocity)>t*10?!0:(this.jump(this.target),!1)}},I=(n,e=0,t=1)=>Tn(t,Rn(e,n)),z=(n,e,t)=>n+(e-n)*t,Ie=(n,e=1)=>Ln(n)*12*e*(1-1/(.55*Bt(n)/12+1));function Te(n,e,t){let i=(t-e)/3;return n<e?e+i*si(.55*(n-e)/i):n>t?t+i*si(.55*(n-t)/i):n}var ae=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;var{abs:De,hypot:Cn,max:$e,min:le,sign:ai}=Math,Ge=.5;function li(n,e){let t=I((le(n,e)-44)/116),i=I(($e(n,e)-44)/116),o=$e(n,e)<120;return{lift:o?16:z(16,4,t),stiffness:o?2e3:z(6e3,24e3,t),inside:.25,held:[z(.262,.314,i),.625],free:[z(.4,.36,i),z(.375,.6,i)],glow:o?1:z(1,0,t),glowAround:o?1:z(.3,.2,t)}}var Xe=class{scaleX=new C(1,[.3,1]);scaleY=new C(1,[.3,1]);x=new C(0,[.3,1]);y=new C(0,[.3,1]);to([e,t,i,o],r){this.scaleX.to(e,r),this.scaleY.to(t,r),this.x.to(i,r),this.y.to(o,r)}step(e){return[...[this.scaleX.step(e,1e-5),this.scaleY.step(e,1e-5)],this.x.step(e,.01),this.y.step(e,.01)].includes(!0)}};var fe=class extends Xe{#t=new C(0,[.1,1]);#e=new C(0,[.1,1]);#i=new C(1,[.5,1]);#n=new C(0,[.15,1]);#o=new C(0,[.15,1]);#r=li(44,44);#s=[44,44];#a;#h=1;#u=0;get held(){return this.#a!==void 0}press(e,t,i,o,r=li(t,i)){this.#r=r,this.#h=o?Ge:1,this.#u=r.lift*(o?Ge*le(1,le(t,i)/44):1),this.#s=[t,i],this.#a=e,this.#e.value<.01&&(this.#n.jump(e.x),this.#o.jump(e.y)),this.#i.jump(1),this.#t.to(1,[.1,1]),this.#e.to(1,[.1,1]),this.move(e)}move(e){if(!this.#a)return;let[t,i]=this.#s,{stiffness:o,held:r,inside:s}=this.#r,a={x:I(e.x,0,t),y:I(e.y,0,i)},l=e.x-this.#a.x,h=e.y-this.#a.y;if(this.#n.to(a.x),this.#o.to(a.y),Cn(l,h)>50&&(this.#e.to(.5,[.5,1]),this.#i.to(2)),ae())return;let c=(p,g)=>this.#h*(De(p)-(1-s)*De(g))/o,d=c(l,a.x-this.#a.x),u=c(h,a.y-this.#a.y),f=1+this.#u/$e(t,i);this.to([f+d-u,f+u-d,t*ai(l)*d,i*ai(h)*u],r)}release(){this.#a=void 0,this.to([1,1,0,0],this.#r.free),this.#t.to(0,[.24,1]),this.#e.to(0,[.24,1]),this.#i.to(3)}get light(){if(this.#t.value<.002&&this.#e.value<.002)return;let[e,t]=this.#s;return{amount:this.#r.glowAround*this.#e.value,fill:this.#r.glow*this.#t.value,x:this.#n.value,y:this.#o.value,radius:le(160,1.5*le(e,t))/2*this.#i.value}}step(e){let t=[this.#t,this.#e,this.#i,this.#n,this.#o].map(i=>i.step(e,.002));return[super.step(e),...t].includes(!0)}},We=class extends Xe{#t;#e;#i={x:0,y:0};#n=0;follow(e,t,i,o,r){if(ae()||(this.#n+=r,this.#n<.0033))return;this.#o(e,this.#n),this.#n=0;let s=I((le(t,i)-37)/33),a=z(2e3,2500,s),l=z(10,90,s),[h,c]=[z(.9,.75,s),z(1.1,1.15,s)],d=R=>[$e(h,1-l/R),le(c,1+l/R)],[u,f]=d(t),[p,g]=d(i),w=this.#i.x/a,m=this.#i.y/a,y=Te(1+w*(f-1),u,f),b=Te(1+w*(p-1),p,g),v=Te(1+m*(g-1),p,g),k=Te(1+m*(u-1),u,f),x=this.#e??{x:0,y:0},M=R=>R<0?-1:1;this.to([y+k-1,b+v-1,(1-y)*t*M(x.x)/2,(1-v)*i*M(x.y)/2],[z(.32,.38,s),o?z(.54,.76,s):z(.56,.82,s)])}#o(e,t){if(t>.05||!this.#t){this.#t=e,this.#e=void 0,this.#i={x:0,y:0};return}let i=this.#t;this.#t={x:z(i.x,e.x,.3),y:z(i.y,e.y,.3)};let o={x:(this.#t.x-i.x)/t,y:(this.#t.y-i.y)/t},r=this.#e;this.#e=r?{x:z(r.x,o.x,.3),y:z(r.y,o.y,.3)}:o;let s=(l,h)=>(De(l)-De(h))/t,a={x:s(this.#e.x,r?.x??0),y:s(this.#e.y,r?.y??0)};this.#i=r?{x:z(this.#i.x,a.x,.3),y:z(this.#i.y,a.y,.3)}:a}};var Le=n=>n.pointerType==="mouse",Ne=n=>Le(n)?Ge:1,Ue=n=>getComputedStyle(n).direction==="rtl",Pn=150;function ee(n,e){let t,i,o=0,{signal:r,abort:s}=On();n.addEventListener("pointerdown",l=>{if(t!==void 0||l.button!==0)return;let h=n.getBoundingClientRect(),c=h.width/n.offsetWidth||1;if(i=({clientX:u,clientY:f})=>({x:(u-h.x)/c,y:(f-h.y)/c}),e.down(i(l),l)===!1)return;t=l.pointerId,o=l.timeStamp;let d=l.target instanceof Element&&!!l.target.closest("select");l.pointerType==="touch"&&!d&&_e(!0)},{signal:r}),n.addEventListener("touchmove",l=>{t===void 0||!l.cancelable||l.target instanceof Element&&l.target.closest("select")||l.timeStamp-o>Pn&&l.preventDefault()},{signal:r,passive:!1}),window.addEventListener("pointermove",l=>{l.pointerId===t&&e.move?.(i(l),l)},{signal:r,passive:!0});for(let l of["pointerup","pointercancel"])window.addEventListener(l,h=>{h.pointerId===t&&(t=void 0,_e(!1),e.up(i(h),l==="pointercancel"))},{signal:r});let a=()=>{t!==void 0&&(t=void 0,_e(!1),e.up({x:0,y:0},!0))};return window.addEventListener("blur",a,{signal:r}),document.addEventListener("visibilitychange",()=>{document.hidden&&a()},{signal:r}),()=>{s(),t!==void 0&&_e(!1)}}var hi;function _e(n){let e=document.documentElement;clearTimeout(hi),n?e.setAttribute("data-lg-held",""):e.hasAttribute("data-lg-held")&&(hi=setTimeout(()=>e.removeAttribute("data-lg-held"),300))}function On(){let n=new AbortController;return{signal:n.signal,abort:()=>n.abort()}}var he=class{#t;#e;constructor(e){this.#t=e}apply({scaleX:e,scaleY:t,x:i,y:o}){let{style:r}=this.#t;if(e.value===1&&t.value===1&&i.value===0&&o.value===0){this.#e&&(r.scale=r.translate=""),this.#e=void 0;return}if(!this.#e){let[l="0px",h="0px"]=getComputedStyle(this.#t).translate.replace("none","0px").split(" ");this.#e=[l,h]}let[s,a]=this.#e;r.scale=`${e.value} ${t.value}`,r.translate=`calc(${s} + ${i.value*e.value}px) calc(${a} + ${o.value*t.value}px)`}};function Ye(n,e,t){let i=new fe,o=new he(e),r,s=l=>{let h=i.step(l);return o.apply(i),t(i.light),!h&&!i.held&&(r?.(),r=void 0),h},a=ee(e,{down(l,h){if(e.matches(":disabled, [aria-disabled=true]"))return!1;r??=n.drive(e),e.setAttribute("data-lg-pressed",""),i.press(l,e.offsetWidth,e.offsetHeight,Le(h)),n.animate(s)},move(l){i.move(l),n.animate(s)},up(){e.removeAttribute("data-lg-pressed"),i.release(),n.animate(s)}});return()=>{a(),r?.()}}var Hn=0,Ct=()=>++Hn,ci=n=>n instanceof HTMLVideoElement?n.currentSrc:"",di=new WeakMap,ui=n=>di.get(n)!==ci(n),je=class{#t;#e;#i=new Map;constructor(e,t){this.#t=e,this.#e=t}get restless(){return[...this.#i.keys()].some(e=>e instanceof HTMLCanvasElement)}idOf(e){return this.#i.get(e).id}watch(e){let t=new Set(this.#i.keys());for(let i of e){if(t.delete(i)||this.#i.has(i))continue;let o={id:Ct(),fresh:!0,callback:0};this.#i.set(i,o),i instanceof HTMLVideoElement&&(o.fresh=i.readyState>=i.HAVE_CURRENT_DATA,this.#o(i,o))}for(let i of t)this.#n(i)}reset(){this.watch([])}send(){for(let[e,t]of this.#i){if(!t.fresh)continue;t.fresh=e instanceof HTMLCanvasElement;let{width:i,height:o}=Pt(e);if(!(i===0||o===0))try{this.#t.setImage(t.id,e,i,o)}catch(r){if(!(r instanceof DOMException&&r.name==="SecurityError"))throw r;di.set(e,ci(e)),this.#n(e),console.warn("[liquid-glass] This can't be shown under glass, because it shows something of another site that doesn't allow it (CORS). Set `crossorigin` where that is loaded:",e)}}}#n(e){let{id:t,callback:i}=this.#i.get(e);e instanceof HTMLVideoElement&&e.cancelVideoFrameCallback(i),this.#t.dropImage(t),this.#i.delete(e)}#o(e,t){t.callback=e.requestVideoFrameCallback(()=>{t.fresh=!0,this.#o(e,t),this.#e()})}},Pt=n=>n instanceof HTMLVideoElement?{width:n.videoWidth,height:n.videoHeight}:{width:n.width,height:n.height};var D=n=>Number.parseFloat(n)||0,j=(n,e)=>n.x<e.x+e.width&&e.x<n.x+n.width&&n.y<e.y+e.height&&e.y<n.y+n.height,N=(n,[e,t,i,o])=>({x:n.x+o,y:n.y+e,width:Math.max(0,n.width-o-t),height:Math.max(0,n.height-e-i)}),te=(n,e)=>["Top","Right","Bottom","Left"].map(t=>D(e==="border"?n[`border${t}Width`]:n[`padding${t}`]));function X(n,e){let t=[],i=0,o="",r="";for(let s of n)o?o=s===o?"":o:s==='"'||s==="'"?o=s:s==="("?i++:s===")"&&i--,s===e&&i===0&&!o?(r.trim()&&t.push(r.trim()),r=""):r+=s;return r.trim()&&t.push(r.trim()),t}var zn={left:"0%",top:"0%",center:"50%",right:"100%",bottom:"100%"};function $(n,e){let t=0,i=1;for(let[o,r,s]of(zn[n]??n).matchAll(/(-?[\d.]+(?:e-?\d+)?)(px|%)?|\s[+-]\s/g))r===void 0?i=o.includes("-")?-1:1:t+=i*Number(r)*(s==="%"?e/100:1);return t}function pe(n,{width:e,height:t},i){let o=[n.borderTopLeftRadius,n.borderTopRightRadius,n.borderBottomRightRadius,n.borderBottomLeftRadius];if(o.every(d=>d==="0px"))return[];let r=o.map(d=>{let[u="0",f=u]=d.split(" "),p=g=>g.endsWith("%")?1:i;return[$(u,e)*p(u),$(f,t)*p(f)]}),[s,a,l,h]=r,c=Math.min(1,e/Math.max(s[0]+a[0],l[0]+h[0],1e-6),t/Math.max(s[1]+h[1],a[1]+l[1],1e-6));return r.map(([d,u])=>[d*c,u*c])}var Ae=(n,e)=>n.map(([t,i])=>[t>0?Math.max(0,t+e):0,i>0?Math.max(0,i+e):0]);function Ve(n,e){return n==="none"?[]:X(n,",").map(t=>{let i=[],o=[],r=!1;for(let c of X(t," "))c==="inset"?r=!0:/^-?[\d.]/.test(c)?i.push(D(c)*e):o.push(c);let[s=0,a=0,l=0,h=0]=i;return{inset:r,x:s,y:a,blur:l,spread:h,color:o.join(" ")}})}var V=n=>n==="transparent"||/^rgba\(.*,\s*0\)$|\/\s*0(?:\.0+)?%?\s*\)$/.test(n),fi=n=>n.startsWith("rgb(")&&!n.includes("/");function pi(n){let e=Number(n.zoom)||1,t=0;if(n.transform!=="none"){let{a:i,b:o}=new DOMMatrixReadOnly(n.transform);e*=Math.hypot(i,o),t+=Math.atan2(o,i)}return n.scale!=="none"&&(e*=D(n.scale)),n.rotate!=="none"&&(t+=D(n.rotate)*Math.PI/180),{scale:e,angle:t}}function Ot(n){let e=n.backdropFilter||n.getPropertyValue("-webkit-backdrop-filter");if(!e||e==="none")return null;let t=0,i=[1,0,0,0,0,1,0,0,0,0,1,0];for(let[,o,r=""]of e.matchAll(/([a-z-]+)\(([^)]*)\)/g)){let s=Number.parseFloat(r)/(r.endsWith("%")?100:1);if(o==="blur")t=s;else if(o==="brightness")i=i.map(a=>a*s);else if(o==="contrast")i=i.map((a,l)=>a*s+(l%4===3?(1-s)/2:0));else if(o==="saturate"||o==="grayscale"){let a=o==="saturate"?s:1-s,l=c=>.213*i[c]+.715*i[c+4]+.072*i[c+8],h=[l(0),l(1),l(2),l(3)];i=i.map((c,d)=>c*a+h[d%4]*(1-a))}}return{radius:t,color:i}}var me=new Map,mi=new Set,yi=()=>{};function xi(n){yi=n}function qe(n){let e=me.get(n);if(e!==void 0)return e;if(me.size>500)for(let i of[...me.keys()].slice(0,100))me.delete(i);me.set(n,null);let t=new Image;return n.startsWith("data:")||(t.crossOrigin="anonymous"),t.src=n,t.decode().then(()=>{if(!vi(t))return gi(n,"it holds a <foreignObject>");me.set(n,t),yi()},()=>gi(n,"its server doesn't allow it (CORS)")),null}function gi(n,e){mi.has(n)||(mi.add(n),console.warn(`[liquid-glass] This image can't be shown under glass, because ${e}: `+n.slice(0,200)))}var bi=new WeakMap;function vi(n){let e=n.currentSrc,t=bi.get(n);if(t?.source===e)return t.ok;let i=new OffscreenCanvas(1,1).getContext("2d",{willReadFrequently:!0});i.drawImage(n,0,0,1,1);let o=!0;try{i.getImageData(0,0,1,1)}catch{o=!1}return bi.set(n,{source:e,ok:o}),o}function wi(n){return!n.complete||n.naturalWidth===0?null:vi(n)?n:qe(n.currentSrc)}function zt(n,e,t,i){let o=Math.min(e.width/t,e.height/i),r=Math.max(e.width/t,e.height/i),s={contain:o,cover:r,none:1,"scale-down":Math.min(1,o)}[n.objectFit];if(s===void 0)return e;let[a="50%",l="50%"]=X(n.objectPosition," "),h={width:t*s,height:i*s};return{x:e.x+$(a,e.width-h.width),y:e.y+$(l,e.height-h.height),...h}}var Fn="fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset opacity color stop-color stop-opacity clip-rule visibility font-family font-size font-weight text-anchor".split(" "),Ht=new WeakMap;function Si(n){let e=n instanceof Element?n:n.parentElement;for(let t=e?.closest("svg");t;t=t.parentElement?.closest("svg"))Ht.delete(t)}function Mi(n,e){let t=n.clientWidth||n.getBoundingClientRect().width,i=n.clientHeight||n.getBoundingClientRect().height,o=[t,i,e.color,e.fill,e.stroke,e.strokeWidth].join(),r=Ht.get(n);return r?.look!==o&&(r={look:o,source:In(n,t,i)},Ht.set(n,r)),qe(r.source)}function In(n,e,t){let i=n.cloneNode(!0),o=[n,...n.querySelectorAll("*")];for(let[a,l]of[i,...i.querySelectorAll("*")].entries()){let h=o[a],c=getComputedStyle(h);a===0&&l.removeAttribute("style");for(let d of Fn)l.style.setProperty(d,c.getPropertyValue(d));c.display==="none"&&(l.style.display="none"),a>0&&!h.hasAttribute("transform")&&c.transform!=="none"&&(l.style.transform=c.transform,l.style.transformOrigin=c.transformOrigin,l.style.transformBox=c.transformBox)}i.setAttribute("xmlns","http://www.w3.org/2000/svg"),i.setAttribute("width",String(e)),i.setAttribute("height",String(t)),i.style.opacity="1";let r=new Set([...i.outerHTML.matchAll(/(?:url\(["'&quot;]*|href=")#([\w-]+)/g)].map(a=>a[1]));for(let a of r){let l=document.getElementById(a);l&&!n.contains(l)&&!l.contains(n)&&i.prepend(l.cloneNode(!0))}let s=new XMLSerializer().serializeToString(i);return`data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`}var Dn=0,Ft=class{id=++Dn;x=0;y=0;scaleX=1;scaleY=1;opacity=1;slackX=0;slackY=0;moving=!1;outer;turned=!1;drawnX=0;drawnY=0;drawnScaleX=1;drawnScaleY=1;element;#t;constructor(e,t){this.element=e,this.#t=t}get own(){return this.element instanceof HTMLElement&&!this.turned}measure(){let{element:e}=this,t=e.getBoundingClientRect(),i=(o,r)=>r>0&&Math.abs(r-o)>.5?o/r:1;this.own&&(this.scaleX=i(t.width,e.offsetWidth),this.scaleY=i(t.height,e.offsetHeight)),this.x=t.x,this.y=t.y,this.#t&&e!==document.documentElement&&(this.x+=(e.clientLeft-e.scrollLeft)*this.scaleX,this.y+=(e.clientTop-e.scrollTop)*this.scaleY),this.opacity=(this.outer?.opacity??1)*(this.moving?(e.style&&e.style.opacity!==""?+e.style.opacity:+getComputedStyle(e).opacity):1)}into(e){return{x:(e.x-this.x)/this.scaleX,y:(e.y-this.y)/this.scaleY,width:e.width/this.scaleX,height:e.height/this.scaleY}}outOf(e){return{x:e.x*this.scaleX+this.x,y:e.y*this.scaleY+this.y,width:e.width*this.scaleX,height:e.height*this.scaleY}}get strayed(){if(this.scaleX>2*this.drawnScaleX||this.scaleY>2*this.drawnScaleY)return!0;let e=(t,i)=>Math.abs(t)>Math.max(48,i-96);return this.#t||this.moving?e(this.x-this.drawnX,this.slackX)||e(this.y-this.drawnY,this.slackY):!1}},ge=256,Ke=class{moving=new Set;#t=new Set;#e=new WeakMap;#i=new WeakMap;#n=new WeakMap;get used(){return this.#t}begin(){this.#t=new Set}root(){let e=document.documentElement,t=this.#o(this.#i,e,!0,void 0,!1);return t.slackX=e.scrollWidth>e.clientWidth?ge:0,t.slackY=e.scrollHeight>e.clientHeight?ge:0,t}of(e,t,i,o){let r=this.moving.has(e);if(!r&&t.position!=="fixed"&&t.position!=="sticky")return i;let s=this.#o(this.#e,e,!1,i,o,r),a=t.position==="fixed"&&!r;return s.slackX=a?0:i.slackX+(r?ge:0),s.slackY=a?0:i.slackY+(r?ge:0),s}content(e,t,i,o){let r=h=>h==="auto"||h==="scroll",s=r(t.overflowX)&&e.scrollWidth>e.clientWidth,a=r(t.overflowY)&&e.scrollHeight>e.clientHeight;if(!s&&!a||e===document.documentElement||e===document.scrollingElement)return i;let l=this.#o(this.#i,e,!0,i,o);return l.slackX=i.slackX+(s?ge:0),l.slackY=i.slackY+(a?ge:0),l}#o(e,t,i,o,r,s=!1){let a=e.get(t);return a||(a=new Ft(t,i),e.set(t,a)),a.moving=s,a.turned=r,a.outer=o,a.measure(),a.drawnX=a.x,a.drawnY=a.y,a.drawnScaleX=a.scaleX,a.drawnScaleY=a.scaleY,this.#t.add(a),a}reachOf(e,t){let i=this.#r(e,t);return i?{x:t.x-i[3],y:t.y-i[0],width:t.width+i[1]+i[3],height:t.height+i[0]+i[2]}:null}forget(e){for(let t=e;t;t=t.parentNode??(t instanceof ShadowRoot?t.host:null))t instanceof Element&&this.#n.delete(t)}forgetAll(){this.#n=new WeakMap}#r(e,t){let i=this.#n.get(e);if(i&&i.width===t.width&&i.height===t.height)return i.out;let o=this.#s(e,t);return this.#n.set(e,{width:t.width,height:t.height,out:o}),o}#s(e,t){let i=[0,0,0,0],o=getComputedStyle(e);if(o.display==="none"||e instanceof SVGElement)return i;if(o.position==="fixed"||o.display==="contents"||this.moving.has(e))return null;if(o.overflowX!=="visible"&&o.overflowY!=="visible")return i;let[r,s,a,l]=[0,0,0,0];e instanceof HTMLElement&&(s=Math.max(0,e.scrollWidth-e.clientWidth),a=Math.max(0,e.scrollHeight-e.clientHeight));let h=!0;for(let c of(e.shadowRoot??e).children){let d=c.getBoundingClientRect(),u=this.#r(c,d);if(!u){h=!1;continue}d.width===0&&d.height===0||(r=Math.max(r,t.y-d.y+u[0]),s=Math.max(s,d.right-t.x-t.width+u[1]),a=Math.max(a,d.bottom-t.y-t.height+u[2]),l=Math.max(l,t.x-d.x+u[3]))}return h?[r,s,a,l]:null}};var Dt=n=>n.includes("gradient("),{PI:ye,SQRT2:Ei,abs:be,cos:ki,hypot:Ri,max:q,min:Ti,sin:Li}=Math,$n={deg:ye/180,grad:ye/200,rad:1,turn:2*ye},Je=(n="")=>/^-?[\d.]/.test(n);function It(n){return Number.parseFloat(n)*($n[n.replace(/^[-\d.e]+/,"")]??1)}var Be,Qe=new Map;function et(n){let e=Qe.get(n);if(!e){Be??=new OffscreenCanvas(1,1).getContext("2d",{willReadFrequently:!0}),Be.clearRect(0,0,1,1),Be.fillStyle=n,Be.fillRect(0,0,1,1);let[t=0,i=0,o=0,r=0]=Be.getImageData(0,0,1,1).data;e=[t/255,i/255,o/255,r/255],Qe.size>1e3&&Qe.clear(),Qe.set(n,e)}return e}var Gn=n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4,Xn=n=>n<=.0031308?n*12.92:1.055*n**(1/2.4)-.055,Ze=(n,e)=>n.map(t=>t[0]*e[0]+t[1]*e[1]+t[2]*e[2]),Wn=[[.4122214708,.5363325363,.0514459929],[.2119034982,.6806995451,.1073969566],[.0883024619,.2817188376,.6299787005]],_n=[[.2104542553,.793617785,-.0040720468],[1.9779984951,-2.428592205,.4505937099],[.0259040371,.7827717662,-.808675766]],Nn=[[1,.3963377774,.2158037573],[1,-.1055613458,-.0638541728],[1,-.0894841775,-1.291485548]],Un=[[4.0767416621,-3.3077115913,.2309699292],[-1.2684380046,2.6097574011,-.3413193965],[-.0041960863,-.7034186147,1.707614701]],Ai=n=>Ze(_n,Ze(Wn,n.slice(0,3).map(Gn)).map(Math.cbrt)),Yn=n=>Ze(Un,Ze(Nn,n).map(e=>e**3)).map(e=>Xn(q(0,e)));function Bi(n,e,t,i){let o=n[3]+(e[3]-n[3])*t,[r,s]=i?[Ai(n),Ai(e)]:[n,e],a=[0,1,2].map(d=>(r[d]*n[3]*(1-t)+s[d]*e[3]*t)/q(o,1e-6)),[l,h,c]=(i?Yn(a):a).map(d=>d*255);return`rgb(${l} ${h} ${c} / ${o})`}function jn(n,e,t){let i=[];for(let r of n){let s=X(r," "),a=s.filter(Je),l=s.find(d=>!Je(d));if(!l)continue;let h=d=>t&&!d.endsWith("%")?It(d)/(2*ye):$(d,e)/e,c=a.length>0?a.map(h):[void 0];for(let d of c)i.push({color:et(l),at:d})}if(i.length===0)return[];i[0].at??=0,i.at(-1).at??=1;let o=0;for(let r=1;r<i.length;r++){let s=i[r];if(s.at===void 0)continue;let a=i[o].at;s.at=q(s.at,a);for(let l=o+1;l<r;l++)i[l].at=a+(s.at-a)*(l-o)/(r-o);o=r}return i}function $t(n,e,t){let{width:i,height:o}=t,[,r,s,a=""]=/^(repeating-)?(\w+)-gradient\((.*)\)$/s.exec(e.trim())??[];if(!s||i<=0||o<=0)return null;let l=X(a,","),h=X(l[0]??""," "),c=Je(h[0])||/^(to|at|from|in|circle|ellipse|closest|farthest)/.test(l[0]),d=c?h:[];c&&l.shift();let u=d.indexOf("in"),f=u>=0&&/^okl/.test(d[u+1]??"");u>=0&&d.splice(u,d[u+3]==="hue"?4:2);let p=d.indexOf("at"),[g="center",w="center"]=p<0?[]:d.slice(p+1),m=t.x+$(g,i),y=t.y+$(w,o),b=p<0?d:d.slice(0,p),v,k=1,x;if(s==="linear"){let B=ye;if(b[0]==="to"){let E=b.includes("right")?1:b.includes("left")?-1:0,L=b.includes("bottom")?1:b.includes("top")?-1:0;B=E&&L?Math.atan2(E*o,-L*i):Math.atan2(E,-L)}else b[0]&&(B=It(b[0]));v=be(i*Li(B))+be(o*ki(B)),x=(E,L)=>{let F=S=>[t.x+i/2+Li(B)*v*(S-.5),t.y+o/2-ki(B)*v*(S-.5)];return n.createLinearGradient(...F(E),...F(L))}}else if(s==="conic"){v=1;let B=b[0]==="from"?It(b[1]??"0"):0;x=()=>n.createConicGradient(B-ye/2,m,y)}else{let B=b.filter(Je),E=b.includes("circle")||B.length===1&&!b.includes("ellipse"),L=!b.some(se=>se.startsWith("closest")),F=b.some(se=>se.endsWith("side")),S=L?q:Ti,A=S(be(m-t.x),be(t.x+i-m)),G=S(be(y-t.y),be(t.y+o-y)),Y;B[0]?(v=$(B[0],i),Y=E?v:$(B[1]??B[0],o)):E?v=Y=F?S(A,G):Ri(A,G):[v,Y]=F?[A,G]:[A*Ei,G*Ei],v=q(v,.001),k=q(Y,.001)/v,x=(se,Mn)=>n.createRadialGradient(m,y,q(0,se)*v,m,y,Mn*v)}let M=jn(l,v,s==="conic");if(M.length===0)return null;let R=Ti(0,M[0].at),O=q(1,M.at(-1).at);if(r){let B=M[0].at,E=M.at(-1).at-B;if(s==="radial"&&(O=Ri(i,o*k)/v),[R,O]=[0,q(1,O)],E>1e-4&&O/E<2e3){let L=M;M=[];for(let F=Math.floor(-B/E);B+F*E<O;F++)for(let S of L)M.push({color:S.color,at:S.at+F*E})}}s==="conic"&&([R,O]=[0,1]);let H=x(R,O),P=(B,E)=>{let L=(B-R)/(O-R);L>=0&&L<=1&&H.addColorStop(L,E)};for(let[B,E]of M.entries()){let L=M[B+1];if(P(E.at,Bi(E.color,E.color,0,!1)),!L)continue;let F=!f&&E.color[3]===L.color[3];for(let S=1;!F&&S<8;S++)P(E.at+(L.at-E.at)*S/8,Bi(E.color,L.color,S/8,f))}return{style:H,squash:k,centre:y}}function Ci(n,e,t){let i=$t(n,e,t);if(!i)return;let{style:o,squash:r,centre:s}=i;n.save(),n.beginPath(),n.rect(t.x,t.y,t.width,t.height),n.clip(),n.translate(0,s),n.scale(1,r),n.translate(0,-s),n.fillStyle=o,n.fillRect(t.x,s+(t.y-s)/r,t.width,t.height/r),n.restore()}var Vn={"50%":"ultra-condensed","62.5%":"extra-condensed","75%":"condensed","87.5%":"semi-condensed","112.5%":"semi-expanded","125%":"expanded","150%":"extra-expanded","200%":"ultra-expanded"};function Pi(n,e){let t=n.textDecorationLine;return t==="none"||t===""?e:[...e,{line:t,color:n.textDecorationColor,thickness:n.textDecorationThickness,offset:D(n.textUnderlineOffset)}]}function ot(n,e){let t=D(n.fontSize),i={font:`${n.fontStyle.split(" ")[0]} ${n.fontWeight} ${t}px ${n.fontFamily}`,size:t,color:n.webkitTextFillColor||n.color,direction:n.direction,letterSpacing:n.letterSpacing==="normal"?"0px":n.letterSpacing,wordSpacing:D(n.wordSpacing),kerning:n.fontKerning,stretch:Vn[n.fontStretch]??"normal",caps:n.fontVariantCaps,transform:n.textTransform,keepsSpace:/pre|break-spaces/.test(n.whiteSpace)&&n.whiteSpace!=="pre-line",tabSize:D(n.tabSize)||8,justified:n.textAlign==="justify",hyphenates:n.hyphens==="auto",shadows:Ve(n.textShadow,1).filter(o=>!V(o.color)),decorations:e};return{...i,key:JSON.stringify(i)}}var qn,it=()=>qn??=new OffscreenCanvas(1,1).getContext("2d"),Gt=new Map;function Oi(){Gt.clear(),Xt=new WeakMap}function Kn({font:n}){let e=Gt.get(n);if(!e){it().font=n;let{fontBoundingBoxAscent:t,fontBoundingBoxDescent:i}=it().measureText("x");e={ascent:t,descent:i},Gt.set(n,e)}return e}function Hi(n,e){n.font=e.font,n.direction=e.direction,n.letterSpacing=e.letterSpacing,n.wordSpacing=`${e.wordSpacing}px`,n.fontKerning=e.kerning,n.fontStretch=e.stretch,n.fontVariantCaps=e.caps}function nt(n,e){return Hi(it(),e),it().measureText(n).width}function Wt(n,e){let t=n;switch(e.keepsSpace?t=t.replace(/\r?\n/g,"").replace(/\t/g," ".repeat(e.tabSize)):t=t.replace(/[\t\n\r\f ]+/g," ").trim(),t=t.replaceAll("\xAD",""),e.transform){case"uppercase":return t.toUpperCase();case"lowercase":return t.toLowerCase();case"capitalize":return t.replace(new RegExp("(^|[\\s\\p{P}])(\\p{Ll})","gu"),(i,o,r)=>o+r.toUpperCase());default:return t}}var K,Xt=new WeakMap;function zi(n,e,t,i){K??=document.createRange(),K.selectNodeContents(n);let o=[];for(let h of K.getClientRects()){if(h.width<=0||h.height<=0)continue;let c=o.at(-1);if(c&&tt(c.bottom,h.bottom)-Ce(c.top,h.top)>h.height/2)c.left=tt(c.left,h.left),c.right=Ce(c.right,h.right),c.top=tt(c.top,h.top),c.bottom=Ce(c.bottom,h.bottom);else{let{left:d,right:u,top:f,bottom:p}=h;o.push({left:d,right:u,top:f,bottom:p})}}if(o.length===0)return[];let{data:r}=n,s=h=>((h.right-h.left)/t.scaleX/i).toFixed(1),a=`${r} ${o.map(s).join()} ${e.key}`,l=Xt.get(n);if(l?.shape!==a){let h=o.length===1?[0]:Jn(n,o);l={shape:a,texts:h.map((c,d)=>{let u=r.slice(c,h[d+1]),f=Wt(u,e);if(d===0&&!e.keepsSpace&&/^\s/.test(u)&&Qn(n,0)>0)return` ${f}`;let p=r[h[d+1]??-1]??"";return(u.endsWith("\xAD")||e.hyphenates&&new RegExp("\\p{L}$","u").test(u))&&new RegExp("\\p{L}","u").test(p)?`${f}-`:f})},Xt.set(n,l)}return o.map(({left:h,right:c,top:d,bottom:u},f)=>({...t.into({x:h,y:d,width:c-h,height:u-d}),text:l.texts[f]}))}function Qn(n,e){return K.setStart(n,e),K.setEnd(n,e+1),K.getBoundingClientRect().width}function Jn(n,e){let{data:t}=n,i=r=>{for(let s=r;s<t.length;s++){if(/\s/.test(t[s]))continue;let a=t.codePointAt(s)>65535?2:1;K.setStart(n,s),K.setEnd(n,tt(t.length,s+a));let l=K.getBoundingClientRect();if(l.height<=0)continue;let h=(l.top+l.bottom)/2,c=e.findIndex(d=>h<d.bottom);return c<0?e.length-1:c}return e.length},o=[0];for(let r=1;r<e.length;r++){let s=o[r-1],a=t.length;for(;s<a;){let l=s+a>>1;i(l)>=r?a=l:s=l+1}o.push(s)}return o}function Fi(n,e,t){if(nt(n,e)<=t+1)return n;let i=[...n],o=0,r=i.length;for(;o<r;){let s=o+r+1>>1;nt(`${i.slice(0,s).join("")}\u2026`,e)<=t?o=s:r=s-1}return`${i.slice(0,o).join("")}\u2026`}var{max:Ce,min:tt}=Math;function rt(n,e,t,i,o){let{ascent:r,descent:s}=Kn(t),a=e.width/i,h=(e.height/i-r-s)/2+r;n.save(),n.translate(e.x,e.y),n.scale(i,i),Hi(n,t);let c=t.justified?e.text.split(" ").length-1:0;if(c>0){let f=(a-n.measureText(e.text).width)/c;f>0&&(n.wordSpacing=`${t.wordSpacing+f}px`)}n.textBaseline="alphabetic",n.textAlign="left",n.fillStyle=t.color;let d=n.getTransform().a;for(let f of t.shadows.toReversed())n.shadowColor=f.color,n.shadowBlur=f.blur*d,n.shadowOffsetX=(f.x+9999)*d,n.shadowOffsetY=f.y*d,n.fillText(e.text,-9999,h);n.shadowColor="transparent";let u=o&&$t(n,o.css,{x:(o.box.x-e.x)/i,y:(o.box.y-e.y)/i,width:o.box.width/i,height:o.box.height/i});u&&(n.fillStyle=u.style),n.fillText(e.text,0,h);for(let{line:f,color:p,thickness:g,offset:w}of t.decorations){n.fillStyle=p;let m=g.endsWith("px")?D(g):Ce(1,t.size/10),y=b=>n.fillRect(0,b,a,m);f.includes("underline")&&y(h+w+Ce(1,Math.ceil(m/2))),f.includes("overline")&&y(h-r),f.includes("line-through")&&y(h-r/3-m/2)}n.restore()}var xe=384,Zn=300,st=class{#t;#e=new Map;#i;#n=new OffscreenCanvas(xe+2,xe+2).getContext("2d",{willReadFrequently:!0});#o=0;#r=1;constructor(e,t){this.#t=e,this.#n.imageSmoothingQuality="high",this.#i=t}reset(){this.#e.clear()}layers(e,t,i,o){this.#o++,this.#r=o;let r=[];for(let s of no(e,t)){if("surface"in s){let{density:h}=t.get(s.surface);r.push({kind:"glass",surface:s.surface,density:h});continue}let[a]=s.items,l=a.live?[{id:this.#i.idOf(a.live),...a.box,inset:0,density:0}]:a.frost?[{id:0,...a.box,inset:0,density:0}]:this.#s(s);l.length!==0&&r.push({kind:"images",space:i(a.space),opacity:a.opacity,only:a.only,except:a.except,front:a.front,content:a.content,clips:a.cuts.filter(h=>_t(a)||h.space!==a.space).map(({space:h,x:c,y:d,width:u,height:f,radius:p})=>({space:i(h),x:c,y:d,width:u,height:f,radius:p})),images:l,frost:a.frost})}for(let[s,a]of this.#e)this.#o-a.used<Zn||(this.#t.dropImage(a.id),this.#e.delete(s));return r}#s({items:e,under:t}){return e[0].front?this.#a(e,t,this.#r,0):[...Map.groupBy(t,i=>i.density)].flatMap(([i,o])=>this.#a(e,o,i,i))}#a(e,t,i,o){let{space:r}=e[0],s=xe/i,a=new Set,l=p=>Math.floor(p/s),{left:h,top:c,right:d,bottom:u}=Di(e);for(let{region:p,space:g}of t){let{x:w,y:m,width:y,height:b}=r.into(p),v=g===r?0:r.slackX/r.scaleX,k=g===r?0:r.slackY/r.scaleY,[x,M]=[l(Math.max(c,m-k)),l(Math.min(u,m+b+k))],[R,O]=[l(Math.max(h,w-v)),l(Math.min(d,w+y+v))];for(let H=x;H<=M;H++)for(let P=R;P<=O;P++)a.add(`${P} ${H}`)}let f=[];for(let p of a){let[g,w]=p.split(" ").map(Number),m={x:g*s,y:w*s,width:s,height:s},y=e.filter(R=>j(R.box,m)&&R.cuts.every(O=>O.space!==r||j(O,m))),b=y.findLastIndex(R=>R.solid&&Ii(R,m));if(b>0&&(y=y.slice(b)),y.length===0)continue;let v=y.length===1&&!!y[0].solid&&Ii(y[0],m),k=v?`flat ${y[0].solid}`:`${p} ${i} ${y.map(to).join(" ")}`,x=v?m:eo(m,Di(y),i),M=this.#e.get(k);M||(M={id:Ct(),used:0},this.#e.set(k,M),this.#h(M.id,y,x,i,v)),M.used=this.#o,f.push({id:M.id,...x,inset:v?0:1,density:o})}return f}#h(e,t,i,o,r){let s=this.#n;s.setTransform(1,0,0,1,0,0),s.clearRect(0,0,xe+2,xe+2);let a=r?0:1;for(let h of t){s.setTransform(o,0,0,o,a-i.x*o,a-i.y*o),s.save();for(let c of h.cuts)c.space===h.space&&(s.beginPath(),s.roundRect(c.x,c.y,c.width,c.height,c.radius),s.clip());h.paint(s),s.restore()}let l=h=>r?1:Math.round(h*o)+2;this.#t.setImage(e,s.canvas,l(i.width),l(i.height))}},_t=n=>!!(n.live??n.frost),Ii=(n,e)=>{let t=i=>i.x<=e.x&&i.y<=e.y&&i.x+i.width>=e.x+e.width&&i.y+i.height>=e.y+e.height;return t(n.box)&&n.cuts.every(i=>i.space!==n.space||i.radius===0&&t(i))},Di=n=>({left:Math.min(...n.map(({box:e})=>e.x)),top:Math.min(...n.map(({box:e})=>e.y)),right:Math.max(...n.map(({box:e})=>e.x+e.width)),bottom:Math.max(...n.map(({box:e})=>e.y+e.height))});function eo(n,e,t){let i=l=>Math.min(xe,Math.max(0,l*t)),o=Math.floor(i(e.left-n.x))/t,r=Math.floor(i(e.top-n.y))/t,s=Math.ceil(i(e.right-n.x))/t,a=Math.ceil(i(e.bottom-n.y))/t;return{x:n.x+o,y:n.y+r,width:s-o,height:a-r}}var Gi=(n,e)=>n.cuts.filter(t=>t.space===n.space===e).map(t=>[t.space.id,t.x,t.y,t.width,t.height,t.radius].join()).join(";"),$i=new WeakMap;function to(n){let e=$i.get(n);return e===void 0&&$i.set(n,e=io(`${n.key}${Gi(n,!0)}`)),e}function io(n){let e=3735928559,t=1103547991;for(let i=0;i<n.length;i++){let o=n.charCodeAt(i);e=Math.imul(e^o,2654435761),t=Math.imul(t^o,1597334677)}return e=Math.imul(e^e>>>16,2246822507)^Math.imul(t^t>>>13,3266489909),t=Math.imul(t^t>>>16,2246822507)^Math.imul(e^e>>>13,3266489909),(4294967296*(2097151&t)+(e>>>0)).toString(36)}function no(n,e){let t=[],i=[],o;for(let r of n.toReversed()){if(r.kind==="glass"){let d=e.get(r.surface);if(!d)continue;i.push({...d,space:r.space}),t.push(r),o=void 0;continue}let{space:s}=r,a=s.outOf(r.box),l={x:a.x-s.slackX,y:a.y-s.slackY,width:a.width+2*s.slackX,height:a.height+2*s.slackY};if(!i.some(({id:d,region:u})=>d!==r.except&&(!r.only||r.only===d)&&j(u,l)))continue;let c=`${s.id} ${r.opacity} ${r.only} ${r.except} ${r.front} ${r.content} ${Gi(r,!1)}`;if(o?.signature===c&&!_t(r))o.group.items.unshift(r);else{let d={items:[r],under:i.filter(({id:u})=>u!==r.except&&(!r.only||r.only===u))};t.push(d),o=_t(r)?void 0:{signature:c,group:d}}}return t.reverse()}var oo=new Set(["SCRIPT","STYLE","LINK","META","TITLE","HEAD","NOSCRIPT","TEMPLATE","BR"]),at=64,ht=class{#t;#e;live=[];#i=new Set(document.querySelectorAll(":modal, :popover-open"));constructor(e){this.#t=e,this.#e=[...e.glass.values()].map(t=>t.region)}run(){let{root:e,spaces:t,backdrop:i}=this.#t;if(this.#e.length===0)return[];let r={space:t.root(),cuts:[],opacity:1,only:0,except:0,front:!1,content:0,zoom:1,angle:0,decorations:[]},s={x:-1e6,y:-1e6,width:2e6,height:2e6},a=Wi(e)??i,l=this.#n(r,s,a),h=[],c=[];this.#a(e,r,c,h);let d=[l,...Nt(c,h)];for(let u of this.#i){let f=[],p=getComputedStyle(u,"::backdrop");this.#i.delete(u),V(p.backgroundColor)||d.push({...this.#n(r,s,p.backgroundColor),solid:void 0}),this.#a(u,r,d,f),d.push(...Nt([],f))}return d}#n(e,t,i){return{...lt(e),kind:"item",box:t,key:`fill ${i}`,solid:i,paint(o){o.fillStyle=i,o.fillRect(t.x,t.y,t.width,t.height)}}}#o(e,t){let i=e.x-at-t.slackX,o=e.y-at-t.slackY,r=e.width+2*(at+t.slackX),s=e.height+2*(at+t.slackY),a={x:i,y:o,width:r,height:s};return this.#e.some(l=>j(l,a))}#r(e,t){return this.#o(t.outOf(e),t)}#s(e,t,i,o,r){let s=e.shadowRoot??e,a,l=e instanceof HTMLSlotElement?e.assignedNodes({flatten:!0}):[];for(let h of l.length>0?l:s.childNodes)h instanceof Element?this.#a(h,t,i,o):h instanceof Text&&h.data.trim()&&r.visibility==="visible"&&this.#g(h,a??=ot(r,t.decorations),t,i,e,r)}#a(e,t,i,o){if(oo.has(e.tagName)||e.hasAttribute("data-lg-ignore")||this.#i.has(e))return;let{spaces:r,glass:s,roles:a}=this.#t,l=e.getBoundingClientRect(),h=r.reachOf(e,l);if(h&&!this.#o(h,t.space))return;let c=getComputedStyle(e);if(c.display==="none")return;let d=a.get(e),u=d?.only?1:Number(c.opacity),f=pi(c),p=t.angle+f.angle,g=r.of(e,c,t.space,p!==0);if(u===0&&!g.moving||c.contentVisibility==="hidden")return;let{position:w,zIndex:m}=c,y=w!=="static",b={...t,space:g,opacity:t.opacity*(g.moving&&g!==t.space?1:u),...d,zoom:g!==t.space&&g.own?1:t.zoom*f.scale,angle:p,decorations:y||c.display.startsWith("inline-")?[]:t.decorations,cuts:w==="fixed"?[]:t.cuts};b={...b,decorations:Pi(c,b.decorations)};let v=g.into(l),k=Ot(c),x=y&&m!=="auto"||w==="fixed"||w==="sticky"||u<1||c.transform!=="none"||c.scale!=="none"||c.translate!=="none"||c.rotate!=="none"||c.filter!=="none"||c.isolation==="isolate"||c.mixBlendMode!=="normal"||k!==null||c.willChange==="transform"||c.containerType!=="normal";if(!y&&!x&&m==="auto"){this.#h(e,v,c,b,i,o);return}let M=[],R=[];o.push({z:m==="auto"?0:Number(m),entries:M}),this.#h(e,v,c,b,M,x?R:o,s.get(e)),x&&M.splice(0,M.length,...Nt(M,R))}#h(e,t,i,o,r,s,a){let{space:l,zoom:h}=o,c=i.visibility==="visible",[d,u]=(e.getAttribute("data-lg-blur")??"").split(" "),f=u?{radius:Number(u),color:ro}:Ot(i);if(f&&c&&this.#r(t,l)){let w={radius:f.radius*h,color:f.color,side:so[d]??0},m=Math.max(0,...pe(i,t,h).map(([b])=>b)),y=[...o.cuts,{...t,space:l,radius:m}];r.push({...lt({...o,cuts:y}),kind:"item",box:t,key:"frost",paint(){},frost:w})}if(u)return;i.display!=="contents"&&c&&this.#l(e,t,i,o,r),a&&r.push({kind:"glass",surface:a.id,space:l}),c&&i.display==="list-item"&&this.#f(e,t,i,o,r),c&&this.#d(e,"::before",t,i,o,r);let p=o;if(i.overflow!=="visible"||i.clipPath.startsWith("inset(")){let w=te(i,"border").map(v=>v*h),m=this.#u(t,w,i,h),y=Ae(pe(i,t,h),-Math.max(...w)),b=Math.max(0,...y.map(([v,k])=>Math.min(v,k)));p={...o,cuts:[...o.cuts,{...Xi(m),space:l,radius:b}]}}let g=this.#t.spaces.content(e,i,l,o.angle!==0);g!==l&&(p={...p,space:g,zoom:g.own?1:h}),e instanceof HTMLImageElement?this.#p(e,t,i,o,r):e instanceof HTMLVideoElement||e instanceof HTMLCanvasElement?this.#b(e,t,i,o,r):e instanceof SVGSVGElement?this.#y(e,t,i,o,r):e instanceof HTMLInputElement||e instanceof HTMLTextAreaElement||e instanceof HTMLSelectElement?this.#x(e,t,i,{...o,cuts:p.cuts},r):e instanceof HTMLIFrameElement||this.#s(e,p,r,s,i),c&&this.#d(e,"::after",t,i,o,r)}#u(e,t,i,o){if(i.overflow!=="visible"){let d=N(e,t);return i.overflowX==="visible"?{...d,x:-1e6,width:2e6}:i.overflowY==="visible"?{...d,y:-1e6,height:2e6}:d}let[r=""]=i.clipPath.slice(6,-1).split(" round "),[s="0px",a=s,l=s,h=a]=X(r," "),c=(d,u)=>$(d,u/o)*o;return N(e,[c(s,e.height),c(a,e.width),c(l,e.height),c(h,e.width)])}#c(e,t,i,o,r,s,a=0){let{space:l,angle:h}=e;if(i.width<=0||i.height<=0||!this.#r(i,l))return;let c=Xi(i),{x:d,y:u,width:f,height:p}=c;t.push({...lt(e),kind:"item",box:Ut(h?ao(c,h):c,a),key:`${d},${u},${f},${p} ${e.zoom} ${h} ${o}`,paint(g){if(!h)return r(g,c);let w=d+f/2,m=u+p/2;g.save(),g.translate(w,m),g.rotate(h);let[y,b]=lo(f,p,h);r(g,{x:-y/2,y:-b/2,width:y,height:b}),g.restore()},...s})}#l(e,t,i,o,r){let{zoom:s}=o,a=i.backgroundImage,l=i.backgroundColor,h=te(i,"border"),c=["Top","Right","Bottom","Left"].map((x,M)=>({width:i[`border${x}Style`]==="none"?0:h[M]*s,color:i[`border${x}Color`],style:i[`border${x}Style`]})),d=c.some(x=>x.width>0&&!V(x.color)),u=Ve(i.boxShadow,s).filter(x=>!V(x.color)),f=i.backgroundClip.includes("text"),p=!f&&!V(l),g=!f&&a!=="none";if(!p&&!d&&u.length===0&&!g||(e===document.body||e===document.documentElement)&&!d&&!g&&l===Wi(this.#t.root))return;let m=pe(i,t,s),y=g?co(i,t,s):null,b=Math.max(0,...u.map(x=>x.inset?0:x.blur+x.spread+Math.max(Math.abs(x.x),Math.abs(x.y)))),v=[l,a,i.boxShadow,JSON.stringify(c),JSON.stringify(m),y?.key].join("|"),k=p&&!d&&!g&&u.length===0&&m.length===0&&!o.angle&&fi(l);this.#c(o,r,t,v,(x,M)=>{let R=(E,L)=>{x.beginPath(),x.roundRect(E.x,E.y,E.width,E.height,L.length?L.map(([F,S])=>({x:F,y:S})):0)},O=Math.hypot(x.getTransform().a,x.getTransform().b),H=(E,L)=>{x.save(),x.shadowColor=E.color,x.shadowBlur=E.blur*O,x.shadowOffsetX=(E.x+9999)*O,x.shadowOffsetY=E.y*O,L(),x.restore()};for(let E of u.toReversed())E.inset||(x.save(),x.beginPath(),x.rect(M.x-9e3,M.y-9e3,18e3+M.width,18e3+M.height),x.roundRect(M.x,M.y,M.width,M.height,m.length?m.map(([L,F])=>({x:L,y:F})):0),x.clip("evenodd"),H(E,()=>{let L=E.spread;R(N({...M,x:M.x-9999},[-L,-L,-L,-L]),Ae(m,L)),x.fill()}),x.restore());p&&(x.fillStyle=l,R(M,m),x.fill());let P=N(M,c.map(E=>E.width)),B=Ae(m,-Math.max(...c.map(E=>E.width)));y&&(x.save(),R(M,m),x.clip(),y.paint(x,M),x.restore());for(let E of u)E.inset&&(x.save(),R(P,B),x.clip(),H(E,()=>{let L=E.spread,F=N({...P,x:P.x-9999},[L,L,L,L]),S=Ae(B,-L);x.beginPath(),x.rect(F.x-999,F.y-999,F.width+1998,F.height+1998),x.roundRect(F.x,F.y,F.width,F.height,S.length?S.map(([A,G])=>({x:A,y:G})):0),x.fill("evenodd")}),x.restore());d&&ho(x,M,P,m,B,c)},k?{solid:i.backgroundColor}:void 0,b)}#d(e,t,i,o,r,s){let a=getComputedStyle(e,t);if(a.content==="none"||a.content==="normal"||a.display==="none"||a.position!=="absolute"||o.position==="static"||a.visibility!=="visible")return;let{zoom:l}=r,h=N(i,te(o,"border").map(u=>u*l)),c={x:h.x+D(a.left)*l,y:h.y+D(a.top)*l,width:D(a.width)*l,height:D(a.height)*l};if(a.transform!=="none"){let{e:u,f}=new DOMMatrixReadOnly(a.transform);c.x+=u*l,c.y+=f*l}let d=Number(a.opacity);d>0&&this.#l(e,c,a,{...r,opacity:r.opacity*d},s)}#f(e,t,i,o,r){let s=i.listStyleType;if(s==="none"||i.listStylePosition==="inside")return;let{zoom:a}=o,l=ot(getComputedStyle(e,"::marker"),[]),h={disc:"\u2022",circle:"\u25E6",square:"\u25AA"},c=[...e.parentElement.children].indexOf(e)+(Number(e.parentElement.getAttribute("start"))||1),d=h[s]??`${c}.`,u=nt(d,l)*a,f=(D(i.lineHeight)||l.size*1.2)*a,p=t.x-u-l.size*.5*a,g=t.y+D(i.paddingTop)*a;this.#c(o,r,{x:p,y:g,width:u,height:f},`${d}|${l.key}`,(w,m)=>rt(w,{...m,text:d},l,a))}#g(e,t,i,o,r,s){let a=s.backgroundClip.includes("text")&&Dt(s.backgroundImage)?s.backgroundImage:"";if(V(t.color)&&!a&&t.shadows.length===0)return;let{zoom:l}=i,h=i.space.into(r.getBoundingClientRect());for(let c of zi(e,t,i.space,l)){if(!c.text)continue;let{text:d,width:u}=c;s.textOverflow==="ellipsis"&&c.x+c.width>h.x+h.width+1&&(u=h.x+h.width-c.x-D(s.paddingRight)*l,d=Fi(d,t,u/l)),this.#c(i,o,{...c,width:u},`${d}|${t.key}|${a}`,(f,p)=>{let g=a?{css:a,box:{x:p.x+h.x-c.x,y:p.y+h.y-c.y,width:h.width,height:h.height}}:void 0;rt(f,{...p,text:d},t,l,g)},{box:Ut(c,t.size*.4+Math.max(0,...t.shadows.map(f=>f.blur+Math.abs(f.y))))})}}#m(e,t,i){let o=te(t,"border");return N(e,te(t,"padding").map((r,s)=>(r+o[s])*i))}#p(e,t,i,o,r){let s=i.visibility==="visible"&&wi(e);if(!s)return;let a=pe(i,t,o.zoom);this.#c(o,r,t,`${e.currentSrc}|${i.objectFit}|${i.objectPosition}|${JSON.stringify(a)}`,(l,h)=>{let c=this.#m(h,i,o.zoom),d=zt(i,c,e.naturalWidth,e.naturalHeight);l.save(),l.beginPath(),l.roundRect(c.x,c.y,c.width,c.height,a.length?a.map(([u,f])=>({x:u,y:f})):0),l.clip(),l.drawImage(s,d.x,d.y,d.width,d.height),l.restore()})}#b(e,t,i,o,r){let{width:s,height:a}=Pt(e);if(s===0||a===0||!ui(e)||!this.#r(t,o.space))return;let l=this.#m(t,i,o.zoom),{space:h}=o,c=Math.max(0,...pe(i,t,o.zoom).map(([f])=>f));this.live.push(e);let d={...l,space:h,radius:c},u=zt(i,l,s,a);r.push({...lt({...o,cuts:[...o.cuts,d]}),kind:"item",box:u,key:"live",paint(){},live:e})}#y(e,t,i,o,r){if(i.visibility!=="visible"||!this.#r(t,o.space))return;let s=Mi(e,i);s&&this.#c(o,r,t,s.src,(a,l)=>{let h=this.#m(l,i,o.zoom);a.drawImage(s,h.x,h.y,h.width,h.height)})}#x(e,t,i,o,r){if(i.visibility!=="visible"||e instanceof HTMLInputElement&&/^(checkbox|radio|range|file|color|hidden)$/.test(e.type))return;let s=e.value==="",a="placeholder"in e?e.placeholder:"",l=e instanceof HTMLSelectElement?e.selectedOptions[0]?.text??"":e.value||a;if(!l)return;!s&&e instanceof HTMLInputElement&&e.type==="password"&&(l="\u2022".repeat(l.length));let h=ot(s&&a?getComputedStyle(e,"::placeholder"):i,[]),{zoom:c}=o,d=this.#m(t,i,c),u=(D(i.lineHeight)||h.size*1.2)*c,f=e instanceof HTMLTextAreaElement;for(let[p,g]of(f?l.split(`
`):[l]).entries()){let w=f?d.y+p*u-e.scrollTop*c:d.y+(d.height-u)/2,m=Wt(g,h);m&&this.#c(o,r,{...d,y:w,height:u},`${m}|${h.key}`,(y,b)=>rt(y,{...b,text:m},h,c))}}},ro=[1,0,0,0,0,1,0,0,0,0,1,0],so={top:1,right:2,bottom:3,left:4},lt=({space:n,cuts:e,opacity:t,only:i,except:o,front:r,content:s})=>({space:n,cuts:e,opacity:t,only:i,except:o,front:r,content:s}),Xi=({x:n,y:e,width:t,height:i})=>{let o=r=>Math.round(r*16)/16;return{x:o(n),y:o(e),width:o(t),height:o(i)}},Ut=(n,e)=>N(n,[-e,-e,-e,-e]);function Wi(n){for(let e of[n.ownerDocument.documentElement,n.ownerDocument.body]){let{backgroundColor:t}=getComputedStyle(e);if(!V(t))return t}}function Nt(n,e){let t=e.toSorted((s,a)=>s.z-a.z),i=t.findIndex(s=>s.z>=0),o=i<0?t:t.slice(0,i),r=i<0?[]:t.slice(i);return[...o.flatMap(s=>s.entries),...n,...r.flatMap(s=>s.entries)]}function ao(n,e){return Ut(n,Math.abs(Math.sin(e))*4)}function lo(n,e,t){let i=Math.abs(Math.cos(t)),o=Math.abs(Math.sin(t)),r=i*i-o*o;return Math.abs(r)<.05?[n/(i+o),e/(i+o)]:[(n*i-e*o)/r,(e*i-n*o)/r]}function ho(n,e,t,i,o,r){let s=u=>u.length?u.map(([f,p])=>({x:f,y:p})):0,a=r[0];if(r.every(u=>u.color===a.color&&u.style===a.style)&&a.style!=="dashed"&&a.style!=="dotted"){n.fillStyle=a.color,n.beginPath(),n.roundRect(e.x,e.y,e.width,e.height,s(i)),n.roundRect(t.x,t.y,t.width,t.height,s(o)),n.fill("evenodd");return}n.save(),n.beginPath(),n.roundRect(e.x,e.y,e.width,e.height,s(i)),n.clip();let h=e.x+e.width,c=e.y+e.height,d=[[e.x,e.y,h,e.y],[h,e.y,h,c],[h,c,e.x,c],[e.x,c,e.x,e.y]];for(let[u,f]of r.entries()){if(f.width<=0)continue;let[p,g,w,m]=d[u];n.strokeStyle=f.color,n.lineWidth=f.width*2,n.setLineDash(f.style==="dashed"?[f.width*2,f.width*2]:f.style==="dotted"?[f.width,f.width]:[]),n.beginPath(),n.moveTo(p,g),n.lineTo(w,m),n.stroke()}n.restore()}function co(n,e,t){let i=u=>X(u,","),[o,r,s,a,l]=[i(n.backgroundSize),i(n.backgroundPositionX),i(n.backgroundPositionY),i(n.backgroundRepeat),i(n.backgroundOrigin)],h=te(n,"border"),c=te(n,"padding"),d=i(n.backgroundImage).map((u,f)=>{let p=w=>w[f%w.length],g=/^url\(["']?(.*?)["']?\)$/s.exec(u)?.[1];return{image:u,size:p(o),x:p(r),y:p(s),repeat:p(a),origin:p(l),source:g?qe(g):null}}).filter(u=>u.source||Dt(u.image));return{key:`${d.map(u=>u.source?.src??"").join()} ${n.backgroundSize} ${n.backgroundPosition} ${n.backgroundRepeat} ${e.width}`,paint(u,f){for(let p of d.toReversed()){let{source:g}=p,w=p.origin==="border-box"?[0,0,0,0]:p.origin==="content-box"?h.map((S,A)=>S+c[A]):h,m=N(f,w.map(S=>S*t)),y={width:(g?.naturalWidth||m.width)*(g?t:1),height:(g?.naturalHeight||m.height)*(g?t:1)},b,v;if(p.size==="cover"||p.size==="contain"){let S=p.size==="cover"?Math.max:Math.min,A=g?S(m.width/y.width,m.height/y.height):1;b=y.width*A,v=y.height*A}else{let[S="auto",A="auto"]=X(p.size," "),G=(Y,se)=>$(Y,se/t)*t;b=S==="auto"?A==="auto"||!g?y.width:G(A,m.height)*y.width/y.height:G(S,m.width),v=A==="auto"?S==="auto"||!g?y.height:b*y.height/y.width:G(A,m.height)}if(b<.5||v<.5)continue;let k=(S,A,G)=>$(S,(A-G)/t)*t,x=m.x+k(p.x,m.width,b),M=m.y+k(p.y,m.height,v),[R,O=R]={"repeat-x":["repeat","no-repeat"],"repeat-y":["no-repeat","repeat"]}[p.repeat]??p.repeat.split(" "),H=R==="no-repeat"?x:x-Math.ceil((x-f.x)/b)*b,P=O==="no-repeat"?M:M-Math.ceil((M-f.y)/v)*v,B=R==="no-repeat"?x+b:f.x+f.width,E=O==="no-repeat"?M+v:f.y+f.height,L=(B-H)/b*((E-P)/v)>16,F=(S,A)=>{g?S.drawImage(g,A.x,A.y,A.width,A.height):Ci(S,p.image,A)};if(L){let S=u.getTransform().a,A=new OffscreenCanvas(Math.max(1,Math.round(b*S)),Math.max(1,Math.round(v*S))),G=A.getContext("2d");G.scale(A.width/b,A.height/v),F(G,{x:0,y:0,width:b,height:v});let Y=u.createPattern(A,"repeat");Y.setTransform(new DOMMatrix().translate(H,P).scale(b/A.width,v/A.height)),u.fillStyle=Y,u.fillRect(H,P,B-H,E-P);continue}for(let S=P;S<E-.01;S+=v)for(let A=H;A<B-.01;A+=b)F(u,{x:A,y:S,width:b,height:v})}}}}var dt=["innerAmount","innerHeight","outerAmount","outerHeight","outerOpacity","blur","blurDepth","blurAt0","blurAt1","blurAt2","blurAt3","fillBlur","fillDarken","fillLighten","fillNormal","faceWhite","faceBlack","faceSaturation","faceVeil","maxLuma","bleed","bleedBlur","bleedOpacity","bleedWhite","bleedBlack","bleedSaturation","bleedDarkens","ovalization","ringWidth","ringBlur","ringOffset","ringOpacity","ringMask","shadowOpacity","shadowRadius","shadowOffset","shadowRed","shadowGreen","shadowBlue","shadowAlpha","rimAmount","rimHeight","rimSpread","rimOffset","rimBias","highlight","highlightSpread","highlightSaturation","highlightGain","highlightLift","fringe","fringeAngle","fringeBand","warpAmount","warpHeight","labelAmount","labelHeight","contentAmount","contentHeight","tintRed","tintGreen","tintBlue","tintAmount","glowGain","glow","glowFill","glowX","glowY","glowRadius","opacity","sharp"],_i=dt.length,T=Object.fromEntries(dt.map((n,e)=>[n,e]));function ve(n){return Float32Array.from(dt,e=>n[e])}function Se(n,e,t){return t<=0?n:n.map((i,o)=>i+(e[o]-i)*t)}var{PI:Q,min:ie,max:ce}=Math,Ni=n=>ie(1,ce(0,n)),Yt=(n,e,t)=>n+(e-n)*t,we={...Object.fromEntries(dt.map(n=>[n,0])),innerHeight:1,outerHeight:1,blurDepth:-10,blurAt0:1,blurAt1:1,blurAt2:1,blurAt3:1,faceWhite:1,faceSaturation:1,maxLuma:1,bleedWhite:1,bleedSaturation:1,ringBlur:1,ringMask:1,shadowRadius:1,shadowOffset:8,shadowAlpha:1,rimAmount:.4,rimSpread:5*Q/12,highlightSpread:80*Q/180,highlightSaturation:1.1765,highlightGain:.9118,highlightLift:.1471,fringeAngle:Q/2,fringeBand:1,warpHeight:1,contentHeight:1,glowGain:1.67,opacity:1,sharp:1};function jt(n){let e=1/n;return e<.5?{rimHeight:1.6*e,rimOffset:-1.6*e,rimBias:-.3}:{rimHeight:e,rimOffset:-e,rimBias:-.25}}var Vt=n=>Yt(80*Q/180,Q/2,Ni((n-96)/96));function uo(n,e,t){let i=Ni((n-64)/96),_p=window.__lgPreset||"default";return _p==="tinted"?{...we,...jt(t),innerAmount:-ie(n*.52,46),innerHeight:ie(n*.26,16),outerAmount:ce(14,n*.22),outerHeight:ce(14,n*.2),outerOpacity:.68,blur:10,blurDepth:-n/2,blurAt0:.75,blurAt1:.72,blurAt2:.85,blurAt3:1,fillBlur:18,fillDarken:e?.92:0,fillLighten:e?0:.88,fillNormal:.68,faceWhite:e?1.04:1.02,faceBlack:e?.08:.35,faceSaturation:e?1.72:1.42,faceVeil:e?0:.16,maxLuma:e?ce(.34,.46*(1-i)):.92,bleed:.35*n,bleedBlur:i>0?ie(.35*n,160):0,bleedOpacity:(e?.8:.5)*i,bleedWhite:e?.5:1,bleedBlack:e?.125:.9,bleedSaturation:e?1:1.2,bleedDarkens:e?0:1,ovalization:i>0?.5:0,ringWidth:4,ringBlur:5,ringOffset:8,ringOpacity:.06,ringMask:1,shadowOpacity:Yt(.04,e?.6:.4,i),shadowRadius:Yt(4,24,i),shadowAlpha:.3,rimAmount:.44,rimSpread:e?5*Q/12:106*Q/180,highlight:.85,highlightSpread:Vt(n),highlightSaturation:1.2,highlightGain:1.08,highlightLift:.16,glowGain:e?3.6:1.6,sharp:0}:_p==="clear"?{...we,...jt(t),innerAmount:-ie(n*.58,54),innerHeight:ie(n*.28,18),outerAmount:ce(18,n*.26),outerHeight:ce(16,n*.22),outerOpacity:.76,blur:1.8,blurDepth:-n/2,blurAt0:.15,blurAt1:.2,blurAt2:.3,blurAt3:.45,fillBlur:2,fillDarken:e?.58:0,fillLighten:e?0:.45,fillNormal:.24,faceWhite:e?1.04:1.02,faceBlack:e?.02:.15,faceSaturation:e?1.18:1.12,faceVeil:e?0:.08,maxLuma:e?ce(.55,.72):.98,bleed:.2*n,bleedBlur:0,bleedOpacity:(e?.4:.25)*i,bleedWhite:e?.5:1,bleedBlack:e?.08:.85,bleedSaturation:e?1:1.1,bleedDarkens:e?0:1,ovalization:i>0?.5:0,ringWidth:4,ringBlur:4,ringOffset:8,ringOpacity:.05,ringMask:1,shadowOpacity:Yt(.04,e?.5:.35,i),shadowRadius:Yt(4,22,i),shadowAlpha:.26,rimAmount:.52,rimSpread:e?5*Q/12:106*Q/180,highlight:.78,highlightSpread:Vt(n),highlightSaturation:1.12,highlightGain:.92,highlightLift:.12,glowGain:e?2.2:1.2,sharp:0}:{...we,...jt(t),innerAmount:-ie(n/2,60),innerHeight:ie(n/4,20),outerAmount:ce(16,n/4),outerHeight:ce(16,n/5),outerOpacity:.6,blur:5,blurDepth:-n/2,blurAt0:.8*i,blurAt1:.4*i,blurAt2:.5,blurAt3:1,fillBlur:8,fillDarken:e?.9:0,fillLighten:e?0:.9,fillNormal:.5,faceWhite:e?1.125:1.03,faceBlack:e?.125:.4,faceSaturation:e?1.3:1.2,faceVeil:e?0:.2,maxLuma:e?Yt(.6,.35,Ni((n-64)/40)):.94,bleed:.35*n,bleedBlur:i>0?ie(.35*n,160):0,bleedOpacity:(e?.8:.5)*i,bleedWhite:e?.5:1,bleedBlack:e?.125:.9,bleedSaturation:e?1:1.2,bleedDarkens:e?0:1,ovalization:i>0?.5:0,ringWidth:4,ringBlur:5,ringOffset:8,ringOpacity:.06,ringMask:1,shadowOpacity:Yt(.04,e?.6:.4,i),shadowRadius:Yt(4,24,i),shadowAlpha:.3,rimAmount:.55,rimSpread:e?5*Q/12:106*Q/180,highlight:1,highlightSpread:Vt(n),highlightSaturation:1.28,highlightGain:1.18,highlightLift:.19,glowGain:e?4:1.67,sharp:0}}function fo(n,e){return{...we,...jt(e),innerAmount:-ie(.65*n,60),innerHeight:ie(.36*n,20),outerAmount:.2*n,outerHeight:.125*n,blur:.75,blurDepth:-n/2,blurAt0:1,blurAt1:.5,blurAt2:.5,blurAt3:1,faceWhite:1.08,faceBlack:.125,faceSaturation:1.06,ringMask:0,shadowAlpha:.1,highlight:1,highlightSpread:Vt(n),highlightSaturation:1.3333,highlightGain:1.2667,highlightLift:.2}}function po(n,e,t,i){let o=e!=="lens",k=e==="knob";return{...we,innerAmount:-ie((k?.34:o?.3:.15)*n,60),innerHeight:ie((k?.13:o?.18:.1)*n,24),faceBlack:k?(t?.01:.005):o?.1:0,bleedDarkens:t?0:1,ringWidth:k?4:4,ringBlur:k?1.5:3,ringOffset:k?3:8,ringOpacity:k?(t?.28:.12):o?t?.4:.15:.1,ringMask:0,shadowOpacity:o?.0018:.001,shadowRadius:8,shadowOffset:7,rimAmount:k?.78:.36,rimHeight:1,rimSpread:2*Q/3,rimOffset:-2/i,rimBias:jt(i).rimBias,highlight:k?1.15:.9,highlightSpread:Vt(n),fringe:o?0:n/42,fringeAngle:-Q/12,fringeBand:8,warpAmount:e==="thumb"?0:k?12:9,warpHeight:k?18:36,labelAmount:-17.5,labelHeight:11.2,contentAmount:o?0:-.2*n,contentHeight:o?1:.16*n}}function ut(n,e){let t=`${n} ${e.side} ${e.dark} ${e.pixelRatio}`,i=ct.get(t);return i||(ct.size>200&&ct.clear(),ct.set(t,i=mo(n,e))),i}var ct=new Map;function mo(n,{side:e,dark:t,pixelRatio:i}){switch(n){case"regular":return ve(uo(e,t,i));case"clear":return ve(fo(e,i));case"headerFrost":{let _pv=window.__lgPreset;window.__lgPreset="tinted";let _h=uo(e,t,i);window.__lgPreset=_pv;return ve(_h)}default:return ve(po(e,n,t,i))}}var Ui={lens:ve(we),knob:ve({...we,blur:0.15,warpAmount:12,warpHeight:18}),thumb:ve({...we,blur:6})};function Me(n){let e=n[T.shadowOpacity]>.002?n[T.shadowRadius]*1.7+n[T.shadowOffset]:0,t=n[T.ringMask]<1&&n[T.ringOpacity]>0?n[T.ringBlur]*2+n[T.ringOffset]+n[T.ringWidth]:0;return Math.ceil(ce(e,t,2))}function Yi(n){let e=n[T.bleedOpacity]>0?n[T.bleed]:0,t=n[T.outerOpacity]>0?n[T.outerAmount]:0,i=ce(n[T.blur],n[T.fillBlur],n[T.bleedBlur]/2);return ce(e,t)+2*i+2}var ft=8;function pt(n,e){return n[T.sharp]>.5?Math.min(1.75,Math.max(1.25,e)):n[T.blurAt0]>.4?.75:Math.min(1.5,Math.max(1,e))}function ji(n,e){let t=pt(n,e);return t<1?2*t:t}function Pe(n,e){let t=1/0,i=1/0,o=-1/0,r=-1/0,{shapes:s}=n;for(let c=0;c<s.length;c+=ft)t=Math.min(t,s[c]-s[c+2]),o=Math.max(o,s[c]+s[c+2]),i=Math.min(i,s[c+1]-s[c+3]),r=Math.max(r,s[c+1]+s[c+3]);let a=Yi(n.recipe),l=pt(n.recipe,e),h=c=>Math.floor(c*l)/l;return{x:h(n.x+(n.originX+t-a)*n.scaleX),y:h(n.y+(n.originY+i-a)*n.scaleY),width:Math.ceil((o-t+2*a)*n.scaleX)+2,height:Math.ceil((r-i+2*a)*n.scaleY)+2}}var qi=[.2126,.7152,.0722];function qt(n,e,t,i){let o=1-i,r=new Float32Array(12);for(let s=0;s<3;s++){for(let a=0;a<3;a++)r[s*4+a]=o*(qi[a]*(n-e-t)+(s===a?t:0));r[s*4+3]=o*e+i}return r}function Vi(n,e,t){let i=Math.max(...n),o=Math.min(...n),r=(i+o)/2,s=i-o,a=c=>1-Math.abs(2*c-1),l=r*t,h=e*a(l)/Math.max(a(r),1e-6);return n.map(c=>l+(s>0?(c-r)*h:0))}function Ki(n,e,t,i){let o=[n,e,t],r=Math.max(...o),s=new Float32Array(12);if(r-Math.min(...o)<1/512){let d=Math.max(r+(1-r)*.8,.00390625),u=Math.min(r*.2,255/256);for(let f=0;f<3;f++)s[f*5]=.25/d/(1-u),s[f*4+3]=(.75*r/d+1-1/d)/(1-u);return s}let a=.15,l=i?.75:1,h=i?o:Vi(o,1.2,.6).map(d=>Math.min(1,Math.max(0,d))),c=i?Vi(o,.95,1.1):o;for(let d=0;d<3;d++){let u=(c[d]-h[d])/(l-a);for(let f=0;f<3;f++)s[d*4+f]=u*qi[f];s[d*4+3]=h[d]-u*a}return s}var Qi=`#version 300 es
// One level of the blur chain: a 13 tap diamond over the level above, whose repeated use is a
// Gaussian. The weights are QuartzCore's.
precision highp float;
uniform sampler2D uImage;
uniform vec2 uTexel;
uniform float uLevel;
in vec2 vUnit;
out vec4 color;
vec4 tap(float x, float y) { return textureLod(uImage, vUnit + vec2(x, y) * uTexel, uLevel); }
void main() {
  color = tap(0.0, 0.0) * 0.105004
    + (tap(-1.0, 0.0) + tap(1.0, 0.0) + tap(0.0, -1.0) + tap(0.0, 1.0)) * 0.089989
    + (tap(-1.0, -1.0) + tap(1.0, -1.0) + tap(-1.0, 1.0) + tap(1.0, 1.0)) * 0.077120
    + (tap(-2.0, 0.0) + tap(2.0, 0.0) + tap(0.0, -2.0) + tap(0.0, 2.0)) * 0.056640;
}
`;var Ji=`#version 300 es
// What an element that filters the page behind it does to a backdrop, by \`backdrop-filter\` or as
// GlassProgressiveBlur. Copies the rest.
precision highp float;
uniform sampler2D uImage;
// The element's box in target pixels, and the centre, half size and corners of what shows of it.
uniform vec4 uBox;
uniform vec4 uClip;
uniform float uClipRadius;
uniform float uOpacity;
// The blur's radius in target pixels, and where it comes from: 0 all over, or from the top,
// right, bottom or left.
uniform float uBlur;
uniform int uSide;
uniform vec4 uColor[3];
in vec2 vUnit;
out vec4 color;

// GlassProgressiveBlur's five blurs, each reaching less far than the one before.
const float share[5] = float[](0.0625, 0.125, 0.25, 0.5, 1.0);
const float reach[5] = float[](1.0, 0.82, 0.66, 0.5, 0.36);

void main() {
  vec2 q = abs(gl_FragCoord.xy - uClip.xy) - uClip.zw + uClipRadius;
  float distance = min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - uClipRadius;
  float inside = clamp(0.5 - distance, 0.0, 1.0) * uOpacity;
  float radius = uBlur;
  if (uSide > 0) {
    vec2 depth = (gl_FragCoord.xy - uBox.xy) / uBox.zw;
    float away = uSide == 1 ? depth.y : uSide == 2 ? 1.0 - depth.x : uSide == 3 ? 1.0 - depth.y : depth.x;
    float sum = 0.0;
    for (int i = 0; i < 5; i++) {
      float part = share[i] * (1.0 - smoothstep(0.0, reach[i], away));
      sum += part * part;
    }
    radius *= sqrt(sum);
  }
  float texels = radius * 1.6;
  float level = max(0.0, log2(texels < 2.0 ? texels * 0.5 + 1.0 : texels));
  vec4 soft = textureLod(uImage, vUnit, level);
  vec4 c = vec4(soft.rgb / max(soft.a, 1e-4), 1.0);
  c.rgb = clamp(vec3(dot(uColor[0], c), dot(uColor[1], c), dot(uColor[2], c)), 0.0, 1.0);
  color = mix(textureLod(uImage, vUnit, 0.0), vec4(c.rgb * soft.a, soft.a), inside);
}
`;var de=class{#t;#e;#i;#n;constructor(e,t,i){this.#t=e,this.#i=e.getExtension("KHR_parallel_shader_compile"),this.#e=e.createProgram();for(let[o,r]of[[e.VERTEX_SHADER,t],[e.FRAGMENT_SHADER,i]]){let s=e.createShader(o);e.shaderSource(s,r),e.compileShader(s),e.attachShader(this.#e,s)}e.linkProgram(this.#e)}get ready(){let{COMPLETION_STATUS_KHR:e}=this.#i??{};return!e||this.#t.getProgramParameter(this.#e,e)}#o(){let e=this.#t;if(!e.getProgramParameter(this.#e,e.LINK_STATUS)){let o=e.getAttachedShaders(this.#e).map(r=>e.getShaderInfoLog(r));throw new Error(`Shader failed: ${o.join(" ")} ${e.getProgramInfoLog(this.#e)}`)}let t=new Map,i=e.getProgramParameter(this.#e,e.ACTIVE_UNIFORMS);for(let o=0;o<i;o++){let{name:r,type:s}=e.getActiveUniform(this.#e,o),a=e.getUniformLocation(this.#e,r);t.set(r.replace("[0]",""),{location:a,type:s})}return t}draw(e){let t=this.#t;this.#n??=this.#o(),t.useProgram(this.#e);for(let[i,o]of Object.entries(e)){let r=this.#n.get(i);if(!r)continue;let{location:s,type:a}=r;typeof o=="number"?a===t.FLOAT?t.uniform1f(s,o):t.uniform1i(s,o):a===t.FLOAT?t.uniform1fv(s,o):a===t.FLOAT_VEC2?t.uniform2fv(s,o):t.uniform4fv(s,o)}t.drawArrays(t.TRIANGLE_STRIP,0,4)}};function gt(n,e,t,i=1){let o=n.createTexture();n.bindTexture(n.TEXTURE_2D,o),n.texStorage2D(n.TEXTURE_2D,i,n.RGBA8,e,t),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,i>1?n.LINEAR_MIPMAP_LINEAR:n.LINEAR);let r=Array.from({length:i},(s,a)=>{let l=n.createFramebuffer();return n.bindFramebuffer(n.FRAMEBUFFER,l),n.framebufferTexture2D(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,o,a),l});return{texture:o,width:e,height:t,levels:i,framebuffers:r}}function Oe(n,e){n.deleteTexture(e.texture);for(let t of e.framebuffers)n.deleteFramebuffer(t)}var mt=class{#t;#e=new Map;#i=0;constructor(e){this.#t=e}get(e,t,i,o){let r=`${e} ${t} ${i}`,s=o&&this.#e.get(r)?.target===o?`${r} other`:r,a=this.#e.get(s);return a||(a={target:gt(this.#t,e,t,i),used:0},this.#e.set(s,a)),a.used=this.#i,a.target}sweep(){this.#i++;for(let[e,{target:t,used:i}]of this.#e)this.#i-i<240||(Oe(this.#t,t),this.#e.delete(e))}};var Zi=`#version 300 es
// Liquid Glass: Apple's \`glassBackground\` filter and the highlight layer above it, in one pass.
//
// The optics follow QuartzCore as documented by ktiays in IPR (MIT, github.com/ktiays/IPR), and
// the names below are the recipe's (optics/recipe.ts). Distances are CSS pixels, negative inside.
precision highp float;

#define SHAPES 8

uniform sampler2D uBackdrop;
// A lens's own content (its labels), which it bends apart from the page behind it.
uniform sampler2D uContent;
uniform bool uHasContent;
// Pixels to CSS pixels in the surface's own space: scale xy, offset zw.
uniform vec4 uFragment;
// The surface's space to the backdrop's texture: scale xy, offset zw.
uniform vec4 uMap;
// Texels of the backdrop per CSS pixel.
uniform float uDensity;
uniform float uPixel;

uniform int uCount;
// Centre and half size, then the four corner radii (tl, tr, br, bl).
uniform vec4 uShape[SHAPES];
uniform vec4 uRadii[SHAPES];
uniform float uMelt;
uniform float uSoft;

uniform float uRecipe[RECIPE_LENGTH];
uniform vec4 uFace[3];
uniform vec4 uBleed[3];
uniform vec4 uTint[3];
// On light glass the tint reaches as far out as the hairline does.
uniform bool uTintOut;

out vec4 color;

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
const float EXPANSION = 1.516390;

float unit(float value) { return clamp(value, 0.0, 1.0); }
vec2 unit2(vec2 value) { return clamp(value, 0.0, 1.0); }
vec3 apply(vec4 rows[3], vec3 c) {
  vec4 v = vec4(c, 1.0);
  return vec3(dot(rows[0], v), dot(rows[1], v), dot(rows[2], v));
}

// ---- The shape: distance to the edge and the direction away from it ----

// A corner whose curvature eases into the straight sides, as Apple draws them. \`side\` is 1 on an
// axis too short for the ease, where the corner turns into a circle's.
vec3 corner(vec2 p, vec2 halfSize, float radius) {
  float extent = max(radius, 0.001) * EXPANSION;
  vec2 circle = clamp((EXPANSION - halfSize / max(radius, 0.001)) / (EXPANSION - 1.0), 0.0, 1.0);
  float inset = mix(extent, radius, max(circle.x, circle.y));
  vec2 q = p - halfSize + inset;
  vec2 u = max(vec2(0.0), (p - halfSize + extent) / extent);
  float along = length(u);
  float high = max(u.x, u.y);
  float t = high > 0.0 ? min(u.x, u.y) / high : 0.0;
  float ease = (((-0.5398552 * t + 1.8142069) * t - 1.9336953) * t + 0.3369532) * t + 0.4460091;
  float smooth_ = along + 1.0 - 1.0 / (1.0 - t * t * unit(along) * ease);
  float round_ = length(max(EXPANSION * u - (EXPANSION - 1.0), 0.0)) / EXPANSION
    + 1.0 - 1.0 / EXPANSION;
  vec2 mixed = mix(vec2(smooth_), vec2(round_), circle);
  float turn = u.y > u.x ? 1.0 : -1.0;
  float contour = mix(mixed.x, mixed.y, unit(0.5 - turn + turn * t)) - 1.0;
  vec2 outside = max(vec2(0.0), q);
  vec2 normal = dot(outside, outside) > 0.0
    ? normalize(outside)
    : (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
  return vec3(min(max(q.x, q.y), 0.0) + extent * contour, normal);
}

vec3 field(vec2 p) {
  vec3 result = vec3(1e4, 0.0, 0.0);
  vec2 slope = vec2(0.0);
  for (int i = 0; i < SHAPES; i++) {
    if (i >= uCount) break;
    vec2 local = p - uShape[i].xy;
    vec2 halfSize = uShape[i].zw;
    vec2 side = vec2(local.x < 0.0 ? -1.0 : 1.0, local.y < 0.0 ? -1.0 : 1.0);
    vec4 radii = uRadii[i];
    float radius = side.y < 0.0
      ? (side.x < 0.0 ? radii.x : radii.y)
      : (side.x < 0.0 ? radii.w : radii.z);
    vec3 shape = corner(abs(local), halfSize, radius);
    vec2 normal = shape.yz * side;
    vec2 ellipse = vec2(local.x, halfSize.x * local.y / halfSize.y);
    if (uRecipe[ovalization] > 0.0 && dot(ellipse, ellipse) > 0.0)
      normal = normalize(mix(normal, normalize(ellipse), uRecipe[ovalization]));
    vec2 steep = normal;
    if (uSoft > 0.0) {
      // A round shape shrinks as its distances are blurred, and a small one is gone. \`cut.ts\` cuts
      // a menu's list to what is left.
      float half_ = min(halfSize.x, halfSize.y);
      float middle = max(0.0, shape.x + half_);
      float round_ = unit(radius / half_) * uSoft;
      float blurred = sqrt(middle * middle + 1.57 * round_ * round_);
      steep *= middle / max(blurred, 1e-3);
      shape.x = blurred - half_;
    }
    if (i == 0) {
      slope = steep;
      result = vec3(shape.x, normal);
    } else if (uSoft > 0.0) {
      // The nearer of two distances, both blurred. They are straight enough for Clark's formula.
      float spread = max(uSoft * distance(steep, slope), 1e-3);
      float a = (result.x - shape.x) / spread;
      float t = 1.0 / (1.0 + exp(-1.702 * a));
      result = vec3(
        mix(result.x, shape.x, t) - spread * 0.3989 * exp(-0.5 * a * a),
        mix(result.yz, normal, t)
      );
      slope = mix(slope, steep, t);
    } else {
      // Neighbouring shapes melt together, more where they face each other.
      float width = max(unit(0.5 - 0.5 * dot(normal, result.yz)) * uMelt, 1e-4);
      float t = unit((result.x - shape.x) * 0.5 / width + 0.5);
      result = vec3(
        mix(result.x, shape.x, t) - width * t * (1.0 - t),
        mix(result.yz, normal, t)
      );
    }
  }
  return result;
}

// ---- The backdrop ----

float level(float radius) {
  float texels = radius * uDensity * 1.6;
  return max(0.0, log2(texels < 2.0 ? texels * 0.5 + 1.0 : texels));
}
vec3 page(vec2 p, float radius) {
  vec4 c = textureLod(uBackdrop, p * uMap.xy + uMap.zw, level(radius));
  return c.rgb / max(c.a, 1e-4);
}

// A quarter circle's worth of bend, strongest at the edge and gone at \`height\`.
float bend(float depth, float amount, float height) {
  float s = unit(depth / height);
  return amount * (1.0 - sqrt((2.0 - s) * s));
}

// The blur's radius at a distance from the edge.
float blurAt(float distance) {
  float inner = unit((distance - uRecipe[blurDepth]) / (-1.0 - uRecipe[blurDepth]));
  float edge = unit(distance + 1.0);
  float share = mix(uRecipe[blurAt0], uRecipe[blurAt1], inner);
  share -= (uRecipe[blurAt1] - uRecipe[blurAt2]) * edge;
  share -= distance >= 0.0 ? uRecipe[blurAt2] - uRecipe[blurAt3] : 0.0;
  return uRecipe[blur] * share;
}

// What a lens shows at \`p\`: the page behind it, drawn in from around the lens, and on that its own
// content, pushed out.
vec3 lens(vec2 p, vec3 shape) {
  vec2 normal = shape.yz;
  float depth = -shape.x;
  if (depth < 0.0) return page(p, 0.0);
  vec2 local = p - uShape[0].xy;
  vec2 ellipse = vec2(local.x, uShape[0].z * local.y / uShape[0].w);
  vec2 lean = normalize(mix(normal, ellipse / max(length(ellipse), 1e-4), 0.5));
  float inner = bend(depth, uRecipe[innerAmount], uRecipe[innerHeight]);
  float warp = bend(depth - inner, uRecipe[warpAmount], uRecipe[warpHeight]);
  // It looks no further than its own box: past that, the box's edge goes on.
  vec2 half_ = uShape[0].zw - 0.5 * uPixel;
  vec2 from = clamp(local + inner * normal + warp * lean, -half_, half_);
  vec3 c = page(uShape[0].xy + from, uRecipe[blur]);
  if (uHasContent) {
    float outer = bend(depth, uRecipe[contentAmount], uRecipe[contentHeight]);
    float label = bend(depth - outer, uRecipe[labelAmount], uRecipe[labelHeight]);
    vec2 at = p + outer * normal + label * lean;
    vec4 content = textureLod(uContent, at * uMap.xy + uMap.zw, 0.0);
    c = c * (1.0 - content.a) + content.rgb;
  }
  return c;
}

// Over its outer band, a lens splits white into its colours along the edge.
vec3 fringed(vec2 p, vec3 shape) {
  float band = uRecipe[fringe] != 0.0 ? unit(1.0 + shape.x / uRecipe[fringeBand]) : 0.0;
  vec3 c = lens(p, shape);
  if (band <= 0.0) return c;
  float a = uRecipe[fringeAngle];
  vec2 spread = uRecipe[fringe] * vec2(
    sin(a) * shape.y + cos(a) * shape.z,
    cos(a) * shape.y - sin(a) * shape.z
  );
  vec3 cr = lens(p + spread, shape);
  vec3 cb = lens(p - spread, shape);
  return mix(c, vec3(cr.r, c.g, cb.b), band);
}

vec3 tone(vec3 c) {
  float complement = 1.0 - unit(uRecipe[maxLuma]);
  if (complement > 0.0) {
    float luma = dot(LUMA, c);
    float scale = unit(1.0 - luma * complement);
    c = mix(vec3(scale * luma), scale * c, 1.0 + 0.3 * (1.0 - scale));
  }
  return apply(uFace, c);
}

vec3 face(vec2 p, float distance, vec2 normal) {
  if (uRecipe[labelHeight] > 0.0) return tone(fringed(p, vec3(distance, normal)));
  float depth = -distance;
  float inner = bend(depth, uRecipe[innerAmount], uRecipe[innerHeight]);
  vec3 c = page(p + inner * normal, blurAt(inner + distance));

  if (uRecipe[fillNormal] > 0.0) {
    vec3 fill = page(p, uRecipe[fillBlur]);
    float light = uRecipe[fillLighten];
    float dark = uRecipe[fillDarken];
    c = light * max(c, fill) + dark * min(c, fill) + (1.0 - light - dark) * c;
    c = mix(c, fill, uRecipe[fillNormal]);
  }

  float edge = unit(distance + 1.0);
  if (uRecipe[outerOpacity] * edge > 0.0) {
    float outer = bend(depth, uRecipe[outerAmount], uRecipe[outerHeight]);
    c = mix(c, page(p + outer * normal, blurAt(outer + distance)), uRecipe[outerOpacity] * edge);
  }

  c = tone(c);

  if (uRecipe[bleedOpacity] > 0.0) {
    // Runs from the edge (0) to one point outside (1), so inside it is always whole.
    float shift = bend(depth, uRecipe[bleed], uRecipe[bleed]);
    vec3 beyond = apply(uBleed, page(p + shift * normal, uRecipe[bleedBlur] * 0.5));
    float luma = unit(dot(c, LUMA));
    float amount = mix(1.0 - luma, luma, uRecipe[bleedDarkens]);
    amount *= amount;
    c = mix(c, beyond, amount * amount * uRecipe[bleedOpacity] * unit(1.0 - distance));
  }
  return c;
}

// ---- Light and shadow ----

float falloff(float z) {
  z = clamp(z, -2.0, 2.0);
  float s = z * z;
  return unit(0.5 + z * ((((-0.0005269 * s + 0.0076296) * s - 0.0482727) * s + 0.1836938) * s - 0.565899));
}

// A lit band along the edge, for the light and its opposite.
float lobe(float depth, float height, float cosine, float facing, bool hard) {
  float t = unit(depth / height);
  float band = hard ? mix(t < 1.0 ? 1.0 : 0.0, 1.0 - t, 0.75) : 1.0 - t;
  band *= unit(depth / uPixel + 0.5) * unit((height - depth) / uPixel + 0.5);
  return band * unit((facing - cosine) / max(1.0 - cosine, 1e-4));
}
float shine(float value, float amount) {
  return value / ((1.0 - value) * (1.0 / amount - 2.0) + 1.0);
}

float rim(float distance, vec2 normal) {
  float height = uRecipe[rimHeight];
  if (height <= 0.0) return 0.0;
  float shifted = distance + uRecipe[rimOffset];
  float depth = -shifted;
  bool stroke = uRecipe[rimOffset] < 0.0 && abs(height + uRecipe[rimOffset]) < 0.001;
  float covered = unit(0.5 - distance / uPixel);
  float radial = 1.0;
  float inner = 1.0 - covered;
  if (!stroke) {
    float t = 1.0 - unit(depth / height);
    radial = mix(t != 0.0 ? 1.0 : 0.0, t, 0.75);
    inner = unit((shifted + height) / uPixel + 0.5);
  }
  float envelope = radial * inner * unit(depth / uPixel + 0.5);
  float cosine = cos(uRecipe[rimSpread]);
  vec2 lobes = unit2((vec2(normal.x, -normal.x) - cosine) / max(1.0 - cosine, 1e-4)) * envelope;
  return shine(lobes.x, uRecipe[rimAmount]) + shine(lobes.y, uRecipe[rimAmount]);
}

vec3 tinted(vec3 c) {
  float amount = uRecipe[tintAmount];
  return amount > 0.0 ? mix(c, clamp(apply(uTint, c), 0.0, 1.0), amount) : c;
}

vec3 deepen(vec3 c, float hairline) {
  return c * (1.0 + uRecipe[rimBias] * hairline * (3.0 - 2.0 * c));
}

void main() {
  vec2 p = gl_FragCoord.xy * uFragment.xy + uFragment.zw;
  vec3 shape = field(p);
  float distance = shape.x;
  vec2 normal = shape.yz;
  float covered = unit(0.5 - distance / uPixel);

  vec4 result = vec4(0.0);
  if (covered < 1.0 && uRecipe[shadowOpacity] > 0.0) {
    float d = field(p - vec2(0.0, uRecipe[shadowOffset])).x;
    float a = falloff(d / uRecipe[shadowRadius]) * uRecipe[shadowOpacity];
    result = vec4(vec3(uRecipe[shadowRed], uRecipe[shadowGreen], uRecipe[shadowBlue]), 1.0)
      * (uRecipe[shadowAlpha] * a);
  }

  if (covered > 0.0) {
    vec3 c = face(p, distance, normal);
    result = mix(result, vec4(tinted(c), 1.0), covered);
  }

  if (uRecipe[ringOpacity] > 0.0 && (covered > 0.0 || uRecipe[ringMask] < 1.0)) {
    float d = field(p - vec2(0.0, uRecipe[ringOffset])).x / uRecipe[ringBlur];
    float band = unit(
      falloff(d * 0.70710678) - falloff((d + uRecipe[ringWidth] / uRecipe[ringBlur]) * 0.70710678)
    );
    float ring = uRecipe[ringOpacity] * band * mix(1.0, covered, uRecipe[ringMask]);
    result = result * (1.0 - ring) + vec4(0.0, 0.0, 0.0, ring);
  }

  float hairline = rim(distance, normal);
  if (hairline > 1e-5) {
    // Partly outside the glass, where it deepens the page itself.
    vec3 behind = vec3(0.0);
    vec3 c = result.rgb;
    float over = hairline;
    if (result.a < 1.0) {
      behind = page(p, 0.0);
      vec3 toned = tone(behind);
      toned = uRecipe[rimBias] < 0.0 ? min(toned, behind) : max(toned, behind);
      toned = deepen(mix(behind, toned, hairline), hairline);
      if (uTintOut && uRecipe[tintAmount] > 0.0) {
        float reached = unit(0.5 - (distance + uRecipe[rimOffset]) / uPixel);
        toned = mix(toned, tinted(toned), reached);
        over = max(over, reached * uRecipe[tintAmount]);
      }
      c = deepen(c, hairline) + toned * (1.0 - result.a);
    } else c = deepen(c, hairline);
    float a = result.a + (1.0 - result.a) * over;
    result = vec4(c - (1.0 - a) * behind, a);
  }

  if (uRecipe[highlight] > 0.0 && distance < uPixel) {
    float cosine = cos(uRecipe[highlightSpread]);
    float soft = cos(uRecipe[highlightSpread] * 0.65);
    float light = 0.0;
    for (float up = -1.0; up < 2.0; up += 2.0) {
      light += shine(lobe(-distance, 1.0, cosine, normal.y * up, true), 0.5);
      light += shine(lobe(-distance, 8.0, soft, normal.y * up, false), 0.5 * 0.15);
    }
    light = unit(light * uRecipe[highlight]);
    // Brightens what is there and deepens its colour rather than laying white over it.
    float luma = dot(result.rgb, LUMA);
    vec3 vivid = uRecipe[highlightSaturation] * (result.rgb - luma) + uRecipe[highlightGain] * luma
      + uRecipe[highlightLift] * result.a;
    result.rgb = mix(result.rgb, clamp(vivid, 0.0, result.a), light);
  }

  if (uRecipe[glowFill] + uRecipe[glow] > 0.0 && covered > 0.0) {
    // Light under a finger: some all over, more around the finger.
    float luma = dot(result.rgb, LUMA);
    result.rgb = mix(result.rgb, luma + 1.2 * (result.rgb - luma) + 0.05, uRecipe[glowFill] * covered);
    float d = length(p - vec2(uRecipe[glowX], uRecipe[glowY])) / uRecipe[glowRadius];
    vec3 lit = (luma + 1.5 * (result.rgb - luma)) * uRecipe[glowGain];
    result.rgb = mix(result.rgb, clamp(lit, 0.0, 1.0), uRecipe[glow] * covered * 0.393 * exp(-1.2 * d * d));
  }

  color = clamp(result, 0.0, 1.0) * uRecipe[opacity];
}
`;var He=`#version 300 es
// One rectangle, given in the target's pixels.
uniform vec4 uRect;
uniform vec2 uTarget;
out vec2 vUnit;
void main() {
  vUnit = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 position = (uRect.xy + vUnit * uRect.zw) / uTarget * 2.0 - 1.0;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;var en=`#version 300 es
// Draws one piece of the page into a backdrop, inside its scroller's rounded clip.
precision highp float;
uniform sampler2D uImage;
uniform vec4 uSource;
// The clip's centre and half size in target pixels, and its radius.
uniform vec4 uClip;
uniform float uClipRadius;
uniform float uOpacity;
in vec2 vUnit;
out vec4 color;
void main() {
  vec2 q = abs(gl_FragCoord.xy - uClip.xy) - uClip.zw + uClipRadius;
  float distance = min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - uClipRadius;
  float inside = clamp(0.5 - distance, 0.0, 1.0);
  vec4 texel = texture(uImage, uSource.xy + vUnit * uSource.zw);
  color = texel * (uOpacity * inside);
}
`;var Kt=8,wo=240,So=`${Object.entries(T).map(([n,e])=>`#define ${n} ${e}`).join(`
`)}
#define RECIPE_LENGTH ${_i}
`,Qt=(n,e)=>{let t=Math.max(n.x,e.x),i=Math.max(n.y,e.y);return{x:t,y:i,width:Math.min(n.x+n.width,e.x+e.width)-t,height:Math.min(n.y+n.height,e.y+e.height)-i}},Jt=n=>n.width<=0||n.height<=0,bt=class{#t=document.createElement("canvas");#e;#i;#n;#o;#r;#s;#a=new Map;#h=new Map;#u;#c=[];#l=[];#d=0;#f=0;#g=!1;lost=!1;constructor(e,t){this.#u=t,this.#t.addEventListener("webglcontextlost",o=>{o.preventDefault(),this.lost=!0}),this.#t.addEventListener("webglcontextrestored",()=>{this.lost=!1,this.#m(),e()});let i=this.#t.getContext("webgl2",{alpha:!0,antialias:!1,depth:!1,powerPreference:"high-performance"});if(!i)throw new Error("WebGL2 isn't available in this browser");this.#e=i,this.#t.width=512,this.#t.height=1024,this.#m()}#m(){let e=this.#e;this.#g=!1,this.#a.clear(),this.#c=[];for(let t of this.#h.values())t.signature=[],t.output=null;this.#i=new de(e,He,en),this.#n=new de(e,He,Qi),this.#o=new de(e,He,Ji),this.#r=new de(e,He,Zi.replace("precision highp float;",`precision highp float;
${So}`)),this.#s=new mt(e),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),e.blendFunc(e.ONE,e.ONE_MINUS_SRC_ALPHA),e.bindVertexArray(e.createVertexArray())}get ready(){return this.#g||=[this.#i,this.#n,this.#o,this.#r].every(e=>e.ready),this.#g&&!this.lost}addSurface(e,t){let i={id:e,canvas:t,context:t.getContext("2d"),signature:[],measured:!1,frame:null,output:null,outputUsed:0,version:0};t.addEventListener("contextrestored",()=>{i.signature=[],this.#u()}),this.#h.set(e,i)}removeSurface(e){let t=this.#h.get(e)?.output;t&&Oe(this.#e,t),this.#h.delete(e)}setImage(e,t,i,o){let r=this.#e,s=this.#a.get(e);s||(s={texture:r.createTexture(),version:0,width:0,height:0},r.bindTexture(r.TEXTURE_2D,s.texture),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_WRAP_S,r.CLAMP_TO_EDGE),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_WRAP_T,r.CLAMP_TO_EDGE),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_MIN_FILTER,r.LINEAR),this.#a.set(e,s)),r.bindTexture(r.TEXTURE_2D,s.texture);let{RGBA:a,UNSIGNED_BYTE:l}=r;r.texImage2D(r.TEXTURE_2D,0,a,i,o,0,a,l,t),s.width=i,s.height=o,s.version=++this.#d}dropImage(e){let t=this.#a.get(e);t&&this.#e.deleteTexture(t.texture),this.#a.delete(e)}draw(e,t,i,o){this.#f++,this.#l=i;for(let l of o)this.#h.get(l.id).frame=l;let r=[],s=0,a=()=>{if(r.length===0)return;let l=this.#t;for(let{surface:h,row:c,width:d,height:u}of r){let{canvas:f,context:p}=h;(f.width!==d||f.height!==u)&&(f.width=d,f.height=u),p.globalCompositeOperation="copy",p.drawImage(l,0,c,d,u,0,0,d,u)}r.length=0,s=0};for(let[l,h]of i.entries()){if(h.kind!=="glass")continue;let c=this.#h.get(h.surface),d=c?.frame;if(!c||!d||d.width<=0||d.height<=0)continue;let u=Pe(d,e),f=[e],p=this.#p(l,t,u,f,e);if(ko(d,f),(c.measured||!d.meter)&&Ro(f,c.signature))continue;c.signature=f,c.measured=d.meter;let w=Math.round(d.width*e),m=Math.round(d.height*e);s>0&&s+m>Math.max(this.#t.height,2048)&&a();let y=s+m;(this.#t.width<w||this.#t.height<y)&&(a(),this.#t.width=Math.max(this.#t.width,w),this.#t.height=Math.max(Math.min(2*this.#t.height,2048),y)),this.#y(c,d,p,u,e,s),r.push({surface:c,row:s,width:w,height:m}),s+=m}a(),this.#s.sweep();for(let l of this.#h.values())l.output&&this.#f-l.outputUsed>wo&&(Oe(this.#e,l.output),l.output=null)}#p(e,t,i,o,r){let s=(u,{x:f,y:p,width:g,height:w})=>{let m=u*5,y=t[m+2],b=t[m+3];return{x:t[m]+f*y,y:t[m+1]+p*b,width:g*y,height:w*b}},a=[],l=u=>{o.push(ue(u.x-i.x),ue(u.y-i.y)),o.push(ue(u.width),ue(u.height))},h=(u,f)=>{Jt(Qt(u.rect,u.clip))||(a.push(u),o.push(f,ue(u.opacity),ue(u.clipRadius)),l(u.rect),u.clip!==i&&l(u.clip))},c=this.#l[e],d=c.surface;for(let[u,f]of this.#l.slice(0,e).entries()){if(f.kind==="glass"){let m=this.#h.get(f.surface);if(!m?.frame)continue;let{x:y,y:b,width:v,height:k,scaleX:x,scaleY:M}=m.frame,R={x:y,y:b,width:v*x,height:k*M};if(Jt(Qt(R,i)))continue;m.output||this.#b(m,u,t,r),m.outputUsed=this.#f;let{texture:O}=m.output;h({texture:O,source:[0,0,1,1],rect:R,clip:i,clipRadius:0,opacity:1,front:!1,content:!1},m.version);continue}if(f.only&&f.only!==d||f.except===d)continue;let p=f.opacity*t[f.space*5+4],g=i,w=0;for(let m of f.clips){let y=s(m.space,m),b=m.radius*t[m.space*5+2];b>0&&!Mo(y,g,b)&&(w=b),g=Qt(g,y)}if(!(Jt(g)||p<=0))for(let m of f.images){if(m.density&&m.density!==c.density)continue;let y=f.frost&&{...f.frost,radius:f.frost.radius*t[f.space*5+2]},b=y?Eo:this.#a.get(m.id);if(!b)continue;y&&o.push(ue(y.radius),...y.color);let[v,k]=[m.inset/b.width,m.inset/b.height];h({texture:b.texture,source:[v,k,1-2*v,1-2*k],rect:s(f.space,m),clip:g,clipRadius:w,opacity:p,front:f.front,content:f.content===d,frost:y},b.version)}}return a}#b(e,t,i,o){let r=e.frame,s=Math.max(1,Math.round(r.width*o)),a=Math.max(1,Math.round(r.height*o));e.output=gt(this.#e,s,a);let l=Pe(r,o),h=this.#p(t,i,l,[],o);this.#y(e,r,h,l,o,-1)}#y(e,t,i,o,r,s){let a=this.#e,l=t.recipe,h=pt(l,r),c=Math.max(l[T.blur]*Math.max(l[T.blurAt0],l[T.blurAt2],l[T.blurAt3]),l[T.fillNormal]>0?l[T.fillBlur]:0,l[T.bleedOpacity]>0?l[T.bleedBlur]/2:0),d=Math.max(0,...i.map(({frost:S})=>S?1.2*S.radius:0)),u=Math.max(c,d),f=u>0?Math.max(2,Math.ceil(Math.log2(u*h*1.6))+1):1,p=Math.max(128,2**(f-1)),g=Math.ceil(o.width*h/p)*p,w=Math.ceil(o.height*h/p)*p,m=this.#s.get(g,w,f);a.enable(a.BLEND),a.bindFramebuffer(a.FRAMEBUFFER,m.framebuffers[0]),a.viewport(0,0,g,w),a.clearColor(0,0,0,0),a.clear(a.COLOR_BUFFER_BIT);let y=[g,w];for(let S of i)S.front||S.content||(S.frost?m=this.#x(m,S,S.frost,o,h):this.#v(S,o,h,h,y));let b=i.filter(S=>S.content),v=b.length>0?this.#s.get(g,w,1,m):void 0;if(v){a.bindFramebuffer(a.FRAMEBUFFER,v.framebuffers[0]),a.viewport(0,0,g,w),a.clear(a.COLOR_BUFFER_BIT);for(let S of b)this.#v(S,o,h,h,y);a.activeTexture(a.TEXTURE1),a.bindTexture(a.TEXTURE_2D,v.texture),a.activeTexture(a.TEXTURE0)}a.disable(a.BLEND),this.#w(m);let k=Math.min(Kt,t.shapes.length/ft),x=new Float32Array(Kt*4),M=new Float32Array(Kt*4);for(let S=0;S<k;S++){let A=S*ft;x.set(t.shapes.subarray(A,A+4),S*4),M.set(t.shapes.subarray(A+4,A+8),S*4)}let R=1/r,O={uBackdrop:0,uContent:1,uHasContent:v?1:0,uCount:k,uShape:x,uRadii:M,uMelt:t.melt,uSoft:t.soft,uRecipe:l,uPixel:R,uDensity:h*t.scaleX,uMap:[t.scaleX*h/g,t.scaleY*h/w,(t.x+t.originX*t.scaleX-o.x)*h/g,(t.y+t.originY*t.scaleY-o.y)*h/w],uFace:qt(l[T.faceWhite],l[T.faceBlack],l[T.faceSaturation],l[T.faceVeil]),uBleed:qt(l[T.bleedWhite],l[T.bleedBlack],l[T.bleedSaturation],0),uTint:Ki(l[T.tintRed],l[T.tintGreen],l[T.tintBlue],t.dark),uTintOut:t.dark?0:1};t.meter&&this.#S(t.id,m,x,k,O.uMap);let H=Math.round(t.width*r),P=Math.round(t.height*r);if(a.bindTexture(a.TEXTURE_2D,m.texture),e.output&&((e.output.width!==H||e.output.height!==P)&&(Oe(a,e.output),e.output=gt(a,H,P),a.bindTexture(a.TEXTURE_2D,m.texture)),a.bindFramebuffer(a.FRAMEBUFFER,e.output.framebuffers[0]),a.viewport(0,0,H,P),this.#r.draw({...O,uTarget:[H,P],uRect:[0,0,H,P],uFragment:[R,R,-t.originX,-t.originY]}),e.version=++this.#d),s<0)return;let B=this.#t.height-s-P,E=[this.#t.width,this.#t.height];a.bindFramebuffer(a.FRAMEBUFFER,null),a.viewport(0,0,...E),e.output?(a.bindTexture(a.TEXTURE_2D,e.output.texture),this.#i.draw({uTarget:E,uRect:[0,B,H,P],uSource:[0,1,1,-1],uClip:[H/2,B+P/2,H,P],uClipRadius:0,uOpacity:1})):this.#r.draw({...O,uTarget:E,uRect:[0,B,H,P],uFragment:[R,-R,-t.originX,(B+P)*R-t.originY]}),a.enable(a.BLEND);let L=r/t.scaleX,F={x:t.x,y:t.y+(B+P)/L};for(let S of i)S.front&&this.#v(S,F,L,-L,E)}#x(e,t,{radius:i,color:o,side:r},s,a){let l=this.#e,{width:h,height:c,levels:d}=e;l.disable(l.BLEND),this.#w(e);let u=this.#s.get(h,c,d,e);return l.bindTexture(l.TEXTURE_2D,e.texture),l.bindFramebuffer(l.FRAMEBUFFER,u.framebuffers[0]),l.viewport(0,0,h,c),this.#o.draw({uTarget:[h,c],uRect:[0,0,h,c],uBox:tn(t,s,a,a),...nn(t,s,a,a),uOpacity:t.opacity,uBlur:i*a,uSide:r,uColor:o}),l.enable(l.BLEND),u}#v(e,t,i,o,r){let s=this.#e;s.bindTexture(s.TEXTURE_2D,e.texture),this.#i.draw({uTarget:r,uRect:tn(e,t,i,o),uSource:e.source,...nn(e,t,i,o),uOpacity:e.opacity})}#w({texture:e,width:t,height:i,levels:o}){let r=this.#e;if(o===1)return;let s=this.#s.get(t>>1||1,i>>1||1,1);r.bindTexture(r.TEXTURE_2D,e),r.bindFramebuffer(r.FRAMEBUFFER,s.framebuffers[0]);for(let a=1;a<o;a++){let l=t>>a||1,h=i>>a||1;r.viewport(0,0,l,h),this.#n.draw({uTarget:[l,h],uRect:[0,0,l,h],uTexel:[1/l,1/h],uLevel:a-1}),r.copyTexSubImage2D(r.TEXTURE_2D,a,0,0,0,0,l,h)}}#S(e,t,i,o,[r,s,a,l]){let h=this.#e,c=t.levels-1,[d,u]=[t.width>>c||1,t.height>>c||1],[f,p,g,w]=[1,1,0,0];for(let R=0;R<o*4;R+=4){let[O,H,P,B]=i.subarray(R,R+4);f=Math.min(f,a+(O-P)*r),g=Math.max(g,a+(O+P)*r),p=Math.min(p,l+(H-B)*s),w=Math.max(w,l+(H+B)*s)}let m=Math.min(d-1,Math.max(0,Math.round(f*d))),y=Math.min(u-1,Math.max(0,Math.round(p*u))),b=Math.max(1,Math.min(d,Math.round(g*d))-m),v=Math.max(1,Math.min(u,Math.round(w*u))-y),k=b*v*4,x=h.createBuffer();h.bindBuffer(h.PIXEL_PACK_BUFFER,x),h.bufferData(h.PIXEL_PACK_BUFFER,k,h.STREAM_READ),h.bindFramebuffer(h.FRAMEBUFFER,t.framebuffers[c]),h.readPixels(m,y,b,v,h.RGBA,h.UNSIGNED_BYTE,0),h.bindBuffer(h.PIXEL_PACK_BUFFER,null);let M=h.fenceSync(h.SYNC_GPU_COMMANDS_COMPLETE,0);this.#c.push({id:e,buffer:x,bytes:k,done:M})}get measuring(){return this.#c.length>0}*measured(){let e=this.#e;for(;this.#c[0];){let{id:t,buffer:i,bytes:o,done:r}=this.#c[0];if(e.getSyncParameter(r,e.SYNC_STATUS)!==e.SIGNALED)return;this.#c.shift();let s=new Uint8Array(o);e.bindBuffer(e.PIXEL_PACK_BUFFER,i),e.getBufferSubData(e.PIXEL_PACK_BUFFER,0,s),e.bindBuffer(e.PIXEL_PACK_BUFFER,null),e.deleteBuffer(i),e.deleteSync(r);let a=0,l=0;for(let h=0;h<o;h+=4)a+=.2126*s[h]+.7152*s[h+1]+.0722*s[h+2],l+=s[h+3];yield[t,l>0?a/l:1]}}};function Mo(n,e,t){return n.x+t<=e.x&&n.y+t<=e.y&&n.x+n.width-t>=e.x+e.width&&n.y+n.height-t>=e.y+e.height}var tn=({rect:n},e,t,i)=>[(n.x-e.x)*t,(n.y-e.y)*i,n.width*t,n.height*i],nn=({clip:n,clipRadius:e},t,i,o)=>({uClip:[(n.x+n.width/2-t.x)*i,(n.y+n.height/2-t.y)*o,n.width/2*i,n.height/2*Math.abs(o)],uClipRadius:e*i}),Eo={texture:null,version:0,width:1,height:1},ue=n=>Math.round(n*16);function ko(n,e){e.push(n.scaleX,n.scaleY,n.width,n.height),e.push(n.originX,n.originY,n.melt,n.soft,n.dark?1:0),e.push(...n.shapes,...n.recipe)}function Ro(n,e){return n.length===e.length&&n.every((t,i)=>t===e[i])}var To=.03333333333333333,yt=class{#t;#e;#i=document.createElement("span");#n=0;#o;#r=0;#s=!1;constructor(e,t){this.#t=e,this.#e=t,this.#i.setAttribute("data-lg-ignore","")}wake(){this.#n||=requestAnimationFrame(this.#a)}#a=e=>{this.#r=Math.min(To,(e-(this.#o??e-1e3/120))/1e3),this.#o=e,this.#n=0,this.#t(e,this.#r),this.#e(e,this.#r)?this.wake():this.#o=void 0};#h=()=>{this.#s&&(this.#s=!1,cancelAnimationFrame(this.#n),this.#n=0,this.#e(this.#o,this.#r)?this.wake():this.#o=void 0)}};var on=`/* Where the glass is drawn. Out of any layer, so a reset can't move it. */
[data-lg-layer] {
  position: absolute;
  inset: 0;
  z-index: -1;
  contain: layout;
  pointer-events: none;
  & > canvas {
    position: absolute;
    max-width: none;
    margin: 0;
    transform-origin: 0 0;
  }
}
[data-lg-layer="above"] {
  z-index: 1;
}

/* The pill shows which row has the focus. Stronger than an app's own \`:focus-visible\`. */
:is([data-lg-menu-popup], [data-lg-row]):focus {
  outline: none;
}

/* A finger is on a control: nothing around it is selected. */
[data-lg-held],
[data-lg-held] * {
  -webkit-user-select: none;
  user-select: none;
}

/* The looks. Any style of the app's own outside a layer wins over them. */
@layer liquid-glass {
  :where([data-lg-surface]) {
    position: relative;
    isolation: isolate;
  }
  /* Glass that turned dark or light over what is behind it takes its label along. */
  [data-lg-flipped][data-lg-tone="dark"] {
    color-scheme: dark;
    color: #fff;
  }
  [data-lg-flipped][data-lg-tone="light"] {
    color-scheme: light;
    color: #000;
  }

  /* What controls have in common. */
  :where([data-lg-button], [data-lg-switch], [data-lg-item], [data-lg-toolbar-button]) {
    appearance: none;
    border: 0;
    margin: 0;
    padding: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-decoration: none;
    cursor: default;
  }
  /* Every size is iOS's, for a finger. These are for a mouse. */
  @media (pointer: fine) {
    :where(:root:not([data-lg-sizes="touch"])) {
      --lg-button-height: 32px;
      --lg-button-padding: 12px;
      --lg-toolbar-item-size: 28px;
      --lg-toolbar-padding: 2px;
      --lg-tab-bar-height: 48px;
      --lg-segmented-height: 28px;
      --lg-switch-height: 20px;
      --lg-slider-height: 24px;
      --lg-menu-font: 13px;
      --lg-menu-row: 28px;
      --lg-menu-padding: 6px;
      --lg-menu-width: 176px;
    }
  }
  :where(
    [data-lg-button],
    [data-lg-switch],
    [data-lg-slider],
    [data-lg-pad],
    [data-lg-segmented],
    [data-lg-tabbar],
    [data-lg-toolbar],
    [data-lg-menu-trigger],
    [data-lg-menu-layer]
  ) {
    -webkit-tap-highlight-color: transparent;
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    user-select: none;
    touch-action: manipulation;
  }
  :where(
    [data-lg-button],
    [data-lg-switch],
    [data-lg-slider],
    [data-lg-pad],
    [data-lg-item],
    [data-lg-toolbar-button]
  ) {
    &:disabled,
    &[data-disabled] {
      opacity: 0.5;
    }
    &:focus-visible {
      outline: var(--lg-focus-ring, 2px solid light-dark(#0088ff, #0091ff));
      outline-offset: 2px;
    }
  }
  /* The part that turns into a lens is placed by its motion. */
  :where([data-lg-thumb], [data-lg-pill]) {
    position: absolute;
    left: 0;
    top: 0;
    border-radius: 999px;
    transform-origin: 0 0;
    pointer-events: none;
  }
  :where([data-lg-lens]) {
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
  }

  /* The label fades while pressed; the glass it is on doesn't. */
  :where([data-lg-button], [data-lg-toolbar-button]) {
    transition: -webkit-text-fill-color 0.4s;
    & > :not([data-lg-ignore]) {
      transition: opacity 0.4s;
    }
    &:is([data-lg-pressed], [data-lg-menu-trigger][data-popup-open]) {
      -webkit-text-fill-color: color-mix(in srgb, currentcolor 60%, transparent);
      transition-duration: 0.1s;
      & > :not([data-lg-ignore]) {
        -webkit-text-fill-color: currentcolor;
        opacity: 0.6;
        transition-duration: 0.1s;
      }
    }
  }
  :where([data-lg-button]) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: var(--lg-button-height, 44px);
    padding: 0 var(--lg-button-padding, 16px);
    box-sizing: border-box;
    border-radius: 999px;
    white-space: nowrap;
  }

  /* Switch: iOS's 63 by 28. */
  :where([data-lg-switch]) {
    --height: var(--lg-switch-height, 28px);
    position: relative;
    flex: none;
    display: inline-block;
    width: calc(var(--height) * 2.25);
    height: var(--height);
    border-radius: 999px;
    vertical-align: middle;
    touch-action: none;
    & > [data-lg-track] {
      position: absolute;
      inset: 0;
      overflow: hidden;
      border-radius: inherit;
      background: light-dark(rgb(60 60 67 / 0.298), rgb(235 235 245 / 0.298));
    }
    & [data-lg-fill] {
      --on: var(--lg-switch-on, light-dark(#34c759, #30d158));
      position: absolute;
      left: 0;
      top: 0;
      width: calc(var(--height) * 22.5);
      height: 100%;
      background: linear-gradient(to right, var(--on) 10%, rgb(from var(--on) r g b / 0) 90%);
      &:dir(rtl) {
        left: auto;
        right: 0;
        background-image: linear-gradient(
          to left,
          var(--on) 10%,
          rgb(from var(--on) r g b / 0) 90%
        );
      }
    }
    & > [data-lg-thumb] {
      background: #fff;
    }
  }

  :where([data-lg-pad]) {
    position: relative;
    touch-action: none;
    & > [data-lg-thumb] {
      box-sizing: border-box;
      border: 3px solid #fff;
      background: var(--lg-pad-fill, transparent);
      box-shadow: 0 1px 10px rgb(0 0 0 / 0.3);
    }
  }

  :where([data-lg-slider]) {
    position: relative;
    --height: var(--lg-slider-height, 34px);
    height: var(--height);
    min-width: 80px;
    border-radius: 999px;
    touch-action: pan-y;
    & > [data-lg-track] {
      position: absolute;
      left: 0;
      top: 50%;
      translate: 0 -50%;
      width: 100%;
      height: 6px;
      overflow: hidden;
      border-radius: 999px;
      background: var(--lg-slider-track, light-dark(rgb(0 0 0 / 0.1), rgb(255 255 255 / 0.1)));
    }
    & [data-lg-fill] {
      display: block;
      height: 100%;
      border-radius: 999px;
      background: var(--lg-slider-fill, light-dark(#0088ff, #0091ff));
    }
    & > [data-lg-ticks] {
      position: absolute;
      inset: calc(50% + var(--height) * 0.235) calc(var(--height) / 2) auto;
      display: flex;
      justify-content: space-between;
      & > span {
        width: 3px;
        height: 3px;
        border-radius: 50%;
        background: currentColor;
        opacity: 0.3;
      }
    }
    & > [data-lg-thumb] {
      background: #fff;
      box-shadow: 0 1px 10px rgb(0 0 0 / 0.14);
      /* A finger near the thumb has it, whichever way it goes. */
      &::after {
        content: "";
        position: absolute;
        inset: -8px -6px;
        pointer-events: auto;
        touch-action: none;
      }
    }
  }

  :where([data-lg-segmented]) {
    position: relative;
    display: inline-grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    height: var(--lg-segmented-height, 32px);
    border-radius: 999px;
    background: light-dark(rgb(118 118 128 / 0.12), rgb(118 118 128 / 0.24));
    font-size: 13px;
    touch-action: pan-y;
    & > [data-lg-pill] {
      background: light-dark(#fff, rgb(235 235 245 / 0.3));
    }
    /* Floating, it is larger and looks like a tab bar. */
    &[data-lg-segmented="glass"] {
      --height: var(--lg-segmented-height, 48px);
      height: var(--height);
      background: none;
      font-size: clamp(13px, var(--height) * 0.3125, 15px);
      & > [data-lg-pill] {
        background: none;
      }
      & > [data-lg-segment] {
        font-weight: 400;
      }
    }
  }
  :where([data-lg-segment]) {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 32px;
    padding: 0 9px;
    border-radius: 999px;
    white-space: nowrap;
    transition: opacity 0.2s ease;
    &[data-selected] {
      font-weight: 500;
    }
    &[data-pressed] {
      opacity: 0.3;
    }
  }

  /* On glass, the selection. iOS's matrix: chroma by 1.2, luma by 1.13 less 0.2. */
  :where([data-lg-segmented="glass"], [data-lg-tabbar]) > [data-lg-pill] {
    backdrop-filter: blur(2px) saturate(1.062) brightness(0.807) contrast(1.4);
  }
  /* In the dark, luma by 0.87 less 0.07. In a group, it is the group that knows. */
  :where([data-lg-segmented="glass"], [data-lg-tabbar]):is(
      [data-lg-tone="dark"],
      [data-lg-tone="dark"] *
    )
    > [data-lg-pill] {
    backdrop-filter: blur(2px) saturate(1.379) brightness(0.763) contrast(1.14);
  }

  :where([data-lg-tabbar]) {
    --tint: var(--lg-tab-tint, light-dark(#0088ff, #0091ff));
    /* iOS's 62, with tabs of 94 and icons of 28. */
    --height: var(--lg-tab-bar-height, 62px);
    --icon: var(--lg-tab-icon-size, calc(var(--height) * 28 / 62));
    position: relative;
    width: max-content;
    max-width: 100%;
    height: var(--height);
    border-radius: 999px;
    font-size: 10px;
    font-weight: 500;
    line-height: 12px;
    touch-action: none;
    & > [data-lg-tabs] {
      position: relative;
      display: flex;
      height: 100%;
      padding: 0 8px;
      box-sizing: border-box;
    }
    /* What the lens shows instead: every tab in the tint. */
    & > [data-lg-tabs="tinted"] {
      position: absolute;
      inset: 0;
      color: var(--tint);
      font-weight: 600;
      opacity: 0;
      pointer-events: none;
    }
    &:not([data-lg-lifted]) [data-lg-tab][data-selected] {
      color: var(--tint);
      font-weight: 600;
    }
  }
  :where([data-lg-tab]) {
    position: relative;
    flex: 1 1 auto;
    width: calc(var(--height) * 1.5 + 1px);
    min-width: 0;
    height: calc(100% - 8px);
    box-sizing: border-box;
    margin: 4px -4px;
    /* The icon and the label, half a pixel above the middle. */
    padding: calc((var(--height) - var(--icon) - 22px) / 2) 4px 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1px;
    border-radius: 999px;
    font: inherit;
    & > [data-lg-tab-icon] {
      flex: none;
      display: grid;
      width: var(--icon);
      height: var(--icon);
      & > * {
        width: 100%;
        height: 100%;
      }
    }
    & > [data-lg-tab-label] {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  :where([data-lg-toolbar]) {
    display: inline-flex;
    align-items: center;
    gap: var(--lg-toolbar-gap, 0px);
    padding: var(--lg-toolbar-padding, 4px);
    box-sizing: border-box;
    border-radius: 999px;
  }
  :where([data-lg-toolbar-button]) {
    position: relative;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: var(--lg-toolbar-item-size, 36px);
    height: var(--lg-toolbar-item-size, 36px);
    padding: 0 var(--lg-toolbar-item-padding, 0px);
    border-radius: 999px;
    white-space: nowrap;
    &[aria-pressed="true"] {
      background: var(--lg-highlight, light-dark(rgb(0 0 0 / 0.12), rgb(255 255 255 / 0.15)));
    }
  }
  :where([data-lg-toolbar-separator]) {
    flex: none;
    align-self: center;
    width: 1px;
    height: 50%;
    margin: 0 4px;
    background: currentColor;
    opacity: 0.15;
  }
  :where([data-lg-spacer]) {
    flex: none;
    width: calc(var(--lg-toolbar-space, 8px) + 2 * var(--lg-toolbar-padding, 4px));
  }

  :where([data-lg-highlight]) {
    position: absolute;
    left: 0;
    top: 0;
    border-radius: var(--lg-menu-corner, var(--lg-row-radius, 22px));
    background: var(--lg-highlight, light-dark(rgb(0 0 0 / 0.12), rgb(255 255 255 / 0.15)));
    opacity: 0;
    pointer-events: none;
    transition:
      transform 0.16s cubic-bezier(0.2, 0.8, 0.3, 1),
      opacity 0.3s cubic-bezier(0.2, 0.8, 0.3, 1);
  }

  /* Menus. Everything follows from the size of their text, 17 by default as on iOS. Its corners go
     around those of the first and last row: 22 and the 10 between them. */
  :where([data-lg-menu-layer]) {
    position: fixed;
    inset: 0;
    width: auto;
    height: auto;
    margin: 0;
    padding: 0;
    border: 0;
    overflow: visible;
    background: none;
    &[data-lg-closing] {
      pointer-events: none;
    }
  }
  :where([data-lg-menu-popup]) {
    position: absolute;
    display: flex;
    --row: var(--lg-menu-row, 2.471em);
    --around: var(--lg-menu-padding, 0.588em);
    --lg-menu-corner: min(var(--lg-row-radius, 999px), var(--row) * 0.524);
    border-radius: calc(var(--lg-menu-corner) + var(--around));
    width: var(--lg-menu-width, 14.706em);
    max-width: calc(100vw - 16px);
    max-height: min(30.6em, 100dvh - 16px);
    box-sizing: border-box;
    outline: none;
    color: light-dark(rgb(0 0 0 / 0.96), rgb(255 255 255 / 0.96));
    font-size: var(--lg-menu-font, 17px);
    line-height: 1.1765;
    &[data-lg-closing] {
      pointer-events: none;
    }
  }
  :where([data-lg-menu-list]) {
    --lead: 1.059em;
    --indent: 0em;
    position: relative;
    flex: 1;
    min-width: 0;
    padding: var(--around);
    overflow: hidden auto;
    overscroll-behavior: contain;
    scrollbar-width: none;
    touch-action: pan-y;
  }
  :where([data-lg-row]) {
    position: relative;
    display: flex;
    align-items: center;
    min-height: var(--row);
    padding-block: 0.45em;
    padding-inline: var(--lead) 1.059em;
    box-sizing: border-box;
    border-radius: var(--lg-menu-corner);
    outline: none;
    color: inherit;
    text-decoration: none;
    cursor: default;
    &[data-current] {
      background: var(--lg-highlight, light-dark(rgb(0 0 0 / 0.12), rgb(255 255 255 / 0.15)));
    }
    &[data-destructive] {
      color: light-dark(#ff383c, #ff4245);
    }
    &[aria-disabled="true"] {
      opacity: 0.3;
    }
    &[data-lg-title] {
      font-weight: calc(400 + 200 * var(--lg-unfolded, 1));
    }
    /* The submenu that opened from it covers it with its title. */
    &[data-lg-open] {
      opacity: 0;
    }
  }
  :where([data-lg-title] ~ *) {
    opacity: var(--lg-unfolded, 1);
  }
  /* With a check in one row, all rows make room for it. */
  :where([data-lg-menu-list]:has([data-lg-row]:not([data-lg-title]) > [data-lg-check])) {
    --lead: 1.941em;
  }
  :where([data-lg-check]) {
    position: absolute;
    inset-inline-start: 0.647em;
    width: 0.765em;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  :where([data-lg-row-icon]) {
    flex: none;
    display: grid;
    place-items: center;
    width: 1.412em;
    height: 1.412em;
    /* It never makes a row higher than its text does. */
    margin-block: -0.2em;
    margin-inline-end: 0.706em;
    & > :is(svg, img) {
      width: 1.176em;
      height: 1.176em;
    }
  }
  /* Rows without an icon keep in line with those that have one. */
  :where([data-lg-menu-list]:has([data-lg-row]:not([data-lg-title]) > [data-lg-row-icon])) {
    --indent: 2.118em;
  }
  :where([data-lg-row]:not(:has(> [data-lg-row-icon])) > [data-lg-row-text]) {
    padding-inline-start: var(--indent);
  }
  :where([data-lg-row-text]) {
    flex: 1;
    min-width: 0;
    overflow-wrap: break-word;
  }
  :where([data-lg-row-detail]) {
    display: block;
    margin-top: 0.077em;
    font-size: 0.765em;
    line-height: 1.385;
    opacity: 0.6;
  }
  :where([data-lg-chevron]) {
    flex: none;
    width: 0.529em;
    margin-inline: 0.235em -0.05em;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
    &:dir(rtl) {
      --down: -90deg;
      scale: -1 1;
    }
    [data-lg-title] > & {
      rotate: calc(var(--down, 90deg) * var(--lg-unfolded, 1));
    }
  }
  :where([data-lg-menu-heading]) {
    padding-block: 0.92em 0.46em;
    padding-inline: 1.385em 2.153em;
    font-size: 0.765em;
    font-weight: 500;
    line-height: 1.385;
    opacity: 0.6;
  }
  :where([data-lg-menu-separator]) {
    height: 1px;
    margin: var(--around) 0.824em;
    background: light-dark(rgb(0 0 0 / 0.08), rgb(255 255 255 / 0.08));
  }
}
`;function rn(){let n=new CSSStyleSheet;n.replaceSync(on),document.adoptedStyleSheets=[n,...document.adoptedStyleSheets]}function vt(n){let{x:e,y:t,width:i,height:o}=n.getBoundingClientRect();return{x:e,y:t,width:i,height:o}}function sn(n){let{x:e,y:t,width:i,height:o}=n.getBoundingClientRect(),r=(l,h)=>h>0&&Math.abs(l-h)>.5?l/h:1,s=r(i,n.offsetWidth),a=r(o,n.offsetHeight);return{x:e,y:t,width:i/s,height:o/a,scaleX:s,scaleY:a}}function Ao(n,e){let t={x:0,y:0},i=o=>Number.isInteger(Ee(o*Math.min(2,window.devicePixelRatio||1)));if(i(e.x)&&i(e.y))return t;for(let o=n;o;o=o.parentElement){let{transform:r,translate:s}=getComputedStyle(o);if(r!=="none"){let{e:a,f:l}=new DOMMatrixReadOnly(r);t.x+=a,t.y+=l}if(s!=="none"){let[a="0px",l="0px"]=s.split(" "),{offsetWidth:h=0,offsetHeight:c=0}=o;t.x+=$(a,h),t.y+=$(l,c)}}return t}function Bo(n,e=getComputedStyle(n)){let[t,i,o,r]=[e.borderTopLeftRadius,e.borderTopRightRadius,e.borderBottomRightRadius,e.borderBottomLeftRadius].map(s=>{let a=Number.parseFloat(s);return s.endsWith("%")?a/100*Math.min(n.offsetWidth,n.offsetHeight):a});return[t,i,o,r]}function J(n,e){let{x:t,y:i,width:o,height:r}=n,s=Math.min(o,r)/2,a=typeof e=="object"?e:[0,0,0,0].map(()=>e==="capsule"?s:e);return[t+o/2,i+r/2,o/2,r/2,...a.map(l=>Math.min(l,s))]}var Co=0,xt=class{id=++Co;host;canvas=document.createElement("canvas");#t=document.createElement("span");options;look;glow;away=new Set;darkness=0;luma;covered;place={x:0,y:0,width:0,height:0,scaleX:1,scaleY:1};#e;#i="light";#n="light";#o=new Set;#r=0;#s={x:0,y:0};#a;#h;#u="";#c;#l=!1;constructor(e,t,i=!1){this.host=e,this.options=t,this.#c=i,this.#t.setAttribute("aria-hidden","true"),this.#t.setAttribute("data-lg-layer",i?"above":"");for(let o of[this.#t,this.canvas])o.setAttribute("data-lg-ignore","");this.#t.append(this.canvas),e.setAttribute("data-lg-surface",""),this.attach()}attach(){this.host.prepend(this.#t)}get tone(){return this.#e??"light"}onTone(e){return this.#o.add(e),()=>{this.#o.delete(e)}}restyle(){let e=getComputedStyle(this.host);e.overflow!=="visible"&&!this.#l&&(this.#l=!0,console.warn("[liquid-glass] `overflow` on glass cuts off its shadow and rim. Put it on a child:",this.host));let{radius:t,tint:i,appearance:o="auto"}=this.options;this.#r=t??Bo(this.host,e),this.#s=Ao(this.host,this.place),this.canvas.style.color=i??"",this.#a=i?et(getComputedStyle(this.canvas).color):void 0;let r=getComputedStyle(this.host.parentElement??this.host),s=r.colorScheme;this.#i=/^(only )?dark$/.test(s)?"dark":/^(only )?light$/.test(s)?"light":s==="normal"?Po(et(r.color))>.5?"dark":"light":matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light",this.#n=o==="auto"?this.#i:o}get adapts(){let{appearance:e="auto",tint:t}=this.options;return e==="auto"&&!t&&!this.#c&&Math.min(this.place.width,this.place.height)<=88}settle(e){let t=this.#n;if(this.adapts&&this.luma!==void 0){let r=this.#e??t,[s,a]=this.#n==="light"?[.1,.3]:[.7,.9];t=this.luma<s?"dark":this.luma>a?"light":r}let i=t==="dark"?1:0;if(t!==this.#e){this.#e===void 0&&(this.darkness=i),this.#e=t,this.host.setAttribute("data-lg-tone",t),this.host.toggleAttribute("data-lg-flipped",t!==this.#i);for(let r of this.#o)r()}let o=window.__lgSnapTheme?1:e/.3;return this.darkness+=Math.max(-o,Math.min(o,i-this.darkness)),this.darkness===i}recipe(e,t,i=this.options.material??"regular"){let o=s=>ut(i,{side:e,dark:s,pixelRatio:t}),r=Se(o(!1),o(!0),this.darkness).slice();if(this.#a){let[s,a,l,h]=this.#a;r.set([s,a,l,h],T.tintRed)}if(this.glow){let{amount:s,fill:a,x:l,y:h,radius:c}=this.glow;r.set([s,a,l,h,c],T.glow)}return r}looks(e){let{place:t}=this;if(this.look)return this.look(t,this);if(this.away.has(this.host))return null;let{width:i,height:o}=t;if(i<1||o<1)return null;let r=this.recipe(Math.min(i,o),e),s=Me(r);return{recipe:r,box:{x:-s,y:-s,width:i+2*s,height:o+2*s},shapes:Float32Array.from(J({x:0,y:0,width:i,height:o},this.#r))}}position(e,t){if(this.#h=void 0,!e||e.shapes.length===0)return;let{box:i}=e,{place:o,host:r}=this,s=g=>Math.round(g*t)/t,a=o.scaleX===1&&o.scaleY===1,l=a?s(o.x+i.x)-o.x:i.x,h=a?s(o.y+i.y)-o.y:i.y,c=Math.ceil(i.width*t)/t,d=Math.ceil(i.height*t)/t,u={x:o.x-this.#s.x,y:o.y-this.#s.y},f=s(u.x+i.x)-u.x,p=s(u.y+i.y)-u.y;return this.#h={x:l,y:h,width:c,height:d,pixelRatio:t,left:f-r.clientLeft,top:p-r.clientTop,shiftX:l-f,shiftY:h-p},{x:l,y:h,width:c,height:d}}put(){let e=this.#h,t=e&&Object.values(e).map(Ee).join();t!==this.#u&&(this.#u=t,this.canvas.hidden=!e,e&&Object.assign(this.canvas.style,{left:`${Ee(e.left)}px`,top:`${Ee(e.top)}px`,translate:`${Ee(e.shiftX)}px ${Ee(e.shiftY)}px`,width:`${Math.round(e.width*e.pixelRatio)}px`,height:`${Math.round(e.height*e.pixelRatio)}px`,scale:String(1/e.pixelRatio)}))}detach(){this.#t.remove();for(let e of["data-lg-surface","data-lg-tone","data-lg-flipped"])this.host.removeAttribute(e)}},Po=([n=0,e=0,t=0])=>.2126*n+.7152*e+.0722*t,Ee=n=>Math.round(n*1e3)/1e3;var an=250,Oo=320,Ho=80,zo=/^(transform|translate|scale|opacity|offset|computedOffset|easing|composite)$/,Zt=class{#t=new bt(()=>{this.#n.reset(),this.#i.reset(),this.invalidate()},()=>this.invalidate());#e=document.createElement("style");#i=new je(this.#t,()=>this.wake());#n=new st(this.#t,this.#i);#o=new Map;#r=new Set;roles=new Map;#s=new Ke;#a=new Map;#h=new Set;#u=!0;#c=!0;#l=[];#d=[];#f="";#_scX=-1;#_scY=-1;#_buf=new Float32Array(0);#_c=[];#_dpr=Math.min(2,window.devicePixelRatio||1);#g=0;#m=0;#p=!1;#b=[];#y=new ResizeObserver(()=>this.invalidate());#x=new yt((e,t)=>{for(let i of this.#r)i(t,e)||this.#r.delete(i)},(e,t)=>this.#k(e,t));constructor(){rn(),this.#e.setAttribute("data-lg-ignore",""),document.head.append(this.#e),this.backdrop="Canvas",xi(()=>this.invalidate()),this.#v()}set backdrop(e){this.#e.style.color=e,this.invalidate()}add(e,t={},i=!1){let o=new xt(e,t,i);return this.#o.set(e,o),this.#y.observe(e),this.#t.addSurface(o.id,o.canvas),this.invalidate(),o}remove(e){this.#o.delete(e.host),this.#y.unobserve(e.host),this.#t.removeSurface(e.id),e.detach(),this.#o.size===0&&this.#i.reset(),this.invalidate()}surfaceOf(e){return this.#o.get(e)}animate(e){this.#r.add(e),this.wake()}drive(e){let t=this.#a.get(e)??0;return this.#a.set(e,t+1),this.#s.moving.add(e),t===0&&this.invalidate(),()=>{let i=this.#a.get(e)-1;this.#a.set(e,i),!(i>0)&&(this.#a.delete(e),this.#s.moving.delete(e),this.#s.forget(e),this.invalidate())}}drawn(){return this.invalidate(),new Promise(e=>this.#b.push(e))}invalidate(){this.#u=this.#c=!0,this.wake()}forceWalk(){this.#f="",this.#u=this.#c=!0,this.wake()}wake(){this.#g=performance.now()+Ho,this.#o.size>0&&document.visibilityState==="visible"&&this.#x.wake()}#v(){let e=()=>this.invalidate(),t=()=>this.wake(),i={capture:!0,passive:!0};addEventListener("scroll",t,i);let o=()=>{this.#_dpr=Math.min(2,window.devicePixelRatio||1),this.#s.forgetAll(),this.invalidate()};addEventListener("resize",o);let r=()=>{matchMedia(`(resolution: ${Math.min(2,window.devicePixelRatio||1)}dppx)`).addEventListener("change",()=>(r(),o()),{once:!0})};r();for(let s of["pointerdown","pointerup"])addEventListener(s,t,i);for(let s of["focusin","focusout","input","change","toggle"])addEventListener(s,e,i);for(let s of["transitionrun","animationstart","transitionend","transitioncancel","animationend"])addEventListener(s,()=>{this.#p=!0,t()},i);for(let s of["load","loadeddata","emptied"])document.addEventListener(s,e,i);document.addEventListener("visibilitychange",e),document.fonts.addEventListener("loadingdone",()=>{Oi(),this.#s.forgetAll(),this.invalidate()}),matchMedia("(prefers-color-scheme: dark)").addEventListener("change",e),new MutationObserver(s=>this.#w(s)).observe(document,{subtree:!0,childList:!0,attributes:!0,characterData:!0})}#w(e){let t=!1;for(let{target:i,type:o,attributeName:r,addedNodes:s,removedNodes:a}of e){if(o==="attributes"){let l=i;if(l.hasAttribute("data-lg-ignore")||r?.startsWith("data-lg-")||r==="style"&&this.#a.has(l))continue}else if(o==="childList"){let l=this.#o.get(i);l&&!l.canvas.isConnected&&l.attach();let h=c=>c instanceof Element&&c.hasAttribute("data-lg-ignore");if([...s,...a].every(h))continue}this.#s.forget(i),Si(i),t=!0}t&&(this.#p=!0,this.invalidate())}#S(){this.#p=!1;let e=this.#h.size,t=new Set;for(let i of document.getAnimations()){let{effect:o}=i;if(i.playState!=="running"||!(o instanceof KeyframeEffect))continue;let{target:r}=o;if(!r||o.pseudoElement||r.closest("[data-lg-ignore]"))continue;this.#p=!0;let s=o.getKeyframes().every(a=>Object.keys(a).every(l=>zo.test(l))&&!/rotate|skew|matrix|3d/.test(String(a.transform)));r.matches("svg *")||t.add(r),!s&&this.#E(r)&&(this.#u=!0)}for(let i of this.#h)t.has(i)||(this.#h.delete(i),this.#a.has(i)||this.#s.moving.delete(i),this.#s.forget(i),this.#u=!0);for(let i of t)this.#h.has(i)||(this.#h.add(i),this.#s.moving.add(i),this.#s.forget(i),this.#u=!0);e!==this.#h.size&&(this.#u=!0)}#M(e,t){let i=(o,r)=>t.x>=o&&t.y>=r&&t.x+t.width<=o+e.width&&t.y+t.height<=r+e.height;return i(e.x,e.y)||i(e.x+e.scrollX-scrollX,e.y+e.scrollY-scrollY)}#E(e){let t=e.getBoundingClientRect();return[...this.#o.values()].some(i=>{let{x:o,y:r,width:s,height:a,scaleX:l,scaleY:h}=i.place,c=100;return j(t,{x:o-c,y:r-c,width:s*l+2*c,height:a*h+2*c})})}#k(e,t){let _t0=performance.now();window.__lgStats&&(window.__lgStats.frames++);if(this.#o.size===0||document.visibilityState!=="visible")return!1;if(!this.#t.ready)return this.#r.size>0||!this.#t.lost;let _sx=scrollX,_sy=scrollY,_scCh=_sx!==this.#_scX||_sy!==this.#_scY;_scCh&&(this.#_scX=_sx,this.#_scY=_sy);let _anim=this.#r.size>0&&this.#f!==""&&!_scCh;!_anim&&this.#p&&this.#S();let i=this.#_dpr,o=e-this.#m>an;o&&(this.#m=e);let r=!0,s=[],a=new Map,l=new Map,h={x:-64,y:-64,width:innerWidth+128,height:innerHeight+128},c=this.#_c;c.length=0;for(let p of this.#o.values())c.push(p);for(let[p,g]of this.#t.measured())for(let w of c)w.id===p&&(w.luma=g);for(let p of c)p.place=sn(p.host),this.#c&&p.restyle();this.#c=!1;for(let p of this.#s.used)(!_anim||p.moving)&&p.measure();for(let p of c){p.settle(t)||(r=!1);let g=p.looks(i),w=p.position(g,i);if(!g||!w)continue;let{place:m}=p,y={id:p.id,x:m.x+w.x*m.scaleX,y:m.y+w.y*m.scaleY,scaleX:m.scaleX,scaleY:m.scaleY,width:w.width,height:w.height,originX:-w.x,originY:-w.y,recipe:g.recipe,dark:p.darkness>.5,shapes:g.shapes,melt:g.melt??0,soft:g.soft??0,meter:o&&p.adapts},b=Pe(y,i);if(!j(b,h))continue;s.push(y);let v=p.covered!==void 0&&!this.#M(p.covered,b);v&&(this.#u=!0);let _rx=Oo,_ry=160,x={id:p.id,region:{x:Math.max(-64,b.x-_rx),y:Math.max(-64,b.y-_ry),width:b.width+2*_rx,height:b.height+2*_ry},density:ji(g.recipe,i)};a.set(p.host,x),l.set(p.id,x)}let d="";for(let p=0;p<s.length;p++)d+=(p?",":"")+s[p].id;let _dCh=d!==this.#f,_canWalk=!_anim||_dCh||this.#l.length===0,u=!1;if(_canWalk)for(let p of this.#s.used)if(p.strayed){u=!0;break}if(_canWalk&&(this.#u||u||_dCh)){this.#u=!1,this.#f=d;for(let p of c){let g=l.get(p.id)?.region;p.covered=g&&{...g,scrollX:_sx,scrollY:_sy}}window.__lgStats&&(window.__lgStats.walks++);this.#R(a,l,i)}let _dl=this.#d.length*5;if(this.#_buf.length<_dl)this.#_buf=new Float32Array(Math.max(_dl,this.#_buf.length*2,64));let f=this.#_buf;for(let p=0;p<this.#d.length;p++){let _e=this.#d[p],_k=p*5;f[_k]=_e.x;f[_k+1]=_e.y;f[_k+2]=_e.scaleX;f[_k+3]=_e.scaleY;f[_k+4]=_e.opacity}for(let p of c)p.put();this.#i.send(),this.#t.draw(i,f,this.#l,s);for(let p of this.#b.splice(0))p();window.__lgStats&&(window.__lgStats.lastMs=performance.now()-_t0);return this.#r.size>0||this.#p||this.#i.restless||this.#t.measuring||!r||e<this.#g}#R(e,t,i){this.#s.begin();let o=new ht({root:document.documentElement,spaces:this.#s,glass:e,roles:this.roles,backdrop:getComputedStyle(this.#e).color}),r=o.run();this.#i.watch(o.live),this.#d=[];let s=new Map;this.#l=this.#n.layers(r,t,a=>{let l=s.get(a);return l===void 0&&(l=this.#d.push(a)-1,s.set(a,l)),l},i)}},Fo;function ne(){return Fo??=new Zt}function ln(n,{interactive:e,...t}={}){let i=ne(),o=i.add(n,t),r=e?Ye(i,n,s=>{o.glow=s}):void 0;return{get tone(){return o.tone},onTone:s=>o.onTone(s),update(s){o.options=s,i.invalidate()},remove(){r?.(),i.remove(o)}}}var hn=()=>ne().drawn(),cn=()=>ne().invalidate(),dn=n=>ne().animate(n),un=n=>{ne().backdrop=n};var fn={up:{size:[.27,.625],impulse:.032},down:{size:[.5,.7],impulse:.016}},_kn={up:{size:[.22,.68],impulse:.028},down:{size:[.26,.84],impulse:.012}},Io={size:[.22,.72],impulse:.024},Do={size:[.34,.82],impulse:.01},ei={knob:_kn,thumb:fn,lens:{up:Io,down:Do}},pn=[.24,.9],_setLensSpring=(up,down,g)=>{Io.size=up,Do.size=down,pn=g},mn=.06,oe=class{surface;size=new C(0,[.25,1]);glass=new C(0,[.25,1]);#t=new We;#e;#i;#n;#o=document.createElement("span");#r={x:0,y:0};#s=[0,0];#a=[0,0];#h=!1;#w=!1;#u=0;#c="";constructor(e,t){this.#i=e,this.#e=t,this.#o.setAttribute("data-lg-lens",""),t.control.append(this.#o),this.surface=e.add(this.#o,{},!0),this.surface.look=i=>this.#f(i.width,i.height),this.#n=e.drive(t.pill),t.material==="knob"?e.roles.set(t.pill,{except:this.surface.id}):t.material!=="lens"&&e.roles.set(t.pill,{content:this.surface.id})}get lifted(){return this.#h||this.glass.value>0}lift(){this.#h=!0,this.#u=0;let{size:e,impulse:t}=ei[this.#e.material].up;this.size.to(1,e,t),this.glass.to(1,e,t)}lower(){this.#h=!1}forceLower(){this.#h=!1,this.#u=mn;let{size:e,impulse:t}=ei[this.#e.material].down;(this.size.target!==0||this.size.value>.001)&&this.size.to(0,e,t),(this.glass.target!==0||this.glass.value>.001)&&this.glass.to(0,pn)}resetDrift(){this.#t.scaleX.jump(1),this.#t.scaleY.jump(1),this.#t.x.jump(0),this.#t.y.jump(0)}warm(){this.glass.value>0||(this.#w=!0,this.glass.jump(.004),this.#i.drawn().then(()=>{this.#w=!1,this.#h||this.glass.value>.01||this.glass.jump(0)}))}place(e,t,i){this.#r=e,this.#s=t,this.#a=i}step(e){if(this.#u+=e,!this.#h&&(this.size.target===1||this.glass.target===1)&&this.#u>=mn){let{size:o,impulse:r}=ei[this.#e.material].down;this.size.to(0,o,r),this.glass.to(0,pn)}let t=this.glass.value>0||this.glass.target>0,i=[this.size.step(e),this.glass.step(e,.002)].includes(!0);if(t){let[o,r]=this.size.target===1?this.#a:this.#s,s={x:this.#r.x+this.#t.x.value,y:this.#r.y+this.#t.y.value};this.#t.follow(s,o,r,this.#h,e)}else this.#h||this.#t.to([1,1,0,0],[.2,.85]);return this.#t.step(e)&&(i=!0),!i&&!this.#h&&this.size.target===0&&this.glass.target===0&&(this.#t.scaleX.jump(1),this.#t.scaleY.jump(1),this.#t.x.jump(0),this.#t.y.jump(0),this.size.jump(0),this.glass.jump(0)),this.#e.control.toggleAttribute("data-lg-lifted",this.glass.value>.15),this.#d(),i||this.size.target===1}#l(){let e=this.size.value,{scaleX:t,scaleY:i,x:o,y:r}=this.#t,s=z(this.#s[0],this.#a[0],e)*t.value,a=z(this.#s[1],this.#a[1],e)*i.value;return{x:this.#r.x+o.value*t.value-s/2,y:this.#r.y+r.value*i.value-a/2,width:s,height:a}}#d(){let{pill:e}=this.#e,[t,i]=this.#s,o=`${t}px ${i}px`;o!==this.#c&&(this.#c=o,e.style.width=`${t}px`,e.style.height=`${i}px`,this.#i.invalidate());let r=this.#l(),[s,a]=[r.width/(t||1),r.height/(i||1)],l=Math.abs(s-1)<.002&&Math.abs(a-1)<.002;e.style.transform=l?`translate3d(${r.x}px, ${r.y}px, 0)`:`translate3d(${r.x}px, ${r.y}px, 0) scale(${s}, ${a})`;let g=I(this.glass.value);e.style.opacity=String(1-g),this.#o.style.opacity=g>=.25?"":String(g/.25)}#f(e,t){let i=I(this.glass.value);if(i===0)return null;let{margin:o=20,material:r}=this.#e,s=this.#w?{x:0,y:0,width:e,height:t}:this.#l(),a=Math.min(s.width,s.height),l=ut(r,{side:a,dark:this.surface.darkness>.5,pixelRatio:Math.min(2,window.devicePixelRatio||1)});return{recipe:Se(Ui[r],l,i),box:{x:-o,y:-o,width:e+2*o,height:t+2*o},shapes:Float32Array.from(J(s,"capsule"))}}remove(){this.#n(),this.#i.roles.delete(this.#e.pill),this.#i.remove(this.surface),this.#o.remove()}};var gn=4,bn=16/62,$o=.16,wt=class{#t;#e;#i;#n=new fe;#o;#r=new C(0,[.3,.76]);#s;#a;#h=[];#u=[];#c=[];#l={width:0,height:0};#d=-1;#f=!1;#g=!1;#m=!1;#p="";constructor(e,t,i,o){this.#t=e,this.#s=t,this.#o=new he(i.control),this.#e=i,this.#i=new oe(e,{material:"lens",control:i.control,pill:i.pill}),e.roles.set(i.row,{except:this.#i.surface.id}),e.roles.set(i.tinted,{only:this.#i.surface.id,content:this.#i.surface.id}),this.#h.push(e.drive(i.control));let r=0,s=0,a=0;this.#a=ee(i.control,{down:(l,h)=>{a=this.#b(l.x),r=l.x-this.#y(a),s=l.x,this.#f=!0,this.#g=this.#m=!1,this.#i.lift(),this.#r.to(this.#y(a),[.28,.76]),this.#n.press(l,this.#l.width,this.#l.height,Le(h)),this.#v()},move:l=>{if(this.#n.move(l),Math.abs(l.x-s)>=gn&&(this.#g=!0),this.#g){let h=(this.#c[a]?.width??0)/2;this.#r.to(I(l.x-r,h,this.#l.width-h),[.14,.82]),a=this.#b(l.x)}this.#v()},up:(l,h)=>{this.#f=!1,this.#n.release();let c=h?this.#d:a,d=c===this.#d;h?(this.#m=!1,this.#i.forceLower()):Math.abs(this.#r.value-this.#r.target)<16?(this.#m=!1,this.#i.lower()):this.#m=!0,this.#d=c,this.#r.to(this.#y(c),[.3,.76]),!h&&(!d||!this.#g)&&o(c),this.#v()}})}#b(e){let t=({left:r,width:s})=>e>=r&&e<r+s,i=this.#c[this.#d];if(i&&t(i))return this.#d;let o=0;for(let r of this.#c.keys())Math.abs(this.#y(r)-e)<Math.abs(this.#y(o)-e)&&(o=r);return o}#y(e){let t=this.#c[e];return t?t.left+t.width/2:0}select(e){if(this.#f||e===this.#d)return;let t=this.#d<0;this.#d=e,this.#r.to(this.#y(e),[.3,.76]),t&&this.#r.jump(this.#r.target),this.#v()}layout(e,t){let{control:i}=this.#e;if(this.#l={width:i.offsetWidth,height:i.offsetHeight},this.#c=e.map(o=>({left:o.offsetLeft,width:o.offsetWidth})),t.some((o,r)=>o!==this.#u[r])){for(let o of this.#h.splice(1))o();for(let o of t)this.#h.push(this.#t.drive(o));this.#u=[...t]}this.#f||this.#d<0||(this.#r.jump(this.#y(this.#d)),this.#i.resetDrift(),this.#v())}#x=e=>{let t=[this.#r.step(e,.01),this.#n.step(e)].includes(!0);this.#m&&!this.#f&&(Math.abs(this.#r.value-this.#r.target)<16||!t)&&(this.#m=!1,this.#i.lower());let{width:i,height:o}=this.#l,s=[this.#c[Math.max(0,this.#d)]?.width??i,o-2*gn],a=[s[0]+bn*o,s[1]+bn*o];this.#i.place({x:this.#r.value,y:o/2},s,a);let l=this.#i.step(e),h=`scale(${1+$o*I(this.#i.size.value)})`;if(h!==this.#p){this.#p=h;for(let c of this.#u)c.style.transform=h}return this.#o.apply({scaleX:{value:1+(this.#n.scaleX.value-1)*.45},scaleY:{value:1+(this.#n.scaleY.value-1)*.45},x:{value:this.#n.x.value*.45},y:{value:this.#n.y.value*.45}}),this.#s(this.#n.light),l||t||this.#f};#v(){this.#t.animate(this.#x)}warm(){this.#i.warm()}remove(){this.#a();for(let e of this.#h)e();this.#t.roles.delete(this.#e.row),this.#t.roles.delete(this.#e.tinted),this.#i.remove()}};var[Go,yn]=[63,28],re={off:20.5,on:42.5,rest:[37,24],lifted:[61,41]},ti=8,xn=1,St=class{#t;#e;#i;#n;#o;#r;#s;#a=0;#h=1;#u=0;#c=0;#l=!1;#d=!1;#f;#g;constructor(e,t,i,o){this.#t=e,this.#e=t,this.#f=this.#g=i,this.#n=new C(i?re.on:re.off,[.26,.86]),this.#o=new C(i?1:0,[.28,.96]),this.#i=new oe(e,{material:"knob",control:t.control,pill:t.pill}),this.#s=e.drive(t.fill),this.#r=ee(t.control,{down:({x:r},s)=>{if(t.control.matches(":disabled"))return!1;this.#l=this.#d=!0,this.#u=r,this.#h=Ne(s),this.#g=this.#f,this.#c=this.#a=0,this.#i.lift(),this.#x()},move:({x:r})=>{this.#a=(r-this.#u)/this.#p*(this.#m?-1:1);Math.abs(this.#a)>5&&(this.#d=!1);let s=(this.#g?re.on:re.off)+this.#a,a=(re.off+re.on)/2;if(!this.#f&&s>=a+2)this.#b(!0);else if(this.#f&&s<=a-2)this.#b(!1)},up:(r,s)=>{this.#l=!1,s?this.#b(this.#g):this.#d&&this.#b(!this.#f),this.#i.lower(),this.#f!==this.#g&&o(this.#f),this.#x()}}),this.#y(0)}get#m(){return Ue(this.#e.control)}get#p(){return this.#e.control.offsetHeight/yn||1}set(e){e===this.#f||this.#l||(this.#b(e),this.#x())}#b(e){e!==this.#f&&(this.#f=e,this.#o.velocity=0,this.#o.to(e?1:0,[.28,.96]))}#y=e=>{let i=(c=>c?re.on:re.off)(this.#l?this.#g:this.#f)+(this.#l?this.#a:0),o=I(i,re.off,re.on);this.#n.to(o+Ie(i-o,this.#h));let r=[this.#n.step(e,.01),this.#o.step(e,.005)].includes(!0),s=this.#p,a=this.#m?-1:1,l=Go*s/2,h=([c,d])=>[c*s,d*s];return this.#i.place({x:l+(this.#n.value*s-l)*a,y:yn/2*s},h(re.rest),h(re.lifted)),this.#e.fill.style.transform="none",this.#e.fill.style.opacity=String(I(this.#o.value,0,1)),this.#i.step(e)||r};#x(){this.#t.animate(this.#y)}layout(){this.#x()}warm(){this.#i.warm()}remove(){this.#r(),this.#s(),this.#i.remove()}};var vn=[24,16],Xo=4,Mt=class{#t;#e;#i;#n=new C(0,[.4,.85]);#o=new C(0,[.25,1]);#r;#s=[];#a=0;#h=2;#u=!1;#c=-1;#l;constructor(e,t,i){this.#t=e,this.#e=t,this.#i=new oe(e,{material:"lens",control:t.control,pill:t.pill});let o=0,r=-1,s=!1,a=l=>{for(let[h,{element:c}]of this.#s.entries())c.toggleAttribute("data-pressed",h===l)};this.#r=ee(t.control,{down:({x:l})=>{if(r=this.#d(l),this.#s[r]?.element.matches(":disabled"))return!1;o=l,r===this.#c?(this.#l=r,s=!1,this.#i.lift(),this.#b()):a(r)},move:({x:l,y:h},c)=>{if(this.#l===void 0){r=Math.max(-l,l-t.control.offsetWidth,-h,h-this.#a)>70?-1:this.#d(l),a(r);return}Math.abs(l-o)>=Xo&&(s=!0),this.#l=this.#d(this.#f(this.#c)+l-o);let d=this.#f(this.#l),u=this.#f(this.#c)+l-o,f=this.#l===0?d:-1/0,p=this.#l===this.#s.length-1?d:1/0,g=Math.min(p,Math.max(f,u));this.#n.to(g+Ie(u-g,Ne(c)),[.2,.85]),this.#o.to(this.#g(this.#l)),this.#b()},up:(l,h)=>{let c=this.#l!==void 0,d=h?this.#c:this.#l??r;if(this.#l=void 0,a(-1),d<0)return;let u=d!==this.#c;!c&&u&&this.#i.lift(),this.select(d),this.#i.lower(),(u||!(h||s))&&i(d)}})}#d(e){let t=this.#s.length-1,i=this.#s.findIndex(({left:o,width:r})=>e<o+r);return i<0?t:i}#f(e){let t=this.#s[e];return t?t.left+t.width/2:0}#g(e){return Math.max(0,(this.#s[e]?.width??0)-2*this.#h)}select(e){let t=this.#c<0;e===this.#c&&!this.#i.lifted&&this.#n.target===this.#f(e)||(this.#c=e,this.#l===void 0&&(this.#n.to(this.#f(e),[.4,.85]),this.#o.to(this.#g(e)),t&&(this.#n.jump(this.#n.target),this.#o.jump(this.#o.target)),this.#b()))}layout(e){let{control:t}=this.#e;this.#a=t.offsetHeight,this.#u=t.dataset.lgSegmented==="glass",this.#h=this.#a/(this.#u?12:16),this.#m(),this.#s=e.map(i=>({element:i,left:i.offsetLeft,width:i.offsetWidth}));for(let i of e)this.#t.roles.set(i,{content:this.#i.surface.id});this.#l!==void 0||this.#c<0||(this.#n.jump(this.#f(this.#c)),this.#o.jump(this.#g(this.#c)),this.#b())}#m(){for(let{element:e}of this.#s)this.#t.roles.delete(e)}#p=e=>{let t=[this.#n.step(e,.01),this.#o.step(e,.01)].includes(!0),i=this.#o.value,o=this.#a-2*this.#h,r=this.#a/(this.#u?48:32);return this.#i.place({x:this.#n.value,y:this.#a/2},[i,o],[i+vn[0]*r,o+vn[1]*r]),this.#i.step(e)||t};#b(){this.#t.animate(this.#p)}warm(){this.#i.warm()}remove(){this.#r(),this.#m(),this.#i.remove()}};function ii({box:n,radius:e},t){let i=Math.min(n.width,n.height)/2,o=Math.min(1,e/(i||1))*t,r=i-Math.sqrt(Math.max(0,i*i-1.57*o*o));return{box:{x:n.x+r,y:n.y+r,width:n.width-2*r,height:n.height-2*r},radius:Math.max(0,e-r)}}function Fe(n,{box:e,radius:t},i,o){let{offsetWidth:r,offsetHeight:s,style:a}=n,l=(e.x-i.x)/o,h=(e.y-i.y)/o,c=r-l-e.width/o,d=s-h-e.height/o;a.clipPath=`inset(${h}px ${c}px ${d}px ${l}px round ${t/o}px)`}var Wo=new WeakMap;function wn(n,e){let t=e.closest("[data-lg-surface]"),i=t?n.surfaceOf(t):void 0;if(i&&t!==e){let o=Wo.get(i)?.().find(({elements:r,bar:s})=>r.some(a=>a===e||s&&a.contains(e)));if(o)return{faces:o.elements,pad:o.pad??0,surface:i}}return{faces:[e],pad:0,surface:t===e?i:void 0}}function Et(n){let e=n.map(o=>o.getBoundingClientRect()),t=Math.min(...e.map(o=>o.left)),i=Math.min(...e.map(o=>o.top));return{x:t,y:i,width:Math.max(...e.map(o=>o.right))-t,height:Math.max(...e.map(o=>o.bottom))-i}}function kt({faces:n,pad:e}){let{x:t,y:i,width:o,height:r}=Et(n);return{x:t-e,y:i-e,width:o+2*e,height:r+2*e}}var{max:U,min:Z}=Math,_=[.35,.75],ke=[.49,.8],_o=()=>null,W=({x:n,y:e,width:t,height:i})=>({x:n+t/2,y:e+i/2}),Rt=class{x=new C(0,_);y=new C(0,_);width=new C(0,_);height=new C(0,_);scale=new C(0,_);radius=new C(0,_);kick=new C(0,_);to(e,t){for(let i of["x","y","width","height","scale","radius"])this[i].to(e[i],t)}jump(e){for(let t of["x","y","width","height","scale","radius"])this[t].jump(e[t])}step(e){let{x:t,y:i,width:o,height:r,radius:s,kick:a,scale:l}=this,h=[t,i,o,r,s,a].map(c=>c.step(e,.1));return[l.step(e,.001),...h].includes(!0)}get box(){let e=U(0,this.scale.value),t=U(0,this.width.value)*e,i=U(0,this.height.value)*e;return{x:this.x.value-t/2,y:this.y.value+e*this.kick.value-i/2,width:t,height:i}}get corner(){let e=Z(this.width.value,this.height.value)/2;return I(this.radius.value,0,e)*this.scale.value}},Tt=class{#t;#e;#i=new Rt;#n=new Rt;#o=new C(0,_);#r=new C(1,_);#s=new C(0,[.07,1]);#a=new C(0,[.21,1]);#h=new C(1,[.21,1]);#u=new C(0,[.35,.85]);#c;#l;#d;#f;#g;#m=0;#p=[];#b=!1;#y;constructor(e,t,i){this.#t=e,this.#e=t,this.#l=i,this.#x();let{faces:o}=t.source;this.#c=o.map(r=>e.drive(r));for(let r of o)e.roles.set(r,{only:t.surface.id,front:!0});this.#i.jump(this.#v()),this.#n.jump(this.#w())}#x(){let{source:e}=this.#e,{faces:t}=e,i=t.map(({style:o})=>o.transform);for(let{style:o}of t)o.transform="";this.#f=t.map(vt),this.#g=Et(t),this.#d=kt(e);for(let[o,{style:r}]of t.entries())r.transform=i[o]}#v(){let{width:e,height:t}=this.#l,i=Z(this.#d.width,this.#d.height)*.5/U(e,t);return{...W(this.#d),width:e,height:e,scale:i,radius:e/2}}#w(){let{width:e,height:t}=this.#d;return{...W(this.#d),width:e,height:t,scale:1,radius:Z(e,t)/2}}open(){this.#S(!0,_);let{height:e}=this.#l,t=_,i={...W(this.#l),width:this.#l.width,height:e,scale:1};this.#i.to({...i,radius:this.#l.width},t);let o=Z(this.#d.width,this.#d.height),r=W(this.#d),s=W(this.#l);this.#n.to({x:z(r.x,s.x,.25),y:z(r.y,s.y,.25),width:o,height:o,scale:.25,radius:o/2},t),this.#n.width.to(o,[.21,1]),this.#n.height.to(o,[.21,1]),this.#k(this.#i,1,t),this.#p.push({at:.07,run:()=>this.#i.radius.to(this.#e.radius,t)},{at:.084,run:()=>this.#M()},{at:.21,run:()=>this.#s.to(0,[.42,1])})}close(e,t){let{source:i,list:o}=this.#e;this.#y=e,this.#l=t,i.faces[0].isConnected&&this.#x(),this.#o.value=Z(this.#o.value,Number(o.style.opacity||1)),this.#S(!1,ke),this.#i.to(this.#v(),ke),this.#n.to(this.#w(),ke),this.#k(this.#i,1,ke),this.#n.kick.to(-this.#E()/2,ke),this.#p.push({at:.07,run:()=>this.#M()},{at:.07,run:()=>this.#s.to(0,[.42,1])},{at:.105,run:()=>this.#n.kick.to(0,ke)})}#S(e,t){this.#b=e,this.#e.surface.look=this.#B,this.#m=0,this.#p=[],this.#o.to(e?1:0,ae()?[.2,1]:t),this.#r.to(e?0:1,t),this.#u.to(e?0:1),this.#s.to(20*I(this.#l.height/64),[.07,1]),this.#a.to(4,[.21,1]),this.#h.to(z(1.65,1.2,I((this.#l.height-215)/305)),[.21,1]),this.#t.animate(this.#R)}#M(){this.#a.to(0,[.315,.8]),this.#h.to(1,[.315,.8])}#E(){return(W(this.#l).y>=W(this.#d).y?80:-80)*I((this.#l.height-60)/140,.5,1)}#k(e,t,i){e.kick.to(this.#E()*t,[.14,1]),this.#p.push({at:.07,run:()=>e.kick.to(0,i)})}#R=e=>{let{surface:t}=this.#e,i=[this.#i.step(e),this.#n.step(e),this.#o.step(e),this.#r.step(e),this.#s.step(e,.05),this.#a.step(e,.02),this.#h.step(e),this.#u.step(e)].includes(!0);for(this.#m+=e;this.#p[0]&&this.#p[0].at<=this.#m;)this.#p.shift().run();if(this.#p.length>0&&(i=!0),i){let{surface:o,faces:r}=this.#e.source;for(let s of r)o?.away.add(s);return this.#A(),!0}return this.#b?(this.#e.list.style.cssText="",!1):(t.look=_o,this.#L(),!1)};resize(e){this.#l=e,!(this.#p.length>0)&&(this.#i.jump({...W(e),width:e.width,height:e.height,scale:1,radius:this.#e.radius}),this.#t.invalidate())}#A(){let{list:e,source:t}=this.#e,i=String(I(this.#r.value));if(ae()){e.style.opacity=String(I(this.#o.value));for(let{style:b}of t.faces)b.opacity=i;return}let o=this.#i.box,r=U(.001,this.#i.scale.value),s=this.#h.value,a=W(o),l=r*s,h=a.x-this.#l.width*l/2-this.#l.x,c=a.y-o.height*s/2-this.#l.y;e.style.transformOrigin="0 0",e.style.transform=`translate(${h}px, ${c}px) scale(${l})`;let d={...o,x:o.x-this.#l.x,y:o.y-this.#l.y},u=ii({box:d,radius:this.#i.corner},this.#s.value);Fe(e,u,{x:h,y:c},l),e.style.opacity=String(I(this.#o.value));let f=this.#a.value+4*U(0,1-this.#o.value);e.style.filter=f>.05?`blur(${f/l}px)`:"";let p=ii({box:this.#n.box,radius:this.#n.corner},this.#s.value),g=W(this.#n.box),w=W(this.#d),m=this.#T,y=4*U(0,1-this.#r.value)/m;for(let[b,v]of t.faces.entries()){let k=this.#f[b],x={x:g.x+(k.x-w.x)*m,y:g.y+(k.y-w.y)*m},M=x.x-k.x+k.width*(m-1)/2,R=x.y-k.y+k.height*(m-1)/2;v.style.transform=`translate(${M}px, ${R}px) scale(${m})`,v.style.opacity=i,v.style.filter=y>.05?`blur(${y}px)`:"",Fe(v,p,x,m*k.width/v.offsetWidth)}}get#T(){return U(.001,this.#n.scale.value)}#B=(e,t)=>{let{x:i,y:o,width:r,height:s}=this.#l,a=Z(r,s),l=t.recipe(a,Math.min(2,window.devicePixelRatio||1)),h=Me(l)+24,c=v=>({...v,x:v.x-i,y:v.y-o}),d=c(this.#d),u=Z(0,d.x)-h,f=Z(0,d.y)-h,p={x:u,y:f,width:U(e.width,d.x+d.width)+h-u,height:U(e.height,d.y+d.height)+h-f};if(ae()){let v=l.slice();v[T.opacity]=I(this.#o.value);let k=J({x:0,y:0,width:r,height:s},this.#e.radius);return{box:p,recipe:v,shapes:Float32Array.from(k)}}let{surface:g,faces:w}=this.#e.source,m=(g??t).recipe(Z(this.#d.width,this.#d.height),Math.min(2,window.devicePixelRatio||1)),y=J(c(this.#i.box),this.#i.corner);if(g){let v=Et(w),k=this.#n.box,x=v.width/(this.#g.width*this.#T),M=W(v),[R,O]=[k.width*x,k.height*x],H={x:M.x-R/2,y:M.y-O/2,width:R,height:O};y.push(...J(c(H),this.#n.corner*x))}let b=Se(l,m,I(this.#u.value)).slice();return g||(b[T.opacity]=I(this.#o.value*4)),{box:p,recipe:b,shapes:Float32Array.from(y),soft:this.#s.value}};#L(){let{faces:e,surface:t}=this.#e.source;for(let i of e){for(let o of["transform","opacity","filter","clipPath"])i.style[o]="";this.#t.roles.delete(i),t?.away.delete(i)}for(let i of this.#c)i();this.#y?.()}remove(){this.#y=void 0,this.#p=[],this.#L()}};var ni=class{engine;surface;list;box;#t=!1;#e;constructor(e,t,i,o){this.engine=e,this.surface=t,this.list=i,this.box=o,t.look=this.#i}#i=()=>{let{width:e,height:t}=this.box,{box:i,radius:o,opacity:r}=this.shown(),s=this.surface.recipe(Math.min(e,t),Math.min(2,window.devicePixelRatio||1)).slice();s[T.opacity]=I(r);let a=Me(s)+16;return{recipe:s,shapes:Float32Array.from(J(i,o)),box:{x:-a,y:-a,width:e+2*a,height:t+2*a}}};cut(e,t){Fe(this.list,this.shown(),e,t)}step=e=>{if(this.surface.look!==this.#i)return!1;let t=this.move(e);return t?this.place():this.#t?this.#e?.():this.list.style.cssText="",t};resize(e){this.box=e,this.engine.invalidate()}open(){this.#t=!1,this.enter(),this.engine.animate(this.step)}close(e){this.#e=e,this.#t=!0,this.leave(),this.engine.animate(this.step)}},Lt=class extends ni{#t=new C(0,[.32,.8]);#e;#i;constructor(e,t,i,o,r,s){super(e,t,i,o),this.#e={x:r.x-o.x,y:r.y-o.y},this.#i=s}shown(){let e=this.#t.value,t=z(.2,1,e),{width:i,height:o}=this.box,r=z(Math.min(o,110),o,e),s=this.#e.y>o/2;return{box:{x:this.#e.x*(1-t),y:s?this.#e.y-r*t*(this.#e.y/o):this.#e.y*(1-t),width:i*t,height:r*t},radius:this.#i*t,opacity:e}}move(e){return this.#t.step(e)}place(){let{box:e,opacity:t}=this.shown(),i=e.width/this.box.width,{style:o}=this.list;o.transformOrigin="0 0",o.transform=`translate(${e.x}px, ${e.y}px) scale(${i})`,this.cut(e,i),o.opacity=String(I(t))}enter(){this.#t.to(1)}leave(){this.#t.to(0,[.35,.85])}};var Sn=8,No=n=>Number.parseFloat(getComputedStyle(n).borderRadius),Re=(n,e,t)=>Math.max(Sn,Math.min(n,t-Sn-e));function oi(n,e,t){let i={x:e,y:t,width:n.offsetWidth,height:n.offsetHeight};return n.style.left=`${e}px`,n.style.top=`${t}px`,i}var At=class{#t;#e;#i;#n;#o;#r;#s;side=.5;#a=!1;constructor(e,t,i){this.#t=e,this.#e=t,this.#n=i,this.#o=[e.drive(t.host),e.drive(t.list)]}open(e){if(this.#a=!0,this.#r&&e===this.#i){this.#r.open();return}this.#i=e;let{host:t,surface:i,list:o}=this.#e,r=No(t);if(this.#r?.remove(),e instanceof HTMLElement){let s=wn(this.#t,e),a=this.#u(e,s);this.#r=new Tt(this.#t,{surface:i,list:o,source:s,radius:r},a),this.#r.open()}else{let s=this.#h(e);this.#s=new Lt(this.#t,i,o,s,e,r),this.#s.open()}}#h({x:e,y:t}){let{host:i}=this.#e,{offsetWidth:o,offsetHeight:r}=i;return this.side=0,oi(i,Re(e+2,o,innerWidth),Re(t,r,innerHeight))}#u(e,t){let{host:i}=this.#e,{offsetWidth:o,offsetHeight:r}=i,s=vt(e),a=kt(t),l=a.x+a.width/2,h=Ue(e),c=l-innerWidth/2,d=Math.max(innerWidth*.05,2);this.side=this.#n==="center"?.5:this.#n==="auto"?c>d?1:c<-d?0:.5:this.#n==="end"===h?0:1;let u=(w,m)=>w.x+(w.width-o)*m,f=u(a,this.side);if(a.width>o&&t.faces[0]!==e){let w=u(s,this.#n==="auto"?.5:this.side);f=Math.max(a.x,Math.min(w,a.x+a.width-o))}let g=a.y+a.height/2<=innerHeight/2?a.y:a.y+a.height-r;return oi(i,Re(f,o,innerWidth),Re(g,r,innerHeight))}fit(){if(!this.#a)return;let{host:e}=this.#e,{offsetLeft:t,offsetTop:i,offsetWidth:o,offsetHeight:r}=e,s=oi(e,Re(t,o,innerWidth),Re(i,r,innerHeight));this.#r?.resize(s),this.#s?.resize(s)}close(e){this.#a=!1;let{offsetLeft:t,offsetTop:i,offsetWidth:o,offsetHeight:r}=this.#e.host;this.#r?.close(e,{x:t,y:i,width:o,height:r}),this.#s?.close(e)}remove(){this.#r?.remove();for(let e of this.#o)e()}};var Uo={clearRecipeCache:()=>ct.clear(),forceRefresh:()=>ne().forceWalk(),setLensSpring:(u,d,g)=>_setLensSpring(u,d,g),glass:ln,glassDrawn:hn,refreshGlass:cn,animateGlass:dn,setGlassBackdrop:un,theEngine:ne,TabsMotion:wt,SwitchMotion:St,SegmentedMotion:Mt,MenuPresence:At,pressable:Ye,Bender:he};window.LiquidGlassHQ=Uo;})();
