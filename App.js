/**
 * CogniMeasure - AR Tap-to-Measure
 * Round 2: Spatial Layer — Live Camera + Distance Measurement
 * Uses WebView + getUserMedia (no native camera lib needed)
 */

import React, { useRef, useEffect, useState } from 'react';
import { StyleSheet, View, StatusBar, Platform, PermissionsAndroid, Text, TouchableOpacity } from 'react-native';
import { WebView } from 'react-native-webview';

const HTML = `
<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { background: #000; overflow: hidden; font-family: -apple-system, sans-serif; }

  #container { position: relative; width: 100vw; height: 100vh; }

  video {
    position: absolute; top: 0; left: 0;
    width: 100%; height: 100%;
    object-fit: cover;
  }

  canvas {
    position: absolute; top: 0; left: 0;
    width: 100%; height: 100%;
    touch-action: none;
  }

  /* Top HUD */
  #hud {
    position: absolute; top: 0; left: 0; right: 0;
    padding: 48px 20px 16px;
    background: linear-gradient(to bottom, rgba(0,0,0,0.7), transparent);
    display: flex; align-items: center; gap: 10px;
    pointer-events: none;
  }
  #hud-icon { font-size: 24px; }
  #hud-title { color: #fff; font-size: 20px; font-weight: 800; letter-spacing: 0.5px; }
  #ar-badge {
    background: #7C3AED; border-radius: 6px;
    padding: 3px 8px; font-size: 11px;
    color: #fff; font-weight: 800; letter-spacing: 1px;
  }

  /* Instruction banner */
  #instruction {
    position: absolute; top: 100px; left: 20px; right: 20px;
    background: rgba(0,0,0,0.65);
    border: 1px solid rgba(255,255,255,0.1);
    border-radius: 14px; padding: 14px 16px;
    display: flex; align-items: center; gap: 10px;
    pointer-events: none; transition: opacity 0.3s;
  }
  #step-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; }
  #instruction-text { color: #fff; font-size: 15px; font-weight: 600; }

  /* Result card */
  #result {
    position: absolute; top: 160px;
    left: 50%; transform: translateX(-50%);
    background: rgba(10,10,30,0.88);
    border: 1.5px solid #7C3AED;
    border-radius: 20px; padding: 20px 28px;
    text-align: center; min-width: 200px;
    opacity: 0; transition: opacity 0.4s;
    pointer-events: none;
  }
  #result.show { opacity: 1; }
  #result-label { color: #8B84A8; font-size: 13px; font-weight: 600; margin-bottom: 4px; }
  #result-main { color: #fff; font-size: 48px; font-weight: 900; letter-spacing: -1px; }
  #result-chips { display: flex; gap: 10px; justify-content: center; margin-top: 8px; }
  .chip {
    background: rgba(124,58,237,0.3); border-radius: 8px;
    padding: 5px 12px; color: #9D5CF6; font-size: 14px; font-weight: 700;
  }

  /* Bottom bar */
  #bottom {
    position: absolute; bottom: 0; left: 0; right: 0;
    padding: 16px 20px 40px;
    background: linear-gradient(to top, rgba(0,0,0,0.8), transparent);
    display: flex; flex-direction: column; align-items: center; gap: 10px;
  }
  #steps-row { display: flex; align-items: center; gap: 8px; }
  .step-pill {
    border-radius: 20px; padding: 8px 16px;
    font-size: 14px; font-weight: 700; color: #fff;
  }
  .step-active { background: #7C3AED; }
  .step-done   { background: #06D6A0; }
  .step-idle   { background: rgba(255,255,255,0.15); }
  #step-arrow  { color: #555; font-size: 14px; }

  #reset-btn {
    background: #7C3AED; border: none; border-radius: 16px;
    padding: 14px 32px; color: #fff; font-size: 16px; font-weight: 800;
    cursor: pointer; display: none; width: 100%; max-width: 280px;
  }
  #clear-btn {
    background: none; border: none; color: rgba(255,255,255,0.5);
    font-size: 13px; cursor: pointer; display: none;
  }

  /* Grid lines (AR feel) */
  #grid-h {
    position: absolute; top: 50%; left: 0; right: 0;
    height: 1px; background: rgba(255,255,255,0.07); pointer-events: none;
  }
  #grid-v {
    position: absolute; left: 50%; top: 0; bottom: 0;
    width: 1px; background: rgba(255,255,255,0.07); pointer-events: none;
  }
  #crosshair {
    position: absolute; top: 50%; left: 50%;
    transform: translate(-50%,-50%);
    width: 40px; height: 40px; border-radius: 50%;
    border: 1.5px solid rgba(255,255,255,0.25);
    display: flex; align-items: center; justify-content: center;
    pointer-events: none;
  }
  #crosshair-dot {
    width: 6px; height: 6px; border-radius: 50%;
    background: rgba(255,255,255,0.4);
  }

  /* Permission screen */
  #perm-screen {
    position: absolute; top: 0; left: 0; right: 0; bottom: 0;
    background: #0D0D1A; display: flex; flex-direction: column;
    align-items: center; justify-content: center; padding: 32px;
  }
  #perm-screen .icon { font-size: 64px; margin-bottom: 20px; }
  #perm-screen h2 { color: #fff; font-size: 24px; margin-bottom: 10px; }
  #perm-screen p { color: #8B84A8; font-size: 15px; text-align: center; margin-bottom: 32px; line-height: 1.5; }
  #perm-btn {
    background: #7C3AED; border: none; border-radius: 16px;
    padding: 14px 32px; color: #fff; font-size: 16px; font-weight: 800; cursor: pointer;
  }
</style>
</head>
<body>
<div id="container">
  <video id="video" autoplay playsinline muted></video>
  <canvas id="canvas"></canvas>

  <div id="grid-h"></div>
  <div id="grid-v"></div>
  <div id="crosshair"><div id="crosshair-dot"></div></div>

  <!-- HUD -->
  <div id="hud">
    <span id="hud-icon">📐</span>
    <span id="hud-title">CogniMeasure</span>
    <span id="ar-badge">AR</span>
  </div>

  <!-- Instruction -->
  <div id="instruction">
    <div id="step-dot" style="background:#7C3AED"></div>
    <span id="instruction-text">Tap to set Point A (start)</span>
  </div>

  <!-- Result -->
  <div id="result">
    <div id="result-label">📏 Distance</div>
    <div id="result-main">--</div>
    <div id="result-chips">
      <div class="chip" id="chip-m">-- m</div>
      <div class="chip" id="chip-in">-- in</div>
    </div>
  </div>

  <!-- Bottom -->
  <div id="bottom">
    <div id="steps-row">
      <div class="step-pill step-active" id="pill-a">● Point A</div>
      <div id="step-arrow">──▶</div>
      <div class="step-pill step-idle"   id="pill-b">● Point B</div>
    </div>
    <button id="reset-btn" onclick="reset()">🔄 Measure Again</button>
    <button id="clear-btn" onclick="reset()">✕ Clear</button>
  </div>

  <!-- Permission screen (shown if camera blocked) -->
  <div id="perm-screen" style="display:none">
    <div class="icon">📷</div>
    <h2>Camera Access Needed</h2>
    <p>Tap anywhere to start the camera</p>
    <button id="perm-btn" onclick="startCamera()">Grant Camera Access</button>
  </div>
</div>

<script>
const video  = document.getElementById('video');
const canvas = document.getElementById('canvas');
const ctx    = canvas.getContext('2d');

let pointA = null, pointB = null, step = 'A';
const W = () => canvas.width;
const H = () => canvas.height;

// ── Camera start ──────────────────────────────────────────────
async function startCamera() {
  document.getElementById('perm-screen').style.display = 'none';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: false
    });
    video.srcObject = stream;
    video.play();
    resizeCanvas();
  } catch(e) {
    document.getElementById('perm-screen').style.display = 'flex';
  }
}

function resizeCanvas() {
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// ── Distance calc (pixel → cm) ────────────────────────────────
// Assumes phone held ~50cm above surface, ~70° H-FOV
const HOLD_CM = 50, HFOV_RAD = (70 * Math.PI) / 180;
function pxToCm(px) {
  const realW = 2 * HOLD_CM * Math.tan(HFOV_RAD / 2);
  return (px / W()) * realW;
}
function calcDist(a, b) {
  const dx = pxToCm(Math.abs(b.x - a.x));
  const dy = pxToCm(Math.abs(b.y - a.y));
  return Math.sqrt(dx*dx + dy*dy);
}

// ── Draw overlay ──────────────────────────────────────────────
let pulseVal = 1, pulseDir = 1;
function drawDot(pt, color, label) {
  // Pulsing ring
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, 18 * pulseVal, 0, Math.PI * 2);
  ctx.fillStyle = color + '33';
  ctx.fill();
  // Solid dot
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, 8, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.fill();
  ctx.shadowBlur = 0;
  // Label
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(pt.x - 12, pt.y - 32, 24, 18, 5);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, pt.x, pt.y - 19);
}

function drawLine(a, b) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = '#06D6A0';
  ctx.lineWidth = 3;
  ctx.shadowColor = '#06D6A0';
  ctx.shadowBlur = 8;
  ctx.stroke();
  ctx.shadowBlur = 0;
  // Midpoint marker
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  ctx.beginPath();
  ctx.arc(mx, my, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#06D6A0';
  ctx.fill();
}

function animate() {
  ctx.clearRect(0, 0, W(), H());
  pulseVal += 0.015 * pulseDir;
  if (pulseVal > 1.5) pulseDir = -1;
  if (pulseVal < 1.0) pulseDir = 1;
  if (pointA) drawDot(pointA, '#7C3AED', 'A');
  if (pointB) drawDot(pointB, '#06D6A0', 'B');
  if (pointA && pointB) drawLine(pointA, pointB);
  requestAnimationFrame(animate);
}
animate();

// ── Tap handler ───────────────────────────────────────────────
canvas.addEventListener('click', e => {
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * (canvas.width / rect.width);
  const y = (e.clientY - rect.top)  * (canvas.height / rect.height);

  if (step === 'A') {
    pointA = { x, y };
    pointB = null;
    step = 'B';
    updateUI();
  } else if (step === 'B') {
    pointB = { x, y };
    const dist = calcDist(pointA, pointB);
    showResult(dist);
    step = 'done';
    updateUI();
  }
});

function showResult(cm) {
  document.getElementById('result-main').textContent = cm.toFixed(1) + ' cm';
  document.getElementById('chip-m').textContent  = (cm / 100).toFixed(2) + ' m';
  document.getElementById('chip-in').textContent = (cm / 2.54).toFixed(1) + ' in';
  document.getElementById('result').classList.add('show');
}

function updateUI() {
  const inst   = document.getElementById('instruction');
  const dot    = document.getElementById('step-dot');
  const txt    = document.getElementById('instruction-text');
  const pillA  = document.getElementById('pill-a');
  const pillB  = document.getElementById('pill-b');
  const stepsRow  = document.getElementById('steps-row');
  const resetBtn  = document.getElementById('reset-btn');
  const clearBtn  = document.getElementById('clear-btn');

  if (step === 'A') {
    inst.style.opacity = '1';
    dot.style.background = '#7C3AED';
    txt.textContent = 'Tap to set  Point A  (start)';
    pillA.className = 'step-pill step-active';
    pillB.className = 'step-pill step-idle';
    stepsRow.style.display = 'flex';
    resetBtn.style.display = 'none';
    clearBtn.style.display = 'none';
  } else if (step === 'B') {
    dot.style.background = '#06D6A0';
    txt.textContent = 'Tap to set  Point B  (end)';
    pillA.className = 'step-pill step-done';
    pillB.className = 'step-pill step-active';
    clearBtn.style.display = 'block';
  } else {
    inst.style.opacity = '0';
    stepsRow.style.display = 'none';
    resetBtn.style.display = 'block';
    clearBtn.style.display = 'none';
  }
}

function reset() {
  pointA = null; pointB = null; step = 'A';
  document.getElementById('result').classList.remove('show');
  updateUI();
}

// Start camera — retry on any touch (required for Android WebView)
document.addEventListener('touchstart', () => {
  if (!video.srcObject) startCamera();
});
startCamera();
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
        const granted = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.CAMERA,
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
        ]);
        const ok = granted[PermissionsAndroid.PERMISSIONS.CAMERA] === PermissionsAndroid.RESULTS.GRANTED;
        setCamGranted(ok);
      } catch (e) {
        setCamGranted(true); // try anyway
      }
    })();
  }, []);

  if (!camGranted) {
    return (
      <View style={styles.permContainer}>
        <StatusBar hidden />
        <Text style={styles.permEmoji}>📷</Text>
        <Text style={styles.permTitle}>Camera Access Needed</Text>
        <Text style={styles.permSub}>Please allow camera permission when prompted</Text>
        <TouchableOpacity style={styles.permBtn} onPress={async () => {
          const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
          if (granted === PermissionsAndroid.RESULTS.GRANTED) setCamGranted(true);
        }}>
          <Text style={styles.permBtnText}>Grant Camera Access</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar hidden />
      <WebView
        ref={webRef}
        source={{ html: HTML, baseUrl: 'https://localhost' }}
        style={styles.webview}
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

const styles = StyleSheet.create({
  container:     { flex: 1, backgroundColor: '#000' },
  webview:       { flex: 1, backgroundColor: '#000' },
  permContainer: { flex: 1, backgroundColor: '#0D0D1A', justifyContent: 'center', alignItems: 'center', padding: 32 },
  permEmoji:     { fontSize: 64, marginBottom: 20 },
  permTitle:     { color: '#fff', fontSize: 24, fontWeight: '800', marginBottom: 10 },
  permSub:       { color: '#8B84A8', fontSize: 15, textAlign: 'center', marginBottom: 32, lineHeight: 22 },
  permBtn:       { backgroundColor: '#7C3AED', borderRadius: 16, paddingHorizontal: 32, paddingVertical: 14 },
  permBtnText:   { color: '#fff', fontSize: 16, fontWeight: '800' },
});
