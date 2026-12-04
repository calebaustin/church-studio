// Design model and drawing for Graphics: single graphics, carousels, stories and slide decks.
// A design has pages; a page has a background and items (text, shapes, images, QR codes).
// Positions are fractions of the page (x, y = center), so pages resize cleanly.
import QRCode from 'qrcode';

export const uid = () => Math.random().toString(36).slice(2, 10);

// ---------------------------------------------------------------- kinds and sizes
export const KINDS = {
  design: { label: 'Design', w: 1080, h: 1080, multi: true, hint: 'A blank canvas to start your own way' },
  videocard: { label: 'Video card', w: 1080, h: 1920, hint: 'Intro and end cards for clips' },
  presentation: { label: 'Presentation', w: 1920, h: 1080, multi: true, hint: 'Sermon slides, scripture, announcements' },
  post: { label: 'Social post', w: 1080, h: 1350, hint: 'Quote cards, events, verses' },
  carousel: { label: 'Carousel', w: 1080, h: 1350, multi: true, hint: 'Swipeable posts, sermon recaps' },
  story: { label: 'Story', w: 1080, h: 1920, multi: true, hint: 'Instagram and Facebook stories' },
  thumbnail: { label: 'Thumbnail', w: 1920, h: 1080, hint: 'YouTube video covers' },
  flyer: { label: 'Flyer', w: 1275, h: 1650, hint: 'Letter size, print or share' },
  invite: { label: 'Invite card 5x7', w: 1500, h: 2100, hint: 'Printed invitations for church events' },
  invitewide: { label: 'Invite card 7x5', w: 2100, h: 1500, hint: 'A wide printed invitation' },
  rack: { label: 'Rack card 4x9', w: 1200, h: 2700, hint: 'For the welcome desk and lobby racks' },
  brochure: { label: 'Trifold brochure', w: 3300, h: 2550, multi: true, hint: 'Letter size, folded in three: outside and inside' },
  slide: { label: 'Event slide', w: 1920, h: 1080, multi: true, hint: 'One-off event and announcement slides for the screens' },
  infographic: { label: 'Infographic', w: 1080, h: 1350, hint: 'Schedules, steps and ways to get involved' },
  notes: { label: 'Sermon notes', w: 1275, h: 1650, multi: true, hint: 'Fill-in-the-blank handouts' },
  custom: { label: 'Custom size', w: 1080, h: 1080, multi: true, hint: 'Any size you need' },
};
export const SIZE_PRESETS = [
  ['Square 1:1', 1080, 1080], ['Portrait 4:5', 1080, 1350], ['Story 9:16', 1080, 1920], ['Wide 16:9', 1920, 1080],
  ['Letter', 1275, 1650], ['Half letter', 825, 1275], ['Invite 5x7', 1500, 2100], ['Invite 7x5', 2100, 1500], ['Rack card 4x9', 1200, 2700], ['Poster 11x17', 1650, 2550], ['Poster 18x24', 2700, 3600],
  ['Facebook cover', 1640, 924], ['Banner 3:1', 1500, 500],
];

