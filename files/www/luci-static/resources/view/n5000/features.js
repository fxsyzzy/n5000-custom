'use strict';
'require n5000-api as api';
'require view';
'require ui';

var FCSS = [
	'.fm-wrap{padding:4px 0 20px}',
	'.fm-card{display:flex;align-items:center;gap:14px;padding:14px 18px;margin-bottom:10px;border-radius:14px;border:1px solid rgba(120,150,200,.25);background:rgba(255,255,255,.55)}',
	'html[data-argon-mode="dark"] .fm-card{background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.12)}',
	'.fm-card .ico{font-size:24px;width:34px;text-align:center}',
	'.fm-card .txt{flex:1;min-width:180px}',
	'.fm-card .txt b{font-size:14px;display:block}',
	'.fm-card .txt span{font-size:12px;opacity:.62}',
	'.fm-tag{font-size:11px;padding:2px 8px;border-radius:999px;border:1px solid currentColor;opacity:.75}',
	'.fm-tag.on{color:#15803d}',
	'.fm-tag.off{color:#b45309}',
	'.fm-btn{font:inherit;font-size:12.5px;padding:6px 16px;border-radius:999px;cursor:pointer;border:1px solid rgba(120,150,200,.45);background:rgba(255,255,255,.7);color:inherit}',
	'.fm-btn:hover{background:rgba(59,130,246,.15)}',
	'html[data-argon-mode="dark"] .fm-btn{background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.2)}',
	'.fm-hint{padding:12px 16px;border-radius:12px;background:rgba(59,130,246,.08);border:1px solid rgba(59,130,246,.2);font-size:12.5px;line-height:1.7;margin-bottom:14px}'
];

var ICONS = { favorites: '⭐', gameaccel: '🎮', safebrowse: '🛡', speedtest: '⚡' };

return view.extend({
	load: function() {
		return api.fetch('/cgi-bin/features?action=list', { cache: 'no-store' })
			.then(function(r) { return r.json(); })
			.catch(function() { return { code: -1, features: [] }; });
	},

	render: function(data) {
		var self = this;
		var items = (data && data.features) || [];

		var cards = items.map(function(it, idx) {
			return E('div', { 'class': 'fm-card', 'data-name': it.name }, [
				E('span', { 'class': 'ico' }, [ICONS[it.name] || '📦']),
				E('div', { 'class': 'txt' }, [
					E('b', {}, [it.label]),
					E('span', {}, [it.desc || ''])
				]),
				E('span', { 'class': 'fm-tag ' + (it.enabled ? 'on' : 'off'), 'id': 'fm-tag-' + idx }, [it.enabled ? '已启用' : '已关闭']),
				E('button', {
					'class': 'fm-btn', 'type': 'button', 'id': 'fm-btn-' + idx, 'data-idx': idx,
					click: function() { self.toggle(items, idx); }
				}, [it.enabled ? '关闭' : '启用'])
			]);
		});

		var wrap = E('div', { 'class': 'fm-wrap' }, [
			E('style', {}, [FCSS.join('\n')]),
			E('div', { 'class': 'fm-hint' }, [
				'关闭的功能会从侧边栏隐藏，且不再占用资源；需要时在这里一键开启（页面刷新后生效）。'
			])
		].concat(cards));

		return wrap;
	},

	toggle: function(items, idx) {
		var it = items[idx];
		var want = !it.enabled;
		var btn = document.getElementById('fm-btn-' + idx);
		if (btn) { btn.disabled = true; btn.textContent = '处理中…'; }
		api.fetch('/cgi-bin/features?action=set', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ name: it.name, enabled: want })
		}).then(function(r) { return r.json(); }).then(function(j) {
			if (!j || j.code !== 0) throw new Error((j && j.error) || '操作失败');
			window.location.reload();
		}).catch(function(e) {
			if (btn) { btn.disabled = false; btn.textContent = want ? '启用' : '关闭'; }
			window.alert('操作失败：' + (e.message || e));
		});
	},

	handleSave: null,
	handleSaveApply: null,
	handleReset: null
});
