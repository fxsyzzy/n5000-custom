# DeepWrt N5000 用 Rust 重构的可行性报告

> 版本：2026-12-08 · 范围：N5000（MT7987A / 1GB RAM / aarch64_cortex-a53 / musl / OpenWrt SNAPSHOT）
> 结论先行：**自研层（shell 服务 + CGI）用 Rust 重写可行且收益明确；底座（OpenWrt、内核、无线、代理栈）不建议重写。**

---

## 1. 范围界定

"系统"分三层，重写代价完全不同：

| 层 | 组成 | 语言/来源 | 是否 Rust 化 |
|---|---|---|---|
| **底座** | 内核、MT7987 无线驱动、procd、uhttpd、dnsmasq、nftables、LuCI 框架 | C / Lua / ucode（OpenWrt 上游） | ❌ 不建议 |
| **代理与网络** | PassWall、OpenClash、Xray、sing-box、chinadns-ng、dnscrypt-proxy | C / Go / Rust（第三方上游） | ❌ 不建议（等于自建代理栈） |
| **自研层** | trafficd、appfilter、n5000-* 守护脚本、14 个 CGI、11 个 LuCI 视图 | Shell / JS / ucode（本仓库） | ✅ 可行，推荐 |

本报告只针对**自研层**。

---

## 2. 现状数据（实测）

### 2.1 代码规模

| 类别 | 文件 | 行数 |
|---|---|---|
| 常驻/调度脚本 | trafficd 129、appfilter 342、healthcheck 92、dnscheck 27、blockapply 9、subupdate 7、gameaccel-apply 18、mode-apply 85 | **709 行** |
| CGI 接口 | appfilter、favorites、gameaccel、menuver、mode、n5000-clients、ops、rate、rstatus、safebrowse、shutdown、speedtest、theme、traffic | **1017 行** |
| LuCI 视图（JS） | panel 597、dashboard 605、appfilter 336、favorites 315、ops 200、gameaccel 195、safebrowse 164、clients 138、mode 121、speedtest 112、apps 41 | **2824 行** |
| 主题 CSS | glass.css | ~600 行 |
| **合计** | | **≈ 5150 行** |

### 2.2 运行时资源（实测）

| 指标 | 数值 |
|---|---|
| 内存 | 987 MB 可用，峰值使用约 276 MB（含 Docker/PassWall） |
| 负载 | 0.05 ~ 0.25（4 核） |
| 自研进程 | trafficd / appfilter 常驻，CPU 占用 < 1% |
| 结论 | **当前 shell 实现不是性能瓶颈**，重写主要收益在稳定性与可维护性 |

---

## 3. 组件级可行性评估

| 组件 | 现状实现 | Rust 收益 | 难度 | Rust 预估行数 | 常驻内存 |
|---|---|---|---|---|---|
| trafficd（流量统计） | shell + jq + awk，每周期 fork 多个进程读 /proc/net/dev 与 conntrack | **高**（常驻单进程，无 fork，ttl 统计精确） | 低 | 600–900 | 3–5 MB |
| appfilter（应用识别/拦截） | awk 解析 /proc/net/nf_conntrack + jq 聚合 + nft 集合 | **高**（解析快、内存可控、并发安全） | 中 | 1200–1800 | 5–8 MB |
| n5000-clients（设备列表） | iwinfo 命令 + ip neigh 解析 | 中（netlink 直读邻居表，WiFi 关联仍需 iwinfo） | 中 | 500–800 | 3–4 MB |
| healthcheck / dnscheck / blockapply | shell 定时任务 | 中（合并进守护进程，统一调度） | 低 | 300–500 | 并入 n5000d |
| subupdate（订阅更新） | curl + lua subscribe.lua | 低（依赖 PassWall Lua，保留即可） | 低 | 100–200 | — |
| gameaccel / mode | shell 调 nft/uci | 低（规则应用类，保留 shell 更贴生态） | 低 | — | — |
| CGI 接口（14 个） | shell + jq，每个请求 fork 一次 | **中高**（Rust 单进程 HTTP/Unix Socket，JSON 序列化更快） | 中 | 800–1200（合并为一个服务） | 6–10 MB |
| LuCI 前端（2824 行 JS） | 浏览器端 | 无（Rust 不替代浏览器；保持现有前端，数据源换成 Rust API） | — | — | — |
| 主题 CSS | 静态 | 无 | — | — | — |

**可 Rust 化代码量：约 3500–5400 行 Rust**（对应现有 1726 行 shell/CGI + 部分 JS 逻辑）。

---

## 4. 硬性技术约束

