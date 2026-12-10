/* DIARY-7: the diary as a printed journal (cover, one entry per page on ruled cream paper, drawn mood, stickers,
   handwritten date). Pure string building; the decrypted text only ever goes to the hidden PDF window and the file the
   person saves (platform.exportPdf). Never log it, never send it anywhere. */
import { format, parseISO } from 'date-fns';
import { buildPdfHtml, cleanBody, esc, loadFontCss } from './pdfDoc';
import { MOODS_ART } from '../data/stickerArtA';
import { stickerSvg } from '../data/stickerArt';
import { moodOf } from '../data/diaryData';

const MOOD_ART = { 1: 'overwhelmed', 2: 'sad', 3: 'calm', 4: 'happy', 5: 'excited' };
const moodSvg = (score) => {
    const a = MOODS_ART.find(m => m.id === MOOD_ART[Math.round(score)]);
    return a ? stickerSvg(a.id) : '';
};

const CSS = `
body { font-size: 14px; }
.page { background: #fbf6ec; }
.page::after { content: ''; position: absolute; left: 22mm; top: 0; bottom: 0; width: 1.4px; background: #e9a3a3; }
.page.cover::after { display: none; }
.pg-in { left: 28mm; top: 22mm; width: 166mm; height: 960px; }
.pg-no { right: 16mm; bottom: 13mm; font-family: 'Caveat', cursive; font-size: 19px; color: #9b8f7c; }
body.plain .page { background: #fff; }
body.plain .page::after { display: none; }
.dh { position: relative; }
.dh-date { height: 60px; line-height: 60px; font-family: 'Caveat', cursive; font-weight: 700; font-size: 38px; color: #4a3a2c; white-space: nowrap; overflow: hidden; padding-right: 64px; }
.dh-mood { position: absolute; right: 0; top: 4px; width: 50px; height: 50px; transform: rotate(6deg); }
.dh-title { font-family: 'Caveat', cursive; font-weight: 600; font-size: 27px; line-height: 30px; color: #3a2f26; overflow-wrap: anywhere; }
.dh-prompt { font-size: 12.5px; line-height: 30px; font-style: italic; color: #7a6b58; }
.dh-meta { font-size: 11.5px; line-height: 30px; color: #8a7d69; letter-spacing: 0.02em; }
.fl-body { font-size: 14px; line-height: 30px; color: #3a332c; overflow-wrap: anywhere; }
.fl-body p, .fl-body li, .fl-body blockquote { margin: 0; }
.fl-body h1, .fl-body h2, .fl-body h3 { margin: 0; font-size: 16px; line-height: 30px; font-weight: 700; }
.fl-body ul, .fl-body ol { margin: 0; padding-left: 22px; }
.fl-body li > p { margin: 0; }
.fl-body blockquote { padding-left: 14px; border-left: 3px solid #d9b8a0; color: #6b5d4c; }
.fl-body pre { margin: 0; padding: 0; font-size: 12px; line-height: 30px; color: #4a4036; }
.fl-body img { display: block; border-radius: 4px; margin: 4px 0; }
.fl-body hr { border: 0; border-top: 1.5px dashed #cdbfa8; margin: 14px 0; }
.stk { position: absolute; pointer-events: none; }
.stk svg { display: block; filter: drop-shadow(1.5px 0 0 #fff) drop-shadow(-1.5px 0 0 #fff) drop-shadow(0 1.5px 0 #fff) drop-shadow(0 -1.5px 0 #fff) drop-shadow(0 3px 3px rgba(60, 40, 20, 0.3)); }
.stk img { width: 100%; height: 100%; object-fit: contain; filter: drop-shadow(0 3px 3px rgba(60, 40, 20, 0.3)); }
.stk .em { display: block; text-align: center; line-height: 1; font-family: 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif; }
.page.cover .pg-in { left: 0; top: 0; width: 210mm; height: 296.6mm; }
.cv { position: relative; width: 210mm; height: 296.6mm; display: flex; flex-direction: column; align-items: center; padding: 40mm 24mm 0; text-align: center; background: linear-gradient(#fbf6ec 0 58%, #efe3cc 100%); }
.cv::before { content: ''; position: absolute; left: 14mm; top: 14mm; right: 14mm; bottom: 14mm; border: 1.5px solid #d9c6a6; border-radius: 6mm; }
.page.cover .cv h1 { margin: 0; font-family: 'Caveat', cursive; font-weight: 700; font-size: 92px; line-height: 1; color: #4a3a2c; }
.page.cover .cv .by { margin: 10px 0 0; font-family: 'Caveat', cursive; font-size: 34px; color: #7a6650; }
.page.cover .cv .rng { margin: 34mm 0 0; font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase; color: #8a7a64; }
.page.cover .cv .art { position: absolute; left: 30mm; right: 30mm; bottom: 38mm; }
body.plain .cv { background: #fff; }
body.plain .cv::before { border-color: #ddd; }
`;

