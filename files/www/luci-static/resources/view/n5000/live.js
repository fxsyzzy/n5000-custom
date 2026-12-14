'use strict';
'require view';
'require fs';
'require poll';

function readSample() {
    return fs.read('/tmp/n5000-rust.json').then(JSON.parse).catch(function() { return null; });
}
function speed(bytes) {
    return (bytes * 8 / 1000000).toFixed(2) + ' Mbps';
}
return view.extend({
    load: readSample,
    render: function(data) {
        var stamp = E('p', { 'role': 'status' });
        var values = E('dl', { 'class': 'mono-live' });
        var root = E('section', { 'class': 'mono-monitor' }, [ E('h2', {}, '实时网络'), stamp, values ]);
        function update(d) {
            values.replaceChildren();
            if (!d || !d.time || Date.now() / 1000 - d.time > 60) {
                stamp.textContent = '采集数据暂不可用，正在重试';
                return;
            }
            stamp.textContent = 'WAN · eth1　更新于 ' + new Date(d.time * 1000).toLocaleTimeString();
            [
                ['下载', speed(d.rx)], ['上传', speed(d.tx)],
                ['默认路由', d.wan ? '已连接' : '未连接'],
                ['DNS 解析', !d.wan ? '待检测' : d.dns ? '正常' : '异常'],
                ['可用内存', Math.round(d.memory / 1024) + ' MiB'],
                ['芯片温度', d.temp ? (d.temp / 1000).toFixed(1) + ' °C' : '—'],
                ['WAN 累计接收丢弃', String(d.drops)], ['BBR', d.bbr ? '已启用' : '未启用']
            ].forEach(function(pair) {
                values.appendChild(E('div', {}, [E('dt', {}, pair[0]), E('dd', {}, pair[1])]));
            });
        }
        update(data);
        poll.add(function() { return readSample().then(update); }, 5);
        return root;
    },
    handleSave: null, handleSaveApply: null, handleReset: null
});
