/* 精灵勇者物语 · 联机加入端（HTTP 轮询 · canvas 绘制版）
 * 用 canvas 绘制每一帧，不换 img，彻底消除闪烁；带帧序号避免重复传输。
 */
(function () {
'use strict';
var view = document.getElementById('view');
var vctx = view.getContext('2d', { alpha: false });
var roomEl = document.getElementById('room');
var joinBtn = document.getElementById('join');
var lobby = document.getElementById('lobby');
var stat = document.getElementById('stat');
var statusLine = document.getElementById('status');
var toastEl = document.getElementById('toast');
var BASE = '', SLOT = '2', running = false, frames = 0, lastFrameAt = 0, lastSeq = 0;
var DPR = Math.min(window.devicePixelRatio || 1, 2);
var lastBitmap = null;

function resize() {
	view.width = Math.floor(window.innerWidth * DPR);
	view.height = Math.floor(window.innerHeight * DPR);
	vctx.fillStyle = '#000';
	vctx.fillRect(0, 0, view.width, view.height);
	if (lastBitmap) paint(lastBitmap);
}
window.addEventListener('resize', resize);
resize();

function toast(t) {
	toastEl.textContent = t; toastEl.style.display = 'block';
	clearTimeout(toast._t); toastEl._t = setTimeout(function () { toastEl.style.display = 'none'; }, 2400);
}
function setStatus(t) { statusLine.textContent = t || ''; }
function setStat(t) { stat.textContent = t; }

function paint(bmp) {
	var iw = bmp.width || bmp.naturalWidth, ih = bmp.height || bmp.naturalHeight;
	if (!iw || !ih) return;
	var cw = view.width, ch = view.height;
	var s = Math.min(cw / iw, ch / ih);
	var dw = iw * s, dh = ih * s;
	vctx.fillStyle = '#000';
	vctx.fillRect(0, 0, cw, ch);
	vctx.drawImage(bmp, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
}

function parseCode() {
	var raw = (roomEl.value || '').trim().replace(/[^0-9\-]/g, '');
	if (!raw) return false;
	var parts = raw.split('-');
	BASE = parts[0].slice(0, 6);
	var slot = parts[1] || '2';
	SLOT = ['2', '3', '4'].indexOf(slot) >= 0 ? slot : '2';
	return BASE.length >= 3;
}

function nextPoll(ms) {
	if (!running) return;
	setTimeout(pollFrame, ms || 60);
}

function pollFrame() {
	if (!running) return;
	fetch('/cgi-bin/n5000-netsync?action=frame&room=' + encodeURIComponent(BASE) + '&seq=' + lastSeq + '&t=' + Date.now(), { cache: 'no-store' })
		.then(function (r) {
			if (r.status === 304) { nextPoll(40); return null; }
			if (!r.ok) throw new Error('no frame');
			var seq = parseInt(r.headers.get('X-Frame-Seq') || '0', 10);
			return r.blob().then(function (blob) {
				if (!blob || blob.size < 500) throw new Error('small');
				return { blob: blob, seq: seq };
			});
		})
		.then(function (res) {
			if (!res) return;
			lastSeq = res.seq || lastSeq;
			if (window.createImageBitmap) {
				createImageBitmap(res.blob).then(function (bmp) {
					if (lastBitmap && lastBitmap.close) lastBitmap.close();
					lastBitmap = bmp;
					paint(bmp);
					frames++; lastFrameAt = Date.now();
					setStat('已连接 · 玩家' + SLOT + ' · ' + frames + ' 帧');
					setStatus('');
					nextPoll(60);
				}).catch(function () { nextPoll(200); });
			} else {
				var url = URL.createObjectURL(res.blob);
				var im = new Image();
				im.onload = function () {
					paint(im);
					URL.revokeObjectURL(url);
					frames++; lastFrameAt = Date.now();
					setStat('已连接 · 玩家' + SLOT + ' · ' + frames + ' 帧');
					setStatus('');
					nextPoll(60);
				};
				im.onerror = function () { URL.revokeObjectURL(url); nextPoll(200); };
				im.src = url;
			}
		})
		.catch(function () {
			if (Date.now() - lastFrameAt > 3000) setStatus('等待主控端画面…（主控端需点「开启联机」并「开始游戏」）');
			nextPoll(350);
		});
}

function sendInput(key, down) {
	fetch('/cgi-bin/n5000-netsync', {
		method: 'POST', cache: 'no-store',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ action: 'input', room: BASE, slot: Number(SLOT), key: key, state: !!down })
	}).catch(function () { });
}

var KEYMAP = {
	ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'jump', Space: 'jump',
	Digit1: 'attack', Numpad1: 'attack', Digit2: 'skill1', Numpad2: 'skill1',
	Digit3: 'skill2', Numpad3: 'skill2', Digit0: 'inter', Numpad0: 'inter'
};
window.addEventListener('keydown', function (e) {
	var a = KEYMAP[e.code]; if (!a) return; e.preventDefault(); sendInput(a, true);
});
window.addEventListener('keyup', function (e) {
	var a = KEYMAP[e.code]; if (!a) return; e.preventDefault(); sendInput(a, false);
});
Array.prototype.forEach.call(document.querySelectorAll('#ctrl button'), function (b) {
	var a = b.getAttribute('data-a');
	b.addEventListener('pointerdown', function (e) { e.preventDefault(); sendInput(a, true); });
	b.addEventListener('pointerup', function (e) { e.preventDefault(); sendInput(a, false); });
	b.addEventListener('pointercancel', function () { sendInput(a, false); });
	b.addEventListener('pointerleave', function () { sendInput(a, false); });
});

function start() {
	if (!parseCode()) { toast('请输入主控端的联机码，例如 1234-3'); return; }
	lobby.style.display = 'none';
	running = true;
	lastSeq = 0;
	setStat('连接中 · 玩家' + SLOT);
	setStatus('正在获取画面…');
	nextPoll(0);
}

joinBtn.addEventListener('click', start);
roomEl.addEventListener('keydown', function (e) { if (e.code === 'Enter') start(); });

try {
	var qp = new URLSearchParams(location.search).get('room');
	if (qp) { roomEl.value = qp; setTimeout(start, 350); }
} catch (e) { }
})();
