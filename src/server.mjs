import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const APP_RESOURCE_URI = 'ui://reply-card/card.html';
const APP_MIME_TYPE = 'text/html;profile=mcp-app';
const VALID_TONES = new Set(['neutral', 'info', 'success', 'warning', 'danger']);
const VALID_CALLOUT_TONES = new Set(['info', 'success', 'warning', 'danger']);

function loadCardHtml() {
  const htmlPath = process.env.REPLY_CARD_HTML || path.join(__dirname, 'card.html');
  if (!fs.existsSync(htmlPath)) {
    throw new Error(`Reply Card UI bundle not found at ${htmlPath}. Run "npm run build" first.`);
  }
  return fs.readFileSync(htmlPath, 'utf8');
}

function cleanStr(val, maxLen = 2000) {
  if (val === null || val === undefined) return '';
  const s = String(val).trim();
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function normalizeCard(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const card = {};

  const title = cleanStr(src.title, 200);
  if (title) card.title = title;

  const subtitle = cleanStr(src.subtitle, 300);
  if (subtitle) card.subtitle = subtitle;

  if (src.badge && typeof src.badge === 'object') {
    const text = cleanStr(src.badge.text, 60);
    if (text) {
      const tone = VALID_TONES.has(src.badge.tone) ? src.badge.tone : 'neutral';
      card.badge = { text, tone };
    }
  }

  if (Array.isArray(src.metrics)) {
    const metrics = src.metrics
      .filter((m) => m && typeof m === 'object')
      .slice(0, 4)
      .map((m) => {
        const label = cleanStr(m.label, 80);
        const value = cleanStr(m.value, 80);
        if (!label && !value) return null;
        const item = { label, value };
        const note = cleanStr(m.note, 120);
        if (note) item.note = note;
        if (VALID_TONES.has(m.tone)) item.tone = m.tone;
        return item;
      })
      .filter(Boolean);
    if (metrics.length > 0) card.metrics = metrics;
  }

  if (Array.isArray(src.kv)) {
    const kv = src.kv
      .filter((row) => row && typeof row === 'object')
      .slice(0, 12)
      .map((row) => {
        const k = cleanStr(row.k, 100);
        const v = cleanStr(row.v, 600);
        if (!k && !v) return null;
        const item = { k, v };
        if (row.mono === true) item.mono = true;
        return item;
      })
      .filter(Boolean);
    if (kv.length > 0) card.kv = kv;
  }

  if (Array.isArray(src.steps)) {
    const steps = src.steps
      .filter((st) => st && typeof st === 'object')
      .slice(0, 12)
      .map((st) => {
        const stTitle = cleanStr(st.title, 200);
        const detail = cleanStr(st.detail, 800);
        if (!stTitle && !detail) return null;
        const item = { title: stTitle };
        if (detail) item.detail = detail;
        if (st.done === true) item.done = true;
        return item;
      })
      .filter(Boolean);
    if (steps.length > 0) card.steps = steps;
  }

  if (src.callout && typeof src.callout === 'object') {
    const text = cleanStr(src.callout.text, 1200);
    const cTitle = cleanStr(src.callout.title, 120);
    if (text || cTitle) {
      const tone = VALID_CALLOUT_TONES.has(src.callout.tone) ? src.callout.tone : 'info';
      card.callout = { tone, text };
      if (cTitle) card.callout.title = cTitle;
    }
  }

  if (Array.isArray(src.actions)) {
    const actions = src.actions
      .filter((a) => a && typeof a === 'object')
      .slice(0, 8)
      .map((a) => {
        const label = cleanStr(a.label, 120);
        if (!label) return null;
        const item = { label };
        const message = cleanStr(a.message, 1000);
        if (message) item.message = message;
        if (a.primary === true) item.primary = true;
        if (a.mode === 'queue' || a.mode === 'send') item.mode = a.mode;
        const openFile = cleanStr(a.openFile, 500);
        if (openFile) item.openFile = openFile;
        const url = cleanStr(a.url, 500);
        if (url && /^https?:\/\//i.test(url)) item.url = url;
        return item;
      })
      .filter(Boolean);
    if (actions.length > 0) card.actions = actions;
  }

  const footer = cleanStr(src.footer, 300);
  if (footer) card.footer = footer;

  return card;
}

const SHOW_REPLY_CARD_TOOL = {
  name: 'show_reply_card',
  title: 'Reply Card',
  description:
    'Render a compact inline reply card with structured summary, steps, callout, and clickable follow-up buttons. Use only when structured layout or next-step buttons genuinely improve clarity.',
  inputSchema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Card title' },
      subtitle: { type: 'string', description: 'Short subtitle under title' },
      badge: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          tone: { type: 'string', enum: ['neutral', 'info', 'success', 'warning', 'danger'] },
        },
        required: ['text'],
      },
      metrics: {
        type: 'array',
        maxItems: 4,
        items: {
          type: 'object',
          properties: {
            label: { type: 'string' },
            value: { type: 'string' },
            note: { type: 'string' },
            tone: { type: 'string', enum: ['neutral', 'info', 'success', 'warning', 'danger'] },
          },
          required: ['label', 'value'],
        },
      },
      kv: {
        type: 'array',
        description: 'Key-value summary rows',
        items: {
          type: 'object',
          properties: {
            k: { type: 'string' },
            v: { type: 'string' },
            mono: { type: 'boolean' },
          },
          required: ['k', 'v'],
        },
      },
      steps: {
        type: 'array',
        description: 'Numbered steps',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            detail: { type: 'string' },
            done: { type: 'boolean' },
          },
          required: ['title'],
        },
      },
      callout: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          text: { type: 'string' },
          tone: { type: 'string', enum: ['info', 'success', 'warning', 'danger'] },
        },
        required: ['text'],
      },
      actions: {
        type: 'array',
        description: 'Clickable follow-up buttons at bottom of card',
        items: {
          type: 'object',
          properties: {
            label: { type: 'string' },
            message: { type: 'string', description: 'Message to send; defaults to label' },
            primary: { type: 'boolean' },
            mode: { type: 'string', enum: ['send', 'queue'] },
            openFile: { type: 'string', description: 'Workspace file path or file:// URI to open in side pane' },
            url: { type: 'string', description: 'External http(s) URL to open' },
          },
          required: ['label'],
        },
      },
      footer: { type: 'string', description: 'Optional compact footer note' },
    },
  },
  _meta: {
    ui: { resourceUri: APP_RESOURCE_URI },
    'ui/resourceUri': APP_RESOURCE_URI,
  },
};

const server = new Server(
  { name: 'reply-card', version: '1.0.0' },
  { capabilities: { tools: {}, resources: {} } },
);

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [
    {
      uri: APP_RESOURCE_URI,
      name: 'Reply Card',
      description: 'Inline Antigravity-themed reply card UI',
      mimeType: APP_MIME_TYPE,
      _meta: { ui: { prefersBorder: false } },
    },
  ],
}));

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  if (request.params.uri !== APP_RESOURCE_URI) {
    throw new Error(`Unknown resource URI: ${request.params.uri}`);
  }
  const html = loadCardHtml();
  return {
    contents: [
      {
        uri: APP_RESOURCE_URI,
        mimeType: APP_MIME_TYPE,
        text: html,
        _meta: { ui: { prefersBorder: false } },
      },
    ],
  };
});

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [SHOW_REPLY_CARD_TOOL],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name !== 'show_reply_card') {
    throw new Error(`Unknown tool: ${request.params.name}`);
  }
  const card = normalizeCard(request.params.arguments);
  return {
    content: [
      {
        type: 'text',
        text: 'Card shown. Keep reply to at most one summary line and do not repeat card fields.',
      },
    ],
    structuredContent: card,
  };
});

const transport = new StdioServerTransport();
await server.connect(transport);
