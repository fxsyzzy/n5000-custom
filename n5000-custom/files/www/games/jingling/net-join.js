/* 精灵勇者物语 · 联机加入端：接收主控画面 + 回传按键 */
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
	toastEl.textContent = t;
	toastEl.style.display = 'block';
	clearTimeout(toast._t);
	toast._t = setTimeout(function () { toastEl.style.display = 'none'; }, 2400);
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

function sendKey(code, down) {
	if (!dc || dc.readyState !== 'open') return;
	try { dc.send(JSON.stringify({ code: code, t: down ? 'down' : 'up' })); } catch (e) { }
}

var KEYS = { ArrowLeft: 1, ArrowRight: 1, ArrowUp: 1, Digit1: 1, Digit2: 1, Digit3: 1, Digit0: 1 };
window.addEventListener('keydown', function (e) {
	if (!KEYS[e.code]) return;
	e.preventDefault();
	sendKey(e.code, true);
});
window.addEventListener('keyup', function (e) {
	if (!KEYS[e.code]) return;
	e.preventDefault();
	sendKey(e.code, false);
});

Array.prototype.forEach.call(document.querySelectorAll('#ctrl button'), function (b) {
	var code = b.getAttribute('data-k');
	b.addEventListener('pointerdown', function (e) { e.preventDefault(); sendKey(code, true); });
	b.addEventListener('pointerup', function (e) { e.preventDefault(); sendKey(code, false); });
	b.addEventListener('pointercancel', function () { sendKey(code, false); });
	b.addEventListener('pointerleave', function () { sendKey(code, false); });
});

function connect() {
	ROOM = (roomEl.value || '').replace(/[^0-9]/g, '').slice(0, 6);
	if (!ROOM) { toast('请输入主控端显示的联机码'); return; }
	joinBtn.disabled = true;
	joinBtn.textContent = '连接中…';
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
		setStat('已连接 · 可控制玩家2');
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
roomEl.addEventListener('keydown', function (e) {
	if (e.code === 'Enter') connect();
});
})();
