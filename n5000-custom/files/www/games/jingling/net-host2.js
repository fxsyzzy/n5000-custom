/* 精灵勇者物语 · 局域网联机主控端（HTTP 轮询版，无需 WebRTC）
 * 主控端：每秒约 8 帧上传画面 + 轮询各玩家输入；加入端只负责看画面和发按键。
 * 频道：联机码-2/-3/-4 对应玩家2/3/4
 */
(function () {
'use strict';

var ROOM = String(1000 + Math.floor(Math.random() * 9000));
var slots = { 2: {}, 3: {}, 4: {} };
for (var s = 2; s <= 4; s++) slots[s] = { code: ROOM + '-' + s, prev: {}, seen: 0, last: 0 };
var running = false;
var mountNote = '未连接游戏实例';
var sentFrames = 0, recvInputs = 0;

/* ---------- 面板（打开即显示联机码） ---------- */
var panel = document.createElement('div');
panel.style.cssText = 'position:fixed;top:10px;right:10px;z-index:999999;background:rgba(8,14,26,.95);color:#e8f2ff;' +
	'font:12px/1.6 -apple-system,Segoe UI,sans-serif;padding:12px 14px;border-radius:12px;' +
	'border:1px solid rgba(120,200,255,.35);max-width:310px;box-shadow:0 8px 30px rgba(0,0,0,.6)';
var titleEl = document.createElement('div');
titleEl.textContent = '🎮 联机 · 主控端（HTTP 版）';
titleEl.style.cssText = 'font-weight:700;margin-bottom:6px';
panel.appendChild(titleEl);
var statusEl = document.createElement('div');
statusEl.style.cssText = 'opacity:.9;color:#ffe082';
panel.appendChild(statusEl);
var codeEl = document.createElement('div');
codeEl.style.cssText = 'margin:8px 0 4px;line-height:2';
panel.appendChild(codeEl);
var hpEl = document.createElement('div');
hpEl.style.cssText = 'margin-top:6px;opacity:.75;font-size:11.5px;line-height:1.7';
panel.appendChild(hpEl);
var startBtn = document.createElement('button');
startBtn.textContent = '开启联机';
startBtn.style.cssText = 'width:100%;padding:8px;border-radius:8px;border:0;cursor:pointer;' +
	'background:linear-gradient(180deg,#4da3ff,#2f7fe0);color:#fff;font-weight:700;margin-top:6px';
panel.appendChild(startBtn);
var selfTestBtn = document.createElement('button');
selfTestBtn.textContent = '自检 3/4 号角色';
selfTestBtn.style.cssText = 'width:100%;padding:6px;border-radius:8px;border:1px solid rgba(120,200,255,.3);cursor:pointer;' +
	'background:rgba(120,200,255,.14);color:#cfe6ff;font-weight:700;margin-top:6px;font-size:11.5px';
selfTestBtn.addEventListener('click', function () {
	var out = [];
	try {
		var g = netGame();
		if (!g || g.state !== 'playing') { setStatus('自检失败：请先点「开始游戏」'); return; }
		var p3 = playerFor(3), p4 = playerFor(4);
		out.push('P3=' + (p3 ? 'OK' : 'null') + ' P4=' + (p4 ? 'OK' : 'null'));
		g.updateHUD(true);
		out.push('HUD OK');
		g.update(0.016);
		out.push('update OK');
		g.render();
		out.push('render OK');
		var cv = document.getElementById('gameCanvas');
		out.push('canvas=' + (cv ? cv.width + 'x' + cv.height : '无'));
		p3 = null; p4 = null;
		setStatus('自检通过：' + out.join(' | '));
	} catch (e) {
		setStatus('自检异常：' + e.message, true);
	}
});
var tipEl = document.createElement('div');
tipEl.textContent = '点联机码可复制「加入链接」，对方用浏览器打开即可（微信用系统浏览器）。';
tipEl.style.cssText = 'opacity:.55;margin-top:8px;font-size:11px';
panel.appendChild(tipEl);
document.body.appendChild(panel);

window.addEventListener('error', function (e) {
	statusEl.textContent = '脚本错误：' + (e && e.message ? e.message : '未知');
	statusEl.style.color = '#ff8a8a';
});

function setStatus(t, bad) { statusEl.textContent = t; statusEl.style.color = bad ? '#ff8a8a' : '#ffe082'; }

/* ---------- 游戏挂载 ---------- */
var NET_KEYS = {
	3: { left: 'KeyZ', right: 'KeyX', jump: 'KeyC', attack: 'KeyV', skill1: 'KeyQ', skill2: 'KeyE', inter: 'KeyR' },
	4: { left: 'Digit4', right: 'Digit5', jump: 'Digit6', attack: 'Digit7', skill1: 'Digit8', skill2: 'Digit9', inter: 'KeyT' }
};

function mount() {
	try {
		if (typeof Game === 'undefined' || typeof Player === 'undefined') { mountNote = '游戏脚本未就绪'; return false; }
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
		// 补丁：原版 HUD 只支持 P1/P2，更新时临时移除 P3/P4，避免空 DOM 报错导致游戏循环卡死
		if (!Game.prototype.__netHUD) {
			var origHUD = Game.prototype.updateHUD;
			Game.prototype.updateHUD = function (force) {
				var extra = this.players.length > 2 ? this.players.splice(2) : null;
				try { origHUD.call(this, force); }
				finally { if (extra) this.players.push.apply(this.players, extra); }
			};
			Game.prototype.__netHUD = true;
		}
		// 保护：任何 update/render 异常都不让主循环停死
		if (!Game.prototype.__netSafe) {
			var origUpdate = Game.prototype.update;
			Game.prototype.update = function (dt) {
				try { origUpdate.call(this, dt); }
				catch (e) { window.__NET_ERR = 'update: ' + e.message; }
			};
			var origRender2 = Game.prototype.render;
			Game.prototype.render = function () {
				try { origRender2.call(this); }
				catch (e) { window.__NET_ERR = 'render: ' + e.message; }
			};
			Game.prototype.__netSafe = true;
		}
		if (typeof game !== 'undefined' && game) window.__NET_GAME = game;
		mountNote = '已连接游戏';
		return true;
	} catch (e) { mountNote = '挂载失败：' + e.message; return false; }
}
mount();

function netGame() { return window.__NET_GAME || null; }
function gameReady() { var g = netGame(); return !!(g && g.state === 'playing' && document.querySelector('canvas')); }

function playerFor(slot) {
	var g = netGame(); if (!g || !g.players) return null;
	if (slot === 2) return g.players[1] || null;
	if (g.state !== 'playing') return null;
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

/* ---------- 画面帧上传 ---------- */
var offCv = document.createElement('canvas');
offCv.width = 800; offCv.height = 480;
var offCtx = offCv.getContext('2d');

function drawFrameHUD(ctx, w, h, g) {
	ctx.save();
	ctx.fillStyle = 'rgba(8,14,26,.55)';
	ctx.fillRect(0, 0, w, 22);
	ctx.font = 'bold 10px sans-serif';
	ctx.textBaseline = 'middle';
	var x = 10;
	(g.players || []).forEach(function (p, i) {
		var hp = Math.max(0, Math.round(p.hp || 0));
		ctx.fillStyle = ['#7ec8ff', '#ffb74d', '#7ed957', '#ff6b9d'][i % 4] || '#fff';
		ctx.fillText('P' + (i + 1), x, 11); x += 18;
		ctx.fillStyle = 'rgba(255,255,255,.25)';
		ctx.fillRect(x, 6, 48, 9);
		ctx.fillStyle = hp > 0 ? '#3ddc84' : '#e05a5a';
		ctx.fillRect(x, 6, 48 * Math.min(1, hp / (p.maxHp || 1)), 9);
		ctx.fillStyle = '#fff';
		ctx.fillText(hp + '', x + 51, 11);
		x += 88;
	});
	ctx.textAlign = 'right';
	ctx.fillStyle = '#ffe082';
	var stageTxt = (g.lv ? (g.lv.badge || '') : '') + ' 波次 ' + ((g.wave || 0) + 1);
	ctx.fillText('金币 ' + (g.gold || 0) + ' · ' + stageTxt, w - 8, 11);
	ctx.textAlign = 'left';
	ctx.fillStyle = 'rgba(255,255,255,.35)';
	ctx.font = '9px sans-serif';
	ctx.fillText('远程画面', w - 64, h - 8);
	ctx.restore();
}

var posting = false, pendingBlob = null, fpsMark = 0, fpsCount = 0, fpsVal = 0;

function sendLatest() {
	if (posting || !pendingBlob) return;
	var blob = pendingBlob; pendingBlob = null;
	posting = true;
	var t0 = performance.now();
	fetch('/cgi-bin/n5000-netsync?action=frame&room=' + encodeURIComponent(ROOM), {
		method: 'POST', cache: 'no-store',
		headers: { 'Content-Type': 'image/jpeg' },
		body: blob
	}).then(function () {
		sentFrames++; fpsCount++;
	}).catch(function () { }).then(function () {
		posting = false;
		if (pendingBlob) sendLatest();
	});
}

function captureFrame() {
	if (!running) return;
	var g = netGame();
	var cv = document.getElementById('gameCanvas') || document.querySelector('canvas');
	if (!cv || !g || g.state !== 'playing') { setTimeout(captureFrame, 250); return; }
	try {
		var tw = 640, th = Math.round(tw * cv.height / cv.width) || 360;
		if (offCv.width !== tw || offCv.height !== th) { offCv.width = tw; offCv.height = th; }
		offCtx.drawImage(cv, 0, 0, tw, th);
		drawFrameHUD(offCtx, tw, th, g);
		offCv.toBlob(function (blob) {
			if (!blob) return;
			pendingBlob = blob;
			sendLatest();
		}, 'image/jpeg', 0.45);
	} catch (e) { }
}

/* ---------- 输入轮询/* ---------- 输入轮询 ---------- */
function applySlot(slot, state) {
	try {
		var map = keyMapFor(slot);
		var prev = slots[slot].prev || {};
		if (slot >= 3) playerFor(slot);
		Object.keys(map).forEach(function (action) {
			var now = !!state[action];
			var was = !!prev[action];
			if (now === was) return;
			var code = map[action];
			if (now) {
				keys[code] = true;
				if (action !== 'left' && action !== 'right') pressed.add(code);
			} else {
				keys[code] = false;
			}
		});
		slots[slot].prev = state;
	} catch (e) { }
}

function pollInputs() {
	if (!running) return;
	fetch('/cgi-bin/n5000-netsync?action=inputs&room=' + encodeURIComponent(ROOM) + '&t=' + Date.now(), { cache: 'no-store' })
		.then(function (r) { return r.json(); })
		.then(function (res) {
			if (!res || !res.ok) return;
			recvInputs++;
			var inputs = res.inputs || {};
			[2, 3, 4].forEach(function (slot) {
				var st = inputs[String(slot)];
				if (st) {
					slots[slot].seen = Date.now();
					if (slot >= 3) playerFor(slot);
					applySlot(slot, st);
				}
			});
		}).catch(function () { });
}

/* ---------- 面板刷新 ---------- */
function joinLink(code) {
	return location.origin + location.pathname.replace('net2.html', 'net-join2.html') + '?room=' + code;
}
function updatePanel() {
	var lines = [];
	[2, 3, 4].forEach(function (slot) {
		var online = Date.now() - (slots[slot].seen || 0) < 4000;
		lines.push('玩家' + slot + '：<b data-code="' + slots[slot].code + '" style="cursor:pointer;text-decoration:underline dotted;color:#9fd4ff">' + slots[slot].code + '</b> ' + (online ? '🟢在线' : '⚪等待'));
	});
	codeEl.innerHTML = lines.join('<br>');
	var g = netGame();
	var hp = [];
	if (g && g.players && g.players.length > 1) {
		for (var i = 1; i < g.players.length; i++) {
			var p = g.players[i];
			hp.push('P' + (i + 1) + ' ' + Math.max(0, Math.round(p.hp || 0)) + '/' + p.maxHp);
		}
	}
	hpEl.innerHTML = (hp.length ? hp.join(' · ') + '<br>' : '') +
		'帧 ' + sentFrames + '（' + fpsVal + '/秒）| 输入 ' + recvInputs + ' | ' + mountNote +
		(window.__NET_ERR ? '<br><span style="color:#ff8a8a">错误：' + String(window.__NET_ERR).slice(0, 60) + '</span>' : '');
	if (running && gameReady()) setStatus('联机中：把码发给对方，点码复制加入链接');
	else if (running) setStatus('已开启：请点游戏里的「开始游戏」');
}
codeEl.addEventListener('click', function (e) {
	var code = (e.target && e.target.getAttribute) ? e.target.getAttribute('data-code') : null;
	if (!code) return;
	try { navigator.clipboard.writeText(joinLink(code)); setStatus('已复制：' + code); } catch (err) { prompt('复制加入链接：', joinLink(code)); }
});

startBtn.addEventListener('click', function () {
	mount();
	if (running) return;
	running = true;
	startBtn.disabled = true; startBtn.style.opacity = '.5'; startBtn.textContent = '联机已开启';
	setStatus('已开启：等待画面和玩家…');
	setInterval(captureFrame, 70);
	setInterval(function(){ fpsVal = fpsCount; fpsCount = 0; }, 1000);
	setInterval(pollInputs, 100);
	updatePanel();
});
setInterval(updatePanel, 1000);
updatePanel();
})();