| 约束 | 影响 | 应对 |
|---|---|---|
| 目标平台 `aarch64-unknown-linux-musl`、Cortex-A53 | 必须静态链接 musl；不能用 glibc 依赖 | `x86_64-pc-windows-msvc` 主机交叉编译或 OpenWrt SDK |
| 1 GB 内存 | 不能上重量级框架 | 避免 tokio 多线程 runtime 滥用；用 `std` + 轻量 HTTP（`tiny_http`/`hyper` 单线程） |
| 无 Rust 工具链 | PC 与路由器均未安装 rustup/cargo | 需先装 rustup（约 1.5 GB，一次性） |
| OpenWrt 官方 feed 无 Rust 包 | 不能 `apk add rust` 到路由器 | 交叉编译产出静态二进制，纳入本仓库 `files/usr/bin/` 随固件打包 |
| 二进制体积 | TF 卡 flash 空间有限（现有 overlay 剩余 9.9 GB，压力不大） | `opt-level="z"`、`lto=true`、`panic="abort"`、`strip="symbols"`，单服务约 1.5–2.5 MB |
| 调试手段 | 路由器无 gdb，panic 难定位 | 配置 `panic="abort"` + 崩溃日志写文件；开发期用 `cross`/qemu 本地跑 |
| TLS（如订阅/HTTP 客户端需要） | openssl 交叉编译麻烦 | 用 `rustls` + `webpki-roots`，避免 openssl-sys |

### 交叉编译验证清单

```toml
# .cargo/config.toml
[target.aarch64-unknown-linux-musl]
linker = "aarch64-linux-musl-gcc"
rustflags = ["-C", "target-feature=+crt-static"]

[profile.release]
opt-level = "z"
lto = true
codegen-units = 1
panic = "abort"
strip = "symbols"
```

```bash
rustup target add aarch64-unknown-linux-musl
cargo build --release --target aarch64-unknown-linux-musl
# 产物：target/aarch64-unknown-linux-musl/release/n5000d ≈ 1.5–2.5 MB
```

---

## 5. 三种方案对比

| 方案 | 内容 | 工期（单人） | 风险 | 结论 |
|---|---|---|---|---|
| **A. 全量重写** | 连 OpenWrt/LuCI/代理栈都换成 Rust 自研 | 数年 | 极高（无线驱动/生态/代理协议） | ❌ 不可行，等于重造路由器系统 |
| **B. 自研层 Rust 化** | 保留 OpenWrt + LuCI + PassWall，重写 5 个守护 + 1 个 API 服务 | **6–8 周** | 中低 | ✅ **推荐** |
| **C. 只做热点路径** | 仅 trafficd + appfilter 两个最重的换成 Rust，其余保持 | 3–4 周 | 低 | ✅ 预算有限时的最小方案 |

---

## 6. 推荐架构（方案 B）

```
┌─────────────────────────────────────────────┐
│ LuCI 前端（现有 2824 行 JS，不改或少量改）      │
└───────────────┬─────────────────────────────┘
                │ fetch /cgi-bin/* 或 /api/*
┌───────────────▼─────────────────────────────┐
│ n5000d（Rust 单体守护，aarch64-musl 静态）    │
│  ├─ stats    流量统计（/proc/net/dev + conntrack）│
│  ├─ flows    应用识别（dnsmaq 日志 + 域名库）  │
│  ├─ clients  设备表（netlink + iwinfo）       │
│  ├─ health   健康检查/自愈（定时器）           │
│  ├─ nft      nft 集合管理（nft -j / netlink）  │
│  └─ http     127.0.0.1:9090 JSON API         │
└───────────────┬─────────────────────────────┘
                │ 仍调用
┌───────────────▼─────────────────────────────┐
│ OpenWrt 底座（procd / uhttpd / dnsmasq / nft）│
│ PassWall / OpenClash（第三方二进制，保留）      │
└─────────────────────────────────────────────┘
```

要点：
- **一个守护进程代替 5 个 shell 脚本 + 14 个 CGI**，减少 fork、统一日志、统一配置（继续读 `/etc/config/n5000`）
- CGI 逐步退役：先加 `/api/*` 反代到 n5000d，LuCI 页面切换数据源，最后删旧 CGI
- 代理、无线、DNS、防火墙规则全部保持现状（生态依赖强，重写无收益）

---

## 7. 分阶段路线与工时

