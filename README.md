# dsh-live-build · 施工直播

在 DSH 右侧栏开一个页面：**实时看一个 HTML 页面被一步步搭出来**——每当你（模型）改一次文件，页面当场刷新成新的样子，被新增或修改的那一块会亮出像元素选择器一样的框和标签（`新增 · 导航条` / `修改 · Hero`）。

## 怎么用

1. 在插件里配置要盯的 HTML 文件（`cordis.patch.yml` 的 `config.file`，绝对路径）。
2. 打开右侧栏 → 开始 → 卡片 **「施工直播」** → 打开标签页。
3. 让模型（或你自己）正常编辑那个 HTML 文件；每次落盘都是一步。
   - 页面重新渲染，进度显示 `第 3 / 7 步`；
   - 被新增/修改的块被青色框框住，角上带 `新增 · xxx` / `修改 · xxx` 标签，几秒后淡出；
   - 框只框“这一次”改的那一块，不会遮住页面内容（`pointer-events: none`）。
4. 顶部工具条：`⏸ 暂停跟随` / `▶ 继续跟随`、`◀ 上一版`、`▶ 下一版`、`⏮ 重播`（从第一版逐版放一遍）；暂停时若有新版本，底部会出现「有 N 个新版本 · 跳到最新」。

## 块（block）怎么标

- 优先用文件里的 `data-block` 属性：`<section data-block="Hero 首屏">…</section>`——它就是这个块的标签。
- 文件里没有任何 `data-block` 时，退回到 `main`（或 `body`）的直接子元素，用 标签名 + class 当标签。
- 对比只看“块”这一层：块内任何 HTML 变了 = `修改`；新增一个块 = `新增`；少了一个块 = 记为移除。

## 同步机制

- Host 每 120ms stat 一次文件，`mtime/size` 变了就读整份内容 → 存成一个编号快照（最多 120 个）。
- Client 每 300ms 拉 `/dsh-live-build/state`（仅元数据），发现新 id 才拉 `/dsh-live-build/snapshot?id=N` 取 HTML。
- 典型延迟：保存到画面更新约 0.2–0.6 秒。刷新粒度 = **每次文件修改**（不是定时截帧）。
- 页面用 `iframe srcdoc` 渲染，不经过构建步骤；预览内容就是文件原样。

## 接口

- `GET /dsh-live-build/state` → `{ file, exists, count, firstId, lastId, meta[{id,ts,bytes}] }`
- `GET /dsh-live-build/snapshot?id=N` → `{ id, ts, html }`
- `POST /dsh-live-build/reset` → 清空历史并立刻把当前文件记成第 1 步

## 配置

```yaml
- id: live-build
  config:
    file: 'E:/path/to/page.html'   # 要盯的 HTML 文件
    pollMs: 120                     # 文件 stat 间隔
    maxSnapshots: 120               # 历史版本上限
```

## 限制

- 监视的是宿主机的文件系统路径（Desktop），远程 `dsh web` 不适用。
- 只有历史里有快照之后才有「上一版」；快照只存在内存，重启 DSH 就没了。
- 只对比 `[data-block]` 块（或 main/body 的直接子元素），块内的细粒度元素不会单独框；改一个按钮文字会框住它所在的整块。
- 页面内的脚本可照常运行；若页面自己把 `document.body` 改坏，框可能画不出来（预览本身仍会渲染）。
