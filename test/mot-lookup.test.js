const test = require('node:test');
const assert = require('node:assert/strict');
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
