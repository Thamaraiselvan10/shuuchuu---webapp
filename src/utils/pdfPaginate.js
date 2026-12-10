/*
 * Runs INSIDE the hidden PDF window (not in the app). It is serialised with toString(), so it must not
 * reference anything outside its own body. It takes the flow sections in #src and lays them out as
 * fixed-size pages in #out, so page numbers are exact and ruled lines can line up (NOTE-12, DIARY-7).
 *
 * Markup it expects:
 *   <section data-page="cover|entry|note" data-nopno="1"?>
 *     <div class="fl-head">...</div>        first thing on the first page (optional)
 *     <div class="fl-body">block, block…</div>
 *     <div class="fl-float">…absolute stickers…</div>   moved onto the first page
 *   </section>
 * body[data-grid] = ruled-line height in px (blocks with images are padded to whole rows),
 * body[data-rules] = colour of the ruled lines drawn on 'entry' pages (every GRID px),
 * body[data-pno] = "n" | "of".
 */
export function pdfPaginateRuntime() {
    window.__pdfReady = async () => {
        await new Promise((r) => requestAnimationFrame(r));
        try {
            await Promise.all(['16px "Plus Jakarta Sans"', '700 16px "Plus Jakarta Sans"', '22px Caveat', '700 22px Caveat', '12px "JetBrains Mono"'].map((f) => document.fonts.load(f)));
        } catch (e) { /* fonts are best effort */ }
        await document.fonts.ready;
        const GRID = Number(document.body.dataset.grid) || 0;
        const RULES = document.body.dataset.rules || '';
        const out = document.getElementById('out');
        const pages = [];
        let cur = null;
        let shell = null;
        let shellProto = null;
        let firstIn = null;
        let curNoNo = false;

        const newPage = (cls) => {
            const p = document.createElement('div');
            p.className = 'page ' + cls;
            p.innerHTML = '<div class="pg-in fl-body"></div><div class="pg-no"></div>';
            out.appendChild(p);
            if (RULES && cls === 'entry') {
                // Ruled lines as real vector lines (a repeating gradient prints as blotchy stripes). 6 px above the row bottom, so text sits ON the line.
                const inn = p.querySelector('.pg-in');
                let lines = '';
                for (let y = GRID - 6; y <= inn.clientHeight; y += GRID) lines += '<line x1="0" x2="100%" y1="' + y + '" y2="' + y + '"/>';
                const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                svg.setAttribute('class', 'pg-rules');
                svg.setAttribute('width', '100%');
                svg.setAttribute('height', String(inn.clientHeight));
                svg.setAttribute('style', 'position:absolute;left:0;top:' + inn.offsetTop + 'px;stroke:' + RULES + ';stroke-width:1');
                svg.innerHTML = lines;
                p.insertBefore(svg, inn);
            }
            pages.push({ el: p, noNo: curNoNo });
            return p.querySelector('.pg-in');
        };
        const host = () => shell || cur;
        const fits = () => cur.scrollHeight <= cur.clientHeight + 1;
        const hasContent = () => Array.prototype.some.call(cur.children, (c) => c.offsetHeight > 0);
        let pageCls = '';
        const nextPage = () => {
            if (shell && !shell.childNodes.length) shell.remove();
            cur = newPage(pageCls);
            if (shellProto) { shell = shellProto.cloneNode(false); cur.appendChild(shell); }
        };
        const snap = (el) => {
            if (!GRID) return;
            if (!(el.querySelector && (el.querySelector('img') || /^(PRE|FIGURE|TABLE|IMG)$/.test(el.tagName)))) return;
            const h = el.offsetHeight;
            if (h > 0) el.style.marginBottom = (Math.ceil(h / GRID) * GRID - h) + 'px';
        };
        const words = (el) => {
            let n = 0;
            const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            while (w.nextNode()) n += (w.currentNode.nodeValue.match(/\s*\S+\s*/g) || []).length;
            return n;
        };
        const slice = (el, from, to) => {
            const c = el.cloneNode(true);
            const nodes = [];
            const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
            while (w.nextNode()) nodes.push(w.currentNode);
            let i = 0;
            nodes.forEach((t) => {
                const parts = t.nodeValue.match(/\s*\S+\s*/g) || [];
                let s = '';
                parts.forEach((p) => { if (i >= from && i < to) s += p; i++; });
                t.nodeValue = s;
            });
            return c;
        };
        const splittable = (el) => /^(P|PRE|LI|H1|H2|H3)$/.test(el.tagName) && !el.querySelector('img');

        const put = (el) => {
            host().appendChild(el);
            snap(el);
            if (fits()) return;
            host().removeChild(el);
            if (!shellProto && /^(UL|OL|BLOCKQUOTE)$/.test(el.tagName) && el.children.length > 1) {
                shellProto = el;
                shell = el.cloneNode(false);
                cur.appendChild(shell);
                Array.prototype.slice.call(el.children).forEach(put);
                if (!shell.childNodes.length) shell.remove();
                shellProto = null;
                shell = null;
                return;
            }
            if (splittable(el)) {
                let rest = el;
                for (let guard = 0; guard < 400; guard++) {
                    const total = words(rest);
                    let lo = 0;
                    let hi = total;
                    while (lo < hi) {
                        const mid = Math.ceil((lo + hi) / 2);
                        const t = slice(rest, 0, mid);
                        host().appendChild(t);
                        const ok = fits();
                        host().removeChild(t);
                        if (ok) lo = mid; else hi = mid - 1;
                    }
                    if (lo >= total) { host().appendChild(rest); return; }
                    if (lo === 0) {
                        if (hasContent()) { nextPage(); continue; }
                        lo = 1; // an empty page that still cannot hold one word: take it anyway
                    }
                    host().appendChild(slice(rest, 0, lo));
                    rest = slice(rest, lo, total);
                    nextPage();
                }
                return;
            }
            if (hasContent()) nextPage();
            host().appendChild(el);
            snap(el);
        };

        const sections = Array.prototype.slice.call(document.querySelectorAll('#src > section'));
        sections.forEach((sec) => {
            pageCls = sec.dataset.page || '';
            curNoNo = sec.dataset.nopno === '1';
            shell = null;
            shellProto = null;
            cur = newPage(pageCls);
            firstIn = cur;
            const head = sec.querySelector('.fl-head');
            if (head) put(head);
            const body = sec.querySelector('.fl-body');
            if (body) Array.prototype.slice.call(body.children).forEach(put);
            const fl = sec.querySelector('.fl-float');
            if (fl) {
                Array.prototype.slice.call(fl.children).forEach((s) => {
                    const top = parseFloat(s.style.top) || 0;
                    const size = parseFloat(s.style.height) || 60;
                    s.style.top = Math.max(0, Math.min(top, firstIn.clientHeight - size / 2)) + 'px';
                    firstIn.appendChild(s);
                });
                firstIn.style.overflow = 'visible';
            }
        });
        const numbered = pages.filter((p) => !p.noNo);
        const mode = document.body.dataset.pno;
        numbered.forEach((p, i) => {
            p.el.querySelector('.pg-no').textContent = mode === 'of' ? (i + 1) + ' / ' + numbered.length : String(i + 1);
        });
        document.getElementById('src').remove();
        return pages.length;
    };
}
