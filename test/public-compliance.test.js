const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const publicHtml = [
  'index.html',
  'faq/index.html',
  'privacy/index.html',
  'terms/index.html',
  'install/index.html',
  'blog/index.html',
  'login/index.html',
];

test('FAQ MTD copy is dated 31 December 2026 and does not claim HMRC recognition', () => {
  const html = read('faq/index.html');
  assert.match(html, /Facts correct as of 31 December 2026/);
  assert.doesNotMatch(html, /approved software like DriverTakings/);
  assert.doesNotMatch(html, /Final Declaration/);
  assert.match(html, /HMRC has not recognised DriverTakings as Making Tax Digital software/);
  assert.match(html, /waitlist-only/);
  assert.match(html, /does not submit anything to HMRC today/);
  assert.match(html, /over £50,000 from 6 April 2026/);
  assert.match(html, /over £30,000 from 6 April 2027/);
  assert.match(html, /over £20,000 from 6 April 2028/);
  assert.match(html, /https:\/\/www\.gov\.uk\/guidance\/find-out-if-and-when-you-need-to-use-making-tax-digital-for-income-tax/);
  assert.match(html, /https:\/\/www\.gov\.uk\/guidance\/find-software-that-works-with-making-tax-digital-for-income-tax/);
});

test('public footers hide the empty blog and keep FAQ', () => {
  for (const file of publicHtml) {
    const html = read(file);
    const footer = html.match(/<footer[\s\S]*?<\/footer>/);
    assert.ok(footer, file + ' should have a footer');
    assert.doesNotMatch(footer[0], /href="\/blog\/"/);
  }
  const generated = read('netlify/functions/blog-post-page.js');
  const generatedFooter = generated.match(/<footer>[\s\S]*?<\/footer>/);
  assert.ok(generatedFooter, 'blog post pages should have a footer');
  assert.doesNotMatch(generatedFooter[0], /href="\/blog\/"/);
});

test('sitemap includes FAQ and omits the empty blog', () => {
  const xml = read('sitemap.xml');
  assert.match(xml, /https:\/\/drivertakings\.co\.uk\/faq\//);
  assert.doesNotMatch(xml, /https:\/\/drivertakings\.co\.uk\/blog\//);
});

test('terms and privacy say HMRC submission is not live', () => {
  const terms = read('terms/index.html');
  const privacy = read('privacy/index.html');
  assert.match(terms, /does not submit anything to HMRC today/);
  assert.match(terms, /You remain responsible for filing/);
  assert.doesNotMatch(terms, /submit summary figures to HMRC on your behalf/);
  assert.match(privacy, /does not submit anything to HMRC today/);
  assert.match(privacy, /Automatic MOT lookups are currently unavailable/);
  assert.doesNotMatch(privacy, /DVSA/);
  assert.doesNotMatch(terms, /DVSA/);
});

test('homepage fallback matches the default demo inputs and MTD stays waitlist-only', () => {
  const html = read('index.html');
  assert.match(html, /id="demoProfit">£145\.00/);
  assert.match(html, /id="demoCosts">£35\.00/);
  assert.match(html, /£7\.49/);
  assert.match(html, /Waitlist only — not open to buy/);
  assert.doesNotMatch(html, /Same figures, sent to HMRC for you/);
  assert.doesNotMatch(html, /Waiting on HMRC production approval/);
});

test('service worker cache version was bumped for the public copy update', () => {
  assert.match(read('service-worker.js'), /drivertakings-v2\.7\.4/);
});
