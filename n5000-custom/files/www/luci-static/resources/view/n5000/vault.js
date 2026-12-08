'use strict';
'require view';

/* 密码本入口：不再用 iframe（部分浏览器会拦截/白屏），改为直接跳转独立页面 */
return view.extend({
	render: function() {
		var light = document.documentElement.getAttribute('data-argon-mode') === 'light';
		var url = '/vault.html?theme=' + (light ? 'light' : 'dark') + '&v=20261208';

		var css = document.createElement('style');
		css.textContent = [
			'.nv-card{display:flex;gap:16px;align-items:center;padding:20px;border-radius:20px;margin:16px 0 12px;',
			'border:1px solid rgba(255,255,255,.25);background:linear-gradient(150deg,rgba(255,255,255,.18),rgba(255,255,255,.06));',
			'backdrop-filter:blur(18px) saturate(160%);-webkit-backdrop-filter:blur(18px) saturate(160%)}',
			'.nv-card .nv-ico{font-size:38px;line-height:1}',
			'.nv-card .nv-main{flex:1;min-width:0}',
			'.nv-card .nv-main b{display:block;font-size:16px;margin-bottom:4px}',
			'.nv-card .nv-main span{display:block;font-size:12px;opacity:.6;line-height:1.6}',
			'.nv-link{font-size:12px;opacity:.6;word-break:break-all}'
		].join('\n');
		document.head.appendChild(css);

		return E('div', {}, [
			E('h2', {}, ['密码本']),
			E('p', { 'style': 'font-size:12.5px;opacity:.65;margin:2px 0 0' }, [
				'本地 AES-256 加密，主密码保护；此页面不在菜单中显示，只有知道地址才能访问。'
			]),
			E('div', { 'class': 'nv-card' }, [
				E('div', { 'class': 'nv-ico' }, ['🔐']),
				E('div', { 'class': 'nv-main' }, [
					E('b', {}, ['N5000 密码本']),
					E('span', {}, ['已录入 NAS 服务、邮箱等账号密码；解锁后可查看、复制、新增。'])
				]),
				E('a', { 'class': 'btn cbi-button cbi-button-apply', 'href': url, 'target': '_blank', 'rel': 'noreferrer' }, ['打开密码本 ↗'])
			]),
			E('div', { 'class': 'nv-link' }, [
				'如果按钮没有反应，直接访问：',
				E('a', { 'href': url, 'target': '_blank', 'rel': 'noreferrer' }, [url])
			])
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
