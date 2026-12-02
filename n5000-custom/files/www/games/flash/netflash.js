/* 勇者之路·精灵物语（原版 Flash）· 2 人局域网联机
 * 主控端：本机键盘控制 P1，Ruffle 画面通过 HTTP 上传给加入端
 * 加入端：手机/电脑看画面，控制 P2（←/→ 移动，1 攻击，2 跳跃，3 拾取，0 换武器）
 * 实现：Ruffle 画布截帧 → /cgi-bin/n5000-netsync；加入端上传按键 → 主控注入合成键盘事件
 */
(function () {
'use strict';

var ROOM = String(1000 + Math.floor(Math.random() * 9000));
var CODE = ROOM + '-2';
var running = false, sentFrames = 0, fpsVal = 0, fpsCount = 0;
var lastSeen = 0, prevKeys = {};
var offCv = document.createElement('canvas');
offCv.width = 800; offCv.height = 450;
var offCtx = offCv.getContext('2d');
var captureVideo = null;

/* ---------- 面板 ---------- */
var panel = document.createElement('div');
panel.style.cssText = 'position:fixed;top:8px;right:8px;z-index:999999;background:rgba(8,14,26,.95);color:#e8f2ff;' +
	'font:12px/1.6 -apple-system,Segoe UI,sans-serif;padding:12px 14px;border-radius:12px;' +
	'border:1px solid rgba(120,200,255,.35);max-width:320px;box-shadow:0 8px 30px rgba(0,0,0,.6)';
var titleEl = document.createElement('div');
titleEl.textContent = '🔗 原版 · 2 人局域网联机';
titleEl.style.cssText = 'font-weight:700;margin-bottom:6px';
panel.appendChild(titleEl);
var statusEl = document.createElement('div');
statusEl.style.cssText = 'color:#ffe082;opacity:.95';
panel.appendChild(statusEl);
var codeEl = document.createElement('div');
codeEl.style.cssText = 'margin:6px 0;line-height:2';
panel.appendChild(codeEl);
var infoEl = document.createElement('div');
infoEl.style.cssText = 'opacity:.7;font-size:11px;line-height:1.7';
panel.appendChild(infoEl);
var startBtn = document.createElement('button');
startBtn.textContent = '开启联机';
startBtn.style.cssText = 'width:100%;padding:8px;border-radius:8px;border:0;cursor:pointer;' +
	'background:linear-gradient(180deg,#4da3ff,#2f7fe0);color:#fff;font-weight:700;margin-top:6px';
panel.appendChild(startBtn);
var capBtn = document.createElement('button');
capBtn.textContent = '备用：捕获本页画面';
capBtn.style.cssText = 'width:100%;padding:6px;border-radius:8px;border:1px solid rgba(120,200,255,.3);cursor:pointer;' +
	'background:rgba(120,200,255,.12);color:#cfe6ff;margin-top:6px;font-size:11.5px;display:none';
panel.appendChild(capBtn);
var tipEl = document.createElement('div');
tipEl.textContent = '你（主控）用键盘玩 P1；把联机码发给对方，对方手机输入后控制 P2。';
tipEl.style.cssText = 'opacity:.55;margin-top:8px;font-size:11px';
panel.appendChild(tipEl);
document.body.appendChild(panel);

window.addEventListener('error', function (e) {
	statusEl.textContent = '脚本错误：' + (e && e.message ? e.message : '未知');
	statusEl.style.color = '#ff8a8a';
});
function setStatus(t) { statusEl.textContent = t; }

/* ---------- Ruffle 画面源 ---------- */
function ruffleEl() { return document.querySelector('ruffle-player') || document.querySelector('.ruffle-player'); }
function ruffleCanvas() {
	var p = ruffleEl();
	if (!p) return document.querySelector('canvas');
	try { if (p.shadowRoot) { var c = p.shadowRoot.querySelector('canvas'); if (c) return c; } } catch (e) { }
	var cs = p.querySelectorAll ? p.querySelectorAll('canvas') : [];
	if (cs && cs.length) return cs[0];
	return document.querySelector('canvas');
}
function paintFrame() {
	if (captureVideo && captureVideo.readyState >= 2) {
		offCtx.drawImage(captureVideo, 0, 0, offCv.width, offCv.height);
		return true;
	}
	var cv = ruffleCanvas();
	if (!cv) return false;
	try { offCtx.drawImage(cv, 0, 0, offCv.width, offCv.height); return true; }
	catch (e) { return false; }
}

/* ---------- 上传帧 ---------- */
var posting = false, pendingBlob = null;
function sendLatest() {
	if (posting || !pendingBlob) return;
	var blob = pendingBlob; pendingBlob = null;
	posting = true;
	fetch('/cgi-bin/n5000-netsync?action=frame&room=' + encodeURIComponent(ROOM), {
		method: 'POST', cache: 'no-store',
		headers: { 'Content-Type': 'image/jpeg' },
		body: blob
	}).then(function () { sentFrames++; fpsCount++; }).catch(function () { }).then(function () {
		posting = false;
		if (pendingBlob) sendLatest();
	});
}
function captureFrame() {
	if (!running) return;
	if (!paintFrame()) {
		setStatus('未读取到游戏画面…请点下方「备用：捕获本页画面」');
		capBtn.style.display = 'block';
		setTimeout(captureFrame, 500);
		return;
	}
	try {
		offCv.toBlob(function (blob) { if (blob) { pendingBlob = blob; sendLatest(); } }, 'image/jpeg', 0.5);
	} catch (e) { }
}

/* ---------- 按键注入（P2：←/→/1/2/3/0） ---------- */
var KEYINFO = {
	ArrowLeft: { key: 'ArrowLeft', keyCode: 37 }, ArrowRight: { key: 'ArrowRight', keyCode: 39 },
	ArrowUp: { key: 'ArrowUp', keyCode: 38 }, ArrowDown: { key: 'ArrowDown', keyCode: 40 },
	Digit0: { key: '0', keyCode: 48 }, Digit1: { key: '1', keyCode: 49 },
	Digit2: { key: '2', keyCode: 50 }, Digit3: { key: '3', keyCode: 51 },
	Space: { key: ' ', keyCode: 32 }
};
function injectKey(code, down) {
	var info = KEYINFO[code] || { key: code, keyCode: 0 };
	var p = ruffleEl(), cv = ruffleCanvas();
	var ev;
	try {
		ev = new KeyboardEvent(down ? 'keydown' : 'keyup', {
			key: info.key, code: code, keyCode: info.keyCode, which: info.keyCode,
			bubbles: true, cancelable: true, composed: true
		});
	} catch (e) { return; }
	[cv, p, document, window].forEach(function (t) {
		if (!t || !t.dispatchEvent) return;
		try { t.dispatchEvent(ev); } catch (err) { }
	});
}

/* ---------- 轮询对方按键 ---------- */
function pollInputs() {
	if (!running) return;
	fetch('/cgi-bin/n5000-netsync?action=inputs&room=' + encodeURIComponent(ROOM) + '&t=' + Date.now(), { cache: 'no-store' })
		.then(function (r) { return r.json(); })
		.then(function (res) {
			if (!res || !res.ok) return;
			var st = res.inputs && res.inputs['2'];
			if (!st) return;
			lastSeen = Date.now();
			Object.keys(prevKeys).forEach(function (code) { if (!st[code]) injectKey(code, false); });
			Object.keys(st).forEach(function (code) { if (st[code] && !prevKeys[code]) injectKey(code, true); });
			prevKeys = st;
		}).catch(function () { });
}

/* ---------- 面板刷新 ---------- */
function joinLink(code) {
	return location.origin + '/games/flash/join.html?room=' + code;
}
function updatePanel() {
	var online = Date.now() - lastSeen < 4000;
	codeEl.innerHTML = '联机码：<b data-code="' + CODE + '" style="cursor:pointer;font-size:20px;letter-spacing:2px;color:#9fd4ff;text-decoration:underline dotted">' + CODE + '</b><br>' +
		'对方状态：' + (online ? '🟢 已连接（P2）' : '⚪ 等待加入');
	infoEl.innerHTML = '你（P1）：A/D 移动 · J 攻击 · K 跳跃 · S 拾取 · C 换武器 · 1~4 技能<br>' +
		'帧 ' + sentFrames + '（' + fpsVal + '/秒）' +
		(running ? '' : '<br>点「开启联机」生成画面流');
	if (running) setStatus(online ? '联机中：对方在玩 P2' : '联机中：等待对方加入…');
}
codeEl.addEventListener('click', function (e) {
	var code = e.target && e.target.getAttribute ? e.target.getAttribute('data-code') : null;
	if (!code) return;
	try { navigator.clipboard.writeText(joinLink(code)); setStatus('已复制加入链接'); }
	catch (err) { prompt('复制加入链接：', joinLink(code)); }
});

startBtn.addEventListener('click', function () {
	if (running) return;
	running = true;
	startBtn.disabled = true; startBtn.style.opacity = '.5'; startBtn.textContent = '联机已开启';
	try { var p = ruffleEl(); if (p && p.focus) p.focus(); } catch (e) { }
	setStatus('正在上传画面…');
	setInterval(captureFrame, 70);
	setInterval(function () { fpsVal = fpsCount; fpsCount = 0; }, 1000);
	setInterval(pollInputs, 100);
	setInterval(updatePanel, 1000);
});

capBtn.addEventListener('click', function () {
	if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) { setStatus('浏览器不支持画面捕获'); return; }
	navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 20 }, audio: false }).then(function (stream) {
		captureVideo = document.createElement('video');
		captureVideo.muted = true; captureVideo.playsInline = true;
		captureVideo.srcObject = stream;
		captureVideo.play().catch(function () { });
		capBtn.textContent = '画面捕获中 ✓';
		setStatus('画面已捕获，等待对方加入…');
	}).catch(function (e) { statusEl.textContent = '捕获失败：' + e.message; });
});

updatePanel();
})();