// ---------------------------------------------------------------- colors
const hex2rgb = (h) => { const x = String(h).replace('#', ''); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) || 0); };
const rgb2hex = (r) => `#${r.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
/** Cohesive palette: multiply each color toward one tint. */
export const cohesive = (colors, tint, amount) => colors.map((c) => {
  if (!amount) return c;
  const a = hex2rgb(c); const t = hex2rgb(tint);
  return rgb2hex(a.map((v, i) => v * (1 - amount) + ((v * t[i]) / 255) * amount));
});
export const luminance = (h) => { const [r, g, b] = hex2rgb(h).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const onColor = (bg) => (luminance(bg) > 0.45 ? '#111418' : '#FFFFFF');
function seeded(seed) { let s = seed % 2147483647 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// ---------------------------------------------------------------- item helpers
export const text = (p) => ({ id: uid(), type: 'text', text: 'Text', x: 0.5, y: 0.5, w: 0.8, size: 64, weight: 700, color: '#FFFFFF', align: 'center', lh: 1.15, ...p });
export const shape = (p) => ({ id: uid(), type: 'shape', shape: 'rect', x: 0.5, y: 0.5, w: 0.4, h: 0.2, fill: '#FFFFFF', radius: 0, opacity: 1, ...p });
export const page = (p = {}) => ({ id: uid(), bg: { type: 'mesh', seed: Math.floor(Math.random() * 9999), darken: 0.15 }, items: [], notes: '', ...p });

// ---------------------------------------------------------------- templates
// ctx: { c: colors[5], h: heading font, b: body font, o: sermon outline or null }
const H = (ctx, p) => text({ font: ctx.h, weight: 800, ...p });
const B = (ctx, p) => text({ font: ctx.b, weight: 500, size: 40, lh: 1.35, ...p });
/** Smaller type for longer text, so titles fit their slot. */
const fit = (t, base, min = base * 0.55, room = 26) => Math.round(Math.max(min, Math.min(base, base * Math.sqrt(room / Math.max(room, String(t || '').length)))));
const solid = (color) => ({ type: 'solid', color, darken: 0 });
const mesh = (seed, darken = 0.15) => ({ type: 'mesh', seed, darken });

function sermonDeck(ctx) {
  const o = ctx.o || {};
  const dark = ctx.c[2]; const light = ctx.c[3] || '#F4EFE6';
  const pages = [
    page({ bg: mesh(11, 0.25), items: [
      B(ctx, { text: (o.sermon ? 'THIS SUNDAY' : 'SERMON SERIES'), size: 34, weight: 700, letter: 8, x: 0.5, y: 0.22, opacity: 0.85 }),
      H(ctx, { text: o.title || 'Sermon Title', size: fit(o.title, 128), x: 0.5, y: 0.5, w: 0.8 }),
      B(ctx, { text: 'Minister Name · Church Name', size: 38, x: 0.5, y: 0.8, opacity: 0.85 }),
    ] }),
  ];
  const refs = (o.refs?.length ? o.refs.slice(0, 2) : ['John 3:16']);
  for (const ref of refs) {
    pages.push(page({ bg: solid(dark), items: [
      shape({ x: 0.08, y: 0.5, w: 0.006, h: 0.5, fill: ctx.c[1] }),
      H(ctx, { text: ref, size: 64, align: 'left', x: 0.47, y: 0.27, w: 0.74, color: ctx.c[1] }),
      B(ctx, { text: 'Paste the verse text here.', size: 56, weight: 500, align: 'left', x: 0.47, y: 0.52, w: 0.74, lh: 1.4, color: light }),
    ], notes: `Read ${ref}.` }));
  }
  const points = o.points?.length ? o.points : [{ heading: 'First point', line: 'One sentence that explains it.' }, { heading: 'Second point', line: 'One sentence that explains it.' }];
  points.slice(0, 4).forEach((pt, i) => pages.push(page({ bg: solid(light), items: [
    H(ctx, { text: String(i + 1).padStart(2, '0'), size: 220, x: 0.17, y: 0.48, w: 0.25, color: ctx.c[0], opacity: 0.9 }),
    H(ctx, { text: pt.heading, size: fit(pt.heading, 86, 56, 30), align: 'left', x: 0.6, y: 0.4, w: 0.62, color: dark }),
    B(ctx, { text: pt.line, size: 44, align: 'left', x: 0.6, y: 0.62, w: 0.62, color: dark, opacity: 0.8 }),
  ], notes: pt.line })));
  (o.quotes?.length ? o.quotes.slice(0, 2) : ['A line people will remember.']).forEach((q, i) => pages.push(page({ bg: mesh(40 + i, 0.3), items: [
    H(ctx, { text: `“${q.replace(/^“|”$/g, '')}”`, size: fit(q, 92, 60, 50), x: 0.5, y: 0.47, w: 0.78, lh: 1.2 }),
  ] })));
  pages.push(page({ bg: solid(ctx.c[0]), items: [
    H(ctx, { text: 'This week', size: 96, align: 'left', x: 0.5, y: 0.24, w: 0.8, color: onColor(ctx.c[0]) }),
    B(ctx, { text: (o.steps?.length ? o.steps : ['Name one thing to carry differently.', 'Tell one person.', 'Pray every morning.']).map((s) => `•  ${s}`).join('\n'), size: 46, align: 'left', x: 0.5, y: 0.55, w: 0.8, lh: 1.6, color: onColor(ctx.c[0]) }),
  ] }));
  pages.push(page({ bg: mesh(77, 0.3), items: [
    H(ctx, { text: 'Thanks for being here', size: 104, x: 0.5, y: 0.42 }),
    B(ctx, { text: 'Church Name · Sundays at 10am', size: 40, x: 0.5, y: 0.6, opacity: 0.85 }),
  ] }));
  return pages;
}

export const TEMPLATES = [
  // presentations
  { id: 'deck-sermon', kind: 'presentation', name: 'Sermon slides', build: sermonDeck },
  { id: 'deck-scripture', kind: 'presentation', name: 'Scripture slides', build: (ctx) => ['Psalm 23:1', 'Psalm 23:2-3', 'Psalm 23:4'].map((r, i) => page({ bg: solid('#0E1116'), items: [
    B(ctx, { text: 'Paste the verse text here.', size: 64, x: 0.5, y: 0.45, w: 0.8, lh: 1.4, color: '#FFFFFF' }),
    B(ctx, { text: r, size: 40, weight: 700, x: 0.5, y: 0.78, color: ctx.c[1], letter: 2 }),
  ], notes: i === 0 ? 'Change the passage and verse text on each slide.' : '' })) },
  { id: 'deck-announce', kind: 'presentation', name: 'Announcements', build: (ctx) => [
    page({ bg: mesh(5, 0.2), items: [H(ctx, { text: 'Announcements', size: 140, x: 0.5, y: 0.5 })] }),
    ...['Family Night', 'Serve Team Lunch'].map((t, i) => page({ bg: solid(i ? ctx.c[2] : ctx.c[0]), items: [
      B(ctx, { text: i ? 'SUNDAY · 12:15PM' : 'FRIDAY · 6PM', size: 36, weight: 700, letter: 6, align: 'left', x: 0.45, y: 0.3, w: 0.8, color: ctx.c[1] }),
      H(ctx, { text: t, size: 120, align: 'left', x: 0.45, y: 0.46, w: 0.8, color: onColor(i ? ctx.c[2] : ctx.c[0]) }),
      B(ctx, { text: 'One sentence about what it is and who it is for.', size: 44, align: 'left', x: 0.45, y: 0.62, w: 0.8, color: onColor(i ? ctx.c[2] : ctx.c[0]), opacity: 0.85 }),
    ] })),
  ] },
  { id: 'deck-lyrics', kind: 'presentation', name: 'Song lyrics', build: (ctx) => ['Verse 1', 'Chorus', 'Verse 2', 'Bridge'].map((part) => page({ bg: mesh(60, 0.45), items: [
    B(ctx, { text: `${part} line one\n${part} line two`, size: 76, weight: 700, x: 0.5, y: 0.5, w: 0.86, lh: 1.35 }),
  ] })) },
  // single posts
  { id: 'post-quote', kind: 'post', name: 'Quote card', build: (ctx) => [page({ bg: mesh(7, 0.12), items: [
    H(ctx, { text: `“${ctx.o?.quotes?.[0]?.replace(/^“|”$/g, '') || 'Grace is not something you earn. It is something you receive.'}”`, size: 78, x: 0.5, y: 0.44, w: 0.8, lh: 1.2 }),
    B(ctx, { text: 'Minister Name · Sunday message', size: 34, x: 0.5, y: 0.8, opacity: 0.85 }),
  ] })] },
  { id: 'post-verse', kind: 'post', name: 'Verse of the day', build: (ctx) => [page({ bg: solid(ctx.c[3] || '#F4EFE6'), items: [
    shape({ x: 0.5, y: 0.5, w: 0.86, h: 0.86, fill: '#FFFFFF', radius: 40, opacity: 0.7 }),
    B(ctx, { text: 'VERSE OF THE DAY', size: 30, weight: 700, letter: 6, x: 0.5, y: 0.2, color: ctx.c[0] }),
    H(ctx, { text: 'The Lord is my shepherd; I shall not want.', size: 72, x: 0.5, y: 0.47, w: 0.72, color: ctx.c[2], lh: 1.2 }),
    B(ctx, { text: 'Psalm 23:1', size: 38, weight: 700, x: 0.5, y: 0.76, color: ctx.c[0] }),
  ] })] },
  { id: 'post-event', kind: 'post', name: 'Event', build: (ctx) => [page({ bg: solid(ctx.c[0]), items: [
    H(ctx, { text: ctx.ev?.title || 'Family Night', size: fit(ctx.ev?.title, 120, 80, 18), x: 0.5, y: 0.22, w: 0.85, color: onColor(ctx.c[0]) }),
    B(ctx, { text: ctx.ev ? [ctx.ev.when, ctx.ev.place].filter(Boolean).join(' · ') + (ctx.ev.summary ? `\n${ctx.ev.summary.slice(0, 90)}` : '') : 'Friday, 6pm · Fellowship Hall\nFood, games and worship for all ages.', size: 42, x: 0.5, y: 0.4, w: 0.8, color: onColor(ctx.c[0]) }),
    { id: uid(), type: 'qr', url: ctx.ev?.link || 'https://example.org/signup', x: 0.5, y: 0.68, w: 0.28, color: onColor(ctx.c[0]) },
    B(ctx, { text: 'Scan to sign up', size: 34, weight: 700, x: 0.5, y: 0.89, color: onColor(ctx.c[0]) }),
  ] })] },
  { id: 'post-welcome', kind: 'post', name: 'New here?', build: (ctx) => [page({ bg: mesh(31, 0.1), items: [
    H(ctx, { text: 'New here?', size: 150, x: 0.5, y: 0.38 }),
    B(ctx, { text: 'We saved you a seat. Sundays at 9 and 11.', size: 46, x: 0.5, y: 0.56, w: 0.75 }),
    shape({ x: 0.5, y: 0.74, w: 0.46, h: 0.075, fill: '#FFFFFF', radius: 60 }),
    B(ctx, { text: 'Plan a visit', size: 38, weight: 700, x: 0.5, y: 0.74, color: ctx.c[2] }),
  ] })] },
  // carousels
  { id: 'car-recap', kind: 'carousel', name: 'Sermon recap', build: (ctx) => {
    const o = ctx.o || {};
    const pts = o.points?.length ? o.points.slice(0, 4) : [{ heading: 'First point', line: 'One sentence.' }, { heading: 'Second point', line: 'One sentence.' }, { heading: 'Third point', line: 'One sentence.' }];
    return [
      page({ bg: mesh(9, 0.2), items: [B(ctx, { text: 'SUNDAY RECAP', size: 34, weight: 700, letter: 8, x: 0.5, y: 0.22 }), H(ctx, { text: o.title || 'Sermon Title', size: fit(o.title, 104), x: 0.5, y: 0.5, w: 0.84 }), B(ctx, { text: 'Swipe →', size: 36, x: 0.5, y: 0.85, opacity: 0.8 })] }),
      ...pts.map((p, i) => page({ bg: solid(ctx.c[3] || '#F4EFE6'), items: [
        H(ctx, { text: String(i + 1), size: 180, x: 0.5, y: 0.22, color: ctx.c[0] }),
        H(ctx, { text: p.heading, size: fit(p.heading, 76, 52, 30), x: 0.5, y: 0.45, w: 0.82, color: ctx.c[2] }),
        B(ctx, { text: p.line, size: 42, x: 0.5, y: 0.64, w: 0.8, color: ctx.c[2], opacity: 0.85 }),
      ] })),
      page({ bg: solid(ctx.c[0]), items: [H(ctx, { text: 'Watch the full message', size: 88, x: 0.5, y: 0.44, w: 0.8, color: onColor(ctx.c[0]) }), B(ctx, { text: 'Link in bio', size: 40, x: 0.5, y: 0.6, color: onColor(ctx.c[0]) })] }),
    ];
  } },
  { id: 'car-quotes', kind: 'carousel', name: 'Quotes from Sunday', build: (ctx) => (ctx.o?.quotes?.length ? ctx.o.quotes.slice(0, 5) : ['A line people will remember.', 'Another line worth sharing.', 'One more line from the message.'])
    .map((q, i) => page({ bg: mesh(100 + i * 7, 0.15), items: [H(ctx, { text: `“${q}”`, size: 74, x: 0.5, y: 0.46, w: 0.8, lh: 1.2 }), B(ctx, { text: `${i + 1}`, size: 30, weight: 700, x: 0.5, y: 0.88, opacity: 0.7 })] })) },
  // stories
  { id: 'story-recap', kind: 'story', name: 'Story recap', build: (ctx) => [
    page({ bg: mesh(14, 0.2), items: [B(ctx, { text: 'THIS SUNDAY', size: 40, weight: 700, letter: 8, x: 0.5, y: 0.3 }), H(ctx, { text: ctx.o?.title || 'Sermon Title', size: fit(ctx.o?.title, 120), x: 0.5, y: 0.5, w: 0.84 })] }),
    ...(ctx.o?.quotes?.length ? ctx.o.quotes.slice(0, 2) : ['A line people will remember.']).map((q, i) => page({ bg: solid(i % 2 ? ctx.c[2] : ctx.c[0]), items: [H(ctx, { text: `“${q}”`, size: 84, x: 0.5, y: 0.48, w: 0.82, color: onColor(i % 2 ? ctx.c[2] : ctx.c[0]), lh: 1.2 })] })),
    page({ bg: mesh(22, 0.25), items: [H(ctx, { text: 'Watch the full message', size: 100, x: 0.5, y: 0.45, w: 0.8 }), shape({ x: 0.5, y: 0.6, w: 0.5, h: 0.05, fill: '#FFFFFF', radius: 60 }), B(ctx, { text: 'Link in bio', size: 40, weight: 700, x: 0.5, y: 0.6, color: ctx.c[2] })] }),
  ] },
  { id: 'story-event', kind: 'story', name: 'Event countdown', build: (ctx) => [page({ bg: mesh(55, 0.2), items: [
    B(ctx, { text: ctx.ev?.countdown || '3 DAYS TO GO', size: 46, weight: 700, letter: 8, x: 0.5, y: 0.3 }),
    H(ctx, { text: ctx.ev?.title || 'Easter at Church Name', size: fit(ctx.ev?.title, 128, 84, 20), x: 0.5, y: 0.46, w: 0.84 }),
    B(ctx, { text: ctx.ev?.when || 'Sunday · 9am and 11am', size: 46, x: 0.5, y: 0.62, w: 0.84 }),
  ] })] },
  // video intro and outro cards (export as PNG, then pick them in a clip's Graphics tab)
  { id: 'intro-vertical', kind: 'videocard', name: 'Clip intro card', build: (ctx) => [page({ bg: mesh(21, 0.3), items: [
    B(ctx, { text: 'SERMON SERIES', size: 40, weight: 700, letter: 8, x: 0.5, y: 0.4, opacity: 0.85 }),
    H(ctx, { text: ctx.o?.title || 'Series Title', size: fit(ctx.o?.title, 150, 90, 14), x: 0.5, y: 0.5, w: 0.84 }),
    shape({ x: 0.5, y: 0.59, w: 0.14, h: 0.004, fill: ctx.c[1] }),
  ] })] },
  { id: 'outro-vertical', kind: 'videocard', name: 'Clip end card', build: (ctx) => [page({ bg: solid(ctx.c[0]), items: [
    H(ctx, { text: 'Join us Sunday', size: 120, x: 0.5, y: 0.44, w: 0.84, color: onColor(ctx.c[0]) }),
    B(ctx, { text: '9 & 11 AM · yourchurch.org', size: 44, x: 0.5, y: 0.56, w: 0.84, color: onColor(ctx.c[0]), opacity: 0.9 }),
  ] })] },
  { id: 'intro-wide', kind: 'presentation', name: 'Video intro (16:9)', build: (ctx) => [page({ bg: mesh(33, 0.3), items: [
    B(ctx, { text: 'SERMON SERIES', size: 40, weight: 700, letter: 8, x: 0.5, y: 0.36, opacity: 0.85 }),
    H(ctx, { text: ctx.o?.title || 'Series Title', size: fit(ctx.o?.title, 150, 90, 20), x: 0.5, y: 0.52, w: 0.84 }),
  ] })] },
  // thumbnails
  { id: 'thumb-sermon', kind: 'thumbnail', name: 'Sermon thumbnail', build: (ctx) => [page({ bg: mesh(3, 0.25), items: [
    H(ctx, { text: ctx.o?.title || 'You Can’t Earn This', size: fit(ctx.o?.title, 130, 76, 22), align: 'left', x: 0.34, y: 0.42, w: 0.6 }),
    B(ctx, { text: 'SUNDAY MESSAGE', size: 40, weight: 700, letter: 4, align: 'left', x: 0.34, y: 0.72, w: 0.6, opacity: 0.85 }),
  ] })] },
  { id: 'thumb-bold', kind: 'thumbnail', name: 'Bold title', build: (ctx) => [page({ bg: solid(ctx.c[1]), items: [
    shape({ x: 0.75, y: 0.5, w: 0.5, h: 1, fill: ctx.c[2] }),
    H(ctx, { text: 'Rooted', size: 210, align: 'left', x: 0.32, y: 0.45, w: 0.56, color: onColor(ctx.c[1]) }),
    B(ctx, { text: 'PART 1', size: 44, weight: 700, letter: 6, align: 'left', x: 0.32, y: 0.66, w: 0.56, color: onColor(ctx.c[1]) }),
  ] })] },
  // print
  { id: 'flyer-event', kind: 'flyer', name: 'Event flyer', build: (ctx) => [page({ bg: solid(ctx.c[3] || '#F4EFE6'), items: [
    shape({ x: 0.5, y: 0.22, w: 1, h: 0.44, fill: ctx.c[0] }),
    H(ctx, { text: ctx.ev?.title || 'Fall Festival', size: fit(ctx.ev?.title, 150, 90, 16), x: 0.5, y: 0.2, w: 0.86, color: onColor(ctx.c[0]) }),
    B(ctx, { text: ctx.ev?.when || 'Saturday, October 18 · 2 to 5pm', size: 50, weight: 700, x: 0.5, y: 0.52, w: 0.86, color: ctx.c[2] }),
    B(ctx, { text: ctx.ev ? (ctx.ev.summary?.slice(0, 120) || ctx.ev.place || 'Everyone is welcome.') : 'Games, food trucks, hayrides and a pie contest. Bring a friend.', size: 42, x: 0.5, y: 0.62, w: 0.76, color: ctx.c[2] }),
    { id: uid(), type: 'qr', url: ctx.ev?.link || 'https://example.org', x: 0.5, y: 0.8, w: 0.18, color: ctx.c[2] },
    B(ctx, { text: ctx.ev?.place || 'Church Name · 123 Main St', size: 34, x: 0.5, y: 0.93, color: ctx.c[2], opacity: 0.8 }),
  ] })] },
  { id: 'notes-blanks', kind: 'notes', name: 'Fill-in notes', build: (ctx) => {
    const o = ctx.o || {};
    const pts = o.points?.length ? o.points : [{ heading: 'First point' }, { heading: 'Second point' }, { heading: 'Third point' }];
    const blank = (h) => { const w = h.split(' '); const k = w.reduce((best, x, i) => (x.length > w[best].length ? i : best), 0); w[k] = '_'.repeat(Math.max(8, w[k].length + 2)); return w.join(' '); };
    return [page({ bg: solid('#FFFFFF'), items: [
      H(ctx, { text: o.title || 'Sermon Title', size: 64, align: 'left', x: 0.5, y: 0.08, w: 0.84, color: '#111418' }),
      B(ctx, { text: `${o.refs?.[0] || 'Passage'} · ${new Date().toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}`, size: 28, align: 'left', x: 0.5, y: 0.13, w: 0.84, color: ctx.c[0] }),
      shape({ x: 0.5, y: 0.16, w: 0.84, h: 0.002, fill: '#D0D4DA' }),
      ...pts.slice(0, 4).flatMap((p, i) => [
        B(ctx, { text: `${i + 1}. ${blank(p.heading)}`, size: 34, weight: 700, align: 'left', x: 0.5, y: 0.22 + i * 0.17, w: 0.84, color: '#111418' }),
        ...[0, 1, 2].map((k) => shape({ x: 0.5, y: 0.27 + i * 0.17 + k * 0.035, w: 0.8, h: 0.0015, fill: '#D0D4DA' })),
      ]),
    ] })];
  } },
];

export const blankPage = (kind, ctx) => page({ bg: kind === 'notes' || kind === 'flyer' ? solid('#FFFFFF') : mesh(Math.floor(Math.random() * 999), 0.15) });

// ---------------------------------------------------------------- drawing
/**
 * Break text into lines that fit. Each paragraph is then balanced so it never ends with one word
 * alone on its last line: words move down from the line above while they still fit.
 */
function wrap(ctx, str, maxW) {
  const out = [];
  for (const para of String(str).split('\n')) {
    const lines = [];
    let line = '';
    for (const w of para.split(' ')) {
      const t = line ? `${line} ${w}` : w;
      if (line && ctx.measureText(t).width > maxW) { lines.push(line); line = w; } else line = t;
    }
    lines.push(line);
    for (let guard = 0; guard < 3 && lines.length >= 2; guard++) {
      const last = lines[lines.length - 1].split(' ');
      const prev = lines[lines.length - 2].split(' ');
      if (last.length > 1 || prev.length < 3) break;
      const moved = `${prev[prev.length - 1]} ${last.join(' ')}`;
      if (ctx.measureText(moved).width > maxW) break;
      lines[lines.length - 2] = prev.slice(0, -1).join(' ');
      lines[lines.length - 1] = moved;
    }
    out.push(...lines);
  }
  return out;
}

// ---------------------------------------------------------------- text styles
// A text item's style (it.fx), any mix of:
//   shadow:  { color, x, y, blur, opacity }   x, y and blur are shares of the text size
//   outline: { color, width, hollow }         width in page pixels; hollow draws only the outline
//   circles: { color, width, fill, gap }      each letter in its own ring (width: share of the ring); fill: a solid dot behind
//   bg:      { shape: 'pill'|'rounded'|'box', color, pad, each, opacity }   a shape behind each line (each) or the whole block
export const TEXT_STYLES = [
  ['plain', 'Plain', {}],
  ['shadow', 'Drop shadow', { shadow: { color: '#000000', x: 0.06, y: 0.06, blur: 0, opacity: 0.45 } }],
  ['soft', 'Soft shadow', { shadow: { color: '#000000', x: 0, y: 0.04, blur: 0.35, opacity: 0.5 } }],
  ['outline', 'Outline', { outline: { color: '#000000', width: 6 } }],
  ['hollow', 'Hollow', { outline: { width: 3, hollow: true } }],
  ['circles', 'Circled letters', { circles: { width: 0.07, gap: 0.08 } }],
  ['dots', 'Letter dots', { circles: { width: 0, gap: 0.08, fill: true } }],
  ['pill', 'Pill', { bg: { shape: 'pill', pad: 0.5, each: false } }],
  ['highlight', 'Line highlight', { bg: { shape: 'box', pad: 0.25, each: true } }],
  ['label', 'Rounded label', { bg: { shape: 'rounded', pad: 0.45, each: false } }],
];

const rgba = (hex, a) => { const [r, g, b] = hex2rgb(hex || '#000000'); return `rgba(${r},${g},${b},${a})`; };
/** Draws one text item with its style. Returns its box as page fractions. */
function drawText(ctx, it, W, H, k, hidden) {
  const fx = it.fx || {};
  let size = it.size * k;
  ctx.font = `${it.italic ? 'italic ' : ''}${it.weight || 600} ${size}px ${fontCss(it.font)}`;
  const color = it.color || '#FFFFFF';
  const boxW = it.w * W; const left = it.x * W - boxW / 2; const align = it.align || 'center';
  const str = it.upper ? it.text.toUpperCase() : it.text;
  const lineX = (lw) => (align === 'left' ? left : align === 'right' ? left + boxW - lw : it.x * W - lw / 2);
  if (fx.circles) return drawCircledText(ctx, it, fx.circles, str, size, color, boxW, left, lineX, W, H, hidden);

  ctx.textBaseline = 'middle';
  // Auto-fit: the text shrinks (never grows) until it fits its box. The size you set stays as it is.
  const fitSize = it.fitH > 0 ? fitTextSize(ctx, it, str, k, boxW, it.fitH * H) : size;
  if (fitSize !== size) { size = fitSize; ctx.font = `${it.italic ? 'italic ' : ''}${it.weight || 600} ${size}px ${fontCss(it.font)}`; }
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${(it.letter || 0) * k}px`;
  const lines = wrap(ctx, str, boxW);
  const lh = size * (it.lh || 1.15);
  const h = Math.max(lh, lines.length * lh);
  const top = it.y * H - h / 2;
  ctx.textAlign = align;
  const tx = align === 'left' ? left : align === 'right' ? left + boxW : it.x * W;
  const ys = lines.map((_, i) => top + lh * (i + 0.5));
  if (!hidden) {
    if (fx.bg) {
      // Letter spacing adds a space after the last letter too; leave it out so the shape sits even.
      const extra = (it.letter || 0) * k;
      const widths = lines.map((l) => Math.max(0, ctx.measureText(l).width - (l ? extra : 0)));
      drawTextBg(ctx, fx.bg, widths, ys, lineX, size, color);
    }
    const sh = fx.shadow; const ol = fx.outline;
    const shadowOn = () => { if (!sh) return; ctx.shadowColor = rgba(sh.color, sh.opacity ?? 0.45); ctx.shadowOffsetX = (sh.x ?? 0.06) * size; ctx.shadowOffsetY = (sh.y ?? 0.06) * size; ctx.shadowBlur = (sh.blur ?? 0) * size; };
    const shadowOff = () => { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; };
    shadowOn();
    if (ol) {
      ctx.lineJoin = 'round'; ctx.miterLimit = 2;
      ctx.strokeStyle = ol.hollow ? (ol.color || color) : (ol.color || '#000000');
      // A regular outline sits outside the letters, so it is stroked twice as wide and the fill covers the inner half.
      ctx.lineWidth = Math.max(0.5, (ol.width ?? 6) * k * (ol.hollow ? 1 : 2));
      lines.forEach((l, i) => ctx.strokeText(l, tx, ys[i]));
      shadowOff();
    }
    if (!ol?.hollow) { ctx.fillStyle = color; lines.forEach((l, i) => ctx.fillText(l, tx, ys[i])); }
    shadowOff();
  }
  // A fitted text's box is the box it fits in, so it can be moved and sized by that box.
  const bh = it.fitH > 0 ? Math.max(h, it.fitH * H) : h;
  return { x0: left / W, x1: (left + boxW) / W, y0: (it.y * H - bh / 2) / H, y1: (it.y * H + bh / 2) / H, size: +(size / k).toFixed(1) };
}

