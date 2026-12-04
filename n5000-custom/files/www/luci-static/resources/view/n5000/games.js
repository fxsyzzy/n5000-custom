'use strict';
'require view';

return view.extend({
	render: function () {
		var css = document.createElement('style');
		css.textContent = [
			'.np-games-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:14px}',
			'@media(max-width:760px){.np-games-grid{grid-template-columns:1fr}}',
			'.np-game-card{position:relative;display:block;padding:20px;border-radius:14px;background:linear-gradient(180deg,#1a2544,#101828);border:1px solid rgba(120,200,255,.22);text-decoration:none;color:inherit;transition:transform .15s,border-color .15s,box-shadow .15s}',
			'.np-game-card:hover{transform:translateY(-3px);border-color:rgba(255,82,82,.55);box-shadow:0 12px 30px rgba(0,0,0,.4)}',
			'.np-game-card .ico{font-size:32px;line-height:1.1;margin-bottom:6px}',
			'.np-game-card h3{margin:0 0 6px;font-size:18px;color:inherit}',
			'.np-game-card p{margin:0;font-size:12.5px;line-height:1.7;opacity:.65;color:inherit}',
			'.np-game-card .tag{position:absolute;top:12px;right:12px;font-size:10px;padding:2px 8px;border-radius:999px;background:rgba(126,217,87,.16);color:#7ed957;border:1px solid rgba(126,217,87,.35)}',
			'.np-games-note{margin-top:18px;font-size:12px;opacity:.6;line-height:1.9}',
			'.np-games-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:4px}',
			'.np-games-head .sp{flex:1}'
		].join('\n');
		document.head.appendChild(css);

		var guCard = E('a', { 'class': 'np-game-card', 'href': 'http://' + location.hostname + ':8080/', 'target': '_blank', 'rel': 'noreferrer' }, [
			E('div', { 'class': 'tag' }, ['3 人局域网 · 联机']),
			E('div', { 'class': 'ico' }, ['🐛']),
			E('h3', {}, ['蛊道 · 五域远征']),
			E('p', {}, ['蛊道 1.3《五域传承》：1~8 人局域网合作闯关，十关挑战、月蝶蛊伴生、五域探索与蛊虫炼化；服务端权威同步 + SQLite 存档，浏览器直接玩。'])
		]);
		var card = E('a', { 'class': 'np-game-card', 'href': '/f1-3d/', 'target': '_blank', 'rel': 'noreferrer' }, [
			E('div', { 'class': 'tag' }, ['局域网联机 · 3D']),
			E('div', { 'class': 'ico' }, ['🏎️']),
			E('h3', {}, ['方程式 3D']),
			E('p', {}, ['原创 Three.js 3D 方程式赛车：3D 赛道/赛车/场景，追车与驾驶舱视角，最多 6 人局域网同场，3 圈定胜负。'])
		]);

		return E('div', {}, [
			E('div', { 'class': 'np-games-head' }, [
				E('h2', {}, ['🕹 游戏厅']),
				E('span', { 'class': 'sp' }),
				E('a', { 'class': 'btn cbi-button cbi-button-apply', 'href': '/games/', 'target': '_blank', 'rel': 'noreferrer' }, ['打开完整游戏厅页面 →'])
			]),
			E('p', {}, ['游戏运行在 N5000 本机上，同一个 WiFi 下的电脑打开即可游玩。']),
			E('div', { 'class': 'np-games-grid' }, [guCard, card]),
			E('div', { 'class': 'np-games-note' }, [
				'联机专用 WiFi：', E('b', {}, ['DeepWrt-Play']), ' / 密码 ', E('b', {}, ['12345678']), '（隔离主网，可访问本机游戏服务）；主 WiFi：DeepWrt / 87654321。',
				E('br'), '3D 游戏需要支持 WebGL 的浏览器（Chrome / Edge / Firefox）；联机时大家房间号填一样（默认 F1）。'
			])
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
