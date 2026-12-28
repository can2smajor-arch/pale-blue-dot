// 국제우주정거장 3D — NASA 3D Resources의 ISS 모형(공개)을 three.js로 그려
// view.js 덧그림 캔버스에 붙여 넣어요. 실패하면 view.js가 예전 2D 그림을 그려요.
import * as THREE from "./lib/three.module.min.js";
import { GLTFLoader } from "./lib/GLTFLoader.js";
import { DRACOLoader } from "./lib/DRACOLoader.js";

const cv = document.createElement("canvas");
let R = null, scene, cam, group, sunL, earthL, amb, ready = false, failed = false, loading = false;

const MAT = {
  // 태양 전지판: 정면은 짙은 남색, 햇빛을 받으면 구릿빛으로 번쩍여요
  panel: new THREE.MeshStandardMaterial({ color: 0x3a2c1c, metalness: 0.85, roughness: 0.28, side: THREE.DoubleSide, emissive: 0x0a0f22, emissiveIntensity: 0.6 }),
  // 사람이 사는 방(모듈): 흰 단열재
  hull: new THREE.MeshStandardMaterial({ color: 0xe9ecef, metalness: 0.15, roughness: 0.65 }),
  // 뼈대·방열판: 은회색 금속
  truss: new THREE.MeshStandardMaterial({ color: 0xb9bec6, metalness: 0.55, roughness: 0.45 }),
  radiator: new THREE.MeshStandardMaterial({ color: 0xf4f6f8, metalness: 0.05, roughness: 0.8, side: THREE.DoubleSide }),
  gold: new THREE.MeshStandardMaterial({ color: 0xc99a3a, metalness: 0.9, roughness: 0.3 })
};
function pick(name){
  if (/lambert7/.test(name)) return MAT.panel;
  if (/blinn1SG|blinn3SG|blinn5SG|blinn4SG/.test(name)) return MAT.hull;
  if (/lambert3SG|lambert4SG/.test(name)) return MAT.radiator;
  if (/soyuz|blinn7|blinn6/.test(name)) return MAT.gold;
  return MAT.truss;
}

function init(){
  if (R || failed) return;
  try {
    R = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: false });
  } catch (e) { failed = true; return; }
  R.setClearColor(0x000000, 0);
  R.outputColorSpace = THREE.SRGBColorSpace;
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.25;
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(28, 1, 1, 2000);
  sunL = new THREE.DirectionalLight(0xfff3e2, 3.4); scene.add(sunL);
  earthL = new THREE.DirectionalLight(0x7fb2ff, 1.0); scene.add(earthL);       // 지구에서 올라오는 푸른 반사광
  amb = new THREE.AmbientLight(0x56627a, 0.45); scene.add(amb);
  group = new THREE.Group(); scene.add(group);
  loading = true;
  const dl = new DRACOLoader(); dl.setDecoderPath("lib/draco/"); dl.setDecoderConfig({ type: "wasm" });
  new GLTFLoader().setDRACOLoader(dl).load("models/iss.glb", g => {
    const root = g.scene;
    // 모형 위쪽에 따로 떨어져 있는 작은 조각들은 뺌
    const drop = [];
    root.traverse(o => { if (o.isMesh){ o.geometry.computeBoundingBox(); if (o.geometry.boundingBox.min.y > 30) drop.push(o); else o.material = pick(o.material.name || ""); } });
    drop.forEach(o => o.parent.remove(o));
    const box = new THREE.Box3().setFromObject(root), ctr = box.getCenter(new THREE.Vector3());
    root.position.sub(ctr);
    const span = box.max.z - box.min.z;                 // 뼈대(트러스) 길이 쪽
    root.scale.setScalar(1 / span); root.position.multiplyScalar(1 / span);
    root.rotation.y = Math.PI / 2;                       // 뼈대가 화면 가로로
    group.add(root); ready = true; loading = false;
  }, undefined, e => { console.error("ISS3D", e && (e.message || e)); failed = true; loading = false; });
}

// W,H: 화면 크기(css px) · t: 초 · sun/earth: 카메라 좌표계 방향(x 오른쪽, y 위, z 뒤쪽) · light: 0~1 (지구 그림자 속이면 작아짐)
function render(W, H, t, sun, earth, light){
  init();
  if (!ready) return null;
  const d = Math.min(devicePixelRatio || 1, window.PBD_LOW ? 1.1 : 1.6), w = Math.round(W * d), h = Math.round(H * d);
  if (cv.width !== w || cv.height !== h){ R.setSize(w, h, false); }
  cam.aspect = W / H; cam.updateProjectionMatrix();
  // 화면 위쪽 1/4 지점에, 화면 너비의 약 88%로
  const dist = 3, visH = 2 * dist * Math.tan(cam.fov * Math.PI / 360), visW = visH * cam.aspect;
  const size = Math.min(visW * 0.88, visH * 0.62);
  group.scale.setScalar(size);
  group.position.set(Math.sin(t * 0.13) * visW * 0.012, visH * (0.5 - 0.25) + Math.sin(t * 0.19) * visH * 0.006, -dist);
  group.rotation.set(0.30 + Math.sin(t * 0.07) * 0.03, -0.42 + t * 0.012, -0.20 + Math.sin(t * 0.05) * 0.02);
  sunL.position.set(sun[0], sun[1], sun[2]).multiplyScalar(10);
  sunL.intensity = 3.4 * light;
  earthL.position.set(earth[0], earth[1], earth[2]).multiplyScalar(10);
  earthL.intensity = 0.5 + 0.7 * light;
  R.render(scene, cam);
  return cv;
}

// 우주정거장 장을 떠나면 그래픽 메모리를 돌려줌 (휴대폰에서 다른 장면 화면이 끊기지 않게)
function release(){ if (!R || loading) return; try { R.dispose(); R.forceContextLoss(); } catch (e) {} R = null; ready = false; }
window.ISS3D = { render, release, get ready(){ return ready; }, get failed(){ return failed; }, warm(){ init(); } };