const COVER_ART = `<svg viewBox="0 0 400 200" width="100%" xmlns="http://www.w3.org/2000/svg"><g stroke="#6b5440" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
<circle cx="318" cy="46" r="22" fill="#ffe08a"/><path d="M0 200V150q60 -40 130 -10t140 -6t130 14v52z" fill="#c8dfb8"/><path d="M0 200v-26q70 -34 150 -8t150 -2q60 6 100 -6v42z" fill="#a9cfa0"/>
<path d="M200 166v-46" fill="none"/><path d="M200 130q-34 2 -38 -32q30 -4 38 32z" fill="#8bd18a"/><path d="M200 122q32 0 40 -28q-32 -4 -40 28z" fill="#6cc58a"/>
<path d="M120 80l3 8l8 3l-8 3l-3 8l-3 -8l-8 -3l8 -3z" fill="#ffd54a"/><path d="M92 40l2 5l5 2l-5 2l-2 5l-2 -5l-5 -2l5 -2z" fill="#a8d8ff"/><path d="M270 96l2 5l5 2l-5 2l-2 5l-2 -5l-5 -2l5 -2z" fill="#ffb3d1"/></g></svg>`;

const stickerHtml = (p, photos) => {
    const size = Math.max(24, Math.min(320, Number(p.size) || 80));
    const style = `left:${Math.max(0, Math.min(100, Number(p.x) || 0))}%;top:${Math.max(0, Number(p.y) || 0)}px;width:${size}px;height:${size}px;transform:translate(-50%,-50%) rotate(${Number(p.rot) || 0}deg)`;
    let inner = '';
    if (p.kind === 'art') inner = stickerSvg(p.value);
    else if (p.kind === 'emoji') inner = `<span class="em" style="font-size:${Math.round(size * 0.78)}px">${esc(p.value)}</span>`;
    else if (p.kind === 'photo') {
        const ph = photos.find(x => x.id === p.value);
        if (!ph || !/^data:image\//.test(ph.src || '')) return '';
        inner = `<img src="${esc(ph.src)}" alt="">`;
    }
    return inner ? `<div class="stk" style="${style}">${inner}</div>` : '';
};

const entrySection = (e, photos) => {
    const m = moodOf(e.mood_score);
    const date = (() => { try { return format(parseISO(e.entry_date), 'EEEE, d MMMM yyyy'); } catch { return e.entry_date; } })();
    const meta = [e.emotions?.length ? e.emotions.join(', ') : '', e.tags?.length ? e.tags.map(t => `#${t}`).join(' ') : ''].filter(Boolean).join('   ·   ');
    return `<section data-page="entry"><div class="fl-head dh"><div class="dh-date">${esc(date)}</div>${m ? `<div class="dh-mood" title="${esc(m.label)}">${moodSvg(e.mood_score)}</div>` : ''}
${e.title ? `<div class="dh-title">${esc(e.title)}</div>` : ''}${e.prompt ? `<div class="dh-prompt">${esc(e.prompt)}</div>` : ''}${meta ? `<div class="dh-meta">${esc(meta)}</div>` : ''}</div>
<div class="fl-body">${cleanBody(e.content)}</div>
<div class="fl-float">${(e.stickers || []).map(p => stickerHtml(p, photos)).join('')}</div></section>`;
};

/**
 * @param {{ entries: object[], photos?: object[], name?: string, plain?: boolean }} o  entries are already decrypted and unlocked.
 */
export const buildDiaryPdfHtml = async ({ entries, photos = [], name = '', plain = false }) => {
    const fonts = await loadFontCss();
    const list = [...entries].sort((a, b) => a.entry_date.localeCompare(b.entry_date));
    const fmt = (d) => { try { return format(parseISO(d), 'd MMM yyyy'); } catch { return d; } };
    const range = list.length ? (list[0].entry_date === list[list.length - 1].entry_date ? fmt(list[0].entry_date) : `${fmt(list[0].entry_date)} to ${fmt(list[list.length - 1].entry_date)}`) : '';
    const cover = `<section data-page="cover" data-nopno="1"><div class="fl-head cv"><h1>My diary</h1>${name ? `<p class="by">by ${esc(name)}</p>` : ''}
<p class="rng">${esc(range)}${list.length ? ` &nbsp;·&nbsp; ${list.length} ${list.length === 1 ? 'entry' : 'entries'}` : ''}</p><div class="art">${COVER_ART}</div></div></section>`;
    return buildPdfHtml({
        title: 'My diary', css: CSS, fontCss: fonts, grid: 30, pno: 'n', bodyClass: plain ? 'plain' : '', rules: plain ? '' : '#d3dbe5',
        sections: cover + list.map(e => entrySection(e, photos)).join(''),
    });
};