/**
 * The largest size, up to the one set, at which the text fits a box: every line within the width (no word
 * cut in two) and all lines within the height. Measured with the same font and wrapping the page is drawn with.
 */
function fitTextSize(ctx, it, str, k, boxW, boxH) {
  const fontAt = (s) => `${it.italic ? 'italic ' : ''}${it.weight || 600} ${s}px ${fontCss(it.font)}`;
  const fits = (s) => {
    ctx.font = fontAt(s);
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${(it.letter || 0) * k}px`;
    const lines = wrap(ctx, str, boxW);
    if (lines.some((l) => ctx.measureText(l).width > boxW + 0.5)) return false;
    return Math.max(1, lines.length) * s * (it.lh || 1.15) <= boxH + 0.5;
  };
  const max = it.size * k; const min = Math.max(1, 6 * k);
  if (fits(max)) return max;
  let lo = min; let hi = max;
  for (let n = 0; n < 18 && hi - lo > 0.25 * k; n++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
  return lo;
}

/** The shape behind a text: one per line, or one around the whole block. */
function drawTextBg(ctx, bg, widths, ys, lineX, size, color) {
  const padX = (bg.pad ?? 0.4) * size; const padY = (bg.pad ?? 0.4) * size * 0.55;
  const rad = (w, h) => (bg.shape === 'pill' ? Math.min(w, h) / 2 : bg.shape === 'rounded' ? Math.min(size * 0.35, h / 2) : 0);
  ctx.save();
  ctx.globalAlpha *= bg.opacity ?? 1;
  ctx.fillStyle = bg.color || (luminance(color) > 0.6 ? '#111111' : '#FFFFFF');
  const rects = widths.map((w, i) => ({ x: lineX(w) - padX, y: ys[i] - size * 0.5 - padY, w: w + padX * 2, h: size + padY * 2 })).filter((r, i) => widths[i] > 0);
  const boxes = bg.each ? rects : rects.length ? [rects.reduce((a, r) => ({ x: Math.min(a.x, r.x), y: Math.min(a.y, r.y), x1: Math.max(a.x1, r.x + r.w), y1: Math.max(a.y1, r.y + r.h) }), { x: Infinity, y: Infinity, x1: -Infinity, y1: -Infinity })].map((b) => ({ x: b.x, y: b.y, w: b.x1 - b.x, h: b.y1 - b.y })) : [];
  for (const r of boxes) { ctx.beginPath(); roundRect(ctx, r.x, r.y, r.w, r.h, rad(r.w, r.h)); ctx.fill(); }
  ctx.restore();
}

/** Each letter in its own ring (or on a solid dot), wrapped by words like regular text. */
function drawCircledText(ctx, it, c, str, size, color, boxW, left, lineX, W, H, hidden) {
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  const d = size * 1.12; const gap = d * (c.gap ?? 0.08); const space = d * 0.45;
  const wordW = (w) => [...w].length * d + Math.max(0, [...w].length - 1) * gap;
  const lines = [];
  for (const para of String(str).split('\n')) {
    let line = [];
    for (const w of para.split(' ').filter(Boolean)) {
      const next = [...line, w];
      if (line.length && next.reduce((s, x) => s + wordW(x), 0) + (next.length - 1) * space > boxW) { lines.push(line); line = [w]; } else line = next;
    }
    lines.push(line);
  }
  const lh = Math.max(d * 1.12, size * (it.lh || 1.15));
  const h = Math.max(lh, lines.length * lh);
  const top = it.y * H - h / 2;
  if (!hidden) {
    const ring = c.color || color;
    const rw = Math.max(1, (c.width ?? 0.07) * d);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    lines.forEach((words, li) => {
      const lw = words.reduce((s, x) => s + wordW(x), 0) + Math.max(0, words.length - 1) * space;
      let x = lineX(lw); const cy = top + lh * (li + 0.5);
      words.forEach((w) => {
        for (const ch of w) {
          const cx = x + d / 2;
          ctx.beginPath(); ctx.arc(cx, cy, c.fill ? d / 2 : d / 2 - rw / 2, 0, Math.PI * 2);
          if (c.fill) { ctx.fillStyle = ring; ctx.fill(); } else if (c.width !== 0) { ctx.strokeStyle = ring; ctx.lineWidth = rw; ctx.stroke(); }
          const m = ctx.measureText(ch);
          const sx = Math.min(1, (d * 0.66) / Math.max(1, m.width)); // squeeze wide letters (W, M) to fit
          ctx.save(); ctx.translate(cx, cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); ctx.scale(sx, 1);
          ctx.fillStyle = c.fill ? (c.text || (luminance(ring) > 0.6 ? '#111111' : '#FFFFFF')) : color; ctx.fillText(ch, 0, 0); ctx.restore();
          x += d + gap;
        }
        x += space - gap;
      });
    });
  }
  return { x0: left / W, x1: (left + boxW) / W, y0: top / H, y1: (top + h) / H };
}

function drawMesh(ctx, W, H, colors, seed) {
  const rnd = seeded(seed);
  ctx.fillStyle = colors[0];
  ctx.fillRect(0, 0, W, H);
  const off = document.createElement('canvas');
  off.width = Math.max(8, Math.ceil(W / 4)); off.height = Math.max(8, Math.ceil(H / 4));
  const o = off.getContext('2d');
  o.fillStyle = colors[0]; o.fillRect(0, 0, off.width, off.height);
  colors.forEach((c, i) => {
    for (let k = 0; k < 2; k++) {
      const x = rnd() * off.width; const y = rnd() * off.height; const r = (0.45 + rnd() * 0.5) * Math.max(off.width, off.height);
      const g = o.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, c); g.addColorStop(1, `${c}00`);
      o.globalAlpha = i === 0 ? 0.6 : 0.85;
      o.fillStyle = g; o.fillRect(0, 0, off.width, off.height);
    }
  });
  ctx.save();
  ctx.filter = `blur(${Math.max(1, Math.round(Math.max(W, H) / 40))}px)`;
  ctx.drawImage(off, -W * 0.05, -H * 0.05, W * 1.1, H * 1.1);
  ctx.restore();
}

const fontCss = (f) => (f ? `'${String(f).replace(/^'|'$/g, '')}'` : "'Montserrat'");
const libUrl = (rel) => `/library/${rel.split('/').map(encodeURIComponent).join('/')}`;
export function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}
const qrKey = (it) => `qr:${it.url}:${it.color}:${it.bg || ''}`;
const svgKey = (it) => `svg:${it.rel}:${JSON.stringify(it.recolor)}`;

// ---------------------------------------------------------------- SVG colors
const COLOR_RE = /((?:fill|stroke|stop-color|color)\s*[:=]\s*["']?)(#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\))/g;
const normColor = (c) => {
  const v = c.trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(v)) return `#${v.slice(1).split('').map((x) => x + x).join('')}`;
  if (/^#[0-9a-f]{8}$/.test(v)) return v.slice(0, 7);
  const m = v.match(/^rgba?\(([^)]*)\)/);
  if (m) { const [r, g, b] = m[1].split(',').map((x) => parseFloat(x)); return `#${[r, g, b].map((n) => Math.round(n || 0).toString(16).padStart(2, '0')).join('')}`; }
  return v;
};
async function svgText(rel, cache) {
  const k = `svgtext:${rel}`;
  if (!(k in cache)) cache[k] = await fetch(libUrl(rel)).then((r) => (r.ok ? r.text() : null)).catch(() => null);
  return cache[k];
}
/** The distinct colors an SVG uses, most used first. One with no colors draws in black. */
export async function svgColors(rel, cache) {
  const txt = await svgText(rel, cache);
  if (!txt) return [];
  const count = new Map();
  for (const m of txt.matchAll(COLOR_RE)) { const c = normColor(m[2]); count.set(c, (count.get(c) || 0) + 1); }
  if (!count.size) return ['#000000'];
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c).filter((c) => /^#[0-9a-f]{6}$/.test(c)).slice(0, 8);
}
export function recolorSvg(txt, map) {
  let out = txt.replace(COLOR_RE, (all, pre, c) => (map[normColor(c)] ? `${pre}${map[normColor(c)]}` : all));
  if (map['#000000'] && !COLOR_RE.test(txt)) out = out.replace(/<svg\b/i, `<svg fill="${map['#000000']}"`);
  COLOR_RE.lastIndex = 0;
  return out;
}

// ---------------------------------------------------------------- shapes, photo frames and devices
export const SHAPES = [
  ['rect', 'Square'], ['ellipse', 'Circle'], ['hexagon', 'Hexagon'], ['arch', 'Arch'], ['blob', 'Blob'], ['wave', 'Wavy frame'], ['scallop', 'Badge'],
  ['burst', 'Starburst'], ['window', 'Window card'], ['iphone', 'iPhone'], ['macbook', 'MacBook'],
  ['triangle', 'Triangle'], ['triEq', 'Equal triangle'], ['diamond', 'Diamond'], ['pentagon', 'Pentagon'], ['octagon', 'Octagon'], ['star', 'Star'],
];
/** The extra basic shapes, shown in the add panel after the hand-drawn buttons. */
export const MORE_BASIC = ['triangle', 'triEq', 'diamond', 'pentagon', 'octagon', 'star'];
// Accent shapes: blobs, waves and little marks that dress up a design. Filled ones can hold a photo too.
export const ACCENTS = [
  ['blob2', 'Soft blob'], ['blob3', 'Long blob'], ['pebble', 'Pebble'], ['drop', 'Drop'], ['ribbon', 'Ribbon wave'], ['hill', 'Wave edge'],
  ['swoosh', 'Swoosh'], ['quarter', 'Quarter circle'], ['ring', 'Ring'], ['leaf', 'Leaf'], ['sparkle', 'Sparkle'], ['dots', 'Dot grid'],
  ['squiggle', 'Squiggle'], ['zigzag', 'Zigzag'], ['wavelines', 'Wave lines'], ['scribble', 'Underline'],
  ['gridlines', 'Grid lines'], ['rays', 'Sun rays'], ['asterisk', 'Asterisk'],
];
// Arrows and direction marks. Turn and flip them in the shape settings to point any way.
export const ARROWS = [
  ['arrow', 'Block arrow'], ['arrowLine', 'Arrow'], ['arrowCurve', 'Curved arrow'], ['arrowWavy', 'Wavy arrow'], ['arrowLoop', 'Loop arrow'],
  ['arrowBend', 'Bent arrow'], ['arrowDouble', 'Two-way arrow'], ['chevrons', 'Chevrons'], ['tri3', 'Triangles'], ['swipe', 'Swipe'],
  ['arrowUTurn', 'U-turn arrow'], ['arrowCircle', 'Circle arrow'], ['arrowZigzag', 'Zigzag arrow'], ['arrowDashed', 'Dashed arrow'], ['arrowSplit', 'Split arrow'], ['arrowTag', 'Tag arrow'],
];
/** Shapes drawn as a line (in the fill color) instead of filled. They can't hold a photo. */
export const STROKED = new Set(['gridlines', 'rays', 'asterisk', 'squiggle', 'zigzag', 'wavelines', 'scribble', 'arrowLine', 'arrowCurve', 'arrowWavy', 'arrowLoop', 'arrowBend', 'arrowDouble', 'swipe', 'arrowUTurn', 'arrowCircle', 'arrowZigzag', 'arrowDashed', 'arrowSplit']);
export const THICK = { gridlines: 0.004, rays: 0.035, asterisk: 0.07, squiggle: 0.14, zigzag: 0.12, wavelines: 0.07, scribble: 0.16, swipe: 0.09 };
export const shapeLabel = (k) => ([...SHAPES, ...ACCENTS, ...ARROWS].find(([id]) => id === k) || [k, 'Shape'])[1];
/** A smooth closed outline through points (unit box), like the Blob. */
function smoothClosed(ctx, pts, P) {
  const p = pts.map(([u, v]) => P(u, v));
  ctx.moveTo((p[0][0] + p[p.length - 1][0]) / 2, (p[0][1] + p[p.length - 1][1]) / 2);
  for (let i = 0; i < p.length; i++) { const a = p[i]; const b = p[(i + 1) % p.length]; ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
  ctx.closePath();
}
/** An open arrowhead at (ex, ey) pointing along angle a. */
function arrowHead(ctx, ex, ey, a, s) {
  ctx.moveTo(ex - s * Math.cos(a - 0.55), ey - s * Math.sin(a - 0.55));
  ctx.lineTo(ex, ey);
  ctx.lineTo(ex - s * Math.cos(a + 0.55), ey - s * Math.sin(a + 0.55));
}
function sinePath(ctx, P, { v = 0.5, amp = 0.35, cycles = 2, phase = 0, from = 0, to = 1, steps = 140, move = true }) {
  for (let i = 0; i <= steps; i++) {
    const u = from + ((to - from) * i) / steps;
    const pt = P(u, v + amp * Math.sin(Math.PI * 2 * (cycles * u) + phase));
    if (!i && move) ctx.moveTo(pt[0], pt[1]); else ctx.lineTo(pt[0], pt[1]);
  }
}
/** Paths for the accent and arrow shapes, in a unit box. Returns false for other kinds. */
function extraPath(ctx, kind, x, y, w, h, it) {
  const P = (u, v) => [x + u * w, y + v * h];
  const m = (u, v) => ctx.moveTo(...P(u, v)); const l = (u, v) => ctx.lineTo(...P(u, v));
  const cyc = it?.cycles; const ph = it?.phase || 0;
  const s = Math.min(w, h);
  switch (kind) {
    case 'blob2': smoothClosed(ctx, [[0.55, 0.03], [0.93, 0.24], [0.88, 0.7], [0.56, 0.97], [0.12, 0.84], [0.04, 0.38], [0.27, 0.07]], P); return true;
    case 'blob3': smoothClosed(ctx, [[0.3, 0.08], [0.72, 0.01], [0.98, 0.3], [0.78, 0.55], [0.96, 0.9], [0.5, 0.99], [0.12, 0.82], [0.02, 0.42]], P); return true;
    case 'pebble': smoothClosed(ctx, [[0.2, 0.12], [0.62, 0.0], [0.97, 0.24], [0.92, 0.76], [0.5, 1.0], [0.08, 0.86], [0.0, 0.44]], P); return true;
    case 'drop': m(0.5, 0); ctx.bezierCurveTo(...P(0.72, 0.28), ...P(1, 0.46), ...P(1, 0.68)); ctx.bezierCurveTo(...P(1, 0.9), ...P(0.78, 1), ...P(0.5, 1));
      ctx.bezierCurveTo(...P(0.22, 1), ...P(0, 0.9), ...P(0, 0.68)); ctx.bezierCurveTo(...P(0, 0.46), ...P(0.28, 0.28), ...P(0.5, 0)); ctx.closePath(); return true;
    case 'ribbon': { // a flowing band that can run across several carousel slides
      const c = cyc ?? 1.25; const amp = 0.28; const half = 0.2;
      sinePath(ctx, P, { v: 0.5 - half, amp, cycles: c, phase: ph, steps: 240 });
      sinePath(ctx, P, { v: 0.5 + half, amp, cycles: c, phase: ph, from: 1, to: 0, steps: 240, move: false });
      ctx.closePath(); return true;
    }
    case 'hill': sinePath(ctx, P, { v: 0.32, amp: 0.2, cycles: cyc ?? 1, phase: ph, steps: 200 }); l(1, 1); l(0, 1); ctx.closePath(); return true;
    case 'swoosh': m(0, 1); ctx.quadraticCurveTo(...P(0.02, 0.02), ...P(1, 0)); ctx.quadraticCurveTo(...P(0.3, 0.3), ...P(0, 1)); ctx.closePath(); return true;
    case 'quarter': ctx.moveTo(x, y); ctx.ellipse(x, y, w, h, 0, 0, Math.PI / 2); ctx.closePath(); return true;
    case 'ring': { const cx = x + w / 2; const cy = y + h / 2; ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.moveTo(cx + w * 0.32, cy); ctx.ellipse(cx, cy, w * 0.32, h * 0.32, 0, 0, Math.PI * 2, true); return true; }
    case 'leaf': m(0, 1); ctx.bezierCurveTo(...P(0, 0.3), ...P(0.4, 0), ...P(1, 0)); ctx.bezierCurveTo(...P(1, 0.6), ...P(0.6, 1), ...P(0, 1)); ctx.closePath(); return true;
    case 'sparkle': m(0.5, 0); ctx.quadraticCurveTo(...P(0.56, 0.44), ...P(1, 0.5)); ctx.quadraticCurveTo(...P(0.56, 0.56), ...P(0.5, 1));
      ctx.quadraticCurveTo(...P(0.44, 0.56), ...P(0, 0.5)); ctx.quadraticCurveTo(...P(0.44, 0.44), ...P(0.5, 0)); ctx.closePath(); return true;
    case 'dots': for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const [cx, cy] = P(0.125 + c * 0.25, 0.125 + r * 0.25); ctx.moveTo(cx + s * 0.055, cy); ctx.arc(cx, cy, s * 0.055, 0, Math.PI * 2); } return true;
    case 'squiggle': sinePath(ctx, P, { amp: 0.32, cycles: cyc ?? 2.5, phase: ph, from: it?.edge ? 0 : 0.02, to: it?.edge ? 1 : 0.98, steps: it?.edge ? 400 : 200 }); return true;
    case 'zigzag': { const n = 7; for (let i = 0; i <= n; i++) (i ? l : m)(0.03 + (0.94 * i) / n, i % 2 ? 0.2 : 0.8); return true; }
    case 'wavelines': for (const v of [0.2, 0.5, 0.8]) sinePath(ctx, P, { v, amp: 0.1, cycles: cyc ?? 2, phase: ph, from: 0.02, to: 0.98 }); return true;
    case 'scribble': m(0.03, 0.62); ctx.bezierCurveTo(...P(0.3, 0.3), ...P(0.6, 0.35), ...P(0.97, 0.45)); m(0.1, 0.8); ctx.bezierCurveTo(...P(0.4, 0.6), ...P(0.7, 0.62), ...P(0.9, 0.7)); return true;
    case 'gridlines': { // square cells: cols across, as many rows as fit
      const cols = it?.cols || 10; const cell = w / cols; const rows = Math.max(1, Math.round(h / cell));
      for (let i = 0; i <= cols; i++) { ctx.moveTo(x + i * cell, y); ctx.lineTo(x + i * cell, y + rows * cell); }
      for (let j = 0; j <= rows; j++) { ctx.moveTo(x, y + j * cell); ctx.lineTo(x + w, y + j * cell); }
      return true;
    }
    case 'rays': { // lines from a hidden center out to the edge, like a rising sun
      const n = it?.count || 14; const inner = it?.inner ?? 0.55; const cx = x + w / 2; const cy = y + h / 2;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + (it?.phase || 0); ctx.moveTo(cx + Math.cos(a) * w * 0.5 * inner, cy + Math.sin(a) * h * 0.5 * inner); ctx.lineTo(cx + Math.cos(a) * w * 0.5, cy + Math.sin(a) * h * 0.5); }
      return true;
    }
    case 'asterisk': { const n = it?.count || 4; const cx = x + w / 2; const cy = y + h / 2;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI + Math.PI / 2; ctx.moveTo(cx + Math.cos(a) * w * 0.46, cy + Math.sin(a) * h * 0.46); ctx.lineTo(cx - Math.cos(a) * w * 0.46, cy - Math.sin(a) * h * 0.46); }
      return true;
    }
    case 'arrow': m(0, 0.33); l(0.6, 0.33); l(0.6, 0.05); l(1, 0.5); l(0.6, 0.95); l(0.6, 0.67); l(0, 0.67); ctx.closePath(); return true;
    case 'arrowLine': { const [ex, ey] = P(0.97, 0.5); m(0.03, 0.5); ctx.lineTo(ex, ey); arrowHead(ctx, ex, ey, 0, Math.min(h * 0.42, w * 0.3)); return true; }
    case 'arrowCurve': { const [ex, ey] = P(0.95, 0.2); m(0.05, 0.9); ctx.bezierCurveTo(...P(0.2, 0.25), ...P(0.6, 0.12), ex, ey); const [cx2, cy2] = P(0.6, 0.12); arrowHead(ctx, ex, ey, Math.atan2(ey - cy2, ex - cx2), s * 0.34); return true; }
    case 'arrowWavy': { sinePath(ctx, P, { amp: 0.22, cycles: cyc ?? 1.5, phase: 0, from: 0.03, to: 0.93 }); const [ex, ey] = P(0.93, 0.5 + 0.22 * Math.sin(Math.PI * 2 * (cyc ?? 1.5) * 0.93)); const [px, py] = P(0.9, 0.5 + 0.22 * Math.sin(Math.PI * 2 * (cyc ?? 1.5) * 0.9)); arrowHead(ctx, ex, ey, Math.atan2(ey - py, ex - px), s * 0.4); return true; }
    case 'arrowLoop': { m(0.03, 0.78); ctx.bezierCurveTo(...P(0.3, 0.78), ...P(0.56, 0.58), ...P(0.5, 0.3)); ctx.bezierCurveTo(...P(0.46, 0.08), ...P(0.28, 0.14), ...P(0.31, 0.36));
      const [ex, ey] = P(0.96, 0.42); const [cx2, cy2] = P(0.72, 0.7); ctx.bezierCurveTo(...P(0.34, 0.6), cx2, cy2, ex, ey); arrowHead(ctx, ex, ey, Math.atan2(ey - cy2, ex - cx2), s * 0.32); return true; }
    case 'arrowBend': { m(0.06, 0.05); l(0.06, 0.55); ctx.quadraticCurveTo(...P(0.06, 0.85), ...P(0.3, 0.85)); const [ex, ey] = P(0.96, 0.85); ctx.lineTo(ex, ey); arrowHead(ctx, ex, ey, 0, s * 0.3); return true; }
    case 'arrowDouble': { const hs = Math.min(h * 0.42, w * 0.25); const [ax, ay] = P(0.03, 0.5); const [bx, by] = P(0.97, 0.5); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); arrowHead(ctx, bx, by, 0, hs); arrowHead(ctx, ax, ay, Math.PI, hs); return true; }
    case 'chevrons': for (let i = 0; i < 3; i++) { const u = i * 0.34; m(u, 0); l(u + 0.14, 0); l(u + 0.3, 0.5); l(u + 0.14, 1); l(u, 1); l(u + 0.16, 0.5); ctx.closePath(); } return true;
    case 'tri3': for (let i = 0; i < 3; i++) { const u = i * 0.36; m(u, 0.12); l(u + 0.27, 0.5); l(u, 0.88); ctx.closePath(); } return true;
    case 'swipe': { // a short line with an arrow, like "swipe →" on a carousel cover
      const [ex, ey] = P(0.97, 0.5); m(0.03, 0.5); ctx.lineTo(ex, ey); arrowHead(ctx, ex, ey, 0, Math.min(h * 0.45, w * 0.12)); return true;
    }
    // more basic shapes
    case 'triangle': case 'triEq': m(0.5, 0); l(1, 1); l(0, 1); ctx.closePath(); return true;
    case 'diamond': m(0.5, 0); l(1, 0.5); l(0.5, 1); l(0, 0.5); ctx.closePath(); return true;
    case 'pentagon': case 'octagon': {
      const n = kind === 'pentagon' ? 5 : 8; const off = kind === 'pentagon' ? -Math.PI / 2 : -Math.PI / 2 + Math.PI / 8;
      for (let i = 0; i < n; i++) { const a = off + (i * 2 * Math.PI) / n; (i ? l : m)(0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)); }
      ctx.closePath(); return true;
    }
    case 'star': for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? 0.2 : 0.5; (i ? l : m)(0.5 + r * Math.cos(a), 0.53 + r * Math.sin(a)); } ctx.closePath(); return true;
    // more arrows
    case 'arrowUTurn': { m(0.08, 0.1); l(0.62, 0.1); ctx.bezierCurveTo(...P(0.98, 0.1), ...P(0.98, 0.9), ...P(0.62, 0.9)); const [ex, ey] = P(0.1, 0.9); ctx.lineTo(ex, ey); arrowHead(ctx, ex, ey, Math.PI, s * 0.32); return true; }
    case 'arrowCircle': { const cx = x + w / 2; const cy = y + h / 2; const rx = w * 0.4; const ry = h * 0.4; const a1 = Math.PI * 1.65;
      ctx.ellipse(cx, cy, rx, ry, 0, -Math.PI * 0.3, a1); const ex = cx + rx * Math.cos(a1); const ey = cy + ry * Math.sin(a1); arrowHead(ctx, ex, ey, a1 + Math.PI / 2, s * 0.26); return true; }
    case 'arrowZigzag': { const pts = [[0.03, 0.75], [0.25, 0.25], [0.47, 0.75], [0.69, 0.25], [0.95, 0.6]]; pts.forEach(([u, v], i) => (i ? l : m)(u, v)); const [ex, ey] = P(0.95, 0.6); const [px, py] = P(0.69, 0.25); arrowHead(ctx, ex, ey, Math.atan2(ey - py, ex - px), s * 0.36); return true; }
    case 'arrowDashed': { const [ex, ey] = P(0.97, 0.5); m(0.03, 0.5); ctx.lineTo(ex, ey); return true; } // the head is drawn solid in fillShape
    case 'arrowSplit': { m(0.03, 0.5); l(0.42, 0.5); const [ax, ay] = P(0.95, 0.12); const [bx, by] = P(0.95, 0.88);
      ctx.moveTo(...P(0.42, 0.5)); ctx.quadraticCurveTo(...P(0.62, 0.5), ax, ay); ctx.moveTo(...P(0.42, 0.5)); ctx.quadraticCurveTo(...P(0.62, 0.5), bx, by);
      const [cx2, cy2] = P(0.62, 0.5); arrowHead(ctx, ax, ay, Math.atan2(ay - cy2, ax - cx2), s * 0.3); arrowHead(ctx, bx, by, Math.atan2(by - cy2, bx - cx2), s * 0.3); return true; }
    case 'arrowTag': m(0, 0); l(0.72, 0); l(1, 0.5); l(0.72, 1); l(0, 1); l(0.18, 0.5); ctx.closePath(); return true;
    default: return false;
  }
}

