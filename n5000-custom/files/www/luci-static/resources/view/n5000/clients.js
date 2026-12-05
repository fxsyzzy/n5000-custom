'use strict';
'require view';

return view.extend({
	data: null,
	timer: null,
	filter: '',

	load: function() {
		var self = this;
		return fetch('/cgi-bin/n5000-clients?action=list', { cache: 'no-store' })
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
			'.n5c-table tr:hover td{background:rgba(120,150,220,.08)}',
			'.n5c-name{font-weight:600}',
			'.n5c-sub{font-size:11px;opacity:.6;margin-top:2px}',
			'.n5c-badge{display:inline-block;padding:2px 9px;border-radius:999px;font-size:11px;border:1px solid rgba(120,150,200,.3)}',
			'.n5c-wifi{background:rgba(59,130,246,.15);border-color:rgba(59,130,246,.4)}',
			'.n5c-lan{background:rgba(16,185,129,.15);border-color:rgba(16,185,129,.4)}',
			'.n5c-guest{background:rgba(245,158,11,.15);border-color:rgba(245,158,11,.4)}',
			'.n5c-sig{font-variant-numeric:tabular-nums}',
			'.n5c-empty{padding:30px;text-align:center;opacity:.6}'
		].join('\n');
		document.head.appendChild(css);

		var wrap = E('div', {}, [
			E('h2', {}, ['终端设备']),
			E('p', { style: 'font-size:12.5px;opacity:.65;margin:2px 0 0' }, ['谁在连你的 WiFi：实时读取无线关联表 + DHCP 租约 + 有线邻居表，每 10 秒自动刷新。']),
			E('div', { class: 'n5c-stat', id: 'n5c-stat' }),
			E('div', { class: 'n5c-tools' }, [
				E('input', { id: 'n5c-q', placeholder: '搜索 设备名 / IP / MAC…', oninput: function() { self.filter = this.value.trim().toLowerCase(); self.paint(); } }),
				E('button', { class: 'btn cbi-button', id: 'n5c-refresh', onclick: function() { self.reload(); } }, ['刷新']),
				E('span', { id: 'n5c-time', style: 'font-size:11.5px;opacity:.55' })
			]),
			E('div', { id: 'n5c-body' })
		]);
		setTimeout(function() { self.paint(); }, 0);
		return wrap;
	},

	reload: function() {
		var self = this;
		fetch('/cgi-bin/n5000-clients?action=list', { cache: 'no-store' })
			.then(function(r) { return r.json(); })
			.then(function(j) { self.data = j; self.paint(); })
			.catch(function() {});
	},

	paint: function() {
		var body = document.getElementById('n5c-body');
		var stat = document.getElementById('n5c-stat');
		var ts = document.getElementById('n5c-time');
		if (!body || !this.data) return;
		var list = (this.data.clients || []);
		var wifi = list.filter(function(c) { return c.type === 'wifi'; }).length;
		var lan = list.filter(function(c) { return c.type === 'lan'; }).length;
		var guest = list.filter(function(c) { return c.type === 'guest'; }).length;
		if (stat) stat.innerHTML = '';
		if (stat) {
			[['WiFi 客户端', wifi], ['有线', lan], ['访客', guest], ['合计', list.length]].forEach(function(x) {
				stat.appendChild(E('div', { class: 'n5c-chip' }, [x[0], E('b', {}, [String(x[1])])]));
			});
		}
		if (ts) ts.textContent = '更新于 ' + new Date().toLocaleTimeString();
		var q = this.filter;
		var rows = list.filter(function(c) {
			if (!q) return true;
			return ((c.host || '') + ' ' + (c.ip || '') + ' ' + (c.mac || '')).toLowerCase().indexOf(q) >= 0;
		});
		body.innerHTML = '';
		if (!rows.length) {
			body.appendChild(E('div', { class: 'n5c-empty' }, ['没有匹配的设备（或当前无客户端在线）']));
			return;
		}
		var table = E('table', { class: 'n5c-table' }, [
			E('thead', {}, [E('tr', {}, ['设备', 'IP', 'MAC', '连接', '信号', '速率 RX / TX', '类型'].map(function(t) { return E('th', {}, [t]); }))]),
			E('tbody', {}, rows.map(function(c) {
				var badge = c.type === 'wifi' ? 'WiFi' : (c.type === 'guest' ? '访客' : '有线');
				var cls = c.type === 'wifi' ? 'n5c-wifi' : (c.type === 'guest' ? 'n5c-guest' : 'n5c-lan');
				var link = c.type === 'wifi' ? (c.ssid || '-') + (c.band && c.band !== '-' ? ' · ' + c.band : '') : (c.iface || '-');
				var rate = (c.rx && c.rx !== '-' ? c.rx + ' Mbps' : '-') + ' / ' + (c.tx && c.tx !== '-' ? c.tx + ' Mbps' : '-');
				return E('tr', {}, [
					E('td', {}, [E('div', { class: 'n5c-name' }, [c.host || '未知设备']), E('div', { class: 'n5c-sub' }, [c.mac || ''])]),
					E('td', {}, [c.ip || '-']),
					E('td', { style: 'font-family:Consolas,monospace;font-size:12px' }, [c.mac || '-']),
					E('td', {}, [link]),
					E('td', { class: 'n5c-sig' }, [c.signal || '-']),
					E('td', { style: 'font-size:12px' }, [rate]),
					E('td', {}, [E('span', { class: 'n5c-badge ' + cls }, [badge])])
				]);
			}))
		]);
		body.appendChild(table);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
