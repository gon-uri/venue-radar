// Counts one visit per page view with GoatCounter, without cookies or storage
// (ADR-071). Our own few lines instead of GoatCounter's count.js, which sends the
// whole query string: here that can hold a shared shortlist, a search or a Giscus
// sign-in code. Only campaign labels and a bare referring address leave the page.
(() => {
  const COUNTER = "https://venue-radar.goatcounter.com/count";
  const CAMPAIGN = /^(utm_campaign|utm_source|campaign|ref|src|source)$/;
  // Local copies, forks and embedded frames are not visits.
  if (location.hostname !== "gon-uri.github.io" || window.top !== window) return;

  const send = () => {
    const canonical = document.querySelector('link[rel="canonical"]');
    const visit = new URLSearchParams({
      p: canonical ? new URL(canonical.href).pathname : location.pathname,
      t: document.title,
      s: screen.width,
    });
    const labels = new URLSearchParams([...new URLSearchParams(location.search)].filter(([name]) => CAMPAIGN.test(name))).toString();
    if (labels) visit.set("q", `?${labels}`);
    const referrer = document.referrer.split(/[?#]/)[0];
    if (referrer && !referrer.startsWith(`${location.origin}/`)) visit.set("r", referrer);
    if (navigator.webdriver) visit.set("b", "153");
    fetch(`${COUNTER}?${visit}`, {mode: "no-cors", credentials: "omit", keepalive: true}).catch(() => { /* blocked: nothing to do */ });
  };

  // After load, so an old link that redirects to a series page counts once.
  window.addEventListener("load", () => {
    if (document.visibilityState === "visible") send();
    else document.addEventListener("visibilitychange", send, {once: true});
  });
})();
