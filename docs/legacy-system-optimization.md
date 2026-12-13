# DeepWrt 系统优化记录

日期：2026-12-03
设备：NRadio N5000（MT7987A，1GB RAM，TF 卡系统，系统版本 DeepWrt SNAPSHOT / 内核 6.18.64）
备份：`/tmp/n5000-opt-backup-20261203-1351.tar.gz`（109MB，md5 `3e096526f7ee4dc8fdd63dd58c5752cd`，已同步到电脑）

---

## 一、优化前体检

| 项目 | 优化前 |
|---|---|
| 运行模式 | `low`（省电）：governor=powersave，CPU 全核锁在 **500MHz**（最高 1.3GHz 但 powersave 不走高频） |
| 温度 | 66~69°C |
| 风扇 | **手动档 pwm=80/255（31%）固定**，pwm1_enable=1，不随温度调节 |
| dnsmasq | 开启逐条 DNS 查询日志（logqueries/logdhcp），`/var/log/dnsmasq.log` 1.5 小时涨到 2.7MB（在内存盘里） |
| DNS 缓存 | cachesize=1000 |
| 定时任务 | 每 1~2 分钟用 **https** 预热 3 个 CGI 接口（TLS 握手耗 CPU） |
| 中断分布 | CPU0 41% / CPU1 16% / CPU2 17% / CPU3 27% |
| 拥塞控制 | 只有 cubic/reno（无 BBR） |
| 上下行加速 | HNAT 硬件加速已开（保持） |
| SQM | 未启用（保持，避免误限速） |
| 内核网络参数 | 默认值 |

常驻内存大户：alist 74MB、adventure-lan(node) 68MB、sing-box×2 110MB、xray 40MB、filebrowser 25MB、dnscrypt-proxy 24MB、smbd 20MB。

---

## 二、已做优化

### 1. 运行模式：`low` → `entertainment`
- `uci set n5000.mode.current=entertainment`
- 效果：governor 从 **powersave（锁 500MHz）** 变为 **schedutil**，频率上限 500MHz~**2GHz**，按负载自动升降
- 保留 HNAT 硬件加速、SQM 关闭
- 面板「运行模式」页可随时切回 low/high/game

### 2. 风扇温控修复（温控系统）
- 出厂状态：`pwm1_enable=1`（手动），固定 31% 转速
- 新增 `/etc/init.d/n5000-fan`，开机把风扇切到 `pwm1_enable=2`（自动曲线）
- 效果：69°C 时 31%、72°C 时约 59%，高温自动提速

### 3. DNS 优化
- 关闭 `logqueries` / `logdhcp`（逐条查询日志），删除 `logfacility` 文件日志
- `cachesize` 1000 → **4096**
- 清理 `/var/log/dnsmasq.log`（2.7MB）
- 效果：减少 DNS 路径上的写日志开销，缓存命中率更高

### 4. 定时预热任务
- 3 个预热请求从 **https** 改为 **http://127.0.0.1**（省 TLS 握手）
- 频率从 1~2 分钟一次 → **10 分钟一次**
- 失败/anti-bruteforce/健康检查等原有任务保留

### 5. 内核网络参数（写入 /etc/sysctl.conf，持久化）
```
net.ipv4.tcp_slow_start_after_idle=0
net.ipv4.tcp_mtu_probing=1
net.core.netdev_max_backlog=16384
```

### 6. 中断均衡
- 安装并启用 `irqbalance`（+ 中文 LuCI 页面 服务 → irqbalance）
- 优化前 CPU0 承担约 41% 中断；开启后需长期运行观察逐步均衡（重启后已自启）

### 7. 清理
- 清理 dnsmasq 日志、LuCI 缓存、临时文件

---

## 三、优化后状态

| 项目 | 优化后 |
|---|---|
| 运行模式 | `entertainment`，governor=schedutil，上限 2GHz |
| 空闲频率 | 1.3~1.6GHz（按负载伸缩），最高 2.0GHz |
| 温度 | 66~70°C（与优化前相当，但性能上限提高 4 倍） |
| 风扇 | 自动温控（pwm1_enable=2） |
| DNS 日志 | 已关闭，`dnsmasq.log` 不再增长 |
| 缓存 | 4096 条 |
| 页面响应 | 游戏厅 2.7ms、方程式 2.7ms、蛊道 4ms（本机） |
| 代理 | 正常，ChatGPT 出口 US |
| 内存 | 已用 ~250MB / 1011MB，可用 ~590MB |

---

## 四、回滚方法

```sh
# 方式一：重新应用旧模式（最快）
uci set n5000.mode.current='low'; uci commit n5000
/usr/sbin/n5000-mode-apply low

# 方式二：完整恢复备份
sysupgrade -r /tmp/n5000-opt-backup-20261203-1351.tar.gz
reboot
```

