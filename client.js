window.__ModuleLoader__.load({
  id: 'dsh-live-build',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'liveBuild'

    const en = {
      tabTitle: 'Live build',
      guideTitle: 'Live build — watch the page being built',
      guideDesc: 'Watch a page appear step by step: each added or changed block is outlined as it lands.',
      barTitle: 'Live build',
      waitingFile: 'Waiting for the file…',
      waitingFirst: 'Waiting for the first edit…',
      pause: '⏸ Pause',
      resume: '▶ Follow',
      prev: '◀',
      next: '▶',
      replay: '⏮ Replay',
      step: 'Step {n} / {total}',
      newVersions: '{n} new version(s) · jump to latest',
      added: 'Added',
      changed: 'Changed',
      removed: 'Removed',
      prevTip: 'Previous version',
      nextTip: 'Next version',
      replayTip: 'Replay from the first version',
      pauseTip: 'Stop following new versions',
      resumeTip: 'Follow the latest version again',
      frameTitle: 'Page preview',
    }

    const zh = {
      tabTitle: '施工直播',
      guideTitle: '施工直播',
      guideDesc: '实时看网页被一步步搭出来：新增 / 修改的块会亮出框',
      barTitle: '施工直播',
      waitingFile: '等待文件…',
      waitingFirst: '等待第一次修改…',
      pause: '⏸ 暂停跟随',
      resume: '▶ 继续跟随',
      prev: '◀',
      next: '▶',
      replay: '⏮ 重播',
      step: '第 {n} / {total} 步',
      newVersions: '有 {n} 个新版本 · 跳到最新',
      added: '新增',
      changed: '修改',
      removed: '移除',
      prevTip: '上一版',
      nextTip: '下一版',
      replayTip: '从第一版重播',
      pauseTip: '暂停跟随新版本',
      resumeTip: '恢复跟随最新版本',
      frameTitle: '页面预览',
    }

    let translate = (key) => key

    function fmt(text, vars) {
      let out = String(text)
      for (const k of Object.keys(vars)) out = out.split('{' + k + '}').join(String(vars[k]))
      return out
    }

    /* ---------- block diff: [data-block] regions, or children of main/body as a fallback ---------- */

    const SKIP_TAGS = /^(SCRIPT|STYLE|LINK|META|TEMPLATE|NOSCRIPT|BASE|TITLE)$/

    function blocksFromDoc(doc) {
      if (!doc || !doc.body) return []
      const marked = doc.querySelectorAll('[data-block]')
      if (marked.length > 0) {
        const out = []
        for (const el of marked) out.push({ el, key: el.getAttribute('data-block') || el.tagName.toLowerCase() })
        return out
      }
      const root = doc.querySelector('main') || doc.body
      const out = []
      if (!root) return out
      const kids = []
      for (const el of root.children) if (!SKIP_TAGS.test(el.tagName)) kids.push(el)
      kids.forEach((el, i) => {
        let cls = ''
        try {
          cls = (typeof el.className === 'string' ? el.className : '').trim().split(/\s+/).filter(Boolean).join('.')
        } catch (error) {
          void error
        }
        out.push({ el, key: el.tagName.toLowerCase() + (cls ? '.' + cls : '') + '[' + i + ']' })
      })
      return out
    }

    function normHtml(s) {
      return String(s).replace(/\s+/g, ' ').trim()
    }

    function diffHtml(oldHtml, newHtml) {
      const od = new DOMParser().parseFromString(oldHtml || '', 'text/html')
      const nd = new DOMParser().parseFromString(newHtml || '', 'text/html')
      const a = blocksFromDoc(od)
      const b = blocksFromDoc(nd)
      const amap = new Map(a.map((x) => [x.key, x.el]))
      const bmap = new Map(b.map((x) => [x.key, x.el]))
      const out = []
      for (const x of b) {
        const oldEl = amap.get(x.key)
        if (oldEl === undefined) out.push({ key: x.key, kind: 'added' })
        else if (normHtml(oldEl.outerHTML) !== normHtml(x.el.outerHTML)) out.push({ key: x.key, kind: 'changed' })
      }
      for (const x of a) if (!bmap.has(x.key)) out.push({ key: x.key, kind: 'removed' })
      return out
    }

    /* ---------- the picker-like frame drawn over the freshly changed blocks ---------- */

    const OVERLAY_ID = '__dsh_live_build_overlay__'
    const HIGHLIGHT_MS = 4200

    function paintOverlay(doc, changes) {
      try {
        if (!doc || !doc.body) return 'no-doc'
        const old = doc.getElementById(OVERLAY_ID)
        if (old !== null) old.remove()
        if (!changes || changes.length === 0) return 'no-changes'

        const map = new Map(blocksFromDoc(doc).map((b) => [b.key, b.el]))
        const win = doc.defaultView
        if (win === null) return 'no-win'

        const overlay = doc.createElement('div')
        overlay.id = OVERLAY_ID
        overlay.setAttribute('aria-hidden', 'true')
        overlay.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;z-index:2147483646'

        let painted = 0
        for (const c of changes) {
          if (c.kind === 'removed') continue
          const el = map.get(c.key)
          if (el === undefined) continue
          let r
          try {
            r = el.getBoundingClientRect()
          } catch (error) {
            continue
          }
          if (!r || r.width < 4 || r.height < 4) continue
          painted += 1

          const x = Math.round(r.left + win.scrollX) - 4
          const y = Math.round(r.top + win.scrollY) - 4
          const box = doc.createElement('div')
          box.style.cssText =
            'position:absolute;box-sizing:border-box;border:2px solid #38bdf8;border-radius:8px;' +
            'box-shadow:0 0 0 3px rgba(56,189,248,.22),0 0 24px rgba(56,189,248,.4);' +
            'left:' + x + 'px;top:' + y + 'px;width:' + Math.round(r.width + 8) + 'px;height:' + Math.round(r.height + 8) + 'px;'

          const chip = doc.createElement('span')
          chip.textContent = (c.kind === 'added' ? translate('added') : translate('changed')) + ' · ' + c.key
          chip.style.cssText =
            'position:absolute;left:-2px;top:-28px;white-space:nowrap;background:#38bdf8;color:#031523;' +
            'font:700 12px/1.6 system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif;padding:2px 8px;border-radius:6px;'
          box.appendChild(chip)
          overlay.appendChild(box)

          try {
            const top = r.top + win.scrollY
            if (top < win.scrollY + 40 || top + r.height > win.scrollY + win.innerHeight - 40) {
              el.scrollIntoView({ block: 'center', behavior: 'smooth' })
            }
          } catch (error) {
            void error
          }
        }

        if (painted === 0) return 'painted0 map ' + map.size + ' ch ' + changes.length
        doc.body.appendChild(overlay)

        window.setTimeout(() => {
          try {
            overlay.style.transition = 'opacity .5s'
            overlay.style.opacity = '0'
          } catch (error) {
            void error
          }
          window.setTimeout(() => {
            try {
              overlay.remove()
            } catch (error) {
              void error
            }
          }, 600)
        }, HIGHLIGHT_MS)
        const probe = doc.getElementById(OVERLAY_ID)
        const probeInfo = probe
          ? 'overlay:' + probe.children.length + ' ' + (probe.firstElementChild ? (probe.firstElementChild.style.left + ' ' + probe.firstElementChild.style.width) : '')
          : 'overlay-missing'
        return 'painted ' + painted + ' ' + probeInfo
      } catch (error) {
        return 'ERR ' + String((error && error.message) || error)
      }
    }

    const CSS = [
      '.lb-root{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-layer-0,transparent);color:var(--dsw-alias-label-primary,#e6ebff);font:13px/1.4 system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif}',
      '.lb-bar{display:flex;align-items:center;gap:10px;padding:8px 10px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.12));flex:none;min-height:0}',
      '.lb-title{font-weight:700;white-space:nowrap}',
      '.lb-step{opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}',
      '.lb-ch{color:#38bdf8;font-weight:600}',
      '.lb-ctl{display:flex;gap:6px;margin-left:auto;flex:none}',
      '.lb-btn{height:26px;padding:0 8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.12));background:transparent;color:inherit;font:inherit;cursor:pointer;white-space:nowrap}',
      '.lb-btn:disabled{opacity:.35;cursor:default}',
      '.lb-off{border-color:#38bdf8;color:#38bdf8}',
      '.lb-stage{position:relative;flex:1;min-height:0}',
      '.lb-frame{width:100%;height:100%;border:0;display:block;background:#fff}',
      '.lb-empty{display:flex;align-items:center;justify-content:center;height:100%;opacity:.6}',
      '.lb-jump{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);border:1px solid #38bdf8;background:rgba(7,9,18,.88);color:#7dd3fc;border-radius:999px;padding:6px 14px;font:inherit;cursor:pointer}',
    ].join('')

    /* ---------- the right-sidebar tab body ---------- */

    function BuildPane() {
      const [state, setState] = React.useState(null)
      const stateRef = React.useRef(null)
      stateRef.current = state

      const [viewId, setViewId] = React.useState(null)
      const viewIdRef = React.useRef(null)
      viewIdRef.current = viewId

      const [viewHtml, setViewHtml] = React.useState(null)
      const [follow, setFollow] = React.useState(true)
      const followRef = React.useRef(true)
      followRef.current = follow

      const [playing, setPlaying] = React.useState(false)
      const [changes, setChanges] = React.useState([])
      const changesRef = React.useRef([])
      const cacheRef = React.useRef(new Map())
      const iframeRef = React.useRef(null)

      React.useEffect(() => {
        let stop = false
        const load = async () => {
          try {
            const r = await fetch('/dsh-live-build/state', { cache: 'no-store' })
            if (!r.ok) return
            const j = await r.json()
            if (!stop) setState(j)
          } catch (error) {
            void error
          }
        }
        load()
        const timer = window.setInterval(load, 300)
        return () => {
          stop = true
          window.clearInterval(timer)
        }
      }, [])

      React.useEffect(() => {
        if (!state || !state.count) return
        const cur = viewIdRef.current
        if (cur === null) {
          setViewId(state.lastId)
          return
        }
        if (followRef.current && state.lastId !== cur) setViewId(state.lastId)
      }, [state])

      const getHtml = async (id) => {
        const cache = cacheRef.current
        if (cache.has(id)) return cache.get(id)
        try {
          const r = await fetch('/dsh-live-build/snapshot?id=' + encodeURIComponent(String(id)), { cache: 'no-store' })
          if (!r.ok) return ''
          const j = await r.json()
          cache.set(id, j.html)
          return j.html
        } catch (error) {
          return ''
        }
      }

      React.useEffect(() => {
        let cancelled = false
        if (viewId === null) return undefined
        const run = async () => {
          const html = await getHtml(viewId)
          if (cancelled) return
          const mm = stateRef.current && stateRef.current.meta ? stateRef.current.meta : []
          const i = mm.findIndex((m) => m.id === viewId)
          let prevHtml = null
          if (i > 0) prevHtml = await getHtml(mm[i - 1].id)
          if (cancelled) return
          const cs = prevHtml === null ? [] : diffHtml(prevHtml, html)
          changesRef.current = cs
          setChanges(cs)
          setViewHtml(html)
        }
        run()
        return () => {
          cancelled = true
        }
      }, [viewId])

      React.useEffect(() => {
        if (!playing) return undefined
        const mm = state && state.meta ? state.meta : []
        if (mm.length === 0) {
          setPlaying(false)
          return undefined
        }
        const i = mm.findIndex((m) => m.id === viewIdRef.current)
        const next = i >= 0 && i < mm.length - 1 ? mm[i + 1].id : null
        if (next === null) {
          setPlaying(false)
          return undefined
        }
        const timer = window.setTimeout(() => {
          setViewId(next)
        }, 650)
        return () => window.clearTimeout(timer)
      }, [playing, viewId, state])

      const onFrameLoad = () => {
        const ifr = iframeRef.current
        if (!ifr) return
        try {
          paintOverlay(ifr.contentDocument, changesRef.current)
        } catch (error) {
          void error
        }
      }

      const meta = state && Array.isArray(state.meta) ? state.meta : []
      const idx = meta.findIndex((m) => m.id === viewId)
      const total = meta.length
      const pending = idx >= 0 ? total - idx - 1 : 0
      const current = changes.find((c) => c.kind !== 'removed')

      const toggleFollow = () => {
        if (follow) {
          setPlaying(false)
          setFollow(false)
        } else {
          setFollow(true)
          if (state && state.lastId) setViewId(state.lastId)
        }
      }

      const stepBy = (delta) => {
        const j = idx + delta
        if (j < 0 || j >= total) return
        setPlaying(false)
        setFollow(false)
        setViewId(meta[j].id)
      }

      const replay = () => {
        if (meta.length < 2) return
        setFollow(false)
        setViewId(meta[0].id)
        setPlaying(true)
      }

      const stepText = total > 0 ? fmt(translate('step'), { n: idx + 1, total }) : translate('waitingFirst')
      const changeText = current
        ? (current.kind === 'added' ? translate('added') : translate('changed')) + ' · ' + current.key
        : ''

      return h('div', { className: 'lb-root' },
        h('style', null, CSS),
        h('div', { className: 'lb-bar' },
          h('span', { className: 'lb-title' }, translate('barTitle')),
          h('span', { className: 'lb-step' }, stepText, changeText ? h('span', { className: 'lb-ch' }, ' · ' + changeText) : null),
          h('span', { className: 'lb-ctl' },
            h('button', { type: 'button', className: 'lb-btn' + (follow ? '' : ' lb-off'), title: follow ? translate('pauseTip') : translate('resumeTip'), onClick: toggleFollow }, follow ? translate('pause') : translate('resume')),
            h('button', { type: 'button', className: 'lb-btn', title: translate('prevTip'), disabled: idx <= 0, onClick: () => stepBy(-1) }, translate('prev')),
            h('button', { type: 'button', className: 'lb-btn', title: translate('nextTip'), disabled: idx < 0 || idx >= total - 1, onClick: () => stepBy(1) }, translate('next')),
            h('button', { type: 'button', className: 'lb-btn', title: translate('replayTip'), disabled: total < 2, onClick: replay }, translate('replay'))
          )
        ),
        h('div', { className: 'lb-stage' },
          viewHtml !== null
            ? h('iframe', { ref: iframeRef, className: 'lb-frame', title: translate('frameTitle'), srcDoc: viewHtml, onLoad: onFrameLoad, sandbox: 'allow-scripts allow-same-origin' })
            : h('div', { className: 'lb-empty' }, state && state.exists ? translate('waitingFirst') : translate('waitingFile')),
          pending > 0 && !follow
            ? h('button', { type: 'button', className: 'lb-jump', onClick: () => { setFollow(true); if (state && state.lastId) setViewId(state.lastId) } }, fmt(translate('newVersions'), { n: pending }))
            : null
        )
      )
    }

    return {
      inject: ['slots', 'locale', 'sidebarRightTabs'],
      apply(ctx) {
        translate = ctx.locale.bind(NS)
        ctx.effect(() => ctx.locale.register(NS, { en, zh }))
        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: 'dsh-live-build',
          kind: 'live-build',
          title: () => translate('tabTitle'),
          guide: [{
            id: 'new',
            order: 26,
            title: () => translate('guideTitle'),
            description: () => translate('guideDesc'),
          }],
        }))
        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: 'dsh-live-build',
          locale: NS,
        }, BuildPane)))
      },
    }
  },
})
