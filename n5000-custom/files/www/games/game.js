(function () {
'use strict';

var cv = document.getElementById('cv');
var ctx = cv.getContext('2d');
var W = 960, H = 540;
var GROUND = 440;
var MAPW = 3200;

var lobby = document.getElementById('lobby');
var nickEl = document.getElementById('nick');
var roomEl = document.getElementById('room');
var errEl = document.getElementById('err');
var hudEl = document.getElementById('hud');
var phaseEl = document.getElementById('phase');
var msgEl = document.getElementById('msg');
var toastEl = document.getElementById('toast');

var pid = 'p' + Math.random().toString(36).slice(2, 10);
var room = 'N5000';
var nick = '勇者';
var joined = false;
var busy = false;
var state = null;
var lastSnap = 0;

var me = { x: 120, y: GROUND, vx: 0, vy: 0, dir: 1, onGround: true, hp: 100, attackT: 0, weapon: 'sword' };
var keys = {};
var pendingAtk = false;
var touch = { left: false, right: false, jump: false, atk: false };
var last = performance.now();
var camX = 0;
var effects = [];
var msgT = 0;

var COLORS = ['#4da3ff', '#ffb74d', '#7ed957', '#ff6b9d', '#b388ff'];

function toast(t) {
	toastEl.textContent = t;
	toastEl.style.display = 'block';
	clearTimeout(toast._t);
	toast._t = setTimeout(function () { toastEl.style.display = 'none'; }, 2200);
}

function colorFor(id) {
	var h = 0;
	for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
	return COLORS[Math.abs(h) % COLORS.length];
}

function post(obj) {
	return fetch('/cgi-bin/n5000-game', {
		method: 'POST',
		cache: 'no-store',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(obj)
	}).then(function (r) { return r.json(); });
}

function sendTick() {
	if (!joined || busy) return;
	busy = true;
	var atk = pendingAtk ? 1 : 0;
	pendingAtk = false;
	post({
		room: room, pid: pid, name: nick, action: 'tick',
		x: Math.round(me.x), y: Math.round(me.y), dir: me.dir,
		atk: atk, weapon: me.weapon
	}).then(function (res) {
		busy = false;
		if (!res || !res.ok) {
			if (res && res.error) toast(res.error);
			return;
		}
		state = res.state;
		lastSnap = performance.now();
		// 同步自己的血量/得分（服务端为准），位置保留本地预测
		if (state.players && state.players[pid]) {
			var sp = state.players[pid];
			me.hp = sp.hp;
			me.weapon = sp.weapon || me.weapon;
			if (Math.abs(sp.x - me.x) > 60) me.x = sp.x;
		}
	}).catch(function () { busy = false; });
}

/* ---------------- 输入 ---------------- */
window.addEventListener('keydown', function (e) {
	keys[e.code] = true;
	if (['Space', 'ArrowUp', 'KeyK'].indexOf(e.code) >= 0) { e.preventDefault(); }
	if (e.code === 'KeyJ') pendingAtk = true;
	if (e.code === 'KeyC') me.weapon = (me.weapon === 'sword') ? 'bow' : 'sword';
	if (e.code === 'KeyR' && joined) post({ room: room, pid: pid, action: 'reset' });
});
window.addEventListener('keyup', function (e) { keys[e.code] = false; });

function zone(x, y) {
	var r = cv.getBoundingClientRect();
	var px = (x - r.left) * (W / r.width), py = (y - r.top) * (H / r.height);
	if (py > H * 0.55) {
		if (px < W * 0.16) return 'left';
		if (px < W * 0.33) return 'right';
		if (px > W * 0.84) return 'atk';
		if (px > W * 0.66) return 'jump';
	}
	return null;
}
cv.addEventListener('touchstart', function (e) {
	e.preventDefault();
	for (var i = 0; i < e.changedTouches.length; i++) {
		var z = zone(e.changedTouches[i].clientX, e.changedTouches[i].clientY);
		if (z === 'atk') { pendingAtk = true; touch.atk = true; }
		else if (z) touch[z] = true;
	}
}, { passive: false });
cv.addEventListener('touchend', function (e) {
	e.preventDefault();
	for (var i = 0; i < e.changedTouches.length; i++) {
		var z = zone(e.changedTouches[i].clientX, e.changedTouches[i].clientY);
		if (z) touch[z] = false;
	}
}, { passive: false });
cv.addEventListener('mousedown', function (e) {
	var z = zone(e.clientX, e.clientY);
	if (z === 'atk') pendingAtk = true;
	else if (z) touch[z] = true;
});
cv.addEventListener('mouseup', function () { touch.left = touch.right = touch.jump = false; });

/* ---------------- 逻辑 ---------------- */
function step(dt) {
	var mv = 0;
	if (keys.KeyA || keys.ArrowLeft || touch.left) mv -= 1;
	if (keys.KeyD || keys.ArrowRight || touch.right) mv += 1;
	me.vx = mv * 260;
	me.x = Math.max(20, Math.min(MAPW - 30, me.x + me.vx * dt));
	if (mv !== 0) me.dir = mv;

	var wantJump = keys.KeyK || keys.Space || keys.ArrowUp || touch.jump;
	if (wantJump && me.onGround) {
		me.vy = -720;
		me.onGround = false;
	}
	me.vy += 2000 * dt;
	me.y += me.vy * dt;
	if (me.y >= GROUND) { me.y = GROUND; me.vy = 0; me.onGround = true; }

	if (keys.KeyJ) pendingAtk = true;
	if (pendingAtk) { me.attackT = 0.16; }
	if (me.attackT > 0) me.attackT -= dt;

	for (var i = effects.length - 1; i >= 0; i--) {
		effects[i].t -= dt;
		if (effects[i].t <= 0) effects.splice(i, 1);
	}
	camX = Math.max(0, Math.min(MAPW - W, me.x - W * 0.42));
	if (msgT > 0) msgT -= dt;
}

/* ---------------- 绘制 ---------------- */
function roundRect(x, y, w, h, r) {
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + w, y, x + w, y + h, r);
	ctx.arcTo(x + w, y + h, x, y + h, r);
	ctx.arcTo(x, y + h, x, y, r);
	ctx.arcTo(x, y, x + w, y, r);
	ctx.closePath();
}

function drawHero(p, color, isMe) {
	var x = p.x - camX, y = p.y;
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(p.dir === -1 ? -1 : 1, 1);
	// 影子
	ctx.fillStyle = 'rgba(0,0,0,.28)';
	ctx.beginPath(); ctx.ellipse(0, 4, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
	// 腿
	ctx.fillStyle = '#2b3a55';
	roundRect(-11, -22, 9, 22, 3); ctx.fill();
	roundRect(3, -22, 9, 22, 3); ctx.fill();
	// 身体
	ctx.fillStyle = color;
	roundRect(-14, -52, 28, 32, 7); ctx.fill();
	// 披风
	ctx.fillStyle = 'rgba(0,0,0,.22)';
	ctx.beginPath(); ctx.moveTo(-14, -50); ctx.lineTo(-24, -18); ctx.lineTo(-8, -22); ctx.closePath(); ctx.fill();
	// 头
	ctx.fillStyle = '#ffd9a8';
	ctx.beginPath(); ctx.arc(0, -62, 12, 0, Math.PI * 2); ctx.fill();
	// 头盔
	ctx.fillStyle = '#9fb4d8';
	ctx.beginPath(); ctx.arc(0, -64, 12.5, Math.PI, 0); ctx.fill();
	ctx.fillRect(-12.5, -64, 25, 4);
	// 眼睛
	ctx.fillStyle = '#1a2233';
	ctx.fillRect(3, -64, 3, 4);
	// 武器
	if (p.weapon === 'bow') {
		ctx.strokeStyle = '#c99a5b'; ctx.lineWidth = 3;
		ctx.beginPath(); ctx.arc(16, -34, 12, -Math.PI / 2, Math.PI / 2); ctx.stroke();
	} else if (p.attackT > 0) {
		ctx.strokeStyle = 'rgba(255,240,160,.95)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
		ctx.beginPath(); ctx.arc(18, -34, 26, -Math.PI / 2.6, Math.PI / 2.6); ctx.stroke();
		ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2;
		ctx.beginPath(); ctx.arc(18, -34, 30, -Math.PI / 3, Math.PI / 3); ctx.stroke();
	} else {
		ctx.fillStyle = '#d8e4f5';
		roundRect(14, -52, 5, 34, 2); ctx.fill();
		ctx.fillStyle = '#9fb4d8';
		roundRect(11, -30, 11, 4, 2); ctx.fill();
	}
	ctx.restore();
	// 名字
	if (!isMe) {
		ctx.fillStyle = 'rgba(255,255,255,.85)';
		ctx.font = '11px sans-serif';
		ctx.textAlign = 'center';
		ctx.fillText(p.name || '', x, y - 82);
		ctx.textAlign = 'left';
	}
}

function drawMonster(m) {
	if (!m.alive) return;
	var x = m.x - camX, y = m.y;
	ctx.save();
	ctx.translate(x, y);
	ctx.fillStyle = 'rgba(0,0,0,.22)';
	ctx.beginPath(); ctx.ellipse(0, 4, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
	if (m.type === 'bat') {
		var flap = Math.sin(performance.now() / 120) * 8;
		ctx.fillStyle = '#7d5bd6';
		ctx.beginPath(); ctx.moveTo(-4, -26); ctx.lineTo(-34, -46 + flap); ctx.lineTo(-8, -14); ctx.fill();
		ctx.beginPath(); ctx.moveTo(4, -26); ctx.lineTo(34, -46 + flap); ctx.lineTo(8, -14); ctx.fill();
		ctx.fillStyle = '#9a7bff';
		ctx.beginPath(); ctx.arc(0, -28, 15, 0, Math.PI * 2); ctx.fill();
		ctx.fillStyle = '#1a1030';
		ctx.beginPath(); ctx.arc(-5, -30, 2.4, 0, Math.PI * 2); ctx.arc(5, -30, 2.4, 0, Math.PI * 2); ctx.fill();
	} else {
		ctx.fillStyle = '#5fbf68';
		ctx.beginPath(); ctx.ellipse(0, -18, 24, 20, 0, 0, Math.PI * 2); ctx.fill();
		ctx.fillStyle = '#4aa653';
		ctx.beginPath(); ctx.ellipse(-10, -8, 8, 5, 0, 0, Math.PI * 2); ctx.ellipse(10, -8, 8, 5, 0, 0, Math.PI * 2); ctx.fill();
		ctx.fillStyle = '#12351b';
		ctx.beginPath(); ctx.arc(-8, -24, 3, 0, Math.PI * 2); ctx.arc(8, -24, 3, 0, Math.PI * 2); ctx.fill();
	}
	// 血条
	var w = 44;
	ctx.fillStyle = 'rgba(0,0,0,.45)';
	ctx.fillRect(-w / 2, -56, w, 5);
	ctx.fillStyle = '#ff6b6b';
	ctx.fillRect(-w / 2, -56, w * Math.max(0, m.hp / m.max), 5);
	ctx.restore();
}

function drawBoss(b) {
	if (!b.alive) return;
	var x = b.x - camX, y = b.y;
	ctx.save();
	ctx.translate(x, y);
	ctx.fillStyle = 'rgba(0,0,0,.3)';
	ctx.beginPath(); ctx.ellipse(0, 4, 46, 12, 0, 0, Math.PI * 2); ctx.fill();
	ctx.fillStyle = '#b23b3b';
	roundRect(-38, -92, 76, 84, 14); ctx.fill();
	ctx.fillStyle = '#d04545';
	ctx.beginPath(); ctx.arc(0, -102, 24, 0, Math.PI * 2); ctx.fill();
	// 角
	ctx.fillStyle = '#7a1f1f';
	ctx.beginPath(); ctx.moveTo(-20, -112); ctx.lineTo(-34, -140); ctx.lineTo(-8, -120); ctx.fill();
	ctx.beginPath(); ctx.moveTo(20, -112); ctx.lineTo(34, -140); ctx.lineTo(8, -120); ctx.fill();
	// 眼
	ctx.fillStyle = '#ffe066';
	ctx.beginPath(); ctx.arc(-9, -104, 4.5, 0, Math.PI * 2); ctx.arc(9, -104, 4.5, 0, Math.PI * 2); ctx.fill();
	// 血条
	ctx.fillStyle = 'rgba(0,0,0,.5)';
	ctx.fillRect(-90, -160, 180, 8);
	ctx.fillStyle = '#ff4d4d';
	ctx.fillRect(-90, -160, 180 * Math.max(0, b.hp / b.max), 8);
	ctx.restore();
}

function drawWorld() {
	var g = ctx.createLinearGradient(0, 0, 0, H);
	g.addColorStop(0, '#16213e');
	g.addColorStop(1, '#0b1020');
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, W, H);

	// 远山
	ctx.fillStyle = '#1b2a4a';
	for (var i = 0; i < 8; i++) {
		var bx = i * 520 - (camX * 0.25) % 520;
		ctx.beginPath();
		ctx.moveTo(bx, H);
		ctx.lineTo(bx + 260, 260);
		ctx.lineTo(bx + 520, H);
		ctx.closePath();
		ctx.fill();
	}
	// 星星
	ctx.fillStyle = 'rgba(255,255,255,.5)';
	for (var s = 0; s < 40; s++) {
		var sx = (s * 137 + 40) % W, sy = (s * 83) % 220;
		ctx.fillRect(sx, sy, 1.6, 1.6);
	}
	// 地面
	ctx.fillStyle = '#24344f';
	ctx.fillRect(0, GROUND, W, H - GROUND);
	ctx.fillStyle = '#2f4568';
	ctx.fillRect(0, GROUND, W, 8);
	// 石块纹理
	ctx.fillStyle = 'rgba(255,255,255,.04)';
	for (var r = 0; r < 60; r++) {
		var rx = (r * 173) % MAPW - camX;
		if (rx < -40 || rx > W + 40) continue;
		ctx.fillRect(rx, GROUND + 22 + (r % 5) * 22, 26, 5);
	}
	// 终点旗帜
	var fx = MAPW - 140 - camX;
	if (fx > -60 && fx < W + 60) {
		ctx.fillStyle = '#666';
		ctx.fillRect(fx, GROUND - 130, 5, 130);
		ctx.fillStyle = '#ffcc00';
		ctx.beginPath(); ctx.moveTo(fx + 5, GROUND - 130); ctx.lineTo(fx + 62, GROUND - 112); ctx.lineTo(fx + 5, GROUND - 94); ctx.fill();
	}
}

function drawCoins() {
	if (!state) return;
	(state.coins || []).forEach(function (c) {
		var x = c.x - camX, y = c.y;
		var bob = Math.sin(performance.now() / 260 + c.x) * 3;
		ctx.fillStyle = '#ffd54f';
		ctx.beginPath(); ctx.ellipse(x, y - 26 + bob, 8, 10, 0, 0, Math.PI * 2); ctx.fill();
		ctx.fillStyle = '#b8860b';
		ctx.beginPath(); ctx.ellipse(x, y - 26 + bob, 3.5, 5, 0, 0, Math.PI * 2); ctx.fill();
	});
}

function drawHud() {
	if (!state) return;
	var arr = [];
	var keys2 = Object.keys(state.players || {});
	keys2.sort();
	keys2.forEach(function (id) {
		var p = state.players[id];
		var col = colorFor(id);
		var hp = Math.max(0, Math.min(100, p.hp || 0));
		arr.push('<span class="pl"><span class="dot" style="background:' + col + '"></span>' +
			'<span style="opacity:.9">' + (p.name || '勇者') + '</span>' +
			'<span class="bar"><i style="width:' + hp + '%;background:' + (hp > 40 ? '#3ddc84' : '#ff6b6b') + '"></i></span>' +
			'<span style="opacity:.65">' + (p.score || 0) + '分</span></span>');
	});
	hudEl.innerHTML = arr.join('');
	var phase = state.phase === 'win' ? '🏆 胜利！' : (state.phase === 'boss' ? '👹 魔王战' : '⚔ 清剿怪物');
	phaseEl.textContent = phase + (state.players ? (' · 在线 ' + Object.keys(state.players).length + ' 人') : '');
	if (state.msg && state.msg !== msgEl.textContent) {
		msgEl.textContent = state.msg;
		msgT = 4;
	}
	msgEl.style.opacity = msgT > 0 ? '.95' : '0';
}

function render() {
	drawWorld();
	if (state) {
		drawCoins();
		(state.monsters || []).forEach(drawMonster);
		if (state.boss) drawBoss(state.boss);
		var ids = Object.keys(state.players || {});
		ids.forEach(function (id) {
			var p = state.players[id];
			var isMe = (id === pid);
			var pp = isMe ? { x: me.x, y: me.y, dir: me.dir, weapon: me.weapon, attackT: me.attackT, name: nick }
				: { x: p.x, y: p.y, dir: p.dir || 1, weapon: p.weapon || 'sword', attackT: (p.atk ? 0.14 : 0), name: p.name };
			drawHero(pp, colorFor(id), isMe);
		});
	} else {
		drawHero(me, colorFor(pid), true);
	}
	drawHud();
	// 触控按钮
	if ('ontouchstart' in window) {
		ctx.globalAlpha = 0.22;
		ctx.fillStyle = '#fff';
		roundRect(20, H - 96, 60, 60, 14); ctx.fill();
		roundRect(92, H - 96, 60, 60, 14); ctx.fill();
		roundRect(W - 172, H - 96, 60, 60, 14); ctx.fill();
		roundRect(W - 100, H - 96, 60, 60, 14); ctx.fill();
		ctx.globalAlpha = 0.8;
		ctx.fillStyle = '#dbe9ff';
		ctx.font = '22px sans-serif'; ctx.textAlign = 'center';
		ctx.fillText('◀', 50, H - 58);
		ctx.fillText('▶', 122, H - 58);
		ctx.fillText('⤒', W - 142, H - 58);
		ctx.fillText('⚔', W - 70, H - 58);
		ctx.textAlign = 'left';
	}
}

function loop(t) {
	var dt = Math.min(0.05, (t - last) / 1000);
	last = t;
	if (joined) step(dt);
	render();
	requestAnimationFrame(loop);
}

/* ---------------- 大厅 ---------------- */
document.getElementById('join').addEventListener('click', function () {
	nick = (nickEl.value || '勇者').trim().slice(0, 10) || '勇者';
	room = (roomEl.value || 'N5000').trim().slice(0, 12) || 'N5000';
	joined = true;
	me.x = 120; me.y = GROUND; me.vy = 0; me.hp = 100; me.attackT = 0;
	lobby.style.display = 'none';
	setInterval(sendTick, 150);
	sendTick();
	toast('已加入房间 ' + room);
});
document.getElementById('reset').addEventListener('click', function () {
	nick = (nickEl.value || '勇者').trim().slice(0, 10) || '勇者';
	room = (roomEl.value || 'N5000').trim().slice(0, 12) || 'N5000';
	post({ room: room, pid: pid, action: 'reset' }).then(function () {
		joined = true;
		lobby.style.display = 'none';
		toast('新的一局开始了！');
	}).catch(function () { toast('重开失败，请重试'); });
});

// 自动去掉提示层，直接进游戏也可
setTimeout(function () {
	if (!joined) {
		// 保持大厅，等待用户点击
	}
}, 100);

requestAnimationFrame(loop);
})();
