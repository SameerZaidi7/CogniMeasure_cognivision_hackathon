/**
 * CogniMeasure Round 3 - Intelligence: Detect & Measure
 * Uses TensorFlow.js COCO-SSD (on-device, no API key needed)
 * Auto-detects objects → draws bounding box → measures edge-to-edge
 */

import React, { useRef, useEffect, useState } from 'react';
import {
  StyleSheet, View, StatusBar,
  PermissionsAndroid, Text, TouchableOpacity
} from 'react-native';
import { WebView } from 'react-native-webview';

const HTML = `
<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { background:#000; overflow:hidden; font-family:-apple-system,sans-serif; }
  #container { position:relative; width:100vw; height:100vh; }
  video {
    position:absolute; top:0; left:0;
    width:100%; height:100%; object-fit:cover;
  }
  canvas {
    position:absolute; top:0; left:0;
    width:100%; height:100%;
  }

  /* Top HUD */
  #hud {
    position:absolute; top:0; left:0; right:0;
    padding:48px 20px 16px;
    background:linear-gradient(to bottom,rgba(0,0,0,0.75),transparent);
    display:flex; align-items:center; gap:10px; pointer-events:none;
  }
  #hud-title { color:#fff; font-size:20px; font-weight:800; }
  .badge {
    border-radius:6px; padding:3px 8px;
    font-size:11px; color:#fff; font-weight:800; letter-spacing:1px;
  }
  .badge-ar  { background:#7C3AED; }
  .badge-cv  { background:#06D6A0; color:#000; }

  /* Status bar */
  #status-bar {
    position:absolute; top:100px; left:20px; right:20px;
    background:rgba(0,0,0,0.65);
    border:1px solid rgba(255,255,255,0.1);
    border-radius:14px; padding:12px 16px;
    display:flex; align-items:center; gap:10px;
    pointer-events:none;
  }
  #status-dot {
    width:10px; height:10px; border-radius:50%;
    background:#F59E0B; flex-shrink:0;
    animation: pulse 1s infinite;
  }
  #status-dot.ready { background:#06D6A0; animation:none; }
  #status-dot.detecting { background:#7C3AED; animation:pulse 0.5s infinite; }
  @keyframes pulse {
    0%,100% { opacity:1; } 50% { opacity:0.3; }
  }
  #status-text { color:#fff; font-size:14px; font-weight:600; }

  /* Detection result card */
  #result-card {
    position:absolute; top:160px;
    left:50%; transform:translateX(-50%);
    background:rgba(10,10,30,0.9);
    border:1.5px solid #7C3AED;
    border-radius:20px; padding:16px 24px;
    text-align:center; min-width:220px;
    opacity:0; transition:opacity 0.3s;
    pointer-events:none;
  }
  #result-card.show { opacity:1; }
  #obj-label  { color:#9D5CF6; font-size:13px; font-weight:700; text-transform:uppercase; letter-spacing:1px; }
  #obj-name   { color:#fff; font-size:22px; font-weight:800; margin:4px 0; }
  #obj-conf   { color:#8B84A8; font-size:12px; margin-bottom:12px; }
  #obj-dist   { color:#fff; font-size:40px; font-weight:900; letter-spacing:-1px; }
  #obj-unit   { color:#8B84A8; font-size:18px; font-weight:600; }
  #obj-chips  { display:flex; gap:8px; justify-content:center; margin-top:8px; }
  .chip { background:rgba(124,58,237,0.3); border-radius:8px; padding:4px 10px; color:#9D5CF6; font-size:13px; font-weight:700; }

  /* Scan button */
  #bottom {
    position:absolute; bottom:0; left:0; right:0;
    padding:16px 20px 40px;
    background:linear-gradient(to top,rgba(0,0,0,0.8),transparent);
    display:flex; flex-direction:column; align-items:center; gap:10px;
  }
  #scan-btn {
    background:#7C3AED; border:none; border-radius:16px;
    padding:16px 40px; color:#fff; font-size:16px; font-weight:800;
    cursor:pointer; width:100%; max-width:300px;
  }
  #scan-btn:active { background:#6D28D9; }
  #auto-label { color:rgba(255,255,255,0.4); font-size:12px; }

  /* Loading overlay */
  #loading {
    position:absolute; top:0; left:0; right:0; bottom:0;
    background:#0D0D1A;
    display:flex; flex-direction:column;
    align-items:center; justify-content:center; gap:16px;
  }
  #loading-icon { font-size:56px; }
  #loading-title { color:#fff; font-size:22px; font-weight:800; }
  #loading-sub { color:#8B84A8; font-size:14px; text-align:center; padding:0 32px; line-height:1.5; }
  #loading-bar-wrap { width:200px; height:6px; background:rgba(255,255,255,0.1); border-radius:3px; overflow:hidden; }
  #loading-bar { height:100%; background:#7C3AED; border-radius:3px; width:0%; transition:width 0.3s; }
</style>
</head>
<body>
<div id="container">
  <video id="video" autoplay playsinline muted></video>
  <canvas id="canvas"></canvas>

  <!-- HUD -->
  <div id="hud">
    <span style="font-size:22px">📐</span>
    <span id="hud-title">CogniMeasure</span>
    <span class="badge badge-ar">AR</span>
    <span class="badge badge-cv">CV</span>
  </div>

  <!-- Status -->
  <div id="status-bar">
    <div id="status-dot"></div>
    <span id="status-text">Loading AI model...</span>
  </div>

  <!-- Result -->
  <div id="result-card">
    <div id="obj-label">Detected Object</div>
    <div id="obj-name">--</div>
    <div id="obj-conf">Confidence: --%</div>
    <div id="obj-dist">--</div>
    <div id="obj-unit">cm  edge-to-edge</div>
    <div id="obj-chips">
      <div class="chip" id="chip-m">-- m</div>
      <div class="chip" id="chip-in">-- in</div>
    </div>
  </div>

  <!-- Bottom -->
  <div id="bottom">
    <button id="scan-btn" onclick="detectNow()">🔍  Detect Object</button>
    <span id="auto-label">Auto-detects every 3 seconds</span>
  </div>

  <!-- Loading screen -->
  <div id="loading">
    <div id="loading-icon">🧠</div>
    <div id="loading-title">Loading AI Model</div>
    <div id="loading-sub">Downloading COCO-SSD object detection model. This takes ~10 seconds on first load.</div>
    <div id="loading-bar-wrap"><div id="loading-bar"></div></div>
  </div>
</div>

<!-- TensorFlow.js + COCO-SSD -->
<script src="https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.2.0/dist/tf.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.2/dist/coco-ssd.min.js"></script>

<script>
const video   = document.getElementById('video');
const canvas  = document.getElementById('canvas');
const ctx     = canvas.getContext('2d');

let model     = null;
let detecting = false;
let autoTimer = null;
let lastDetections = [];

// ── Distance calc ────────────────────────────────────────────
const HOLD_CM = 55, HFOV_RAD = (70 * Math.PI) / 180;
function pxToCm(px) {
  const realW = 2 * HOLD_CM * Math.tan(HFOV_RAD / 2);
  return (px / canvas.width) * realW;
}

// ── Canvas resize ────────────────────────────────────────────
function resize() {
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// ── Camera ───────────────────────────────────────────────────
async function startCamera() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    });
    video.srcObject = stream;
    await video.play();
  } catch(e) {
    setStatus('Camera error: ' + e.message, '#FF4D6D');
  }
}

// ── Load model ───────────────────────────────────────────────
function setStatus(msg, color) {
  document.getElementById('status-text').textContent = msg;
  document.getElementById('status-dot').style.background = color || '#F59E0B';
}

function animateLoadBar() {
  let w = 0;
  const bar = document.getElementById('loading-bar');
  const iv = setInterval(() => {
    w = Math.min(w + Math.random() * 8, 90);
    bar.style.width = w + '%';
    if (w >= 90) clearInterval(iv);
  }, 300);
  return iv;
}

async function loadModel() {
  const iv = animateLoadBar();
  try {
    model = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
    clearInterval(iv);
    document.getElementById('loading-bar').style.width = '100%';
    setTimeout(() => {
      document.getElementById('loading').style.display = 'none';
    }, 500);
    setStatus('AI Ready — Point camera at objects', '#06D6A0');
    document.getElementById('status-dot').className = 'ready';
    startAutoDetect();
  } catch(e) {
    setStatus('Model load failed: ' + e.message, '#FF4D6D');
  }
}

// ── Detection ────────────────────────────────────────────────
async function detectNow() {
  if (!model || detecting) return;
  detecting = true;
  setStatus('Detecting...', '#7C3AED');
  document.getElementById('status-dot').className = 'detecting';

  try {
    const predictions = await model.detect(video);
    lastDetections = predictions;
    drawDetections(predictions);

    if (predictions.length > 0) {
      const best = predictions.reduce((a, b) => a.score > b.score ? a : b);
      // If 2+ objects detected (any class), show gap between leftmost and rightmost
      if (predictions.length >= 2) {
        showDistanceBetween(predictions);
        const names = [...new Set(predictions.map(p => p.class))].join(' & ');
        setStatus('Detected ' + predictions.length + ' objects — measuring gap', '#06D6A0');
      } else {
        showResult(best);
        setStatus('Detected: ' + best.class + ' (' + Math.round(best.score * 100) + '%)', '#06D6A0');
      }
      document.getElementById('status-dot').className = 'ready';
    } else {
      setStatus('No objects detected — try moving closer', '#F59E0B');
      document.getElementById('status-dot').className = '';
      document.getElementById('result-card').classList.remove('show');
    }
  } catch(e) {
    setStatus('Detection error', '#FF4D6D');
  }
  detecting = false;
}

function startAutoDetect() {
  autoTimer = setInterval(detectNow, 3000);
  detectNow(); // immediate first detect
}

// ── Draw bounding boxes ───────────────────────────────────────
function drawDetections(predictions) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const scaleX = canvas.width  / video.videoWidth;
  const scaleY = canvas.height / video.videoHeight;

  predictions.forEach((pred, i) => {
    const [x, y, w, h] = pred.bbox;
    const sx = x * scaleX, sy = y * scaleY;
    const sw = w * scaleX, sh = h * scaleY;
    const isBest = i === 0;
    const color = isBest ? '#06D6A0' : '#7C3AED';

    // Bounding box
    ctx.strokeStyle = color;
    ctx.lineWidth = isBest ? 3 : 2;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.strokeRect(sx, sy, sw, sh);
    ctx.shadowBlur = 0;

    // Corner accents
    const cs = 16;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    [[sx,sy],[sx+sw,sy],[sx,sy+sh],[sx+sw,sy+sh]].forEach(([cx,cy]) => {
      ctx.beginPath();
      ctx.moveTo(cx + (cx===sx?cs:-cs), cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + (cy===sy?cs:-cs));
      ctx.stroke();
    });

    // Label background
    const label = pred.class + '  ' + Math.round(pred.score * 100) + '%';
    ctx.font = 'bold 13px sans-serif';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = color;
    ctx.fillRect(sx, sy - 26, tw + 16, 24);
    ctx.fillStyle = isBest ? '#000' : '#fff';
    ctx.fillText(label, sx + 8, sy - 8);

    // Edge-to-edge line within single object (width)
    if (isBest && predictions.length < 2) {
      const midY = sy + sh / 2;
      ctx.beginPath();
      ctx.setLineDash([6, 4]);
      ctx.moveTo(sx, midY);
      ctx.lineTo(sx + sw, midY);
      ctx.strokeStyle = '#FFD700';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#FFD700';
      ctx.shadowBlur = 6;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.shadowBlur = 0;

      // End caps
      [sx, sx+sw].forEach(ex => {
        ctx.beginPath();
        ctx.moveTo(ex, midY - 8);
        ctx.lineTo(ex, midY + 8);
        ctx.strokeStyle = '#FFD700';
        ctx.lineWidth = 2;
        ctx.stroke();
      });
    }
  });
}

// ── Show result ───────────────────────────────────────────────
function showResult(pred) {
  const [x, y, w, h] = pred.bbox;
  const scaleX = canvas.width / video.videoWidth;
  const sw = w * scaleX;
  const distCm = pxToCm(sw);

  document.getElementById('obj-name').textContent  = pred.class.charAt(0).toUpperCase() + pred.class.slice(1);
  document.getElementById('obj-conf').textContent  = 'Confidence: ' + Math.round(pred.score * 100) + '%';
  document.getElementById('obj-dist').textContent  = distCm.toFixed(1);
  document.getElementById('chip-m').textContent    = (distCm / 100).toFixed(2) + ' m';
  document.getElementById('chip-in').textContent   = (distCm / 2.54).toFixed(1) + ' in';
  document.getElementById('result-card').classList.add('show');
}

// ── Show distance between two objects ────────────────────────
function showDistanceBetween(preds) {
  const scaleX = canvas.width / video.videoWidth;
  const scaleY = canvas.height / video.videoHeight;

  // Sort by x position (left to right)
  const sorted = [...preds].sort((a, b) => a.bbox[0] - b.bbox[0]);
  const leftObj  = sorted[0];
  const rightObj = sorted[sorted.length - 1];

  // Right edge of leftmost object to left edge of rightmost object
  const leftEdge  = (leftObj.bbox[0]  + leftObj.bbox[2])  * scaleX; // right edge of left obj
  const rightEdge = rightObj.bbox[0] * scaleX;                        // left edge of right obj
  const gapPx = Math.max(0, rightEdge - leftEdge);
  const gapCm = pxToCm(gapPx);

  // Draw gap line between the two objects
  const midY = ((leftObj.bbox[1] + leftObj.bbox[1] + leftObj.bbox[3]) / 2) * scaleY;
  ctx.beginPath();
  ctx.setLineDash([8, 5]);
  ctx.moveTo(leftEdge, midY);
  ctx.lineTo(rightEdge, midY);
  ctx.strokeStyle = '#FFD700';
  ctx.lineWidth = 3;
  ctx.shadowColor = '#FFD700';
  ctx.shadowBlur = 8;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;

  // End caps
  [leftEdge, rightEdge].forEach(ex => {
    ctx.beginPath();
    ctx.moveTo(ex, midY - 10);
    ctx.lineTo(ex, midY + 10);
    ctx.strokeStyle = '#FFD700';
    ctx.lineWidth = 3;
    ctx.stroke();
  });

  // Gap label in middle
  const mx = (leftEdge + rightEdge) / 2;
  const label = gapCm.toFixed(1) + ' cm gap';
  ctx.font = 'bold 14px sans-serif';
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = '#FFD700';
  ctx.fillRect(mx - tw/2 - 8, midY - 34, tw + 16, 22);
  ctx.fillStyle = '#000';
  ctx.textAlign = 'center';
  ctx.fillText(label, mx, midY - 18);
  ctx.textAlign = 'left';

  // Update result card
  const lName = leftObj.class.charAt(0).toUpperCase() + leftObj.class.slice(1);
  const rName = rightObj.class.charAt(0).toUpperCase() + rightObj.class.slice(1);
  document.getElementById('obj-name').textContent  = lName + ' → ' + rName;
  document.getElementById('obj-conf').textContent  = 'Gap between objects';
  document.getElementById('obj-dist').textContent  = gapCm.toFixed(1);
  document.getElementById('chip-m').textContent    = (gapCm / 100).toFixed(2) + ' m';
  document.getElementById('chip-in').textContent   = (gapCm / 2.54).toFixed(1) + ' in';
  document.getElementById('result-card').classList.add('show');
}

// ── Animation loop (redraw boxes on each frame) ───────────────
function animate() {
  if (lastDetections.length > 0) drawDetections(lastDetections);
  requestAnimationFrame(animate);
}
animate();

// ── Init ──────────────────────────────────────────────────────
(async () => {
  await startCamera();
  await loadModel();
})();
</script>
</body>
</html>
`;

