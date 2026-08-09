// Opt-in cookie consent for Google Analytics 4. Nothing tracks until the
// visitor actively clicks Accept -- this is the correct, PECR/UK-GDPR
// compliant approach, not a decorative banner that loads GA regardless.
// Choice is remembered in localStorage so returning visitors aren't asked
// again. Shared across every public page via <script src="/assets/cookie-consent.js">.
(function(){
  const GA_ID='G-KKSPGQ01XF';
  const KEY='dt_cookie_consent';

  function loadGA(){
    const s=document.createElement('script');
    s.async=true;
    s.src='https://www.googletagmanager.com/gtag/js?id='+GA_ID;
    document.head.appendChild(s);
    window.dataLayer=window.dataLayer||[];
    function gtag(){dataLayer.push(arguments)}
    window.gtag=gtag;
    gtag('js',new Date());
    gtag('config',GA_ID);
  }

  function showBanner(){
    const bar=document.createElement('div');
    bar.id='cookieConsent';
    bar.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#111827;border-top:1px solid #2a3545;padding:16px;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:center;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;box-shadow:0 -10px 30px rgba(0,0,0,.35)';
    bar.innerHTML='<p style="margin:0;color:#dbe3ec;font-size:.86rem;max-width:520px;flex:1 1 260px">We use optional cookies to understand how visitors use DriverTakings. Nothing is tracked unless you accept. See our <a href="/privacy/" style="color:#fbbf24">Privacy Policy</a>.</p>'
      +'<div style="display:flex;gap:8px;flex:none">'
      +'<button id="cookieDecline" style="border:1px solid #475569;background:transparent;color:#fff;border-radius:9px;padding:9px 16px;font-weight:700;cursor:pointer">Decline</button>'
      +'<button id="cookieAccept" style="border:none;background:#fbbf24;color:#111827;border-radius:9px;padding:9px 16px;font-weight:800;cursor:pointer">Accept</button>'
      +'</div>';
    document.body.appendChild(bar);
    document.getElementById('cookieAccept').addEventListener('click',()=>{
      localStorage.setItem(KEY,'accepted');
      bar.remove();
      loadGA();
    });
    document.getElementById('cookieDecline').addEventListener('click',()=>{
      localStorage.setItem(KEY,'declined');
      bar.remove();
    });
  }

  const choice=localStorage.getItem(KEY);
  if(choice==='accepted') loadGA();
  else if(choice!=='declined') document.addEventListener('DOMContentLoaded',showBanner);
})();
