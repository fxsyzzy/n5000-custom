 'use strict';
return L.Class.extend({
 fetch: function(input, options) {
  var url = new URL(input, window.location.href);
  if (url.origin !== window.location.origin || !url.pathname.startsWith('/cgi-bin/'))
   return Promise.reject(new Error('非法管理接口地址'));
  var opts = Object.assign({}, options || {});
  opts.headers = new (window.Headers || Headers)(opts.headers || {});
  opts.headers.set('X-N5000-Session', L.env.sessionid || '');
  // uhttpd 不向 CGI 传递自定义 X- 头，用 Authorization 作为可靠通道
  if (L.env.sessionid) opts.headers.set('Authorization', 'LuCI ' + L.env.sessionid);
  opts.credentials = 'same-origin';
  opts.cache = 'no-store';
  var endpoint = url.pathname.split('/').pop(), action = url.searchParams.get('action') || '';
  var readOnly = /^(rstatus|rate)$/.test(endpoint) || /^(status|state|cats|list|summary)$/.test(action) ||
   (!action && /^(traffic|gameaccel|mode|ops|safebrowse|speedtest|n5000-clients)$/.test(endpoint));
  if (!readOnly) opts.method = 'POST';
  var controller = new AbortController();
  opts.signal = controller.signal;
  var timer = setTimeout(function() { controller.abort(); }, 65000);
  return window.fetch(url.href, opts).then(function(response) {
   if (!response.ok) throw new Error(response.status === 401 ? '登录已过期，请重新登录' : '请求失败 HTTP ' + response.status);
   return response.clone().json().then(function(data) {
    if (data && (data.code < 0 || data.ok === false || data.state === 'error'))
     throw new Error(data.error || data.msg || '操作未完成');
    return response;
   });
  }).finally(function() { clearTimeout(timer); });
 }
});
