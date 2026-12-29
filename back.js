// «رجوع» on the pages that stand outside the shop (policies, terms, privacy, account deletion, about): back to where the visitor came from in the shop,
// or to the home page when he opened the page from outside (Ahmed, 2026-12-29). Without scripts the link simply opens the home page.
(function () {
  var s = document.createElement('style');
  s.textContent = '.bkb{position:sticky;top:12px;z-index:9;display:flex;width:max-content;align-items:center;gap:8px;min-height:46px;box-sizing:border-box;padding:0 20px 0 24px;margin:0 0 18px;border:1px solid rgba(242,193,78,.7);border-radius:99px;background:#0a1222;color:#ffe2a0;font:700 1rem/1 Tahoma,Arial,sans-serif;text-decoration:none;box-shadow:0 12px 26px -12px #000}.bkb:hover,.bkb:active{background:#f2c14e;color:#1a1205}.bkb:focus-visible{outline:3px solid #f2c14e;outline-offset:3px}.bkb svg{width:20px;height:20px}';
  document.head.appendChild(s);
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('.bkb'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    var own = false; try { own = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch (x) {}
    if (own && history.length > 1) { e.preventDefault(); history.back(); }
  });
})();
