'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const code = fs.readFileSync(path.join(__dirname, '../files/www/luci-static/resources/n5000-api.js'), 'utf8');
let last;
const window = {location:{href:'http://192.168.88.1/cgi-bin/luci/admin/n5000/panel',origin:'http://192.168.88.1'},
 fetch:async (url, options)=>{last={url, options};return new Response('{"code":0}', {status:200});}};
const L={Class:{extend:x=>x}, env:{sessionid:'a'.repeat(32)}};
const api=new Function('L','window',code)(L,window);
(async()=>{
 await api.fetch('/cgi-bin/rstatus');assert.equal(last.options.method,undefined);
 assert.equal(last.options.headers.get('X-N5000-Session'),'a'.repeat(32));
 for(const endpoint of ['shutdown?action=shutdown','theme?to=dark','ops?action=backup','safebrowse?action=update','speedtest?action=start']) {
  await api.fetch('/cgi-bin/'+endpoint);assert.equal(last.options.method,'POST');
 }
 await api.fetch('/cgi-bin/ops?action=guest',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"enabled":false}'});
 assert.equal(last.options.body,'{"enabled":false}');assert.equal(last.options.headers.get('Content-Type'),'application/json');
 await assert.rejects(api.fetch('https://example.org/cgi-bin/ops'));
 window.fetch=async()=>new Response('{}',{status:401});await assert.rejects(api.fetch('/cgi-bin/rstatus'),/登录已过期/);
 window.fetch=async()=>new Response('{"code":-1,"error":"verify failed"}');await assert.rejects(api.fetch('/cgi-bin/ops?action=verify'),/verify failed/);
 window.fetch=async()=>{throw new Error('offline');};await assert.rejects(api.fetch('/cgi-bin/rstatus'),/offline/);
 console.log('Frontend behavior checks passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
