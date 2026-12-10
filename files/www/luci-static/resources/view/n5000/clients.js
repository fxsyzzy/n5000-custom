'use strict';
'require n5000-api as api';
'require view';

return view.extend({
	data: null,
	filter: '',

	load: function() {
		return this.fetchList();
	},

	fetchList: function() {
		var self = this;
		return api.fetch('/cgi-bin/n5000-clients?action=list', { cache: 'no-store' })
			.then(function(r) { return r.json(); })
			.then(function(j) { self.data = j; return j; })
			.catch(function() { self.data = { code: -1, count: 0, clients: [] }; });
	},

	render: function() {
		var self = this;
		var css = document.createElement('style');
		css.textContent = [
			'.n5c-tools{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:14px 0 12px}',
			'.n5c-tools input{flex:1;min-width:180px;max-width:320px;padding:8px 12px;border-radius:10px;border:1px solid var(--lg-border,rgba(120,150,200,.3));background:var(--lg-input,rgba(255,255,255,.5));color:inherit}',
			'.n5c-tools .btn{border-radius:999px;padding:7px 16px}',
			'.n5c-stat{display:flex;gap:10px;flex-wrap:wrap;margin:6px 0 4px}',
			'.n5c-chip{padding:8px 14px;border-radius:999px;border:1px solid var(--lg-border,rgba(120,150,200,.3));background:var(--lg-panel,rgba(255,255,255,.45));font-size:12.5px}',
			'.n5c-chip b{font-size:15px;margin-left:6px}',
			'.n5c-table{width:100%;border-collapse:collapse;font-size:13px}',
			'.n5c-table th{text-align:left;padding:8px 10px;font-size:11px;letter-spacing:.05em;color:var(--lg-dim,#667);border-bottom:1px solid var(--lg-border,rgba(120,150,200,.25));white-space:nowrap}',
			'.n5c-table td{padding:9px 10px;border-bottom:1px solid rgba(120,150,200,.12);vertical-align:middle}',
			'.n5c-table tr.off td{opacity:.5;filter:grayscale(.35)}',
			'.n5c-table tr:hover td{background:rgba(120,150,220,.08)}',
			'.n5c-name{font-weight:600}',
			'.n5c-sub{font-size:11px;opacity:.6;margin-top:2px}',
			'.n5c-badge{display:inline-block;padding:2px 9px;border-radius:999px;font-size:11px;border:1px solid rgba(120,150,200,.3);margin-right:4px}',
			'.n5c-online{background:rgba(16,185,129,.15);border-color:rgba(16,185,129,.45);color:#0f9d76}',
			'.n5c-offline{background:rgba(148,163,184,.15);border-color:rgba(148,163,184,.4);color:#64748b}',
			'.n5c-blocked{background:rgba(239,68,68,.15);border-color:rgba(239,68,68,.45);color:#dc2626}',
			'.n5c-btns{display:flex;gap:6px;flex-wrap:wrap}',
			'.n5c-btns button{font-size:11.5px;padding:4px 10px;border-radius:999px;border:1px solid rgba(120,150,200,.35);background:rgba(255,255,255,.12);color:inherit;cursor:pointer}',
			'.n5c-btns button:hover{background:rgba(59,130,246,.18)}',
			'.n5c-btns button.danger:hover{background:rgba(239,68,68,.2)}',
			'.n5c-empty{padding:30px;text-align:center;opacity:.6}'
		].join('\n');
		document.head.appendChild(css);

		var wrap = E('div', {}, [
			E('h2', {}, ['终端设备']),
			E('p', { style: 'font-size:12.5px;opacity:.65;margin:2px 0 0' }, ['谁在连你的 WiFi：实时读取无线关联表 + DHCP 租约 + 有线邻居表，每 10 秒自动刷新。灰色行 = 离线（租约未过期）。']),
			E('div', { class: 'n5c-stat', id: 'n5c-stat' }),
			E('div', { class: 'n5c-tools' }, [
				E('input', { id: 'n5c-q', placeholder: '搜索 设备名 / IP / MAC…', oninput: function() { self.filter = this.value.trim().toLowerCase(); self.paint(); } }),
				E('button', { class: 'btn cbi-button', onclick: function() { self.fetchList().then(function() { self.paint(); }); } }, ['刷新']),
				E('span', { id: 'n5c-time', style: 'font-size:11.5px;opacity:.55' })
			]),
			E('div', { id: 'n5c-body' })
		]);
		setTimeout(function() {
			self.paint();
			setInterval(function() { self.fetchList().then(function() { self.paint(); }); }, 10000);
		}, 0);
		return wrap;
	},

	act: function(mac, action, name) {
		var self = this;
		var label = action === 'kick' ? '踢下线' : (action === 'block' ? '拉黑' : '解除拉黑');
		var tip = action === 'block' ? '确定把「' + name + '」拉黑 7 天？' : (action === 'kick' ? '确定把「' + name + '」踢下线？' : '确定解除「' + name + '」的拉黑？');
		if (!confirm(tip)) return;
		api.fetch('/cgi-bin/n5000-clients?action=act', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ action: action, mac: mac })
		}).then(function(r) { return r.json(); }).then(function(j) {
			if (j.code !== 0) alert(j.error || '操作失败');
			return self.fetchList();
		}).then(function() { self.paint(); }).catch(function() { alert('操作失败'); });
	},

	paint: function() {
		var self = this;
		var body = document.getElementById('n5c-body');
		var stat = document.getElementById('n5c-stat');
		var ts = document.getElementById('n5c-time');
		if (!body || !this.data) return;
		var list = this.data.clients || [];
		var online = list.filter(function(c) { return c.online; }).length;
		var wifi = list.filter(function(c) { return c.type === 'wifi' && c.online; }).length;
		var guest = list.filter(function(c) { return c.type === 'guest' && c.online; }).length;
		var lan = list.filter(function(c) { return c.type === 'lan' && c.online; }).length;
		if (stat) {
			stat.innerHTML = '';
			[['在线', online], ['WiFi', wifi], ['有线', lan], ['访客', guest], ['已离线', list.length - online]].forEach(function(x) {
				stat.appendChild(E('div', { class: 'n5c-chip' }, [x[0], E('b', {}, [String(x[1])])]));
			});
		}
		if (ts) ts.textContent = '更新于 ' + new Date().toLocaleTimeString();
		var q = this.filter;
		var rows = list.filter(function(c) {
			if (!q) return true;
			return ((c.host || '') + ' ' + (c.ip || '') + ' ' + (c.mac || '')).toLowerCase().indexOf(q) >= 0;
		}).sort(function(a, b) {
			if (a.online !== b.online) return a.online ? -1 : 1;
			return (a.host || '').localeCompare(b.host || '');
		});
		body.innerHTML = '';
		if (!rows.length) {
			body.appendChild(E('div', { class: 'n5c-empty' }, ['没有匹配的设备']));
			return;
		}
		var table = E('table', { class: 'n5c-table' }, [
			E('thead', {}, [E('tr', {}, ['设备', 'IP', 'MAC', '连接', '信号', '速率 RX / TX', '状态', '操作'].map(function(t) { return E('th', {}, [t]); }))]),
			E('tbody', {}, rows.map(function(c) {
				var link = c.type === 'wifi' ? (c.ssid || '-') + (c.band && c.band !== '-' ? ' · ' + c.band : '') : (c.iface || '-');
				var rate = (c.rx && c.rx !== '-' ? c.rx + ' Mbps' : '-') + ' / ' + (c.tx && c.tx !== '-' ? c.tx + ' Mbps' : '-');
				var badges = [
					E('span', { class: 'n5c-badge ' + (c.online ? 'n5c-online' : 'n5c-offline') }, [c.online ? '在线' : '已离线'])
				];
				if (c.blocked) badges.push(E('span', { class: 'n5c-badge n5c-blocked' }, ['已拉黑']));
				var btns = [];
				if (c.type === 'wifi') {
					if (c.online) btns.push(E('button', { onclick: function() { self.act(c.mac, 'kick', c.host || c.mac); } }, ['踢下线']));
					if (c.blocked) btns.push(E('button', { onclick: function() { self.act(c.mac, 'unblock', c.host || c.mac); } }, ['解除拉黑']));
					else btns.push(E('button', { class: 'danger', onclick: function() { self.act(c.mac, 'block', c.host || c.mac); } }, ['拉黑']));
				}
				return E('tr', { class: c.online ? '' : 'off' }, [
					E('td', {}, [E('div', { class: 'n5c-name' }, [c.host || '未知设备']), E('div', { class: 'n5c-sub' }, [c.mac || ''])]),
					E('td', {}, [c.ip || '-']),
					E('td', { style: 'font-family:Consolas,monospace;font-size:12px' }, [c.mac || '-']),
					E('td', {}, [link]),
					E('td', { style: 'font-variant-numeric:tabular-nums' }, [c.signal || '-']),
					E('td', { style: 'font-size:12px' }, [rate]),
					E('td', {}, badges),
					E('td', {}, [E('div', { class: 'n5c-btns' }, btns)])
				]);
			}))
		]);
		body.appendChild(table);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
