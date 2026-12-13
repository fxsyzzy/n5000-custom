#!/bin/sh
# Shared CGI gate. No localhost HTTP exemption: local jobs invoke workers directly.
umask 077
api_error() {
 printf 'Status: %s\r\nContent-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\n\r\n' "$1"
 printf '{"code":-1,"ok":false,"error":"%s"}\n' "$2"
 exit 0
}
_sid=${HTTP_X_N5000_SESSION:-}
# uhttpd 会丢弃自定义 X- 头，但会传递 Authorization：前端用该头携带会话
if [ -z "$_sid" ]; then
	_sid=$(printf '%s' "${HTTP_AUTHORIZATION:-}" | sed -n 's/^[A-Za-z]*[[:space:]]\{1,\}\([0-9a-f]\{32\}\).*/\1/p')
fi
# 兼容 uhttpd 丢弃自定义请求头的情况：从 LuCI 会话 Cookie 取会话 ID
if [ -z "$_sid" ] && [ -n "${HTTP_COOKIE:-}" ]; then
	_sid=$(printf '%s' "$HTTP_COOKIE" | tr ';' '\n' | sed -n 's/^[[:space:]]*sysauth\(_http\|_https\)\{0,1\}=\([0-9a-f]\{32\}\).*/\2/p' | head -n1)
fi
case "$_sid" in ''|*[!0-9a-f]*) api_error '401 Unauthorized' '请先登录 LuCI' ;; esac
[ "${#_sid}" = 32 ] || api_error '401 Unauthorized' '无效会话'
_session=$(ubus call session get "{\"ubus_rpc_session\":\"$_sid\"}" 2>/dev/null) || api_error '401 Unauthorized' '会话已过期'
printf '%s' "$_session" | jq -e '.values.username == "root" and (.values.token | type == "string") and ((.values.pending_auth_plugins // []) | length == 0)' >/dev/null 2>&1 || api_error '403 Forbidden' '需要完整管理员会话'
case "${REQUEST_METHOD:-}" in GET|POST) ;; *) api_error '405 Method Not Allowed' '仅支持 GET 和 POST' ;; esac
_len=${CONTENT_LENGTH:-0}
case "$_len" in ''|*[!0-9]*) api_error '400 Bad Request' '无效请求长度' ;; esac
[ "${#_len}" -le 7 ] && [ "$_len" -le 262144 ] || api_error '413 Payload Too Large' '请求体超过 256 KiB'
_endpoint=${SCRIPT_NAME##*/}
_action=$(printf '%s' "${QUERY_STRING:-}" | tr '&' '\n' | sed -n 's/^action=//p' | head -n1)
case "$_endpoint:$_action" in
 rstatus:*|rate:*|traffic:summary|traffic:|appfilter:state|appfilter:cats|favorites:list|gameaccel:status|gameaccel:|mode:status|mode:|ops:status|ops:|safebrowse:status|safebrowse:|speedtest:status|speedtest:|n5000-clients:list|n5000-clients:|features:list|features:status|features:) ;;
 *) [ "$REQUEST_METHOD" = POST ] || api_error '405 Method Not Allowed' '修改操作必须使用 POST' ;;
esac

if [ "${REQUEST_METHOD:-}" = POST ] && [ "$_len" -gt 0 ]; then
 _body=$(head -c "$_len")
 printf '%s' "$_body" | jq -e 'type == "object"' >/dev/null 2>&1 || api_error '400 Bad Request' '请求体必须是 JSON 对象'
 _bodyfile=$(mktemp /tmp/n5000-api.XXXXXX) || api_error '503 Service Unavailable' '临时空间不足'
 printf '%s' "$_body" > "$_bodyfile"
 exec < "$_bodyfile"
 rm -f "$_bodyfile"
fi
