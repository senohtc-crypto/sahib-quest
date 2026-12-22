
function initSahib() {
  "use strict";
  var errBox = document.getElementById("err");
  function showErr(msg) { errBox.style.display = "block"; errBox.textContent = String(msg); }
  window.addEventListener("error", function (e) { showErr(e.message || e.error); });
  window.addEventListener("unhandledrejection", function (e) { showErr(e.reason); });

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var container = document.getElementById("scene");
  var bubble = document.getElementById("bubble");
  var toast = document.getElementById("toast");
  var toastTimer = null;
  function say(text) {
    bubble.classList.add("swap");
    setTimeout(function () { bubble.textContent = text; bubble.classList.remove("swap"); }, 180);
  }
  function showToast(text, ms) {
    toast.textContent = text; toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove("show"); }, ms || 5600);
  }

  /* ---------- renderer / scene / camera ---------- */
  /* alpha:true + a transparent clear is what lets the Quest passthrough
     show the real room behind the girls in immersive-ar */
  var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 1);
  var gpuName = "";
  try {
    var glCtx = renderer.getContext();
    var dbgInfo = glCtx.getExtension("WEBGL_debug_renderer_info");
    if (dbgInfo) gpuName = String(glCtx.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL) || "");
  } catch (e) { /* keep full quality */ }
  var softwareGL = /swiftshader|llvmpipe|software/i.test(gpuName);
  renderer.setPixelRatio(softwareGL ? 0.85 : Math.min(window.devicePixelRatio || 1, 1.5));
  /* slightly under native XR resolution + max foveation: a stable frame
     rate matters far more for comfort than the last few pixels */
  if (renderer.xr.setFramebufferScaleFactor) renderer.xr.setFramebufferScaleFactor(0.92);
  if (renderer.xr.setFoveation) renderer.xr.setFoveation(1);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.xr.enabled = true;
  renderer.localClippingEnabled = true;   /* villa dollhouse front, below */
  container.appendChild(renderer.domElement);

  var scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xcfeaf5, 30, 95);

  /* ---------- real 360 place mode (Mohamed, 19 Dec 2026) ----------
     The place itself only, like a Quest Home environment: a full
     equirectangular photo sphere (Poly Haven, CC0) and the characters
     added inside it. No villa, office, tent, furniture or decoration
     is drawn in this mode; the only floor is an invisible shadow
     catcher that grounds the characters' feet. Fish Hoek is the
     default; ?place=secluded|mondello switches the photo and the
     on-screen button cycles it. ?env=villa restores the old merged
     tent/villa scene untouched. */
  var urlParams = new URLSearchParams(window.location.search);
  var real360Mode = urlParams.get("env") !== "villa";
  var REAL360_PLACES = [
    { key: "secluded", label: "Secluded Beach", file: "real360-secluded.jpg", data: "REAL360_SECLUDED_JPG_B64", yaw: Math.PI / 2,
      light: { sun: 0xfff1d6, sunInt: 3.1, sunPos: [9, 15, 6], hemiSky: 0xbfe6ff, hemiGround: 0xf2ddba, hemiInt: 0.72,
        fill: 0xcfeaff, fillInt: 0.38, rim: 0x8fe3ef, rimInt: 0.9, exposure: 1.08, shadow: 0.24 } },
    { key: "mondello", label: "Mondello", file: "real360-mondello.jpg", data: "REAL360_MONDELLO_JPG_B64", yaw: Math.PI,
      light: { sun: 0xfff6e0, sunInt: 3.45, sunPos: [12, 17, 3], hemiSky: 0xc4ecff, hemiGround: 0xf7e3bc, hemiInt: 0.78,
        fill: 0xd8f2ff, fillInt: 0.32, rim: 0x9fe8f2, rimInt: 0.75, exposure: 1.05, shadow: 0.28 } },
    { key: "fishhoek", label: "Fish Hoek", file: "real360-fishhoek.jpg", data: "REAL360_FISHHOEK_JPG_B64", yaw: Math.PI / 2,
      light: { sun: 0xdfe9f2, sunInt: 1.35, sunPos: [-8, 9, 7], hemiSky: 0xc9d8e4, hemiGround: 0xb8b4a8, hemiInt: 0.95,
        fill: 0xdde8f0, fillInt: 0.5, rim: 0xaec6d8, rimInt: 0.45, exposure: 1.0, shadow: 0.13 } }
  ];
  var real360Idx = 2; /* Fish Hoek default (Mohamed, 19 Dec 2026) */
  REAL360_PLACES.forEach(function (pl, i) {
    if (pl.key === urlParams.get("place")) real360Idx = i;
  });
  var real360Group = new THREE.Group();
  real360Group.visible = real360Mode;
  scene.add(real360Group);
  var real360Mat = new THREE.MeshBasicMaterial({
    side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false
  });
  var real360Sphere = new THREE.Mesh(new THREE.SphereGeometry(60, 48, 32), real360Mat);
  real360Sphere.renderOrder = -10;
  real360Sphere.frustumCulled = false;
  real360Group.add(real360Sphere);
  /* invisible floor: shadow only, nothing visible of its own */
  var real360Floor = new THREE.Mesh(new THREE.CircleGeometry(9, 48),
    new THREE.ShadowMaterial({ opacity: 0.22 }));
  real360Floor.rotation.x = -Math.PI / 2;
  real360Floor.position.y = 0.012;
  real360Floor.receiveShadow = true;
  real360Group.add(real360Floor);
  function loadReal360Place(idx) {
    real360Idx = ((idx % REAL360_PLACES.length) + REAL360_PLACES.length) % REAL360_PLACES.length;
    var pl = REAL360_PLACES[real360Idx];
    var src = window[pl.data] ? "data:image/jpeg;base64," + window[pl.data] : pl.file;
    new THREE.TextureLoader().load(src, function (tex) {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      if (real360Mat.map) real360Mat.map.dispose();
      real360Mat.map = tex;
      real360Mat.needsUpdate = true;
    }, undefined, function () {
      showToast("صورة المكان الـ360 ما اتحمّلتش، جرّب تحدّث الصفحة.", 7000);
    });
    real360Sphere.rotation.y = pl.yaw;
    var btn = document.getElementById("place360Btn");
    if (btn) btn.textContent = "المكان 360: " + pl.label;
    if (window.__applyReal360Lighting) window.__applyReal360Lighting(pl);
  }
  if (real360Mode) {
    scene.fog = null;
    loadReal360Place(real360Idx);
  }

  /* ---------- optional floating screen (closed by default) ----------
     One Quest-Home-style panel Mohamed can open inside the place:
     left-controller X button, or the on-screen button. It shows a
     static tasks/jobs board drawn on a canvas (no external iframe:
     a cross-origin page such as YouTube cannot be rendered as a
     texture inside WebXR, so YouTube opens in the Quest browser
     outside VR instead -- see the YouTube button). A direct video
     file is separate: ?video=<same-origin or CORS mp4> plays on its
     own plane via VideoTexture. Closed by default so the place
     stays clean with no additions. */
  var screenGroup = new THREE.Group();
  screenGroup.visible = false;
  scene.add(screenGroup);
  var screenCanvas = document.createElement("canvas");
  screenCanvas.width = 1024; screenCanvas.height = 640;
  (function drawScreenBoard() {
    var c = screenCanvas.getContext("2d");
    c.fillStyle = "#101820"; c.fillRect(0, 0, 1024, 640);
    c.fillStyle = "#17384a"; c.fillRect(0, 0, 1024, 92);
    c.fillStyle = "#ffffff"; c.direction = "rtl"; c.textAlign = "right";
    c.font = "900 44px 'Segoe UI', Tahoma, sans-serif";
    c.fillText("لوحة رشيدة — المهام والوظائف", 984, 62);
    c.font = "700 34px 'Segoe UI', Tahoma, sans-serif";
    var rows = [
      ["تقديمات اتبعتت", "KBR • Qiddiya • Teef Najd • مدير مشاريع لاندسكيب"],
      ["مستنية قرارك", "AECC PMO Manager • ASAR PMO Director"],
      ["الخيمة", "إصلاح حركة الكويست + المكان الحقيقي 360"],
      ["الشخصيات", "رشيدة الأول، وبعدها باقي البنات بالمعاينة"],
      ["يوتيوب", "بيفتح في متصفح الكويست بره الـVR"]
    ];
    rows.forEach(function (r, i) {
      var y = 168 + i * 92;
      c.fillStyle = i % 2 ? "#14222e" : "#182a38";
      c.fillRect(32, y - 46, 960, 78);
      c.fillStyle = "#7fd8e8"; c.font = "900 32px 'Segoe UI', Tahoma, sans-serif";
      c.fillText(r[0], 964, y + 4);
      c.fillStyle = "#e8f2f8"; c.font = "600 29px 'Segoe UI', Tahoma, sans-serif";
      c.fillText(r[1], 964, y + 40);
    });
  })();
  var screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.anisotropy = 8;
  var screenFrame = new THREE.Mesh(new THREE.BoxGeometry(2.02, 1.31, 0.045),
    new THREE.MeshBasicMaterial({ color: 0x0b1118 }));
  screenGroup.add(screenFrame);
  var screenPanel = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.2),
    new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  screenPanel.position.z = 0.028;
  screenGroup.add(screenPanel);
  var screenOpen = false, screenBaseY = 1.55;
  function toggleScreen(force) {
    screenOpen = force != null ? !!force : !screenOpen;
    screenGroup.visible = screenOpen;
    var btn = document.getElementById("screenBtn");
    if (btn) {
      btn.textContent = screenOpen ? "اقفلي الشاشة (X)" : "افتحي الشاشة (X)";
      btn.setAttribute("aria-pressed", screenOpen ? "true" : "false");
    }
    if (!screenOpen) return;
    if (renderer.xr.isPresenting) {
      var head = new THREE.Vector3(), fwd = new THREE.Vector3();
      camera.getWorldPosition(head);
      camera.getWorldDirection(fwd);
      fwd.y = 0;
      if (fwd.lengthSq() < 0.001) fwd.set(0, 0, -1);
      fwd.normalize();
      screenBaseY = Math.max(1.15, Math.min(1.75, head.y - 0.08));
      screenGroup.position.set(head.x + fwd.x * 2.25, screenBaseY, head.z + fwd.z * 2.25);
      screenGroup.lookAt(head.x, screenBaseY, head.z);
    } else {
      screenBaseY = 1.6;
      screenGroup.position.set(0, screenBaseY, 1.55);
      screenGroup.rotation.set(0, 0, 0);
    }
    chirp([880, 1175]);
  }
  /* direct video file only (same-origin / CORS mp4), never YouTube */
  var videoGroup = new THREE.Group();
  videoGroup.visible = false;
  scene.add(videoGroup);
  var directVideo = null;
  if (urlParams.get("video")) {
    directVideo = document.createElement("video");
    directVideo.src = urlParams.get("video");
    directVideo.loop = true; directVideo.muted = true;
    directVideo.playsInline = true; directVideo.crossOrigin = "anonymous";
    var videoTex = new THREE.VideoTexture(directVideo);
    videoTex.colorSpace = THREE.SRGBColorSpace;
    var videoFrame = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.46, 0.045),
      new THREE.MeshBasicMaterial({ color: 0x0b1118 }));
    videoGroup.add(videoFrame);
    var videoPanel = new THREE.Mesh(new THREE.PlaneGeometry(2.32, 1.36),
      new THREE.MeshBasicMaterial({ map: videoTex, toneMapped: false }));
    videoPanel.position.z = 0.028;
    videoGroup.add(videoPanel);
  }
  function toggleDirectVideo() {
    if (!directVideo) {
      showToast("الفيديو المباشر محتاج ملف فيديو عادي (mp4) على نفس الموقع أو CORS، ويتفتح بـ ?video=رابط-الملف. يوتيوب نفسه بيفتح في متصفح الكويست بره الـVR.", 9000);
      return;
    }
    videoGroup.visible = !videoGroup.visible;
    if (videoGroup.visible) {
      if (renderer.xr.isPresenting) {
        var head = new THREE.Vector3(), fwd = new THREE.Vector3();
        camera.getWorldPosition(head);
        camera.getWorldDirection(fwd);
        fwd.y = 0;
        if (fwd.lengthSq() < 0.001) fwd.set(0, 0, -1);
        fwd.normalize();
        videoGroup.position.set(head.x + fwd.x * 2.6, 1.55, head.z + fwd.z * 2.6);
        videoGroup.lookAt(head.x, 1.55, head.z);
      } else {
        videoGroup.position.set(0, 1.6, 1.2);
        videoGroup.rotation.set(0, 0, 0);
      }
      directVideo.play().catch(function () {});
    } else {
      directVideo.pause();
    }
  }

  var camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 220);
  var dolly = new THREE.Group();
  dolly.add(camera);
  scene.add(dolly);

  /* comfort vignette: darkens only the periphery while stick-moving or
     snap-turning, which strongly reduces vection/headache in VR */
  var vignetteCanvas = document.createElement("canvas");
  vignetteCanvas.width = vignetteCanvas.height = 256;
  var vctx = vignetteCanvas.getContext("2d");
  var vgrad = vctx.createRadialGradient(128, 128, 52, 128, 128, 128);
  vgrad.addColorStop(0, "rgba(0,0,0,0)");
  vgrad.addColorStop(0.55, "rgba(0,0,0,0)");
  vgrad.addColorStop(0.82, "rgba(0,0,0,0.42)");
  vgrad.addColorStop(1, "rgba(0,0,0,0.78)");
  vctx.fillStyle = vgrad;
  vctx.fillRect(0, 0, 256, 256);
  var vignetteMat = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(vignetteCanvas), transparent: true,
    opacity: 0, depthTest: false, depthWrite: false, side: THREE.DoubleSide
  });
  var vignette = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), vignetteMat);
  vignette.renderOrder = 999;
  vignette.frustumCulled = false;
  vignette.visible = false;
  scene.add(vignette);

  /* manual orbit: drag to look around, pinch / wheel to zoom */
  var orbit = {
    enabled: true,
    target: real360Mode ? new THREE.Vector3(0, 1.35, -0.4) : new THREE.Vector3(5.8, 1.6, -3.4),
    tTarget: real360Mode ? new THREE.Vector3(0, 1.35, -0.4) : new THREE.Vector3(5.8, 1.6, -3.4),
    theta: real360Mode ? 0 : 0.2, phi: real360Mode ? 1.42 : 1.28,
    radius: real360Mode ? 8.5 : 19.5,
    tTheta: real360Mode ? 0 : 0.2, tPhi: real360Mode ? 1.42 : 1.28,
    tRadius: real360Mode ? 8.5 : 19.5
  };
  function updateCamera() {
    orbit.theta += (orbit.tTheta - orbit.theta) * 0.09;
    orbit.phi += (orbit.tPhi - orbit.phi) * 0.09;
    orbit.radius += (orbit.tRadius - orbit.radius) * 0.09;
    orbit.target.lerp(orbit.tTarget, 0.07);
    var sp = Math.sin(orbit.phi);
    camera.position.set(
      orbit.target.x + orbit.radius * sp * Math.sin(orbit.theta),
      orbit.target.y + orbit.radius * Math.cos(orbit.phi),
      orbit.target.z + orbit.radius * sp * Math.cos(orbit.theta)
    );
    camera.lookAt(orbit.target);
  }
  updateCamera();
  (function () {
    var pointers = new Map(), pinchDist = 0;
    var el = renderer.domElement;
    el.addEventListener("pointerdown", function (e) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.setPointerCapture(e.pointerId);
      if (pointers.size === 2) {
        var pts = Array.from(pointers.values());
        pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    });
    el.addEventListener("pointermove", function (e) {
      if (!orbit.enabled || !pointers.has(e.pointerId)) return;
      var prev = pointers.get(e.pointerId);
      var dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        orbit.tTheta -= dx * 0.0055;
        orbit.tPhi = THREE.MathUtils.clamp(orbit.tPhi - dy * 0.0045, 0.7, 1.54);
      } else if (pointers.size === 2) {
        var pts = Array.from(pointers.values());
        var d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (pinchDist > 0) orbit.tRadius = THREE.MathUtils.clamp(orbit.tRadius * (pinchDist / d), 1.7, 20);
        pinchDist = d;
      }
    });
    function endPointer(e) { pointers.delete(e.pointerId); pinchDist = 0; }
    el.addEventListener("pointerup", endPointer);
    el.addEventListener("pointercancel", endPointer);
    el.addEventListener("wheel", function (e) {
      if (!orbit.enabled) return;
      e.preventDefault();
      orbit.tRadius = THREE.MathUtils.clamp(orbit.tRadius * (1 + Math.sign(e.deltaY) * 0.09), 1.7, 20);
    }, { passive: false });
  })();

  /* ---------- lights ---------- */
  var hemi = new THREE.HemisphereLight(0xbfe3ff, 0xffe0b8, 0.65); scene.add(hemi);
  var key = new THREE.DirectionalLight(0xffe7c4, 3.0);
  key.position.set(10, 14, 8); key.castShadow = true;
  key.shadow.mapSize.set(softwareGL ? 1024 : 1536, softwareGL ? 1024 : 1536);
  key.shadow.camera.left = -24; key.shadow.camera.right = 24;
  key.shadow.camera.top = 24; key.shadow.camera.bottom = -24;
  key.shadow.camera.far = 60;
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.025;
  key.shadow.radius = 4;
  scene.add(key);
  var fill = new THREE.DirectionalLight(0xffd9b0, 0.45);
  fill.position.set(-6, 3.5, 9); scene.add(fill);
  var rim = new THREE.DirectionalLight(0x7fd8e8, 1.15);
  rim.position.set(-9, 7, -10); scene.add(rim);
  var lanternLight = new THREE.PointLight(0xffa04d, 3, 10, 1.8);
  lanternLight.position.set(0, 2.3, 0.6); if (real360Mode) lanternLight.intensity = 0; scene.add(lanternLight);
  /* per-place lighting so characters sit in the photo's light */
  window.__applyReal360Lighting = function (pl) {
    if (!real360Mode || !pl || !pl.light) return;
    var L = pl.light;
    key.color.set(L.sun); key.intensity = L.sunInt;
    key.position.set(L.sunPos[0], L.sunPos[1], L.sunPos[2]);
    hemi.color.set(L.hemiSky); hemi.groundColor.set(L.hemiGround); hemi.intensity = L.hemiInt;
    fill.color.set(L.fill); fill.intensity = L.fillInt;
    rim.color.set(L.rim); rim.intensity = L.rimInt;
    renderer.toneMappingExposure = L.exposure;
    real360Floor.material.opacity = L.shadow;
    lanternLight.intensity = 0;
    renderer.shadowMap.needsUpdate = true;
  };
  if (real360Mode) window.__applyReal360Lighting(REAL360_PLACES[real360Idx]);

  /* ---------- helpers ---------- */
  function mat(color, rough, metal, extra) {
    var m = new THREE.MeshStandardMaterial({ color: color, roughness: rough == null ? 0.55 : rough, metalness: metal || 0 });
    if (extra) for (var k in extra) m[k] = extra[k];
    return m;
  }
  function rbox(w, h, d, r, material) {
    var g = THREE.RoundedBoxGeometry ? new THREE.RoundedBoxGeometry(w, h, d, 4, r) : new THREE.BoxGeometry(w, h, d);
    var mesh = new THREE.Mesh(g, material);
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }
  function ball(r, material, sx, sy, sz) {
    var mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 16), material);
    mesh.scale.set(sx || 1, sy || 1, sz || 1);
    mesh.castShadow = true;
    return mesh;
  }
  function capsule(r, len, material) {
    var mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), material);
    mesh.castShadow = true;
    return mesh;
  }
  function matL(color, extra) {
    var m = new THREE.MeshLambertMaterial({ color: color });
    if (extra) for (var k in extra) m[k] = extra[k];
    return m;
  }
  function canvasTex(w, h, draw, repeatX, repeatY) {
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (repeatX) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeatX, repeatY || repeatX); }
    return tex;
  }
  function softDotTexture() {
    var c = document.createElement("canvas"); c.width = c.height = 64;
    var ctx = c.getContext("2d");
    var g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.4, "rgba(255,255,255,.7)"); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }
  var dotTex = softDotTexture();
  function speckle(ctx, w, h, colors, n, size) {
    for (var i = 0; i < n; i++) {
      ctx.fillStyle = colors[i % colors.length];
      ctx.globalAlpha = 0.25 + Math.random() * 0.5;
      ctx.beginPath();
      ctx.ellipse(Math.random() * w, Math.random() * h, size * (0.5 + Math.random()), size * 0.5, Math.random() * 3, 0, 6.3);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* feathered palm-frond texture with alpha-cut leaflets */
  var frondTex = (function () {
    var c = document.createElement("canvas"); c.width = 256; c.height = 128;
    var ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 256, 128);
    ctx.lineCap = "round";
    for (var i = 0; i < 46; i++) {
      var x = 8 + i * 5.3, len = 52 * Math.sin(Math.PI * (0.12 + 0.8 * i / 46)) + 8;
      [-1, 1].forEach(function (side) {
        ctx.strokeStyle = ["#2f9e57", "#3cb56a", "#27854a", "#57c478"][i % 4];
        ctx.lineWidth = 4.6 - i * 0.05;
        ctx.beginPath(); ctx.moveTo(x, 64);
        ctx.quadraticCurveTo(x + 16, 64 + side * len * 0.55, x + 34, 64 + side * len);
        ctx.stroke();
      });
    }
    ctx.strokeStyle = "#7a9a4a"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, 64); ctx.lineTo(256, 64); ctx.stroke();
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    return tex;
  })();
  function frondMesh(len, wid) {
    var geo = new THREE.PlaneGeometry(len, wid, 14, 1);
    var pa = geo.attributes.position;
    for (var i = 0; i < pa.count; i++) {
      var t = (pa.getX(i) + len / 2) / len;
      pa.setZ(i, -t * t * len * 0.3);
    }
    geo.computeVertexNormals();
    var m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
      map: frondTex, alphaTest: 0.38, side: THREE.DoubleSide
    }));
    m.castShadow = true;
    return m;
  }

  /* ---------- tropical environment: tent, sea, waterfall, mountains ---------- */
  var env = new THREE.Group(); env.visible = !real360Mode; scene.add(env);
  var anim = { palms: [], clouds: [], birds: [], butterflies: [], mists: [], foams: [] };

  /* sky dome + sun + stars (stars fade in at night) */
  var skyTex = canvasTex(64, 512, function (ctx, w, h) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#1f7fc4"); g.addColorStop(0.38, "#55b2e6");
    g.addColorStop(0.68, "#a5dcf2"); g.addColorStop(0.88, "#e8f6ec"); g.addColorStop(1, "#fdf0cd");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  var skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false });
  var sky = new THREE.Mesh(new THREE.SphereGeometry(95, 24, 14), skyMat);
  sky.renderOrder = -10; env.add(sky);
  var sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: 0xfff0b8, transparent: true, opacity: 0.95, fog: false, depthWrite: false }));
  sunSprite.scale.set(30, 30, 1); sunSprite.position.set(38, 34, 30); env.add(sunSprite);
  var starGeo = new THREE.BufferGeometry();
  (function () {
    var pos = new Float32Array(350 * 3);
    for (var i = 0; i < 350; i++) {
      var a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI * 0.48 + 0.06, r = 88;
      pos[i * 3] = Math.cos(a) * Math.cos(e) * r;
      pos[i * 3 + 1] = Math.sin(e) * r;
      pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  })();
  var starMat = new THREE.PointsMaterial({ size: 1.35, map: dotTex, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false });
  env.add(new THREE.Points(starGeo, starMat));
  /* drifting clouds */
  for (var ci = 0; ci < 9; ci++) {
    var cloud = new THREE.Group();
    var cloudMat = new THREE.SpriteMaterial({ map: dotTex, color: 0xffffff, transparent: true, opacity: 0.6, fog: false, depthWrite: false });
    for (var cj = 0; cj < 5; cj++) {
      var puff = new THREE.Sprite(cloudMat);
      puff.position.set(cj * 3.2 - 4.8, Math.random() * 1.2, Math.random() * 2);
      puff.scale.set(9 + Math.random() * 6, 3.6 + Math.random() * 1.6, 1);
      cloud.add(puff);
    }
    cloud.position.set(-55 + ci * 17 + Math.random() * 6, 24 + Math.random() * 9, -38 + Math.random() * 46);
    cloud.userData.speed = 0.25 + Math.random() * 0.3;
    env.add(cloud); anim.clouds.push(cloud);
  }

  /* ground: grass, sand clearing, beach, sea */
  var grassTex = canvasTex(512, 512, function (ctx, w, h) {
    ctx.fillStyle = "#4da35c"; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, ["#3c8a4a", "#63b96e", "#2f7a42", "#7cc47e"], 1400, 7);
    ctx.lineCap = "round";
    for (var i = 0; i < 2600; i++) {
      ctx.strokeStyle = ["#2f7a42", "#63b96e", "#8fd08a", "#3c8a4a"][i % 4];
      ctx.globalAlpha = 0.5 + Math.random() * 0.5;
      ctx.lineWidth = 1.6;
      var x = Math.random() * w, y = Math.random() * h;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 2, y - 6, x + (Math.random() - 0.5) * 7, y - 11);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }, 26, 26);
  grassTex.anisotropy = 4;
  /* the whole place is one island: tent, villa, pool, celebration deck and
     beach on a green landmass with a sandy rim and sea on every side */
  var islandShape = new THREE.Shape();
  [[-16, 10], [-20, 2], [-19, -8], [-13, -16], [-4, -20], [6, -21], [16, -18],
   [23, -11], [25, -2], [23, 6], [18, 10.5], [10, 11.8], [0, 11.5], [-9, 11.2]
  ].forEach(function (pt, i) {
    if (i === 0) islandShape.moveTo(pt[0], -pt[1]);
    else islandShape.lineTo(pt[0], -pt[1]);
  });
  islandShape.closePath();
  var islandGrassTex = grassTex.clone();
  islandGrassTex.repeat.set(0.32, 0.32);
  islandGrassTex.needsUpdate = true;
  var grass = new THREE.Mesh(new THREE.ShapeGeometry(islandShape, 24),
    matL(0xffffff, { map: islandGrassTex }));
  grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true; env.add(grass);
  var islandRim = new THREE.Mesh(new THREE.ShapeGeometry(islandShape, 24),
    matL(0xe8d3a0));
  islandRim.rotation.x = -Math.PI / 2;
  islandRim.position.set(3, -0.05, -3);
  islandRim.scale.set(1.07, 1.07, 1);
  islandRim.geometry.translate(-3, 3, 0);
  env.add(islandRim);
  var sandTex = canvasTex(512, 512, function (ctx, w, h) {
    ctx.fillStyle = "#ecd9ac"; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, ["#e0c88f", "#f7ead0", "#d4ba7d"], 1600, 5);
    for (var i = 0; i < 500; i++) {
      ctx.fillStyle = "#ffffff"; ctx.globalAlpha = 0.35 + Math.random() * 0.5;
      ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, 1.1, 0, 6.3); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }, 10, 10);
  sandTex.anisotropy = 4;
  var sandMat = matL(0xffffff, { map: sandTex });
  var clearing = new THREE.Mesh(new THREE.CircleGeometry(6.4, 44), sandMat);
  clearing.rotation.x = -Math.PI / 2; clearing.position.set(0, 0.015, 1.2);
  clearing.receiveShadow = true; env.add(clearing);
  var beach = new THREE.Mesh(new THREE.PlaneGeometry(90, 7), sandMat);
  beach.rotation.x = -Math.PI / 2; beach.position.set(0, 0.02, 8.6);
  beach.receiveShadow = true; env.add(beach);
  var seaTex = canvasTex(256, 256, function (ctx, w, h) {
    ctx.fillStyle = "#e8fbff"; ctx.fillRect(0, 0, w, h);
    ctx.lineCap = "round";
    for (var i = 0; i < 90; i++) {
      ctx.strokeStyle = i % 3 ? "rgba(255,255,255,.95)" : "rgba(140,220,240,.9)";
      ctx.lineWidth = 2 + Math.random() * 2.5;
      var x = Math.random() * w, y = Math.random() * h, len = 18 + Math.random() * 42;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len / 2, y - 5 - Math.random() * 5, x + len, y);
      ctx.stroke();
    }
  }, 16, 8);
  seaTex.anisotropy = 4;
  var seaMat = new THREE.MeshStandardMaterial({
    color: 0x17a8c4, map: seaTex, roughness: 0.16, metalness: 0.05,
    emissive: new THREE.Color(0x0a6d8c), emissiveIntensity: 0.22
  });
  var sea = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), seaMat);
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.1, 0); env.add(sea);
  var islandFoam = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 90),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false }));
  islandFoam.rotation.x = Math.PI / 2;
  islandFoam.scale.set(24.5, 17.5, 1);
  islandFoam.position.set(3, 0.0, -3.4);
  env.add(islandFoam);
  for (var fi = 0; fi < 3; fi++) {
    var foam = new THREE.Mesh(new THREE.PlaneGeometry(90, 0.55),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(0, 0.07 + fi * 0.012, 11.3 + fi * 1.15);
    foam.userData = { baseZ: foam.position.z, phase: fi * 1.4 };
    env.add(foam); anim.foams.push(foam);
  }
  /* sun sparkles on the water */
  var sparkGeo = new THREE.BufferGeometry();
  (function () {
    var pos = new Float32Array(180 * 3);
    for (var i = 0; i < 180; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 70;
      pos[i * 3 + 1] = 0.1;
      pos[i * 3 + 2] = 12 + Math.random() * 34;
    }
    sparkGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  })();
  var sparkMat = new THREE.PointsMaterial({ size: 0.2, map: dotTex, color: 0xeafcff, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
  env.add(new THREE.Points(sparkGeo, sparkMat));

  /* green mountains ringing the back and sides */
  var mountainMats = [matL(0x2e7d4f), matL(0x3f9e5f), matL(0x256b45), matL(0x35935a)];
  function makeMountain(r, h, baseHex, topHex, seed) {
    var geo = new THREE.ConeGeometry(r, h, 44, 7);
    var pa = geo.attributes.position;
    var colors = new Float32Array(pa.count * 3);
    var base = new THREE.Color(baseHex), top = new THREE.Color(topHex), tmp = new THREE.Color();
    for (var i = 0; i < pa.count; i++) {
      var x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
      var ang = Math.atan2(z, x), hf = (y + h / 2) / h;
      var n = Math.sin(ang * 5 + seed) * 0.5 + Math.sin(ang * 9 - seed * 2 + hf * 4) * 0.3 + Math.sin(ang * 17 + seed) * 0.2;
      var bulge = 1 + n * 0.16 * (1 - hf * 0.75);
      pa.setX(i, x * bulge); pa.setZ(i, z * bulge);
      tmp.copy(base).lerp(top, Math.pow(hf, 1.4));
      var shade = 0.88 + 0.12 * Math.sin(ang * 3 + seed);
      colors[i * 3] = tmp.r * shade; colors[i * 3 + 1] = tmp.g * shade; colors[i * 3 + 2] = tmp.b * shade;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    var mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    return mesh;
  }
  [[-17, -21, 12, 11], [-6, -27, 15, 13.5], [7, -25, 13, 10.5], [18, -19, 11, 9],
   [-27, -9, 12, 9.5], [27, -7, 12, 8.5], [0, -35, 18, 15], [-31, 3, 11, 8], [31, 4, 11, 7.5]
  ].forEach(function (m, i) {
    var cone = makeMountain(m[2], m[3], [0x1f6b42, 0x2a7d4a, 0x1c5f3c, 0x2e8552][i % 4],
      [0x7cc47e, 0x8fd08a, 0x6ab86e, 0x9ad695][i % 4], i * 1.7 + 1);
    cone.position.set(m[0] * 1.25, m[3] * 0.42 / 2 - 0.6, m[1] * 1.4 - 4);
    cone.scale.set(1.3, 0.42, 0.9); cone.rotation.y = i * 0.7;
    env.add(cone);
    var shoulder = ball(m[2] * 0.55, mountainMats[(i + 1) % 4], 1.25, 0.42, 0.9);
    shoulder.castShadow = false;
    shoulder.position.set(m[0] * 1.25 + m[2] * 0.5, m[3] * 0.07, m[1] * 1.4 - 1.5);
    env.add(shoulder);
  });

  /* waterfall cliff (left) + pond + mist */
  var rockMat = matL(0x8a7a66), rockDark = matL(0x6b5c4a);
  rockMat.flatShading = true; rockDark.flatShading = true;
  var cliff = new THREE.Group(); cliff.position.set(-9.5, 0, -3); env.add(cliff);
  [[0, 2.6, 0, 3.4, 5.6, 2.6], [-1.9, 1.7, 0.6, 2.4, 3.6, 2.1], [1.9, 1.9, 0.4, 2.5, 4.1, 2.2],
   [-0.9, 4.6, -0.4, 2.6, 2.2, 2.2], [1.1, 4.9, -0.5, 2.3, 2.6, 2.0]].forEach(function (r, i) {
    var rockGeo = new THREE.DodecahedronGeometry(1, 1);
    (function () {
      var pa = rockGeo.attributes.position;
      for (var vi2 = 0; vi2 < pa.count; vi2++) {
        var vx = pa.getX(vi2), vy = pa.getY(vi2), vz = pa.getZ(vi2);
        var hash = Math.sin(vx * 12.9 + vy * 78.2 + vz * 37.7 + i * 9.1) * 43758.5;
        var f = 0.84 + (hash - Math.floor(hash)) * 0.3;
        pa.setXYZ(vi2, vx * f, vy * f, vz * f);
      }
      rockGeo.computeVertexNormals();
    })();
    var rock = new THREE.Mesh(rockGeo, i % 2 ? rockDark : rockMat);
    rock.position.set(r[0], r[1], r[2]); rock.scale.set(r[3] / 2, r[4] / 2, r[5] / 2);
    rock.rotation.set(i * 0.6, i * 1.1, i * 0.4);
    rock.castShadow = true; rock.receiveShadow = true; cliff.add(rock);
  });
  var cliffTop = ball(1.9, mountainMats[1], 1.35, 0.4, 0.95);
  cliffTop.castShadow = false; cliffTop.position.set(0, 5.9, -0.4); cliff.add(cliffTop);
  var fallTex = canvasTex(128, 256, function (ctx, w, h) {
    ctx.clearRect(0, 0, w, h);
    for (var i = 0; i < 46; i++) {
      ctx.strokeStyle = i % 3 ? "rgba(255,255,255,.85)" : "rgba(170,230,255,.9)";
      ctx.lineWidth = 1.5 + Math.random() * 3;
      var x = Math.random() * w;
      ctx.beginPath(); ctx.moveTo(x, -10);
      ctx.bezierCurveTo(x + 5, h * 0.35, x - 5, h * 0.65, x + 3, h + 10); ctx.stroke();
    }
  }, 1, 2);
  var fallMat = new THREE.MeshBasicMaterial({ map: fallTex, transparent: true, opacity: 0.88, depthWrite: false, side: THREE.DoubleSide });
  var waterfall = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 5.6), fallMat);
  waterfall.position.set(0.25, 2.85, 1.55); waterfall.rotation.x = 0.1; waterfall.renderOrder = 3;
  cliff.add(waterfall);
  var fallTex2 = canvasTex(128, 256, function (ctx, w, h) {
    ctx.clearRect(0, 0, w, h);
    for (var i = 0; i < 34; i++) {
      ctx.strokeStyle = i % 3 ? "rgba(255,255,255,.8)" : "rgba(190,240,255,.9)";
      ctx.lineWidth = 1.2 + Math.random() * 2.4;
      var x = Math.random() * w;
      ctx.beginPath(); ctx.moveTo(x, -10);
      ctx.bezierCurveTo(x - 4, h * 0.35, x + 4, h * 0.65, x - 2, h + 10); ctx.stroke();
    }
  }, 1, 2);
  var waterfall2 = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 5.6),
    new THREE.MeshBasicMaterial({ map: fallTex2, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
  waterfall2.position.set(0.25, 2.85, 1.66); waterfall2.rotation.x = 0.1; waterfall2.renderOrder = 4;
  cliff.add(waterfall2);
  var pond = new THREE.Mesh(new THREE.CircleGeometry(2.5, 36), seaMat);
  pond.rotation.x = -Math.PI / 2; pond.position.set(-9.1, 0.045, -0.2); env.add(pond);
  var pondFoam = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.16, 8, 36),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false }));
  pondFoam.rotation.x = Math.PI / 2; pondFoam.position.set(-9.2, 0.09, -1.1); env.add(pondFoam);
  for (var mi = 0; mi < 4; mi++) {
    var mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: 0xeafcff, transparent: true, opacity: 0.35, depthWrite: false }));
    mist.position.set(-9.2 + (Math.random() - 0.5) * 1.4, 0.5, -1.1 + (Math.random() - 0.5));
    mist.scale.set(1.6, 1.1, 1); mist.userData.phase = mi * 0.27;
    env.add(mist); anim.mists.push(mist);
  }
  /* stream from pond toward the sea */
  var stream = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 9.5), seaMat);
  stream.rotation.x = -Math.PI / 2; stream.rotation.z = 0.32;
  stream.position.set(-7.9, 0.035, 4.2); env.add(stream);

  /* palms */
    var trunkTex = canvasTex(128, 256, function (ctx, w, h) {
    ctx.fillStyle = "#9a7850"; ctx.fillRect(0, 0, w, h);
    for (var i = 0; i < 16; i++) {
      ctx.fillStyle = i % 2 ? "rgba(90,64,38,.55)" : "rgba(190,150,105,.5)";
      ctx.fillRect(0, i * h / 16, w, 5);
    }
    speckle(ctx, w, h, ["#6b4a2a", "#c49a68"], 300, 3);
  }, 1, 3);
  var trunkMat = matL(0xffffff, { map: trunkTex });
  var frondMats = [matL(0x2f9e57), matL(0x3cb56a), matL(0x27854a)];
  frondMats.forEach(function (m) { m.side = THREE.DoubleSide; });
  function palm(x, z, h, lean, rotY) {
    var g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY; env.add(g);
    var segs = 5, px = 0, py = 0;
    for (var i = 0; i < segs; i++) {
      var segH = h / segs;
      var seg = new THREE.Mesh(new THREE.CylinderGeometry(0.11 - i * 0.012, 0.13 - i * 0.012, segH + 0.06, 9), trunkMat);
      px += lean * segH * (i / segs + 0.4);
      seg.position.set(px, py + segH / 2, 0);
      seg.rotation.z = -lean * (0.35 + i * 0.16);
      seg.castShadow = true; g.add(seg);
      py += segH;
    }
    var crown = new THREE.Group(); crown.position.set(px + lean * 0.3, py + 0.08, 0); g.add(crown);
    for (var f = 0; f < 8; f++) {
      var frond = new THREE.Group();
      var upper = f < 4;
      frond.rotation.y = (f / 8) * Math.PI * 2 + Math.random() * 0.35;
      var leaf = frondMesh(upper ? 2.5 : 2.9, 1.05);
      leaf.position.set(upper ? 1.1 : 1.3, upper ? 0.34 : 0.1, 0);
      leaf.rotation.order = "YXZ";
      leaf.rotation.x = -Math.PI / 2;
      leaf.rotation.z = upper ? 0.38 : 0.05;
      frond.add(leaf); crown.add(frond);
    }
    [-0.16, 0.14].forEach(function (ox) {
      var coco = ball(0.13, mat(0x6b4a2a, 0.85)); coco.position.set(ox, -0.14, 0.1); crown.add(coco);
    });
    anim.palms.push({ crown: crown, phase: Math.random() * 6.28 });
    return g;
  }
  palm(-5.4, 4.2, 4.3, 0.32, 0.6); palm(17.8, 0.8, 4.6, -0.3, 2.4);
  palm(-7.2, -2.8, 3.9, 0.24, 1.2); palm(18.6, -4.6, 4.1, -0.26, 4.0);
  palm(-8.8, 8.4, 4.8, 0.36, 0.2); palm(16.4, 9.2, 4.4, -0.34, 3.1);
  palm(16.9, 5.4, 3.8, -0.22, 1.7); palm(-9.4, 6.2, 4.0, 0.28, 5.2);
  palm(5.4, -5.6, 4.5, -0.2, 0.9); palm(-6.4, -7.6, 4.2, 0.2, 2.9);

  /* tropical bushes, banana leaves, flowers */
  var bushMats = [matL(0x2f8f52), matL(0x43a862), matL(0x257a45)];
  function bush(x, z, s) {
    var g = new THREE.Group(); g.position.set(x, 0, z); env.add(g);
    for (var i = 0; i < 6; i++) {
      var b = ball((0.42 + (i % 3) * 0.11) * s, bushMats[i % 3], 1.15, 0.72, 1);
      b.position.set((Math.random() - 0.5) * 0.9 * s, 0.34 * s + Math.random() * 0.18 * s, (Math.random() - 0.5) * 0.9 * s);
      g.add(b);
    }
    for (var f = 0; f < 8; f++) {
      var flower = ball(0.065 * s, mat([0xff7a6b, 0xffb454, 0xff5f8f, 0xffffff][f % 4], 0.6));
      flower.castShadow = false;
      var a = Math.random() * 6.28;
      flower.position.set(Math.cos(a) * 0.55 * s, 0.55 * s + Math.random() * 0.3 * s, Math.sin(a) * 0.55 * s);
      g.add(flower);
    }
  }
  [[-4.7, 0.6, 1.1], [4.8, 0.9, 1.2], [-4.2, -3.4, 1], [4.4, -3.6, 1.1], [-6.2, 6.4, 1.2],
   [6.6, 6.8, 1.1], [-8.2, -5.8, 1.3], [4.9, -4.4, 1.2], [-3.4, 6.9, 0.9], [3.8, 7.2, 0.9],
   [-12.8, 1.6, 1.4], [11.5, 1.2, 1.3]].forEach(function (b) { bush(b[0], b[1], b[2]); });
  function banana(x, z, rotY) {
    var g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY; env.add(g);
    var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 1.5, 9), bushMats[1]);
    stem.position.y = 0.75; stem.castShadow = true; g.add(stem);
    for (var i = 0; i < 7; i++) {
      var leaf = frondMesh(2.1, 1.5);
      var holder = new THREE.Group();
      holder.rotation.y = (i / 7) * Math.PI * 2 + Math.random() * 0.3;
      leaf.position.set(0.95, 1.78, 0);
      leaf.rotation.order = "YXZ";
      leaf.rotation.x = -Math.PI / 2;
      leaf.rotation.z = 0.22;
      holder.add(leaf); g.add(holder);
    }
  }
  banana(-5.9, -4.6, 0.4); banana(4.2, -6.2, 2.2); banana(-7.6, 3.4, 1.1); banana(8.1, 2.6, 4.4);

  /* ---------- the big open tent ---------- */
  var tent = new THREE.Group(); env.add(tent);
  var canvasTex2 = canvasTex(256, 256, function (ctx, w, h) {
    ctx.fillStyle = "#f4e8d0"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(180,150,105,.16)"; ctx.lineWidth = 1;
    for (var i = 0; i <= w; i += 6) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(150,118,78,.3)"; ctx.lineWidth = 2;
    for (var j = 0; j <= w; j += 64) { ctx.beginPath(); ctx.moveTo(j, 0); ctx.lineTo(j, h); ctx.stroke(); }
    speckle(ctx, w, h, ["#e8d8b8", "#ffffff"], 350, 3);
  }, 6, 2);
  canvasTex2.anisotropy = 4;
  var canvasMat = matL(0xffffff, { map: canvasTex2 }); canvasMat.side = THREE.DoubleSide;
  var canvasTeal = matL(0x2a8f86); canvasTeal.side = THREE.DoubleSide;
  var woodTex = canvasTex(256, 128, function (ctx, w, h) {
    ctx.fillStyle = "#8a6540"; ctx.fillRect(0, 0, w, h);
    for (var i = 0; i < 26; i++) {
      ctx.strokeStyle = i % 2 ? "rgba(90,58,30,.6)" : "rgba(190,145,95,.55)";
      ctx.lineWidth = 1.5 + Math.random() * 2;
      var y = Math.random() * h;
      ctx.beginPath(); ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.3, y + 4, w * 0.7, y - 4, w, y + 2); ctx.stroke();
    }
  }, 2, 1);
  var woodMat = matL(0xffffff, { map: woodTex });
  var roof = new THREE.Mesh(new THREE.ConeGeometry(4.85, 1.65, 48, 1, true), canvasMat);
  roof.position.y = 3.42; roof.castShadow = true; roof.receiveShadow = true; tent.add(roof);
  var roofTrim = new THREE.Mesh(new THREE.TorusGeometry(4.82, 0.055, 8, 56), canvasTeal);
  roofTrim.rotation.x = Math.PI / 2; roofTrim.position.y = 2.62; tent.add(roofTrim);
  for (var vi = 0; vi < 44; vi++) {
    var va = (vi / 44) * Math.PI * 2;
    var valance = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 4), vi % 2 ? canvasTeal : canvasMat);
    valance.position.set(Math.sin(va) * 4.8, 2.45, Math.cos(va) * 4.8);
    valance.rotation.x = Math.PI; valance.rotation.y = va;
    tent.add(valance);
  }
  var finial = ball(0.14, mat(0xd9a441, 0.35, 0.8)); finial.position.y = 4.36; tent.add(finial);
  /* no center pole: the back view of her hair stays clear, roof rests on the ring of poles */
  var poleAngles = [0.55, 1.65, 2.75, 3.85, 4.95, 6.0];
  poleAngles.forEach(function (a) {
    var px = Math.sin(a) * 4.05, pz = Math.cos(a) * 4.05;
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 2.65, 10), woodMat);
    pole.position.set(px, 1.32, pz); pole.castShadow = true; tent.add(pole);
    var top = new THREE.Vector3(Math.sin(a) * 4.68, 2.6, Math.cos(a) * 4.68);
    var stake = new THREE.Vector3(Math.sin(a) * 6.05, 0.04, Math.cos(a) * 6.05);
    var dir = stake.clone().sub(top);
    var rope = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, dir.length(), 5), mat(0xcbb490, 0.9));
    rope.position.copy(top).add(stake).multiplyScalar(0.5);
    rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    tent.add(rope);
    var peg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.3, 8), woodMat);
    peg.position.copy(stake).y = 0.12; peg.rotation.z = 0.3; tent.add(peg);
  });

  /* striped back drape + tied side curtains (front stays wide open to the sea) */
  var drapeTex = canvasTex(256, 256, function (ctx, w, h) {
    var cols = ["#f0e3c8", "#2a8f86", "#e8b06a", "#f0e3c8", "#c96f4a"];
    for (var i = 0; i < 10; i++) { ctx.fillStyle = cols[i % cols.length]; ctx.fillRect(i * w / 10, 0, w / 10, h); }
    ctx.fillStyle = "rgba(255,255,255,.32)";
    for (var dx = 0; dx < 10; dx++) for (var dy = 0; dy < 4; dy++) {
      var cx = dx * w / 10 + w / 20, cy = dy * h / 4 + h / 8;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 9); ctx.lineTo(cx + 7, cy); ctx.lineTo(cx, cy + 9); ctx.lineTo(cx - 7, cy);
      ctx.closePath(); ctx.fill();
    }
    speckle(ctx, w, h, ["#ffffff", "#d9c3a3"], 260, 3);
  }, 3, 1);
  var drapeMat = matL(0xffffff, { map: drapeTex }); drapeMat.side = THREE.DoubleSide;
  var drape = new THREE.Mesh(new THREE.CylinderGeometry(4.02, 4.02, 2.5, 24, 1, true, Math.PI * 0.65, Math.PI * 0.7), drapeMat);
  drape.position.y = 1.32; drape.castShadow = true; drape.receiveShadow = true; tent.add(drape);
  [0.55, 6.0].forEach(function (a) {
    var curtain = capsule(0.17, 1.7, canvasTeal);
    curtain.scale.set(1, 1, 0.62);
    curtain.position.set(Math.sin(a) * 3.95, 1.35, Math.cos(a) * 3.95);
    curtain.rotation.z = Math.sin(a) * 0.1;
    tent.add(curtain);
    var tie = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.035, 8, 20), mat(0xd9a441, 0.4, 0.6));
    tie.rotation.x = Math.PI / 2;
    tie.position.set(Math.sin(a) * 3.95, 1.5, Math.cos(a) * 3.95);
    tent.add(tie);
  });

  /* woven rug + floor cushions + low table with fruit */
  var rugTex = canvasTex(512, 512, function (ctx, w, h) {
    var rings = ["#c96f4a", "#f0e3c8", "#2a8f86", "#e8b06a", "#a8502f", "#f0e3c8", "#2a8f86"];
    rings.forEach(function (col, i) {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2 - i * (w / 15), 0, 6.3); ctx.fill();
    });
    speckle(ctx, w, h, ["#ffffff", "#8a5a34"], 900, 3);
  });
  var rug = new THREE.Mesh(new THREE.CircleGeometry(2.7, 44), matL(0xffffff, { map: rugTex }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.03, 0.2);
  rug.receiveShadow = true; tent.add(rug);
  [[-1.85, -0.7, 0xc96f4a, 0.5], [1.9, -0.85, 0x2a8f86, -0.4], [-2.15, 0.9, 0xe8b06a, 1.1], [2.2, 0.75, 0x7a8f4a, -1.0]
  ].forEach(function (c) {
    var cushion = rbox(0.78, 0.24, 0.78, 0.1, mat(c[2], 0.92));
    cushion.position.set(c[0], 0.15, c[1]); cushion.rotation.y = c[3]; tent.add(cushion);
    var cushionTop = rbox(0.62, 0.16, 0.62, 0.08, mat(0xf0e3c8, 0.92));
    cushionTop.position.set(c[0], 0.32, c[1]); cushionTop.rotation.y = c[3] + 0.3; tent.add(cushionTop);
  });
  var tableG = new THREE.Group(); tableG.position.set(1.65, 0, 1.55); tent.add(tableG);
  var tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 24), woodMat);
  tableTop.position.y = 0.42; tableTop.castShadow = tableTop.receiveShadow = true; tableG.add(tableTop);
  [-0.32, 0.32].forEach(function (ox) { [-0.32, 0.32].forEach(function (oz) {
    var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8), woodMat);
    leg.position.set(ox, 0.21, oz); tableG.add(leg);
  }); });
  var bowl = ball(0.24, mat(0x2a8f86, 0.5), 1, 0.45, 1); bowl.position.y = 0.5; tableG.add(bowl);
  [[0, 0.62, 0, 0xff8a3d], [0.13, 0.6, 0.08, 0xff5f6d], [-0.13, 0.6, 0.06, 0xffd166],
   [0.05, 0.6, -0.13, 0x7ac74f], [-0.06, 0.68, -0.02, 0xff8a3d]].forEach(function (f) {
    var fruit = ball(0.085, mat(f[3], 0.55)); fruit.position.set(f[0], f[1], f[2]); tableG.add(fruit);
  });
  /* hanging lanterns (glow up at night) */
  var lanternMat = mat(0xffd9a0, 0.6, 0, { emissive: new THREE.Color(0xffa04d), emissiveIntensity: 0.35 });
  [0.55, 1.65, 4.95, 6.0].forEach(function (a) {
    var lx = Math.sin(a) * 3.7, lz = Math.cos(a) * 3.7;
    var cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 5), woodMat);
    cord.position.set(lx, 2.42, lz); tent.add(cord);
    var lamp = ball(0.15, lanternMat, 0.85, 1.15, 0.85);
    lamp.castShadow = false; lamp.position.set(lx, 2.05, lz); tent.add(lamp);
    var capTop = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.12, 10), mat(0xd9a441, 0.4, 0.6));
    capTop.position.set(lx, 2.26, lz); tent.add(capTop);
  });
  /* hammock between the right-side poles */
  (function () {
    var geo = new THREE.PlaneGeometry(2.5, 0.95, 16, 6);
    var posAttr = geo.attributes.position;
    for (var i = 0; i < posAttr.count; i++) {
      var x = posAttr.getX(i), y = posAttr.getY(i);
      posAttr.setZ(i, -Math.cos(x / 2.5 * Math.PI) * 0.34 - Math.cos(y / 0.95 * Math.PI) * 0.1);
    }
    geo.computeVertexNormals();
    var hammock = new THREE.Mesh(geo, drapeMat);
    hammock.rotation.x = -Math.PI / 2; hammock.rotation.z = 0.9;
    hammock.position.set(3.15, 1.02, -1.7);
    hammock.castShadow = true; tent.add(hammock);
  })();

  /* birds circling over the sea + butterflies by the flowers + drifting pollen */
  for (var bi = 0; bi < 3; bi++) {
    var bird = new THREE.Group();
    var birdMat = mat(0xffffff, 0.7); birdMat.side = THREE.DoubleSide;
    [-1, 1].forEach(function (side) {
      var wing = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.2), birdMat);
      wing.position.x = side * 0.31;
      var holder = new THREE.Group(); holder.add(wing);
      holder.userData.side = side; bird.add(holder);
      bird.userData["wing" + side] = holder;
    });
    var birdBody = ball(0.09, birdMat, 0.8, 0.7, 1.9); birdBody.castShadow = false; bird.add(birdBody);
    bird.userData = { angle: bi * 2.1, radius: 13 + bi * 3.5, height: 8.5 + bi * 1.3, speed: 0.11 + bi * 0.02,
      wingL: bird.userData["wing-1"], wingR: bird.userData["wing1"] };
    env.add(bird); anim.birds.push(bird);
  }
  for (var ui = 0; ui < 3; ui++) {
    var bf = new THREE.Group();
    var bfMat = mat([0xff8a3d, 0x37c8ff, 0xff5f8f][ui], 0.6); bfMat.side = THREE.DoubleSide;
    [-1, 1].forEach(function (side) {
      var wing = new THREE.Mesh(new THREE.CircleGeometry(0.09, 10), bfMat);
      wing.position.x = side * 0.085;
      var holder = new THREE.Group(); holder.add(wing);
      holder.userData.side = side; bf.add(holder);
      bf.userData["wing" + side] = holder;
    });
    bf.userData = { cx: [-4.4, 4.6, -3.2][ui], cz: [1.4, 1.8, 6.6][ui], phase: ui * 2.2,
      wingL: bf.userData["wing-1"], wingR: bf.userData["wing1"] };
    env.add(bf); anim.butterflies.push(bf);
  }
  var pollenGeo = new THREE.BufferGeometry();
  (function () {
    var pos = new Float32Array(150 * 3);
    for (var i = 0; i < 150; i++) {
      var a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 9;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = 0.4 + Math.random() * 3;
      pos[i * 3 + 2] = Math.sin(a) * r + 2;
    }
    pollenGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  })();
  var pollen = new THREE.Points(pollenGeo, new THREE.PointsMaterial({
    size: 0.055, map: dotTex, color: 0xffe9a8, transparent: true, opacity: 0.75,
    depthWrite: false, blending: THREE.AdditiveBlending
  }));
  env.add(pollen);


  env.traverse(function (obj) {
    if (!obj.isMesh) return;
    var g = obj.geometry, keep = false;
    if (g.type === "CylinderGeometry" && g.parameters.height > 1.2) keep = true;
    if (g.type === "ConeGeometry" && g.parameters.radius > 4 && g.parameters.radius < 6) keep = true;
    if (g.type === "DodecahedronGeometry") keep = true;
    obj.castShadow = keep;
  });


  /* ---------- celebration area: deck, pergola, string lights, banquet ---------- */
  var partyGroup = new THREE.Group();
  partyGroup.position.set(11.8, 0, 6.2);
  env.add(partyGroup);
  (function buildParty() {
    var deckMat = mat(0xa97a4e, 0.85);
    var deck = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.3, 0.16, 36), deckMat);
    deck.position.y = 0.08; deck.receiveShadow = true; partyGroup.add(deck);
    var danceFloor = new THREE.Mesh(new THREE.CircleGeometry(1.55, 36), mat(0x2a8f86, 0.6));
    danceFloor.rotation.x = -Math.PI / 2; danceFloor.position.set(-0.7, 0.175, 0.5);
    danceFloor.receiveShadow = true; partyGroup.add(danceFloor);
    var danceRing = new THREE.Mesh(new THREE.RingGeometry(1.55, 1.72, 36), mat(0xffb454, 0.6));
    danceRing.rotation.x = -Math.PI / 2; danceRing.position.set(-0.7, 0.175, 0.5);
    partyGroup.add(danceRing);
    /* pergola posts + beams */
    var postMat = mat(0x7a5636, 0.85);
    [[-2.7, -2.2], [2.7, -2.2], [-2.7, 2.2], [2.7, 2.2]].forEach(function (pt) {
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.9, 10), postMat);
      post.position.set(pt[0], 1.6, pt[1]); post.castShadow = true; partyGroup.add(post);
    });
    [[0, -2.2, 5.9, 0], [0, 2.2, 5.9, 0]].forEach(function (b) {
      var beam = rbox(b[2], 0.14, 0.16, 0.04, postMat);
      beam.position.set(b[0], 3.08, b[1]); partyGroup.add(beam);
    });
    for (var slat = -2; slat <= 2; slat++) {
      var slatMesh = rbox(0.14, 0.1, 4.9, 0.03, postMat);
      slatMesh.position.set(slat * 1.35, 3.22, 0); partyGroup.add(slatMesh);
    }
    /* string lights with warm bulbs + bunting across the pergola */
    var bulbMat = mat(0xffe2b0, 0.4, 0, { emissive: new THREE.Color(0xffc478), emissiveIntensity: 1.6 });
    var wireMat = mat(0x2c3e46, 0.7);
    [[-2.7, -2.2, 2.7, 2.2], [2.7, -2.2, -2.7, 2.2], [-2.7, 2.2, 2.7, 2.2]].forEach(function (wire, wi) {
      var curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(wire[0], 3.0, wire[1]),
        new THREE.Vector3((wire[0] + wire[2]) / 2, 2.45, (wire[1] + wire[3]) / 2),
        new THREE.Vector3(wire[2], 3.0, wire[3]));
      var tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.014, 5), wireMat);
      partyGroup.add(tube);
      for (var bi3 = 1; bi3 < 10; bi3++) {
        var pos = curve.getPoint(bi3 / 10);
        var bulb = ball(0.055, bulbMat);
        bulb.castShadow = false;
        bulb.position.copy(pos); bulb.position.y -= 0.09;
        partyGroup.add(bulb);
        if (wi === 2) {
          var flag = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 4),
            mat([0xff5f8f, 0xffb454, 0x37c8ff, 0x7ac74f][bi3 % 4], 0.8));
          flag.scale.z = 0.18;
          flag.rotation.x = Math.PI;
          flag.position.copy(pos); flag.position.y -= 0.24;
          partyGroup.add(flag);
        }
      }
    });
    /* disco ball over the dance floor */
    var disco = ball(0.3, mat(0xdfe9ee, 0.18, 0.9));
    disco.castShadow = false; disco.position.set(-0.7, 2.55, 0.5); partyGroup.add(disco);
    var discoCord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 5), wireMat);
    discoCord.position.set(-0.7, 2.95, 0.5); partyGroup.add(discoCord);
    /* banquet table with benches, plates and a cake */
    var table = new THREE.Group(); table.position.set(1.55, 0.16, -0.9); table.rotation.y = 0.5;
    partyGroup.add(table);
    var tTop = rbox(2.7, 0.09, 1.0, 0.04, mat(0xf7f1e3, 0.8));
    tTop.position.y = 0.78; table.add(tTop);
    [-1.15, 1.15].forEach(function (lx) {
      var leg = rbox(0.1, 0.78, 0.85, 0.03, postMat);
      leg.position.set(lx, 0.39, 0); table.add(leg);
    });
    [-0.78, 0.78].forEach(function (bz) {
      var bench = rbox(2.5, 0.09, 0.34, 0.04, deckMat);
      bench.position.set(0, 0.46, bz); table.add(bench);
    });
    for (var pi = 0; pi < 6; pi++) {
      var plate = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.03, 16), mat(0xffffff, 0.5));
      plate.position.set(-1.05 + (pi % 3) * 1.05, 0.84, pi < 3 ? -0.28 : 0.28);
      table.add(plate);
      var cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.11, 10),
        mat([0xff5f8f, 0x37c8ff, 0xffb454][pi % 3], 0.6));
      cup.position.set(-0.82 + (pi % 3) * 1.05, 0.88, pi < 3 ? -0.28 : 0.28);
      table.add(cup);
    }
    var cake = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.3, 20), mat(0xfff3f6, 0.7));
    cake.position.set(0, 0.98, 0); table.add(cake);
    var cakeTop = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.2, 20), mat(0xf2a7bb, 0.7));
    cakeTop.position.set(0, 1.23, 0); table.add(cakeTop);
    for (var ci2 = 0; ci2 < 5; ci2++) {
      var cherry = ball(0.045, mat(0xd63a4e, 0.45));
      cherry.castShadow = false;
      cherry.position.set(Math.cos(ci2 * 1.26) * 0.13, 1.36, Math.sin(ci2 * 1.26) * 0.13);
      table.add(cherry);
    }
    /* speakers on stands + fire table with logs */
    [[-2.45, -1.7], [2.45, 1.9]].forEach(function (sp) {
      var stand = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.25, 8), wireMat);
      stand.position.set(sp[0], 0.78, sp[1]); partyGroup.add(stand);
      var speaker = rbox(0.42, 0.62, 0.36, 0.05, mat(0x22303a, 0.65));
      speaker.position.set(sp[0], 1.72, sp[1]);
      speaker.rotation.y = Math.atan2(-sp[0], -sp[1]);
      partyGroup.add(speaker);
      var cone = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.05, 18), mat(0x5f8dff, 0.6));
      cone.rotation.x = Math.PI / 2;
      cone.position.set(sp[0] - Math.sin(Math.atan2(-sp[0], -sp[1])) * -0.19, 1.66,
        sp[1] - Math.cos(Math.atan2(-sp[0], -sp[1])) * -0.19);
      partyGroup.add(cone);
    });
    var fireBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.34, 16), mat(0x4a3a30, 0.8));
    fireBowl.position.set(1.9, 0.33, 1.55); partyGroup.add(fireBowl);
    [-0.4, 0.15, 0.7].forEach(function (rot) {
      var log = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.55, 8), postMat);
      log.rotation.z = Math.PI / 2; log.rotation.y = rot;
      log.position.set(1.9, 0.52, 1.55); partyGroup.add(log);
    });
    var flame = new THREE.Sprite(new THREE.SpriteMaterial({
      map: dotTex, color: 0xffa04d, transparent: true, opacity: 0.85, depthWrite: false }));
    flame.scale.set(0.65, 0.9, 1); flame.position.set(1.9, 0.85, 1.55);
    partyGroup.add(flame);
    partyGroup.userData.flame = flame;
  })();

  /* Rashida and her anime hologram friends live on one stage group: identity
     in the tent/villa/beach scene, repositioned as a whole in front of
     Mohamed in AR */
  var stage = new THREE.Group(); scene.add(stage);

  /* ---------- the merged project: seaside villa beside the tent ----------
     The tent stays exactly where it was (the rest corner); the villa is a
     real open-source model (Luxury Beach House, CC0) placed on the sand to
     its east, pool deck facing the sea. Its glass is made transparent and
     the inside is fitted out: Noush's office downstairs (desks, work-map
     board, shelves) and the living apartment upstairs (bed, sofa,
     kitchenette), so both floors read through the glazing. Everything here
     lives in env, so AR still hides it and shows only the girls in
     Mohamed's real room, exactly as before. */
  var VILLA = { x: 13.5, z: -7.5, rot: -0.38, scale: 0.72 };
  var VILLA_GROUND_Y = 0.65;   /* villa-local floor heights, from the model */
  var VILLA_UPPER_Y = 4.13;
  function villaPoint(lx, ly, lz) {
    var x = lx * VILLA.scale, z = lz * VILLA.scale;
    var c = Math.cos(VILLA.rot), sn = Math.sin(VILLA.rot);
    return new THREE.Vector3(VILLA.x + x * c + z * sn, ly * VILLA.scale,
      VILLA.z - x * sn + z * c);
  }
  var villaGroup = new THREE.Group();
  villaGroup.position.set(VILLA.x, 0, VILLA.z);
  villaGroup.rotation.y = VILLA.rot;
  villaGroup.scale.setScalar(VILLA.scale);
  env.add(villaGroup);
  var villaInterior = new THREE.Group();
  villaInterior.visible = false;   /* shown once the villa model lands */
  villaGroup.add(villaInterior);

  function signTexture(title, sub, bg, fg) {
    return canvasTex(1024, 256, function (ctx, w, h) {
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = fg; ctx.lineWidth = 10; ctx.strokeRect(18, 18, w - 36, h - 36);
      ctx.fillStyle = fg; ctx.textAlign = "center"; ctx.direction = "rtl";
      ctx.font = "900 104px 'Segoe UI', Tahoma, sans-serif";
      ctx.fillText(title, w / 2, sub ? 128 : 162);
      if (sub) {
        ctx.font = "700 52px 'Segoe UI', Tahoma, sans-serif";
        ctx.fillText(sub, w / 2, 202);
      }
    });
  }
  function workBoardTexture() {
    return canvasTex(1400, 620, function (ctx, w, h) {
      ctx.fillStyle = "#fdfaf2"; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#1f6f8c"; ctx.fillRect(0, 0, w, 108);
      ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.direction = "rtl";
      ctx.font = "900 64px 'Segoe UI', Tahoma, sans-serif";
      ctx.fillText("خريطة الشغل — مكتب نَوش", w / 2, 76);
      var cols = [
        ["البحث عن شغل", "أسونا: كل المنصات", "هيناتا: متابعة المنصات", "ساكورا: التقديمات"],
        ["تقديمات", "KBR: اتبعت واتأكد", "Qiddiya: اتبعت واتأكد", "Egis: انتهت"],
        ["الكويست والـ3D", "نَوش: الموديل الجديد خلص", "البنات: واحدة كل يوم", "ريم: المهام والجدول"]
      ];
      cols.forEach(function (col, ci) {
        var x = w - (ci + 0.5) * (w / 3);
        ctx.fillStyle = ["#c96f4a", "#2a8f86", "#7a5aa8"][ci];
        ctx.font = "900 50px 'Segoe UI', Tahoma, sans-serif";
        ctx.fillText(col[0], x, 196);
        ctx.fillStyle = "#274b5c";
        ctx.font = "700 42px 'Segoe UI', Tahoma, sans-serif";
        for (var i = 1; i < col.length; i++) ctx.fillText(col[i], x, 196 + i * 96);
        if (ci < 2) {
          ctx.strokeStyle = "rgba(31,111,140,.25)"; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(w - (ci + 1) * (w / 3), 150);
          ctx.lineTo(w - (ci + 1) * (w / 3), h - 40); ctx.stroke();
        }
      });
    });
  }
  (function buildVillaInterior() {
    var wallMat = mat(0xf3e9d7, 0.95);
    var floorWood = mat(0xb98a5a, 0.8);
    var teal = mat(0x1f7a80, 0.75), cream = mat(0xf7f1e3, 0.9);
    var pink = mat(0xf2a7bb, 0.9), dark = mat(0x2c3e46, 0.6);
    function box(w, h, d, material, x, y, z, parent) {
      var m = rbox(w, h, d, Math.min(0.05, h * 0.3), material);
      m.position.set(x, y, z); m.castShadow = false;
      (parent || villaInterior).add(m);
      return m;
    }
    function plane(w, h, material, x, y, z) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
      m.position.set(x, y, z); m.receiveShadow = true;
      villaInterior.add(m);
      return m;
    }
    /* floors + back walls (the model is an exterior shell with glass all
       round; these give the office and apartment their inside faces) */
    [VILLA_GROUND_Y, VILLA_UPPER_Y].forEach(function (fy, fi) {
      var floor = plane(11.6, 8.1, fi ? mat(0xc9a06c, 0.85) : floorWood, -1.1, fy + 0.02, -3.85);
      floor.rotation.x = -Math.PI / 2;
      var wall = plane(11.6, 3.0, wallMat, -1.1, fy + 1.5, -7.82);
      wall.receiveShadow = true;
      var side = plane(8.1, 3.0, mat(0xeaddc6, 0.95), -6.85, fy + 1.5, -3.85);
      side.rotation.y = Math.PI / 2;
    });
    /* office sign + work-map board on the back wall */
    plane(4.6, 1.15, new THREE.MeshBasicMaterial({ map: signTexture("مكتب نَوش", "تحت — وقت الشغل", "#1f6f8c", "#ffffff") }),
      -1.1, VILLA_GROUND_Y + 2.62, -7.78);
    plane(6.4, 2.83, new THREE.MeshBasicMaterial({ map: workBoardTexture() }),
      -1.6, VILLA_GROUND_Y + 1.62, -7.76);
    plane(4.6, 1.15, new THREE.MeshBasicMaterial({ map: signTexture("شقة المعيشة", "فوق — وقت الراحة والنوم", "#8a5a7a", "#ffffff") }),
      -1.1, VILLA_UPPER_Y + 2.62, -7.78);

    /* desks with monitors and chairs: Noush centre, Asuna and Rem beside */
    function desk(x, screenColor) {
      var g = new THREE.Group(); g.position.set(x, VILLA_GROUND_Y, -2.55);
      villaInterior.add(g);
      box(2.5, 0.1, 1.05, mat(0xe8dcc4, 0.7), 0, 1.02, 0, g).castShadow = true;
      box(2.3, 0.85, 0.08, teal, 0, 0.52, -0.42, g);
      [-1.12, 1.12].forEach(function (lx) {
        var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.0, 8), dark);
        leg.position.set(lx, 0.5, 0.4); g.add(leg);
      });
      var screen = box(1.15, 0.72, 0.05, dark, -0.25, 1.52, -0.28, g);
      screen.rotation.x = -0.06;
      var glow = new THREE.Mesh(new THREE.PlaneGeometry(1.03, 0.6),
        new THREE.MeshBasicMaterial({ color: screenColor }));
      glow.position.set(-0.25, 1.52, -0.25); glow.rotation.x = -0.06; g.add(glow);
      box(0.85, 0.04, 0.3, cream, -0.25, 1.09, 0.18, g);
      box(0.5, 0.35, 0.06, mat(0xffb454, 0.7), 0.82, 1.28, -0.3, g).rotation.x = -0.12;
      /* chair behind the desk, where she stands to work */
      var chair = new THREE.Group(); chair.position.set(0, 0, -1.25); g.add(chair);
      box(0.78, 0.1, 0.72, teal, 0, 0.62, 0, chair);
      box(0.78, 0.95, 0.1, teal, 0, 1.2, -0.36, chair).rotation.x = 0.1;
      var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.58, 8), dark);
      stem.position.y = 0.3; chair.add(stem);
      var base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.06, 16), dark);
      base.position.y = 0.04; chair.add(base);
      /* pendant lamp over the desk */
      var cord = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.75, 6), dark);
      cord.position.set(x, VILLA_GROUND_Y + 2.62, -2.55); villaInterior.add(cord);
      var shade = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.34, 18, 1, true), mat(0xffb454, 0.55));
      shade.position.set(x, VILLA_GROUND_Y + 2.18, -2.55); villaInterior.add(shade);
      var bulb = ball(0.09, mat(0xffe2b0, 0.4, 0, { emissive: new THREE.Color(0xffc478), emissiveIntensity: 1.4 }));
      bulb.castShadow = false;
      bulb.position.set(x, VILLA_GROUND_Y + 2.06, -2.55); villaInterior.add(bulb);
    }
    desk(-4.8, 0x9fe8dc); desk(-1.6, 0xffe0ae); desk(1.6, 0xbcd8ff);
    /* office rug, shelf of binders, plant */
    var rugO = new THREE.Mesh(new THREE.CircleGeometry(2.5, 36), mat(0x2a8f86, 0.95));
    rugO.rotation.x = -Math.PI / 2; rugO.position.set(-1.6, VILLA_GROUND_Y + 0.05, -3.4);
    rugO.receiveShadow = true; villaInterior.add(rugO);
    [0.7, 1.55, 2.4].forEach(function (sy) {
      box(2.6, 0.07, 0.42, floorWood, 3.4, VILLA_GROUND_Y + sy, -7.5);
    });
    for (var bi2 = 0; bi2 < 14; bi2++) {
      var shelfY = [0.7, 1.55, 2.4][bi2 % 3];
      box(0.16, 0.62, 0.34, mat([0xc96f4a, 0x2a8f86, 0xe8b06a, 0x5f8dff, 0xff5f8f][bi2 % 5], 0.8),
        2.35 + (bi2 % 5) * 0.42 + Math.floor(bi2 / 5) * 0.1, VILLA_GROUND_Y + shelfY + 0.35, -7.5);
    }
    function plant(x, y, z, s) {
      var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26 * s, 0.2 * s, 0.45 * s, 12), mat(0xc96f4a, 0.85));
      pot.position.set(x, y + 0.23 * s, z); villaInterior.add(pot);
      for (var i = 0; i < 5; i++) {
        var leaf = ball(0.3 * s, bushMats[i % 3], 0.75, 1.25, 0.75);
        leaf.castShadow = false;
        leaf.position.set(x + Math.sin(i * 1.26) * 0.2 * s, y + (0.75 + (i % 2) * 0.22) * s,
          z + Math.cos(i * 1.26) * 0.2 * s);
        leaf.rotation.z = Math.sin(i * 1.26) * 0.4;
        villaInterior.add(leaf);
      }
    }
    plant(-6.1, VILLA_GROUND_Y, -1.2, 1.25);
    plant(4.0, VILLA_GROUND_Y, -1.1, 1.1);
    plant(-6.1, VILLA_UPPER_Y, -1.2, 1.15);

    /* upstairs apartment: bed with pink bows blanket, sofa, kitchenette */
    var bed = new THREE.Group(); bed.position.set(-4.6, VILLA_UPPER_Y, -5.6);
    villaInterior.add(bed);
    box(2.3, 0.42, 3.6, floorWood, 0, 0.28, 0, bed).castShadow = true;
    box(2.3, 1.25, 0.14, floorWood, 0, 0.85, -1.82, bed);
    box(2.14, 0.34, 3.44, cream, 0, 0.66, 0, bed);
    box(2.2, 0.2, 2.35, pink, 0, 0.8, 0.52, bed);
    box(2.2, 0.12, 0.55, mat(0xffffff, 0.95), 0, 0.88, -0.72, bed);
    [-0.55, 0.55].forEach(function (px) {
      var pillow = box(0.92, 0.24, 0.62, mat(0xffffff, 0.95), px, 0.92, -1.35, bed);
      pillow.rotation.x = -0.18;
    });
    var sofa = new THREE.Group(); sofa.position.set(0.4, VILLA_UPPER_Y, -4.9);
    villaInterior.add(sofa);
    box(3.1, 0.55, 1.25, teal, 0, 0.42, 0, sofa).castShadow = true;
    box(3.1, 1.0, 0.32, teal, 0, 0.95, -0.52, sofa);
    [-1.42, 1.42].forEach(function (ax) { box(0.34, 0.85, 1.25, teal, ax, 0.72, 0, sofa); });
    [-0.75, 0.75].forEach(function (cx) { box(1.32, 0.22, 1.05, cream, cx, 0.78, 0.05, sofa); });
    box(0.62, 0.62, 0.18, mat(0xffb454, 0.9), -0.95, 1.0, -0.3, sofa).rotation.z = 0.16;
    box(0.62, 0.62, 0.18, pink, 0.95, 1.0, -0.3, sofa).rotation.z = -0.14;
    box(1.7, 0.09, 0.85, floorWood, 0.4, VILLA_UPPER_Y + 0.52, -3.15);
    [-0.72, 0.72].forEach(function (lx) {
      box(0.09, 0.5, 0.09, dark, 0.4 + lx, VILLA_UPPER_Y + 0.26, -3.15);
    });
    var rugH = new THREE.Mesh(new THREE.CircleGeometry(2.3, 36), mat(0xe8b7c6, 0.95));
    rugH.rotation.x = -Math.PI / 2; rugH.position.set(-0.6, VILLA_UPPER_Y + 0.05, -3.6);
    rugH.receiveShadow = true; villaInterior.add(rugH);
    /* kitchenette along the timber-wing side */
    box(0.95, 1.25, 4.6, cream, 4.05, VILLA_UPPER_Y + 0.63, -5.2);
    box(1.05, 0.09, 4.7, dark, 4.05, VILLA_UPPER_Y + 1.3, -5.2);
    box(0.9, 1.05, 4.6, mat(0xd9c8a8, 0.85), 4.1, VILLA_UPPER_Y + 2.35, -5.2);
    box(1.0, 2.5, 1.0, mat(0xb9c6cc, 0.35, 0.5), 4.0, VILLA_UPPER_Y + 1.25, -1.9);
    /* floor lamp + wall art */
    var lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.1, 8), dark);
    lampPole.position.set(2.6, VILLA_UPPER_Y + 1.05, -5.9); villaInterior.add(lampPole);
    var lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.55, 18, 1, true),
      mat(0xffe2b0, 0.7, 0, { emissive: new THREE.Color(0xffc478), emissiveIntensity: 0.55 }));
    lampShade.position.set(2.6, VILLA_UPPER_Y + 2.25, -5.9); villaInterior.add(lampShade);
    [[-4.6, 0x9fd8e8], [0.4, 0xf2c6d4]].forEach(function (art) {
      box(1.7, 1.25, 0.07, floorWood, art[0], VILLA_UPPER_Y + 1.85, -7.74);
      plane(1.5, 1.05, new THREE.MeshBasicMaterial({ color: art[1] }),
        art[0], VILLA_UPPER_Y + 1.85, -7.69);
    });
  })();

  /* load the villa model itself. The model is a closed exterior shell, so
     its front wall and glazing are clipped away at the glass line (a
     dollhouse opening) and the remaining glass goes transparent: the office
     downstairs and the apartment upstairs, with the girls working and
     resting in them, read clearly from the beach and in VR. */
  var villaClipPlane = (function () {
    var front = new THREE.Vector3(Math.sin(VILLA.rot), 0, Math.cos(VILLA.rot));
    var point = villaPoint(0, 0, -2.05);
    return new THREE.Plane(front.clone().negate(), front.dot(point));
  })();
  var villaReady = false;
  if (!real360Mode && THREE.GLTFLoader) {
    new THREE.GLTFLoader().load(window.__D[0], function (gltf) {
      gltf.scene.traverse(function (obj) {
        if (!obj.isMesh) return;
        /* only the big shell pieces cast: keeps the Quest GPU happy */
        if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
        obj.castShadow = obj.geometry.boundingSphere.radius > 1.6;
        obj.receiveShadow = true;
        var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(function (m) {
          if (!m) return;
          if (m.name.indexOf("window_glass") !== -1) {
            m.transparent = true; m.opacity = 0.16; m.depthWrite = false;
            m.side = THREE.DoubleSide;
            m.clippingPlanes = [villaClipPlane];
            obj.castShadow = false; obj.renderOrder = 5;
          } else if (m.name.indexOf("glint") !== -1) {
            m.transparent = true; m.opacity = 0.35; m.depthWrite = false;
            m.clippingPlanes = [villaClipPlane];
            obj.castShadow = false; obj.renderOrder = 6;
          } else if (m.name.indexOf("body_pbr") !== -1) {
            m.side = THREE.DoubleSide;   /* inside faces of the shell */
            m.clippingPlanes = [villaClipPlane];
          } else if (m.name.indexOf("railing_glass") !== -1 ||
                     m.name.indexOf("frame_dark") !== -1) {
            m.clippingPlanes = [villaClipPlane];
          }
          if ("envMapIntensity" in m) m.envMapIntensity = 0.5;
        });
      });
      villaGroup.add(gltf.scene);
      villaInterior.visible = true;
      villaReady = true;
    }, undefined, function (err) {
      console.warn("[villa] model failed to load", err);
      showToast("موديل الفيلا ما اتحمّلش المرة دي يا جعلي، الخيمة والشاطئ شغالين زي ما هما، وجرّب تحدّث الصفحة.", 7000);
    });
  }



  /* ---------- the real 3D character ----------
     The v2 avatar model travels embedded as base64 in sidecar scripts,
     which the single-file export inlines as data URIs (same as the
     three.js bundle). (Never write an asset path in a comment here: the
     exporter replaces every occurrence of the path with the whole file,
     duplicating it.) It is split into parts under 1.4 MB so every
     published file fits GitHub's per-file upload limit. Generated from
     her avatar photo and rigged with a 23-joint Mixamo skeleton (1.67 m,
     faces +Z, origin at the floor): dark skin, long black hair flowing
     to one side, beige fringed outfit, turquoise necklace, red
     armbands, bare feet. She loads in the background while the
     avatar-photo hologram (the default) is already on stage; her feet
     sit 4.5 cm under the origin in Idle/Wave, so she is lifted by that
     much. Her friends are famous anime girls (Nami, Hinata, Erza, Nico
     Robin, Boa Hancock, Sakura, Rias, Asuna, Rem) as full-body hologram
     cut-outs in two-piece swimwear, each with her own height, build,
     skin and hair, strolling around the tent, waterfall and sea. */
  var modelGroup = new THREE.Group();
  modelGroup.position.set(0, 0, 0.2);
  modelGroup.visible = real360Mode;  /* saved Rashida shows once loaded in real360 */
  stage.add(modelGroup);
  var modelBlobShadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32),
    new THREE.MeshBasicMaterial({ map: dotTex, color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
  modelBlobShadow.rotation.x = -Math.PI / 2;
  modelBlobShadow.position.y = 0.045;
  modelBlobShadow.scale.set(1.3, 0.9, 1);
  modelGroup.add(modelBlobShadow);
  var modelReady = false, modelFailed = false, modelPending = false;
  var modelMixer = null, modelActions = {}, modelCurrent = null, modelCurrentName = "";
  var danceClipName = "Dance (groove)", danceFlip = false;
  var modelWaveDone = false, idleVariantFlip = false, nextIdleVariantAt = Infinity;
  var modelStatusEl = document.getElementById("modelStatus");
  var modelStatusText = document.getElementById("modelStatusText");
  var modelStatusTimer = null;
  function setModelStatus(text, state, autoHide) {
    if (!modelStatusEl) return;
    modelStatusText.textContent = text;
    modelStatusEl.className = "model-status" + (state ? " " + state : "");
    clearTimeout(modelStatusTimer);
    if (autoHide) modelStatusTimer = setTimeout(function () {
      modelStatusEl.classList.add("hide");
    }, 2800);
  }
  function modelPlay(name, once) {
    if (!modelReady || !modelActions[name]) return;
    if (modelCurrentName === name && modelCurrent && modelCurrent.isRunning()) return;
    var next = modelActions[name];
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = !!once;
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    next.fadeIn(0.35);
    next.play();
    if (modelCurrent && modelCurrent !== next) modelCurrent.fadeOut(0.35);
    modelCurrent = next;
    modelCurrentName = name;
  }

  /* main character install: the avatar model, her own outfit untouched */
  function installMainModel(model, clips) {
    model.scale.setScalar(1);        /* 1.67 m already: level with his eyes */
    model.position.y = 0.01;         /* Rodin feet at origin */
    model.traverse(function (obj) {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = false;
      obj.frustumCulled = false;   /* skinned bounds would cull her mid-dance */
      var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(function (m) {
        if (!m) return;
        if (m.transparent) m.depthWrite = false;
        if ("envMapIntensity" in m) m.envMapIntensity = 0.55;
      });
    });
    modelGroup.add(model);
    modelMixer = new THREE.AnimationMixer(model);
    modelActions = {};
    clips.forEach(function (clip) {
      modelActions[clip.name] = modelMixer.clipAction(clip);
    });
    modelMixer.addEventListener("finished", function (e) {
      var finishedName = e.action.getClip().name;
      if (finishedName === "Wave") modelWaveDone = true;
      if (modelCurrentName === finishedName && charMode === "3d") {
        modelPlay("Idle", false);
        nextIdleVariantAt = elapsed + 9 + Math.random() * 8;
      }
    });
    modelReady = true;
    setModelStatus("موديل رشيدة المحفوظ جاهز",
      "ready", true);
    modelPlay("Idle", false);
    nextIdleVariantAt = elapsed + 11;
    if (modelPending) {
      modelPending = false;
      setCharMode("3d", true);
    } else if (charMode === "3d") {
      modelGroup.visible = true;
    }
  }
  function onAvatarLoaded(gltf) {
    installMainModel(gltf.scene, gltf.animations);
  }
  function onAvatarError(err) {
    console.warn("[model] avatar 3D character failed to load", err);
    modelFailed = true;
    setModelStatus("الموديل الـ3D ما اتحمّلش، صورتي الرسمية شغالة زي ما هي", "error", true);
    if (modelPending || charMode === "3d") {
      modelPending = false;
      setCharMode("photo", false);
      say("معلش يا جعلي، الموديل الـ3D ما اتحمّلش المرة دي، ففضلت قدامك بصورتي الرسمية الهولوجرام.");
    }
  }
  function parseGlbB64(globalName, onLoad, onError) {
    if (!window[globalName] || !THREE.GLTFLoader) { onError("model data missing"); return; }
    try {
      var bin = atob(window[globalName]);
      window[globalName] = null;
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      new THREE.GLTFLoader().parse(bytes.buffer, "", onLoad, onError);
    } catch (e) { onError(e); }
  }
  function loadRealModel() {
    setModelStatus("بنجهّز موديل نَوش الـ3D…", "", false);
    /* let the hologram paint and move first, then decode + parse */
    setTimeout(function () {
      parseGlbB64("SAHIB_AVATAR_GLB_B64", onAvatarLoaded, onAvatarError);
    }, 450);
  }
  /* per-frame: pick her clip from the shared wave/dance timers, crossfade,
     and let her look around or talk now and then while she stands idle */
  function updateRealModel(t, dt, mainMode) {
    if (!modelReady || !modelMixer) return;
    if (mainMode === "walk") {
      if (modelActions["Walk"]) modelPlay("Walk", false);
      else modelPlay("Idle", false);
    } else if (mainMode === "dance") {
      modelPlay(danceClipName, false);
    } else if (mainMode === "wave") {
      if (!modelWaveDone) modelPlay("Wave", true);
    } else if (modelCurrentName !== "Idle" && modelCurrentName !== "Look around" && modelCurrentName !== "Talk") {
      modelPlay("Idle", false);
    } else if (modelCurrentName === "Idle" && t > nextIdleVariantAt &&
               (modelActions["Look around"] || modelActions["Talk"])) {
      idleVariantFlip = !idleVariantFlip;
      modelPlay(idleVariantFlip && modelActions["Look around"] ? "Look around" : "Talk", true);
      nextIdleVariantAt = t + 18 + Math.random() * 10;
    }
    modelMixer.update(dt * (reduced ? 0.5 : 1));
    modelBlobShadow.material.opacity = arActive ? 0.45 : 0.3;
  }

  /* ---------- option 2: multi-angle hologram of the original avatar ----------
     Four cut-outs of the same character (front / left side / back / mirrored
     right side; green-screen originals chroma-keyed to transparent WebP at
     build time) stand at natural height on segmented planes. The planes yaw
     to face Mohamed while their opacities crossfade by the angle he views
     her from, so walking around her in VR/AR (or orbiting on screen) swaps
     front -> side -> back like a hologram. Vertices sway, breathe and
     flutter (hair side) in the vertex shader; an additive halo copy and a
     floor ring give the hologram touch. The front plane casts the real
     silhouette shadow in the tent and in AR. */
  var charMode = real360Mode ? "3d" : "photo"; /* saved Rashida 3D is main in real360; hologram toggle remains */
  /* where Rashida is in the merged project, and what she wears there:
     office downstairs in the secretary outfit, apartment upstairs in the
     white pajama with pink bows at night, beach after work in the beige
     fringed outfit (the original multi-angle avatar hologram) */
  var currentZone = "beach";        /* "office" | "home" | "beach" */
  var mainBaseY = 0;                /* floor height under her feet */
  var mainBaseYaw = 0;              /* the way she faces in her zone */
  var mainPos = new THREE.Vector3(0, 0, 0.2);
  var zoneManual = false;           /* Mohamed sent her somewhere himself */
  var photoGroup = new THREE.Group();
  photoGroup.position.set(0, 0, 0.2);
  photoGroup.visible = !real360Mode;
  stage.add(photoGroup);
  var photoInner = new THREE.Group();
  photoGroup.add(photoInner);
  var photoUniforms = {
    uTime: { value: 0 }, uWave: { value: 0 }, uDance: { value: 0 }
  };
  function photoMaterial(tex, glow) {
    var m = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, alphaTest: 0.02, depthWrite: false,
      side: THREE.DoubleSide, toneMapped: false, opacity: 0
    });
    if (glow) {
      m.blending = THREE.AdditiveBlending;
      m.color.set(0x86e8ff);
    }
    m.onBeforeCompile = function (shader) {
      shader.uniforms.uTime = photoUniforms.uTime;
      shader.uniforms.uWave = photoUniforms.uWave;
      shader.uniforms.uDance = photoUniforms.uDance;
      shader.vertexShader = "uniform float uTime;\nuniform float uWave;\nuniform float uDance;\n" +
        shader.vertexShader.replace("#include <begin_vertex>", [
          "#include <begin_vertex>",
          "float ph = uv.y;",
          "float swayAmp = 0.016 * (1.0 + uDance * 2.4 + uWave * 0.7);",
          "transformed.x += sin(uTime * 1.5 + ph * 2.4) * swayAmp * ph * ph;",
          "transformed.x += sin(uTime * 7.0) * 0.012 * uWave * ph;",
          "float hairMask = smoothstep(0.5, 0.95, uv.x) * smoothstep(0.4, 0.62, uv.y) * (1.0 - smoothstep(0.9, 1.0, uv.y));",
          "transformed.z += sin(uTime * 3.1 + uv.x * 10.0 + uv.y * 6.0) * 0.04 * hairMask * (0.55 + uWave * 0.9 + uDance * 1.7);",
          "float breath = sin(uTime * 1.65);",
          "transformed.z += breath * 0.008 * exp(-pow((uv.y - 0.74) * 5.0, 2.0));",
          "transformed.x *= 1.0 + breath * 0.007 * exp(-pow((uv.y - 0.74) * 6.0, 2.0));"
        ].join("\n"));
    };
    m.customProgramCacheKey = function () { return "sahib-photo"; };
    return m;
  }
  var PHOTO_H = 1.7;
  var photoViews = [];
  var photoMats = [];
  /* cut-outs embedded as data URIs so the exported single file (GitHub
     Pages) carries the hologram with it, no sidecar assets to lose */
  var AVATAR_FRONT = window.__D[1];
  var officialImg = document.getElementById("rashida-official-img");
  if (officialImg) officialImg.src = AVATAR_FRONT; /* official copy-paste, untouched */
  /* outfit holograms chosen by Mohamed (Option 1 side each; back = companion
     Option 2 for secretary/beige; pajama set had no true back, side reused) */
  var OUTFITS = {
    office: [ {src:window.__D[40],aspect:0.4551,angle:0}, {src:window.__D[41],aspect:0.4736,angle:Math.PI/2}, {src:window.__D[42],aspect:0.3867,angle:Math.PI}, {src:window.__D[41],aspect:0.4736,angle:-Math.PI/2,mirror:true} ],
    beach:  [ {src:window.__D[43],aspect:0.4561,angle:0}, {src:window.__D[44],aspect:0.4180,angle:Math.PI/2}, {src:window.__D[45],aspect:0.4775,angle:Math.PI}, {src:window.__D[44],aspect:0.4180,angle:-Math.PI/2,mirror:true} ],
    home:   [ {src:window.__D[46],aspect:0.4551,angle:0}, {src:window.__D[47],aspect:0.4268,angle:Math.PI/2}, {src:window.__D[48],aspect:0.4268,angle:Math.PI}, {src:window.__D[47],aspect:0.4268,angle:-Math.PI/2,mirror:true} ]
  };
  OUTFITS.party = OUTFITS.beach;
  Object.keys(OUTFITS).forEach(function (zoneKey) {
    if (zoneKey === "party") return;
    OUTFITS[zoneKey].forEach(function (def) {
      var tex = new THREE.TextureLoader().load(def.src);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      if (def.mirror) { tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = -1; }
      var w = PHOTO_H * def.aspect;
      var geo = new THREE.PlaneGeometry(w, PHOTO_H, 32, 48);
      var mat = photoMaterial(tex, false), glowMat = photoMaterial(tex, true);
      photoMats.push(mat);
      var mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, PHOTO_H / 2, 0); mesh.renderOrder = 3; mesh.visible = false;
      if (def.angle === 0) { mesh.castShadow = true; mesh.customDepthMaterial = new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map:tex,alphaTest:0.4}); }
      photoInner.add(mesh);
      var glow = new THREE.Mesh(geo, glowMat);
      glow.position.set(0, PHOTO_H / 2, -0.012); glow.scale.set(1.045,1.02,1); glow.renderOrder = 2; glow.visible = false;
      photoInner.add(glow);
      photoViews.push({zone:zoneKey, mat:mat, glowMat:glowMat, mesh:mesh, glow:glow, angle:def.angle});
    });
  });
  var outfitViews = {};
  var photoShadow = new THREE.Mesh(new THREE.CircleGeometry(0.52, 32),
    new THREE.MeshBasicMaterial({ map: dotTex, color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
  photoShadow.rotation.x = -Math.PI / 2;
  photoShadow.position.y = 0.045;
  photoShadow.scale.set(1.25, 0.8, 1);
  photoGroup.add(photoShadow);
  var holoRing = new THREE.Mesh(new THREE.RingGeometry(0.44, 0.52, 56),
    new THREE.MeshBasicMaterial({ color: 0x37e0d8, transparent: true, opacity: 0.3,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  holoRing.rotation.x = -Math.PI / 2;
  holoRing.position.y = 0.055;
  holoRing.renderOrder = 2;
  photoGroup.add(holoRing);
  loadRealModel();                  /* background: hologram is already up */

  function animatePhoto(t, dt, mode, calm, relYaw) {
    var waving = mode === "wave", dancing = mode === "dance";
    photoUniforms.uTime.value = t;
    var k = 1 - Math.exp(-dt * 5);
    photoUniforms.uWave.value += ((waving ? 1 : 0) - photoUniforms.uWave.value) * k;
    photoUniforms.uDance.value += ((dancing ? 1 : 0) - photoUniforms.uDance.value) * k;
    /* planes yaw to face Mohamed; image content crossfades by viewing angle */
    var dyaw = ((relYaw - photoInner.rotation.y) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
    photoInner.rotation.y += dyaw * Math.min(1, dt * 14);
    var glowPulse = 0.85 + Math.sin(t * 2.4) * 0.15;
    /* outfit by schedule/zone (office=secretary 8-17, beach=beige 17-23,
       home=pajama 23-8); views crossfade front/side/back by viewing angle.
       Official copy-paste image element stays untouched. */
    photoViews.forEach(function (v) {
      var on = (v.zone === currentZone) || (currentZone === "party" && v.zone === "beach");
      if (!on) { v.mesh.visible = false; v.glow.visible = false; return; }
      var diff = ((relYaw - v.angle) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      var w = Math.max(0, 1 - Math.abs(diff) / (Math.PI / 2));
      w = w * w * (3 - 2 * w);
      v.mat.opacity = w; v.mesh.visible = w > 0.003;
      v.glowMat.opacity = 0.12 * glowPulse * w; v.glow.visible = w > 0.003;
    });
    var hop = 0, tilt = Math.sin(t * 0.55) * 0.018 * calm, sx = 1, sy = 1 + Math.sin(t * 1.65) * 0.006 * calm;
    var bob = Math.sin(t * 1.65) * 0.008 * calm;
    if (waving) {
      var wp = t - waveStart;
      hop = Math.abs(Math.sin(wp * 7)) * 0.045 * calm;
      tilt = Math.sin(wp * 7) * 0.07 * calm;
      sx = 1 + Math.sin(wp * 14) * 0.02 * calm;
    } else if (dancing) {
      var dp = t - danceStart;
      hop = Math.abs(Math.sin(dp * 6.2)) * 0.11 * calm;
      tilt = Math.sin(dp * 6.2) * 0.09 * calm;
      photoInner.position.x = Math.sin(dp * 3.1) * 0.07 * calm;
      if (dp < 1.4) {
        var e = dp / 1.4, ease = e < 0.5 ? 2 * e * e : 1 - Math.pow(-2 * e + 2, 2) / 2;
        var flip = Math.cos(ease * Math.PI * 2);
        sx = (flip < 0 ? -1 : 1) * Math.max(Math.abs(flip), 0.07);
      } else {
        sx = 1 + Math.sin(dp * 6.2) * 0.035 * calm;
      }
      sy = 1 + Math.sin(dp * 12.4) * 0.02 * calm;
    }
    if (!dancing) photoInner.position.x *= 0.85;
    photoGroup.position.y = mainBaseY + bob + hop;
    photoGroup.rotation.z = tilt;
    photoInner.scale.set(sx, sy, 1);
    var sh = 1 - hop * 1.1;
    photoShadow.scale.set(1.25 * sh, 0.8 * sh, 1);
    photoShadow.material.opacity = arActive ? 0.45 : 0.3;
    var ringPulse = 1 + Math.sin(t * 2.2) * 0.05;
    holoRing.scale.set(ringPulse, ringPulse, 1);
    holoRing.material.opacity = 0.24 + Math.sin(t * 2.2) * 0.09;
  }

  /* ---------- her friends: famous anime girls as hologram cut-outs ----------
     Full-body generated portraits (same style as Sahib's reference pose),
     chroma-keyed to transparent cut-outs, each in a two-piece bikini in
     her own colors and with her own height and build: tall and curvy
     Hancock and Rias, elegant Robin, athletic Erza, slender Asuna and
     Nami, soft Hinata, petite Sakura and Rem. Each girl is a multi-angle
     hologram exactly like Sahib's: front / left-facing side / back /
     mirrored side cut-outs on billboard planes whose opacities crossfade
     by the angle Mohamed views her from relative to the way she faces.
     Walking, she faces her walking direction, so strolling sideways past
     him shows her profile, walking away shows her back, and coming
     toward him shows her front; pausing to wave or dance she turns to
     face him. They sway and breathe in the vertex shader, stroll their
     paths around the tent, waterfall and sea, and join the greeting and
     the dance. Blob shadow + hologram ring at their feet; no cast
     shadows, so nine of them stay light on the Quest GPU. */
  var friends = [];
  var namiFriend = null; /* Nami: realistic 3D model replaces her hologram */
  var robinFriend = null; /* Robin: realistic 3D model replaces her hologram */
  var friendMats = [];
  var friendTime = { value: 0 };
  function animeMaterial(tex, glowColor, phase) {
    var m = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, alphaTest: 0.02, depthWrite: false,
      side: THREE.DoubleSide, toneMapped: false
    });
    var uniforms = {
      uTime: friendTime, uWave: { value: 0 }, uDance: { value: 0 },
      uPhase: { value: phase }
    };
    if (glowColor) {
      m.blending = THREE.AdditiveBlending;
      m.color.set(glowColor);
      m.opacity = 0.16;
    }
    m.onBeforeCompile = function (shader) {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uWave = uniforms.uWave;
      shader.uniforms.uDance = uniforms.uDance;
      shader.uniforms.uPhase = uniforms.uPhase;
      shader.vertexShader = "uniform float uTime;\nuniform float uWave;\nuniform float uDance;\nuniform float uPhase;\n" +
        shader.vertexShader.replace("#include <begin_vertex>", [
          "#include <begin_vertex>",
          "float ph = uv.y;",
          "float swayAmp = 0.014 * (1.0 + uDance * 2.6 + uWave * 0.8);",
          "transformed.x += sin(uTime * 1.5 + uPhase + ph * 2.4) * swayAmp * ph * ph;",
          "transformed.x += sin(uTime * 7.0 + uPhase) * 0.011 * uWave * ph;",
          "transformed.z += sin(uTime * 2.6 + uPhase + uv.x * 9.0 + uv.y * 5.0) * 0.03 * ph * (0.5 + uWave * 0.8 + uDance * 1.6);",
          "float breath = sin(uTime * 1.65 + uPhase);",
          "transformed.z += breath * 0.007 * exp(-pow((uv.y - 0.74) * 5.0, 2.0));",
          "transformed.x *= 1.0 + breath * 0.006 * exp(-pow((uv.y - 0.74) * 6.0, 2.0));"
        ].join("\n"));
    };
    m.customProgramCacheKey = function () { return "anime-hologram"; };
    m.userData.uniforms = uniforms;
    return m;
  }
  function addFriend(def, path, speed, dist) {
    var group = new THREE.Group();
    var inner = new THREE.Group();
    group.add(inner);
    /* four hologram views like Sahib's: the generated side profile faces
       left, so it is the view from her left (relative angle +90deg); the
       mirrored copy covers her right side. Only the two views nearest
       the viewing angle are ever visible, the rest are switched off. */
    var views = [];
    [
      { src: def.src, aspect: def.aspect, angle: 0 },
      { src: def.side, aspect: def.sideAspect, angle: Math.PI / 2 },
      { src: def.back, aspect: def.backAspect, angle: Math.PI },
      { src: def.side, aspect: def.sideAspect, angle: -Math.PI / 2, mirror: true }
    ].forEach(function (vdef, vi) {
      var tex = new THREE.TextureLoader().load(vdef.src);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      if (vdef.mirror) { tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = -1; }
      var geo = new THREE.PlaneGeometry(def.height * vdef.aspect, def.height, 16, 24);
      var mat = animeMaterial(tex, null, def.phase);
      var glowMat = animeMaterial(tex, def.glow, def.phase);
      friendMats.push(mat);
      var mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = def.height / 2;
      mesh.renderOrder = 3;
      mesh.visible = vi === 0;
      inner.add(mesh);
      var glow = new THREE.Mesh(geo, glowMat);
      glow.position.set(0, def.height / 2, -0.012);
      glow.scale.set(1.05, 1.02, 1);
      glow.renderOrder = 2;
      glow.visible = vi === 0;
      inner.add(glow);
      views.push({ mat: mat, glowMat: glowMat, mesh: mesh, glow: glow, angle: vdef.angle });
    });
    var shadow = new THREE.Mesh(new THREE.CircleGeometry(0.4, 28),
      new THREE.MeshBasicMaterial({ map: dotTex, color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.045;
    shadow.scale.set(1.2, 0.8, 1);
    group.add(shadow);
    var ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.41, 44),
      new THREE.MeshBasicMaterial({ color: def.glow, transparent: true, opacity: 0.3,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.055;
    ring.renderOrder = 2;
    group.add(ring);
    stage.add(group);
    var friendObj = { name: def.name, role: def.role || "", zone: def.zone || "beach",
      baseY: def.baseY || 0, group: group, inner: inner, views: views,
      shadow: shadow, ring: ring, path: path, speed: speed, dist: dist, dir: 1,
      walkPhase: Math.random() * 6, pauseUntil: 0,
      nextPause: 7 + friends.length * 3.1, heading: 0, facing: null, yaw: 0, phase: def.phase };
    friends.push(friendObj);
    if (def.model3d === "nami") namiFriend = friendObj;
    if (def.model3d === "robin") robinFriend = friendObj;
  }
  /* Nami (One Piece): turquoise bikini, straw hat, loops around the tent */
  addFriend({ name: "نامي", role: "الملفات المحفوظة", zone: "beach", model3d: "nami", src: window.__D[6], side: window.__D[7], back: window.__D[8], aspect: 0.400, sideAspect: 0.342, backAspect: 0.422, height: 1.66, glow: 0xffa04d, phase: 0.0 },
    { type: "ellipse", cx: 0, cz: -0.6, rx: 5.9, rz: 2.7 }, 0.62, 13.5);
  /* Hinata: platforms watch, upstairs in the apartment */
  addFriend({ name: "هيناتا", role: "متابعة المنصات", zone: "home", baseY: VILLA_UPPER_Y * VILLA.scale, src: window.__D[9], side: window.__D[10], back: window.__D[11], aspect: 0.452, sideAspect: 0.279, backAspect: 0.463, height: 1.60, glow: 0xb79cff, phase: 1.3 },
    { type: "line", points: [[villaPoint(-5.4, 0, -2.6).x, villaPoint(-5.4, 0, -2.6).z], [villaPoint(-3.4, 0, -2.6).x, villaPoint(-3.4, 0, -2.6).z]] }, 0.34, 0.4);
  /* Erza (Fairy Tail): scarlet bikini, right side toward the beach */
  addFriend({ name: "إرزا", role: "خريطة الشغل", zone: "beach", src: window.__D[12], side: window.__D[13], back: window.__D[14], aspect: 0.373, sideAspect: 0.316, backAspect: 0.382, height: 1.68, glow: 0xff5f6d, phase: 2.6 },
    { type: "line", points: [[6.4, -2.6], [7.0, 0.6], [6.2, 3.8], [4.8, 6.4]] }, 0.66, 3.4);
  /* Nico Robin (One Piece): royal-blue bikini, wide loop around the tent */
  addFriend({ name: "نيكو روبين", role: "القراءة والأرشيف", zone: "beach", model3d: "robin", src: window.__D[15], side: window.__D[16], back: window.__D[17], aspect: 0.450, sideAspect: 0.366, backAspect: 0.444, height: 1.72, glow: 0x5f8dff, phase: 3.9 },
    { type: "ellipse", cx: 0, cz: 0.4, rx: 7.8, rz: 3.4 }, 0.58, 6.0);
  /* Boa Hancock (One Piece): purple bikini, tallest, promenades the shoreline */
  addFriend({ name: "بوا هانكوك", role: "التواصل والعلاقات", zone: "beach", src: window.__D[18], side: window.__D[19], back: window.__D[20], aspect: 0.494, sideAspect: 0.290, backAspect: 0.496, height: 1.78, glow: 0xc77dff, phase: 5.2 },
    { type: "line", points: [[-6.5, 7.8], [-3.0, 8.6], [1.0, 8.2], [4.5, 8.8], [7.0, 7.6]] }, 0.6, 2.0);
  /* Sakura: applications follow-up, upstairs in the apartment */
  addFriend({ name: "ساكورا", role: "متابعة التقديمات", zone: "home", baseY: VILLA_UPPER_Y * VILLA.scale, src: window.__D[21], side: window.__D[22], back: window.__D[23], aspect: 0.410, sideAspect: 0.208, backAspect: 0.423, height: 1.52, glow: 0xff8fb3, phase: 0.7 },
    { type: "line", points: [[villaPoint(0.2, 0, -2.5).x, villaPoint(0.2, 0, -2.5).z], [villaPoint(2.2, 0, -2.5).x, villaPoint(2.2, 0, -2.5).z]] }, 0.36, 0.9);
  /* Rias (High School DxD): black-and-crimson bikini, curvy, left side */
  addFriend({ name: "رياس", role: "تنسيق الفريق", zone: "beach", src: window.__D[24], side: window.__D[25], back: window.__D[26], aspect: 0.493, sideAspect: 0.354, backAspect: 0.425, height: 1.70, glow: 0xff3d5e, phase: 2.0 },
    { type: "line", points: [[-6.8, -4.5], [-5.2, -1.0], [-5.6, 2.5], [-4.2, 5.8]] }, 0.56, 5.0);
  /* Asuna: job search, downstairs in the office behind her desk */
  addFriend({ name: "أسونا", role: "البحث عن وظائف", zone: "office", baseY: VILLA_GROUND_Y * VILLA.scale, src: window.__D[27], side: window.__D[28], back: window.__D[29], aspect: 0.358, sideAspect: 0.313, backAspect: 0.374, height: 1.64, glow: 0xffd166, phase: 3.3 },
    { type: "line", points: [[villaPoint(-5.7, 0, -3.85).x, villaPoint(-5.7, 0, -3.85).z], [villaPoint(-3.9, 0, -3.85).x, villaPoint(-3.9, 0, -3.85).z]] }, 0.34, 0.5);
  /* Rem: tasks and schedule, downstairs in the office behind her desk */
  addFriend({ name: "ريم", role: "المهام والجدول", zone: "office", baseY: VILLA_GROUND_Y * VILLA.scale, src: window.__D[30], side: window.__D[31], back: window.__D[32], aspect: 0.410, sideAspect: 0.194, backAspect: 0.426, height: 1.50, glow: 0x6fc3ff, phase: 4.6 },
    { type: "line", points: [[villaPoint(0.7, 0, -3.85).x, villaPoint(0.7, 0, -3.85).z], [villaPoint(2.5, 0, -3.85).x, villaPoint(2.5, 0, -3.85).z]] }, 0.36, 1.0);

  /* ---------- first real-bodied girl: Grab3D Woman (CC0) ----------
     Realistic woman in a grey sports top and black shorts, rigged
     locally with the same 23-joint skeleton and clips as Rashida's
     model. She stands on the beach near Rashida, idles, and joins
     the greeting wave and the dance. In AR she steps closer so she
     stands on Mohamed's real floor with everyone else. */
  var womanGroup = new THREE.Group();
  womanGroup.position.set(2.3, 0, 2.2);
  womanGroup.rotation.y = 0.35;
  stage.add(womanGroup);
  var womanShadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32),
    new THREE.MeshBasicMaterial({ map: dotTex, color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
  womanShadow.rotation.x = -Math.PI / 2;
  womanShadow.position.y = 0.045;
  womanShadow.scale.set(1.3, 0.9, 1);
  womanGroup.add(womanShadow);
  var womanMixer = null, womanActions = {}, womanCurrent = null, womanCurrentName = "";
  function womanPlay(name, once) {
    if (!womanMixer || !womanActions[name]) return;
    if (womanCurrentName === name && womanCurrent && womanCurrent.isRunning()) return;
    var next = womanActions[name];
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = !!once;
    next.setEffectiveWeight(1);
    next.fadeIn(0.35);
    next.play();
    if (womanCurrent && womanCurrent !== next) womanCurrent.fadeOut(0.35);
    womanCurrent = next;
    womanCurrentName = name;
  }
  function installWoman(model, clips) {
    model.position.y = 0.02;
    model.traverse(function (obj) {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.frustumCulled = false;
      var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(function (m) { if (m && "envMapIntensity" in m) m.envMapIntensity = 0.55; });
    });
    womanGroup.add(model);
    womanMixer = new THREE.AnimationMixer(model);
    clips.forEach(function (clip) { womanActions[clip.name] = womanMixer.clipAction(clip); });
    womanMixer.addEventListener("finished", function (e) {
      if (e.action.getClip().name === "Wave") womanPlay("Idle", false);
    });
    womanPlay("Idle", false);
  }
  (function loadWoman(tries) {
    if (!window.GRAB_WOMAN_GLB_B64 || !THREE.GLTFLoader) {
      if (tries < 40) setTimeout(function () { loadWoman(tries + 1); }, 300);
      return;
    }
    parseGlbB64("GRAB_WOMAN_GLB_B64", function (gltf) {
      installWoman(gltf.scene, gltf.animations);
    }, function (err) { console.warn("[woman] model failed to load", err); });
  })(0);
  function updateWoman(t, dt, mainMode) {
    if (arActive) womanGroup.position.set(1.35, 0, 0.95);
    else if (real360Mode) womanGroup.position.set(2.45, 0, -2.35);
    else womanGroup.position.set(2.3, 0, 2.2);
    if (!womanMixer) return;
    if (mainMode === "dance") womanPlay(danceClipName, false);
    else if (mainMode === "wave") womanPlay("Wave", true);
    else if (womanCurrentName !== "Idle" && womanCurrentName !== "Wave") womanPlay("Idle", false);
    womanMixer.update(dt * (reduced ? 0.5 : 1));
  }


  /* ---------- ordinary extra character: first A-pose model ----------
     Mohamed's clarification (18 Dec 2026): the first model we made
     stays in the tent as an ordinary character who moves around,
     while the curvy v7 model is the main Rashida we keep tuning.
     She patrols a small loop on the left of the tent, walking
     between points and idling at each, and joins the wave/dance.
     In AR she stands on the real floor opposite the Grab3D woman. */
  var aposeGroup = new THREE.Group();
  aposeGroup.position.set(-2.3, 0, 2.0);
  aposeGroup.rotation.y = 0.4;
  stage.add(aposeGroup);
  var aposeShadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32),
    new THREE.MeshBasicMaterial({ map: dotTex, color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
  aposeShadow.rotation.x = -Math.PI / 2;
  aposeShadow.position.y = 0.045;
  aposeShadow.scale.set(1.3, 0.9, 1);
  aposeGroup.add(aposeShadow);
  var aposeMixer = null, aposeActions = {}, aposeCurrent = null, aposeCurrentName = "";
  var aposePath = [[-2.3, 2.0], [-3.0, 0.4], [-2.0, -1.4], [-1.35, 0.9]];
  var aposeTarget = 1, aposePauseUntil = 0;
  function aposePlay(name, once) {
    if (!aposeMixer || !aposeActions[name]) return;
    if (aposeCurrentName === name && aposeCurrent && aposeCurrent.isRunning()) return;
    var next = aposeActions[name];
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = !!once;
    next.setEffectiveWeight(1);
    next.fadeIn(0.35);
    next.play();
    if (aposeCurrent && aposeCurrent !== next) aposeCurrent.fadeOut(0.35);
    aposeCurrent = next;
    aposeCurrentName = name;
  }
  function installApose(model, clips) {
    model.position.y = 0.02;
    model.traverse(function (obj) {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.frustumCulled = false;
      var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(function (m) { if (m && "envMapIntensity" in m) m.envMapIntensity = 0.55; });
    });
    aposeGroup.add(model);
    aposeMixer = new THREE.AnimationMixer(model);
    clips.forEach(function (clip) { aposeActions[clip.name] = aposeMixer.clipAction(clip); });
    aposeMixer.addEventListener("finished", function (e) {
      if (e.action.getClip().name === "Wave") aposePlay("Idle", false);
    });
    aposePlay("Idle", false);
  }
  (function loadApose(tries) {
    if (!window.APOSE_GIRL_GLB_B64 || !THREE.GLTFLoader) {
      if (tries < 40) setTimeout(function () { loadApose(tries + 1); }, 300);
      return;
    }
    parseGlbB64("APOSE_GIRL_GLB_B64", function (gltf) {
      installApose(gltf.scene, gltf.animations);
    }, function (err) { console.warn("[apose] model failed to load", err); });
  })(0);
  function updateApose(t, dt, mainMode) {
    if (arActive) {
      aposeGroup.position.set(-1.35, 0, 0.95);
      aposeGroup.rotation.y = 0.4;
    } else if (mainMode === "idle" && t >= aposePauseUntil && aposeMixer) {
      var goal = aposePath[aposeTarget];
      var dx = goal[0] - aposeGroup.position.x;
      var dz = goal[1] - aposeGroup.position.z;
      var dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < 0.08) {
        aposeTarget = (aposeTarget + 1) % aposePath.length;
        aposePauseUntil = t + 3;
        aposePlay("Idle", false);
      } else {
        var step = Math.min(dist, 0.45 * dt);
        aposeGroup.position.x += dx / dist * step;
        aposeGroup.position.z += dz / dist * step;
        var wantYaw = Math.atan2(dx, dz);
        var dyaw = ((wantYaw - aposeGroup.rotation.y) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
        aposeGroup.rotation.y += dyaw * Math.min(1, dt * 3);
        aposePlay("Walk", false);
      }
    }
    if (!aposeMixer) return;
    if (mainMode === "dance") aposePlay(danceClipName, false);
    else if (mainMode === "wave") aposePlay("Wave", true);
    else if (t < aposePauseUntil && aposeCurrentName !== "Idle" && aposeCurrentName !== "Wave") aposePlay("Idle", false);
    aposeMixer.update(dt * (reduced ? 0.5 : 1));
  }


  /* ---------- Nami: realistic 3D model instead of her hologram ----------
     Mohamed approved Nami v2 (Rodin, real body/skin, larger chest/hips)
     on 18 Dec 2026. She keeps her hologram friend's path around the
     tent and in AR, walks/waves/dances with the crew, and freezes with
     the B button like everyone else. Her hologram views stay as the
     fallback until the model loads, and if it ever fails. */
  var namiMixer = null, namiActions = {}, namiCurrent = null, namiCurrentName = "";
  function namiPlay(name, once) {
    if (!namiMixer || !namiActions[name]) return;
    if (namiCurrentName === name && namiCurrent && namiCurrent.isRunning()) return;
    var next = namiActions[name];
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = !!once;
    next.setEffectiveWeight(1);
    next.fadeIn(0.35);
    next.play();
    if (namiCurrent && namiCurrent !== next) namiCurrent.fadeOut(0.35);
    namiCurrent = next;
    namiCurrentName = name;
  }
  function installNami(model, clips) {
    if (!namiFriend) return;
    model.position.y = 0.02;
    model.traverse(function (obj) {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.frustumCulled = false;
      var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(function (m) { if (m && "envMapIntensity" in m) m.envMapIntensity = 0.55; });
    });
    namiFriend.inner.add(model);
    namiFriend.views.forEach(function (v) { v.mesh.visible = false; v.glow.visible = false; });
    namiFriend.ring.visible = false;
    namiMixer = new THREE.AnimationMixer(model);
    clips.forEach(function (clip) { namiActions[clip.name] = namiMixer.clipAction(clip); });
    namiMixer.addEventListener("finished", function (e) {
      if (e.action.getClip().name === "Wave") namiPlay("Idle", false);
    });
    namiPlay("Idle", false);
  }
  (function loadNami(tries) {
    if (!window.NAMI_GLB_B64 || !THREE.GLTFLoader) {
      if (tries < 40) setTimeout(function () { loadNami(tries + 1); }, 300);
      return;
    }
    parseGlbB64("NAMI_GLB_B64", function (gltf) {
      installNami(gltf.scene, gltf.animations);
    }, function (err) { console.warn("[nami] model failed to load, hologram stays", err); });
  })(0);

  /* ---------- Robin: realistic 3D model instead of her hologram ----------
     Mohamed approved Robin (Rodin) on 22 Dec 2026 after preview.
     She keeps her hologram friend's wide loop around the tent and in
     AR, walks/waves/dances with the crew, and freezes with the B
     button like everyone else. Her hologram views stay as the
     fallback until the model loads, and if it ever fails. */
  var robinMixer = null, robinActions = {}, robinCurrent = null, robinCurrentName = "";
  function robinPlay(name, once) {
    if (!robinMixer || !robinActions[name]) return;
    if (robinCurrentName === name && robinCurrent && robinCurrent.isRunning()) return;
    var next = robinActions[name];
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = !!once;
    next.setEffectiveWeight(1);
    next.fadeIn(0.35);
    next.play();
    if (robinCurrent && robinCurrent !== next) robinCurrent.fadeOut(0.35);
    robinCurrent = next;
    robinCurrentName = name;
  }
  function installRobin(model, clips) {
    if (!robinFriend) return;
    model.position.y = 0.02;
    model.traverse(function (obj) {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.frustumCulled = false;
      var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach(function (m) { if (m && "envMapIntensity" in m) m.envMapIntensity = 0.55; });
    });
    robinFriend.inner.add(model);
    robinFriend.views.forEach(function (v) { v.mesh.visible = false; v.glow.visible = false; });
    robinFriend.ring.visible = false;
    robinMixer = new THREE.AnimationMixer(model);
    clips.forEach(function (clip) { robinActions[clip.name] = robinMixer.clipAction(clip); });
    robinMixer.addEventListener("finished", function (e) {
      if (e.action.getClip().name === "Wave") robinPlay("Idle", false);
    });
    robinPlay("Idle", false);
  }
  (function loadRobin(tries) {
    if (!window.ROBIN_GLB_B64 || !THREE.GLTFLoader) {
      if (tries < 40) setTimeout(function () { loadRobin(tries + 1); }, 300);
      return;
    }
    parseGlbB64("ROBIN_GLB_B64", function (gltf) {
      installRobin(gltf.scene, gltf.animations);
    }, function (err) { console.warn("[robin] model failed to load, hologram stays", err); });
  })(0);


  /* ---------- diverse realistic girls (4 approved v2 18 Dec 2026 +
     10 approved 19 Dec 2026) ----------
     Rodin models in two-piece bikinis, rigged locally. Each patrols a
     small beach/party loop, idles at points, joins wave/dance, stands
     on the real floor in AR, and freezes with the B button. */
  var diverseGirls = [];
  [
    { key: "EGYPTIAN", path: [[-4.6, 4.6], [-5.6, 2.8], [-4.2, 1.6], [-3.4, 3.4]], ar: [-2.0, 0.4], yaw: 0.5 },
    { key: "ITALIAN", path: [[4.6, 4.8], [5.7, 3.0], [4.4, 1.8], [3.5, 3.6]], ar: [2.0, 0.4], yaw: -0.5 },
    { key: "INDIAN", path: [[-1.8, 6.6], [-3.2, 5.4], [-1.4, 4.6], [0.2, 5.8]], ar: [-1.0, -0.6], yaw: 0.25 },
    { key: "CHINESE", path: [[1.9, 6.7], [3.3, 5.5], [1.6, 4.7], [0.4, 6.0]], ar: [1.0, -0.6], yaw: -0.25 },
    { key: "HAWAIIAN", global: "DIVERSE2_HAWAIIAN_GLB_B64", path: [[-7.2, 7.4], [-8.4, 6.0], [-7.0, 5.2], [-5.9, 6.4]], ar: [-2.7, -1.2], yaw: 0.7 },
    { key: "AFRICAN", global: "DIVERSE2_AFRICAN_GLB_B64", path: [[10.4, 4.6], [11.6, 3.6], [12.6, 4.8], [11.4, 5.8]], ar: [-2.2, 0.9], yaw: -0.6 },
    { key: "INDIAN2", global: "DIVERSE2_INDIAN2_GLB_B64", path: [[6.2, 9.2], [7.5, 8.2], [6.4, 7.4], [5.2, 8.4]], ar: [-1.6, -1.5], yaw: 0.3 },
    { key: "JAPANESE", global: "DIVERSE2_JAPANESE_GLB_B64", path: [[7.2, 1.4], [8.4, 2.6], [7.2, 3.8], [6.0, 2.6]], ar: [-1.1, 1.2], yaw: -0.4 },
    { key: "MEXICAN", global: "DIVERSE2_MEXICAN_GLB_B64", path: [[-6.2, 9.4], [-7.5, 8.4], [-6.4, 7.6], [-5.2, 8.6]], ar: [-0.5, -1.7], yaw: 0.2 },
    { key: "BRAZILIAN", global: "DIVERSE2_BRAZILIAN_GLB_B64", path: [[12.8, 7.6], [11.6, 8.6], [10.4, 7.8], [11.6, 6.8]], ar: [0.0, 1.3], yaw: -0.2 },
    { key: "CARIBBEAN", global: "DIVERSE2_CARIBBEAN_GLB_B64", path: [[7.4, 6.2], [8.6, 5.2], [7.6, 4.2], [6.4, 5.2]], ar: [0.6, -1.7], yaw: 0.45 },
    { key: "THAI", global: "DIVERSE2_THAI_GLB_B64", path: [[-7.4, 1.2], [-8.6, 2.4], [-7.4, 3.6], [-6.2, 2.4]], ar: [1.1, 1.2], yaw: -0.45 },
    { key: "SCANDINAVIAN", global: "DIVERSE2_SCANDINAVIAN_GLB_B64", path: [[-9.4, 5.4], [-8.4, 6.6], [-9.6, 7.6], [-10.6, 6.4]], ar: [1.7, -1.5], yaw: 0.6 },
    { key: "KAZAKH", global: "DIVERSE2_KAZAKH_GLB_B64", path: [[9.4, 9.4], [10.6, 8.4], [9.6, 7.4], [8.4, 8.6]], ar: [2.7, -1.2], yaw: -0.7 }
  ].forEach(function (def, gi) {
    var group = new THREE.Group();
    group.position.set(def.path[0][0], 0, def.path[0][1]);
    group.rotation.y = def.yaw;
    stage.add(group);
    var shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32),
      new THREE.MeshBasicMaterial({ map: dotTex, color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.045;
    shadow.scale.set(1.3, 0.9, 1);
    group.add(shadow);
    diverseGirls.push({ def: def, group: group, mixer: null, actions: {},
      current: null, currentName: "", target: 1, pauseUntil: 0, phase: gi * 1.7 });
  });
  function diversePlay(g, name, once) {
    if (!g.mixer || !g.actions[name]) return;
    if (g.currentName === name && g.current && g.current.isRunning()) return;
    var next = g.actions[name];
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = !!once;
    next.setEffectiveWeight(1);
    next.fadeIn(0.35);
    next.play();
    if (g.current && g.current !== next) g.current.fadeOut(0.35);
    g.current = next;
    g.currentName = name;
  }
  diverseGirls.forEach(function (g, gi) {
    setTimeout(function () { (function loadDiverse(tries) {
      var globalName = g.def.global || ("DIVERSE_" + g.def.key + "_GLB_B64");
      if (!window[globalName] || !THREE.GLTFLoader) {
        if (tries < 40) setTimeout(function () { loadDiverse(tries + 1); }, 300);
        return;
      }
      parseGlbB64(globalName, function (gltf) {
        var model = gltf.scene;
        model.position.y = 0.02;
        model.traverse(function (obj) {
          if (!obj.isMesh) return;
          obj.castShadow = true;
          obj.frustumCulled = false;
          var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(function (m) { if (m && "envMapIntensity" in m) m.envMapIntensity = 0.55; });
        });
        g.group.add(model);
        g.mixer = new THREE.AnimationMixer(model);
        gltf.animations.forEach(function (clip) { g.actions[clip.name] = g.mixer.clipAction(clip); });
        g.mixer.addEventListener("finished", function (e) {
          if (e.action.getClip().name === "Wave") diversePlay(g, "Idle", false);
        });
        diversePlay(g, "Idle", false);
      }, function (err) { console.warn("[diverse] model failed to load", g.def.key, err); });
    })(0); }, gi * 350);
  });
  function updateDiverseGirls(t, dt, mainMode) {
    diverseGirls.forEach(function (g) {
      if (arActive) {
        g.group.position.set(g.def.ar[0], 0, g.def.ar[1]);
        g.group.rotation.y = g.def.yaw;
      } else if (mainMode === "idle" && t >= g.pauseUntil && g.mixer) {
        var goal = g.def.path[g.target];
        var dx = goal[0] - g.group.position.x;
        var dz = goal[1] - g.group.position.z;
        var dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < 0.08) {
          g.target = (g.target + 1) % g.def.path.length;
          g.pauseUntil = t + 3 + g.phase;
          diversePlay(g, "Idle", false);
        } else {
          var step = Math.min(dist, 0.42 * dt);
          g.group.position.x += dx / dist * step;
          g.group.position.z += dz / dist * step;
          var wantYaw = Math.atan2(dx, dz);
          var dyaw = ((wantYaw - g.group.rotation.y) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
          g.group.rotation.y += dyaw * Math.min(1, dt * 3);
          diversePlay(g, "Walk", false);
        }
      }
      if (!g.mixer) return;
      if (mainMode === "dance") diversePlay(g, danceClipName, false);
      else if (mainMode === "wave") diversePlay(g, "Wave", true);
      else if (t < g.pauseUntil && g.currentName !== "Idle" && g.currentName !== "Wave") diversePlay(g, "Idle", false);
      g.mixer.update(dt * (reduced ? 0.5 : 1));
    });
  }

  /* real 360 layout: everyone around the centre at ground level,
     small strolling loops, nothing spread across a villa/beach set.
     Rashida stays centre-front; A/B behaviour is untouched. */
  if (real360Mode) {
    friends.forEach(function (f, i) {
      f.baseY = 0;
      var ring = i % 2 ? 4.6 : 3.4;
      f.path = { type: "ellipse", cx: 0, cz: -0.4, rx: ring, rz: ring * 0.82 };
      f.dist = (i / friends.length) * Math.PI * 2 * ring;
      f.speed = 0.34 + (i % 3) * 0.06;
      var p0 = { x: Math.cos(f.dist / ring) * ring, z: -0.4 + Math.sin(f.dist / ring) * ring * 0.82 };
      f.group.position.set(p0.x, 0, p0.z);
    });
    aposePath = [[-2.45, -2.2], [-3.3, -0.6], [-2.5, 0.9], [-1.6, -0.7]];
    aposeGroup.position.set(aposePath[0][0], 0, aposePath[0][1]);
    diverseGirls.forEach(function (g, i) {
      var a = (i / diverseGirls.length) * Math.PI * 2 + 0.35;
      var r = i % 2 ? 5.6 : 4.15;
      g.def.path = [a - 0.34, a + 0.1, a + 0.4, a + 0.02].map(function (ang, j) {
        var rr = r + (j % 2 ? 0.55 : -0.35);
        return [Math.sin(ang) * rr, -0.4 - Math.cos(ang) * rr * 0.85];
      });
      g.group.position.set(g.def.path[0][0], 0, g.def.path[0][1]);
      g.target = 1;
    });
  }

  /* transparent shadow catcher: in AR it lays the girls' real cast shadows
     (plus their soft blob shadows) onto Mohamed's actual floor */
  var arShadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(9, 9),
    new THREE.ShadowMaterial({ opacity: 0.28 }));
  arShadowPlane.rotation.x = -Math.PI / 2;
  arShadowPlane.position.y = 0.012;
  arShadowPlane.receiveShadow = true;
  arShadowPlane.visible = false;
  stage.add(arShadowPlane);

  /* ---------- sound (tiny synth chirps) ---------- */
  var audioCtx = null;
  function chirp(notes) {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      var t = audioCtx.currentTime;
      notes.forEach(function (f, i) {
        var osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
        osc.type = "sine"; osc.frequency.setValueAtTime(f, t + i * 0.13);
        gain.gain.setValueAtTime(0.0001, t + i * 0.13);
        gain.gain.exponentialRampToValueAtTime(0.14, t + i * 0.13 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.13 + 0.22);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(t + i * 0.13); osc.stop(t + i * 0.13 + 0.26);
      });
    } catch (e) { /* sound is a bonus */ }
  }

  /* ---------- interaction state ---------- */
  var waveUntil = 0, danceUntil = 0, danceStart = 0, waveStart = 0;
  /* Mohamed's Quest controls (18 Dec 2026): A = Rashida walks to him,
     B = freeze every character in place (press again to release).
     Once she arrives she keeps a fixed facing: walking around her
     does not make her rotate with him. */
  var charsFrozen = false, freezeStartedAt = 0;
  var summonWalk = null;   /* { target:Vector3 stage-local, startY, total } */
  var arActive = false;   /* true while an immersive-ar session is presenting */
  var xrMode = null;      /* "vr" | "ar" | null */
  var lastNow = performance.now();
  var elapsed = 0;
  var pointer = { x: 0, y: 0 };
  window.addEventListener("pointermove", function (e) {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  });

  var waveLines = [
    "إزيك يا جعلي! نوّرت الخيمة والفيلا اللي على البحر.",
    "أهلًا أهلًا! كنت مستنياك من بدري، أسونا وريم معايا في المكتب، وهيناتا وساكورا فوق في الشقة، ونامي وإرزا ونيكو روبين وبوا هانكوك ورياس على الشاطئ.",
    "سلام يا جعلي! لف حواليا براحتك وشوفني من قدام وجنب وورا."
  ];
  var arWaveLines = [
    "إزيك يا جعلي! أنا معاك في أوضتك بجد، وبنات الأنمي بيلفوا حواليك.",
    "أهلًا أهلًا! شايفني واقفة على أرضية أوضتك؟ دي أنا رشيدة، نَوش بتاعتك.",
    "سلام يا جعلي! دوس التريجر أسلّم، والجريب نرقص كلنا."
  ];
  var waveIdx = 0;
  /* shared by the on-screen buttons and the Quest controllers in VR/AR */
  function triggerWave() {
    if (charsFrozen) { say("كلنا ثابتين في مكاننا يا جعلي، دوس B تاني عشان نفك التثبيت."); chirp([523, 392]); return; }
    waveStart = elapsed;
    waveUntil = elapsed + 2.8; waveIdx = (waveIdx + 1) % waveLines.length;
    modelWaveDone = false;
    if (charMode === "3d") modelPlay("Wave", true);
    var line = arActive ? arWaveLines[waveIdx % arWaveLines.length] : waveLines[waveIdx];
    if (charMode === "photo" && waveIdx === 2 && !arActive)
      line = "سلام يا جعلي! لف حواليا براحتك، هتشوفني من الجنب ومن ورا زي الهولوجرام.";
    say(line);
    chirp([659, 880, 1047]);
  }
  function triggerDance() {
    if (charsFrozen) { say("كلنا ثابتين في مكاننا يا جعلي، دوس B تاني عشان نفك التثبيت."); chirp([523, 392]); return; }
    danceStart = elapsed; danceUntil = elapsed + 4.6;
    danceFlip = !danceFlip;
    danceClipName = danceFlip ? "Dance (groove)" : "Dance (party bounce)";
    if (charMode === "3d") modelPlay(danceClipName, false);
    say(arActive
      ? "يلا بينا! هنرقص لك كلنا هنا في أوضتك، لف حوالينا وشوفنا من كل جهة."
      : "يلا بينا! هلفّ لك لفة كاملة وأرقص مع البنات على صوت البحر والشلال.");
    chirp([523, 659, 784, 1047, 784, 1047]);
  }
  /* A button: Rashida WALKS to Mohamed (no teleport). The destination is
     the spot 1.6 m in front of his head at the moment he presses A; she
     walks there in a straight line, then turns to face him once and keeps
     that fixed facing while he walks around her. */
  function summonMainWalk() {
    if (charsFrozen) toggleFreeze(false);
    var head = new THREE.Vector3(), fwd = new THREE.Vector3();
    camera.getWorldPosition(head);
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    if (fwd.lengthSq() < 0.001) fwd.set(0, 0, -1);
    fwd.normalize();
    var dist = 1.6;
    if (!renderer.xr.isPresenting) {
      /* on screen the camera is far away: she walks toward it and stops
         a few metres short instead of walking into the lens */
      var mainWorld = new THREE.Vector3();
      photoGroup.getWorldPosition(mainWorld);
      var horiz = Math.hypot(head.x - mainWorld.x, head.z - mainWorld.z);
      dist = Math.max(2.4, horiz * 0.35);
    }
    var targetWorld = head.clone().addScaledVector(fwd, dist);
    targetWorld.y = arActive ? arFloorY
      : renderer.xr.isPresenting ? Math.max(0, head.y - EYE_HEIGHT)
      : mainBaseY;
    var target = stage.worldToLocal(targetWorld);
    var dx = target.x - mainPos.x, dz = target.z - mainPos.z;
    var total = Math.hypot(dx, dz);
    zoneManual = true;
    if (total < 0.25) {
      summonWalk = null;
      faceMainTowardUser();
      say("أنا قدامك أهو يا جعلي، واقفة في مكاني ومش هلف معاك.");
      chirp([880, 1175]);
      return;
    }
    summonWalk = { target: target, startY: mainBaseY, total: total };
    say("جايالك ماشية يا جعلي، استناني ثواني…");
    chirp([740, 988]);
  }
  /* turn her to face Mohamed once, then that yaw stays fixed */
  function faceMainTowardUser() {
    var head = new THREE.Vector3();
    camera.getWorldPosition(head);
    var headLocal = stage.worldToLocal(head);
    mainBaseYaw = Math.atan2(headLocal.x - mainPos.x, headLocal.z - mainPos.z);
    photoGroup.rotation.y = mainBaseYaw;
    modelGroup.rotation.y = mainBaseYaw;
  }
  /* per-frame walk toward the A-button destination */
  function updateSummonWalk(dt) {
    if (!summonWalk) return false;
    var dx = summonWalk.target.x - mainPos.x;
    var dz = summonWalk.target.z - mainPos.z;
    var dist = Math.hypot(dx, dz);
    var step = 1.15 * dt;   /* a natural walking pace, m/s */
    if (dist <= Math.max(step, 0.04)) {
      mainPos.x = summonWalk.target.x;
      mainPos.z = summonWalk.target.z;
      mainBaseY = summonWalk.target.y;
      summonWalk = null;
      photoGroup.position.set(mainPos.x, mainBaseY, mainPos.z);
      modelGroup.position.set(mainPos.x, mainBaseY, mainPos.z);
      faceMainTowardUser();
      if (charMode === "3d") modelPlay("Idle", false);
      modelWaveDone = false;
      waveStart = elapsed;
      waveUntil = Math.max(waveUntil, elapsed + 2.2);
      say("وصلت يا جعلي! واقفة قدامك في مكاني، لف حواليا براحتك ومش هلف معاك. دوس A في أي وقت أجيلك ماشية، وB يثبتنا كلنا.");
      chirp([880, 1175, 1319]);
      return false;
    }
    mainPos.x += dx / dist * step;
    mainPos.z += dz / dist * step;
    var done = 1 - dist / summonWalk.total;
    mainBaseY = summonWalk.startY + (summonWalk.target.y - summonWalk.startY) * done;
    /* face the walking direction while she walks */
    var wantYaw = Math.atan2(dx, dz);
    var dyaw = ((wantYaw - mainBaseYaw) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
    mainBaseYaw += dyaw * Math.min(1, dt * 5);
    photoGroup.position.set(mainPos.x, mainBaseY, mainPos.z);
    photoGroup.rotation.y = mainBaseYaw;
    modelGroup.position.set(mainPos.x, mainBaseY, mainPos.z);
    modelGroup.rotation.y = mainBaseYaw;
    return true;
  }
  /* B button: freeze every character exactly where they are; press again
     to release. Character timers are shifted by the frozen duration so a
     wave/dance/pause resumes instead of expiring while frozen. */
  function toggleFreeze(announce) {
    if (!charsFrozen) {
      charsFrozen = true;
      freezeStartedAt = elapsed;
      summonWalk = null;
      if (announce !== false) {
        say("ثبتنا كلنا في مكاننا يا جعلي، ولا واحدة هتتحرك. دوس B تاني عشان نفك التثبيت.");
        chirp([659, 523]);
      }
    } else {
      charsFrozen = false;
      var shift = elapsed - freezeStartedAt;
      waveUntil += shift; danceUntil += shift;
      waveStart += shift; danceStart += shift;
      aposePauseUntil += shift;
      if (nextIdleVariantAt !== Infinity) nextIdleVariantAt += shift;
      friends.forEach(function (f) {
        if (f.pauseUntil) f.pauseUntil += shift;
        if (f.nextPause) f.nextPause += shift;
      });
      if (announce !== false) {
        say("فكينا التثبيت يا جعلي، رجعنا نتحرك عادي.");
        chirp([523, 784]);
      }
    }
    var fb = document.getElementById("freezeBtn");
    if (fb) {
      fb.textContent = charsFrozen ? "فكّي التثبيت (B)" : "ثبّتي الكل (B)";
      fb.setAttribute("aria-pressed", charsFrozen ? "true" : "false");
    }
  }
  /* ---------- shape switch: avatar photo <-> real 3D character ---------- */
  var modePhotoBtn = document.getElementById("modePhoto");
  var mode3dBtn = document.getElementById("mode3d");
  var viewsNav = document.getElementById("viewsNav");
  function setCharMode(mode, announce) {
    if (mode === "3d" && !modelReady) {
      if (modelFailed) {
        say("معلش يا جعلي، الموديل الـ3D ما اتحمّلش، فأنا قدامك بصورتي الرسمية الهولوجرام زي ما أنا.");
        chirp([523, 392]);
        return;
      }
      /* still loading: keep the hologram up, switch the moment she is ready */
      modelPending = true;
      setModelStatus("بنجهّز موديل نَوش الـ3D…", "", false);
      say("ثانية واحدة يا جعلي، الموديل الـ3D لسه بيتحمّل… أول ما يجهز هظهر بيه على طول.");
      chirp([740, 988]);
      return;
    }
    if (mode === "photo") modelPending = false;
    charMode = mode;
    var photo = mode === "photo";
    photoGroup.visible = photo;
    modelGroup.visible = !photo;
    modePhotoBtn.classList.toggle("active", photo);
    mode3dBtn.classList.toggle("active", !photo);
    modePhotoBtn.setAttribute("aria-pressed", photo ? "true" : "false");
    mode3dBtn.setAttribute("aria-pressed", photo ? "false" : "true");
    viewsNav.style.display = "flex";
    if (announce) {
      say(photo
        ? "دي أنا بصورتي الرسمية يا جعلي، نفس صورة البيجامة البيضاء بفيونكات بينك اللي اخترتها، ثابتة في كل مكان وكل ساعة من غير ما تتبدّل."
        : "وده موديلي الـ3D الجديد يا جعلي، اتولّد من وقفة مستقيمة فالدراعات والرجلين منفصلة، باللبس البيج بشراشيب والعقد الفيروزي والشريط الأحمر. البنات هيتحولوا 3D واحدة كل يوم، وكل واحدة ما تتركبش إلا لو طلعت أحسن من الهولوجرام بتاعها.");
      chirp([740, 988, 1175]);
      if (!photo) { modelWaveDone = false; modelPlay("Wave", true); }
    }
  }
  modePhotoBtn.addEventListener("click", function () { setCharMode("photo", true); });
  mode3dBtn.addEventListener("click", function () { setCharMode("3d", true); });

  document.getElementById("waveBtn").addEventListener("click", triggerWave);
  document.getElementById("danceBtn").addEventListener("click", triggerDance);
  document.getElementById("repositionBtn").addEventListener("click", function () {
    summonMainWalk();
  });
  var freezeBtnEl = document.getElementById("freezeBtn");
  if (freezeBtnEl) freezeBtnEl.addEventListener("click", function () { toggleFreeze(true); });
  window.addEventListener("keydown", function (e) {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    var tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (e.key === "a" || e.key === "A") summonMainWalk();
    else if (e.key === "b" || e.key === "B") toggleFreeze(true);
  });


  /* ---------- zones and places: office / apartment / beach ---------- */
  var ZONES = {
    office: {
      pos: function () { return villaPoint(-1.6, VILLA_GROUND_Y, -3.85); },
      yaw: VILLA.rot,
      label: "المكتب تحت بصورتي الرسمية",
      line: "أنا في المكتب تحت يا جعلي بصورتي الرسمية، أنا وأسونا وريم شغالين: أسونا بتدوّر على وظائف وريم ماسكة المهام والجدول، وخريطة الشغل على الحيطة ورانا."
    },
    home: {
      pos: function () { return villaPoint(-1.2, VILLA_UPPER_Y, -3.7); },
      yaw: VILLA.rot,
      label: "الشقة فوق بصورتي الرسمية",
      line: "أنا فوق في شقة المعيشة يا جعلي بصورتي الرسمية، وهيناتا وساكورا معايا: هيناتا بتتابع المنصات وساكورا بتتابع التقديمات."
    },
    beach: {
      pos: function () { return new THREE.Vector3(2.2, 0, 7.4); },
      yaw: 0.12,
      label: "الشاطئ بصورتي الرسمية",
      line: "خلص الشغل يا جعلي! أنا على الشاطئ بصورتي الرسمية مع نامي وإرزا ونيكو روبين وبوا هانكوك ورياس، والخيمة ركن الاستراحة بتاعنا."
    },
    party: {
      pos: function () { return new THREE.Vector3(11.1, 0.16, 6.5); },
      yaw: 0.3,
      label: "مكان الاحتفالات بصورتي الرسمية",
      line: "يلا نحتفل يا جعلي! ده مكان الاحتفالات على الجزيرة: ديك وبرجولة وأنوار ملونة وترابيزة وليمة وكعكة وساحة رقص وسماعات، بين حمّام سباحة الفيلا والشاطئ. دوس «ارقصي يا نَوش» ونولّعها!"
    }
  };
  function riyadhNow() {
    var parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Riyadh", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).formatToParts(new Date());
    var hour = 12, minute = 0;
    parts.forEach(function (part) {
      if (part.type === "hour") hour = Number(part.value);
      if (part.type === "minute") minute = Number(part.value);
    });
    var hour12 = hour % 12 === 0 ? 12 : hour % 12;
    return {
      hour: hour,
      clock: hour12 + ":" + (minute < 10 ? "0" : "") + minute + (hour < 12 ? " صباحًا" : " مساءً"),
      zone: hour >= 8 && hour < 17 ? "office" : hour >= 17 && hour < 23 ? "beach" : "home"
    };
  }
  var nowLineEl = document.getElementById("nowLine");
  function updateNowLine() {
    if (!nowLineEl) return;
    var now = riyadhNow();
    nowLineEl.textContent = real360Mode
      ? "دلوقتي في الرياض " + now.clock + " — إحنا في المكان الحقيقي 360، الشخصيات بس من غير أي إضافات."
      : "دلوقتي في الرياض " + now.clock + " — أنا في " +
        ZONES[currentZone].label + (zoneManual ? " (إنت اللي بعتني هنا)." : " حسب جدول اليوم.");
  }
  function applyZone(zone, announce) {
    summonWalk = null;
    currentZone = zone;
    if (real360Mode && !arActive) {
      mainPos.set(0, 0, -1.15);
      mainBaseY = 0;
      mainBaseYaw = 0;
    } else {
      mainPos.copy(ZONES[zone].pos());
      mainBaseY = mainPos.y;
      mainBaseYaw = ZONES[zone].yaw;
    }
    photoGroup.position.set(mainPos.x, mainBaseY, mainPos.z);
    photoGroup.rotation.y = mainBaseYaw;
    modelGroup.position.set(mainPos.x, mainBaseY, mainPos.z);
    modelGroup.rotation.y = mainBaseYaw;
    updateNowLine();
    if (announce) { say(ZONES[zone].line); chirp([740, 988]); }
  }
  var placeBtns = Array.prototype.slice.call(document.querySelectorAll("[data-place]"));
  function setActivePlace(place) {
    placeBtns.forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-place") === place);
    });
  }
  function focusCamera(target, theta, phi, radius) {
    var twoPi = Math.PI * 2;
    var delta = ((theta - orbit.tTheta) % twoPi + twoPi * 1.5) % twoPi - Math.PI;
    orbit.tTheta += delta;
    orbit.tPhi = phi;
    orbit.tRadius = radius;
    orbit.tTarget.copy(target);
  }
  function goPlace(place, announce) {
    if (real360Mode) {
      focusCamera(new THREE.Vector3(0, 1.35, -0.4), 0, 1.42, 8.5);
      if (announce) say("إحنا في المكان الحقيقي 360 يا جعلي، الشخصيات بس حوالين النص من غير فيلا ولا ديكور.");
      return;
    }
    setActivePlace(place);
    var portrait = window.innerWidth < window.innerHeight;
    if (place === "all") {
      if (portrait) focusCamera(villaPoint(-0.5, 2.6, -3), -0.08, 1.4, 18);
      else focusCamera(new THREE.Vector3(5.8, 1.6, -3.4), 0.2, 1.28, 19.5);
      if (announce) say("دي الخيمة والفيلا على البحر في مشروع واحد يا جعلي: الخيمة ركن الاستراحة، والفيلا فيها المكتب تحت وشقة المعيشة فوق وحمّام السباحة والشاطئ قدامها. أنا دلوقتي في " + ZONES[currentZone].label + ".");
    } else if (place === "tent") {
      focusCamera(new THREE.Vector3(0, 1.1, 0.2), 0.18, 1.42, portrait ? 9 : 7.5);
      if (announce) say("دي الخيمة الأصلية يا جعلي، ركن الاستراحة بتاعنا جنب الشلال، والبنات بيعدّوا عليها وهم رايحين الشاطئ.");
    } else if (place === "office") {
      zoneManual = true;
      applyZone("office", false);
      focusCamera(villaPoint(-1.4, 2.1, -2.6), VILLA.rot + 0.25, 1.42, portrait ? 12.5 : 10.5);
      if (announce) say(ZONES.office.line);
    } else if (place === "home") {
      zoneManual = true;
      applyZone("home", false);
      focusCamera(villaPoint(-1.2, 5.6, -2.6), VILLA.rot + 0.25, 1.4, portrait ? 12.5 : 10.5);
      if (announce) say(ZONES.home.line);
    } else if (place === "beach") {
      zoneManual = true;
      applyZone("beach", false);
      focusCamera(new THREE.Vector3(1.6, 1.1, 6.2), 0.35, 1.42, portrait ? 11 : 9);
      if (announce) say(ZONES.beach.line);
    } else if (place === "party") {
      zoneManual = true;
      applyZone("party", false);
      focusCamera(new THREE.Vector3(11.8, 1.25, 6.2), 0.45, 1.4, portrait ? 11.5 : 9.5);
      if (announce) say(ZONES.party.line);
    }
    chirp([740, 988]);
  }
  placeBtns.forEach(function (b) {
    b.addEventListener("click", function () { goPlace(b.getAttribute("data-place"), true); });
  });
  /* she follows the Riyadh day unless Mohamed sent her somewhere himself */
  applyZone(riyadhNow().zone, false);
  if (real360Mode) {
    var placesNav = document.querySelector(".places");
    if (placesNav) placesNav.style.display = "none";
    var themeBtnEl = document.getElementById("themeBtn");
    if (themeBtnEl) themeBtnEl.style.display = "none";
    say("أهلًا يا جعلي! ده مكان حقيقي 360 زي أوضة الكويست بالظبط: المكان بس، وإحنا الشخصيات جواه حوالين النص، من غير فيلا ولا مكتب ولا أي ديكور. الشاشة العائمة مقفولة، دوس X في الدراع الشمال أو زر الشاشة تفتحها.");
  } else {
    say("أهلًا يا جعلي! دمجنا المشروعين هنا في مساحة الخيمة نفسها: الفيلا على البحر جنب الخيمة، وأنا دلوقتي في " +
      ZONES[currentZone].label + ". دوس على أي مكان تحت عشان تيجي تشوفني فيه، و«خريطة الشغل والمهام» فيها الشغل كله.");
  }
  var screenBtnEl = document.getElementById("screenBtn");
  if (screenBtnEl) screenBtnEl.addEventListener("click", function () { toggleScreen(); });
  var place360BtnEl = document.getElementById("place360Btn");
  if (place360BtnEl) {
    if (!real360Mode) place360BtnEl.style.display = "none";
    place360BtnEl.addEventListener("click", function () {
      loadReal360Place(real360Idx + 1);
      say("بدّلنا المكان لـ" + REAL360_PLACES[real360Idx].label + " يا جعلي، نفس الشخصيات ونفس الهدوء.");
      chirp([740, 988]);
    });
  }
  var youtubeBtnEl = document.getElementById("youtubeBtn");
  if (youtubeBtnEl) youtubeBtnEl.addEventListener("click", function () {
    /* WebXR limit, stated plainly: a cross-origin YouTube iframe cannot
       be drawn as a texture inside VR. YouTube opens in the Quest
       browser outside VR; it is not a real in-VR screen. */
    say("يوتيوب ما بيترسمش جوه الـVR يا جعلي، فهنفتحه في متصفح الكويست بره وضع الـVR.");
    window.open("https://www.youtube.com/", "_blank");
  });
  var videoBtnEl = document.getElementById("videoBtn");
  if (videoBtnEl) videoBtnEl.addEventListener("click", toggleDirectVideo);
  setInterval(function () {
    updateNowLine();
    var scheduled = riyadhNow().zone;
    if (!real360Mode && !zoneManual && scheduled !== currentZone && !renderer.xr.isPresenting) {
      applyZone(scheduled, true);
    }
  }, 45000);

  /* ---------- view angles: front / side / back ---------- */
  var viewBtns = {
    front: document.getElementById("viewFront"),
    side: document.getElementById("viewSide"),
    back: document.getElementById("viewBack")
  };
  function goToView(name, theta, line) {
    var twoPi = Math.PI * 2;
    var delta = ((theta - orbit.tTheta) % twoPi + twoPi * 1.5) % twoPi - Math.PI;
    orbit.tTheta += delta;
    orbit.tPhi = 1.4;
    orbit.tTarget.set(mainPos.x, mainBaseY + 0.95, mainPos.z);
    orbit.tRadius = window.innerWidth < window.innerHeight ? 3.9 : 3.3;
    for (var k in viewBtns) viewBtns[k].classList.toggle("active", k === name);
    say(line); chirp([740, 988]);
  }
  viewBtns.front.addEventListener("click", function () {
    goToView("front", mainBaseYaw, charMode === "photo"
      ? "أهو أنا من قدام يا جعلي… دي شخصية بروفايلي الرسمية وهي بتتحرك."
      : "أهو أنا من قدام يا جعلي… إيه رأيك في الموديل والفيلا والخيمة?");
  });
  viewBtns.side.addEventListener("click", function () {
    goToView("side", mainBaseYaw + Math.PI / 2, charMode === "photo"
      ? "ومن الجنب كمان… شايف شعري الطويل والشريط الأحمر على دراعي؟"
      : "ومن الجنب كمان… شايف شعري واصل لحد فين؟");
  });
  viewBtns.back.addEventListener("click", function () {
    goToView("back", mainBaseYaw + Math.PI, charMode === "photo"
      ? "ومن ورا، شعري الطويل نازل على ضهري… على الشاطئ الهولوجرام بيبدّل صورتي من كل جهة."
      : "ومن ورا، شعري الطويل هو نجم المشهد.");
  });

  /* ---------- themes: clear day / warm sunset / lantern night ---------- */
  var themes = [
    { name: "نهار صافي", sky: 0xffffff, fog: 0xcfeaf5, hemiSky: 0xbfe3ff, hemiGround: 0xffe0b8, hemiInt: 0.65,
      key: 0xffe7c4, keyInt: 3.0, fillInt: 0.45, rimInt: 1.15, envInt: 0.26, exposure: 1.12, lantern: 0.35, lanternLight: 3, stars: 0, sun: 0.95, sea: 0x17a8c4,
      photoTint: 0xffffff, line: "نهار صافي يا جعلي… سماء زرقا وبحر فيروزي وشلال بيجري، أحلى جو في الدنيا." },
    { name: "غروب دافي", sky: 0xffc79e, fog: 0xf7c39a, hemiSky: 0xffd9c4, hemiGround: 0xe8b06a, hemiInt: 0.55,
      key: 0xffab66, keyInt: 2.7, fillInt: 0.35, rimInt: 0.8, envInt: 0.3, exposure: 1.14, lantern: 0.9, lanternLight: 9, stars: 0.08, sun: 0.9, sea: 0x1b8fb0,
      photoTint: 0xffd9b8, line: "غروب دافي على البحر… الخيمة والرمل بقوا دهبي، وبنات الأنمي لسه بيتمشوا حوالينا." },
    { name: "ليل هادي", sky: 0x3a5a8c, fog: 0x16283f, hemiSky: 0x5a7fae, hemiGround: 0x2a3a2e, hemiInt: 0.4,
      key: 0xbfd6ff, keyInt: 1.25, fillInt: 0.18, rimInt: 0.55, envInt: 0.18, exposure: 1.02, lantern: 1.7, lanternLight: 20, stars: 0.95, sun: 0.12, sea: 0x0d5f7d,
      photoTint: 0x93a9c9, line: "ليل هادي… فوانيس الخيمة نوّرت والنجوم طلعت فوق البحر والشلال." }
  ];
  var themeIdx = 0;
  function applyTheme(t) {
    if (real360Mode) { lanternLight.intensity = 0; return; }
    skyMat.color.set(t.sky);
    scene.fog.color.set(t.fog);
    hemi.color.set(t.hemiSky); hemi.groundColor.set(t.hemiGround); hemi.intensity = t.hemiInt;
    key.color.set(t.key); key.intensity = t.keyInt;
    fill.intensity = t.fillInt;
    rim.intensity = t.rimInt;
    renderer.toneMappingExposure = t.exposure;
    lanternMat.emissiveIntensity = t.lantern;
    lanternLight.intensity = t.lanternLight;
    starMat.opacity = t.stars;
    sunSprite.material.opacity = t.sun;
    seaMat.color.set(t.sea);
    photoMats.forEach(function (m) { m.color.set(t.photoTint); });
    friendMats.forEach(function (m) { m.color.set(t.photoTint); });
    document.body.style.background = "#" + new THREE.Color(t.fog).getHexString();
  }
  document.getElementById("themeBtn").addEventListener("click", function () {
    themeIdx = (themeIdx + 1) % themes.length;
    applyTheme(themes[themeIdx]);
    say(themes[themeIdx].line); chirp([784, 988]);
  });

  /* ---------- WebXR (Quest browser): VR tent + AR in Mohamed's real room ----------
     Entry rules learned the hard way on Quest 3S (2026-12-15 screenshots):
     - requestSession must be called synchronously inside the click, before any
       await (an awaited isSessionSupported first can spend the user gesture).
     - NEVER mention "layers" in requiredFeatures OR optionalFeatures: this
       Quest browser rejects any request that mentions it with
       NotSupportedError "invalid requiredFeatures", even as an optional
       feature. So neither ladder below mentions it at all, nothing is ever
       required, and both ladders end with a bare requestSession(mode)
       carrying no feature lists at all.
     - three.js calls XRWebGLBinding.createProjectionLayer whenever the API
       exists, even when the session was not granted that feature — that
       throws. So we hide createProjectionLayer for the duration of
       setSession, which makes three.js take its classic XRWebGLLayer
       baseLayer path instead (alpha:true there, so AR passthrough works).
     - "local-floor" is only granted when a guardian/floor exists; fall back to
       "local", then "viewer", instead of failing the whole entry.
     AR specifics: immersive-ar with a fully transparent clear (alpha-blend
     passthrough shows the real room), the tent/sea/mountains/sky/ground are
     hidden, and the girls' stage is placed on the real floor in front of
     Mohamed at natural size. hit-test / anchors / plane-detection are only
     ever optionalFeatures: when granted, detected floor planes and hit-test
     refine the floor height and an anchor locks the stage to the room. */
  var vrBtn = document.getElementById("vrBtn");
  var arBtn = document.getElementById("arBtn");
  var EYE_HEIGHT = 1.67;   /* Mohamed's eye level in VR: level with her head */
  var vrEyeOffset = 0;     /* calibrated dolly lift so the eye sits at EYE_HEIGHT */
  var xrEyeTarget = null;  /* desired head height while calibration settles */
  var xrCalib = null;      /* head-pose sampling: { mode, sum, n } */
  var xrYaw = 0;           /* right-stick snap-turn yaw */
  var xrPitch = 0;         /* legacy pitch: eased back to level, never driven */
  var xrVelocity = new THREE.Vector3();  /* smoothed stick velocity (m/s) */
  var xrMoveBasisYaw = null; /* heading locked while the stick is held */
  var xrSnapArmed = true;    /* one snap per flick, re-arms near centre */
  var xrTurnPulse = 0;       /* brief vignette pulse on snap turn */
  var xrEntering = false;
  var xrPendingMode = null;
  /* AR state */
  var arFloorY = 0;          /* y of the real floor in the reference space */
  var arNeedsPlace = false;  /* place the stage in front of the head on frame one */
  var arHitSource = null, arAnchor = null;
  var arAnchorsGranted = false, arPlanesGranted = false, arPendingAnchor = false;
  var savedFog = null;
  var arBtnPrev = {};

  /* bring the whole ensemble back in front of Mohamed, feet on the real floor */
  function placeArStage(announce) {
    var head = new THREE.Vector3(), fwd = new THREE.Vector3();
    camera.getWorldPosition(head);
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    if (fwd.lengthSq() < 0.001) fwd.set(0, 0, -1);
    fwd.normalize();
    if (arAnchor && arAnchor.delete) { try { arAnchor.delete(); } catch (e) { /* already gone */ } }
    arAnchor = null;
    stage.position.set(head.x + fwd.x * 1.7, arFloorY, head.z + fwd.z * 1.7);
    /* local +Z (the way the girls face) points back at Mohamed */
    stage.rotation.set(0, Math.atan2(-fwd.x, -fwd.z), 0);
    arPendingAnchor = arAnchorsGranted;
    if (announce) {
      waveUntil = Math.max(waveUntil, elapsed + 2.2);
      say("أهو، جبنا نفسنا قدامك تاني يا جعلي.");
      chirp([880, 1175]);
    }
  }
  var savedMainBaseY = 0;
  function enterArScene(session) {
    summonWalk = null;
    arActive = true;
    savedMainBaseY = mainBaseY; mainBaseY = 0;
    env.visible = false;               /* tent, sea, mountains, sky, ground: gone */
    real360Group.visible = false;      /* AR shows Mohamed's real room instead */
    toggleScreen(false);
    videoGroup.visible = false;
    if (directVideo) directVideo.pause();
    savedFog = scene.fog; scene.fog = null;
    scene.background = null;
    renderer.setClearColor(0x000000, 0); /* fully transparent: passthrough room shows */
    arShadowPlane.visible = true;
    /* in AR everyone stands on Mohamed's real floor: zone heights and
       Rashida's villa position are parked until the session ends */
    photoGroup.position.set(0, 0, 0.2);
    modelGroup.position.set(0, 0, 0.2);
    modelGroup.rotation.y = 0;
    friends.forEach(function (f) {
      f.shadow.material.opacity = 0.45;
      f.savedBaseY = f.baseY; f.baseY = 0;
    });
    lanternLight.intensity = 0;
    photoMats.forEach(function (m) { m.color.set(0xffffff); });
    friendMats.forEach(function (m) { m.color.set(0xffffff); });
    pointer.x = 0; pointer.y = 0;
    stage.position.set(0, arFloorY, -1.7);
    stage.rotation.set(0, 0, 0);
    friends.forEach(function (f, i) {
      f.arAngle = (i / friends.length) * Math.PI * 2 + 0.4;
      f.arRadius = [1.9, 2.35, 2.65][i % 3];
      f.arDir = i % 2 ? -1 : 1;
      f.arSpeed = [0.15, 0.12, 0.10][i % 3];
      f.pauseUntil = 0;
      f.nextPause = elapsed + 9 + i * 5;
    });
    arNeedsPlace = true;
    stage.visible = false;   /* shown once floor calibration places it */
    xrCalib = { mode: "ar", sum: 0, n: 0 };
    waveUntil = elapsed + 3.2;
    var granted = (session && session.enabledFeatures) || [];
    arAnchorsGranted = granted.indexOf("anchors") !== -1;
    arPlanesGranted = granted.indexOf("plane-detection") !== -1;
    arAnchor = null; arHitSource = null; arPendingAnchor = false;
    if (granted.indexOf("hit-test") !== -1 && session.requestHitTestSource && session.requestReferenceSpace) {
      session.requestReferenceSpace("viewer").then(function (viewerSpace) {
        return session.requestHitTestSource({ space: viewerSpace });
      }).then(function (src) {
        if (arActive) arHitSource = src;
      }).catch(function (err) { console.warn("[AR] hit-test unavailable", err); });
    }
    say("أيوه كده يا جعلي! أنا وبنات الأنمي معاك في أوضتك الحقيقية. التريجر للسلام، والجريب للرقص، وزرار A يخليني أمشي أجيلك، وB يثبتنا كلنا في مكاننا.");
  }
  function exitArScene() {
    arActive = false; arNeedsPlace = false; arPendingAnchor = false;
    mainBaseY = savedMainBaseY;
    if (arAnchor && arAnchor.delete) { try { arAnchor.delete(); } catch (e) { /* already gone */ } }
    arAnchor = null;
    if (arHitSource && arHitSource.cancel) { try { arHitSource.cancel(); } catch (e) { /* already gone */ } }
    arHitSource = null;
    env.visible = !real360Mode;
    real360Group.visible = real360Mode;
    if (real360Mode) scene.fog = null;
    stage.visible = true;
    xrCalib = null;
    if (savedFog) scene.fog = savedFog;
    savedFog = null;
    renderer.setClearColor(0x000000, 1);
    arShadowPlane.visible = false;
    friends.forEach(function (f) { f.shadow.material.opacity = 0.3; });
    stage.position.set(0, 0, 0);
    stage.rotation.set(0, 0, 0);
    applyZone(currentZone, false);   /* Rashida back to her zone spot */
    applyTheme(themes[themeIdx]);
    friends.forEach(function (f) {
      f.pauseUntil = 0;
      f.nextPause = elapsed + 8 + Math.random() * 6;
      if (f.savedBaseY != null) f.baseY = f.savedBaseY;
      var p = pathPoint(f.path, f.dist);
      f.group.position.set(p.x, f.baseY || 0, p.z);
    });
  }
  /* per-frame AR bookkeeping: first placement, anchor lock, floor refinement */
  function processArFrame(frame) {
    if (!arActive || !frame) return;
    var refSpace = null;
    try { refSpace = renderer.xr.getReferenceSpace(); } catch (e) { /* not ready yet */ }
    if (arNeedsPlace) {
      /* calibrate the real floor from the head pose first: a floor-origin
         space reports the head near eye height, a head-origin (local/viewer)
         space reports it near zero, whatever the granted features claimed */
      if (xrCalib && xrCalib.mode === "ar") {
        var headNow = new THREE.Vector3();
        camera.getWorldPosition(headNow);
        xrCalib.sum += headNow.y; xrCalib.n++;
        if (xrCalib.n < 24) return;
        var avgHead = xrCalib.sum / xrCalib.n;
        arFloorY = avgHead > 0.9 ? 0 : avgHead - EYE_HEIGHT;
        xrCalib = null;
      }
      arNeedsPlace = false;
      stage.visible = true;
      placeArStage(false);
    } else if (arAnchor && refSpace && frame.getPose) {
      try {
        var ap = frame.getPose(arAnchor.anchorSpace, refSpace);
        if (ap) {
          stage.position.set(ap.transform.position.x, ap.transform.position.y, ap.transform.position.z);
          var o = ap.transform.orientation;
          stage.quaternion.set(o.x, o.y, o.z, o.w);
        }
      } catch (e) { /* anchor pose can lag a frame; keep the last transform */ }
    }
    /* refine the floor height from detected planes / hit-test, but only from
       hits near the expected floor (never onto a table), and not while an
       anchor is already locking the stage to the room */
    if (!arAnchor && refSpace) {
      var candidate = null;
      if (arPlanesGranted && frame.session && frame.session.detectedPlanes && frame.getPose) {
        try {
          frame.session.detectedPlanes.forEach(function (plane) {
            if (plane.orientation !== "horizontal") return;
            var pp = frame.getPose(plane.planeSpace, refSpace);
            if (!pp) return;
            var q = new THREE.Quaternion(pp.transform.orientation.x, pp.transform.orientation.y,
              pp.transform.orientation.z, pp.transform.orientation.w);
            var normal = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
            var y = pp.transform.position.y;
            if (normal.y > 0.7 && Math.abs(y - arFloorY) < 0.45 && (candidate === null || y < candidate)) candidate = y;
          });
        } catch (e) { /* plane detection is a bonus, never a blocker */ }
      }
      if (candidate === null && arHitSource && frame.getHitTestResults) {
        try {
          var hits = frame.getHitTestResults(arHitSource);
          if (hits.length) {
            var hp = hits[0].getPose(refSpace);
            if (hp && Math.abs(hp.transform.position.y - arFloorY) < 0.45) candidate = hp.transform.position.y;
          }
        } catch (e) { /* hit-test is a bonus, never a blocker */ }
      }
      if (candidate !== null) {
        arFloorY += (candidate - arFloorY) * 0.08;
        stage.position.y += (arFloorY - stage.position.y) * 0.2;
      }
    }
    if (arPendingAnchor && refSpace && frame.createAnchor && typeof XRRigidTransform !== "undefined") {
      arPendingAnchor = false;
      try {
        var pose = new XRRigidTransform(
          { x: stage.position.x, y: stage.position.y, z: stage.position.z },
          { x: stage.quaternion.x, y: stage.quaternion.y, z: stage.quaternion.z, w: stage.quaternion.w });
        frame.createAnchor(pose, refSpace).then(function (a) {
          if (arActive) arAnchor = a;
          else if (a.delete) a.delete();
        }).catch(function (err) { console.warn("[AR] anchor failed", err); });
      } catch (e) { console.warn("[AR] anchor failed", e); }
    }
  }
  /* Quest buttons (xr-standard mapping): 4 = A (right) / X (left),
     5 = B (right) / Y (left), 3 = thumbstick click.
     A/X: Rashida walks to Mohamed. B/Y: freeze/release every character.
     Thumbstick click keeps the old reposition (AR stage / VR viewpoint). */
  function pollXrButtons() {
    var session = renderer.xr.getSession();
    if (!session || !session.inputSources) return;
    for (var i = 0; i < session.inputSources.length; i++) {
      var src = session.inputSources[i];
      var gp = src.gamepad;
      if (!gp || !gp.buttons) continue;
      var key = src.handedness || ("src" + i);
      [3, 4, 5].forEach(function (idx) {
        var pressed = !!(gp.buttons[idx] && gp.buttons[idx].pressed);
        var k = key + ":" + idx;
        if (pressed && !arBtnPrev[k]) {
          if (idx === 4 && key.indexOf("left") === 0) toggleScreen();
          else if (idx === 4) summonMainWalk();
          else if (idx === 5) toggleFreeze(true);
          else if (arActive) placeArStage(true);
          else vrReposition();
        }
        arBtnPrev[k] = pressed;
      });
    }
  }

  renderer.xr.addEventListener("sessionstart", function () {
    orbit.enabled = false;
    xrMode = xrPendingMode || "vr";
    var session = renderer.xr.getSession();
    if (session && session.addEventListener) {
      session.addEventListener("selectstart", function () { triggerWave(); });
      session.addEventListener("squeezestart", function () { triggerDance(); });
    }
    if (xrMode === "ar") {
      dolly.position.set(0, 0, 0);
      resetXrView();
      enterArScene(session);
    } else {
      dolly.position.set(0, vrEyeOffset, 2.9);
      resetXrView();
      xrEyeTarget = null;
      xrCalib = { mode: "vr", sum: 0, n: 0 };
      say(real360Mode ? "أيوه كده! إنت معايا في المكان الحقيقي 360 يا جعلي، إحنا الشخصيات بس حوالينك من غير أي إضافات. عصاية الشمال للحركة الهادية، وعصاية اليمين لفات ثابتة مريحة، وX في الدراع الشمال تفتح الشاشة العائمة وتقفلها، وA يخليني أمشي أجيلك، وB يثبتنا كلنا." : "أيوه كده! إنت معايا في الخيمة بجد يا جعلي، واقفين قصاد بعض. التحكم زي الألعاب: عصاية الشمال للحركة، وعصاية اليمين تلفك لفات ثابتة مريحة، والتريجر للسلام والجريب للرقص. زرار A يخليني أمشي أجيلك وأقف قدامك ثابتة الاتجاه، وB يثبتنا كلنا في مكاننا ودوسة تانية تفك التثبيت.");
    }
  });
  renderer.xr.addEventListener("sessionend", function () {
    summonWalk = null;
    if (charsFrozen) toggleFreeze(false);
    var wasAr = xrMode === "ar" || arActive;
    if (wasAr) exitArScene();
    xrMode = null; xrPendingMode = null;
    dolly.position.set(0, 0, 0);
    resetXrView();
    vrEyeOffset = 0;
    xrEyeTarget = null;
    xrCalib = null;
    orbit.enabled = true;
    updateCamera();
    say(wasAr
      ? "خرجت من أوضتك؟ أنا لسه هنا في الخيمة على البحر مستنياك، ودوس «معايا في أوضتك AR» في أي وقت أجيلك تاني."
      : "رجعت للشاشة العادية؟ الخيمة والبحر والشلال لسه هنا مستنيينك في أي وقت.");
  });
  /* support is probed at load only to label the VR button; never awaited on click */
  if (navigator.xr && navigator.xr.isSessionSupported) {
    navigator.xr.isSessionSupported("immersive-vr").then(function (supported) {
      if (!supported) vrBtn.textContent = "VR مش متاح هنا";
    }).catch(function () { /* the click path reports the real error */ });
  }
  function vrInIframe() {
    try { return window.self !== window.top; } catch (e) { return true; }
  }
  function xrErrorText(err, stageLabel, mode) {
    var name = (err && err.name) || "Error";
    var msg = (err && err.message) || String(err || "");
    var modeName = mode === "ar" ? "AR" : "VR";
    var btnName = mode === "ar" ? "«معايا في أوضتك AR»" : "«دخول VR»";
    var hint = "";
    if (name === "SecurityError" || name === "NotAllowedError") {
      hint = vrInIframe()
        ? "الصفحة شغالة جوه إطار، والمتصفح مانع WebXR من الإطار ده لأن صلاحية xr-spatial-tracking مش مفعّلة من الصفحة الأم. افتح الصفحة دي من اللينك المستقل في تبويب لوحده في متصفح الكويست ودوس " + btnName + " هناك."
        : "المتصفح رفض الطلب: اتأكد إن مفيش جلسة XR تانية شغالة، وإنك دايس الزر بنفسك من متصفح الكويست.";
    } else if (name === "NotSupportedError") {
      hint = mode === "ar"
        ? "حتى أبسط طلب immersive-ar من غير أي ميزات اترفض، فالمشكلة مش في الميزات المطلوبة: يا متصفح الكويست مش مفعّل الـAR/الباسثرو، يا الصفحة جوه إطار مانع WebXR. على الكويست 3S حدّث المتصفح، واتأكد إن إعداد الأوضة والجارديان متظبطين وإن الباسثرو شغال، وجرّب تفتح الصفحة من اللينك المستقل في تبويب لوحده."
        : "حتى أبسط طلب immersive-vr من غير أي ميزات اترفض، فالمشكلة مش في الميزات المطلوبة: يا المتصفح/النظارة مش مفعّلة الجلسة، يا الصفحة جوه إطار مانع WebXR. على الكويست 3S حدّث المتصفح، واتأكد إن الجارديان متظبط، وجرّب تفتح الصفحة في تبويب مستقل.";
    } else if (name === "InvalidStateError") {
      hint = "فيه جلسة XR شغالة أصلًا أو لسه بتتقفل. استنى ثواني وجرّب تاني.";
    }
    return "معرفتش أفتح " + modeName + " (" + stageLabel + "): " + name + (msg ? " — " + msg : "") + (hint ? " " + hint : "");
  }
  function enterXR(mode) {
    if (xrEntering || renderer.xr.isPresenting) return;
    var modeName = mode === "ar" ? "AR" : "VR";
    if (!window.isSecureContext) {
      showToast("معرفتش أفتح " + modeName + ": الصفحة مش في سياق آمن (HTTPS)، وWebXR بيشتغل على HTTPS بس.", 12000);
      return;
    }
    if (!navigator.xr || !navigator.xr.requestSession) {
      showToast("المتصفح ده مفيهوش WebXR أصلًا (navigator.xr مش موجود). افتح الصفحة من متصفح الكويست 3S ودوس " +
        (mode === "ar" ? "«معايا في أوضتك AR»" : "«دخول VR»") + " هناك.", 12000);
      say(mode === "ar"
        ? "هنا على الشاشة أنا في الخيمة، ولو فتحتني من متصفح الكويست ودست «معايا في أوضتك AR» هظهر معاك في أوضتك الحقيقية."
        : "هنا على الشاشة تقدر تلف حواليا بالسحب وتشوف الخيمة والطبيعة، ولو فتحتني من الكويست هندخل VR بجد.");
      return;
    }
    xrEntering = true;
    xrPendingMode = mode;
    var btn = mode === "ar" ? arBtn : vrBtn;
    var oldLabel = btn.textContent;
    vrBtn.disabled = true;
    arBtn.disabled = true;
    btn.textContent = mode === "ar" ? "بيفتح AR…" : "بيفتح VR…";
    /* Graded ladders, weakest last. requiredFeatures is always empty/absent
       and "layers" is never mentioned anywhere; the last attempts are bare
       requestSession calls with no init object at all. */
    var attempts = mode === "ar" ? [
      { label: "hit-test/anchors/plane-detection/local-floor اختيارية",
        init: { requiredFeatures: [], optionalFeatures: ["local-floor", "bounded-floor", "hit-test", "anchors", "plane-detection"] } },
      { label: "local-floor/hit-test اختيارية",
        init: { requiredFeatures: [], optionalFeatures: ["local-floor", "hit-test"] } },
      { label: "local-floor اختيارية بس",
        init: { requiredFeatures: [], optionalFeatures: ["local-floor"] } },
      { label: "من غير أي ميزات خالص، مرجع local", init: null, ref: "local" },
      { label: "من غير أي ميزات خالص (bare immersive-ar)، مرجع viewer", init: null, ref: "viewer" }
    ] : [
      { label: "local-floor/bounded-floor اختيارية",
        init: { requiredFeatures: [], optionalFeatures: ["local-floor", "bounded-floor"] } },
      { label: "من غير أي ميزات خالص، مرجع local", init: null, ref: "local" },
      { label: "من غير أي ميزات خالص (bare immersive-vr)، مرجع viewer", init: null, ref: "viewer" }
    ];
    var lastErr = null, lastStage = "";
    function finish(ok) {
      xrEntering = false;
      vrBtn.disabled = false;
      arBtn.disabled = false;
      btn.textContent = ok ? (mode === "ar" ? "معايا في أوضتك AR" : "دخول VR") : oldLabel;
      if (ok) chirp([880, 1175]);
      else xrPendingMode = null;
    }
    function pickRef(granted, preferred) {
      if (preferred) return preferred;
      if (granted.indexOf("local-floor") !== -1) return "local-floor";
      if (granted.indexOf("bounded-floor") !== -1) return "bounded-floor";
      if (granted.indexOf("local") !== -1) return "local";
      /* browser reported nothing: try the floor; a setSession failure here
         simply moves on to the next, weaker attempt */
      if (granted.length === 0) return "local-floor";
      return "viewer";
    }
    /* three.js prefers a projection layer whenever XRWebGLBinding exists,
       granted or not, and that call throws without the grant. Hide
       createProjectionLayer until setSession settles so three.js falls back
       to a plain XRWebGLLayer baseLayer, which needs no feature. */
    function setSessionCompat(session) {
      var proto = (typeof XRWebGLBinding !== "undefined" && XRWebGLBinding.prototype) || null;
      var saved = null, removed = false;
      if (proto && "createProjectionLayer" in proto) {
        saved = proto.createProjectionLayer;
        try { removed = delete proto.createProjectionLayer; } catch (e) { removed = false; }
        if ("createProjectionLayer" in proto) removed = false;
      }
      function restore() {
        if (removed && proto && !("createProjectionLayer" in proto)) {
          try { proto.createProjectionLayer = saved; } catch (e) { /* leave hidden */ }
        }
        removed = false;
      }
      var pending;
      try { pending = renderer.xr.setSession(session); }
      catch (err) { restore(); return Promise.reject(err); }
      return Promise.resolve(pending).then(
        function (value) { restore(); return value; },
        function (err) { restore(); throw err; }
      );
    }
    function tryAttempt(i) {
      if (i >= attempts.length) {
        finish(false);
        showToast(xrErrorText(lastErr, lastStage, mode), 20000);
        return;
      }
      var attempt = attempts[i];
      /* first call happens synchronously in the click handler on purpose;
         the bare attempts pass no init object at all */
      var request = attempt.init
        ? navigator.xr.requestSession(mode === "ar" ? "immersive-ar" : "immersive-vr", attempt.init)
        : navigator.xr.requestSession(mode === "ar" ? "immersive-ar" : "immersive-vr");
      request
        .then(function (session) {
          var granted = session.enabledFeatures || [];
          var ref = pickRef(granted, attempt.ref);
          renderer.xr.setReferenceSpaceType(ref);
          /* first guess only: three.js can silently fall back to a viewer
             space when local-floor is not granted, which used to leave the
             head at floor level. Real calibration from the head pose runs
             on the first frames of the session and overrides this. */
          vrEyeOffset = (mode === "vr" && ref !== "local-floor" && ref !== "bounded-floor") ? EYE_HEIGHT : 0;
          if (mode === "ar") arFloorY = (ref === "local-floor" || ref === "bounded-floor") ? 0 : -EYE_HEIGHT;
          return setSessionCompat(session).catch(function (err) {
            lastErr = err; lastStage = "تجهيز الجلسة/" + ref + " (" + attempt.label + ")";
            console.error("[" + modeName + "] setSession failed (" + ref + ")", err);
            vrEyeOffset = 0;
            if (mode === "ar" && arActive) exitArScene();
            xrMode = null;
            var ended = session.end ? session.end().catch(function () {}) : Promise.resolve();
            return ended.then(function () { tryAttempt(i + 1); });
          });
        })
        .then(function () { if (renderer.xr.isPresenting) finish(true); })
        .catch(function (err) {
          lastErr = err; lastStage = "طلب الجلسة (" + attempt.label + ")";
          console.error("[" + modeName + "] requestSession failed (" + attempt.label + ")", err);
          /* permission/gesture refusals will not heal by retrying weaker spaces */
          if (err && (err.name === "SecurityError" || err.name === "NotAllowedError")) {
            finish(false);
            showToast(xrErrorText(err, lastStage, mode), 20000);
            return;
          }
          tryAttempt(i + 1);
        });
    }
    tryAttempt(0);
  }
  vrBtn.addEventListener("click", function () { enterXR("vr"); });
  arBtn.addEventListener("click", function () { enterXR("ar"); });
  var xrForward = new THREE.Vector3(), xrRight = new THREE.Vector3(), xrHead = new THREE.Vector3();
  var xrDelta = new THREE.Vector3(), xrOffset = new THREE.Vector3();
  var xrEuler = new THREE.Euler(0, 0, 0, "YXZ");
  var Y_AXIS = new THREE.Vector3(0, 1, 0);
  function resetXrView() {
    xrYaw = 0;
    xrPitch = 0;
    xrVelocity.set(0, 0, 0);
    xrMoveBasisYaw = null;
    xrSnapArmed = true;
    xrTurnPulse = 0;
    vignetteMat.opacity = 0;
    vignette.visible = false;
    dolly.quaternion.identity();
  }
  var xrCamQuat = new THREE.Quaternion();
  function updateVignette(dt) {
    var speedRatio = Math.min(1, xrVelocity.length() / 1.45);
    xrTurnPulse = Math.max(0, xrTurnPulse - dt * 3.2);
    var target = Math.min(1, speedRatio * 0.9 + xrTurnPulse * 0.55);
    vignetteMat.opacity += (target - vignetteMat.opacity) *
      Math.min(1, dt * (target > vignetteMat.opacity ? 10 : 5));
    vignette.visible = vignetteMat.opacity > 0.01;
    if (!vignette.visible) return;
    camera.getWorldPosition(xrHead);
    camera.getWorldDirection(xrForward);
    vignette.position.copy(xrHead).addScaledVector(xrForward, 0.55);
    camera.getWorldQuaternion(xrCamQuat);
    vignette.quaternion.copy(xrCamQuat);
  }
  /* Rebuild the view from separate yaw + pitch values (YXZ), pivoting on
     Mohamed's head. Composing one-off axis rotations instead would let a
     pitch after a turn tilt the horizon; this keeps it level. */
  function applyXrViewAroundHead() {
    camera.getWorldPosition(xrHead);
    xrEuler.set(xrPitch, xrYaw, 0);
    dolly.quaternion.setFromEuler(xrEuler);
    xrOffset.copy(camera.position).applyQuaternion(dolly.quaternion);
    dolly.position.copy(xrHead).sub(xrOffset);
  }
  function sourceHand(src) {
    if (src.handedness === "left" || src.handedness === "right") return src.handedness;
    var profiles = (src.profiles || []).join(" ").toLowerCase();
    if (profiles.indexOf("left") !== -1) return "left";
    if (profiles.indexOf("right") !== -1) return "right";
    return "";
  }
  /* Quest thumbsticks use axes[2]/axes[3] in the xr-standard mapping.
     A radial deadzone plus a gentle response curve gives fine control near
     the centre without making diagonal movement faster than straight. */
  function stickVector(gp) {
    if (!gp || !gp.axes || gp.axes.length < 2) return null;
    var pair = gp.axes.length >= 4 ? 2 : 0;
    var x = THREE.MathUtils.clamp(Number(gp.axes[pair]) || 0, -1, 1);
    var y = THREE.MathUtils.clamp(Number(gp.axes[pair + 1]) || 0, -1, 1);
    var magnitude = Math.hypot(x, y);
    if (magnitude < 0.16) return { x: 0, y: 0 };
    var scaled = Math.min(1, (magnitude - 0.16) / 0.84);
    var curved = Math.pow(scaled, 1.3);
    return { x: x / magnitude * curved, y: y / magnitude * curved };
  }
  /* Comfort controls in VR (Mohamed reported headache while moving):
     - right stick = 30-degree SNAP turn per flick, no smooth yaw and no
       artificial pitch at all (both are top motion-sickness triggers)
     - left stick = walk at a calm 1.45 m/s max with smoothed accel/decel
     - heading is locked when the stick is first pushed, so looking around
       mid-walk does not swing the walking direction
     - a peripheral vignette fades in while moving/turning
     AR deliberately keeps physical movement through the real room instead. */
  function xrControls(dt) {
    var session = renderer.xr.getSession();
    if (!session || !session.inputSources) return;
    var left = null, right = null, unhanded = [];
    for (var i = 0; i < session.inputSources.length; i++) {
      var src = session.inputSources[i];
      if (!src.gamepad || src.gamepad.connected === false) continue;
      if ((src.profiles || []).join(" ").toLowerCase().indexOf("hand") !== -1) continue;
      var hand = sourceHand(src);
      if (hand === "left") left = src.gamepad;
      else if (hand === "right") right = src.gamepad;
      else unhanded.push(src.gamepad);
    }
    unhanded.forEach(function (gp) {
      if (!left) left = gp;
      else if (!right) right = gp;
    });

    /* snap turn first, so movement follows the newest facing */
    var look = stickVector(right);
    if (look) {
      if (Math.abs(look.x) < 0.35) xrSnapArmed = true;
      else if (xrSnapArmed && Math.abs(look.x) > 0.65) {
        xrSnapArmed = false;
        var snap = (look.x > 0 ? -1 : 1) * Math.PI / 6;  /* push right: turn right 30 deg */
        xrYaw = Math.atan2(Math.sin(xrYaw + snap), Math.cos(xrYaw + snap));
        if (xrMoveBasisYaw !== null) xrMoveBasisYaw += snap;
        xrTurnPulse = 1;
        applyXrViewAroundHead();
      }
    }
    if (xrPitch !== 0) {           /* settle any legacy pitch back to level */
      xrPitch += (0 - xrPitch) * Math.min(1, dt * 4);
      if (Math.abs(xrPitch) < 0.001) xrPitch = 0;
      applyXrViewAroundHead();
    }

    var move = stickVector(left);
    var desired = xrDelta.set(0, 0, 0);   /* reused as desired velocity */
    if (move && (move.x || move.y)) {
      if (xrMoveBasisYaw === null) {
        camera.getWorldDirection(xrForward);
        xrForward.y = 0;
        xrMoveBasisYaw = xrForward.lengthSq() < 0.0025
          ? xrYaw
          : Math.atan2(-xrForward.x, -xrForward.z);
      }
      xrForward.set(-Math.sin(xrMoveBasisYaw), 0, -Math.cos(xrMoveBasisYaw));
      xrRight.crossVectors(xrForward, Y_AXIS);
      var fwdAmt = -move.y;               /* push up: walk forward */
      if (fwdAmt < 0) fwdAmt *= 0.7;      /* backing up is slower */
      desired.addScaledVector(xrForward, fwdAmt)
        .addScaledVector(xrRight, move.x * 0.75)  /* strafing is slower */
        .multiplyScalar(1.45);
      if (desired.length() > 1.45) desired.setLength(1.45);
    }
    /* smooth acceleration / deceleration instead of instant start-stop */
    var rate = desired.lengthSq() > 0.0001 ? 4.2 : 6.0;
    xrVelocity.lerp(desired, 1 - Math.exp(-dt * rate));
    if (desired.lengthSq() <= 0.0001 && xrVelocity.length() < 0.04) {
      xrVelocity.set(0, 0, 0);
      xrMoveBasisYaw = null;
    }
    if (xrVelocity.lengthSq() > 0.000001) {
      var step = desired.copy(xrVelocity).multiplyScalar(dt);
      /* keep his head on/around the island without snapping him back if he
         has physically stepped outside the boundary in roomscale */
      camera.getWorldPosition(xrHead);
      var centerX = real360Mode ? 0 : 3, centerZ = real360Mode ? -0.4 : -4;
      var radiusX = real360Mode ? 7 : 23, radiusZ = real360Mode ? 7 : 17;
      var currentNorm = Math.pow((xrHead.x - centerX) / radiusX, 2) +
        Math.pow((xrHead.z - centerZ) / radiusZ, 2);
      var targetX = xrHead.x + step.x, targetZ = xrHead.z + step.z;
      var targetNorm = Math.pow((targetX - centerX) / radiusX, 2) +
        Math.pow((targetZ - centerZ) / radiusZ, 2);
      if (currentNorm <= 1 && targetNorm > 1) {
        var boundaryScale = 1 / Math.sqrt(targetNorm);
        step.x = centerX + (targetX - centerX) * boundaryScale - xrHead.x;
        step.z = centerZ + (targetZ - centerZ) * boundaryScale - xrHead.z;
        xrVelocity.multiplyScalar(0.4);   /* bleed speed at the boundary */
      }
      dolly.position.add(step);
    }
    updateVignette(dt);
  }
  /* measure the real head pose and lift the dolly so Mohamed's eye sits at
     EYE_HEIGHT whatever reference space the browser actually granted */
  function calibrateEye(dt) {
    if (xrCalib && xrCalib.mode === "vr") {
      camera.getWorldPosition(xrHead);
      xrCalib.sum += xrHead.y;
      xrCalib.n++;
      if (xrCalib.n >= 30) {
        vrEyeOffset = THREE.MathUtils.clamp(EYE_HEIGHT - camera.position.y, -0.25, 1.85);
        xrEyeTarget = EYE_HEIGHT;
        xrCalib = null;
      }
    }
    if (xrEyeTarget !== null) {
      /* settle on the head's actual height, then stop: a fixed dolly-height
         target would fight right-stick pitch, which moves the dolly origin
         around the head while the head itself stays put */
      camera.getWorldPosition(xrHead);
      var eyeDelta = xrEyeTarget - xrHead.y;
      if (Math.abs(eyeDelta) < 0.002) xrEyeTarget = null;
      else dolly.position.y += eyeDelta * Math.min(1, dt * 3.5);
    }
  }
  function vrReposition() {
    resetXrView();
    vrEyeOffset = THREE.MathUtils.clamp(EYE_HEIGHT - camera.position.y, -0.25, 1.85);
    dolly.position.set(0, vrEyeOffset, 2.9);
    xrEyeTarget = null;
    xrCalib = { mode: "vr", sum: 0, n: 0 };
    waveStart = elapsed;
    waveUntil = Math.max(waveUntil, elapsed + 2.2);
    say(real360Mode ? "أهو، رجعت واقف في نص المكان تاني يا جعلي، وإحنا حواليك." : "أهو، رجعت واقف قدام الخيمة تاني يا جعلي، والفيلا على يمينك: المكتب تحت والشقة فوق.");
    chirp([880, 1175]);
  }

  /* idle lines */
  var idleLines = [
    "أسونا وريم شغالين معايا في المكتب، وهيناتا وساكورا فوق في الشقة، وباقي البنات على الشاطئ… كل بنت ليها مهمة يا جعلي.",
    "الفيلا على البحر والخيمة ركن الاستراحة والشلال على الشمال، كله بقى مشروع واحد.",
    "موديلي الـ3D الجديد خلص، والبنات هيتحولوا 3D واحدة كل يوم.",
    "دوس «خريطة الشغل والمهام» وهتشوف الشغل والتقديمات والملفات المحفوظة وطابور الـ3D."
  ];
  var idleIdx = 0;
  var photoIdleLines = [
    "أسونا وريم شغالين معايا في المكتب، وهيناتا وساكورا فوق في الشقة، وباقي البنات على الشاطئ… كل بنت ليها مهمة يا جعلي.",
    "أنا بتنقل بين المكتب والشقة والشاطئ وبغيّر لبسي حسب ساعة الرياض، أو ابعتني بنفسك من أزرار الأماكن.",
    "لف حوالين الفيلا والخيمة يا جعلي، وادخل VR من الكويست عشان تمشي بينا بجد.",
    "بدّل لموديلي الـ3D الجديد من الزرار اللي تحت، وشوفني واقفة مظبوطة."
  ];
  setInterval(function () {
    if (elapsed < waveUntil || elapsed < danceUntil || renderer.xr.isPresenting) return;
    idleIdx = (idleIdx + 1) % idleLines.length;
    say(charMode === "photo" ? photoIdleLines[idleIdx] : idleLines[idleIdx]);
  }, 15000);

  /* ---------- resize ---------- */
  var framedOnce = false;
  function frameCamera() {
    var w = window.innerWidth, h = window.innerHeight;
    if (!framedOnce) {
      framedOnce = true;
      if (w < h && !real360Mode) {
        /* portrait cannot hold tent + villa side by side: open on the
           villa front with the office and apartment showing through glass */
        orbit.tTarget.copy(villaPoint(-0.5, 2.6, -3));
        orbit.tTheta = -0.08; orbit.tPhi = 1.4; orbit.tRadius = 18;
      }
      orbit.radius = orbit.tRadius;
      orbit.target.copy(orbit.tTarget);
      orbit.theta = orbit.tTheta; orbit.phi = orbit.tPhi;
    }
    camera.aspect = w / h;
    camera.fov = w < h ? 54 : 40;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener("resize", frameCamera);
  frameCamera();

  /* ---------- friends: stroll their paths, pause and wave ---------- */
  function pathPoint(path, dist) {
    if (path.type === "ellipse") {
      var a = dist / ((path.rx + path.rz) / 2);
      return { x: path.cx + Math.cos(a) * path.rx, z: path.cz + Math.sin(a) * path.rz,
               dx: -Math.sin(a) * path.rx, dz: Math.cos(a) * path.rz };
    }
    var pts = path.points, total = 0, segs = [];
    for (var i = 0; i < pts.length - 1; i++) {
      var len = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      segs.push(len); total += len;
    }
    var d = THREE.MathUtils.clamp(dist, 0, total);
    for (var j = 0; j < segs.length; j++) {
      if (d <= segs[j] || j === segs.length - 1) {
        var f = segs[j] ? d / segs[j] : 0;
        return { x: pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f,
                 z: pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f,
                 dx: pts[j + 1][0] - pts[j][0], dz: pts[j + 1][1] - pts[j][1], total: total };
      }
      d -= segs[j];
    }
  }
  var arHeadWorld = new THREE.Vector3(), arHeadLocal = new THREE.Vector3();
  function userLocalPos() {
    camera.getWorldPosition(arHeadWorld);
    arHeadLocal.copy(arHeadWorld);
    stage.worldToLocal(arHeadLocal);
    return arHeadLocal;
  }
  /* one friend's hologram motion, like Sahib's own hologram: the planes
     yaw to face Mohamed while the image crossfades front -> side -> back
     by the angle he views her from relative to the way she faces. She
     faces her walking direction while she strolls (sideways past him =
     profile, away from him = back, toward him = front) and turns to
     face him to wave or dance. She sways and breathes in the shader,
     bobs while she strolls, hops and tilts to wave, and hops with a
     little spin-flip to dance. */
  function animateFriend(f, t, dt, mode, phase, calm) {
    friendTime.value = t;
    var user = userLocalPos();
    var wantYaw = Math.atan2(user.x - f.group.position.x, user.z - f.group.position.z);
    var dyaw = ((wantYaw - f.yaw) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
    f.yaw += dyaw * Math.min(1, dt * 6);
    f.inner.rotation.y = f.yaw;
    var waving = mode === "wave", dancing = mode === "dance", walking = mode === "walk";
    /* her facing eases toward her heading (or toward Mohamed when she
       stops to wave/dance), so turns crossfade through the side view */
    var wantFacing = walking ? f.heading : wantYaw;
    if (f.facing == null) f.facing = wantFacing;
    var dfacing = ((wantFacing - f.facing) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
    f.facing += dfacing * Math.min(1, dt * (walking ? 3.2 : 4.5));
    if ((f === namiFriend && namiMixer) || (f === robinFriend && robinMixer)) {
      /* real 3D Nami/Robin: face her heading (or Mohamed to wave/dance),
         no hologram crossfade/tilt/flip, clips do the moving */
      var isRobin = f === robinFriend;
      f.inner.rotation.y = f.facing;
      f.inner.rotation.z = 0;
      f.inner.scale.set(1, 1, 1);
      f.group.position.y = f.baseY || 0;
      f.shadow.scale.set(1.2, 0.8, 1);
      f.shadow.material.opacity = arActive ? 0.45 : 0.3;
      if (walking) (isRobin ? robinPlay : namiPlay)("Walk", false);
      else if (dancing) (isRobin ? robinPlay : namiPlay)(danceClipName, false);
      else if (waving) (isRobin ? robinPlay : namiPlay)("Wave", true);
      else (isRobin ? robinPlay : namiPlay)("Idle", false);
      (isRobin ? robinMixer : namiMixer).update(dt * (reduced ? 0.5 : 1));
      return;
    }
    var relYaw = ((wantYaw - f.facing) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
    var glowPulse = 0.13 + Math.sin(t * 2.4 + f.phase) * 0.04;
    var k = 1 - Math.exp(-dt * 5);
    f.views.forEach(function (v) {
      var diff = ((relYaw - v.angle) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      var w = Math.max(0, 1 - Math.abs(diff) / (Math.PI / 2));
      w = w * w * (3 - 2 * w);
      v.mat.opacity = w;
      v.mesh.visible = w > 0.003;
      v.glowMat.opacity = w * glowPulse;
      v.glow.visible = w > 0.003;
      [v.mat, v.glowMat].forEach(function (m) {
        var u = m.userData.uniforms;
        u.uWave.value += ((waving ? 1 : 0) - u.uWave.value) * k;
        u.uDance.value += ((dancing ? 1 : 0) - u.uDance.value) * k;
      });
    });
    var hop = 0, tilt = Math.sin(t * 0.55 + f.phase) * 0.018 * calm;
    var sx = 1, sy = 1 + Math.sin(t * 1.65 + f.phase) * 0.006 * calm;
    var bob = Math.sin(t * 1.65 + f.phase) * 0.008 * calm;
    if (walking) {
      bob = Math.abs(Math.sin(phase)) * 0.045 * calm;
      tilt = Math.sin(phase) * 0.055 * calm;
      sy = 1 + Math.sin(phase * 2) * 0.012 * calm;
    } else if (waving) {
      hop = Math.abs(Math.sin(t * 7 + f.phase)) * 0.045 * calm;
      tilt = Math.sin(t * 7 + f.phase) * 0.07 * calm;
      sx = 1 + Math.sin(t * 14 + f.phase) * 0.02 * calm;
    } else if (dancing) {
      var dp = t - danceStart;
      hop = Math.abs(Math.sin(dp * 6.2 + f.phase)) * 0.10 * calm;
      tilt = Math.sin(dp * 6.2 + f.phase) * 0.09 * calm;
      var local = dp - (friends.indexOf(f) % 3) * 0.35;
      if (local > 0 && local < 1.4) {
        var e = local / 1.4, ease = e < 0.5 ? 2 * e * e : 1 - Math.pow(-2 * e + 2, 2) / 2;
        var flip = Math.cos(ease * Math.PI * 2);
        sx = (flip < 0 ? -1 : 1) * Math.max(Math.abs(flip), 0.07);
      } else {
        sx = 1 + Math.sin(dp * 6.2 + f.phase) * 0.035 * calm;
      }
      sy = 1 + Math.sin(dp * 12.4 + f.phase) * 0.02 * calm;
    }
    f.group.position.y = (f.baseY || 0) + bob + hop;
    f.inner.rotation.z = tilt;
    f.inner.scale.set(sx, sy, 1);
    var sh = 1 - hop * 1.1;
    f.shadow.scale.set(1.2 * sh, 0.8 * sh, 1);
    f.shadow.material.opacity = arActive ? 0.45 : 0.3;
    var ringPulse = 1 + Math.sin(t * 2.2 + f.phase) * 0.05;
    f.ring.scale.set(ringPulse, ringPulse, 1);
    f.ring.material.opacity = 0.24 + Math.sin(t * 2.2 + f.phase) * 0.09;
  }
  /* AR: the anime girls stroll in a slow circle around Mohamed on his
     real floor, pause to wave at him, and join the dance when he squeezes */
  function updateFriendAR(f, t, dt, calm) {
    if (f.arAngle == null) { f.arAngle = 1; f.arRadius = 2; f.arDir = 1; f.arSpeed = 0.14; }
    /* orbit centre is where Mohamed stood when the stage was placed
       (stage-local 0, 1.7); facing uses his live position */
    var cx = 0, cz = 1.7;
    var x = cx + Math.sin(f.arAngle) * f.arRadius;
    var z = cz - Math.cos(f.arAngle) * f.arRadius;
    f.group.position.set(x, 0, z);
    if (t < danceUntil) {
      animateFriend(f, t, dt, "dance", f.walkPhase, calm);
      return;
    }
    if (t < waveUntil || t < f.pauseUntil) {
      animateFriend(f, t, dt, "wave", f.walkPhase, calm);
      return;
    }
    if (t > f.nextPause) {
      f.pauseUntil = t + 2.8;
      f.nextPause = t + 12 + Math.random() * 7;
      animateFriend(f, t, dt, "wave", f.walkPhase, calm);
      return;
    }
    f.arAngle += f.arDir * f.arSpeed * dt * calm;
    x = cx + Math.sin(f.arAngle) * f.arRadius;
    z = cz - Math.cos(f.arAngle) * f.arRadius;
    f.group.position.set(x, 0, z);
    /* tangent of her circle around Mohamed = her walking direction, so
       the hologram shows her profile as she passes and her back as she
       walks away around him */
    f.heading = Math.atan2(Math.cos(f.arAngle) * f.arDir, Math.sin(f.arAngle) * f.arDir);
    f.walkPhase += dt * f.arSpeed * f.arRadius * 5.2 * calm;
    animateFriend(f, t, dt, "walk", f.walkPhase, calm);
  }
  function updateFriend(f, t, dt, calm) {
    if (arActive) { updateFriendAR(f, t, dt, calm); return; }
    if (t < danceUntil || t < waveUntil) {
      /* the whole anime crew joins Sahib's greeting / dance, facing Mohamed */
      animateFriend(f, t, dt, t < danceUntil ? "dance" : "wave", f.walkPhase, calm);
      return;
    }
    if (t < f.pauseUntil) {
      animateFriend(f, t, dt, "wave", f.walkPhase, calm);
      return;
    }
    if (t > f.nextPause) {
      f.pauseUntil = t + 2.8;
      f.nextPause = t + 13 + Math.random() * 7;
      animateFriend(f, t, dt, "wave", f.walkPhase, calm);
      return;
    }
    f.dist += f.dir * f.speed * dt * calm;
    var p = pathPoint(f.path, f.dist);
    if (f.path.type === "line") {
      if (f.dist >= p.total) { f.dist = p.total; f.dir = -1; f.pauseUntil = t + 3; f.nextPause = t + 16; }
      if (f.dist <= 0) { f.dist = 0; f.dir = 1; f.pauseUntil = t + 3; f.nextPause = t + 16; }
      p = pathPoint(f.path, f.dist);
    }
    f.group.position.set(p.x, 0, p.z);
    f.heading = Math.atan2(p.dx * f.dir, p.dz * f.dir);
    f.walkPhase += dt * f.speed * 3.6 * calm;
    animateFriend(f, t, dt, "walk", f.walkPhase, calm);
  }

  /* ---------- main loop ---------- */
  var frameCount = 0;
  function animate(time, frame) {
    var nowMs = performance.now();
    var dt = Math.min((nowMs - lastNow) / 1000, 0.05);
    lastNow = nowMs;
    elapsed += dt;
    var t = elapsed;
    var calm = reduced ? 0.3 : 1;

    /* B-button freeze: every character holds position, facing and pose;
       only Mohamed's own movement, the buttons and the environment run */
    if (!charsFrozen) {
    var walkingToUser = updateSummonWalk(dt);
    var mainMode = walkingToUser ? "walk"
      : t < danceUntil ? "dance" : t < waveUntil ? "wave" : "idle";
    if (charMode === "photo") {
      /* hologram: her facing stays put (fixed yaw, never rotates with
         Mohamed), the image crossfades by the angle he views her from */
      photoGroup.rotation.y = mainBaseYaw;
      var holoUser = userLocalPos();
      var relYaw = Math.atan2(holoUser.x - photoGroup.position.x, holoUser.z - photoGroup.position.z)
        - photoGroup.rotation.y;
      animatePhoto(t, dt, mainMode, calm, relYaw);
      if (walkingToUser) photoGroup.position.y += Math.abs(Math.sin(t * 7)) * 0.035 * calm;
    } else {
      /* 3D model: fixed facing too — she does not turn as he circles her */
      modelGroup.rotation.y = mainBaseYaw;
      updateRealModel(t, dt, mainMode);
    }
    friends.forEach(function (f) { updateFriend(f, t, dt, calm); });
    updateWoman(t, dt, mainMode);
    updateApose(t, dt, mainMode);
    updateDiverseGirls(t, dt, mainMode);
    }

    if (screenOpen) screenGroup.position.y = screenBaseY + Math.sin(t * 1.1) * 0.018;
    /* living environment (hidden in AR and in the clean 360 place) */
    if (!arActive && !real360Mode) {
    fallTex.offset.y -= dt * 0.85;
    fallTex2.offset.y -= dt * 1.3;
    seaTex.offset.x += dt * 0.006;
    seaTex.offset.y += dt * 0.011;
    pondFoam.scale.setScalar(1 + Math.sin(t * 2.4) * 0.12);
    pondFoam.material.opacity = 0.5 + Math.sin(t * 2.4) * 0.18;
    anim.mists.forEach(function (mist) {
      var cyc = (t * 0.22 + mist.userData.phase) % 1;
      mist.position.y = 0.4 + cyc * 1.7;
      mist.material.opacity = 0.34 * (1 - cyc);
      var s = 1.4 + cyc * 1.6;
      mist.scale.set(s, s * 0.68, 1);
    });
    anim.foams.forEach(function (foam) {
      foam.position.z = foam.userData.baseZ + Math.sin(t * 0.7 + foam.userData.phase) * 0.45;
      foam.material.opacity = 0.38 + Math.sin(t * 0.7 + foam.userData.phase) * 0.2;
    });
    sparkMat.opacity = 0.55 + Math.sin(t * 2.2) * 0.3;
    anim.palms.forEach(function (p) {
      p.crown.rotation.z = Math.sin(t * 0.9 + p.phase) * 0.035 * calm;
      p.crown.rotation.x = Math.cos(t * 0.7 + p.phase) * 0.028 * calm;
    });
    anim.clouds.forEach(function (cloud) {
      cloud.position.x += cloud.userData.speed * dt * calm;
      if (cloud.position.x > 70) cloud.position.x = -70;
    });
    anim.birds.forEach(function (bird) {
      var u = bird.userData;
      u.angle += dt * u.speed * calm;
      bird.position.set(Math.cos(u.angle) * u.radius, u.height + Math.sin(t * 0.9 + u.angle * 3) * 0.5,
        16 + Math.sin(u.angle) * u.radius * 0.55);
      bird.rotation.y = -u.angle;
      var flap = Math.sin(t * 7 + u.angle * 10) * 0.55 * calm;
      u.wingL.rotation.z = flap; u.wingR.rotation.z = -flap;
    });
    anim.butterflies.forEach(function (bf) {
      var u = bf.userData;
      bf.position.set(u.cx + Math.sin(t * 0.55 + u.phase) * 1.15,
        0.95 + Math.sin(t * 1.7 + u.phase) * 0.3,
        u.cz + Math.cos(t * 0.42 + u.phase) * 1.0);
      bf.rotation.y = Math.sin(t * 0.55 + u.phase) * 1.2;
      var flap = Math.sin(t * 16 + u.phase) * 0.95 * calm;
      u.wingL.rotation.y = flap; u.wingR.rotation.y = -flap;
    });
    pollen.rotation.y = t * 0.014 * calm;
    if (partyGroup.userData.flame) {
      var flick = 0.85 + Math.sin(t * 11) * 0.12 + Math.sin(t * 23) * 0.06;
      partyGroup.userData.flame.scale.set(0.65 * flick, 0.9 * (2 - flick), 1);
      partyGroup.userData.flame.material.opacity = 0.75 + Math.sin(t * 9) * 0.12;
    }
    lanternLight.intensity = themes[themeIdx].lanternLight * (1 + Math.sin(t * 7.3) * 0.06);
    }

    frameCount++;
    if (frameCount % 6 === 0) renderer.shadowMap.needsUpdate = true;  /* steadier XR frame rate */
    if (arActive) {
      processArFrame(frame);
      pollXrButtons();
    } else if (renderer.xr.isPresenting) {
      calibrateEye(dt);
      xrControls(dt);
      pollXrButtons();
    }
    else if (orbit.enabled) updateCamera();
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(animate);
}
/* defer the heavy 3D setup so the page itself loads instantly */
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", function () { setTimeout(initSahib, 30); });
} else {
  setTimeout(initSahib, 30);
}
