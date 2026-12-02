/* 精灵勇者物语 · 局域网联机主控端
 * 原理：主控设备运行游戏，把 canvas 画面通过 WebRTC 传给加入端；
 *       加入端的按键通过 DataChannel 回传，本页用合成键盘事件注入游戏。
 * 需要：主控端与加入端在同一 WiFi，浏览器支持 WebRTC（Chrome/Edge/Safari 均可）
 */
(function () {
'use strict';
var ROOM = '';
var pc = null, dc = null, stream = null, polling = null;
var lastGuestIce = 0, connected = false;

function el(tag, style, text) {
	var e = document.createElement(tag);
	if (style) e.style.cssText = style;
	if (text) e.textContent = text;
	return e;
}

var panel = el('div', 'position:fixed;top:12px;right:12px;z-index:99999;background:rgba(10,16,30,.92);' +
	'color:#e8f2ff;font:12px/1.6 -apple-system,Segoe UI,sans-serif;padding:12px 14px;border-radius:12px;' +
	'border:1px solid rgba(120,200,255,.3);max-width:240px;box-shadow:0 8px 30px rgba(0,0,0,.5)');
var title = el('div', '', '🎮 联机 · 主控端');
title.style.fontWeight = '700'; title.style.marginBottom = '6px';
var status = el('div', '', '状态：未开启');
status.style.opacity = '.8';
var codeLine = el('div', '', '');
codeLine.style.margin = '6px 0';
var startBtn = el('button', '', '开启联机');
startBtn.style.cssText = 'width:100%;padding:7px;border-radius:8px;border:0;cursor:pointer;' +
	'background:linear-gradient(180deg,#4da3ff,#2f7fe0);color:#fff;font-weight:700;margin-top:4px';
var tip = el('div', '', '开启后把「联机码」告诉另一台设备，\n对方打开加入端输入即可。');
tip.style.cssText = 'opacity:.5;margin-top:8px;font-size:11px;white-space:pre-line';
panel.appendChild(title); panel.appendChild(status); panel.appendChild(codeLine);
panel.appendChild(startBtn); panel.appendChild(tip);
var joinLink = el('a', 'display:block;margin-top:8px;color:#8fc7ff;font-size:11.5px;text-decoration:none', '我是加入端 →');
joinLink.href = 'net-join.html';
panel.appendChild(joinLink);
document.body.appendChild(panel);

function setStatus(t) { status.textContent = '状态：' + t; }

function postSignal(obj) {
	return fetch('/cgi-bin/n5000-signal', {
		method: 'POST', cache: 'no-store',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(obj)
	}).then(function (r) { return r.json(); });
}

function findCanvas() {
	return document.querySelector('canvas');
}

function injectKey(code, down) {
	try {
		var ev = new KeyboardEvent(down ? 'keydown' : 'keyup', {
			code: code, key: code, bubbles: true, cancelable: true, view: window
		});
		window.dispatchEvent(ev);
		document.dispatchEvent(ev);
	} catch (e) { }
}

function start() {
	ROOM = String(1000 + Math.floor(Math.random() * 9000));
	codeLine.innerHTML = '联机码：<b style="font-size:20px;letter-spacing:2px">' + ROOM + '</b>';
	startBtn.disabled = true; startBtn.style.opacity = '.5';
	setStatus('等待另一台设备加入…');

	var canvas = findCanvas();
	if (!canvas) {
		// 游戏可能还没初始化，等待后重试
		setTimeout(start, 800);
		return;
	}
	stream = canvas.captureStream(30);

	pc = new RTCPeerConnection({ iceServers: [] });
	pc.onicecandidate = function (e) {
		if (e.candidate) postSignal({ room: ROOM, role: 'host', action: 'post', ice: [JSON.stringify(e.candidate)] });
	};
	pc.ondatachannel = function (e) {
		dc = e.channel;
		dc.onmessage = function (m) {
			try {
				var d = JSON.parse(m.data);
				if (d && d.code) injectKey(d.code, d.t === 'down');
			} catch (err) { }
		};
		dc.onopen = function () {
			connected = true;
			setStatus('已连接 · 玩家2可操作');
		};
		dc.onclose = function () {
			connected = false;
			setStatus('连接已断开，可重新开启');
			startBtn.disabled = false; startBtn.style.opacity = '1';
			startBtn.textContent = '重新开启联机';
		};
	};
	stream.getTracks().forEach(function (t) { pc.addTrack(t, stream); });

	pc.createOffer().then(function (offer) {
		return pc.setLocalDescription(offer);
	}).then(function () {
		return postSignal({ room: ROOM, role: 'host', action: 'post', offer: pc.localDescription.sdp });
	}).then(function () {
		polling = setInterval(poll, 700);
	}).catch(function (e) {
		setStatus('创建连接失败：' + e.message);
	});
}

var lastAnswer = '';
function poll() {
	if (!ROOM) return;
	postSignal({ room: ROOM, role: 'host', action: 'get' }).then(function (res) {
		if (!res || !res.ok) return;
		var g = res.guest || {};
		if (g.answer && g.answer !== lastAnswer && pc && pc.signalingState === 'have-local-offer') {
			lastAnswer = g.answer;
			pc.setRemoteDescription({ type: 'answer', sdp: g.answer }).catch(function () { });
		}
		if (g.ice) {
			for (var i = lastGuestIce; i < g.ice.length; i++) {
				try {
					pc.addIceCandidate(JSON.parse(g.ice[i])).catch(function () { });
				} catch (e) { }
			}
			lastGuestIce = g.ice.length;
		}
		if (g.bye === 1) { try { pc.close(); } catch (e) { } }
	}).catch(function () { });
}

startBtn.addEventListener('click', function () {
	startBtn.textContent = '开启中…';
	try { if (pc) pc.close(); } catch (e) { }
	start();
	startBtn.textContent = '联机已开启';
});

// 页面关闭时通知对方
window.addEventListener('beforeunload', function () {
	if (ROOM) postSignal({ room: ROOM, role: 'host', action: 'post', bye: 1 });
});
})();
