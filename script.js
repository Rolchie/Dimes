/* ═══════════════════════════════════════════════════════
   Dimes PH — script.js
   Philippine Coin Detection System
   ─────────────────────────────────────────────────────
   Model      : YOLOv8s
   Classes    : 1_peso | 5_peso | other_coins
   Conf thresh: 0.45
   IoU        : 0.50
   ═══════════════════════════════════════════════════════ */

'use strict';

/* ══════════════════════════════════════════════════════
   CONSTANTS
══════════════════════════════════════════════════════ */
const CONFIDENCE_THRESHOLD = 0.45;

const COIN_VALUES = {
  '1_peso':      1,
  '5_peso':      5,
  'other_coins': 0,
};

const COIN_LABELS = {
  '1_peso':      '₱1 One Peso',
  '5_peso':      '₱5 Five Peso',
  'other_coins': 'Other Coin',
};

const COIN_COLORS = {
  '1_peso':      { stroke: '#a0a8b8', fill: 'rgba(160,168,184,0.10)', label: '#a0a8b8' },
  '5_peso':      { stroke: '#c9a84c', fill: 'rgba(201,168,76,0.10)',  label: '#c9a84c' },
  'other_coins': null,
};

const ANNOTATED_CLASSES = new Set(['1_peso', '5_peso']);

const API_KEY = 'Yfv8IYW3uq8ogC48w4hF';
const API_URL = 'https://detect.roboflow.com/new-1-peso-and-5-peso-coin/9';

/* ── State ──────────────────────────────────────────── */
let uploadedFile    = null;
let uploadedBase64  = '';
let lastResults     = null;
let apiKey          = API_KEY;
let apiUrl          = API_URL;
let cameraStream    = null;
let facingMode      = 'environment';

/* ── DOM refs ───────────────────────────────────────── */
const navbar            = document.getElementById('navbar');
const hamburger         = document.getElementById('hamburger');
const navLinks          = document.getElementById('navLinks');
const apiBanner         = document.getElementById('apiBanner');
const apiConfigBtn      = document.getElementById('apiConfigBtn');
const apiModal          = document.getElementById('apiModal');
const modalClose        = document.getElementById('modalClose');
const apiKeyInput       = document.getElementById('apiKey');
const apiUrlInput       = document.getElementById('apiUrl');
const saveApiBtn        = document.getElementById('saveApiBtn');

const uploadPanel            = document.getElementById('uploadPanel');
const uploadZone             = document.getElementById('uploadZone');
const fileInput              = document.getElementById('fileInput');
const cameraFileInput        = document.getElementById('cameraFileInput');
const browseBtn              = document.getElementById('browseBtn');
const uploadIdle             = document.getElementById('uploadIdle');
const uploadPreviewWrap      = document.getElementById('uploadPreviewWrap');
const previewImg             = document.getElementById('previewImg');
const previewName            = document.getElementById('previewName');
const removeBtn              = document.getElementById('removeBtn');
const detectBtn              = document.getElementById('detectBtn');
const loadingWrapper         = document.getElementById('loadingWrapper');

const tabUpload              = document.getElementById('tabUpload');
const tabCamera              = document.getElementById('tabCamera');

const cameraPanel            = document.getElementById('cameraPanel');
const cameraStreamDesktop    = document.getElementById('cameraStreamDesktop');
const switchCameraBtnDesktop = document.getElementById('switchCameraBtnDesktop');
const captureBtnDesktop      = document.getElementById('captureBtnDesktop');
const stopCameraBtn          = document.getElementById('stopCameraBtn');
const captureCanvasDesktop   = document.getElementById('captureCanvasDesktop');

const resultsSection    = document.getElementById('results');
const annotationCanvas  = document.getElementById('annotationCanvas');
const coinCardsWrap     = document.getElementById('coinCardsWrap');
const totalAmount       = document.getElementById('totalAmount');
const totalMeta         = document.getElementById('totalMeta');
const confidenceList    = document.getElementById('confidenceList');
const newDetectionBtn   = document.getElementById('newDetectionBtn');

