import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { z } from 'zod';

const app = new App({ name: 'Reply Card', version: '1.0.0' }, {});
const rootEl = document.getElementById('app');

let card = null;
let capabilities = {};
let showSource = false;
let busyIndex = -1;
let sentMap = new Map(); // index -> 'sent' | 'queued' | 'opened' | 'copied'
let statusNote = '';
let statusTimer = null;

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInline(str) {
  const escaped = esc(str);
  return escaped
    .replace(/`([^`\n]+)`/g, '<code class="rc-code">$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br />');
}

function toFileUri(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  if (/^file:\/\//i.test(raw)) return raw;
  const normalized = raw.replace(/\\/g, '/');
  if (/^[a-zA-Z]:\//.test(normalized)) {
    return `file:///${encodeURI(normalized)}`;
  }
  if (normalized.startsWith('/')) {
    return `file://${encodeURI(normalized)}`;
  }
  return `file:///${encodeURI(normalized)}`;
}

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function flashStatus(msg) {
  statusNote = msg;
  render();
  if (statusTimer) clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    if (statusNote === msg) {
      statusNote = '';
      render();
    }
  }, 2400);
}

function applyHostContext(ctx) {
  if (!ctx) return;
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
}

function calloutIconSvg(tone) {
  if (tone === 'success') {
    return '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.25"/><path d="M5.4 8.2 7.2 10l3.6-3.8"/></svg>';
  }
  if (tone === 'warning') {
    return '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.3 14 13H2L8 2.3Z"/><path d="M8 6.3v3.1"/><circle cx="8" cy="11.2" r="0.6" fill="currentColor" stroke="none"/></svg>';
  }
  if (tone === 'danger') {
    return '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.25"/><path d="M5.8 5.8 10.2 10.2M10.2 5.8 5.8 10.2"/></svg>';
  }
  return '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6.25"/><path d="M8 7.2v3.6"/><circle cx="8" cy="5.1" r="0.65" fill="currentColor" stroke="none"/></svg>';
}

async function handleActionClick(idx) {
  if (!card?.actions?.[idx] || busyIndex !== -1) return;
  const action = card.actions[idx];
  const text = action.message || action.label;
  busyIndex = idx;
  render();

  try {
    if (action.openFile) {
      const uri = toFileUri(action.openFile);
      const res = await app.request(
        {
          method: 'com.google.antigravity/toggle-aux-pane',
          params: { tabType: 'fileView', uri },
        },
        z.object({ isError: z.boolean().optional() }).passthrough(),
      );
      if (res?.isError) {
        flashStatus('当前视图无法打开侧栏文件');
      } else {
        sentMap.set(idx, 'opened');
        flashStatus('已在侧栏打开文件');
      }
      return;
    }

    if (action.url) {
      if (capabilities.openLinks) {
        await app.openLink({ url: action.url });
        sentMap.set(idx, 'opened');
        flashStatus('已打开链接');
      } else {
        const ok = await copyText(action.url);
        flashStatus(ok ? '已复制链接' : '当前视图不支持外链');
      }
      return;
    }

    if (action.mode === 'queue') {
      if (capabilities.updateModelContext) {
        await app.updateModelContext({
          content: [{ type: 'text', text }],
        });
        sentMap.set(idx, 'queued');
        flashStatus('已附入下一条消息');
      } else {
        const ok = await copyText(text);
        sentMap.set(idx, 'copied');
        flashStatus(ok ? '已复制内容' : '当前视图不支持附加上下文');
      }
      return;
    }

    if (capabilities.message) {
      await app.sendMessage({
        role: 'user',
        content: [{ type: 'text', text }],
      });
      sentMap.set(idx, 'sent');
      flashStatus('已发送到对话');
    } else {
      const ok = await copyText(text);
      sentMap.set(idx, 'copied');
      flashStatus(ok ? '已复制（当前视图无对话发送权限）' : '当前视图不支持发送消息');
    }
  } catch (err) {
    flashStatus(`操作失败：${err?.message || err}`);
  } finally {
    busyIndex = -1;
    render();
  }
}

function renderHeader(c) {
  if (!c.title && !c.subtitle && !c.badge) return '';
  const badgeHtml = c.badge?.text
    ? `<span class="rc-badge rc-tone-${esc(c.badge.tone || 'neutral')}">${esc(c.badge.text)}</span>`
    : '';
  return `
    <div class="rc-header">
      <div class="rc-header-top">
        ${c.title ? `<h3 class="rc-title">${formatInline(c.title)}</h3>` : '<span></span>'}
        ${badgeHtml}
      </div>
      ${c.subtitle ? `<div class="rc-subtitle">${formatInline(c.subtitle)}</div>` : ''}
    </div>
  `;
}

function renderMetrics(c) {
  if (!Array.isArray(c.metrics) || c.metrics.length === 0) return '';
  const items = c.metrics
    .map((m) => {
      const toneClass = m.tone && m.tone !== 'neutral' ? ` rc-metric-val-${esc(m.tone)}` : '';
      return `
        <div class="rc-metric">
          <div class="rc-metric-label">${esc(m.label)}</div>
          <div class="rc-metric-val${toneClass}">${esc(m.value)}</div>
          ${m.note ? `<div class="rc-metric-note">${formatInline(m.note)}</div>` : ''}
        </div>
      `;
    })
    .join('');
  return `<div class="rc-metrics">${items}</div>`;
}

