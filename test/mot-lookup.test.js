const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Features = require('../assets/features');
const { handler } = require('../netlify/functions/dvsa-mot-lookup');

test('MOT lookup stays switched off until DVSA access is restored', () => {
  assert.equal(Features.MOT_LOOKUP_ENABLED, false);
});

test('disabled MOT lookup returns a friendly unavailable response', async () => {
  const r = await handler({
    httpMethod: 'POST',
    headers: {},
    body: '{"registration":"AB12CDE"}',
  });
  assert.equal(r.statusCode, 503);
  const body = JSON.parse(r.body);
  assert.equal(body.unavailable, true);
  assert.match(body.error, /temporarily unavailable/i);
  assert.match(body.error, /MOT expiry date/i);
});

test('MOT lookup still rejects non-POST requests', async () => {
  const r = await handler({ httpMethod: 'GET', headers: {} });
  assert.equal(r.statusCode, 405);
});

test('driver page keeps manual MOT fields and hides lookup while the flag is off', () => {
  const html = fs.readFileSync(path.join(__dirname, '../app/driver/index.html'), 'utf8');
  assert.match(html, /id="motExpiry"/);
  assert.match(html, /id="checkMotWrap" hidden/);
  assert.match(html, /Features\.MOT_LOOKUP_ENABLED/);
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  assert.doesNotThrow(() => new Function(script));
});

test('privacy page no longer describes a live DVSA MOT lookup', () => {
  const html = fs.readFileSync(path.join(__dirname, '../privacy/index.html'), 'utf8');
  assert.match(html, /Automatic MOT lookups are currently unavailable/);
  assert.doesNotMatch(html, /DVSA/);
  assert.doesNotMatch(html, /look up your vehicle's MOT status/);
});