export const DEVICE_ASPECT = { iphone: 0.49, macbook: 1.55 }; // width / height
function shapePath(ctx, kind, x, y, w, h, r, it) {
  ctx.beginPath();
  if (extraPath(ctx, kind, x, y, w, h, it)) return;
  if (kind === 'ellipse') { ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); return; }
  if (kind === 'hexagon') {
    const pts = [[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]];
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(x + px * w, y + py * h) : ctx.moveTo(x + px * w, y + py * h)));
    ctx.closePath(); return;
  }
  if (kind === 'arch') {
    const rr = Math.min(w / 2, h);
    ctx.moveTo(x, y + h); ctx.lineTo(x, y + rr); ctx.arc(x + w / 2, y + rr, w / 2, Math.PI, 0); ctx.lineTo(x + w, y + h); ctx.closePath(); return;
  }
  if (kind === 'blob') {
    const p = [[0.5, 0.02], [0.9, 0.18], [0.98, 0.6], [0.7, 0.97], [0.25, 0.92], [0.03, 0.55], [0.15, 0.15]].map(([px, py]) => [x + px * w, y + py * h]);
    ctx.moveTo((p[0][0] + p[6][0]) / 2, (p[0][1] + p[6][1]) / 2);
    for (let i = 0; i < p.length; i++) { const a = p[i]; const b = p[(i + 1) % p.length]; ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    ctx.closePath(); return;
  }
  if (kind === 'wave') {
    // A frame with soft wavy edges, like a cut-out sticker: trace the edge with a gentle wobble.
    const a = Math.min(w, h) * 0.03; const wave = Math.max(30, Math.min(w, h) / 5);
    const per = 2 * (w + h); const steps = 260;
    for (let i = 0; i <= steps; i++) {
      const d = (i / steps) * per;
      let px; let py; let nx; let ny;
      if (d < w) { px = x + d; py = y; nx = 0; ny = 1; }
      else if (d < w + h) { px = x + w; py = y + (d - w); nx = -1; ny = 0; }
      else if (d < 2 * w + h) { px = x + w - (d - w - h); py = y + h; nx = 0; ny = -1; }
      else { px = x; py = y + h - (d - 2 * w - h); nx = 1; ny = 0; }
      const off = a + a * Math.sin((d / wave) * Math.PI * 2);
      if (!i) ctx.moveTo(px + nx * off, py + ny * off); else ctx.lineTo(px + nx * off, py + ny * off);
    }
    ctx.closePath(); return;
  }
  if (kind === 'scallop' || kind === 'burst') {
    // A round badge with scalloped edges, or a pointed starburst.
    const cx = x + w / 2; const cy = y + h / 2; const n = kind === 'scallop' ? 14 : 12;
    for (let i = 0; i <= n * 2; i++) {
      const t = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
      const k = i % 2 ? (kind === 'scallop' ? 0.9 : 0.62) : 1;
      const px = cx + Math.cos(t) * (w / 2) * k; const py = cy + Math.sin(t) * (h / 2) * k;
      if (!i) ctx.moveTo(px, py);
      else if (kind === 'scallop') { const tm = ((i - 0.5) / (n * 2)) * Math.PI * 2 - Math.PI / 2; ctx.quadraticCurveTo(cx + Math.cos(tm) * (w / 2) * 1.04, cy + Math.sin(tm) * (h / 2) * 1.04, px, py); }
      else ctx.lineTo(px, py);
    }
    ctx.closePath(); return;
  }
  if (kind === 'window') { const rr2 = Math.min(w, h) * 0.04; ctx.roundRect ? ctx.roundRect(x, y, w, h, rr2) : ctx.rect(x, y, w, h); return; }
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.roundRect ? ctx.roundRect(x, y, w, h, rr) : ctx.rect(x, y, w, h);
}
/** The little title bar on a "window card": a strip with three dots and an outline. */
function drawWindowChrome(ctx, x, y, w, h, color) {
  const bar = Math.min(h * 0.16, w * 0.09);
  ctx.save();
  shapePath(ctx, 'window', x, y, w, h, 0); ctx.clip();
  ctx.fillStyle = color || '#1B2033'; ctx.globalAlpha *= 0.12; ctx.fillRect(x, y, w, bar);
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = color || '#1B2033'; ctx.lineWidth = Math.max(1.5, w * 0.006);
  shapePath(ctx, 'window', x, y, w, h, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y + bar); ctx.lineTo(x + w, y + bar); ctx.stroke();
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x + bar * (0.55 + i * 0.5), y + bar / 2, bar * 0.13, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
}

