'use strict';
'require view';

return view.extend({
	render: function() {
		var css = document.createElement('style');
		css.textContent = [
			'.np-apps-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px;margin-top:14px}',
			'.np-app-card{display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-radius:14px;text-decoration:none;color:inherit;',
			'border:1px solid rgba(120,200,255,.22);background:linear-gradient(180deg,rgba(255,255,255,.06),rgba(10,16,30,.35));',
			'transition:transform .12s ease,border-color .12s ease,box-shadow .12s ease}',
			'.np-app-card:hover{transform:translateY(-2px);border-color:rgba(255,120,120,.5);box-shadow:0 10px 26px rgba(0,0,0,.35)}',
			'.np-app-ico{font-size:26px;line-height:1;flex:0 0 auto}',
			'.np-app-card b{display:block;font-size:14.5px;margin-bottom:3px}',
			'.np-app-card span{display:block;font-size:11.5px;opacity:.55;line-height:1.55;word-break:break-all}',
			'.np-apps-note{margin-top:16px;font-size:12px;opacity:.55;line-height:1.8}'
		].join('\n');
		document.head.appendChild(css);

		var apps = [
			{ href: '/ariang/', ico: '⬇️', name: 'AriaNg', desc: 'aria2 下载管理（RPC :6800）' },
			{ href: 'http://' + location.hostname + ':8088/', ico: '📁', name: 'FileBrowser', desc: '文件管理器（:8088）' },
			{ href: 'http://' + location.hostname + ':5244/', ico: '☁️', name: 'AList', desc: '网盘聚合（:5244）' },
			{ href: 'http://' + location.hostname + ':8200/', ico: '🎬', name: 'MiniDLNA', desc: 'DLNA 媒体浏览（:8200）' },
			{ href: 'http://' + location.hostname + ':8080/', ico: '🐛', name: '蛊道 · 五域传承', desc: '1~3 人局域网合作游戏（:8080）' },
			{ href: '/f1-3d/', ico: '🏎️', name: '方程式 3D', desc: '3D 赛车 · 局域网联机' },
			{ href: '/vault.html', ico: '🔐', name: '密码本', desc: '本地 AES-256 加密（主密码解锁）' }
		];

		return E('div', {}, [
			E('h2', {}, ['更多应用']),
			E('p', { 'style': 'font-size:12.5px;opacity:.6;margin:2px 0 0' }, [
				'这些服务没有单独的 LuCI 菜单，但都在路由器上运行；点击卡片在新标签页打开。'
			]),
			E('div', { 'class': 'np-apps-grid' }, apps.map(function(a) {
				return E('a', { 'class': 'np-app-card', 'href': a.href, 'target': '_blank', 'rel': 'noreferrer' }, [
					E('div', { 'class': 'np-app-ico' }, [a.ico]),
					E('div', { 'style': 'min-width:0' }, [
						E('b', {}, [a.name]),
						E('span', {}, [a.desc])
					])
				]);
			})),
			E('div', { 'class': 'np-apps-note' }, [
				'游戏厅、收藏夹、Docker 已在侧边栏有入口，这里不重复列出。'
			])
		]);
	},
	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