const historyList       = document.getElementById('historyList');
const historyEmpty      = document.getElementById('historyEmpty');
const historyCount      = document.getElementById('historyCount');
const clearHistoryBtn   = document.getElementById('clearHistoryBtn');

/* ══════════════════════════════════════════════════════
   NAVBAR
══════════════════════════════════════════════════════ */
window.addEventListener('scroll', () => {
  navbar.classList.toggle('scrolled', window.scrollY > 10);
});

hamburger.addEventListener('click', () => {
  hamburger.classList.toggle('open');
  navLinks.classList.toggle('open');
});

navLinks.querySelectorAll('.nav-link').forEach(link => {
  link.addEventListener('click', () => {
    hamburger.classList.remove('open');
    navLinks.classList.remove('open');
  });
});

/* ══════════════════════════════════════════════════════
   API CONFIG
══════════════════════════════════════════════════════ */
function loadApiConfig() {
  apiKey = API_KEY;
  apiUrl = API_URL;
  localStorage.setItem('dimes_api_key', apiKey);
  localStorage.setItem('dimes_api_url', apiUrl);
  if (apiKeyInput) apiKeyInput.value = apiKey;
  if (apiUrlInput) apiUrlInput.value = apiUrl;
}

function openModal(modal)  { modal.classList.add('open');  document.body.style.overflow = 'hidden'; }
function closeModal(modal) { modal.classList.remove('open'); document.body.style.overflow = ''; }

if (apiConfigBtn) apiConfigBtn.addEventListener('click', () => openModal(apiModal));
modalClose.addEventListener('click', () => closeModal(apiModal));
apiModal.addEventListener('click', e => { if (e.target === apiModal) closeModal(apiModal); });

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && apiModal.classList.contains('open')) closeModal(apiModal);
});

saveApiBtn.addEventListener('click', () => {
  const key = apiKeyInput.value.trim();
  const url = apiUrlInput.value.trim();
  if (!key || !url) { showToast('Please fill in both fields.', 'error'); return; }
  apiKey = key; apiUrl = url;
  localStorage.setItem('dimes_api_key', key);
  localStorage.setItem('dimes_api_url', url);
  closeModal(apiModal);
  showToast('API configuration saved.', 'success');
});

/* ══════════════════════════════════════════════════════
   INPUT TABS — Upload / Take Photo
══════════════════════════════════════════════════════ */
function isMobileDevice() {
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
    || (navigator.maxTouchPoints > 2 && /MacIntel/.test(navigator.platform));
}

tabUpload.addEventListener('click', () => {
  tabUpload.classList.add('active');
  tabCamera.classList.remove('active');
  uploadPanel.style.display = 'block';
  cameraPanel.style.display = 'none';
  stopAllCameraStreams();
});

tabCamera.addEventListener('click', () => {
  tabCamera.classList.add('active');
  tabUpload.classList.remove('active');

  if (isMobileDevice()) {
    // Mobile: trigger native camera app via capture="environment"
    uploadPanel.style.display = 'block';
    cameraPanel.style.display = 'none';
    cameraFileInput.click();
    // Reset tab visually back to upload after triggering
    setTimeout(() => {
      tabUpload.classList.add('active');
      tabCamera.classList.remove('active');
    }, 300);
  } else {
    // Desktop: show in-page live viewfinder
    uploadPanel.style.display = 'none';
    cameraPanel.style.display = 'block';
    startCamera(cameraStreamDesktop, facingMode);
  }
});

/* Mobile camera file input */
cameraFileInput.addEventListener('change', e => {
  if (e.target.files && e.target.files[0]) handleFile(e.target.files[0]);
});