| 阶段 | 内容 | 交付物 | 工期 |
|---|---|---|---|
| P0 环境 | rustup、musl 交叉编译链、CI 编译脚本、qemu 跑通 | 能在本地/CI 产出 aarch64 二进制 | 2–4 天 |
| P1 核心统计 | trafficd + appfilter 合并为 `n5000d` 的 stats/flows 模块，与旧实现并行跑、数据对账 | 二进制 + 对比报告（误差 < 1%） | 2–3 周 |
| P2 设备与运维 | clients、health、dnscheck、blockapply 迁入 | 设备列表/健康自愈由 Rust 提供 | 1–2 周 |
| P3 接口层 | HTTP JSON API 替代 CGI；LuCI 页面切数据源 | 旧 CGI 删除，前端无感 | 1–2 周 |
| P4 收尾 | 压力测试（并发 100 请求）、断电恢复、内存泄漏长跑 | 稳定性报告 | 3–5 天 |
| **合计** | | | **6–8 周**（单人，含测试） |

若走方案 C（只做 P0 + P1），约 **3–4 周**。

---

## 8. 收益量化（预估）

| 维度 | 现状 | Rust 化后 | 说明 |
|---|---|---|---|
| 常驻进程数 | 2 个 shell + 每次请求 fork | 1 个进程 | 减少进程开销 |
| fork 次数 | trafficd 每周期 3–6 次；CGI 每请求 1–4 次 | 0 | 降低延迟与抖动 |
| 内存 | shell 常驻 ~2 MB×2 + jq 峰值 | 单进程 6–10 MB | 略增，可接受 |
| CPU | < 1%（非瓶颈） | 预计 < 1% | 基本无变化 |
| 稳定性 | shell 脚本无类型检查，jq 失败会静默丢数据 | 编译期检查 + Result 显式错误 | **主要收益** |
| 可维护性 | 5 个脚本 + 14 个 CGI 分散 | 单仓库单二进制，模块化 | 显著提升 |
| 启动速度 | procd 逐个拉起脚本 | 单进程 + 模块初始化 | 略快 |

> 结论：**性能不是重写理由**（当前负载 0.05–0.25，瓶颈在代理网络），收益在**健壮性、可维护性、统一接口**。

---

## 9. 风险清单

| 风险 | 概率 | 影响 | 缓解 |
|---|---|---|---|
| Rust 交叉编译环境搭建失败（musl 链接器、依赖） | 中 | 阻塞 | 用 `cross` Docker 镜像或 OpenWrt SDK；先做 P0 验证 |
| 流量统计口径与旧实现不一致 | 高 | 数据不可比 | P1 并行运行 1 周，逐日对账，误差阈值 < 1% |
| nft 集合/netlink 权限与规则冲突 | 中 | 拦截失效 | 继续用 `nft -j` 命令方式，逐步替换 |
| 内存/CPU 超出预期 | 低 | 影响路由性能 | 单线程 runtime，限制缓冲，实测 RSS |
| 二进制体积膨胀 | 低 | TF 卡占用 | `opt-level=z` + strip，预计 < 3 MB/个 |
| 回归：健康检查/自愈逻辑漏迁移 | 中 | 服务不自动恢复 | 保留 shell 版作为 fallback 一个版本 |
| 上游 OpenWrt 升级破坏假设 | 低 | 需适配 | 接口层保持 JSON 稳定，版本化 |

---

## 10. 结论与建议

1. **不建议**"用 Rust 重构整个系统"——底座、代理、无线、LuCI 生态换掉等于重造 OpenWrt，成本数年且风险不可控。
2. **建议**按方案 B：保留 OpenWrt/LuCI/PassWall，把自研层（≈1700 行 shell + 1000 行 CGI）收敛为**一个 Rust 守护进程 `n5000d`**，逐步替换。
3. 最小可行路径（方案 C）：先重写 **trafficd + appfilter**（最重、最常驻、逻辑最复杂的两块），3–4 周内可上线对比。
4. 真正的性能瓶颈仍在代理链路（Xray/sing-box/节点），Rust 化不会提升网速；若目标是"更快更稳的上网体验"，优先级应是**节点质量、分流规则、DNS**，而不是重写脚本。
5. 若决定启动，第一步是 P0：在 PC 上安装 rustup + musl 交叉编译，产出 `hello world` aarch64 静态二进制并在路由器跑通（约 2–4 天），验证后再投入 P1。

---

## 附录：依赖建议

| 用途 | crate | 备注 |
|---|---|---|
| HTTP 服务 | `tiny_http` 或 `hyper`（单线程） | 避免 axum+tower 体积 |
| JSON | `serde` + `serde_json` | 与现有 `/etc/config/n5000` 兼容 |
| 定时/异步 | `std::thread` + 通道，或 `tokio` 单线程 | 定时任务简单，无需全异步 |
| 系统信息 | 直接读 `/proc/net/dev`、`/proc/net/nf_conntrack` | 避免额外依赖 |
| netlink | `rtnetlink` / `neli` | 邻居表、路由 |
| TLS | `rustls` + `webpki-roots` | 如需 HTTPS 客户端 |
| 日志 | `log` + 简单文件写入 | 避免 syslog 依赖 |