风扇如想恢复手动固定：
```sh
echo 1 > /sys/class/hwmon/hwmon1/pwm1_enable
/etc/init.d/n5000-fan disable
```

---

## 五、可选服务与后续观察

### 重启验证（2026-12-03 14:16，强制重启后）

| 项目 | 结果 |
|---|---|
| 运行模式 | entertainment ✅（重启自动恢复） |
| governor / 上限 | schedutil / 2GHz ✅ |
| 风扇 | pwm1_enable=2 自动 ✅ |
| irqbalance | 已自启（pid 存在）✅ |
| dnsmasq | cache-size=4096、无 log-queries ✅ |
| guest DHCP | 192.168.89.100-249 正常 ✅ |
| WiFi | DeepWrt / DeepWrt-Play 正常 ✅ |
| PassWall | sing-box/xray 正常，SOCKS 1070 监听，ChatGPT 出口 US ✅ |
| 游戏/面板 | 游戏厅、方程式 3D、蛊道、N5000 面板、irqbalance 页面均 200 ✅ |
| 内存 | 已用 182MB / 可用 773MB ✅ |
| DNS 延迟 | 热缓存后约 16~18ms（优化前约 18~20ms）✅ |

---

## 六、可选的进一步优化（未执行，按需）

1. 停用不用的服务：`avahi-daemon`（mDNS）、`minidlna`（DLNA）、`snmpd`、`collectd`（统计图），可省 15~20MB 内存
2. 不玩游戏时停用 `adventure-lan`（68MB），用时再开
3. 2.4G 当前 20MHz（驱动/EHT 协商结果），可尝试固定 HE40 提升近距离速率
4. BBR：当前内核未编译（只有 cubic/reno），需要重新编译内核模块
5. 如需极限性能，面板可切 `high` 模式（performance + 2GHz）

---

## 七、液态玻璃主题 + 页面切换优化（2026-12-04）

