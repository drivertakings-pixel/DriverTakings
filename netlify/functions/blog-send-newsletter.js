// Founder-only. Emails one published post to every user with
// profiles.marketing_consent = true -- the mailing list that already
// exists (built from the marketing preference toggle on Account), not a
// separate newsletter subscriber list. One Brevo transactional-email
// call per recipient, same approach as weekly-recap-email.js and for
// the same reason: fine at this user count, worth revisiting if volume
// grows enough for it to matter.
//
// Deliberately a manual, explicit action (a button in
// app/founder/blog/) rather than auto-sending on publish -- publishing
// to the web page and emailing the whole list are different-weight
// decisions and shouldn't be the same click.
const {requireFounder} = require('./lib/founder-auth');
const {mdLite} = require('./lib/markdown-lite');

const SUPABASE_URL = 'https://srmcrwqvqsrjpkrymkth.supabase.co';

function emailHtml({title, bodyHtml, url}) {
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#111827">
<p style="color:#6b7280;margin:0 0 6px;font-size:12px;text-transform:uppercase;letter-spacing:.05em">DriverTakings blog</p>
<h1 style="margin:0 0 18px;font-size:1.5rem">${title}</h1>
<div style="line-height:1.6">${bodyHtml}</div>
<p style="margin-top:24px"><a href="${url}" style="color:#b45309">Read this on the site →</a></p>
<p style="color:#9ca3af;font-size:12px;margin-top:28px">You're getting this because you opted in to DriverTakings updates. Turn it off anytime under Account → Marketing preferences.</p>
</div>`;
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return {statusCode: 405, body: JSON.stringify({error: 'Method not allowed'})};
  try {
    const gate = await requireFounder(event);
    if (gate.error) return gate.error;

    const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const brevoKey = process.env.BREVO_API_KEY;
    const senderEmail = process.env.BREVO_SENDER_EMAIL;
    const senderName = process.env.BREVO_SENDER_NAME || 'DriverTakings';
    if (!service) return {statusCode: 500, body: JSON.stringify({error: 'SUPABASE_SERVICE_ROLE_KEY is not configured.'})};
    if (!brevoKey || !senderEmail) return {statusCode: 500, body: JSON.stringify({error: 'BREVO_API_KEY / BREVO_SENDER_EMAIL is not configured.'})};

    const {postId} = JSON.parse(event.body || '{}');
    if (!postId) return {statusCode: 400, body: JSON.stringify({error: 'Missing postId.'})};

    const headers = {apikey: service, Authorization: 'Bearer ' + service};

    const postRes = await fetch(`${SUPABASE_URL}/rest/v1/blog_posts?id=eq.${encodeURIComponent(postId)}&select=*`, {headers});
    const post = (await postRes.json())[0];
    if (!post) return {statusCode: 404, body: JSON.stringify({error: 'Post not found.'})};
    if (!post.published) return {statusCode: 400, body: JSON.stringify({error: 'Publish the post before emailing it — the link in the newsletter would 404 otherwise.'})};

    const url = `https://drivertakings.co.uk/blog/${post.slug}`;
    const html = emailHtml({title: post.title, bodyHtml: mdLite(post.body_markdown), url});

    // All auth users (paginated), then filter to marketing_consent = true.
    let users = [], page = 1;
    while (true) {
      const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?page=${page}&per_page=1000`, {headers});
      if (!r.ok) throw new Error('Could not list users (' + r.status + ').');
      const j = await r.json();
      const batch = j.users || [];
      users.push(...batch);
      if (batch.length < 1000) break;
      page++;
    }

    const profRes = await fetch(`${SUPABASE_URL}/rest/v1/profiles?select=id,first_name,preferred_name,marketing_consent&marketing_consent=eq.true`, {headers});
    if (!profRes.ok) throw new Error('Could not read profiles (' + profRes.status + ').');
    const optedIn = new Set((await profRes.json()).map(p => p.id));

    let sent = 0, failed = 0;
    for (const user of users) {
      if (!optedIn.has(user.id) || !user.email) continue;
      try {
        const r = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {'api-key': brevoKey, 'Content-Type': 'application/json'},
          body: JSON.stringify({
            sender: {name: senderName, email: senderEmail},
            to: [{email: user.email}],
            subject: post.title,
            htmlContent: html
          })
        });
        if (!r.ok) {failed++; console.error('Brevo send failed for', user.email, r.status, await r.text().catch(() => '')); continue;}
        sent++;
      } catch (e) {failed++; console.error('Brevo send error for', user.email, e);}
    }

    return {statusCode: 200, headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store'}, body: JSON.stringify({sent, failed, recipients: optedIn.size})};
  } catch (err) {
    console.error('blog-send-newsletter error:', err);
    return {statusCode: 500, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({error: err.message || 'Could not send the newsletter.'})};
  }
};
