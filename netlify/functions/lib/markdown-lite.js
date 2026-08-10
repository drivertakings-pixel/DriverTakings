// A deliberately small markdown subset for founder blog posts -- not a
// full spec, just enough for a real post: paragraphs, **bold**,
// *italic*, [links](url), # and ## headings (shifted to h2/h3 since the
// page's own h1 is the post title), and - bullet lists.
//
// Shared freely between blog-post-page.js and blog-send-newsletter.js --
// both are server-side Netlify Functions, so a normal require() works.
// It's duplicated separately, not required, into app/founder/blog/index.html
// for its live preview -- that one's browser code, and this repo has no
// shared-module path between Functions and un-bundled browser scripts
// (see hmrc-category-map.js's comment for the same reasoning applied
// elsewhere).

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function mdInline(s) {
  let out = escapeHtml(s);
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return out;
}

function mdLite(md) {
  const blocks = String(md || '').replace(/\r\n/g, '\n').split(/\n{2,}/);
  return blocks.map(block => {
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
    if (!lines.length) return '';
    if (lines[0].startsWith('## ')) return '<h3>' + mdInline(lines[0].slice(3)) + '</h3>';
    if (lines[0].startsWith('# ')) return '<h2>' + mdInline(lines[0].slice(2)) + '</h2>';
    if (lines.every(l => l.startsWith('- '))) {
      return '<ul>' + lines.map(l => '<li>' + mdInline(l.slice(2)) + '</li>').join('') + '</ul>';
    }
    return '<p>' + lines.map(mdInline).join('<br>') + '</p>';
  }).join('\n');
}

module.exports = {escapeHtml, mdInline, mdLite};