// ---------------------------------------------------------------- photo edits
/** Edits on a photo: { brightness, contrast, saturate (100 = as is), warmth (-100..100), blur, gray, wash: { color, amount, mode } } */
export const NO_EDITS = { brightness: 100, contrast: 100, saturate: 100, warmth: 0, blur: 0, gray: 0, wash: null };
const hasEdits = (a) => a && (a.brightness !== 100 || a.contrast !== 100 || a.saturate !== 100 || a.warmth || a.blur || a.gray || (a.wash && a.wash.amount > 0));
/** The photo with its edits applied, drawn once and kept until the edits change. */
function edited(img, adjust, key, cache) {
  const a = { ...NO_EDITS, ...(adjust || {}) };
  if (!img || !hasEdits(a)) return img;
  const id = `edit:${key}:${JSON.stringify(a)}`;
  if (cache[id]) return cache[id];
  const k = Math.min(1, 1800 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const g = c.getContext('2d');
  g.filter = `brightness(${a.brightness}%) contrast(${a.contrast}%) saturate(${a.saturate}%) grayscale(${a.gray}%) blur(${(a.blur * c.width) / 1000}px)`;
  g.drawImage(img, 0, 0, c.width, c.height);
  g.filter = 'none';
  if (a.warmth) { g.globalCompositeOperation = 'soft-light'; g.globalAlpha = Math.min(1, Math.abs(a.warmth) / 100) * 0.7; g.fillStyle = a.warmth > 0 ? '#FF8A2A' : '#3D8BFF'; g.fillRect(0, 0, c.width, c.height); }
  if (a.wash?.amount > 0) { g.globalCompositeOperation = a.wash.mode || 'color'; g.globalAlpha = Math.min(1, a.wash.amount); g.fillStyle = a.wash.color || '#2B7F5F'; g.fillRect(0, 0, c.width, c.height); }
  // Keep the photo's own see-through edges (a logo stays a logo).
  g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(img, 0, 0, c.width, c.height);
  // Forget older versions of this photo so sliding a control doesn't pile them up.
  for (const old of Object.keys(cache)) if (old.startsWith(`edit:${key}:`) && old !== id) delete cache[old];
  cache[id] = c;
  return c;
}

// ---------------------------------------------------------------- subject shadow and outline
/** A cut-out subject's shape filled with one color, kept until the color changes. */
function silhouette(img, color, key, cache) {
  const id = `sil:${key}:${color}`;
  if (cache[id]) return cache[id];
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(img, 0, 0, c.width, c.height);
  for (const old of Object.keys(cache)) if (old.startsWith(`sil:${key}:`) && old !== id) delete cache[old];
  cache[id] = c;
  return c;
}
/** A smooth outline around a cut-out subject: its shape grown by r pixels (of the silhouette), one color. */
function outlineOf(img, color, r, key, cache) {
  const id = `out:${key}:${color}:${r}`;
  if (cache[id]) return cache[id];
  const sil = silhouette(img, color, key, cache);
  const c = document.createElement('canvas'); c.width = sil.width + r * 2; c.height = sil.height + r * 2;
  const g = c.getContext('2d');
  // Stamping the shape in a ring, then filling the inside, grows it evenly with round corners.
  const steps = Math.max(16, Math.min(48, Math.round(r * 2)));
  for (let i = 0; i < steps; i++) { const a = (i / steps) * Math.PI * 2; g.drawImage(sil, r + Math.cos(a) * r, r + Math.sin(a) * r); }
  for (let rr = r * 0.5; rr > 0.5; rr *= 0.5) for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.drawImage(sil, r + Math.cos(a) * rr, r + Math.sin(a) * rr); }
  g.drawImage(sil, r, r);
  for (const old of Object.keys(cache)) if (old.startsWith(`out:${key}:`) && old !== id) delete cache[old];
  cache[id] = c;
  return c;
}
/** Draws a subject's shadow and outline under it. fx: { shadow: { color, style: 'solid'|'blur', blur, x, y, opacity }, outline: { color, width } } */
function drawSubjectFx(ctx, img, fx, key, x, y, w, h, k, cache) {
  if (!fx || !img) return;
  const sh = fx.shadow;
  if (sh) {
    const sil = silhouette(img, sh.color || '#000000', key, cache);
    ctx.save();
    ctx.globalAlpha *= sh.opacity ?? 1;
    if (sh.style === 'blur') ctx.filter = `blur(${Math.max(1, (sh.blur ?? 0.4) * w * 0.08)}px)`;
    ctx.drawImage(sil, x + (sh.x ?? 0.04) * w, y + (sh.y ?? 0.02) * w, w, h);
    ctx.restore();
  }
  const ol = fx.outline;
  if (ol && (ol.width ?? 12) > 0) {
    const pagePx = (ol.width ?? 12) * k; // the outline's thickness on the page
    const sil = silhouette(img, ol.color || '#FFFFFF', key, cache);
    const r = Math.max(1, Math.round(pagePx * sil.width / w));
    const o = outlineOf(img, ol.color || '#FFFFFF', r, key, cache);
    const sc = w / sil.width;
    ctx.drawImage(o, x - r * sc, y - r * sc, o.width * sc, o.height * sc);
  }
}

