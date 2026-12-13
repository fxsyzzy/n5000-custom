# 蛊道 · 五域远征 1.0《五域行旅录》部署记录

日期：2026-12-03
来源包：`D:\Desktop\gu-expedition-1.0.0`（0.82MB 压缩包）
运行环境：N5000（ARM64 / OpenWrt DeepWrt SNAPSHOT），Node.js v26.13.1 linux-arm64-musl（含 `node:sqlite`）

---

## 一、部署结构

| 项目 | 路径 |
|---|---|
| 程序目录 | `/opt/adventure-lan/current`（v1.0） |
| Node 运行时 | `/opt/adventure-lan/node/bin/node`（v26.13.1） |
| 存档目录（SQLite） | `/opt/adventure-lan/data`（`expedition.sqlite`、`instance-lock.sqlite`） |
| 旧版备份 | `/opt/adventure-lan/game-v0.3-backup`（v0.3，可回滚） |
| procd 服务 | `/etc/init.d/adventure-lan`（开机自启） |
| 端口 | TCP **8080**（HTTP + SSE），局域网监听 `0.0.0.0` |

## 二、服务管理

```sh
/etc/init.d/adventure-lan status|start|stop|restart
```

环境变量（init 内已设置）：

```sh
NODE_ENV=production PORT=8080 HOST=0.0.0.0 DATA_DIR=/opt/adventure-lan/data
```

## 三、访问方式

- 本机/局域网：`http://192.168.88.1:8080/`
- 主 WiFi（DeepWrt）与联机 WiFi（DeepWrt-Play）均可访问（8080 端口已放行给 guest 区域）
- 一台设备对应一个角色；1~3 人合作

## 四、健康检查

| 地址 | 用途 |
|---|---|
| `http://192.168.88.1:8080/health` | 进程存活、版本、人数、波次 |
| `http://192.168.88.1:8080/ready` | 存档可用性 |
| `http://192.168.88.1:8080/metrics` | Prometheus 指标 |

实测：`/health` → `{"ok":true,"version":"1.0.0",...}`，`/ready` → `{"ok":true,"archive":"ready"}` ✅

## 五、存档与回滚

- 1.0 使用 SQLite 存档，重启/断电后从上次驿灯继续；角色名/流派/蛊虫/元石等均持久化
- 0.3 版为内存存档，无法导入（升级后角色需重新创建）
- 手动备份（在路由器上）：

```sh
cd /opt/adventure-lan/current
/opt/adventure-lan/node/bin/node tools/archive.js backup /opt/adventure-lan/backups/gu-01.sqlite
```

- 回滚到 0.3：

```sh
/etc/init.d/adventure-lan stop
mv /opt/adventure-lan/current /opt/adventure-lan/current-v1.0
mv /opt/adventure-lan/game-v0.3-backup /opt/adventure-lan/current
/etc/init.d/adventure-lan start
```

## 六、升级记录

- 2026-12-03：v0.3（内存存档）→ v1.0《五域行旅录》（SQLite 存档 + 恢复码 + 行记五章 + 新 UI）
- 新 init 脚本带保护：`/opt/adventure-lan/current/server.js` 或 Node 运行时缺失时服务自动跳过，不影响开机

## 七、1.1.0《五域传承》升级（2026-12-03）

- 升级包：`gu-expedition-1.1.0-arm64-openwrt.tar.gz`（65.29MB，安装脚本 SHA256 校验通过）
- 目录结构改为 releases + current 软链接：
  - 新版本：`/opt/adventure-lan/releases/v1.1.0.xxxxxx`
  - `current` → 指向新版本；旧版保留在 `/opt/adventure-lan/releases/v1.0.0`
- 数据目录不变：`/opt/adventure-lan/data`（升级后 `characters` 表仍有 1 个角色，装备/元石/章节保留）
- 升级前备份：
  - `/opt/adventure-lan/gu-backup-v1.0.sqlite`（在线 VACUUM INTO 备份，已校验）
  - `/opt/adventure-lan/data-backup-v1.0-20261203-2300`（数据目录文件拷贝）
- 1.1 主要变化：改为 **5 关卡制**（花酒石窟等）、新美术与试炼 UI；职业对应：风道→方源、星道→白凝冰、力道→黑楼兰
- 服务：`/etc/init.d/adventure-lan`（procd，开机自启）；`/health` 返回 `version:"1.1.0"`、`stages:5`
- 回滚到 1.0：

```sh
/etc/init.d/adventure-lan stop
ln -sfn /opt/adventure-lan/releases/v1.0.0 /opt/adventure-lan/current
/etc/init.d/adventure-lan start
```


## 1.3.0 升级（2026-12-04）

- 升级包：`gu-expedition-1.3.0-arm64-openwrt.tar.gz`（68.55MB，SHA256 校验通过）
- 版本目录：`/opt/adventure-lan/releases/v1.3.0.IlhIgg`，`current` 已指向它；旧版 `v1.1.0.ppffpi`、`v1.0.0` 保留
- 存档：`/opt/adventure-lan/data` 不变，升级后 `characters` 表仍有 1 个角色
- 升级前备份：`/opt/adventure-lan/gu-backup-v1.1.sqlite`
- 1.3 变化：**10 关**、最多 **8 人**同房、月蝶蛊伴生（Q 切换出战）、花酒石窟等
- 服务：`/etc/init.d/adventure-lan`（带缺失文件保护的 init），健康检查 `version:"1.3.0"`、`stages:10`
- 回滚到 1.1：

```sh
/etc/init.d/adventure-lan stop
ln -sfn /opt/adventure-lan/releases/v1.1.0.ppffpi /opt/adventure-lan/current
/etc/init.d/adventure-lan start
```
