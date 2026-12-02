/* 精灵勇者物语 · 局域网联机主控端（最多 4 人）
 * 打开页面即生成联机码；点「开启联机」后建立 WebRTC 通道，游戏开始后自动推送画面。
 * 频道：联机码-2 → 玩家2；-3 → 玩家3；-4 → 玩家4
 */
(function () {
'use strict';

/* ---------- 先建面板（保证码一定可见） ---------- */
var ROOM = String(1000 + Math.floor(Math.random() * 9000));
var slots = { 2: {}, 3: {}, 4: {} };
for (var s = 2; s <= 4; s++) slots[s] = { code: ROOM + '-' + s, pc: null, dc: null, connected: false, lastIce: 0, lastAnswer: '', polling: null };
var channelsOpened = false;
var mountNote = '未检测到游戏实例';
var stream = null;

var panel = document.createElement('div');
panel.style.cssText = 'position:fixed;top:10px;right:10px;z-index:999999;background:rgba(8,14,26,.95);color:#e8f2ff;' +
	'font:12px/1.6 -apple-system,Segoe UI,sans-serif;padding:12px 14px;border-radius:12px;' +
	'border:1px solid rgba(120,200,255,.35);max-width:300px;box-shadow:0 8px 30px rgba(0,0,0,.6)';
var titleEl = document.createElement('div');
titleEl.textContent = '🎮 联机 · 主控端（最多 4 人）';
titleEl.style.cssText = 'font-weight:700;margin-bottom:6px';
panel.appendChild(titleEl);
var statusEl = document.createElement('div');
statusEl.style.cssText = 'opacity:.85;color:#ffe082';
panel.appendChild(statusEl);
var codeEl = document.createElement('div');
codeEl.style.cssText = 'margin:8px 0 4px;line-height:2';
panel.appendChild(codeEl);
var hpEl = document.createElement('div');
hpEl.style.cssText = 'margin-top:6px;opacity:.75;font-size:11.5px';
panel.appendChild(hpEl);
var startBtn = document.createElement('button');
startBtn.textContent = '开启联机';
startBtn.style.cssText = 'width:100%;padding:8px;border-radius:8px;border:0;cursor:pointer;' +
	'background:linear-gradient(180deg,#4da3ff,#2f7fe0);color:#fff;font-weight:700;margin-top:6px';
panel.appendChild(startBtn);
var tipEl = document.createElement('div');
tipEl.textContent = '点下面的联机码可复制「直接加入链接」，手机浏览器打开自动连接。';
tipEl.style.cssText = 'opacity:.55;margin-top:8px;font-size:11px';
panel.appendChild(tipEl);
var joinA = document.createElement('a');
joinA.textContent = '打开加入端页面 →';
joinA.href = 'net-join.html';
joinA.style.cssText = 'display:block;margin-top:4px;color:#8fc7ff;font-size:11.5px;text-decoration:none';
panel.appendChild(joinA);
document.body.appendChild(panel);

function setStatus(t, bad) { statusEl.textContent = t || ''; statusEl.style.color = bad ? '#ff8a8a' : '#ffe082'; }
setStatus('就绪：联机码已生成，点「开启联机」', false);

window.addEventListener('error', function (e) {
	setStatus('脚本错误：' + (e && e.message ? e.message : '未知') + '（请截图给维护者）', true);
});

/* ---------- 挂载游戏（尝试访问页面内全局变量） ---------- */
var NET_KEYS = {
	3: { left: 'KeyZ', right: 'KeyX', jump: 'KeyC', attack: 'KeyV', skill1: 'KeyQ', skill2: 'KeyE', inter: 'KeyR' },
	4: { left: 'Digit4', right: 'Digit5', jump: 'Digit6', attack: 'Digit7', skill1: 'Digit8', skill2: 'Digit9', inter: 'KeyT' }
};

function mount() {
	try {
		if (typeof Game === 'undefined' || typeof Player === 'undefined') {
			mountNote = '游戏脚本未就绪（Game/Player 不可见）';
			return false;
		}
		if (!KEYS.net3) { KEYS.net3 = NET_KEYS[3]; KEYS.net4 = NET_KEYS[4]; }
		if (!Game.prototype.__netPatched) {
			var origInit = Game.prototype.init;
			Game.prototype.init = function (o) {
				o = Object.assign({}, o || {}, { mode: 2 });
				origInit.call(this, o);
				window.__NET_GAME = this;
			};
			Game.prototype.__netPatched = true;
		}
		if (typeof game !== 'undefined' && game) window.__NET_GAME = game;
		mountNote = '已连接游戏实例';
		return true;
	} catch (e) {
		mountNote = '挂载失败：' + e.message;
		return false;
	}
}

function netGame() { return window.__NET_GAME || null; }
function gameReady() {
	var g = netGame();
	return !!(g && g.state === 'playing' && document.querySelector('canvas'));
}

function playerFor(slot) {
	var g = netGame();
	if (!g || !g.players) return null;
	if (slot === 2) return g.players[1] || null;
	var idx = slot - 1;
	if (g.players[idx]) return g.players[idx];
	for (var i = g.players.length; i <= idx; i++) {
		var usedCls = g.players.map(function (q) { return q.cls && q.cls.id; });
		var usedSp = g.players.map(function (q) { return q.spirit && q.spirit.id; });
		var clsIds = Object.keys(CLASSES).filter(function (id) { return usedCls.indexOf(id) < 0; });
		var spIds = Object.keys(SPIRITS).filter(function (id) { return usedSp.indexOf(id) < 0; });
		var p = new Player(g, i, clsIds[0] || 'warrior', spIds[0] || 'fox', null, 140 + i * 45);
		Object.defineProperty(p, 'map', { value: (i === 2 ? KEYS.net3 : KEYS.net4), writable: true, configurable: true });
		g.players.push(p);
	}
	return g.players[idx];
}

function keyMapFor(slot) { return slot === 2 ? KEYS.p2 : (slot === 3 ? KEYS.net3 : KEYS.net4); }

function applyInput(slot, action, down) {
	try {
		var map = keyMapFor(slot), code = map[action];
		if (!code) return;
		if (slot >= 3) playerFor(slot);
		if (down) {
			keys[code] = true;
			if (action === 'jump' || action === 'attack' || action === 'skill1' || action === 'skill2' || action === 'inter') pressed.add(code);
		} else keys[code] = false;
	} catch (e) { }
}

function clearInput(slot) {
	try {
		var map = keyMapFor(slot);
		for (var k in map) keys[map[k]] = false;
	} catch (e) { }
}

/* ---------- 信令 ---------- */
function signal(obj) {
	return fetch('/cgi-bin/n5000-signal', {
		method: 'POST', cache: 'no-store',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(obj)
	}).then(function (r) { return r.json(); });
}

function ensureStream() {
	if (stream) return stream;
	var cv = document.querySelector('canvas');
	if (!cv) return null;
	try { stream = cv.captureStream(30); } catch (e) { stream = null; }
	return stream;
}

function openChannel(slot) {
	try {
		var st = slots[slot];
		if (st.pc) { try { st.pc.close(); } catch (e) { } }
		st.pc = new RTCPeerConnection({ iceServers: [] });
		st.lastIce = 0; st.lastAnswer = '';
		st.pc.onicecandidate = function (e) {
			if (e.candidate) signal({ room: st.code, role: 'host', action: 'post', ice: [JSON.stringify(e.candidate)] });
		};
		st.pc.ondatachannel = function (e) {
			st.dc = e.channel;
			st.dc.onmessage = function (m) {
				try { var d = JSON.parse(m.data); if (d && d.a) applyInput(slot, d.a, d.t === 'down'); } catch (err) { }
			};
			st.dc.onopen = function () { st.connected = true; if (slot >= 3) playerFor(slot); updatePanel(); };
			st.dc.onclose = function () { st.connected = false; st.dc = null; clearInput(slot); updatePanel(); };
		};
		var s2 = ensureStream();
		if (s2) s2.getTracks().forEach(function (t) { st.pc.addTrack(t, s2); });
		st.pc.createOffer().then(function (offer) {
			return st.pc.setLocalDescription(offer);
		}).then(function () {
			return signal({ room: st.code, role: 'host', action: 'post', offer: st.pc.localDescription.sdp });
		}).then(function () {
			st.polling = setInterval(function () { pollSlot(slot); }, 700);
		}).catch(function (e) { setStatus('建立连接失败：' + e.message, true); });
	} catch (e) { setStatus('建立连接失败：' + e.message, true); }
}

function pollSlot(slot) {
	var st = slots[slot];
	if (!st.pc) return;
	signal({ room: st.code, role: 'host', action: 'get' }).then(function (res) {
		if (!res || !res.ok) return;
		var g = res.guest || {};
		if (g.answer && g.answer !== st.lastAnswer && st.pc.signalingState === 'have-local-offer') {
			st.lastAnswer = g.answer;
			st.pc.setRemoteDescription({ type: 'answer', sdp: g.answer }).catch(function () { });
		}
		if (g.ice) {
			for (var i = st.lastIce; i < g.ice.length; i++) {
				try { st.pc.addIceCandidate(JSON.parse(g.ice[i])).catch(function () { }); } catch (e) { }
			}
			st.lastIce = g.ice.length;
		}
	}).catch(function () { });
}

/* ---------- 面板 ---------- */
function joinLink(code) {
	return location.origin + location.pathname.replace('net.html', 'net-join.html') + '?room=' + code;
}

function updatePanel() {
	var lines = [];
	for (var s2 = 2; s2 <= 4; s2++) {
		var st = slots[s2];
		lines.push('玩家' + s2 + '：<b data-code="' + st.code + '" style="cursor:pointer;text-decoration:underline dotted;color:#9fd4ff">' + st.code + '</b> ' + (st.connected ? '🟢已连接' : '⚪等待'));
	}
	codeEl.innerHTML = lines.join('<br>');
	var g = netGame();
	var hp = [];
	if (g && g.players && g.players.length > 1) {
		for (var i = 1; i < g.players.length; i++) {
			var p = g.players[i];
			hp.push('P' + (i + 1) + ' ' + Math.max(0, Math.round(p.hp || 0)) + '/' + p.maxHp);
		}
	}
	hpEl.textContent = (hp.length ? hp.join(' · ') + '　' : '') + '｜' + mountNote;
	if (!channelsOpened) setStatus('就绪：联机码已生成，点「开启联机」');
}

codeEl.addEventListener('click', function (e) {
	var code = (e.target && e.target.getAttribute) ? e.target.getAttribute('data-code') : null;
	if (!code) return;
	try { navigator.clipboard.writeText(joinLink(code)); setStatus('已复制加入链接：' + code); } catch (err) {
		prompt('复制下面的加入链接发给对方：', joinLink(code));
	}
});

function openAll() {
	if (channelsOpened) return;
	channelsOpened = true;
	mount();
	setStatus('正在建立连接…');
	ensureStream();
	for (var i = 2; i <= 4; i++) openChannel(i);
}

startBtn.addEventListener('click', function () {
	mount();
	if (!gameReady()) {
		setStatus('联机码已生成；请点游戏里的「开始游戏」，开始后自动连接（也先把码发给对方）');
		var wait = setInterval(function () {
			if (!gameReady()) return;
			clearInterval(wait);
			mount();
			// 游戏开始后重建通道，确保带上画面流
			for (var q = 2; q <= 4; q++) {
				if (slots[q].pc) { try { slots[q].pc.close(); } catch (e) { } slots[q].pc = null; slots[q].connected = false; }
			}
			channelsOpened = false;
			openAll();
		}, 700);
		setTimeout(function () { clearInterval(wait); }, 180000);
		// 允许先开启信令（即使还没开始游戏，对方能连上，之后补画面）
		openAll();
	} else {
		openAll();
	}
});

mount();
setInterval(updatePanel, 1000);
updatePanel();
})();
