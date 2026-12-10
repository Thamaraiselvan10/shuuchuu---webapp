/* Fonts for the PDF window, inlined as data URLs so they work in dev (Vite) and in the built file:// app, offline.
   Own chunk: only loaded when someone exports. Licences: Plus Jakarta Sans, Caveat, JetBrains Mono are all SIL OFL 1.1. */
import jakarta from '../../node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2?b64';
import caveat from '../../node_modules/@fontsource-variable/caveat/files/caveat-latin-wght-normal.woff2?b64';
import mono from '../../node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2?b64';

export default `
@font-face { font-family: 'Plus Jakarta Sans'; font-style: normal; font-weight: 200 800; src: url(${jakarta}) format('woff2'); }
@font-face { font-family: 'Caveat'; font-style: normal; font-weight: 400 700; src: url(${caveat}) format('woff2'); }
@font-face { font-family: 'JetBrains Mono'; font-style: normal; font-weight: 400; src: url(${mono}) format('woff2'); }
`;