// ---------------------------------------------------------------- pattern backgrounds
export const PATTERNS = [['checker', 'Checker'], ['grid', 'Grid'], ['dots', 'Dots'], ['stripes', 'Stripes']];
function drawPattern(ctx, W, H, bg, colors) {
  const a = bg.color || colors[3] || '#F4EFE6'; const b = bg.color2 || colors[0] || '#2B7F5F';
  ctx.fillStyle = a; ctx.fillRect(0, 0, W, H);
  const s = Math.max(8, (bg.scale || 0.08) * Math.min(W, H) * 1.6);
  ctx.save();
  if (bg.pattern === 'checker') {
    ctx.fillStyle = b;
    for (let y = 0, r = 0; y < H; y += s, r++) for (let x = (r % 2) * s; x < W; x += s * 2) ctx.fillRect(x, y, s, s);
  } else if (bg.pattern === 'grid') {
    ctx.strokeStyle = b; ctx.globalAlpha = 0.35; ctx.lineWidth = Math.max(1, s / 40);
    for (let x = 0; x <= W; x += s) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y <= H; y += s) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  } else if (bg.pattern === 'dots') {
    ctx.fillStyle = b; ctx.globalAlpha = 0.5;
    for (let y = s / 2; y < H; y += s) for (let x = s / 2; x < W; x += s) { ctx.beginPath(); ctx.arc(x, y, s * 0.09, 0, Math.PI * 2); ctx.fill(); }
  } else if (bg.pattern === 'stripes') {
    ctx.fillStyle = b;
    for (let x = 0; x < W; x += s * 2) ctx.fillRect(x, 0, s, H);
  }
  ctx.restore();
}
let grainTile = null;
/** Fine film grain over gradients, like printed paper. */
function drawGrain(ctx, W, H, amount) {
  if (!grainTile) {
    grainTile = document.createElement('canvas'); grainTile.width = 160; grainTile.height = 160;
    const g = grainTile.getContext('2d'); const d = g.createImageData(160, 160);
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = v; d.data[i + 1] = v; d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
  }
  ctx.save(); ctx.globalAlpha = Math.min(0.5, amount); ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = ctx.createPattern(grainTile, 'repeat'); ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
function drawCover(ctx, img, x, y, w, h) {
  const r = Math.max(w / img.width, h / img.height);
  ctx.drawImage(img, x + (w - img.width * r) / 2, y + (h - img.height * r) / 2, img.width * r, img.height * r);
}
/** An empty photo spot: soft stripes and a small picture icon, shown only while editing. */
function drawPlaceholder(ctx, x, y, w, h, color) {
  ctx.save(); ctx.clip();
  ctx.fillStyle = color; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = Math.max(2, w / 60);
  for (let d = -h; d < w; d += Math.max(10, w / 9)) { ctx.beginPath(); ctx.moveTo(x + d, y + h); ctx.lineTo(x + d + h, y); ctx.stroke(); }
  const s = Math.min(w, h) * 0.22; const cx = x + w / 2; const cy = y + h / 2;
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.beginPath(); ctx.roundRect(cx - s / 2, cy - s * 0.38, s, s * 0.76, s * 0.12); ctx.fill();
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(cx - s * 0.4, cy + s * 0.28); ctx.lineTo(cx - s * 0.1, cy - s * 0.06); ctx.lineTo(cx + s * 0.1, cy + s * 0.12); ctx.lineTo(cx + s * 0.22, cy); ctx.lineTo(cx + s * 0.4, cy + s * 0.28); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + s * 0.2, cy - s * 0.16, s * 0.08, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
/** Fill a shape: a photo, an empty photo spot, or a solid color. */
function fillShape(ctx, it, kind, x, y, w, h, r, cache, placeholders) {
  if (STROKED.has(kind)) {
    shapePath(ctx, kind, x, y, w, h, r, it);
    ctx.strokeStyle = it.fill && it.fill !== 'none' ? it.fill : '#FFFFFF';
    ctx.lineWidth = Math.max(1, (it.thick ?? THICK[kind] ?? 0.1) * Math.min(w, h));
    ctx.lineCap = kind === 'gridlines' || kind === 'rays' ? 'butt' : 'round'; ctx.lineJoin = 'round';
    if (kind === 'arrowDashed') {
      const lw = ctx.lineWidth; ctx.setLineDash([lw * 1.6, lw * 1.9]); ctx.stroke(); ctx.setLineDash([]);
      const ex = x + w * 0.97; const ey = y + h * 0.5; ctx.beginPath(); arrowHead(ctx, ex, ey, 0, Math.min(h * 0.42, w * 0.3)); ctx.stroke();
      return;
    }
    ctx.stroke();
    return;
  }
  shapePath(ctx, kind, x, y, w, h, r, it);
  const img = it.photo ? edited(cache[it.photo], it.adjust, it.photo, cache) : null;
  if (img) { ctx.save(); ctx.clip(); drawCover(ctx, img, x, y, w, h); ctx.restore(); }
  else if (it.frame && placeholders) drawPlaceholder(ctx, x, y, w, h, it.fill || '#8A94A6');
  else if (it.fill !== 'none') { ctx.fillStyle = it.fill || '#FFFFFF'; ctx.fill(); }
  // An outline: a border around a photo (like a printed sticker) or an outlined tag.
  if (it.line > 0) { shapePath(ctx, kind, x, y, w, h, r, it); ctx.strokeStyle = it.stroke || '#FFFFFF'; ctx.lineWidth = it.line * (w / Math.max(1, it.w * 1000)); ctx.stroke(); }
  if (kind === 'window') drawWindowChrome(ctx, x, y, w, h, it.stroke || '#1B2033');
}
function drawDevice(ctx, it, x, y, w, h, cache, placeholders) {
  if (it.shape === 'iphone') {
    ctx.fillStyle = '#121316'; shapePath(ctx, 'rect', x, y, w, h, w * 0.17); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = Math.max(1, w * 0.008); ctx.stroke();
    const b = w * 0.04;
    fillShape(ctx, it, 'rect', x + b, y + b, w - 2 * b, h - 2 * b, w * 0.135, cache, placeholders);
    ctx.fillStyle = '#121316'; shapePath(ctx, 'rect', x + w * 0.35, y + b + h * 0.018, w * 0.3, h * 0.03, h * 0.015); ctx.fill();
    return;
  }
  const lidH = h * 0.92; const lidX = x + w * 0.07; const lidW = w * 0.86;
  ctx.fillStyle = '#1B1C1F'; shapePath(ctx, 'rect', lidX, y, lidW, lidH, w * 0.025); ctx.fill();
  const b = w * 0.018;
  fillShape(ctx, it, 'rect', lidX + b, y + b, lidW - 2 * b, lidH - 2 * b * 1.4, w * 0.008, cache, placeholders);
  ctx.fillStyle = '#1B1C1F'; shapePath(ctx, 'rect', x + w * 0.46, y + b, w * 0.08, h * 0.022, h * 0.008); ctx.fill();
  const g = ctx.createLinearGradient(0, y + lidH, 0, y + h);
  g.addColorStop(0, '#D7DADF'); g.addColorStop(1, '#9EA3AB');
  ctx.fillStyle = g; ctx.beginPath();
  ctx.moveTo(x, y + lidH); ctx.lineTo(x + w, y + lidH); ctx.lineTo(x + w * 0.985, y + h); ctx.lineTo(x + w * 0.015, y + h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.18)'; shapePath(ctx, 'rect', x + w * 0.43, y + lidH, w * 0.14, (h - lidH) * 0.35, (h - lidH) * 0.2); ctx.fill();
}

/** Load photos, logos and QR codes a page needs into the cache. */
export async function loadAssets(pg, cache) {
  // Fonts a canvas uses aren't fetched until something asks for them: ask for each one first.
  const fonts = new Set(pg.items.filter((i) => i.type === 'text').map((i) => `${i.italic ? 'italic ' : ''}${i.weight || 600} 64px ${fontCss(i.font)}`));
  for (const i of pg.items) if (i.type === 'chart') for (const wt of [600, 700, 800]) fonts.add(`${wt} 64px ${fontCss(i.font)}`);
  await Promise.all([...fonts].map((f) => (document.fonts?.load ? document.fonts.load(f).catch(() => null) : null)));
  const need = [...(pg.bg?.type === 'image' && pg.bg.image ? [pg.bg.image] : []), ...pg.items.filter((i) => i.type === 'image').map((i) => i.rel),
    ...pg.items.filter((i) => i.type === 'shape' && i.photo).map((i) => i.photo)];
  for (const rel of need) if (!(rel in cache)) cache[rel] = await loadImage(libUrl(rel)).catch(() => null);
  // SVGs with changed colors: rewrite the file's colors and draw that version.
  for (const it of pg.items.filter((i) => i.type === 'image' && /\.svg$/i.test(i.rel) && i.recolor && Object.keys(i.recolor).length)) {
    const key = svgKey(it);
    if (key in cache) continue;
    const txt = await svgText(it.rel, cache);
    cache[key] = txt ? await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(recolorSvg(txt, it.recolor))}`).catch(() => null) : null;
  }
  for (const it of pg.items.filter((i) => i.type === 'qr' && i.url)) {
    const key = qrKey(it);
    if (!(key in cache)) // With a background color the code gets a wider quiet edge, which helps phones read it.
    cache[key] = await loadImage(await QRCode.toDataURL(it.url, { margin: it.bg ? 2 : 1, width: 600, errorCorrectionLevel: 'M', color: { dark: it.color || '#000000', light: it.bg || '#00000000' } })).catch(() => null);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y, w, h, rr) : ctx.rect(x, y, w, h);
}

/**
 * Draw a page. Returns each item's box in page fractions {x0, y0, x1, y1}, used for selection,
 * snapping and inline editing. `skip` hides one item (while it is edited in place).
 */

// ---------------------------------------------------------------- charts
// A chart item: { type: 'chart', chart: 'bar' | 'line' | 'progress' | 'donut', x, y, w, h,
//   data: [{ label, value }] (bar, line), value and goal (progress, donut), prefix ('$'), suffix,
//   color (bars, line, fill), color2 (track, goal line), textColor, font, values (show numbers) }
export const CHARTS = [['bar', 'Bars'], ['line', 'Line'], ['progress', 'Goal bar'], ['donut', 'Goal ring']];
export const chartNumber = (it, n) => `${it.prefix || ''}${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 1 })}${it.suffix || ''}`;
export const chart = (p) => ({ id: uid(), type: 'chart', chart: 'bar', x: 0.5, y: 0.55, w: 0.8, h: 0.4, data: [], color: '#2B7F5F', color2: '#FFFFFF', textColor: '#FFFFFF', values: true, opacity: 1, ...p });
export function attendanceChart(p) {
  const d = new Date(); d.setDate(d.getDate() - d.getDay()); // the last Sunday
  const weeks = Array.from({ length: 6 }, (_, i) => { const x = new Date(d); x.setDate(d.getDate() - (5 - i) * 7); return x.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); });
  return chart({ chart: 'bar', data: weeks.map((label, i) => ({ label, value: [182, 176, 195, 201, 188, 214][i] })), ...p });
}
export const givingChart = (p) => chart({ chart: 'progress', value: 12400, goal: 20000, prefix: '$', h: 0.16, ...p });

function drawChart(ctx, it, W, H, k) {
  const w = it.w * W; const h = it.h * H; const x = it.x * W - w / 2; const y = it.y * H - h / 2;
  const color = it.color || '#2B7F5F'; const track = it.color2 || '#FFFFFF'; const ink = it.textColor || '#FFFFFF';
  const font = (s, weight = 600) => `${weight} ${Math.max(1, s)}px ${fontCss(it.font)}`;
  ctx.textBaseline = 'middle';
  if (it.chart === 'progress' || it.chart === 'donut') {
    const goal = Math.max(0, Number(it.goal) || 0); const val = Math.max(0, Number(it.value) || 0);
    const f = goal > 0 ? Math.min(1, val / goal) : 0;
    const pct = goal > 0 ? Math.round((val / goal) * 100) : 0;
    if (it.chart === 'progress') {
      const tH = Math.min(h * 0.5, w * 0.12); const ts = Math.min(h * 0.28, w * 0.06);
      const by = y + (it.values !== false ? 0 : (h - tH) / 2);
      ctx.fillStyle = rgba(track, 0.25); roundRect(ctx, x, by, w, tH, tH / 2); ctx.fill();
      if (f > 0) { ctx.fillStyle = color; roundRect(ctx, x, by, Math.max(tH, w * f), tH, tH / 2); ctx.fill(); }
      if (it.values !== false) {
        ctx.fillStyle = ink; ctx.font = font(ts, 700); ctx.textAlign = 'left';
        ctx.fillText(`${chartNumber(it, val)} of ${chartNumber(it, goal)}`, x, by + tH + (h - tH) / 2);
        ctx.textAlign = 'right'; ctx.fillText(`${pct}%`, x + w, by + tH + (h - tH) / 2);
      }
    } else {
      const r = Math.min(w, h) / 2; const cx = x + w / 2; const cy = y + h / 2; const lw = r * 0.22;
      ctx.lineWidth = lw; ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(track, 0.25); ctx.beginPath(); ctx.arc(cx, cy, r - lw / 2, 0, Math.PI * 2); ctx.stroke();
      if (f > 0) { ctx.strokeStyle = color; ctx.beginPath(); ctx.arc(cx, cy, r - lw / 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); ctx.stroke(); }
      if (it.values !== false) {
        ctx.fillStyle = ink; ctx.textAlign = 'center';
        ctx.font = font(r * 0.42, 800); ctx.fillText(`${pct}%`, cx, cy - r * 0.08);
        ctx.font = font(r * 0.13, 600); ctx.fillText(`of ${chartNumber(it, goal)}`, cx, cy + r * 0.26);
      }
    }
    return;
  }
  const data = (it.data || []).filter((d) => d && Number.isFinite(Number(d.value)));
  if (!data.length) { ctx.strokeStyle = rgba(ink, 0.4); ctx.setLineDash([6 * k, 6 * k]); ctx.lineWidth = 2 * k; ctx.strokeRect(x, y, w, h); ctx.setLineDash([]); return; }
  const n = data.length; const slot = w / n;
  const ls = Math.min(h * 0.07, slot * 0.28); // label size
  const top = y + (it.values !== false ? ls * 1.8 : ls * 0.4); const base = y + h - ls * 1.9;
  const goal = Number(it.goal) || 0;
  const max = Math.max(...data.map((d) => Number(d.value)), goal, 1);
  const yAt = (v) => base - (Math.max(0, v) / max) * (base - top);
  ctx.fillStyle = ink; ctx.font = font(ls, 600); ctx.textAlign = 'center';
  data.forEach((d, i) => ctx.fillText(String(d.label ?? ''), x + slot * (i + 0.5), y + h - ls * 0.8));
  if (it.chart === 'line') {
    const pts = data.map((d, i) => [x + slot * (i + 0.5), yAt(Number(d.value))]);
    ctx.fillStyle = rgba(color, 0.18); ctx.beginPath(); ctx.moveTo(pts[0][0], base); pts.forEach(([px, py]) => ctx.lineTo(px, py)); ctx.lineTo(pts[n - 1][0], base); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(2 * k, ls * 0.22); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.stroke();
    ctx.fillStyle = color; pts.forEach(([px, py]) => { ctx.beginPath(); ctx.arc(px, py, ls * 0.32, 0, Math.PI * 2); ctx.fill(); });
    if (it.values !== false) { ctx.fillStyle = ink; ctx.font = font(ls, 700); data.forEach((d, i) => ctx.fillText(chartNumber(it, d.value), pts[i][0], pts[i][1] - ls * 1.1)); }
  } else {
    const bw = slot * 0.62; const r = Math.min(bw * 0.18, 18 * k);
    data.forEach((d, i) => {
      const bx = x + slot * (i + 0.5) - bw / 2; const by = yAt(Number(d.value));
      ctx.fillStyle = color; roundRect(ctx, bx, by, bw, Math.max(0.5, base - by), r); ctx.fill();
      if (it.values !== false) { ctx.fillStyle = ink; ctx.font = font(ls, 700); ctx.fillText(chartNumber(it, d.value), bx + bw / 2, by - ls * 0.9); }
    });
  }
  if (goal > 0) {
    const gy = yAt(goal);
    ctx.strokeStyle = rgba(track, 0.8); ctx.lineWidth = Math.max(1.5 * k, ls * 0.12); ctx.setLineDash([ls * 0.5, ls * 0.4]);
    ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = ink; ctx.font = font(ls * 0.85, 700); ctx.textAlign = 'right'; ctx.fillText(`Goal ${chartNumber(it, goal)}`, x + w, gy - ls * 0.7);
  }
}

export function renderPage(canvas, doc, pg, scale, cache, { skip, placeholders = true } = {}) {
  const W = Math.max(1, Math.round(doc.size.w * scale)); const H = Math.max(1, Math.round(doc.size.h * scale));
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const main = canvas.getContext('2d');
  let ctx = main;
  ctx.clearRect(0, 0, W, H);
  const colors = cohesive(doc.palette || ['#2B7F5F', '#D9A441', '#1B2440', '#F4EFE6', '#8FB8A8'], doc.tint?.color || '#FF9A62', doc.tint?.amount || 0);
  const bg = pg.bg || {};
  if (bg.type === 'solid') { ctx.fillStyle = bg.color || colors[0]; ctx.fillRect(0, 0, W, H); }
  else if (bg.type === 'gradient') {
    const a = ((bg.angle ?? 135) * Math.PI) / 180; const r = Math.hypot(W, H) / 2;
    const g = ctx.createLinearGradient(W / 2 - Math.cos(a) * r, H / 2 - Math.sin(a) * r, W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r);
    g.addColorStop(0, bg.from || colors[0]); if (bg.via) g.addColorStop(bg.viaAt ?? 0.5, bg.via); g.addColorStop(1, bg.to || colors[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  } else if (bg.type === 'pattern') {
    drawPattern(ctx, W, H, bg, colors);
  } else if (bg.type === 'image' && cache[bg.image]) {
    const img = edited(cache[bg.image], bg.adjust, bg.image, cache);
    const r = Math.max(W / img.width, H / img.height);
    ctx.drawImage(img, (W - img.width * r) / 2, (H - img.height * r) / 2, img.width * r, img.height * r);
  } else drawMesh(ctx, W, H, bg.colors || colors, bg.seed || 1);
  if (bg.grain) drawGrain(ctx, W, H, bg.grain);
  if (bg.darken) { ctx.fillStyle = `rgba(0,0,0,${bg.darken})`; ctx.fillRect(0, 0, W, H); }

  const boxes = {};
  const k = scale;
  // An eraser with a depth only cuts through that many layers right under it. Those layers are drawn
  // on their own sheet, cut, then laid back on the page, so the background and lower layers stay.
  const groupAt = new Map();
  pg.items.forEach((it, e) => { if (it.type === 'shape' && it.erase && it.depth > 0) groupAt.set(Math.max(0, e - it.depth), e); });
  let sheet = null;
  pg.items.forEach((it, i) => {
    if (!sheet && groupAt.has(i)) {
      sheet = document.createElement('canvas'); sheet.width = W; sheet.height = H;
      ctx = sheet.getContext('2d');
    }
    ctx.save();
    ctx.globalAlpha = it.opacity ?? 1;
    if (it.type === 'shape') {
      const w = it.w * W; const h = it.h * H; const x = it.x * W - w / 2; const y = it.y * H - h / 2;
      // Turned or flipped shapes (arrows pointing another way) turn around their center.
      if (it.rot || it.flipX || it.flipY) {
        ctx.translate(it.x * W, it.y * H); if (it.rot) ctx.rotate((it.rot * Math.PI) / 180);
        ctx.scale(it.flipX ? -1 : 1, it.flipY ? -1 : 1); ctx.translate(-it.x * W, -it.y * H);
      }
      // An eraser cuts through everything drawn under it, background included.
      if (it.erase) { ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000'; shapePath(ctx, it.shape, x, y, w, h, (it.radius || 0) * k, it); STROKED.has(it.shape) ? (ctx.lineWidth = (it.thick ?? THICK[it.shape] ?? 0.1) * Math.min(w, h), ctx.lineCap = 'round', ctx.stroke()) : ctx.fill(); }
      else if (DEVICE_ASPECT[it.shape]) drawDevice(ctx, it, x, y, w, h, cache, placeholders);
      else fillShape(ctx, it, it.shape, x, y, w, h, (it.radius || 0) * k, cache, placeholders);
      boxes[it.id] = { x0: it.x - it.w / 2, x1: it.x + it.w / 2, y0: it.y - it.h / 2, y1: it.y + it.h / 2 };
    } else if (it.type === 'image' || it.type === 'qr') {
      const img = it.type === 'qr' ? cache[qrKey(it)] : edited((it.recolor && cache[svgKey(it)]) || cache[it.rel], it.adjust, it.rel, cache);
      const w = it.w * W; const h = img ? (img.height / img.width) * w : w;
      const x = it.x * W - w / 2; const y = it.y * H - h / 2;
      if (img && it.id !== skip) {
        if (it.fx && it.type === 'image') drawSubjectFx(ctx, cache[it.rel], it.fx, it.rel, x, y, w, h, k, cache);
        if (it.radius) { roundRect(ctx, x, y, w, h, it.radius * k); ctx.clip(); }
        ctx.drawImage(img, x, y, w, h);
      }
      boxes[it.id] = { x0: x / W, x1: (x + w) / W, y0: y / H, y1: (y + h) / H };
    } else if (it.type === 'text') {
      boxes[it.id] = drawText(ctx, it, W, H, k, it.id === skip);
    } else if (it.type === 'chart') {
      drawChart(ctx, it, W, H, k);
      boxes[it.id] = { x0: it.x - it.w / 2, x1: it.x + it.w / 2, y0: it.y - it.h / 2, y1: it.y + it.h / 2 };
    }
    ctx.restore();
    if (sheet && it.erase && it.depth > 0) { main.drawImage(sheet, 0, 0); sheet = null; ctx = main; }
  });
  if (sheet) main.drawImage(sheet, 0, 0);
  return boxes;
}

/** Fully drawn page as a data URL (for export and thumbnails). */
export async function pageDataUrl(doc, pg, scale, cache, type = 'image/png', quality) {
  await loadAssets(pg, cache);
  await document.fonts.ready;
  const c = document.createElement('canvas');
  renderPage(c, doc, pg, scale, cache, { placeholders: false });
  return c.toDataURL(type, quality);
}

// ---------------------------------------------------------------- one design, many sizes
export const RESIZE_TARGETS = [
  ['post', 'Social post', 1080, 1350], ['square', 'Square post', 1080, 1080], ['story', 'Story or reel', 1080, 1920],
  ['presentation', 'Slide', 1920, 1080], ['thumbnail', 'YouTube thumbnail', 1920, 1080], ['facebook', 'Facebook cover', 1640, 924],
  ['flyer', 'Flyer (letter)', 1275, 1650], ['banner', 'Banner 3:1', 1500, 500],
];
const KIND_FOR = { post: 'post', square: 'custom', story: 'story', presentation: 'presentation', thumbnail: 'thumbnail', facebook: 'custom', flyer: 'flyer', banner: 'custom' };

/**
 * A copy of a design at a new size. Positions are fractions of the page, so the layout carries over;
 * type is scaled for the new space, and shapes keep their proportions unless they span the page.
 */
export function resizeDesign(doc, target) {
  const [key, label, W2, H2] = target;
  const { w: W1, h: H1 } = doc.size;
  const kText = Math.min(Math.sqrt((W2 * H2) / (W1 * H1)), (W2 / W1) * 1.15);
  const copy = JSON.parse(JSON.stringify(doc));
  copy.id = uid();
  copy.name = `${doc.name} · ${label}`;
  copy.kind = KIND_FOR[key] || 'custom';
  copy.size = { w: W2, h: H2 };
  copy.thumb = null;
  for (const pg of copy.pages) {
    pg.id = uid();
    for (const it of pg.items) {
      it.id = uid();
      if (it.type === 'text') { it.size = Math.max(10, Math.round(it.size * kText)); if (it.letter) it.letter = +(it.letter * kText).toFixed(1); }
      if (it.type === 'shape' && it.w < 0.95 && it.h < 0.95) {
        const h2 = (it.h * H1 * W2) / (W1 * H2);
        it.h = +Math.min(0.98, h2).toFixed(4);
      }
      if (it.radius) it.radius = Math.round(it.radius * kText);
    }
  }
  return copy;
}

/** A countdown story set for an event: one page for each day left, ending on the day itself. */
export function countdownPages(ctx, ev) {
  const marks = [['7', 'DAYS TO GO'], ['3', 'DAYS TO GO'], ['1', 'MORE DAY'], ['TODAY', '']];
  return marks.map(([big, small], i) => page({ bg: i === 3 ? { type: 'solid', color: ctx.c[0], darken: 0 } : { type: 'mesh', seed: 55 + i * 9, darken: 0.25 }, items: [
    H(ctx, { text: big, size: big.length > 2 ? 200 : 420, x: 0.5, y: 0.36, color: i === 3 ? onColor(ctx.c[0]) : '#FFFFFF' }),
    ...(small ? [B(ctx, { text: small, size: 56, weight: 800, letter: 8, x: 0.5, y: 0.52 })] : []),
    H(ctx, { text: ev?.title || 'Event name', size: fit(ev?.title, 96, 60, 20), x: 0.5, y: 0.68, w: 0.84, color: i === 3 ? onColor(ctx.c[0]) : '#FFFFFF' }),
    B(ctx, { text: ev?.when || 'Day · time', size: 42, x: 0.5, y: 0.78, w: 0.84, color: i === 3 ? onColor(ctx.c[0]) : '#FFFFFF', opacity: 0.9 }),
  ] }));
}

/** A branded scripture graphic: the verse large, the reference beneath, the translation small. */
export function scripturePage(ctx, { ref, verse, translation = '' }, look = 'calm') {
  const dark = ctx.c[2]; const light = ctx.c[3] || '#F4EFE6'; const accent = ctx.c[1];
  const quote = `“${String(verse || 'Paste the verse here.').trim().replace(/^“|”$/g, '')}”`;
  if (look === 'bold') {
    return page({ bg: solid(dark), items: [
      shape({ x: 0.5, y: 0.14, w: 0.12, h: 0.008, fill: accent }),
      H(ctx, { text: quote, size: fit(quote, 84, 48, 60), x: 0.5, y: 0.47, w: 0.82, lh: 1.2, color: '#FFFFFF' }),
      B(ctx, { text: ref || 'Reference', size: 44, weight: 800, letter: 3, x: 0.5, y: 0.8, color: accent }),
      ...(translation ? [B(ctx, { text: translation.toUpperCase(), size: 24, weight: 700, letter: 4, x: 0.5, y: 0.86, color: '#FFFFFF', opacity: 0.6 })] : []),
    ] });
  }
  return page({ bg: solid(light), items: [
    shape({ x: 0.5, y: 0.5, w: 0.86, h: 0.86, fill: '#FFFFFF', radius: 40, opacity: 0.7 }),
    B(ctx, { text: 'SCRIPTURE', size: 28, weight: 700, letter: 8, x: 0.5, y: 0.17, color: ctx.c[0] }),
    H(ctx, { text: quote, size: fit(quote, 76, 44, 60), x: 0.5, y: 0.47, w: 0.72, lh: 1.25, color: dark }),
    B(ctx, { text: ref || 'Reference', size: 40, weight: 700, x: 0.5, y: 0.77, color: ctx.c[0] }),
    ...(translation ? [B(ctx, { text: translation.toUpperCase(), size: 22, weight: 700, letter: 4, x: 0.5, y: 0.82, color: dark, opacity: 0.55 })] : []),
  ] });
}

// ---------------------------------------------------------------- copy for a new date
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DATE_RE = new RegExp(
  `\\b(?:(${DAYS.join('|')}|${DAYS.map((d) => d.slice(0, 3)).join('|')})\\.?,?\\s+)?(${MONTHS.join('|')}|${MONTHS.map((m) => m.slice(0, 3)).join('|')}|Sept)\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b|\\b(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{2,4}))?\\b`, 'gi');

/** Rewrite every date in a text in the same style (long or short names, with or without weekday and year). */
export function swapDates(text, when) {
  return String(text).replace(DATE_RE, (m, wd, mon, day, year, nm, nd, ny) => {
    if (nm) return `${when.getMonth() + 1}/${when.getDate()}${ny ? `/${ny.length === 2 ? String(when.getFullYear()).slice(2) : when.getFullYear()}` : ''}`;
    const longMonth = mon.length > 4 || /^(may|june|july)$/i.test(mon);
    const M = longMonth ? MONTHS[when.getMonth()] : MONTHS[when.getMonth()].slice(0, 3);
    const W = wd ? (wd.length > 3 ? DAYS[when.getDay()] : DAYS[when.getDay()].slice(0, 3)) : null;
    const upper = mon === mon.toUpperCase();
    const out = `${W ? `${W}${m.includes(`${wd},`) ? ',' : ''} ` : ''}${M} ${when.getDate()}${year ? `, ${when.getFullYear()}` : ''}`;
    return upper ? out.toUpperCase() : out;
  });
}

/** A copy of a design with its dates moved to a new day. Returns the copy and how many dates changed. */
export function copyForDate(doc, when, name) {
  let changed = 0;
  const pages = doc.pages.map((p) => ({ ...p, id: uid(), items: p.items.map((it) => {
    if (it.type !== 'text') return { ...it, id: uid() };
    const next = swapDates(it.text, when);
    if (next !== it.text) changed++;
    return { ...it, id: uid(), text: next };
  }) }));
  return { doc: { ...doc, id: uid(), name: name || `${doc.name} (${MONTHS[when.getMonth()].slice(0, 3)} ${when.getDate()})`, pages, thumb: null }, changed };
}

// ---------------------------------------------------------------- church details in templates
/**
 * Swap the sample church details in a template for the real ones from Settings › Church info:
 * the name, minister, website, address and service times. Anything not filled in stays as is.
 */
export function fillChurch(pages, info = {}) {
  const site = String(info.website || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  const times = String(info.times || '').trim();
  const swaps = [
    info.name && [/\b(Church Name|Your Church|Business Name)\b/g, info.name],
    info.name && [/\bCHURCH NAME\b/g, info.name.toUpperCase()],
    info.pastor && [/\b(Minister|Pastor) Name\b/g, info.pastor],
    site && [/\byourchurch\.org\b/g, site],
    info.address && [/\b123 Main St\b/g, info.address.split(',')[0]],
    times && [/\bSundays at (9 & 11|9 and 11|10am)\b/g, times],
    times && [/\bSUNDAYS · 9 & 11 AM\b/g, times.toUpperCase()],
    info.phone && [/\(770\) 555-0100/g, info.phone],
  ].filter(Boolean);
  if (!swaps.length) return pages;
  return pages.map((pg) => ({ ...pg, items: pg.items.map((it) => (it.type === 'text' ? { ...it, text: swaps.reduce((t, [re, to]) => t.replace(re, to), it.text) } : it)) }));
}

/** A small picture of a shape for the add panel: a black silhouette used as a CSS mask, so it takes the text color. */
const iconCache = {};
export function shapeIcon(kind) {
  if (iconCache[kind]) return iconCache[kind];
  if (typeof document === 'undefined') return '';
  const c = document.createElement('canvas'); c.width = 96; c.height = 96;
  const g = c.getContext('2d');
  const wide = ['ribbon', 'hill', 'squiggle', 'zigzag', 'wavelines', 'scribble', 'arrow', 'arrowLine', 'arrowWavy', 'arrowDouble', 'chevrons', 'tri3', 'swipe', 'arrowZigzag', 'arrowTag', 'arrowSplit'].includes(kind);
  const box = wide ? [6, 26, 84, 44] : [12, 12, 72, 72];
  if (['arrowLine', 'arrowDouble', 'swipe', 'arrowDashed'].includes(kind)) { box[0] = 6; box[2] = 84; box[1] = 32; box[3] = 32; }
  if (kind === 'triEq') { box[1] = 17; box[3] = 62; }
  const it = { fill: '#000', thick: kind === 'gridlines' ? 0.04 : STROKED.has(kind) ? Math.min(0.5, 7 / Math.min(box[2], box[3])) : undefined, cycles: kind === 'ribbon' ? 1 : undefined, cols: 4, count: kind === 'rays' ? 12 : undefined };
  fillShape(g, it, kind, box[0], box[1], box[2], box[3], 0, {}, false);
  return (iconCache[kind] = c.toDataURL());
}
