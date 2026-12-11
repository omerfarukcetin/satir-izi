// Makaleler: okunan makale ve yazılar kitaplarla aynı kayıtta tutulur (type: 'makale').
// Alıntıları, konuları, şahsiyetleri, haritası ve PDF'i kitaplarınkiyle aynı yoldan çalışır.
import { el, toast } from './utils.js';
import { BOOK_STATUSES } from './database.js';
import { saveBook } from './store.js';
import { button, field, select } from './ui.js';

const ART_STATUS = { okunacak: 'Okuyacağım', okunuyor: 'Okuyorum', tamamlandi: 'Okudum', yarim: 'Yarım kaldı' };

/** Bağlantı yalnızca http/https ise açılabilir; başka şemalar (javascript: vb.) kabul edilmez */
export const safeUrl = u => (typeof u === 'string' && /^https?:\/\/[^\s"'<>]{3,1500}$/i.test(u.trim()) ? u.trim() : '');

/** Bağlantıdan site adı: "www.dergipark.org.tr/…" → "dergipark.org.tr" */
export function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } }

/** Makale ekle / düzenle. Kaydedilen kaydı döndürür, vazgeçilirse null. */
export function openArticleForm(art = null) {
  return new Promise(resolve => {
    let result = null;
    const today = new Date().toISOString().slice(0, 10);
    const inp = (name, attrs = {}) => el('input', { name, ...attrs });
    const f = {
      url: inp('url', { type: 'url', inputmode: 'url', placeholder: 'https://…', value: art?.url || '' }),
      title: inp('title', { required: true, maxlength: 300, value: art?.title || '' }),
      author: inp('author', { maxlength: 200, value: art?.author || '' }),
      source: inp('source', { maxlength: 160, placeholder: 'Dergi, gazete, site…', value: art?.source || '' }),
      status: select(BOOK_STATUSES.map(s => ({ value: s.value, label: ART_STATUS[s.value] || s.label })), art?.status || 'tamamlandi'),
      endDate: inp('endDate', { type: 'date', max: today, value: art?.endDate || (art ? '' : today) }),
      review: el('textarea', { rows: 3, maxlength: 50000, placeholder: 'Kısa not ya da değerlendirme (isteğe bağlı)' }, art?.review || ''),
    };
    // Bağlantı yapıştırılınca yayın adı boşsa site adı önerilir
    f.url.addEventListener('change', () => { if (!f.source.value.trim() && safeUrl(f.url.value)) f.source.value = hostOf(f.url.value); });
    const syncDate = () => { f.endDate.closest('.field').hidden = f.status.value !== 'tamamlandi'; };
    f.status.addEventListener('change', syncDate);

    const form = el('form', { method: 'dialog', class: 'form' },
      el('h2', {}, art ? 'Makaleyi düzenle' : 'Makale ekle'),
      field('Bağlantı', f.url, 'İsteğe bağlı. Makalenin adresi saklanır; tıklayınca açılır.'),
      field('Başlık', f.title),
      el('div', { class: 'grid-2' }, field('Yazar', f.author), field('Yayın / site', f.source)),
      el('div', { class: 'grid-2' }, field('Durum', f.status), field('Okuduğum tarih', f.endDate)),
      field('Notum', f.review),
      el('div', { class: 'row-actions end sticky-actions' },
        button('Vazgeç', { onClick: () => dlg.close() }),
        button(art ? 'Kaydet' : 'Ekle', { variant: 'primary', icon: 'check', attrs: { type: 'submit' } })));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const title = f.title.value.trim();
      if (!title) { toast('Başlık gerekli.'); f.title.focus(); return; }
      const rawUrl = f.url.value.trim();
      if (rawUrl && !safeUrl(rawUrl)) { toast('Bağlantı http:// ya da https:// ile başlamalı.'); f.url.focus(); return; }
      const status = f.status.value;
      result = await saveBook({
        ...(art || {}), type: 'makale', title, author: f.author.value.trim(), source: f.source.value.trim(), url: safeUrl(rawUrl),
        status, endDate: status === 'tamamlandi' ? (f.endDate.value || today) : (art?.endDate || ''), review: f.review.value,
      });
      dlg.close();
    });
    const dlg = el('dialog', { class: 'dialog dialog-wide' }, form);
    dlg.addEventListener('close', () => { dlg.remove(); resolve(result); });
    document.body.append(dlg);
    dlg.showModal(); syncDate();
    (art ? f.title : f.url).focus();
  });
}

/** Yeni makale ekleyip sayfasını açar; ardından metin yapıştırma penceresi gelir */
export async function addArticle() {
  const a = await openArticleForm();
  if (!a) return null;
  toast('Makale eklendi. Altını çizdiğin kısımları yapıştırabilirsin.');
  location.hash = `#/kitap/${encodeURIComponent(a.id)}?yapistir=1`;
  return a;
}