参考 [shuding/liquid-glass](https://github.com/shuding/liquid-glass) 的液态玻璃视觉，用纯 CSS 实现（LuCI 不是 React，无法直接引用该组件）。

### 主题

- 文件：`/www/luci-static/glass.css`（通过 Argon 的 `cascade.css` / `base.css` / `admin.css` 顶部 `@import` 加载）
- 效果：
  - 半透明玻璃面板：`backdrop-filter: blur(18px) saturate(180%)`
  - 镜面高光 + 渐变描边 + 柔和投影（`inset` 高光模拟玻璃厚度）
  - 背景流动光斑（`body::before/::after` 大半径模糊 + 缓慢浮动）
  - 胶囊按钮/页签、玻璃输入框、玻璃表格/侧栏
  - 浅色/深色自动跟随 `html[data-argon-mode]`
  - 不支持 `backdrop-filter` 的浏览器自动降级为不透明面板
- 旧版 Na'vi 生物荧光样式已被本文件替换（如需恢复，可从仓库历史取回旧版 glass.css）

### 页面切换更流畅

| 措施 | 说明 |
|---|---|
| **View Transitions** | CSS `@view-transition { navigation: auto; }` + 淡入/上浮动画，Chrome 126+ 跨页面切换更顺滑 |
| **空闲预取** | Argon `page_scripts.ut` 注入：空闲时 `prefetch` 预取面板/状态/游戏厅页面，每会话一次 |
| **uhttpd 调优** | `max_requests` 50→**500**、`max_connections` 100→**300**、`http_keepalive` 20→**30**，减少连接重建 |
| **减少动效开销** | `prefers-reduced-motion` 时关闭浮动光斑/过渡/按钮高光 |
| **移动端** | ≤820px 时降低模糊半径（18px→12px）、缩小圆角 |

### 回滚

```sh
# 恢复旧主题样式（若仓库有备份）
cp /path/to/old-glass.css /www/luci-static/glass.css
# 或直接删除自定义 CSS（Argon 恢复原样）
rm /www/luci-static/glass.css   # 注意：会让 Argon 的 @import 404，建议换成空文件
: > /www/luci-static/glass.css
```

深色模式：LuCI → 系统 → 系统 → 语言和界面 → 选择深色（Argon），玻璃层会自动切换深色配色。


---

## 八、主题/切换二次调整 + Docker 菜单 + OpenClash（2026-12-04 晚）

### 1. 页面切换再优化（去重效果）

初次液态玻璃版本使用了大面积 `backdrop-filter`、浮动光斑动画和跨页 View Transition。实测在性能一般的设备上反而增加首帧合成时间，切换显得拖沓。已改为"轻量流畅版"：

- 去掉 `body::before/::after` 的 70px 模糊光斑动画
- 去掉 `@view-transition`（跨页淡入改为直接完成，点击即出）
- `backdrop-filter` 只保留在侧栏、`.cbi-section`、`.main-card`、登录框等**少量关键容器**，嵌套面板不再重复模糊
- 去掉按钮高光扫过动画
- 保留空闲预取、uhttpd keepalive 调优

文件：`/www/luci-static/glass.css`（约 8KB）

### 2. Docker 侧边栏入口

`luci-app-dockerman` 的菜单路径是 `admin/services/dockerman`（在 服务 → Dockerman）。为了更醒目，新增顶层菜单快捷入口：

- 文件：`/usr/share/luci/menu.d/luci-app-n5000-shortcuts.json`
- 效果：侧边栏顶层出现 **Docker**，点击进入 Dockerman 概览（alias 到 `admin/services/dockerman`）

### 3. OpenClash

- 安装包：`luci-app-openclash-0.48.002.apk`（官方 release 的 **apk** 版本，适配本系统 apk 包管理）
- 依赖自动安装：ruby 系列（OpenClash 配置解析用）、`unzip`、`ip-full` 等
- 核心：`/etc/openclash/core/clash_meta` = **Mihomo Meta v1.19.34 linux arm64**（57MB，已验证可执行）
- 入口：LuCI → 服务 → **OpenClash**（页面 200）
- **默认未启用**：OpenClash 与 PassWall 都会接管 nftables 与 DNS，同时开启会冲突。切换步骤：
  ```sh
  /etc/init.d/passwall stop
  /etc/init.d/passwall disable
  /etc/init.d/openclash enable
  /etc/init.d/openclash start
  ```
  想切回 PassWall：先 `stop/disable openclash`，再 `enable/start passwall`。
- 注意：OpenClash 需要先导入订阅/配置节点才有意义；TUN 模式还依赖 `kmod-tun`（当前 feed 未提供，建议用 TProxy/Redir 模式）。


---

## 九、OpenClash 启用 + 订阅导入（2026-12-04 晚）

- 安装 `luci-app-openclash 0.48.002`（apk 包），核心 `mihomo v1.19.34 linux-arm64`
- 订阅：私有订阅链接已导入 OpenClash（配置订阅名为 `boost1`，User-Agent 需为 `clash.meta`，否则服务端返回"客户端太旧"占位配置）
- 实际节点：45 个（anytls，HK/台湾等），配置文件 `/etc/openclash/config/boost1.yaml`
- 当前状态：**OpenClash 已启用并运行**，PassWall 已停止并禁用（配置保留，可随时切回）
- 出口测试：ChatGPT 200（当前 loc=TW）、百度/Google 正常
- 切换回 PassWall：
  ```sh
  /etc/init.d/openclash stop && /etc/init.d/openclash disable
  /etc/init.d/passwall enable && /etc/init.d/passwall start
  ```
- 说明：订阅链接属私有凭据，不写入本仓库；重刷固件后需重新导入


---

## 十、OpenClash 分流按 PassWall 模式（2026-12-04 深夜）

把 OpenClash 的策略改成与 PassWall 一致：

| 流量 | 走向 |
|---|---|
| AI 站点（openai/chatgpt/claude/gemini 等） | **AI-US 策略组 → 美国 US1~US4** |
| 其他境外 | **BoostNet → 香港 HK1（默认）** |
| 国内 | DIRECT（订阅自带国内直连规则） |

实现方式：直接编辑 `/etc/openclash/config/boost1.yaml`
- 新增策略组 `AI-US`（select，成员为美国 US1~US4）
- `BoostNet` 选择组默认节点改为 `香港HK1`
- `rules:` 顶部加入 AI 域名规则（openai.com / chatgpt.com / claude.ai / gemini 等 → AI-US）

验证结果：
- ChatGPT `loc=US`（美国US1）
- Google / YouTube 走 香港HK1
- 百度 DIRECT，全部 200

注意：
- 修改前已备份为 `/etc/openclash/config/boost1.yaml.bak`
- 若在面板里手动“更新订阅”，会覆盖本分流修改，需要重新应用
- 订阅的 auto_update 保持关闭，避免自动覆盖


---

## 十一、侧边栏「更多应用」+ 流量记录修复（2026-12-04 晚）

### 1. 更多应用菜单

新增 LuCI 菜单「N5000 → 更多应用」（`admin/n5000/apps`），集中放没有独立菜单的 Web 服务：

| 应用 | 地址 |
|---|---|
| AriaNg | `/ariang/` |
| FileBrowser | `:8088` |
| AList | `:5244` |
| MiniDLNA | `:8200` |
| 蛊道 1.1 | `:8080` |
| 方程式 3D | `/f1-3d/` |

游戏厅、收藏夹、Docker 已有菜单入口，未重复。

### 2. 流量记录：24 个月 + 双备份

原 `trafficd`（`/usr/sbin/trafficd`）写入 `/etc/traffic/<月>.json`，问题：
- 注释写"保留 12 个月"，实际 `head -n -12` 在 busybox 下输出为空 → 从不清理（不是丢失原因，但保留策略失效）
- 没有损坏/误删保护；本次 `/etc/traffic/2026-12.json` 被重置，只剩当天数据

已修改并部署：
- 月度文件保留 **24 个月**（`count > 24` 时删最旧，且绝不删当月）
- 每次落盘前把旧文件备份为 `.bak`；文件损坏/丢失时优先从 `.bak` 恢复
- 跨月落盘按运行态里的月份写对应文件（修复跨月写错文件的隐患）
- 每日额外快照到 `/root/traffic-archive/<日期>.json`（保留 730 天）
- 落盘后执行 `sync`

数据恢复：
- 从加密备份 `/root/backups/n5000-20261202-164708.tar.gz.enc`（含 `/etc/traffic`）解密提取，合并回 12-01、12-03 两天记录
- 恢复后仪表盘可见：2026-12-01 / 12-03 / 12-04（12-02 无任何备份记录，无法恢复）
- 合并前原文件备份为 `/etc/traffic/2026-12.json.before-recover`


---

## 十二、断电保护（2026-12-04 夜）

软件层降低"突然断电丢数据"的窗口（真正的 UPS 硬件保护仍需外接电源）：

| 措施 | 说明 |
|---|---|
| 脏页更快落盘 | `vm.dirty_writeback_centisecs=100`（1 秒）、`vm.dirty_expire_centisecs=300`（3 秒） |
| 限制脏数据量 | `vm.dirty_background_bytes=16MB`、`vm.dirty_bytes=64MB`，避免一次积压大量未落盘数据 |
| 每分钟 sync | cron `*/1 * * * * sync`，把文件系统缓存刷到 TF 卡 |
| 流量统计 1 分钟落盘 | trafficd `FLUSH_EVERY=1`，配合 `.bak` + `sync`，断电最多丢约 1 分钟 |
| 每日配置快照 | `/usr/sbin/n5000-config-snapshot` 每天打包 `/etc/config` 到 `/root/config-snapshots/`，保留 7 份 |
| 已有保护 | n5000-backup 每周加密备份（含 /etc/traffic、/etc/config）；trafficd 每日快照到 `/root/traffic-archive/` |

文件系统本身是 **f2fs**（`fsync_mode=posix`、`barrier`、`checkpoint_merge`），具备日志/检查点机制；以上措施进一步缩小掉电丢失窗口。

**说明**：软件无法在断电瞬间保存正在写入的数据；若需要真正"零丢失"，需给路由器接 UPS/USB 电源。硬件看门狗（`/dev/watchdog0`）可另配，用于系统卡死自动重启，不等同于断电保护。


---

## 十三、液态玻璃 v2：晨光/暗夜两套 + 对比度修复（2026-12-04 深夜）

- 晨光（浅色）：奶白+冷蓝玻璃，低模糊（14px）、亮边、柔影，深色文字（#101a28）
- 暗夜（深色）：深蓝黑+紫调玻璃，高模糊（18px）、内发光、亮边描线，浅色文字（#eaf2ff）
- 两套玻璃使用独立变量（背景/边框/阴影/输入框/表格头/侧栏），不再是同一套换个滤镜
- 覆盖 Argon 的 `--text-color/--help-text/--placeholder-color/--link-color/--border-color`，修复表格、表单、标签、侧栏、日志等"看不清字"
- 嵌套面板去模糊，避免层层叠加发灰
- 侧栏文字按模式自动深/浅；激活项蓝紫渐变白字
- 文件：`/www/luci-static/glass.css`（v2，约 10KB）

如果某个具体页面仍然看不清，可单独针对该页面加样式（记录页面路径即可）。


---

## 十四、液态玻璃 v3：控制中心风格（2026-12-05）

按手机控制中心的视觉重做：

- 大圆角磨砂块（24px），半透明、无硬边框感，柔和投影
- 晨光：白瓷玻璃（乳白半透明 + 淡蓝/粉/青壁纸光晕），深色文字
- 暗夜：烟熏玻璃（白色 10%~17% 叠加 + 深蓝/紫/青壁纸光晕），浅色文字
- 选中项/主按钮变为**亮白块**（暗色模式深色文字、浅色模式蓝色文字），模仿控制中心高亮磁贴
- 侧栏/页签/按钮全部胶囊化（999px 圆角）
- 表格、表单、标签、日志对比度统一修正，覆盖 Argon 变量
- 文件：`/www/luci-static/glass.css`
