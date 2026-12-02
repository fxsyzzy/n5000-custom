(function () {
'use strict';
var cv = document.getElementById('cv'), ctx = cv.getContext('2d');
var W = 640, H = 640, N = 15;
var M = 32; // 边距
var CELL = (W - M * 2) / (N - 1);

var lobby = document.getElementById('lobby');
var nickEl = document.getElementById('nick');
var roomEl = document.getElementById('room');
var barEl = document.getElementById('bar');
var msgEl = document.getElementById('msg');
var toastEl = document.getElementById('toast');

var pid = 'g' + Math.random().toString(36).slice(2, 10);
var nick = '玩家', room = 'N5000';
var joined = false, busy = false, state = null, myColor = 0;

function toast(t) {
	toastEl.textContent = t;
	toastEl.style.display = 'block';
	clearTimeout(toast._t);
	toast._t = setTimeout(function () { toastEl.style.display = 'none'; }, 2200);
}

function post(obj) {
	return fetch('/cgi-bin/n5000-gomoku', {
		method: 'POST', cache: 'no-store',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(obj)
	}).then(function (r) { return r.json(); });
}

function poll() {
	if (!joined || busy) return;
	busy = true;
	post({ room: room, pid: pid, name: nick, action: 'tick' }).then(function (res) {
		busy = false;
		if (!res || !res.ok) { if (res && res.error) toast(res.error); return; }
		state = res.state;
		var p = state.players && state.players[pid];
		myColor = p ? p.color : 0;
		render();
	}).catch(function () { busy = false; });
}

function stoneXY(x, y) { return { px: M + x * CELL, py: M + y * CELL }; }

function drawBoard() {
	// 木纹底色
	var g = ctx.createLinearGradient(0, 0, W, H);
	g.addColorStop(0, '#e8b96a');
	g.addColorStop(0.5, '#d9a552');
	g.addColorStop(1, '#cf9643');
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, W, H);
	// 木纹
	ctx.strokeStyle = 'rgba(120,70,20,.10)';
	ctx.lineWidth = 1;
	for (var i = 0; i < 22; i++) {
		ctx.beginPath();
		ctx.moveTo(0, 18 + i * 30);
		ctx.bezierCurveTo(W * 0.3, 8 + i * 30, W * 0.7, 28 + i * 30, W, 18 + i * 30);
		ctx.stroke();
	}
	// 网格
	ctx.strokeStyle = 'rgba(60,35,10,.85)';
	ctx.lineWidth = 1.2;
	for (var k = 0; k < N; k++) {
		var p = M + k * CELL;
		ctx.beginPath(); ctx.moveTo(M, p); ctx.lineTo(W - M, p); ctx.stroke();
		ctx.beginPath(); ctx.moveTo(p, M); ctx.lineTo(p, H - M); ctx.stroke();
	}
	// 星位
	var stars = [[3, 3], [11, 3], [3, 11], [11, 11], [7, 7]];
	ctx.fillStyle = 'rgba(60,35,10,.9)';
	stars.forEach(function (s) {
		var q = stoneXY(s[0], s[1]);
		ctx.beginPath(); ctx.arc(q.px, q.py, 3.2, 0, Math.PI * 2); ctx.fill();
	});
}

function drawStone(x, y, c, ghost) {
	var q = stoneXY(x, y);
	var r = CELL * 0.43;
	ctx.save();
	ctx.shadowColor = 'rgba(0,0,0,.35)';
	ctx.shadowBlur = 6;
	ctx.shadowOffsetY = 3;
	var g = ctx.createRadialGradient(q.px - r * 0.35, q.py - r * 0.35, r * 0.15, q.px, q.py, r);
	if (c === 1) {
		g.addColorStop(0, '#5a5a5a'); g.addColorStop(0.5, '#1c1c1c'); g.addColorStop(1, '#000');
	} else {
		g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#eeeeee'); g.addColorStop(1, '#c9c9c9');
	}
	ctx.fillStyle = ghost ? 'rgba(0,0,0,.18)' : g;
	ctx.beginPath(); ctx.arc(q.px, q.py, r, 0, Math.PI * 2); ctx.fill();
	ctx.restore();
	if (!ghost && c === 2) {
		ctx.strokeStyle = 'rgba(120,120,120,.6)';
		ctx.lineWidth = 1;
		ctx.beginPath(); ctx.arc(q.px, q.py, r, 0, Math.PI * 2); ctx.stroke();
	}
}

function render() {
	drawBoard();
	if (state) {
		for (var i = 0; i < 225; i++) {
			var c = state.cells[i];
			if (c) drawStone(i % 15, Math.floor(i / 15), c, false);
		}
		// 最后一手标记
		if (state.last && state.last.x >= 0) {
			var q = stoneXY(state.last.x, state.last.y);
			ctx.strokeStyle = '#ff5252';
			ctx.lineWidth = 2;
			ctx.beginPath(); ctx.arc(q.px, q.py, CELL * 0.16, 0, Math.PI * 2); ctx.stroke();
		}
		// 胜利连线
		if (state.phase === 'win' && state.win && state.win.line && state.win.line.length) {
			var a = state.win.line[0], b = state.win.line[state.win.line.length - 1];
			var pa = stoneXY(a % 15, Math.floor(a / 15));
			var pb = stoneXY(b % 15, Math.floor(b / 15));
			ctx.strokeStyle = 'rgba(255,82,82,.85)';
			ctx.lineWidth = 5;
			ctx.beginPath(); ctx.moveTo(pa.px, pa.py); ctx.lineTo(pb.px, pb.py); ctx.stroke();
		}
	}
	// 悬停预落子
	if (hover && state && myColor !== 0 && state.turn === myColor && state.phase === 'playing' && !state.cells[hover.y * 15 + hover.x]) {
		drawStone(hover.x, hover.y, myColor, true);
	}
	drawBar();
}

function drawBar() {
	if (!state) return;
	var html = '';
	var ids = Object.keys(state.players || {});
	ids.forEach(function (id) {
		var p = state.players[id];
		if (p.color === 0) return;
		var active = (state.phase === 'playing' && state.turn === p.color);
		html += '<span class="pl' + (active ? ' acton' : '') + '">' +
			'<span class="dot ' + (p.color === 1 ? 'b' : 'w') + '"></span>' +
			(p.name || '玩家') + (p.color === 1 ? '（黑）' : '（白）') +
			(active ? ' ←' : '') + '</span>';
	});
	var spectators = ids.filter(function (id) { return state.players[id].color === 0; }).length;
	if (spectators > 0) html += '<span class="pl">👀 观战 ' + spectators + '</span>';
	html += '<button id="btn-reset">重开一局</button>';
	html += '<a href="/games/">← 游戏厅</a>';
	barEl.innerHTML = html;
	var rb = document.getElementById('btn-reset');
	if (rb) rb.addEventListener('click', function () { doReset(); });
	// 状态提示
	var txt = state.msg || '';
	if (state.phase === 'playing') {
		txt += myColor === 0 ? '（你在观战）' : (state.turn === myColor ? '（轮到你了）' : '（等待对手）');
	}
	msgEl.textContent = txt;
}

function doReset() {
	post({ room: room, pid: pid, name: nick, action: 'reset' }).then(function (res) {
		if (res && res.ok) { state = res.state; render(); toast('新的一局开始'); }
	});
}

function toCell(ev) {
	var r = cv.getBoundingClientRect();
	var cx = (ev.clientX - r.left) * (W / r.width);
	var cy = (ev.clientY - r.top) * (H / r.height);
	var x = Math.round((cx - M) / CELL), y = Math.round((cy - M) / CELL);
	if (x < 0 || x > 14 || y < 0 || y > 14) return null;
	// 距离判定
	var q = stoneXY(x, y);
	if (Math.hypot(cx - q.px, cy - q.py) > CELL * 0.55) return null;
	return { x: x, y: y };
}

var hover = null;
cv.addEventListener('mousemove', function (ev) { hover = toCell(ev); render(); });
cv.addEventListener('mouseleave', function () { hover = null; render(); });
cv.addEventListener('click', function (ev) {
	var c = toCell(ev);
	if (!c || !joined || !state) return;
	if (myColor === 0) { toast('你是观战者，不能落子'); return; }
	if (state.phase !== 'playing') { toast('对局未开始或已结束'); return; }
	if (state.turn !== myColor) { toast('还没轮到你'); return; }
	post({ room: room, pid: pid, name: nick, action: 'place', x: c.x, y: c.y }).then(function (res) {
		if (res && res.ok) { state = res.state; render(); }
		else if (res && res.error) toast(res.error);
	});
});

document.getElementById('join').addEventListener('click', function () {
	nick = (nickEl.value || '玩家').trim().slice(0, 10) || '玩家';
	room = (roomEl.value || 'N5000').trim().slice(0, 12) || 'N5000';
	joined = true;
	lobby.style.display = 'none';
	post({ room: room, pid: pid, name: nick, action: 'tick' }).then(function (res) {
		if (res && res.ok) { state = res.state; render(); }
	});
	setInterval(poll, 300);
	toast('已进入房间 ' + room);
});

render();
})();
