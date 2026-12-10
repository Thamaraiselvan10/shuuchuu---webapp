/* NOTE-12: a note as a clean A4 PDF (title, date, labels, body; 20 mm margin; page numbers). */
import { format } from 'date-fns';
import { buildPdfHtml, cleanBody, esc, loadFontCss } from './pdfDoc';

const CSS = `
body { font-size: 14px; line-height: 1.65; }
.pg-in { left: 20mm; top: 20mm; width: 170mm; height: 250mm; }
.pg-no { left: 0; right: 0; bottom: 10mm; text-align: center; font-size: 10.5px; color: #8a8378; letter-spacing: 0.04em; }
.fl-body .nh h1 { font-size: 28px; line-height: 1.2; font-weight: 800; margin: 0 0 6px; letter-spacing: -0.01em; overflow-wrap: anywhere; }
.fl-body .nh .meta { font-size: 12px; color: #7a7469; margin: 0 0 10px; }
.fl-body .nh .labels { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 14px; }
.fl-body .nh .labels span { font-size: 11px; font-weight: 600; padding: 2px 10px; border-radius: 999px; background: #e9eff6; color: #335a82; }
.fl-body .nh hr { border: 0; border-top: 1px solid #dcd6cb; margin: 0 0 18px; }
.fl-body { overflow-wrap: anywhere; }
.fl-body p { margin: 0 0 10px; }
.fl-body h1, .fl-body h2, .fl-body h3 { line-height: 1.3; margin: 18px 0 8px; font-weight: 700; }
.fl-body h1 { font-size: 22px; } .fl-body h2 { font-size: 18px; } .fl-body h3 { font-size: 15.5px; }
.fl-body ul, .fl-body ol { margin: 0 0 10px; padding-left: 22px; }
.fl-body li { margin: 0 0 3px; }
.fl-body li > p { margin: 0; }
.fl-body blockquote { margin: 0 0 12px; padding: 4px 0 4px 14px; border-left: 3px solid #c9c2b4; color: #5d574d; }
.fl-body pre { margin: 0 0 12px; padding: 10px 12px; background: #f3f1ec; border-radius: 8px; font-size: 11.5px; line-height: 1.5; }
.fl-body img { border-radius: 6px; margin: 4px 0 10px; }
.fl-body hr { border: 0; border-top: 1px solid #dcd6cb; margin: 14px 0; }
.fl-body mark { background: #fbe9a6; }
`;

/** note: { title, content, created_at, updated_at, labelIds }, labelNames: string[]. Resolves a ready-to-print HTML string. */
export const buildNotePdfHtml = async (note, labelNames = []) => {
    const fonts = await loadFontCss();
    const when = (v) => { try { return format(new Date(v), 'EEE, d MMM yyyy'); } catch { return ''; } };
    const created = when(note.created_at);
    const edited = when(note.updated_at);
    const title = (note.title || '').trim() || 'Untitled note';
    const meta = [created && `Created ${created}`, edited && edited !== created && `Edited ${edited}`].filter(Boolean).join(' · ');
    const sections = `<section data-page="note">
<div class="fl-head nh"><h1>${esc(title)}</h1>${meta ? `<p class="meta">${esc(meta)}</p>` : '<p class="meta"></p>'}
${labelNames.length ? `<div class="labels">${labelNames.map((l) => `<span>${esc(l)}</span>`).join('')}</div>` : ''}<hr></div>
<div class="fl-body">${cleanBody(note.content)}</div></section>`;
    return buildPdfHtml({ title, css: CSS, sections, fontCss: fonts, pno: 'of' });
};

export const notePdfName = (note) => `${(note.title || '').trim() || 'Untitled note'}.pdf`;
