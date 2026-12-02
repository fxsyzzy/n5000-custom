'use strict';
'require view';

return view.extend({
	render: function () {
		var css = document.createElement('style');
		css.textContent = [
			'.np-games-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:14px}',
			'@media(max-width:760px){.np-games-grid{grid-template-columns:1fr}}',
			'.np-game-card{position:relative;display:block;padding:18px 20px;border-radius:14px;background:linear-gradient(180deg,#1a2544,#101828);border:1px solid rgba(120,200,255,.22);text-decoration:none;color:inherit;transition:transform .15s,border-color .15s,box-shadow .15s}',
			'.np-game-card:hover{transform:translateY(-3px);border-color:rgba(255,82,82,.55);box-shadow:0 12px 30px rgba(0,0,0,.4)}',
			'.np-game-card .ico{font-size:30px;line-height:1.1;margin-bottom:6px}',
			'.np-game-card h3{margin:0 0 6px;font-size:17px;color:inherit}',
			'.np-game-card p{margin:0;font-size:12px;line-height:1.7;opacity:.65;color:inherit}',
			'.np-game-card .tag{position:absolute;top:12px;right:12px;font-size:10px;padding:2px 8px;border-radius:999px;background:rgba(126,217,87,.16);color:#7ed957;border:1px solid rgba(126,217,87,.35)}',
			'.np-game-card .tag.blue{background:rgba(77,163,255,.16);color:#7cc4ff;border-color:rgba(77,163,255,.4)}',
			'.np-game-card .tag.gray{background:rgba(255,255,255,.08);color:#cfe6ff;border-color:rgba(255,255,255,.2)}',
			'.np-games-note{margin-top:18px;font-size:12px;opacity:.6;line-height:1.9}',
			'.np-games-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:4px}',
			'.np-games-head .sp{flex:1}'
		].join('\n');
		document.head.appendChild(css);

		var games = [
			{ href: '/f1-3d/', ico: '🏎️', title: '方程式 3D', tag: '局域网联机 · 3D', cls: '',
			  desc: '原创 Three.js 3D 方程式赛车：3D 赛道/赛车/场景，追车与驾驶舱视角，最多 6 人局域网同场，3 圈定胜负。' },
			{ href: '/f1/', ico: '🏁', title: '方程式 2D（俯视）', tag: '局域网联机 · 轻量', cls: 'blue',
			  desc: '轻量俯视版方程式赛车：同房间多人联机，适合配置较低的设备，打开即玩。' },
			{ href: '/f1pro/', ico: '🔥', title: '方程式赛车 · 真实版', tag: '在线 · 需外网', cls: 'gray',
			  desc: '嵌入的在线 3D 方程式游戏（单机，需要设备能访问外网），画质参考。' }
		];

		var grid = E('div', { 'class': 'np-games-grid' }, games.map(function (g) {
			return E('a', { 'class': 'np-game-card', 'href': g.href, 'target': '_blank', 'rel': 'noreferrer' }, [
				E('div', { 'class': 'tag ' + g.cls }, [g.tag]),
				E('div', { 'class': 'ico' }, [g.ico]),
				E('h3', {}, [g.title]),
				E('p', {}, [g.desc])
			]);
		}));

		return E('div', {}, [
			E('div', { 'class': 'np-games-head' }, [
				E('h2', {}, ['🕹 游戏厅']),
				E('span', { 'class': 'sp' }),
				E('a', { 'class': 'btn cbi-button cbi-button-apply', 'href': '/games/', 'target': '_blank', 'rel': 'noreferrer' }, ['打开完整游戏厅页面 →'])
			]),
			E('p', {}, ['游戏都运行在 N5000 本机上，同一个 WiFi 下的电脑/手机打开即可游玩。']),
			grid,
			E('div', { 'class': 'np-games-note' }, [
				'3D 游戏需要支持 WebGL 的浏览器（Chrome / Edge / Firefox）；',
				E('br'), '联机时大家房间号填一样（默认 F1）。'
			])
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