/* ══════════════════════════════════════════════════════
   CAMERA — WebRTC for desktop
══════════════════════════════════════════════════════ */
async function startCamera(videoEl, facing = 'environment') {
  stopAllCameraStreams();
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    videoEl.srcObject = cameraStream;
    await videoEl.play();
  } catch (err) {
    console.error('[Dimes] Camera error:', err);
    const msg = err.name === 'NotAllowedError'
      ? 'Camera permission denied. Please allow access in browser settings.'
      : err.name === 'NotFoundError'
        ? 'No camera found on this device.'
        : 'Could not start camera: ' + err.message;
    showToast(msg, 'error');
    tabUpload.classList.add('active');
    tabCamera.classList.remove('active');
    cameraPanel.style.display = 'none';
    uploadPanel.style.display = 'block';
  }
}

function stopAllCameraStreams() {
  if (cameraStream) {
    cameraStream.getTracks().forEach(t => t.stop());
    cameraStream = null;
  }
  if (cameraStreamDesktop) cameraStreamDesktop.srcObject = null;
}

switchCameraBtnDesktop.addEventListener('click', () => {
  facingMode = facingMode === 'environment' ? 'user' : 'environment';
  startCamera(cameraStreamDesktop, facingMode);
});

stopCameraBtn.addEventListener('click', () => {
  stopAllCameraStreams();
  cameraPanel.style.display = 'none';
  uploadPanel.style.display = 'block';
  tabUpload.classList.add('active');
  tabCamera.classList.remove('active');
});

captureBtnDesktop.addEventListener('click', () => {
  if (!cameraStreamDesktop.srcObject) return;

  const video  = cameraStreamDesktop;
  const canvas = captureCanvasDesktop;
  canvas.width  = video.videoWidth  || 640;
  canvas.height = video.videoHeight || 480;
  const ctx = canvas.getContext('2d');

  if (facingMode === 'user') {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

  // Flash effect
  const flash = document.createElement('div');
  flash.className = 'camera-flash';
  cameraPanel.appendChild(flash);
  setTimeout(() => flash.remove(), 300);

  canvas.toBlob(blob => {
    if (!blob) return;
    const file = new File([blob], `dimes-${Date.now()}.jpg`, { type: 'image/jpeg' });
    stopAllCameraStreams();
    cameraPanel.style.display = 'none';
    uploadPanel.style.display = 'block';
    tabUpload.classList.add('active');
    tabCamera.classList.remove('active');
    handleFile(file);
    showToast('Photo captured!', 'success');
  }, 'image/jpeg', 0.95);
});

/* ══════════════════════════════════════════════════════
   FILE UPLOAD — resize to 640px
══════════════════════════════════════════════════════ */
browseBtn.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', e => handleFile(e.target.files[0]));

uploadZone.addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
});
uploadZone.addEventListener('dragover',  e => { e.preventDefault(); uploadZone.classList.add('dragover'); });
uploadZone.addEventListener('dragleave', e => { if (!uploadZone.contains(e.relatedTarget)) uploadZone.classList.remove('dragover'); });
uploadZone.addEventListener('drop', e => {
  e.preventDefault();
  uploadZone.classList.remove('dragover');
  if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
});

removeBtn.addEventListener('click', e => { e.stopPropagation(); resetUpload(); });

function handleFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    showToast('Please upload an image file (JPG, PNG, WEBP).', 'error'); return;
  }
  uploadedFile = file;
  const reader = new FileReader();
  reader.onload = e => {
    const dataUri = e.target.result;
    const img = new Image();
    img.onload = () => {
      const MAX_SIZE = 640;
      let w = img.width, h = img.height;
      if (w > MAX_SIZE || h > MAX_SIZE) {
        if (w > h) { h = Math.round((h / w) * MAX_SIZE); w = MAX_SIZE; }
        else        { w = Math.round((w / h) * MAX_SIZE); h = MAX_SIZE; }
      }
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      uploadedBase64 = canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
      previewImg.src = dataUri;
      previewName.textContent = file.name.length > 36 ? file.name.slice(0, 33) + '…' : file.name;
      uploadIdle.style.display        = 'none';
      uploadPreviewWrap.style.display = 'flex';
      detectBtn.disabled              = false;
    };
    img.src = dataUri;
  };
  reader.readAsDataURL(file);
}

