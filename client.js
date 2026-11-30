/**
 * Review notes — annotate a previewed file and turn the notes into one
 * review-request message in the composer.
 *
 * Two seats:
 *  - `sidebar.right.tab.document.actions` — the "add note" button inside a
 *    document preview header; it captures the current text selection.
 *  - `shell.overlay` — the note editor dialog that button opens.
 *  - `conversation.composer.dock` — the review panel above the composer that
 *    lists the notes and drafts/sends the request.
 *
 * Notes are browser-only (`localStorage`); the message is the durable record.
 */
window.__ModuleLoader__.load({
  id: 'dsh-review-notes',
  factory(require) {
    'use strict'

    const React = require('react')
    const h = React.createElement

    const NS = 'review-notes'
    const STORAGE_KEY = 'dsh.review-notes.v1'
    const ADDRESS_PREFIX = 'dsh-resource://file/'
    const MAX_QUOTE = 600
    const MAX_NOTE = 2000
    const EMPTY = []

    /* ------------------------------------------------------------------ */
    /* copy                                                                */
    /* ------------------------------------------------------------------ */

    const ZH = {
      'add.label': '＋批注',
      'add.title': '为选中的文字添加审阅批注',
      'editor.title': '新建审阅批注',
      'editor.file': '文件',
      'editor.quote': '选中的原文',
      'editor.quoteEmpty': '没有选中文字，这条批注针对整个文件。',
      'editor.note': '要改什么',
      'editor.notePlaceholder': '例如：这里的数字不对，应该是 21%',
      'editor.kind': '处理方式',
      'editor.save': '保存批注',
      'editor.cancel': '取消',
      'editor.saving': '定位中…',
      'editor.noteRequired': '先写一句要改什么。',
      'editor.saved': '已添加 1 条批注',
      'kind.rewrite': '改写',
      'kind.delete': '删除',
      'kind.insert': '插入',
      'kind.question': '提问',
      'kind.custom': '自定义',
      'editor.customPlaceholder': '这条要做什么，例如：改成对照表 / 拆成两段 / 统一术语',
      'editor.customRequired': '自定义方式：写一下这条要做什么。',
      'panel.title': '审阅批注',
      'panel.count': '{n} 条待处理',
      'panel.open': '展开',
      'panel.close': '收起',
      'panel.empty': '还没有批注。打开一个文件预览，选中要改的文字，再点预览右上角的「＋批注」。',
      'panel.fill': '生成修改指令',
      'panel.fillTitle': '把批注整理成一条修改指令，填入输入框',
      'panel.send': '生成并发送',
      'panel.sendTitle': '生成修改指令并直接发送',
      'panel.drafted': '已填入输入框，确认后发送。',
      'panel.sent': '已生成并发送。',
      'panel.remove': '删除',
      'panel.jump': '跳到位置',
      'panel.clear': '清空全部',
      'panel.sentMark': '已生成',
      'panel.stale': '原文已不在文件中',
      'panel.wholeFile': '整文件',
      'line.single': '第 {n} 行',
      'line.range': '第 {a}-{b} 行',
      'line.after': '第 {n} 行之后',
      'line.unlocated': '位置未定位',
      'msg.unlocatedLine': '  （没有定位到行号：请在文件里搜索上面的原文，只改这一处。）',
      'msg.multi': '  （这段原文在文件里出现 {n} 次；分不清是哪一处就先问我。）',
      'msg.onlyAnswer': '  （这一条只需回答，不要改文件。）',
      'editor.notFound': '这段文字在这个文件里没找到。可能选中的是别处的文字，或者它来自另一个文件。',
      'editor.saveAnyway': '仍然保存',
      'editor.refs': '参考文件',
      'editor.addRef': '＋ 参考文件',
      'editor.refHint': '附上的文件会一起发给 Agent 作参考。',
      'editor.refUp': '上一级',
      'editor.refLoading': '读取中…',
      'editor.refFailed': '读取目录失败',
      'editor.refTruncated': '目录太大，只列出了前一部分',
      'menu.copy': '复制',
      'menu.note': '批注',
      'picker.title': '选择参考文件',
      'picker.search': '输入文件名或路径关键词',
      'picker.hint': '留空则浏览目录；点文件多选，点目录进入。',
      'picker.add': '添加',
      'picker.selected': '已选 {n} 个',
      'picker.empty': '没有匹配的文件',
      'panel.clearSent': '清空已生成',
      'panel.confirmClear': '再点一次清空',
      'panel.restore': '恢复为待处理',
      'msg.header': '## 审阅批注（{n} 条）',
      'msg.intro': '请只改下面指出的位置，其余内容保持不变。行号可能因上一轮修改而漂移，请以「原文」重新定位；找不到原文时先问我，不要猜。每条改完用一句话回执。',
      'msg.quote': '原文',
      'msg.note': '批注',
      'msg.refs': '参考文件',
      'msg.staleLine': '（这条原文在文件中已找不到，可能已经改过；找不到就跳过并告诉我。）',
    }

    const EN = {
      'add.label': '+ Note',
      'add.title': 'Add a review note to the selected text',
      'editor.title': 'New review note',
      'editor.file': 'File',
      'editor.quote': 'Selected text',
      'editor.quoteEmpty': 'Nothing selected, so this note covers the whole file.',
      'editor.note': 'What to change',
      'editor.notePlaceholder': 'For example: this number is wrong, it should be 21%',
      'editor.kind': 'Change',
      'editor.save': 'Save note',
      'editor.cancel': 'Cancel',
      'editor.saving': 'Locating…',
      'editor.noteRequired': 'Write what should change first.',
      'editor.saved': 'Added 1 note',
      'kind.rewrite': 'Rewrite',
      'kind.delete': 'Delete',
      'kind.insert': 'Insert',
      'kind.question': 'Question',
      'kind.custom': 'Custom',
      'editor.customPlaceholder': 'What this one should do, for example: turn into a comparison table',
      'editor.customRequired': 'Describe what this custom change should do.',
      'panel.title': 'Review notes',
      'panel.count': '{n} open',
      'panel.open': 'Show',
      'panel.close': 'Hide',
      'panel.empty': 'No notes yet. Open a file preview, select the text to change, then click "+ Note" in the preview header.',
      'panel.fill': 'Draft the request',
      'panel.fillTitle': 'Turn the notes into one request in the composer',
      'panel.send': 'Draft and send',
      'panel.sendTitle': 'Draft the request and send it right away',
      'panel.drafted': 'Drafted in the composer; press Enter to send.',
      'panel.sent': 'Drafted and sent.',
      'panel.remove': 'Delete',
      'panel.jump': 'Show in file',
      'panel.clear': 'Clear all',
      'panel.sentMark': 'Drafted',
      'panel.stale': 'The quoted text is gone',
      'panel.wholeFile': 'Whole file',
      'line.single': 'line {n}',
      'line.range': 'lines {a}-{b}',
      'line.after': 'after line {n}',
      'line.unlocated': 'location not resolved',
      'msg.unlocatedLine': '  (No line number: search the file for the quoted text above and change only that one place.)',
      'msg.multi': '  (This quoted text appears {n} times in the file; ask me when you cannot tell which one.)',
      'msg.onlyAnswer': '  (Answer this one only; change nothing in the file.)',
      'editor.notFound': 'That text is not in this file. The selection may come from somewhere else, or from another file.',
      'editor.saveAnyway': 'Save anyway',
      'editor.refs': 'Reference files',
      'editor.addRef': '+ Reference file',
      'editor.refHint': 'Attached files are sent to the agent with this note.',
      'editor.refUp': 'Up one level',
      'editor.refLoading': 'Reading…',
      'editor.refFailed': 'Could not read the directory',
      'editor.refTruncated': 'The directory is large; only the first entries are listed',
      'menu.copy': 'Copy',
      'menu.note': 'Add note',
      'picker.title': 'Choose reference files',
      'picker.search': 'Type a file name or a path fragment',
      'picker.hint': 'Empty search browses directories; click a file to select, a directory to enter.',
      'picker.add': 'Add',
      'picker.selected': '{n} selected',
      'picker.empty': 'No matching files',
      'panel.clearSent': 'Clear drafted',
      'panel.confirmClear': 'Click again to clear',
      'panel.restore': 'Move back to pending',
      'msg.header': '## Review notes ({n})',
      'msg.intro': 'Change only the places listed below and keep everything else as it is. Line numbers may have drifted since the last edit, so re-locate each spot by its quoted text; ask me instead of guessing when the quote is missing. Reply with one line per note when you are done.',
      'msg.quote': 'Original',
      'msg.note': 'Note',
      'msg.refs': 'Reference files',
      'msg.staleLine': '(The quoted text is no longer in the file, so it may already be handled; skip it and tell me if you cannot find it.)',
    }

    /* ------------------------------------------------------------------ */
    /* store                                                              */
    /* ------------------------------------------------------------------ */

    const state = {
      db: loadDb(),
      composer: null,
      menu: null,
      picker: null,
      listeners: new Set(),
    }

    function loadDb() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY)
        if (!raw) return { version: 1, sessions: {} }
        const parsed = JSON.parse(raw)
        if (!parsed || parsed.version !== 1 || !parsed.sessions
          || typeof parsed.sessions !== 'object' || Array.isArray(parsed.sessions)) {
          return { version: 1, sessions: {} }
        }
        const sessions = {}
        for (const key of Object.keys(parsed.sessions)) {
          const list = parsed.sessions[key]
          if (Array.isArray(list)) sessions[key] = list.filter(note => note && typeof note.path === 'string')
        }
        return { version: 1, sessions }
      } catch (error) {
        return { version: 1, sessions: {} }
      }
    }

    function persist() {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.db))
      } catch (error) {
        /* storage unavailable: the notes stay for this page lifetime only */
      }
    }

    function emit() {
      for (const listener of state.listeners) {
        try {
          listener()
        } catch (error) {
          /* a failing subscriber must not break the others */
        }
      }
    }

    function commit() {
      persist()
      emit()
    }

    function subscribe(listener) {
      state.listeners.add(listener)
      return () => state.listeners.delete(listener)
    }

    function notesOf(sessionId) {
      const list = state.db.sessions[sessionId]
      return Array.isArray(list) ? list : EMPTY
    }

    function putNotes(sessionId, list) {
      if (list.length === 0) delete state.db.sessions[sessionId]
      else state.db.sessions[sessionId] = list
      commit()
    }

    function addNote(sessionId, note) {
      const list = notesOf(sessionId)
      putNotes(sessionId, list.concat([note]))
    }

    function removeNote(sessionId, id) {
      putNotes(sessionId, notesOf(sessionId).filter(note => note.id !== id))
    }

    function markSent(sessionId, ids) {
      const stamps = new Set(ids)
      putNotes(sessionId, notesOf(sessionId).map(note => (
        stamps.has(note.id) ? { ...note, sentAt: new Date().toISOString() } : note
      )))
    }

    function clearNotes(sessionId) {
      putNotes(sessionId, [])
    }

    function clearSent(sessionId) {
      putNotes(sessionId, notesOf(sessionId).filter(note => !note.sentAt))
    }

    function restoreNote(sessionId, id) {
      putNotes(sessionId, notesOf(sessionId).map(note => (
        note.id === id ? { ...note, sentAt: null } : note
      )))
    }

    function newId() {
      return 'rn_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
    }

    /* ------------------------------------------------------------------ */
    /* addresses, text, anchors                                           */
    /* ------------------------------------------------------------------ */

    function encodeSegment(segment) {
      return encodeURIComponent(segment).replace(/%3A/gi, ':')
    }

    /** Mirrors `sessionFileAddress` from @deepseek-ai/dsh-util-workspace-path. */
    function sessionFileAddress(sessionId, path) {
      const normalized = String(path).replace(/\\/g, '/').replace(/^(?:\.\/)+/, '')
      const encoded = normalized.split('/').map(encodeSegment).join('/')
      return ADDRESS_PREFIX + 'session/' + encodeSegment(String(sessionId)) + '/' + encoded
    }

    function escapeRegExp(text) {
      return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    }

    /**
     * Read a whole text file page by page.
     * @returns the joined text, or null when the file cannot be read as text.
     */
    async function readFileText(remote, sessionId, path, signal) {
      if (!remote || !remote.workspaceFiles) return null
      const pages = []
      let offset = 1
      let total = 0
      for (let index = 0; index < 200; index += 1) {
        const result = await remote.workspaceFiles.read(sessionId, path, { offset }, signal)
        if (!result || result.ok !== true) return null
        const page = result.value
        if (!page || typeof page.text !== 'string') return null
        pages.push(page.text)
        total += page.text.length
        if (page.eof || !(page.lines > 0) || total > 8 * 1024 * 1024) break
        offset += page.lines
      }
      return pages.join('\n')
    }

    /** Locate a quoted selection in the file text; returns 1-based lines and match count. */
    function locateQuote(text, quote) {
      const words = String(quote).split(/\s+/).filter(Boolean).slice(0, 40)
      if (words.length === 0) return null
      const pattern = new RegExp(words.map(escapeRegExp).join('\\s+'), 'g')
      const first = pattern.exec(text)
      if (!first) return null
      let count = 1
      while (count < 50 && pattern.exec(text) !== null) count += 1
      const start = first.index
      const end = start + first[0].length
      return {
        line: text.slice(0, start).split('\n').length,
        endLine: text.slice(0, end).split('\n').length,
        count,
      }
    }

    function quoteStillPresent(text, quote) {
      if (!text) return true
      const words = String(quote).split(/\s+/).filter(Boolean).slice(0, 40)
      if (words.length === 0) return true
      return new RegExp(words.map(escapeRegExp).join('\\s+')).test(text)
    }

    function captureSelection() {
      try {
        const selection = window.getSelection()
        const value = selection ? String(selection).replace(/\s+/g, ' ').trim() : ''
        return value.length > MAX_QUOTE ? value.slice(0, MAX_QUOTE) : value
      } catch (error) {
        return ''
      }
    }

    /* ------------------------------------------------------------------ */
    /* message                                                            */
    /* ------------------------------------------------------------------ */

    function rangeLabel(note, t) {
      if (typeof note.line === 'number') {
        if (note.kind === 'insert') {
          const at = typeof note.endLine === 'number' ? note.endLine : note.line
          return t('line.after', { n: at })
        }
        if (typeof note.endLine === 'number' && note.endLine > note.line) {
          return t('line.range', { a: note.line, b: note.endLine })
        }
        return t('line.single', { n: note.line })
      }
      return note.quote ? t('line.unlocated') : t('panel.wholeFile')
    }

    function kindLabel(note, t) {
      const action = typeof note.action === 'string' ? note.action.trim() : ''
      if (action !== '') return action
      return t('kind.' + note.kind)
    }

    function groupByPath(notes) {
      const groups = new Map()
      for (const note of notes) {
        const list = groups.get(note.path)
        if (list) list.push(note)
        else groups.set(note.path, [note])
      }
      return Array.from(groups.entries())
    }

    function buildRequest(notes, t, stale) {
      const lines = [t('msg.header', { n: notes.length }), '', t('msg.intro')]
      for (const entry of groupByPath(notes)) {
        lines.push('', '### `' + String(entry[0]).replace(/\\/g, '/') + '`')
        entry[1].forEach((note, index) => {
          lines.push('')
          lines.push('- ' + (index + 1) + '. ' + rangeLabel(note, t) + ' · ' + kindLabel(note, t))
          if (note.quote) lines.push('  ' + t('msg.quote') + '：' + note.quote)
          const body = String(note.note).split('\n')
            .map((part, partIndex) => (partIndex === 0 ? part : '  ' + part))
            .join('\n')
          lines.push('  ' + t('msg.note') + '：' + body)
          if (Array.isArray(note.refs) && note.refs.length > 0) {
            lines.push('  ' + t('msg.refs') + '：' + note.refs
              .map(ref => '`' + String(ref).replace(/\\/g, '/') + '`')
              .join('、'))
          }
          if (note.kind === 'question') lines.push(t('msg.onlyAnswer'))
          if (typeof note.line !== 'number' && note.quote) lines.push(t('msg.unlocatedLine'))
          else if (typeof note.count === 'number' && note.count > 1) lines.push(t('msg.multi', { n: note.count }))
          if (stale.has(note.id)) lines.push('  ' + t('msg.staleLine'))
        })
      }
      return lines.join('\n')
    }

    /* ------------------------------------------------------------------ */
    /* shared hooks and styles                                            */
    /* ------------------------------------------------------------------ */

    function useStoreSnapshot(read) {
      const [revision, setRevision] = React.useState(0)
      React.useEffect(() => subscribe(() => setRevision(value => value + 1)), [])
      return read(revision)
    }

    /** Shown only when the host did not synthesize the `t` seat. */
    function fallbackTranslate(key) {
      return key
    }

    const STYLE = `
.rn-btn{appearance:none;border:1px solid transparent;background:transparent;color:inherit;font:inherit;line-height:1.4;cursor:pointer;border-radius:8px;padding:3px 8px;display:inline-flex;align-items:center;gap:6px;min-height:24px}
.rn-btn:hover{background:var(--dsw-alias-card-fill-hover,rgba(127,127,127,.14))}
.rn-btn:focus-visible{outline:2px solid var(--dsw-alias-border-selected,rgba(80,120,200,.7));outline-offset:1px}
.rn-btn[disabled]{opacity:.5;cursor:default}
.rn-icon{width:24px;height:24px;padding:0;justify-content:center;font-size:13px}
.rn-badge{font-variant-numeric:tabular-nums;opacity:.75;font-size:12px}
.rn-dock{display:flex;flex-direction:column;gap:8px;margin:0 0 8px;font-size:13px;box-sizing:border-box;padding:0 var(--dsh-composer-side-clearance,16px)}
.rn-bar{display:flex;align-items:center;gap:8px;width:100%;max-width:var(--dsh-composer-card-max-width);margin:0 auto;box-sizing:border-box;border:1px solid var(--dsw-alias-border-selected,rgba(127,127,127,.28));border-radius:12px;background:var(--dsw-alias-card-fill,rgba(127,127,127,.08));padding:4px 6px 4px 10px}
.rn-grow{display:flex;align-items:center;gap:8px;min-width:0;flex:1 1 auto}
.rn-grow-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rn-badge{font-variant-numeric:tabular-nums;opacity:.75;font-size:12px}
.rn-pipe{opacity:.3;font-size:12px;flex:none;user-select:none}
.rn-spacer{flex:1 1 auto}
.rn-panel{border:1px solid var(--dsw-alias-border-selected,rgba(127,127,127,.24));border-radius:12px;background:var(--dsw-alias-card-fill,rgba(127,127,127,.06));padding:8px;max-height:260px;overflow:auto;width:100%;max-width:var(--dsh-composer-card-max-width);margin:0 auto;box-sizing:border-box}
.rn-expand{border:0;background:transparent;color:inherit;font:inherit;font-size:12px;line-height:1.4;opacity:.8;cursor:pointer;padding:2px 6px;border-radius:6px;flex:none}
.rn-expand:hover{opacity:1;background:var(--dsw-alias-card-fill-hover,rgba(127,127,127,.14))}
.rn-link{border:0;background:transparent;color:inherit;font:inherit;font-size:11px;opacity:.6;cursor:pointer;padding:2px 4px;border-radius:6px;flex:none}
.rn-link:hover{opacity:1;background:var(--dsw-alias-card-fill-hover,rgba(127,127,127,.14))}
.rn-panel-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 2px 6px}
.rn-panel-title{font-size:11px;font-weight:600;opacity:.65;letter-spacing:.02em}
.rn-file{margin:6px 2px 2px;font-size:12px;opacity:.7;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rn-note{display:flex;gap:8px;padding:6px;border-radius:8px}
.rn-note:hover{background:var(--dsw-alias-card-fill-hover,rgba(127,127,127,.10))}
.rn-note-main{flex:1 1 auto;min-width:0}
.rn-meta{display:flex;gap:6px;align-items:center;font-size:11px;opacity:.72;margin-bottom:2px}
.rn-quote{font-size:12px;opacity:.78;margin:0 0 2px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;white-space:normal;word-break:break-word}
.rn-text{white-space:normal;word-break:break-word;line-height:1.5}
.rn-actions{display:flex;gap:2px;align-items:flex-start;opacity:.7}
.rn-note:hover .rn-actions{opacity:1}
.rn-sep{width:1px;align-self:stretch;background:var(--dsw-alias-border-selected,rgba(127,127,127,.28));margin:2px 0}
.rn-tag{font-size:11px;padding:0 6px;border-radius:999px;background:var(--dsw-alias-card-tile-fill,rgba(127,127,127,.16))}
.rn-empty{opacity:.8;line-height:1.6}
.rn-overlay{position:fixed;inset:var(--dsh-frame-chrome-top,0) 0 0;z-index:1000;background:var(--dsw-alias-bg-mask-1,rgba(15,18,22,.32));display:flex;align-items:center;justify-content:center;padding:max(24px,var(--dsh-frame-overlay-top,24px)) 24px;pointer-events:auto}
.rn-dialog{width:min(420px,100%);max-height:min(80vh,620px);display:flex;flex-direction:column;gap:10px;border-radius:16px;padding:16px;background:var(--dsw-alias-bg-layer-2,var(--dsw-alias-card-fill,#fff));color:var(--dsw-alias-label-primary,inherit);box-shadow:0 18px 48px rgba(0,0,0,.28);border:1px solid var(--dsw-alias-border-selected,rgba(127,127,127,.28))}
.rn-dialog h2{margin:0;font-size:15px;font-weight:600}
.rn-field{display:flex;flex-direction:column;gap:4px;font-size:12px}
.rn-field label{opacity:.7;font-weight:600}
.rn-pre{margin:0;padding:8px 10px;border-radius:8px;background:var(--dsw-alias-card-tile-fill,rgba(127,127,127,.12));font-size:12px;line-height:1.5;max-height:96px;overflow:auto;white-space:pre-wrap;word-break:break-word}
.rn-textarea{font:inherit;font-size:13px;line-height:1.5;color:inherit;background:transparent;border:1px solid var(--dsw-alias-border-selected,rgba(127,127,127,.4));border-radius:8px;padding:8px;resize:vertical;min-height:84px}
.rn-input{font:inherit;font-size:13px;line-height:1.5;color:inherit;background:transparent;border:1px solid var(--dsw-alias-border-selected,rgba(127,127,127,.4));border-radius:8px;padding:6px 8px;margin-top:8px;width:100%;box-sizing:border-box}
.rn-textarea:focus-visible{outline:2px solid var(--dsw-alias-border-selected,rgba(80,120,200,.7));outline-offset:1px}
.rn-kinds{display:flex;gap:6px;flex-wrap:wrap}
.rn-pill{border:1px solid var(--dsw-alias-border-selected,rgba(127,127,127,.35));background:transparent;color:inherit;font:inherit;font-size:12px;border-radius:999px;padding:3px 10px;cursor:pointer}
.rn-pill[aria-checked="true"]{background:var(--dsw-alias-button-primary-fill,rgba(80,120,200,.16));border-color:var(--dsw-focus-ring-color,var(--dsw-alias-border-selected,rgba(80,120,200,.7)));color:var(--dsw-alias-label-on-color,inherit);font-weight:600}
.rn-pill[disabled]{opacity:.4;cursor:default}
.rn-row{display:flex;gap:8px;align-items:center;justify-content:flex-end}
.rn-primary{border:1px solid var(--dsw-alias-button-primary-fill,rgba(80,120,200,.7));background:var(--dsw-alias-button-primary-fill,rgba(80,120,200,.16));border-radius:8px;font:inherit;font-size:13px;color:var(--dsw-alias-label-on-color,inherit);padding:5px 12px;cursor:pointer}
.rn-primary[disabled]{opacity:.5;cursor:default}
.rn-note-sent{opacity:.55}
.rn-error{color:var(--dsw-alias-state-error-primary,#c0392b);font-size:12px}
.rn-hint{font-size:11px;opacity:.7}
.rn-menu{position:fixed;z-index:1001;background:var(--dsw-alias-bg-layer-2,var(--dsw-alias-card-fill,#fff));color:var(--dsw-alias-label-primary,inherit);border:1px solid var(--dsw-alias-border-selected,rgba(127,127,127,.28));border-radius:10px;padding:4px;box-shadow:0 10px 28px rgba(0,0,0,.24);display:flex;flex-direction:column;gap:2px;font-size:13px;pointer-events:auto}
.rn-menu-item{text-align:left;border:0;background:transparent;color:inherit;font:inherit;font-size:13px;padding:6px 10px;border-radius:6px;cursor:pointer}
.rn-menu-item:hover{background:var(--dsw-alias-card-fill-hover,rgba(127,127,127,.14))}
.rn-refs{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.rn-ref{display:inline-flex;align-items:center;gap:4px;max-width:100%;border:1px solid var(--dsw-alias-border-selected,rgba(127,127,127,.28));border-radius:8px;padding:2px 4px 2px 8px;font-size:12px;background:var(--dsw-alias-card-tile-fill,rgba(127,127,127,.1))}
.rn-ref-name{max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:rtl;text-align:left}
.rn-ref-x{border:0;background:transparent;color:inherit;cursor:pointer;font-size:12px;line-height:1;padding:2px 3px;border-radius:4px;opacity:.7}
.rn-ref-x:hover{opacity:1;background:var(--dsw-alias-card-fill-hover,rgba(127,127,127,.16))}
.rn-ref-add{border:1px dashed var(--dsw-alias-border-selected,rgba(127,127,127,.4));background:transparent;color:inherit;font:inherit;font-size:12px;border-radius:8px;padding:2px 8px;cursor:pointer;opacity:.85}
.rn-ref-add:hover{opacity:1;background:var(--dsw-alias-card-fill-hover,rgba(127,127,127,.12))}
.rn-picker{margin-top:6px;border:1px solid var(--dsw-alias-border-selected,rgba(127,127,127,.24));border-radius:10px;padding:6px;background:var(--dsw-alias-card-fill,rgba(127,127,127,.06))}
.rn-picker-head{display:flex;align-items:center;gap:6px;padding:0 2px 4px}
.rn-picker-path{flex:1 1 auto;font-size:11px;opacity:.7;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:rtl;text-align:left}
.rn-picker-list{max-height:300px;overflow:auto;display:flex;flex-direction:column;gap:2px}
.rn-picker-item{flex:0 0 auto;text-align:left;border:0;background:transparent;color:inherit;font:inherit;font-size:12px;line-height:1.6;padding:5px 8px;border-radius:6px;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rn-picker-item:hover{background:var(--dsw-alias-card-fill-hover,rgba(127,127,127,.14))}
.rn-picker-item[aria-selected="true"]{background:var(--dsw-alias-card-fill-hover,rgba(80,120,200,.16));font-weight:600}
`

    function Styles() {
      return h('style', { 'data-review-notes': '1' }, STYLE)
    }

    /* ------------------------------------------------------------------ */
    /* add-note button (document preview header)                          */
    /* ------------------------------------------------------------------ */

    function AddNoteButton(props) {
      const { absolutePath, sessionId, addTo } = props
      const t = props.t || fallbackTranslate
      const hostRef = React.useRef(null)

      React.useEffect(() => {
        const node = hostRef.current
        if (!node) return undefined
        const host = node.closest('[data-sidebar-right-tab]')
        if (!host) return undefined
        const onContextMenu = (event) => {
          if (!host.contains(event.target)) return
          const selection = window.getSelection()
          if (!selection || selection.isCollapsed) return
          const quote = captureSelection()
          if (quote === '') return
          event.preventDefault()
          openMenu({
            x: event.clientX,
            y: event.clientY,
            quote,
            path: absolutePath,
            sessionId,
          })
        }
        document.addEventListener('contextmenu', onContextMenu, true)
        return () => document.removeEventListener('contextmenu', onContextMenu, true)
      }, [absolutePath, sessionId])

      if (!absolutePath || !sessionId) return null
      const label = t('add.label')
      return h(React.Fragment, null,
        h(Styles, null),
        h('button', {
          ref: hostRef,
          type: 'button',
          className: 'rn-btn rn-icon',
          title: t('add.title'),
          'aria-label': label,
          onMouseDown: (event) => {
            // Keep the text selection alive: focusing the button would
            // collapse it before the click handler reads it.
            event.preventDefault()
          },
          onClick: (event) => {
            event.preventDefault()
            addTo({ path: absolutePath, sessionId, quote: captureSelection() })
          },
        },
        h('svg', {
          width: 16,
          height: 16,
          viewBox: '0 0 16 16',
          'aria-hidden': 'true',
          focusable: 'false',
        },
        h('path', {
          d: 'M3.1 2.6h9.8a1.7 1.7 0 0 1 1.7 1.7v6a1.7 1.7 0 0 1-1.7 1.7H8.3l-3 2.2v-2.2H3.1a1.7 1.7 0 0 1-1.7-1.7v-6a1.7 1.7 0 0 1 1.7-1.7Z',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.3',
          'stroke-linejoin': 'round',
        }),
        h('path', {
          d: 'M8 5.2v4.6M5.7 7.5h4.6',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.3',
          'stroke-linecap': 'round',
        }))))
    }

    /* ------------------------------------------------------------------ */
    /* note editor overlay                                                */
    /* ------------------------------------------------------------------ */

    function NoteEditor(props) {
      const payload = useStoreSnapshot(() => state.composer)
      const [note, setNote] = React.useState('')
      const [kind, setKind] = React.useState('rewrite')
      const [action, setAction] = React.useState('')
      const [refs, setRefs] = React.useState([])
      const [busy, setBusy] = React.useState(false)
      const [error, setError] = React.useState('')
      const [confirm, setConfirm] = React.useState(false)
      const t = props.t || fallbackTranslate
      const readText = props.readText

      React.useEffect(() => {
        setNote('')
        setKind('rewrite')
        setAction('')
        setRefs([])
        setError('')
        setBusy(false)
        setConfirm(false)
      }, [payload && payload.id])

      React.useEffect(() => {
        if (!payload) return undefined
        const previous = typeof document !== 'undefined' ? document.activeElement : null
        return () => {
          try {
            if (previous && typeof previous.focus === 'function') previous.focus()
          } catch (focusError) {
            /* the trigger may be gone */
          }
        }
      }, [payload && payload.id])

      if (!payload) return null

      const close = () => { state.composer = null; emit() }
      const noQuote = !payload.quote

      const pickReferences = () => {
        if (typeof props.openPicker !== 'function') return
        props.openPicker({
          sessionId: payload.sessionId,
          startPath: payload.path,
          onPick: (paths) => {
            setRefs(list => {
              const next = list.slice()
              for (const path of paths) if (!next.includes(path)) next.push(path)
              return next
            })
          },
        })
      }

      const save = async () => {
        if (busy) return
        const body = note.trim()
        if (body === '') { setError(t('editor.noteRequired')); return }
        const actionText = action.trim()
        if (kind === 'custom' && actionText === '') { setError(t('editor.customRequired')); return }
        setBusy(true)
        setError('')
        let located = null
        let readable = false
        try {
          if (typeof readText === 'function') {
            const text = await readText(payload.sessionId, payload.path, new AbortController().signal)
            if (text) {
              readable = true
              located = locateQuote(text, payload.quote)
            }
          }
        } catch (readError) {
          located = null
        }
        if (readable && payload.quote && !located && !confirm) {
          setBusy(false)
          setConfirm(true)
          setError(t('editor.notFound'))
          return
        }
        if (!state.composer || state.composer.id !== payload.id) { setBusy(false); return }
        addNote(payload.sessionId, {
          id: newId(),
          path: payload.path,
          quote: payload.quote || '',
          note: body.slice(0, MAX_NOTE),
          kind,
          action: kind === 'custom' ? actionText : '',
          line: located ? located.line : null,
          endLine: located ? located.endLine : null,
          count: located ? located.count : 0,
          refs: refs.slice(0, 20),
          created: new Date().toISOString(),
          sentAt: null,
        })
        setBusy(false)
        close()
      }

      return h(React.Fragment, null,
        h(Styles, null),
        h('div', {
          className: 'rn-overlay',
          role: 'presentation',
          onPointerDown: (event) => { if (event.target === event.currentTarget) close() },
        },
        h('div', {
          className: 'rn-dialog',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': t('editor.title'),
          onKeyDown: (event) => {
            if (event.key === 'Escape') { event.stopPropagation(); close() }
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); void save() }
          },
        },
        h('h2', null, t('editor.title')),
        h('div', { className: 'rn-field' },
          h('label', null, t('editor.file')),
          h('div', { className: 'rn-pre' }, payload.path)),
        h('div', { className: 'rn-field' },
          h('label', null, t('editor.quote')),
          payload.quote
            ? h('div', { className: 'rn-pre' }, payload.quote)
            : h('div', { className: 'rn-hint' }, t('editor.quoteEmpty'))),
        h('div', { className: 'rn-field' },
          h('label', { htmlFor: 'rn-note-input' }, t('editor.note')),
          h('textarea', {
            id: 'rn-note-input',
            className: 'rn-textarea',
            autoFocus: true,
            maxLength: MAX_NOTE,
            placeholder: t('editor.notePlaceholder'),
            value: note,
            onChange: (event) => setNote(event.target.value),
          })),
        h('div', { className: 'rn-field' },
          h('label', null, t('editor.refs')),
          h('div', { className: 'rn-refs' },
            refs.map(ref => h('span', { key: ref, className: 'rn-ref' },
              h('span', { className: 'rn-ref-name', title: ref }, ref),
              h('button', {
                type: 'button',
                className: 'rn-ref-x',
                title: t('panel.remove'),
                'aria-label': t('panel.remove'),
                onClick: () => setRefs(list => list.filter(item => item !== ref)),
              }, '✕'))),
            h('button', {
              type: 'button',
              className: 'rn-ref-add',
              onClick: pickReferences,
            }, t('editor.addRef'))),
          h('div', { className: 'rn-hint' }, t('editor.refHint'))),
        h('div', { className: 'rn-field' },
          h('label', null, t('editor.kind')),
          h('div', { className: 'rn-kinds', role: 'radiogroup', 'aria-label': t('editor.kind') },
            ['rewrite', 'delete', 'insert', 'question', 'custom'].map(value => (
              h('button', {
                key: value,
                type: 'button',
                role: 'radio',
                className: 'rn-pill',
                'aria-checked': kind === value ? 'true' : 'false',
                disabled: noQuote && (value === 'delete' || value === 'insert'),
                onClick: () => setKind(value),
              }, t('kind.' + value))
            ))),
          kind === 'custom'
            ? h('input', {
              type: 'text',
              className: 'rn-input',
              maxLength: 120,
              autoFocus: true,
              placeholder: t('editor.customPlaceholder'),
              value: action,
              onChange: (event) => setAction(event.target.value),
            })
            : null),
        error === '' ? null : h('div', { className: 'rn-error' }, error),
        h('div', { className: 'rn-row' },
          h('button', { type: 'button', className: 'rn-btn', onClick: close }, t('editor.cancel')),
          h('button', { type: 'button', className: 'rn-primary', disabled: busy, onClick: () => { void save() } },
            busy ? t('editor.saving') : (confirm ? t('editor.saveAnyway') : t('editor.save')))))
      ))
    }

    /* ------------------------------------------------------------------ */
    /* reference file picker                                              */
    /* ------------------------------------------------------------------ */

    function FilePicker(props) {
      const payload = useStoreSnapshot(() => state.picker)
      const t = props.t || fallbackTranslate
      const [query, setQuery] = React.useState('')
      const [results, setResults] = React.useState([])
      const [dir, setDir] = React.useState(null)
      const [selected, setSelected] = React.useState([])
      const [error, setError] = React.useState('')
      const [loading, setLoading] = React.useState(false)

      const payloadId = payload && payload.id

      React.useEffect(() => {
        setQuery('')
        setResults([])
        setDir(null)
        setSelected([])
        setError('')
        setLoading(false)
      }, [payloadId])

      const loadDir = React.useCallback(async (relativePath) => {
        if (!payload) return
        const fileDirectory = String(payload.startPath || '').replace(/\\/g, '/').replace(/\/[^/]*$/, '')
        const apiPath = relativePath === ''
          ? ((typeof props.cwdOf === 'function' ? props.cwdOf(payload.sessionId) : '') || fileDirectory)
          : relativePath
        if (!apiPath) {
          setError(t('editor.refFailed'))
          return
        }
        setLoading(true)
        try {
          if (typeof props.listFiles !== 'function') {
            setLoading(false)
            setError(t('editor.refFailed'))
            return
          }
          const result = await props.listFiles(payload.sessionId, apiPath)
          setLoading(false)
          if (!result || result.ok !== true) {
            const code = result && result.error && result.error.code ? ' (' + result.error.code + ')' : ''
            setError(t('editor.refFailed') + code)
            setDir(null)
            return
          }
          const listing = result.value || {}
          setError('')
          setDir({
            path: typeof listing.path === 'string' ? listing.path : relativePath,
            entries: (listing.entries || []).slice(0, 300),
            truncated: listing.truncated === true,
          })
        } catch (readError) {
          setLoading(false)
          setError(t('editor.refFailed'))
          setDir(null)
        }
      }, [payloadId, t])

      React.useEffect(() => {
        if (!payload) return undefined
        if (query.trim() !== '') return undefined
        void loadDir('')
        return undefined
      }, [payloadId, query])

      React.useEffect(() => {
        if (!payload) return undefined
        const text = query.trim()
        if (text === '') { setResults([]); return undefined }
        let cancelled = false
        const timer = window.setTimeout(() => {
          if (typeof props.searchFiles !== 'function') {
            setError(t('editor.refFailed'))
            return
          }
          setLoading(true)
          Promise.resolve(props.searchFiles(payload.sessionId, text)).then(result => {
            if (cancelled) return
            setLoading(false)
            if (!result || result.ok !== true) {
              const code = result && result.error && result.error.code ? ' (' + result.error.code + ')' : ''
              setError(t('editor.refFailed') + code)
              setResults([])
              return
            }
            setError('')
            setResults((result.value.matches || []).slice(0, 120))
          }).catch(() => {
            if (cancelled) return
            setLoading(false)
            setError(t('editor.refFailed'))
          })
        }, 220)
        return () => { cancelled = true; window.clearTimeout(timer) }
      }, [query, payloadId])

      if (!payload) return null

      const toggle = (path) => {
        setSelected(list => (list.includes(path) ? list.filter(item => item !== path) : list.concat([path])))
      }

      const searching = query.trim() !== ''
      const rows = []
      if (searching) {
        for (const match of results) {
          const path = match.path
          const isSelected = selected.includes(path)
          rows.push(h('button', {
            key: 'search:' + path,
            type: 'button',
            className: 'rn-picker-item',
            'aria-selected': isSelected ? 'true' : 'false',
            title: path,
            onClick: () => toggle(path),
          }, (isSelected ? '✓ ' : '· ') + path))
        }
      } else if (dir !== null) {
        for (const entry of dir.entries) {
          const childPath = dir.path === '' ? entry.name : dir.path + '/' + entry.name
          const isDirectory = entry.type === 'directory'
          const isSelected = selected.includes(childPath)
          rows.push(h('button', {
            key: 'dir:' + childPath,
            type: 'button',
            className: 'rn-picker-item',
            'aria-selected': isSelected ? 'true' : 'false',
            title: childPath,
            onClick: () => {
              if (isDirectory) { void loadDir(childPath); return }
              toggle(childPath)
            },
          }, (isDirectory ? '▸ ' : (isSelected ? '✓ ' : '· ')) + entry.name))
        }
      }

      const finish = () => {
        if (typeof payload.onPick === 'function' && selected.length > 0) payload.onPick(selected)
        closePicker()
      }

      return h(React.Fragment, null,
        h(Styles, null),
        h('div', {
          className: 'rn-overlay',
          role: 'presentation',
          onPointerDown: (event) => { if (event.target === event.currentTarget) closePicker() },
        },
        h('div', {
          className: 'rn-dialog',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': t('picker.title'),
          onKeyDown: (event) => {
            if (event.key === 'Escape') { event.stopPropagation(); closePicker() }
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); finish() }
          },
        },
        h('h2', null, t('picker.title')),
        h('input', {
          type: 'text',
          className: 'rn-input',
          autoFocus: true,
          placeholder: t('picker.search'),
          value: query,
          onChange: (event) => setQuery(event.target.value),
        }),
        searching ? null : h('div', { className: 'rn-picker-head' },
          h('button', {
            type: 'button',
            className: 'rn-link',
            disabled: dir === null || dir.path === '',
            onClick: () => { if (dir !== null) void loadDir(dir.path.split('/').slice(0, -1).join('/')) },
          }, '..'),
          h('span', { className: 'rn-picker-path', title: dir ? dir.path : '' }, '/' + (dir ? dir.path : '')),
          loading ? h('span', { className: 'rn-hint' }, t('editor.refLoading')) : null),
        h('div', { className: 'rn-hint' }, t('picker.hint')),
        error === '' ? null : h('div', { className: 'rn-error' }, error),
        rows.length === 0
          ? h('div', { className: 'rn-hint' }, searching ? t('picker.empty') : '')
          : h('div', { className: 'rn-picker-list' }, rows),
        h('div', { className: 'rn-row' },
          h('span', { className: 'rn-hint' }, t('picker.selected', { n: selected.length })),
          h('button', { type: 'button', className: 'rn-btn', onClick: closePicker }, t('editor.cancel')),
          h('button', {
            type: 'button',
            className: 'rn-primary',
            disabled: selected.length === 0,
            onClick: finish,
          }, t('picker.add'))))))
    }

    /* ------------------------------------------------------------------ */
    /* selection context menu                                             */
    /* ------------------------------------------------------------------ */

    function SelectionMenu(props) {
      const payload = useStoreSnapshot(() => state.menu)
      const t = props.t || fallbackTranslate
      const menuRef = React.useRef(null)

      React.useEffect(() => {
        if (!payload) return undefined
        const onDown = (event) => {
          if (menuRef.current && menuRef.current.contains(event.target)) return
          closeMenu()
        }
        const onKey = (event) => { if (event.key === 'Escape') closeMenu() }
        const onScroll = () => closeMenu()
        window.addEventListener('pointerdown', onDown, true)
        window.addEventListener('keydown', onKey, true)
        window.addEventListener('scroll', onScroll, true)
        window.addEventListener('resize', onScroll)
        return () => {
          window.removeEventListener('pointerdown', onDown, true)
          window.removeEventListener('keydown', onKey, true)
          window.removeEventListener('scroll', onScroll, true)
          window.removeEventListener('resize', onScroll)
        }
      }, [payload && payload.id])

      if (!payload) return null

      const width = 132
      const viewWidth = typeof window === 'undefined' ? 1024 : window.innerWidth
      const viewHeight = typeof window === 'undefined' ? 768 : window.innerHeight
      const left = Math.max(8, Math.min(payload.x, viewWidth - width - 8))
      const top = Math.max(8, Math.min(payload.y, viewHeight - 92))

      const copy = async () => {
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(payload.quote)
          }
        } catch (error) {
          /* the browser may refuse clipboard access */
        }
        closeMenu()
      }

      const annotate = () => {
        const next = { path: payload.path, sessionId: payload.sessionId, quote: payload.quote }
        closeMenu()
        openComposer(next)
      }

      return h(React.Fragment, null,
        h(Styles, null),
        h('div', {
          ref: menuRef,
          className: 'rn-menu',
          role: 'menu',
          style: { left: left + 'px', top: top + 'px', width: width + 'px' },
        },
        h('button', {
          type: 'button',
          role: 'menuitem',
          className: 'rn-menu-item',
          onClick: () => { void copy() },
        }, t('menu.copy')),
        h('button', {
          type: 'button',
          role: 'menuitem',
          className: 'rn-menu-item',
          onClick: annotate,
        }, t('menu.note'))))
    }

    /* ------------------------------------------------------------------ */
    /* review panel (composer dock)                                       */
    /* ------------------------------------------------------------------ */

    function ReviewDock(props) {
      const { sessionId, inputActions, readText, jump } = props
      const t = props.t || fallbackTranslate
      const notes = useStoreSnapshot(() => notesOf(sessionId))
      const [open, setOpen] = React.useState(false)
      const [busy, setBusy] = React.useState(false)
      const [message, setMessage] = React.useState('')
      const [confirmClear, setConfirmClear] = React.useState(false)

      const pending = notes.filter(note => !note.sentAt)
      const sent = notes.filter(note => note.sentAt)

      React.useEffect(() => {
        setMessage('')
        setConfirmClear(false)
      }, [sessionId])

      React.useEffect(() => {
        if (!confirmClear) return undefined
        const timer = window.setTimeout(() => setConfirmClear(false), 4000)
        return () => window.clearTimeout(timer)
      }, [confirmClear])

      if (!Array.isArray(notes) || notes.length === 0) return null

      const draft = async () => {
        const list = pending
        if (list.length === 0) return ''
        setBusy(true)
        setMessage('')
        const stale = new Set()
        if (typeof readText === 'function') {
          try {
            for (const entry of groupByPath(list)) {
              const first = entry[1][0]
              const text = await readText(sessionId, first.path, new AbortController().signal)
              if (!text) continue
              for (const note of entry[1]) {
                if (note.quote && !quoteStillPresent(text, note.quote)) stale.add(note.id)
              }
            }
          } catch (readError) {
            /* stale detection is best effort */
          }
        }
        const text = buildRequest(list, t, stale)
        setBusy(false)
        return text
      }

      const fill = async () => {
        const text = await draft()
        if (text === '' || !inputActions || typeof inputActions.setDraft !== 'function') return
        inputActions.setDraft(text)
        markSent(sessionId, pending.map(note => note.id))
        setMessage(t('panel.drafted'))
      }

      const send = async () => {
        const text = await draft()
        if (text === '' || !inputActions || typeof inputActions.setDraft !== 'function') return
        inputActions.setDraft(text)
        markSent(sessionId, pending.map(note => note.id))
        try {
          inputActions.submit()
          setMessage(t('panel.sent'))
        } catch (error) {
          setMessage(t('panel.drafted'))
        }
      }

      const rows = []
      const pushRows = (list, dimmed) => {
        for (const entry of groupByPath(list)) {
          rows.push(h('div', {
            key: (dimmed ? 'sent:' : 'todo:') + entry[0],
            className: 'rn-file',
            title: entry[0],
          }, entry[0]))
          for (const note of entry[1]) {
            rows.push(h('div', {
              key: note.id,
              className: dimmed ? 'rn-note rn-note-sent' : 'rn-note',
            },
            h('div', { className: 'rn-note-main' },
              h('div', { className: 'rn-meta' },
                h('span', null, rangeLabel(note, t)),
                h('span', null, '·'),
                h('span', null, kindLabel(note, t)),
                note.sentAt ? h('span', { className: 'rn-tag' }, t('panel.sentMark')) : null),
              note.quote ? h('div', { className: 'rn-quote' }, note.quote) : null,
              h('div', { className: 'rn-text' }, note.note)),
            h('div', { className: 'rn-actions' },
              typeof note.line === 'number'
                ? h('button', {
                  type: 'button',
                  className: 'rn-btn',
                  title: t('panel.jump'),
                  'aria-label': t('panel.jump'),
                  onClick: () => { if (typeof jump === 'function') jump(sessionId, note.path, note) },
                }, '↗')
                : null,
              h('button', {
                type: 'button',
                className: 'rn-btn',
                title: t('panel.remove'),
                'aria-label': t('panel.remove'),
                onClick: () => removeNote(sessionId, note.id),
              }, '✕'),
              dimmed
                ? h('button', {
                  type: 'button',
                  className: 'rn-btn',
                  title: t('panel.restore'),
                  'aria-label': t('panel.restore'),
                  onClick: () => restoreNote(sessionId, note.id),
                }, '↺')
                : null)))
          }
        }
      }
      pushRows(pending, false)
      pushRows(sent, true)

      return h(React.Fragment, null,
        h(Styles, null),
        h('div', { className: 'rn-dock' },
          open
            ? h('div', { className: 'rn-panel', role: 'region', 'aria-label': t('panel.title') },
              h('div', { className: 'rn-panel-head' },
                h('span', { className: 'rn-panel-title' }, t('panel.title')),
                sent.length === 0 ? null : h('button', {
                  type: 'button',
                  className: 'rn-link',
                  onClick: () => {
                    if (!confirmClear) { setConfirmClear(true); return }
                    clearSent(sessionId)
                    setConfirmClear(false)
                    setMessage('')
                  },
                }, confirmClear ? t('panel.confirmClear') : t('panel.clearSent'))),
              rows)
            : null,
          h('div', { className: 'rn-bar' },
            h('span', { className: 'rn-grow' },
              h('span', { className: 'rn-grow-text', title: t('panel.title') },
                t('panel.title'),
                ' · ',
                h('span', { className: 'rn-badge' }, t('panel.count', { n: pending.length })),
                message ? h('span', { className: 'rn-hint' }, ' — ' + message) : null),
              h('span', { className: 'rn-pipe' }, '|'),
              h('button', {
                type: 'button',
                className: 'rn-expand',
                'aria-expanded': open ? 'true' : 'false',
                onClick: () => setOpen(value => !value),
              }, open ? t('panel.close') : t('panel.open'))),
            h('button', {
              type: 'button',
              className: 'rn-btn',
              disabled: busy || !inputActions || pending.length === 0,
              onClick: () => { void fill() },
            }, busy ? t('editor.saving') : t('panel.fill')),
            h('button', {
              type: 'button',
              className: 'rn-primary',
              disabled: busy || !inputActions || pending.length === 0,
              onClick: () => { void send() },
            }, t('panel.send')))))
    }

    /* ------------------------------------------------------------------ */
    /* plugin                                                             */
    /* ------------------------------------------------------------------ */

    function openComposer(payload) {
      state.composer = { ...payload, id: newId() }
      emit()
    }

    function openMenu(payload) {
      state.menu = { ...payload, id: newId() }
      emit()
    }

    function closeMenu() {
      if (state.menu === null) return
      state.menu = null
      emit()
    }

    function openPicker(payload) {
      state.picker = { ...payload, id: newId() }
      emit()
    }

    function closePicker() {
      if (state.picker === null) return
      state.picker = null
      emit()
    }

    async function jumpTo(ctx, readText, sessionId, path, note) {
      let line = note && typeof note.line === 'number' ? note.line : null
      if (note && note.quote && typeof readText === 'function') {
        try {
          const text = await readText(sessionId, path, new AbortController().signal)
          if (text) {
            const located = locateQuote(text, note.quote)
            if (located) line = located.line
          }
        } catch (readError) {
          /* keep the stored line */
        }
      }
      try {
        const address = sessionFileAddress(sessionId, path)
        if (typeof line === 'number' && line > 0) ctx.sidebarRight.openResource(address, { params: { line } })
        else ctx.sidebarRight.openResource(address, {})
      } catch (error) {
        /* no registered preview type claims this address: nothing to jump to */
      }
    }

    return {
      inject: ['slots', 'locale', 'sidebarRight', 'sessions', 'remote', 'remote.workspaceFiles'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh: ZH, en: EN }), 'review-notes: dictionaries')

        const readText = (sessionId, path, signal) =>
          readFileText(ctx.remote, sessionId, path, signal)

        const listFiles = (sessionId, path) =>
          ctx.remote.workspaceFiles.list(sessionId, path, new AbortController().signal)

        const searchFiles = (sessionId, query) =>
          ctx.remote.workspaceFiles.search(sessionId, {
            query,
            excludedPaths: [],
            includeHidden: false,
            respectGitignore: true,
          }, new AbortController().signal)

        // `list` rejects an empty path, so the workspace root is named by the
        // Session's working directory, exactly as the file tree does.
        const cwdOf = (sessionId) => {
          try {
            const snapshot = ctx.sessions.list.getSnapshot()
            const session = snapshot && snapshot.byId ? snapshot.byId[sessionId] : undefined
            return session && typeof session.cwd === 'string' ? session.cwd : ''
          } catch (error) {
            return ''
          }
        }

        ctx.slots.inject('sidebar.right.tab.document.actions', () => ctx.slots.register({
          name: 'sidebar.right.tab.document.actions',
          id: 'review-notes',
          locale: NS,
          inject: () => ({
            readText,
            addTo: payload => openComposer(payload),
          }),
        }, AddNoteButton))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'review-notes.editor',
          locale: NS,
          inject: () => ({ readText, openPicker }),
        }, NoteEditor))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'review-notes.picker',
          locale: NS,
          inject: () => ({ listFiles, cwdOf, searchFiles }),
        }, FilePicker))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'review-notes.menu',
          locale: NS,
        }, SelectionMenu))

        ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
          name: 'conversation.input.dock',
          id: 'review-notes',
          order: 30,
          locale: NS,
          inject: () => ({
            readText,
            jump: (sessionId, path, note) => { void jumpTo(ctx, readText, sessionId, path, note) },
          }),
        }, ReviewDock))
      },
    }
  },
})
