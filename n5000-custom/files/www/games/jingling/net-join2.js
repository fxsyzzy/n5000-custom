/* 精灵勇者物语 · 联机加入端（HTTP 轮询版）：拉取画面帧 + 上传按键状态 */
(function () {
'use strict';
var shot = document.getElementById('shot');
var roomEl = document.getElementById('room');
var joinBtn = document.getElementById('join');
var lobby = document.getElementById('lobby');
var stat = document.getElementById('stat');
var statusLine = document.getElementById('status');
var toastEl = document.getElementById('toast');
var BASE = '', SLOT = '2', running = false, frames = 0, lastFrameAt = 0;
var objUrl = null, busy = false;

function toast(t) {
	toastEl.textContent = t; toastEl.style.display = 'block';
	clearTimeout(toast._t); toast._t = setTimeout(function () { toastEl.style.display = 'none'; }, 2400);
}
function setStatus(t) { statusLine.textContent = t || ''; }
function setStat(t) { stat.textContent = t; }

function parseCode() {
	var raw = (roomEl.value || '').trim().replace(/[^0-9\-]/g, '');
	if (!raw) return false;
	var parts = raw.split('-');
	BASE = parts[0].slice(0, 6);
	var slot = parts[1] || '2';
	SLOT = ['2', '3', '4'].indexOf(slot) >= 0 ? slot : '2';
	return BASE.length >= 3;
}

var shownUrl = null;
function showFrame(blob) {
	var url = URL.createObjectURL(blob);
	var im = new Image();
	im.onload = function () {
		var old = shownUrl;
		shot.src = url;
		shownUrl = url;
		if (old) setTimeout(function () { URL.revokeObjectURL(old); }, 1500);
		frames++;
		lastFrameAt = Date.now();
		setStat('已连接 · 玩家' + SLOT);
		setStatus('');
		nextPoll(120);
	};
	im.onerror = function () { URL.revokeObjectURL(url); nextPoll(300); };
	im.src = url;
}

function nextPoll(ms) {
	if (!running) return;
	setTimeout(pollFrame, ms);
}

function pollFrame() {
	if (!running) return;
	fetch('/cgi-bin/n5000-netsync?action=frame&room=' + encodeURIComponent(BASE) + '&t=' + Date.now(), { cache: 'no-store' })
		.then(function (r) {
			if (!r.ok) throw new Error('no frame');
			return r.blob();
		})
		.then(function (blob) {
			if (!blob || blob.size < 500) throw new Error('small');
			showFrame(blob);
		})
		.catch(function () {
			if (Date.now() - lastFrameAt > 3000) {
				setStatus('等待主控端画面…（主控端需点「开启联机」并「开始游戏」）');
			}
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
	setStat('连接中 · 玩家' + SLOT);
	setStatus('正在获取画面…');
	nextPoll(100);
}

joinBtn.addEventListener('click', start);
roomEl.addEventListener('keydown', function (e) { if (e.code === 'Enter') start(); });

try {
	var qp = new URLSearchParams(location.search).get('room');
	if (qp) { roomEl.value = qp; setTimeout(start, 350); }
} catch (e) { }
})();
