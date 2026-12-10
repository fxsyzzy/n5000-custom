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

		var apps = [];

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
				'收藏夹、Docker 已在侧边栏有入口，这里不重复列出。'
			])
		]);
	},
	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
