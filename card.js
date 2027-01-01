{
const ring = document.querySelector('.face .ring'), qr = document.querySelector('#qr'), share = document.querySelector('#share');
// The gear around the portrait turns with the scroll.
let tick = 0;
if (!matchMedia('(prefers-reduced-motion:reduce)').matches)
  addEventListener('scroll', () => { if (!tick) tick = requestAnimationFrame(() => { tick = 0; ring.setAttribute('transform', `rotate(${scrollY / 9})`); }); }, { passive: true });
document.querySelector('#show').onclick = () => qr.showModal();
document.querySelector('.x').onclick = () => qr.close();
share.onclick = async () => {
  const { url, name } = share.dataset;
  if (navigator.share) { try { await navigator.share({ title: name, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); share.textContent = 'Link copied'; } catch { share.textContent = url.replace('https://www.', ''); }
};
}