function resetUpload() {
  uploadedFile = null; uploadedBase64 = '';
  fileInput.value = ''; cameraFileInput.value = ''; previewImg.src = '';
  uploadIdle.style.display        = 'flex';
  uploadPreviewWrap.style.display = 'none';
  detectBtn.disabled              = true;
  resultsSection.style.display    = 'none';
  document.body.style.overflow = '';
}

/* ══════════════════════════════════════════════════════
   DETECTION
══════════════════════════════════════════════════════ */
detectBtn.addEventListener('click', runDetection);

async function runDetection() {
  if (!uploadedBase64) { showToast('Please upload or capture an image first.', 'error'); return; }
  loadingWrapper.style.display = 'flex';
  resultsSection.style.display = 'none';
  detectBtn.disabled = true;
  document.getElementById('detect').scrollIntoView({ behavior: 'smooth', block: 'start' });
  try {
    const detections = await callRoboflowAPI(uploadedBase64);
    lastResults = detections;
    renderResults(detections);
    saveToHistory(detections);
    showToast('Detection complete.', 'success');
  } catch (err) {
    console.error('[Dimes] API Error:', err);
    showToast('Detection failed: ' + err.message, 'error');
  } finally {
    loadingWrapper.style.display = 'none';
    detectBtn.disabled = false;
  }
}

