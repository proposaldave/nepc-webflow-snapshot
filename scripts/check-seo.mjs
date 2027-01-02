import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const copy = JSON.parse(readFileSync(join(root, 'scripts/seo-data.json'), 'utf8'));
const structured = JSON.parse(readFileSync(join(root, 'scripts/seo-structured-data.json'), 'utf8'));
const seenTitles = new Set(), seenDescriptions = new Set();
const decode = s => s.replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>');
const text = s => decode(s.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const protectedLinks = s => [...s.matchAll(/(?:href|src)="([^"]*(?:courtreserve\.com|shop\.newenglandpickleball\.com)[^"]*)"/gi)].map(m => m[1]).sort();
const sitemap = readFileSync(join(root, 'dist/sitemap.xml'), 'utf8');
for (const [route, values] of Object.entries(copy)) {
  const relative = `dist${route}index.html`;
  const html = readFileSync(join(root, relative), 'utf8');
  // The existing TV route intentionally displays a single graphic, without site chrome.
  const tvGraphics = {
    '/tv/middleton/': '/tv/middleton.png',
    '/tv/rye/': '/tv/rye-memberships-2027-01-02c.png',
    '/tv/middleton-pro-shop/': '/tv/middleton-memberships-2027-01-02c.png'
  };
  const imageDisplay = Object.hasOwn(tvGraphics, route);
  if (imageDisplay) assert(values.unlisted && html.includes(tvGraphics[route]), 'TV display stays unlisted and retains its approved graphic');
  else {
    assert.equal((html.match(/<h1\b/gi) || []).length, 1, `${route}: H1 count`);
    if (values.h1) assert.equal(text(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)[1]), values.h1, `${route}: descriptive H1 must remain separate from the display slogan`);
  }
  assert.equal((html.match(/rel="canonical"/g) || []).length, 1, `${route}: canonical count`);
  assert(html.includes(`href="https://newenglandpickleball.com${route}"`), `${route}: canonical host`);
  const title = decode(html.match(/<title>(.*?)<\/title>/s)[1]);
  assert.equal(title, values.title);
  if (!values.unlisted) { assert(!seenTitles.has(title), `${route}: duplicate title`); seenTitles.add(title); }
  const description = decode(html.match(/<meta name="description" content="([^"]*)"/)[1]);
  assert.equal(description, values.description);
  if (!values.unlisted) { assert(!seenDescriptions.has(description), `${route}: duplicate description`); seenDescriptions.add(description); }
  assert.equal(sitemap.includes(`<loc>https://newenglandpickleball.com${route}</loc>`), !values.unlisted, `${route}: sitemap follows indexability`);
  if (!imageDisplay) assert(html.includes('tel:+19783073820') && html.includes('tel:+16039451139'), `${route}: footer phone links`);
  assert.equal(/<meta[^>]*noindex/i.test(html), !!values.unlisted, `${route}: robots follow indexability`);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert(schema['@graph'].some(n => n['@type'] === 'Organization'));
  assert(!schema['@graph'].some(n => ['Review', 'AggregateRating'].includes(n['@type'])));
  if (route === '/gift-cards/') {
    assert.deepEqual([...new Set(protectedLinks(html))].sort(), [
      'https://shop.newenglandpickleball.com/products/nepc-gift-card?utm_source=copyToPasteBoard&amp;utm_medium=product-links&amp;utm_content=web',
      'https://shop.newenglandpickleball.com/buy/46887012729082:1'
    ].sort(), 'Gift cards must retain the original shop fallback and the verified default checkout variant');
  }
  if (route !== '/') assert(schema['@graph'].some(n => n['@type'] === 'BreadcrumbList'));
  for (const q of structured.faq[route]?.mainEntity || []) {
    assert(text(html).includes(q.name), `${route}: FAQ question not in page`);
    assert(text(html).includes(q.acceptedAnswer.text), `${route}: FAQ answer not in page`);
  }
  if (route === '/get-started/') {
    assert.deepEqual([...new Set(protectedLinks(html))].sort(), [
      'https://app.courtreserve.com/Online/Memberships/Public/7432',
      'https://app.courtreserve.com/Online/Memberships/Public/13164',
      'https://app.courtreserve.com/Online/Portal/Index/7432',
      'https://app.courtreserve.com/Online/Portal/Index/13164'
    ].sort(), 'Account guide retains verified registration and sign-in destinations');
  }
  if (route === '/junior-academy/') {
    assert.deepEqual([...new Set(protectedLinks(html))].sort(), [
      'https://app.courtreserve.com/Online/Events/Details/7432/Y6F6UEX7432974?resId=66398997',
      'https://app.courtreserve.com/Online/Events/Details/7432/IR533H27432451?resId=66394958',
      'https://app.courtreserve.com/Online/Events/Details/13164/4CYDUUN1316497?resId=66410395'
    ].sort(), 'Junior Academy retains all three verified registration links');
    assert.deepEqual(text(html).match(/\$[\d,.]+/g), [
      '$163', '$180', '$48', '$53', '$163', '$180', '$48', '$53',
      '$163', '$180', '$48', '$53'
    ], 'Junior Academy retains verified package and drop-in prices');
  }
  if (!values.unlisted && !['/middleton/', '/rye/', '/founder-story/', '/gift-cards/', '/junior-academy/', '/get-started/'].includes(route)) {
    const before = execFileSync('git', ['show', `4072e90:${relative}`], { cwd: root, encoding: 'utf8', maxBuffer: 5e6 });
    const expectedDestinations = new Set(protectedLinks(before));
    // Gift promotions now open the redesigned internal landing page. The
    // original shop purchase URL is checked separately on /gift-cards/ above.
    expectedDestinations.delete('https://shop.newenglandpickleball.com/products/nepc-gift-card?utm_source=copyToPasteBoard&amp;utm_medium=product-links&amp;utm_content=web');
    if (route === '/club-news/junior-academy-summer-camp/') {
      // These five expired sessions now redirect to the generic club portal.
      for (const id of ['ZOGOSAD13164853', 'GKGIRM113164984', 'ABYZ6CY131644', 'PZJ7CED1316453', 'M3FSLH613164909']) {
        expectedDestinations.delete('https://app.courtreserve.com//Online/Events/Details/13164/' + id);
      }
      assert(html.includes('<a href="/junior-academy/">Explore current Junior Academy programs</a>'));
    }
    if (['/community-events/', '/glow-in-the-dark/'].includes(route)) {
      // The owner explicitly retired this past event-details link. Glow now
      // presents the offered experience and event-inquiry path instead.
      expectedDestinations.delete('https://app.courtreserve.com/Online/Events/Details/13164/A8K47F313164330?resId=58624351');
    }
    // Find Your Play also links directly to the two existing club portals.
    // Keep the exact original embed/shop URLs and allow only these known additions.
    if (route === '/calendar/') {
      expectedDestinations.add('https://app.courtreserve.com/Online/Portal/Index/13164');
      expectedDestinations.add('https://app.courtreserve.com/Online/Portal/Index/7432');
    }
    if (route === '/new-to-pickle-ball/') {
      // Inline beginner discovery retains the exact existing club portals and
      // location-specific Quick Start widgets as its registration fallback.
      for (const destination of [
        'https://app.courtreserve.com/Online/Portal/Index/7432',
        'https://app.courtreserve.com/Online/Portal/Index/13164',
        'https://widgets.courtreserve.com/Online/Public/EmbedCode/7432/47383',
        'https://widgets.courtreserve.com/Online/Public/EmbedCode/13164/47384'
      ]) expectedDestinations.add(destination);
      for (const destination of ["https://app.courtreserve.com//online/publicbookings/7432?tab=explore&amp;eventId=2439548&amp;reservationId=65648028", "https://app.courtreserve.com//online/publicbookings/7432?tab=explore&amp;eventId=2439548&amp;reservationId=65644222", "https://app.courtreserve.com//online/publicbookings/7432?tab=explore&amp;eventId=2439548&amp;reservationId=65644223", "https://app.courtreserve.com//online/publicbookings/7432?tab=explore&amp;eventId=2439548&amp;reservationId=65644224", "https://app.courtreserve.com//online/publicbookings/13164?tab=explore&amp;eventId=2471530&amp;reservationId=66411085", "https://app.courtreserve.com//online/publicbookings/13164?tab=explore&amp;eventId=2471534&amp;reservationId=66411135"]) expectedDestinations.add(destination);
    }
    assert.deepEqual([...new Set(protectedLinks(html))].sort(), [...expectedDestinations].sort(), `${route}: booking/shop destinations changed`);
    // Current published plan prices. Monthly equivalents use annual / 12,
    // rounded to whole dollars; the annual totals remain the actual charges.
    const monthlyEquivalent = annual => `$${Math.round(annual / 12)}`;
    const expectedPrices = route === '/membership/' ? [
      '$0', '$8', '$149', '$8', '$79',
      monthlyEquivalent(800), '$800', '$700', monthlyEquivalent(700),
      monthlyEquivalent(600), '$600', '$500', monthlyEquivalent(500), '$8',
      monthlyEquivalent(3400), '$3,400', '$0',
      '$149', '$149', '$79', '$0', '$0', '$8', '$0', '$8',
      '$149', '$800', '$600', '$3,400', '$700', '$500',
      '$8', '$0', '$8', '$8.00', '$0', '$0', '$149', '$12', '$16'
    ] : text(before).match(/\$[\d,.]+/g);
    assert.deepEqual(text(html).match(/\$[\d,.]+/g), expectedPrices, `${route}: prices changed`);
    if (route === '/membership/') {
      for (const annual of ['$800', '$600', '$3,400']) {
        assert(text(html).includes(`${annual} billed annually`), `${annual}: annual billing must be visible`);
      }
      assert(text(html).includes('Month to month. Cancel any time.'), 'Pink retains monthly billing');
      assert(text(html).includes('monthly equivalents, rounded to the nearest dollar'), 'Annual equivalents must explain rounding');
      assert(text(html).includes('full year paid upfront'), 'Annual equivalents must explain payment timing');
    }
    if (route.startsWith('/legal-pages/')) {
      assert.equal(text(html.match(/<main\b[\s\S]*?<\/main>/)[0]), text(before.match(/<main\b[\s\S]*?<\/main>/)[0]).replace("[insert email]", "Middleton@Nepclub.com "), `${route}: legal wording changed`);
    }
  }
  for (const [, src] of html.matchAll(/<img\b[^>]*src="(\/[^"]*)"/g)) {
    assert(existsSync(join(root, 'dist', decodeURIComponent(decode(src).split("?")[0]))), `${route}: missing image ${src}`);
  }
}
assert(!sitemap.includes('/social-events/'));
const headers = readFileSync(join(root, 'dist/_headers'), 'utf8').replaceAll('\r\n', '\n');
assert(headers.includes('https://nepc-website.pages.dev/*\n  X-Robots-Tag: noindex'));
console.log(`PASS: ${seenTitles.size} indexable routes; metadata, H1, canonical, schema, sitemap, footer, images, protected booking links, prices and policy wording.`);