export default function App() {
  const webRef = useRef(null);
  const [camGranted, setCamGranted] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.CAMERA,
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
        ]);
        setCamGranted(true);
      } catch (e) {
        setCamGranted(true);
      }
    })();
  }, []);

  if (!camGranted) {
    return (
      <View style={s.permContainer}>
        <StatusBar hidden />
        <Text style={s.permEmoji}>🧠</Text>
        <Text style={s.permTitle}>CogniMeasure</Text>
        <Text style={s.permSub}>Requesting camera access...</Text>
      </View>
    );
  }

  return (
    <View style={s.container}>
      <StatusBar hidden />
      <WebView
        ref={webRef}
        source={{ html: HTML, baseUrl: 'https://localhost' }}
        style={s.webview}
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback={true}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        originWhitelist={['*']}
        allowFileAccess={true}
        allowFileAccessFromFileURLs={true}
        allowUniversalAccessFromFileURLs={true}
        onPermissionRequest={request => request.grant(request.resources)}
        mixedContentMode="always"
        cameraEnabled={true}
        setSupportMultipleWindows={false}
      />
    </View>
  );
}

const s = StyleSheet.create({
  container:     { flex: 1, backgroundColor: '#000' },
  webview:       { flex: 1, backgroundColor: '#000' },
  permContainer: { flex: 1, backgroundColor: '#0D0D1A', justifyContent: 'center', alignItems: 'center', padding: 32 },
  permEmoji:     { fontSize: 64, marginBottom: 20 },
  permTitle:     { color: '#fff', fontSize: 24, fontWeight: '800', marginBottom: 10 },
  permSub:       { color: '#8B84A8', fontSize: 15, textAlign: 'center' },
});