/* ══════════════════════════════════════════════════════
   ROBOFLOW API
══════════════════════════════════════════════════════ */
async function callRoboflowAPI(base64Image) {
  const endpoint = `${apiUrl.replace(/\/$/, '')}?api_key=${encodeURIComponent(apiKey)}&confidence=${CONFIDENCE_THRESHOLD}&overlap=0.5`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: base64Image,
  });
  const data = await response.json();
  console.log('[Dimes] Raw API Response:', JSON.stringify(data));
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${JSON.stringify(data)}`);
  const filtered = (data.predictions || []).filter(p => {
    const label = (p.class || '').toLowerCase().trim();
    return (label in COIN_VALUES) && p.confidence >= CONFIDENCE_THRESHOLD;
  });
  return { predictions: filtered, imageWidth: data.image?.width || 640, imageHeight: data.image?.height || 480 };
}

/* ══════════════════════════════════════════════════════
   RENDER RESULTS
══════════════════════════════════════════════════════ */
function renderResults(data) {
  const { predictions, imageWidth, imageHeight } = data;

  const img = new Image();
  img.onload = () => {
    const canvas = annotationCanvas;
    const ctx = canvas.getContext('2d');
    canvas.width = imageWidth; canvas.height = imageHeight;
    ctx.drawImage(img, 0, 0, imageWidth, imageHeight);

    predictions.filter(p => ANNOTATED_CLASSES.has(p.class.toLowerCase().trim())).forEach(pred => {
      const label = pred.class.toLowerCase().trim();
      const theme = COIN_COLORS[label];
      if (!theme) return;
      const conf = Math.round(pred.confidence * 100);
      const value = COIN_VALUES[label];
      const x = pred.x - pred.width / 2, y = pred.y - pred.height / 2;
      const w = pred.width, h = pred.height;
      const lw = Math.max(1.5, imageWidth / 320);

      ctx.fillStyle = theme.fill;
      ctx.beginPath(); roundRect(ctx, x, y, w, h, lw * 2); ctx.fill();
      ctx.strokeStyle = theme.stroke; ctx.lineWidth = lw;
      ctx.beginPath(); roundRect(ctx, x, y, w, h, lw * 2); ctx.stroke();

      const tick = Math.min(w, h) * 0.18;
      ctx.strokeStyle = theme.stroke; ctx.lineWidth = lw * 1.5; ctx.lineCap = 'round';
      [[x,y,tick,0,0,tick],[x+w,y,-tick,0,0,tick],[x,y+h,tick,0,0,-tick],[x+w,y+h,-tick,0,0,-tick]]
        .forEach(([cx,cy,dx1,dy1,dx2,dy2]) => {
          ctx.beginPath(); ctx.moveTo(cx+dx1,cy+dy1); ctx.lineTo(cx,cy); ctx.lineTo(cx+dx2,cy+dy2); ctx.stroke();
        });

      const displayLabel = value > 0 ? `₱${value}  ${conf}%` : `${conf}%`;
      const fontSize = Math.max(11, Math.min(14, imageWidth / 44));
      ctx.font = `500 ${fontSize}px "Outfit", system-ui, sans-serif`;
      const tw = ctx.measureText(displayLabel).width;
      const ph = 6, pv = 4, pillH = fontSize + pv * 2, pillW = tw + ph * 2;
      const pillX = x, pillY = Math.max(0, y - pillH - 3);
      ctx.fillStyle = theme.stroke;
      ctx.beginPath(); roundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
      ctx.fillText(displayLabel, pillX + ph, pillY + pillH / 2);
    });
  };
  img.src = previewImg.src;

  const counts = { '1_peso': 0, '5_peso': 0, 'other_coins': 0 };
  predictions.forEach(pred => { const l = pred.class.toLowerCase().trim(); if (l in counts) counts[l]++; });
  const total = counts['1_peso'] * 1 + counts['5_peso'] * 5;
  const namedCoins = counts['1_peso'] + counts['5_peso'];
  const totalCoins = namedCoins + counts['other_coins'];

  coinCardsWrap.innerHTML = '';
  [
    { key: '1_peso', denom: '₱1', label: 'One Peso',  cls: 'peso-1' },
    { key: '5_peso', denom: '₱5', label: 'Five Peso', cls: 'peso-5' },
    { key: 'other_coins', denom: '🪙', label: 'Other', cls: 'other' },
  ].forEach(({ key, denom, label, cls }, i) => {
    const count = counts[key], value = COIN_VALUES[key], subtotal = count * value;
    const card = document.createElement('div');
    card.className = `coin-card ${cls} ${count === 0 ? 'zero' : ''}`;
    card.style.animationDelay = `${i * 0.08}s`;
    card.innerHTML = `<div class="coin-card-denom">${denom}</div><div class="coin-card-count">${label}</div><div class="coin-card-count">${count} coin${count !== 1 ? 's' : ''}</div><div class="coin-card-value">${value > 0 ? `= ₱${subtotal}` : 'not counted'}</div>`;
    coinCardsWrap.appendChild(card);
  });

  totalAmount.textContent = `₱${total}`;
  if (totalAmountCard) totalAmountCard.textContent = `₱${total}`;
  const metaText = `${namedCoins} counted · ${counts['other_coins']} other · ${totalCoins} total`;
  totalMeta.textContent = metaText;
  if (totalMetaSub) totalMetaSub.textContent = metaText;

  confidenceList.innerHTML = '';
  if (predictions.length === 0) {
    confidenceList.innerHTML = `<li class="no-coins-msg">No coins detected above ${Math.round(CONFIDENCE_THRESHOLD * 100)}% confidence.</li>`;
  } else {
    predictions.forEach((pred, i) => {
      const label = pred.class.toLowerCase().trim();
      const barClr = COIN_COLORS[label]?.stroke || '#9ba3b0';
      const pct = Math.round(pred.confidence * 100);
      const li = document.createElement('li');
      li.className = 'confidence-item';
      li.style.animationDelay = `${i * 0.05}s`;
      li.innerHTML = `<span class="conf-label">${COIN_LABELS[label] || label} #${i + 1}</span><div class="conf-bar-wrap"><div class="conf-bar" style="width:${pct}%;background:${barClr}"></div></div><span class="conf-score">${pct}%</span>`;
      confidenceList.appendChild(li);
    });
  }

  resultsSection.style.display = 'flex';
  setTimeout(() => resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r); ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r); ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r); ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
}

newDetectionBtn.addEventListener('click', () => {
  resetUpload();
  document.getElementById('detect').scrollIntoView({ behavior: 'smooth' });
});