function renderKv(c) {
  if (!Array.isArray(c.kv) || c.kv.length === 0) return '';
  const rows = c.kv
    .map(
      (row) => `
      <div class="rc-kv-row">
        <div class="rc-kv-k">${esc(row.k)}</div>
        <div class="rc-kv-v${row.mono ? ' rc-mono' : ''}">${formatInline(row.v)}</div>
      </div>
    `,
    )
    .join('');
  return `<div class="rc-kv">${rows}</div>`;
}

function renderSteps(c) {
  if (!Array.isArray(c.steps) || c.steps.length === 0) return '';
  const firstPendingIdx = c.steps.findIndex((s) => !s.done);
  const items = c.steps
    .map((st, idx) => {
      const isDone = st.done === true;
      const isActive = !isDone && idx === firstPendingIdx;
      const badgeClass = isDone ? 'rc-step-num is-done' : isActive ? 'rc-step-num is-active' : 'rc-step-num';
      const badgeInner = isDone ? '✓' : String(idx + 1);
      return `
        <div class="rc-step">
          <div class="${badgeClass}">${badgeInner}</div>
          <div class="rc-step-body">
            <div class="rc-step-title">${formatInline(st.title)}</div>
            ${st.detail ? `<div class="rc-step-detail">${formatInline(st.detail)}</div>` : ''}
          </div>
        </div>
      `;
    })
    .join('');
  return `<div class="rc-steps">${items}</div>`;
}

function renderCallout(c) {
  if (!c.callout) return '';
  const tone = c.callout.tone || 'info';
  return `
    <div class="rc-callout rc-callout-${esc(tone)}">
      <div class="rc-callout-head">
        <span class="rc-callout-icon">${calloutIconSvg(tone)}</span>
        ${c.callout.title ? `<span class="rc-callout-title">${formatInline(c.callout.title)}</span>` : ''}
      </div>
      ${c.callout.text ? `<div class="rc-callout-text">${formatInline(c.callout.text)}</div>` : ''}
    </div>
  `;
}

function renderActions(c) {
  if (!Array.isArray(c.actions) || c.actions.length === 0) return '';
  const btns = c.actions
    .map((a, idx) => {
      const doneState = sentMap.get(idx);
      const isBusy = busyIndex === idx;
      const classes = ['rc-btn'];
      if (a.primary) classes.push('rc-btn-primary');
      if (doneState) classes.push('is-done');
      const suffix = isBusy
        ? ' …'
        : doneState === 'sent'
          ? ' ✓'
          : doneState === 'queued'
            ? ' +✓'
            : doneState === 'opened'
              ? ' ↗'
              : doneState === 'copied'
                ? ' ✓'
                : '';
      return `<button type="button" class="${classes.join(' ')}" data-action-idx="${idx}" ${busyIndex !== -1 ? 'disabled' : ''}>${esc(a.label)}${suffix}</button>`;
    })
    .join('');
  return `<div class="rc-actions">${btns}</div>`;
}

function renderSourceView(c) {
  const formatted = JSON.stringify(c, null, 2);
  return `
    <div class="rc-source-wrap">
      <div class="rc-source-bar">
        <span class="rc-source-label">Card JSON</span>
        <button type="button" class="rc-link-btn" id="rc-copy-src">Copy</button>
      </div>
      <pre class="rc-source-pre">${esc(formatted)}</pre>
    </div>
  `;
}

function render() {
  if (!card) {
    rootEl.innerHTML = '<div class="rc-card rc-loading">Loading card…</div>';
    return;
  }

  const bodyHtml = showSource
    ? renderSourceView(card)
    : [
        renderHeader(card),
        renderMetrics(card),
        renderKv(card),
        renderSteps(card),
        renderCallout(card),
        renderActions(card),
      ]
        .filter(Boolean)
        .join('');

  rootEl.innerHTML = `
    <div class="rc-shell">
      <div class="rc-card">
        ${bodyHtml || '<div class="rc-empty">Empty card</div>'}
      </div>
      <div class="rc-meta-bar">
        <div class="rc-meta-left">
          ${statusNote ? `<span class="rc-status">${esc(statusNote)}</span>` : card.footer ? `<span class="rc-footer">${formatInline(card.footer)}</span>` : ''}
        </div>
        <button type="button" class="rc-link-btn" id="rc-toggle-src">${showSource ? '← Card' : '&lt;&gt; Source'}</button>
      </div>
    </div>
  `;

  rootEl.querySelectorAll('[data-action-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-action-idx'));
      void handleActionClick(idx);
    });
  });

  const toggleBtn = document.getElementById('rc-toggle-src');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      showSource = !showSource;
      render();
    });
  }

  const copyBtn = document.getElementById('rc-copy-src');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const ok = await copyText(JSON.stringify(card, null, 2));
      flashStatus(ok ? '已复制 JSON' : '复制失败');
    });
  }
}

// Register handlers BEFORE connect()
app.ontoolinput = ({ arguments: args }) => {
  if (args && typeof args === 'object' && Object.keys(args).length > 0) {
    card = args;
    sentMap = new Map();
    render();
  }
};

app.ontoolresult = (result) => {
  if (result?.structuredContent && typeof result.structuredContent === 'object') {
    card = result.structuredContent;
    render();
  }
};

app.onhostcontextchanged = (ctx) => {
  applyHostContext(ctx);
};

render();

app
  .connect()
  .then(() => {
    capabilities = app.getHostCapabilities() || {};
    applyHostContext(app.getHostContext());
  })
  .catch((err) => {
    statusNote = `Host connect error: ${err?.message || err}`;
    render();
  });
