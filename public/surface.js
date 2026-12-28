// Makes plain materials look like real surfaces: natural colour variation, fine relief,
// uneven shine, darker creases inside the pot, and gravy that clings to food at the waterline.
import * as T from './lib/three.min.js';
// One block of random values, looked up by every surface. Far cheaper than calculating it per pixel.
const cells = new Uint16Array(64 ** 3); for (let i = 0, a = 7; i < cells.length; i++) { a = Math.imul(a ^ a >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; cells[i] = T.DataUtils.toHalfFloat(((a ^ a >>> 13) >>> 0) / 4294967296); }
const noise = new T.Data3DTexture(cells, 64, 64, 64); Object.assign(noise, { format: T.RedFormat, type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, wrapR: T.RepeatWrapping, unpackAlignment: 1, needsUpdate: true });
export const pot = { uNoise: { value: noise }, uLevel: { value: -9 }, uGravy: { value: null }, uCoat: { value: 0 }, uTime: { value: 0 }, uBoil: { value: 0 }, uFire: { value: 0 } };

const NOISE = `
uniform highp sampler3D uNoise;
float vn(vec3 p){vec3 i=floor(p),f=fract(p);return texture(uNoise,(i+f*f*(3.-2.*f)+.5)/64.).r;}
float fbm(vec3 p){return vn(p)*.55+vn(p*2.13+7.1)*.29+vn(p*4.31+3.7)*.16;}
vec3 relief(vec3 N,vec3 V,float h,float k){vec3 a=dFdx(V),b=dFdy(V);vec3 r1=cross(b,N),r2=cross(N,a);float d=dot(a,r1);d*=(float(gl_FrontFacing)*2.-1.);
 vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2)*k;return normalize(abs(d)*N-g);}`;

// scale: size of the pattern; tint: colour variation; bump: relief; shine: roughness variation
export function real(mat, { scale = 4, stretch = [1, 1, 1], tint = 0.25, bump = 0.02, shine = 0.3, food = false, crease = false, extra = '' } = {}) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, pot, mat.userData.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;varying vec3 vPot;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vObj=position;vec4 pw=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          vObj+=vec3(float(gl_InstanceID)*3.17);pw=instanceMatrix*pw;
        #endif
        vPot=(modelMatrix*pw).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vObj;varying vec3 vPot;uniform float uLevel,uCoat,uTime,uBoil,uFire;uniform vec3 uGravy;${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 sp=vObj*vec3(${stretch.map((v) => (v * scale).toFixed(3)).join(',')});float n1=fbm(sp),n2=fbm(sp*3.7+11.);float wet=0.;
        diffuseColor.rgb*=1.+${tint.toFixed(3)}*((n1-.5)*2.2+(n2-.5));
        ${food ? 'wet=smoothstep(.07,-.02,vPot.y-uLevel+(n1-.5)*.12);float cl=clamp(wet*.8+uCoat*smoothstep(.3,.72,n1*.6+n2*.4),0.,.94);diffuseColor.rgb=mix(diffuseColor.rgb,uGravy*(.72+n1*.5),cl*step(-5.,uLevel));' : ''}
        ${extra}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+${shine.toFixed(3)}*(n2-.5)*2.-wet*.2,.06,1.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal=relief(normal,-vViewPosition,(n1+n2*.45),${bump.toFixed(4)});`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        ${food || crease ? `float dp=clamp((1.42-vPot.y)/1.3,0.,1.),rr=length(vPot.xz);float ao=mix(1.,${crease ? '.3' : '.45'},dp*dp*.6+dp*.4);
        ${food ? 'ao*=mix(.45,1.,smoothstep(-.02,.2,vPot.y-max(uLevel,.13)));' : ''}
        reflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=ao;` : ''}`);
  };
  mat.customProgramCacheKey = () => JSON.stringify([scale, stretch, tint, bump, shine, food, crease, extra]);
  return mat;
}
export { NOISE };