// Alt button inside data column
const newDetectionBtnAlt = document.getElementById('newDetectionBtnAlt');
if (newDetectionBtnAlt) {
  newDetectionBtnAlt.addEventListener('click', () => {
    resetUpload();
    document.getElementById('detect').scrollIntoView({ behavior: 'smooth' });
  });
}

// Sync totalAmountCard with totalAmount
const totalAmountCard = document.getElementById('totalAmountCard');
const totalMetaSub = document.getElementById('totalMetaSub');

/* ══════════════════════════════════════════════════════
   HISTORY
══════════════════════════════════════════════════════ */
const HISTORY_KEY = 'dimes_history';

function loadHistory() {
  try { const r = localStorage.getItem(HISTORY_KEY); return r ? JSON.parse(r) : []; }
  catch { return []; }
}

function saveToHistory(data) {
  const counts = { '1_peso': 0, '5_peso': 0, 'other_coins': 0 };
  data.predictions.forEach(p => { const l = p.class.toLowerCase().trim(); if (l in counts) counts[l]++; });
  const entry = {
    id: Date.now(),
    date: new Date().toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }),
    coins: `${counts['1_peso']}× ₱1, ${counts['5_peso']}× ₱5, ${counts['other_coins']}× Other`,
    total: counts['1_peso'] * 1 + counts['5_peso'] * 5,
  };
  const history = loadHistory();
  history.unshift(entry);
  if (history.length > 50) history.pop();
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  renderHistory();
}

function renderHistory() {
  const history = loadHistory();
  historyCount.textContent = `${history.length} record${history.length !== 1 ? 's' : ''}`;
  historyList.querySelectorAll('.history-item').forEach(el => el.remove());
  if (history.length === 0) { historyEmpty.style.display = 'block'; return; }
  historyEmpty.style.display = 'none';
  history.forEach((entry, i) => {
    const item = document.createElement('div');
    item.className = 'history-item';
    item.style.animationDelay = `${i * 0.04}s`;
    item.setAttribute('role', 'listitem');
    item.innerHTML = `<span class="hist-date">${entry.date}</span><span class="hist-coins">${entry.coins}</span><span class="hist-total">₱${entry.total}</span>`;
    historyList.appendChild(item);
  });
}

clearHistoryBtn.addEventListener('click', () => {
  if (!confirm('Clear all detection history?')) return;
  localStorage.removeItem(HISTORY_KEY);
  renderHistory();
  showToast('History cleared.', 'success');
});

/* ══════════════════════════════════════════════════════
   TOAST
══════════════════════════════════════════════════════ */
function showToast(message, type = 'success') {
  let c = document.querySelector('.toast-container');
  if (!c) {
    c = document.createElement('div');
    c.className = 'toast-container';
    c.setAttribute('role', 'status');
    c.setAttribute('aria-live', 'polite');
    document.body.appendChild(c);
  }
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = message;
  c.appendChild(t);
  setTimeout(() => { t.remove(); if (!c.children.length) c.remove(); }, 3200);
}

/* ══════════════════════════════════════════════════════
   SCROLL ANIMATIONS
══════════════════════════════════════════════════════ */
const observer = new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (e.isIntersecting) {
      e.target.style.opacity = '1'; e.target.style.transform = 'translateY(0)';
      observer.unobserve(e.target);
    }
  });
}, { threshold: 0.08, rootMargin: '0px 0px -50px 0px' });

document.querySelectorAll('.about-card, .stat').forEach((el, i) => {
  el.style.opacity = '0'; el.style.transform = 'translateY(20px)';
  el.style.transition = `opacity .55s var(--ease) ${i * 0.07}s, transform .55s var(--ease) ${i * 0.07}s`;
  observer.observe(el);
});

// Close results on backdrop click
const resultsBackdrop = document.getElementById('resultsBackdrop');
if (resultsBackdrop) {
  resultsBackdrop.addEventListener('click', () => {
    resetUpload();
  });
}

/* ══════════════════════════════════════════════════════
   INIT
══════════════════════════════════════════════════════ */
loadApiConfig();
renderHistory();