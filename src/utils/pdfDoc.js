/* Shared pieces for building the HTML that platform.exportPdf prints (NOTE-12, DIARY-7). Renderer side, no Electron here. */
import { pdfPaginateRuntime } from './pdfPaginate';

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** @font-face rules with the fonts inlined as data URLs (works in dev and over file://; offline). Loaded lazily. */
let fontCss = null;
export const loadFontCss = async () => {
    if (fontCss) return fontCss;
    const { default: faces } = await import('./pdfFonts');
    fontCss = faces;
    return fontCss;
};

/**
 * Strip everything that could run or fetch (the body is the person's own HTML, but the PDF window must stay inert),
 * show link addresses, draw task-list boxes, and keep only embedded (data:) images.
 */
export const cleanBody = (html) => {
    const doc = new DOMParser().parseFromString(`<body>${html || ''}</body>`, 'text/html');
    doc.querySelectorAll('script,style,iframe,object,embed,link,meta,form,input,button,audio,video,svg script').forEach((n) => n.remove());
    doc.querySelectorAll('*').forEach((n) => {
        [...n.attributes].forEach((a) => {
            if (/^on/i.test(a.name) || a.name === 'style' || a.name === 'srcset') n.removeAttribute(a.name);
        });
    });
    doc.querySelectorAll('img').forEach((img) => {
        if (!/^data:image\//i.test(img.getAttribute('src') || '')) {
            const alt = img.getAttribute('alt');
            img.replaceWith(doc.createTextNode(alt ? `[${alt}]` : ''));
        }
    });
    doc.querySelectorAll('a[href]').forEach((a) => {
        const href = a.getAttribute('href') || '';
        const text = a.textContent.trim();
        if (/^(https?:|mailto:)/i.test(href) && text && text.replace(/^https?:\/\//, '') !== href.replace(/^https?:\/\//, '')) {
            const u = doc.createElement('span');
            u.className = 'url';
            u.textContent = ` (${href})`;
            a.after(u);
        }
        a.removeAttribute('href');
        a.classList.add('lnk');
    });
    doc.querySelectorAll('li[data-checked]').forEach((li) => {
        li.classList.add('task');
        const box = doc.createElement('span');
        box.className = `cb ${li.getAttribute('data-checked') === 'true' ? 'on' : ''}`;
        li.prepend(box);
    });
    doc.querySelectorAll('li > label').forEach((l) => l.remove());
    return doc.body.innerHTML;
};

const nonce = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

/** CSS shared by every PDF: reset, A4 page frames, rich-text defaults. Each document adds its own on top. */
export const BASE_CSS = `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: 'Plus Jakarta Sans', system-ui, sans-serif; color: #26221d; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
#src { position: absolute; left: -9999px; top: 0; width: 210mm; }
.page { position: relative; width: 210mm; height: 296.6mm; overflow: hidden; break-after: page; page-break-after: always; }
.page:last-child { break-after: auto; page-break-after: auto; }
.pg-in { position: absolute; overflow: hidden; }
.pg-no { position: absolute; }
.fl-body img, .fl-body figure img { max-width: 100%; max-height: 210mm; object-fit: contain; }
.fl-body figure { margin: 0; }
.fl-body a.lnk { color: #2f6aa3; text-decoration: underline; text-decoration-thickness: 1px; }
.fl-body .url { color: #6d675f; font-size: 0.86em; word-break: break-all; }
.fl-body code { font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 0.88em; }
.fl-body pre { font-family: 'JetBrains Mono', ui-monospace, monospace; white-space: pre-wrap; word-break: break-word; }
.fl-body ul[data-type=taskList] { list-style: none; padding-left: 2px; }
.fl-body li.task { display: flex; gap: 8px; }
.fl-body li.task > div { flex: 1; }
.fl-body li.task p { margin: 0; }
.cb { flex: none; width: 12px; height: 12px; margin-top: 0.3em; border: 1.4px solid #8a8378; border-radius: 3px; position: relative; }
.cb.on { background: #3a8f67; border-color: #3a8f67; }
.cb.on::after { content: ''; position: absolute; left: 3px; top: 0; width: 3px; height: 7px; border: solid #fff; border-width: 0 1.6px 1.6px 0; transform: rotate(45deg); }
.fl-body li.task .cb + div, .fl-body li.task .cb + p { }
`;

/**
 * Wrap sections into a complete printable document.
 * @param {{ title: string, css: string, sections: string, fontCss: string, grid?: number, pno?: 'n'|'of', bodyClass?: string, rules?: string }} o
 */
export const buildPdfHtml = ({ title, css, sections, fontCss: fonts, grid = 0, pno = 'n', bodyClass = '', rules = '' }) => {
    const n = nonce();
    return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; script-src 'nonce-${n}'">
<title>${esc(title)}</title><style>${fonts}${BASE_CSS}${css}</style></head>
<body class="${esc(bodyClass)}" data-grid="${grid}" data-pno="${pno}" data-rules="${esc(rules)}"><div id="src">${sections}</div><div id="out"></div>
<script nonce="${n}">(${pdfPaginateRuntime.toString()})();</script></body></html>`;
};
