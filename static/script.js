const COLORS = ["#e74c3c", "#3498db", "#2ecc71", "#f1c40f", "#9b59b6",
                 "#e67e22", "#1abc9c", "#e84393", "#34495e", "#16a085"];
const ROWS = 12;

const countInput = document.getElementById("player-count");
const inputsBox = document.getElementById("inputs");
const startBtn = document.getElementById("start");
const canvas = document.getElementById("ladder");
const ctx = canvas.getContext("2d");
const modal = document.getElementById("modal");
const resultList = document.getElementById("result-list");
const confettiCanvas = document.getElementById("confetti");

let audioCtx = null;
let currentData = null;
let animating = false;

// ---------- 입력칸 생성 ----------
document.getElementById("make-inputs").addEventListener("click", () => {
  const n = parseInt(countInput.value, 10);
  if (!(n >= 2 && n <= 10)) {
    alert("참여자 인원수는 2~10명 사이로 입력하세요.");
    return;
  }
  inputsBox.innerHTML = "";
  for (let i = 0; i < n; i++) {
    const wrap = document.createElement("div");
    wrap.innerHTML =
      `<label>참여자 ${i + 1}<input type="text" class="name" placeholder="이름"></label>` +
      `<label>결과 ${i + 1}<input type="text" class="result" placeholder="결과 (선택)"></label>`;
    inputsBox.appendChild(wrap);
  }
  startBtn.disabled = false;
  canvas.width = 0;
  canvas.height = 0;
});

// ---------- 사다리 시작 ----------
startBtn.addEventListener("click", async () => {
  if (animating) return;
  const names = [...document.querySelectorAll(".name")].map(el => el.value.trim());
  const results = [...document.querySelectorAll(".result")].map(el => el.value.trim());

  const res = await fetch("/api/ladder", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ names, results }),
  });
  const data = await res.json();
  if (!res.ok) {
    alert(data.error);
    return;
  }
  currentData = data;
  drawLadder(data.names.length, data.rungs);
  animateAll(data);
});

// ---------- 그리기 ----------
function layout(n) {
  const colGap = 90;
  const top = 50;
  const height = 320;
  const left = 40;
  const width = left * 2 + colGap * (n - 1);
  return { colGap, top, height, left, width, bottom: top + height };
}

function colX(L, i) {
  return L.left + i * L.colGap;
}

function rowY(L, r, rows) {
  return L.top + ((r + 1) * L.height) / (rows + 1);
}

function drawLadder(n, rungs) {
  const L = layout(n);
  canvas.width = L.width;
  canvas.height = L.bottom + 90;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.font = "bold 14px Malgun Gothic";
  ctx.textAlign = "center";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#555";
  for (let i = 0; i < n; i++) {
    const x = colX(L, i);
    ctx.beginPath();
    ctx.moveTo(x, L.top);
    ctx.lineTo(x, L.bottom);
    ctx.stroke();
  }
  rungs.forEach((row, r) => {
    row.forEach((on, i) => {
      if (!on) return;
      const y = rowY(L, r, rungs.length);
      ctx.beginPath();
      ctx.moveTo(colX(L, i), y);
      ctx.lineTo(colX(L, i + 1), y);
      ctx.stroke();
    });
  });
}

// 경로를 한 점씩 따라 그리는 애니메이션
function pathPoints(n, rungs, start) {
  const L = layout(n);
  const pts = [{ x: colX(L, start), y: L.top }];
  let col = start;
  rungs.forEach((row, r) => {
    const y = rowY(L, r, rungs.length);
    pts.push({ x: colX(L, col), y });
    if (col < n - 1 && row[col]) {
      col += 1;
    } else if (col > 0 && row[col - 1]) {
      col -= 1;
    } else {
      return;
    }
    pts.push({ x: colX(L, col), y });
  });
  pts.push({ x: colX(L, col), y: L.bottom });
  return pts;
}

function animateAll(data) {
  animating = true;
  const n = data.names.length;
  const L = layout(n);
  const ctxAudio = getAudio();
  let done = 0;

  data.names.forEach((_, start) => {
    const pts = pathPoints(n, data.rungs, start);
    const color = COLORS[start % COLORS.length];
    const speed = 150; // ms per segment-ish
    let seg = 0, t = 0;
    let last = performance.now();

    function step(now) {
      const dt = now - last;
      last = now;
      t += dt / speed;
      while (t >= 1 && seg < pts.length - 1) {
        t -= 1;
        seg++;
      }
      drawOverlay(n, data.rungs, start, pts, seg, t, color);
      if (seg >= pts.length - 1) {
        done++;
        if (done === n) finish(data);
        return;
      }
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  });
}

// 기존 사다리를 다시 그린 뒤 경로를 덧그림 (간단한 방식: 전체 다시 그리기)
function drawOverlay(n, rungs, start, pts, seg, t, color) {
  drawLadder(n, rungs);
  const L = layout(n);
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i <= seg && i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  if (seg < pts.length - 1) {
    const a = pts[seg], b = pts[seg + 1];
    ctx.lineTo(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
  }
  ctx.stroke();
}

// ---------- 최종 결과 ----------
function finish(data) {
  playFanfare();
  startConfetti();
  resultList.innerHTML = "";
  data.mapping.forEach(m => {
    const li = document.createElement("li");
    li.textContent = `${m.name}  →  ${m.result}`;
    resultList.appendChild(li);
  });
  modal.classList.remove("hidden");
  animating = false;
}

document.getElementById("close-modal").addEventListener("click", () => {
  modal.classList.add("hidden");
  stopConfetti();
});

// ---------- 사운드 (Web Audio API로 합성) ----------
function getAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

function tone(freq, start, dur, type = "square", vol = 0.15) {
  const ac = getAudio();
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(vol, ac.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + start + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(ac.currentTime + start);
  osc.stop(ac.currentTime + start + dur);
}

// 팡파레: 상승 음계 + 마지막 화음
function playFanfare() {
  const notes = [523, 659, 784, 1047];
  notes.forEach((f, i) => tone(f, i * 0.15, 0.2));
  [784, 1047, 1319].forEach(f => tone(f, 0.7, 0.8, "triangle", 0.2));
}

// ---------- 컨페티 (색종이 효과) ----------
let confettiTimer = null;
function startConfetti() {
  confettiCanvas.classList.remove("hidden");
  confettiCanvas.width = window.innerWidth;
  confettiCanvas.height = window.innerHeight;
  const c = confettiCanvas.getContext("2d");
  const pieces = Array.from({ length: 160 }, () => ({
    x: Math.random() * confettiCanvas.width,
    y: -Math.random() * confettiCanvas.height,
    vx: (Math.random() - 0.5) * 3,
    vy: 2 + Math.random() * 4,
    size: 6 + Math.random() * 6,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    rot: Math.random() * Math.PI,
  }));
  function frame() {
    c.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    pieces.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.rot += 0.1;
      if (p.y > confettiCanvas.height) p.y = -10;
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      c.fillStyle = p.color;
      c.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      c.restore();
    });
    confettiTimer = requestAnimationFrame(frame);
  }
  frame();
}

function stopConfetti() {
  cancelAnimationFrame(confettiTimer);
  confettiCanvas.classList.add("hidden");
}
