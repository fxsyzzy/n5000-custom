/* 精灵勇者物语 · 联机加入端：接收主控画面 + 回传逻辑按键 */
(function () {
'use strict';
var video = document.getElementById('video');
var roomEl = document.getElementById('room');
var joinBtn = document.getElementById('join');
var lobby = document.getElementById('lobby');
var stat = document.getElementById('stat');
var statusLine = document.getElementById('status');
var toastEl = document.getElementById('toast');
var ROOM = '';
var pc = null, dc = null, polling = null, answered = false, lastHostIce = 0;

function toast(t) {
	toastEl.textContent = t; toastEl.style.display = 'block';
	clearTimeout(toast._t); toast._t = setTimeout(function () { toastEl.style.display = 'none'; }, 2400);
}
function setStat(t) { stat.textContent = t; }
function setStatus(t) { statusLine.textContent = t || ''; }

function post(obj) {
	return fetch('/cgi-bin/n5000-signal', {
		method: 'POST', cache: 'no-store',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(obj)
	}).then(function (r) { return r.json(); });
}

function sendAction(a, down) {
	if (!dc || dc.readyState !== 'open') return;
	try { dc.send(JSON.stringify({ a: a, t: down ? 'down' : 'up' })); } catch (e) { }
}

var KEYMAP = {
	ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'jump', Space: 'jump',
	Digit1: 'attack', Numpad1: 'attack', Digit2: 'skill1', Numpad2: 'skill1',
	Digit3: 'skill2', Numpad3: 'skill2', Digit0: 'inter', Numpad0: 'inter'
};
window.addEventListener('keydown', function (e) {
	var a = KEYMAP[e.code];
	if (!a) return;
	e.preventDefault();
	sendAction(a, true);
});
window.addEventListener('keyup', function (e) {
	var a = KEYMAP[e.code];
	if (!a) return;
	e.preventDefault();
	sendAction(a, false);
});

Array.prototype.forEach.call(document.querySelectorAll('#ctrl button'), function (b) {
	var a = b.getAttribute('data-a');
	b.addEventListener('pointerdown', function (e) { e.preventDefault(); sendAction(a, true); });
	b.addEventListener('pointerup', function (e) { e.preventDefault(); sendAction(a, false); });
	b.addEventListener('pointercancel', function () { sendAction(a, false); });
	b.addEventListener('pointerleave', function () { sendAction(a, false); });
});

function connect() {
	ROOM = (roomEl.value || '').trim().replace(/[^0-9\-]/g, '').slice(0, 8);
	if (!ROOM) { toast('请输入主控端给你的联机码'); return; }
	if (ROOM.indexOf('-') < 0) {
		// 兼容旧版/只显示 4 位码的主控端：默认作为 2 号玩家
		ROOM = ROOM + '-2';
		toast('已按 2 号玩家加入（' + ROOM + '）');
	}
	joinBtn.disabled = true; joinBtn.textContent = '连接中…';
	setStatus('正在寻找主控端…');

	pc = new RTCPeerConnection({ iceServers: [] });
	pc.ontrack = function (e) {
		video.srcObject = e.streams[0];
		video.play().catch(function () { });
		setStatus('画面已连接');
	};
	pc.onicecandidate = function (e) {
		if (e.candidate) post({ room: ROOM, role: 'guest', action: 'post', ice: [JSON.stringify(e.candidate)] });
	};
	dc = pc.createDataChannel('keys');
	dc.onopen = function () {
		lobby.style.display = 'none';
		setStat('已连接 · 可操作你的角色');
		setStatus('');
	};
	dc.onclose = function () {
		setStat('连接已断开');
		setStatus('连接已断开，请让主控端重新开启联机');
	};

	polling = setInterval(poll, 700);
	poll();
}

function poll() {
	if (!ROOM) return;
	post({ room: ROOM, role: 'guest', action: 'get' }).then(function (res) {
		if (!res || !res.ok) return;
		var h = res.host || {};
		if (h.bye === 1) {
			setStatus('主控端已关闭联机');
			if (pc) { try { pc.close(); } catch (e) { } }
			clearInterval(polling);
			return;
		}
		if (h.offer && !answered) {
			answered = true;
			pc.setRemoteDescription({ type: 'offer', sdp: h.offer }).then(function () {
				return pc.createAnswer();
			}).then(function (ans) {
				return pc.setLocalDescription(ans);
			}).then(function () {
				return post({ room: ROOM, role: 'guest', action: 'post', answer: pc.localDescription.sdp });
			}).then(function () {
				setStatus('已应答，等待画面…');
			}).catch(function (e) {
				setStatus('协商失败：' + e.message);
				answered = false;
			});
		}
		if (h.ice && pc) {
			for (var i = lastHostIce; i < h.ice.length; i++) {
				try { pc.addIceCandidate(JSON.parse(h.ice[i])).catch(function () { }); } catch (e) { }
			}
			lastHostIce = h.ice.length;
		}
	}).catch(function () { });
}

joinBtn.addEventListener('click', connect);

// 支持主控端复制过来的「直接加入链接」：net-join.html?room=1234-3
try {
	var qp = new URLSearchParams(location.search).get('room');
	if (qp) {
		roomEl.value = qp;
		setTimeout(function () { connect(); }, 400);
	}
} catch (e) { }
roomEl.addEventListener('keydown', function (e) { if (e.code === 'Enter') connect(); });
})();
