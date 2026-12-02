/* 精灵勇者物语 · 局域网联机主控端（最多 4 人）
 * 原理：主控设备运行游戏；每个远程玩家独占一个信令频道（取画面 + 回传按键）。
 *      远程按键通过合成 key 状态注入玩家 2/3/4（不动原游戏代码，只在初始化后挂载）。
 * 频道：联机码-2 → 玩家2；联机码-3 → 玩家3；联机码-4 → 玩家4
 */
(function () {
'use strict';

/* ---------- 扩展按键映射（P3/P4 使用不影响 P1/P2/功能的键位） ---------- */
var NET_KEYS = {
	3: { left: 'KeyZ', right: 'KeyX', jump: 'KeyC', attack: 'KeyV', skill1: 'KeyQ', skill2: 'KeyE', inter: 'KeyR' },
	4: { left: 'Digit4', right: 'Digit5', jump: 'Digit6', attack: 'Digit7', skill1: 'Digit8', skill2: 'Digit9', inter: 'KeyT' }
};

/* ---------- 挂载游戏：强制双人模式 + 保留实例引用 ---------- */
var mounted = false;
function mountGame() {
	if (mounted || typeof Game === 'undefined') return;
	mounted = true;
	KEYS.net3 = NET_KEYS[3];
	KEYS.net4 = NET_KEYS[4];
	var origInit = Game.prototype.init;
	Game.prototype.init = function (o) {
		o = Object.assign({}, o || {}, { mode: 2 }); // 保证 P2 存在，远程可控制
		origInit.call(this, o);
		window.__NET_GAME = this;
	};
	window.__NET_GAME = (typeof game !== 'undefined') ? game : null;
}
mountGame();
setTimeout(mountGame, 500);
setTimeout(mountGame, 1500);

function netGame() { return window.__NET_GAME || null; }

/* ---------- 玩家槽位 ---------- */
var slots = {
	2: { pc: null, dc: null, connected: false, lastIce: 0, lastAnswer: '', code: '' },
	3: { pc: null, dc: null, connected: false, lastIce: 0, lastAnswer: '', code: '' },
	4: { pc: null, dc: null, connected: false, lastIce: 0, lastAnswer: '', code: '' }
};
var stream = null;
var ROOM = '';

function playerFor(slot) {
	var g = netGame();
	if (!g || !g.players) return null;
	if (slot === 2) return g.players[1] || null;
	var idx = slot - 1; // 3→2, 4→3
	if (g.players[idx]) return g.players[idx];
	// 补齐中间玩家，保证索引对齐
	for (var i = g.players.length; i <= idx; i++) {
		var clsIds = Object.keys(CLASSES).filter(function (id) { return !g.players.some(function (q) { return q.cls && q.cls.id === id; }); });
		var spiritIds = Object.keys(SPIRITS).filter(function (id) { return !g.players.some(function (q) { return q.spirit && q.spirit.id === id; }); });
		var p = new Player(g, i, clsIds[0] || 'warrior', spiritIds[0] || 'fox', null, 140 + i * 45);
		Object.defineProperty(p, 'map', { value: (i === 2 ? KEYS.net3 : KEYS.net4), writable: true, configurable: true });
		g.players.push(p);
	}
	return g.players[idx];
}

function keyMapFor(slot) {
	if (slot === 2) return KEYS.p2;
	if (slot === 3) return KEYS.net3;
	return KEYS.net4;
}

function applyRemoteInput(slot, action, down) {
	var map = keyMapFor(slot);
	var code = map[action];
	if (!code) return;
	if (slot >= 3) playerFor(slot);
	if (down) {
		keys[code] = true;
		if (action === 'jump' || action === 'attack' || action === 'skill1' || action === 'skill2' || action === 'inter') {
			pressed.add(code);
		}
	} else {
		keys[code] = false;
	}
}

function clearInput(slot) {
	var map = keyMapFor(slot);
	for (var k in map) { keys[map[k]] = false; }
}

/* ---------- 画面流 ---------- */
function ensureStream() {
	if (stream) return stream;
	var cv = document.querySelector('canvas');
	if (!cv) return null;
	try { stream = cv.captureStream(30); } catch (e) { stream = null; }
	return stream;
}

/* ---------- 信令 ---------- */
function postSignal(obj) {
	return fetch('/cgi-bin/n5000-signal', {
		method: 'POST', cache: 'no-store',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(obj)
	}).then(function (r) { return r.json(); });
}

function openChannel(slot) {
	var s = slots[slot];
	if (s.pc) { try { s.pc.close(); } catch (e) { } }
	s.code = ROOM + '-' + slot;
	var pc = new RTCPeerConnection({ iceServers: [] });
	s.pc = pc;
	s.lastIce = 0; s.lastAnswer = '';

	pc.onicecandidate = function (e) {
		if (e.candidate) postSignal({ room: s.code, role: 'host', action: 'post', ice: [JSON.stringify(e.candidate)] });
	};
	pc.ondatachannel = function (e) {
		var dc = e.channel;
		s.dc = dc;
		dc.onmessage = function (m) {
			try {
				var d = JSON.parse(m.data);
				if (d && d.a) applyRemoteInput(slot, d.a, d.t === 'down');
			} catch (err) { }
		};
		dc.onopen = function () {
			s.connected = true;
			if (slot >= 3) playerFor(slot);
			updatePanel();
		};
		dc.onclose = function () {
			s.connected = false;
			s.dc = null;
			clearInput(slot);
			updatePanel();
		};
	};

	var st = ensureStream();
	if (st) st.getTracks().forEach(function (t) { pc.addTrack(t, st); });

	pc.createOffer().then(function (offer) {
		return pc.setLocalDescription(offer);
	}).then(function () {
		return postSignal({ room: s.code, role: 'host', action: 'post', offer: pc.localDescription.sdp });
	}).then(function () {
		s.polling = setInterval(function () { pollSlot(slot); }, 700);
	}).catch(function () { });
}

function pollSlot(slot) {
	var s = slots[slot];
	if (!s.pc || !s.code) return;
	postSignal({ room: s.code, role: 'host', action: 'get' }).then(function (res) {
		if (!res || !res.ok) return;
		var g = res.guest || {};
		if (g.answer && g.answer !== s.lastAnswer && s.pc.signalingState === 'have-local-offer') {
			s.lastAnswer = g.answer;
			s.pc.setRemoteDescription({ type: 'answer', sdp: g.answer }).catch(function () { });
		}
		if (g.ice) {
			for (var i = s.lastIce; i < g.ice.length; i++) {
				try { s.pc.addIceCandidate(JSON.parse(g.ice[i])).catch(function () { }); } catch (e) { }
			}
			s.lastIce = g.ice.length;
		}
		if (g.bye === 1 && s.connected) { try { s.dc.close(); } catch (e) { } }
	}).catch(function () { });
}

/* ---------- UI ---------- */
var panel, statusEl, codeEl, hpEl, startBtn;
function buildUI() {
	panel = document.createElement('div');
	panel.style.cssText = 'position:fixed;top:10px;right:10px;z-index:99999;background:rgba(10,16,30,.94);color:#e8f2ff;' +
		'font:12px/1.6 -apple-system,Segoe UI,sans-serif;padding:12px 14px;border-radius:12px;' +
		'border:1px solid rgba(120,200,255,.3);max-width:280px;box-shadow:0 8px 30px rgba(0,0,0,.5)';
	var t = document.createElement('div');
	t.textContent = '🎮 联机 · 主控端（最多 4 人）';
	t.style.fontWeight = '700'; t.style.marginBottom = '6px';
	panel.appendChild(t);
	statusEl = document.createElement('div'); statusEl.textContent = '状态：未开启'; statusEl.style.opacity = '.8';
	panel.appendChild(statusEl);
	codeEl = document.createElement('div'); codeEl.style.cssText = 'margin:8px 0 4px;line-height:1.9';
	codeEl.addEventListener('click', function (e) {
		var code = (e.target && e.target.getAttribute) ? e.target.getAttribute('data-code') : null;
		if (!code) {
			var t = (e.target && e.target.textContent) ? e.target.textContent : '';
			var m = t.match(/\d{3,6}-[234]/); if (!m) return; code = m[0];
		}
		var link = location.origin + location.pathname.replace('net.html', 'net-join.html') + '?room=' + code;
		try { navigator.clipboard.writeText(link); } catch (err) { }
		if (statusEl) { statusEl.textContent = '已复制加入链接：' + code + '（手机打开自动连接）'; }
	});
	hpEl = document.createElement('div'); hpEl.style.cssText = 'margin-top:6px;opacity:.75;font-size:11.5px';
	panel.appendChild(hpEl);
	startBtn = document.createElement('button');
	startBtn.textContent = '开启联机';
	startBtn.style.cssText = 'width:100%;padding:8px;border-radius:8px;border:0;cursor:pointer;' +
		'background:linear-gradient(180deg,#4da3ff,#2f7fe0);color:#fff;font-weight:700;margin-top:6px';
	startBtn.addEventListener('click', startAll);
	panel.appendChild(startBtn);
	var tip = document.createElement('div');
	tip.textContent = '先开始游戏，再点开启联机；把 3 个联机码分别发给 2~4 号玩家。';
	tip.style.cssText = 'opacity:.5;margin-top:8px;font-size:11px';
	panel.appendChild(tip);
	var join = document.createElement('a');
	join.textContent = '我是加入端 →'; join.href = 'net-join.html';
	join.style.cssText = 'display:block;margin-top:6px;color:#8fc7ff;font-size:11.5px;text-decoration:none';
	panel.appendChild(join);
	document.body.appendChild(panel);
}
function updatePanel() {
	if (!codeEl) return;
	var lines = [];
	for (var s = 2; s <= 4; s++) {
		var st = slots[s];
		if (!st.code) continue;
		lines.push('玩家' + s + '：<b data-code="' + st.code + '" style="cursor:pointer;text-decoration:underline dotted">' + st.code + '</b> ' + (st.connected ? '🟢已连接' : '⚪等待'));
	}
	codeEl.innerHTML = lines.join('<br>') + '<div style="opacity:.5;font-size:10.5px;margin-top:4px">点联机码可复制「直接加入链接」，手机打开自动连接</div>';
	var g = netGame();
	var hp = [];
	if (g && g.players) {
		g.players.forEach(function (p, i) {
			if (i >= 1 && p) hp.push('P' + (i + 1) + ' ' + Math.max(0, Math.round(p.hp || 0)) + '/' + p.maxHp);
		});
	}
	hpEl.textContent = hp.join(' · ');
	if (statusEl) {
		var conn = slots[2].connected || slots[3].connected || slots[4].connected;
		statusEl.textContent = '状态：' + (conn ? '联机中' : (gameReady() ? '等待玩家加入…' : '等待游戏开始（点「开始游戏」）'));
	}
}

function gameReady() {
	var g = netGame();
	return !!(g && g.state === 'playing' && document.querySelector('canvas'));
}

var channelsOpened = false;

function openAllChannels() {
	if (channelsOpened) return;
	channelsOpened = true;
	ensureStream();
	for (var t = 2; t <= 4; t++) openChannel(t);
}

function startAll() {
	// 立即生成并显示联机码（不需要等游戏开始）
	ROOM = String(1000 + Math.floor(Math.random() * 9000));
	for (var s = 2; s <= 4; s++) slots[s].code = ROOM + '-' + s;
	startBtn.disabled = true; startBtn.style.opacity = '.5'; startBtn.textContent = '联机已开启';
	updatePanel();
	setInterval(updatePanel, 1000);

	if (gameReady()) {
		statusEl.textContent = '状态：等待玩家加入…';
		openAllChannels();
		return;
	}
	statusEl.textContent = '状态：联机码已生成；点游戏里「开始游戏」后自动连接';
	var wait = setInterval(function () {
		if (!gameReady()) return;
		clearInterval(wait);
		statusEl.textContent = '状态：游戏已开始，正在建立连接…';
		openAllChannels();
	}, 700);
	setTimeout(function () { clearInterval(wait); }, 180000);
}

buildUI();
setTimeout(mountGame, 2000);
})();
