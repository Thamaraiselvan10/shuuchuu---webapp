/* Diary export: Markdown or a standalone HTML page. Pure functions. */
import { format, parseISO } from 'date-fns';
import { moodOf, FORMATS } from '../data/diaryData';

const decode = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Small HTML -> Markdown for the editor's output (headings, emphasis, lists, quotes, code, links). */
export const htmlToMarkdown = (html) => {
    let s = String(html || '');
    s = s.replace(/<figure[^>]*data-sketch[^>]*>[\s\S]*?<\/figure>/gi, '\n\n*[sketch]*\n\n');
    s = s.replace(/<img[^>]*>/gi, '*[image]*');
    s = s.replace(/<pre[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>/gi, (_, c) => `\n\n\`\`\`\n${decode(c.replace(/<[^>]+>/g, ''))}\n\`\`\`\n\n`);
    s = s.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, t) => `\n\n${'#'.repeat(Number(n) + 1)} ${t}\n\n`);
    s = s.replace(/<li[^>]*data-checked="true"[^>]*>([\s\S]*?)<\/li>/gi, (_, t) => `\n- [x] ${t}`);
    s = s.replace(/<li[^>]*data-checked="false"[^>]*>([\s\S]*?)<\/li>/gi, (_, t) => `\n- [ ] ${t}`);
    s = s.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (_, inner) => { let i = 0; return `\n${inner.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (__, t) => `\n${++i}. ${t}`)}\n`; });
    s = s.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, t) => `\n- ${t}`);
    s = s.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, t) => `\n\n> ${t.replace(/<\/?p[^>]*>/gi, ' ').trim()}\n\n`);
    s = s.replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, '**$2**');
    s = s.replace(/<(em|i)>([\s\S]*?)<\/\1>/gi, '*$2*');
    s = s.replace(/<(s|strike)>([\s\S]*?)<\/\1>/gi, '~~$2~~');
    s = s.replace(/<code>([\s\S]*?)<\/code>/gi, '`$1`');
    s = s.replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)');
    s = s.replace(/<hr[^>]*>/gi, '\n\n---\n\n');
    s = s.replace(/<\/p>|<br\s*\/?>/gi, '\n\n').replace(/<p[^>]*>/gi, '');
    s = s.replace(/<label>[\s\S]*?<\/label>/gi, '');
    s = decode(s.replace(/<[^>]+>/g, ''));
    return s.replace(/\n{3,}/g, '\n\n').trim();
};

const head = (e) => {
    const m = moodOf(e.mood_score);
    const date = format(parseISO(e.entry_date), 'EEEE, d MMMM yyyy');
    return { date, mood: m ? `${m.emoji} ${m.label}` : '', type: FORMATS.find(f => f.id === e.entry_type)?.label || '' };
};

export const buildMarkdown = (entries) => {
    const list = [...entries].sort((a, b) => a.entry_date.localeCompare(b.entry_date));
    const parts = [`# My diary`, `Exported from Shuuchuu on ${format(new Date(), 'd MMMM yyyy')}. ${list.length} entries.`];
    for (const e of list) {
        const h = head(e);
        parts.push(`\n---\n\n## ${h.date}${h.mood ? ` · ${h.mood}` : ''}`);
        const meta = [h.type, e.emotions?.length ? `Feelings: ${e.emotions.join(', ')}` : '', e.tags?.length ? `Tags: ${e.tags.map(t => `#${t}`).join(' ')}` : ''].filter(Boolean);
        if (meta.length) parts.push(`*${meta.join(' · ')}*`);
        if (e.title) parts.push(`### ${e.title}`);
        if (e.prompt) parts.push(`> ${e.prompt}`);
        const body = htmlToMarkdown(e.content);
        if (body) parts.push(body);
    }
    return parts.join('\n\n') + '\n';
};

export const buildHtml = (entries) => {
    const list = [...entries].sort((a, b) => a.entry_date.localeCompare(b.entry_date));
    const items = list.map(e => {
        const h = head(e);
        const m = moodOf(e.mood_score);
        return `<article>
<header><h2>${esc(h.date)}</h2>${m ? `<span class="mood" style="background:${m.color}">${esc(h.mood)}</span>` : ''}</header>
<p class="meta">${esc([h.type, e.emotions?.join(', '), e.tags?.map(t => `#${t}`).join(' ')].filter(Boolean).join(' · '))}</p>
${e.title ? `<h3>${esc(e.title)}</h3>` : ''}${e.prompt ? `<blockquote class="prompt">${esc(e.prompt)}</blockquote>` : ''}
<div class="body">${e.content || ''}</div>
</article>`;
    }).join('\n');
    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>My diary</title>
<style>
body{font-family:Georgia,'Times New Roman',serif;background:#f6f2ea;color:#2b2622;margin:0;padding:40px 16px;line-height:1.7}
main{max-width:720px;margin:0 auto}
h1{font-size:34px;margin:0 0 4px}.sub{color:#7a6f64;margin:0 0 30px;font-family:system-ui,sans-serif;font-size:14px}
article{background:#fffdf8;border:1px solid #e8dfd2;border-radius:10px;padding:26px 30px;margin:0 0 22px;box-shadow:0 10px 30px -22px rgba(60,40,20,.4)}
article header{display:flex;align-items:center;justify-content:space-between;gap:12px}
h2{font-size:20px;margin:0}.mood{font-family:system-ui,sans-serif;font-size:13px;font-weight:700;color:#1d1d1d;padding:3px 10px;border-radius:999px}
.meta{font-family:system-ui,sans-serif;font-size:12.5px;color:#8a7f73;margin:4px 0 12px}
blockquote{margin:12px 0;padding:4px 14px;border-left:3px solid #c9b79f;color:#6b6157}
figure{margin:12px 0}img{max-width:100%;border-radius:8px}
ul[data-type=taskList]{list-style:none;padding-left:4px}ul[data-type=taskList] label{margin-right:6px}
</style></head>
<body><main><h1>My diary</h1><p class="sub">Exported from Shuuchuu on ${format(new Date(), 'd MMMM yyyy')} · ${list.length} entries</p>
${items}
</main></body></html>`;
};
