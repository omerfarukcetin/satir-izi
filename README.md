# Bir İki Satır (eski adıyla Satır İzi)

**Okudukların kaybolmasın.**

Satır İzi, basılı kitaplarda altını çizdiğin, fosforlu kalemle boyadığın veya kenarına işaret koyduğun satırları
yapay zekâ (Google Gemini) yardımıyla dijital arşivine aktaran kişisel kitap notları uygulamasıdır.
Sunucusu yoktur; GitHub Pages üzerinde çalışan bir PWA'dır ve bütün verin kendi cihazında kalır.

Canlı adres: https://omerfarukcetin.github.io/satir-izi/

**Temel akış:** Kitabı seç → Fotoğraf çek veya yükle → Yapay zekâ işaretli metinleri çıkarsın → Kontrol et → Kaydet.

---

## Özellikler (v3.10.0)

- **Otomatik doldurma:** “Kapağın fotoğrafını çek” ile ad ve yazar (arka kapak da eklenirse ISBN ve yayınevi) Gemini ile okunur;
  ISBN bulunursa Google Books ve Open Library’den sayfa sayısı, yayınevi ve kapak tamamlanır. ISBN elle de aranabilir.
  Çekilen fotoğraf kapak olarak kullanılmaz ve saklanmaz; yalnızca boş alanlar doldurulur.
  Kitap bağlantısı (1000kitap, Kitapyurdu, D&R, İdefix, Amazon…) yapıştırılırsa Gemini sayfayı okur (URL bağlamı);
  sayfa açılamazsa (veya Gemini kotası doluysa) bağlantıdaki ad ücretsiz kataloglarda aranır ve bu ekranda belirtilir.
  Google araması kullanılmaz (Gemini 3 ücretsiz katmanında kapalıdır ve ücretli olabilir).
  Sayfadaki kapak görseli de alınır: cihaza kopyalanabiliyorsa saklanır, site izin vermiyorsa adresiyle gösterilir
  (görsel yüklenip dikey bir kapak olduğu doğrulanmadan kabul edilmez).
- **Kitaplar:** ad ve yazar zorunlu; yayınevi, kapak, ISBN, kategori, sayfa sayıları, tarihler, okuma durumu
  (Okunacak / Okunuyor / Tamamlandı / Yarım bırakıldı), puan ve kişisel değerlendirme isteğe bağlı.
  Arama, duruma göre filtreleme, sıralama, onaylı silme.
- **Kitap detayı:** kapak, ilerleme çubuğu, istatistikler, sayfa sırasına göre alıntılar, kişisel notlar,
  tarama ve elle alıntı ekleme, Markdown / TXT / CSV dışa aktarma.
- **Fotoğraf tarama:** kamera, galeri, sürükle-bırak veya panodan yapıştırma; döndürme ve kırpma;
  sayfa numarasını otomatik okuma ya da elle girme.
- **Onay ekranı:** yapay zekânın bulduğu alıntılar arşive doğrudan eklenmez. Orijinal fotoğrafın yanında metni düzeltme,
  sayfa numarası değiştirme, silme, yeni alıntı ekleme, birleştirme, imleçten ayırma, seçerek kaydetme.
  Modelin emin olmadığı alıntılar sarı ile işaretlenir, mükerrer alıntılar uyarı verir.
  Taslak IndexedDB'ye kaydedilir; uygulama kapansa bile kaldığın yerden devam edersin.
- **Toplu tarama:** aynı kitabın birden fazla sayfasını (en fazla 60) tek seferde ekle: galeriden çoklu seçim,
  kamerayla tek tek çekim, sürükle-bırak. Listeden çıkarma, sıra değiştirme, döndürme ve kırpma.
  Fotoğraflar **sırayla** taranır (paralel istek yok); aralarına ayarlanabilir bekleme konur.
  İlerleme ekranı: toplam, tamamlanan, bekleyen, başarısız, bulunan alıntı ve yüzde.
  Duraklat, hemen durdur, başarısızları yeniden dene. Kota dolunca veya bağlantı kopunca iş kendiliğinden duraklar;
  tamamlananlar kaybolmaz. Uygulama kapanırsa iş “duraklatıldı” olarak açılır ve kaldığı yerden devam eder.
  Bütün sonuçlar tek bir **toplu onay** ekranında kontrol edilip kaydedilir.
  Not: tarayıcı arka plandaki işlemi durdurabilir; tarama sırasında ekran açık tutulmalıdır
  (destekleyen tarayıcılarda ekranın kapanması engellenir).
- **Alıntılarım:** tüm kitaplarda Türkçe büyük/küçük harf duyarlı arama, kitap ve favori filtresi,
  kişisel not ve etiketler, panoya kopyalama.
- **Hesap ve eşitleme (isteğe bağlı):** Emanet ve Sefer ile aynı Supabase projesi ve aynı hesapla e-posta/şifre girişi.
  Kitaplar, alıntılar, notlar, eşitlenen ayarlar (model, tema, yazı boyutu, tarama ayarları) ve Gemini API anahtarı
  bütün cihazlarda eşitlenir. Eşitleme **kayıt düzeyindedir**: iki cihazda ayrı ayrı eklenen alıntıların ikisi de korunur,
  aynı kayıt iki yerde değiştiyse yeni olan kazanır, silinenler diğer cihazlardan da silinir. Her günün son hâli
  30 gün boyunca otomatik bulut yedeği olarak saklanır (API anahtarı hariç). Giriş yapmadan kullanım aynen sürer.
- **Sefer bağlantısı:** Satır İzi, Sefer’in içinde “Kitaplar” sekmesi olarak açılır (ayrıca bağımsız da çalışır).
  Sefer’deki okuma görevi bir Satır İzi kitabına bağlanabilir: Sefer’de girilen sayfalar Satır İzi’deki ilerlemeye,
  Satır İzi’de “Bugün okudum” ile girilenler Sefer’deki göreve işlenir; kitap bitince iki tarafta da tamamlanır.
  Sefer’in Bugün ekranında arşivden “günün satırı” gösterilir.
- **Geçmiş kitaplar:** Kitaplarım → “Okuduğum bir kitap” ile bitirme tarihiyle eklenir (okunan sayfa = toplam sayfa).
- **Toplu elle alıntı:** Kitap sayfasında “Toplu alıntı gir”: alıntıları boş satırla ayırarak yapıştır; “s. 42”, “42:”, “(s. 42)”
  sayfa işaretleri ayrılır. Eklenme tarihi varsayılan olarak kitabın bitirme tarihidir (istatistikler doğru aya düşer).
- **İstatistik:** yıl ve ay seçimi; bitirilen kitap, okunan sayfa, alıntı ve not sayıları; aylara göre grafikler;
  en çok okunan yazarlar, kategoriler, etiketler; yıllar tablosu. Ana sayfada yılın özeti.
- **Konular (arşivin temeli):** her alıntı bir **kategori › ana konu** başlığı altında durur; yan konu (en çok 1)
  isteğe bağlıdır. Konular bir **konu listesinden** seçilir (Alıntılarım → Konular): kategoriler açılır, konular alıntı
  sayılarıyla görünür; konu ekleme, yeniden adlandırma, başka konuyla birleştirme, başka kategoriye taşıma ve silme
  (alıntılar silinmez) buradan yapılır. Liste eşitlenir. Başlangıç listesi eski konu listesinden (Dijital Yaşam ve
  Davranış, Dil ve Kültür, Din ve Ahlak, Tarih ve Medeniyet, Zihin ve Beyin…) ve mevcut kategorilerden oluşur.
- **Yapay zekâ ile sınıflandırma:** konuyu yalnızca konu listesinden seçer; uygun konu yoksa “yeni konu” önerir —
  kartta “yeni konu” diye işaretlenir, onaylarsan listeye eklenir. Etiketler isteğe bağlıdır (en çok 2), yalnızca
  konunun karşılamadığı ayırt edici kavramlar için. Öneriler onaylanmadan kaydedilmez.
- **Şahsiyetler:** alıntıda adı geçen ya da alıntının hakkında olduğu kişiler (II. Abdülhamid, İmam Gazâlî…) ayrı
  tutulur: düzenleme penceresinde ayrı “Şahsiyetler” alanı, kartta kişi simgeli satır, Konular sayfasında “Şahsiyetler”
  sekmesi (kategoriye göre gruplu). Şahsiyet konulara bağlanır: alıntılarında geçen konular kendiliğinden, istenenler
  elle (“Konulara bağla”). Konu sayfasında o konunun şahsiyetleri, şahsiyet sayfasında bağlı konuları görünür.
  Yeniden adlandırma, aynı kişinin farklı yazımlarını birleştirme ve kaldırma vardır. Yapay zekâ şahsiyeti konu ya da
  etiket yapmaz; alıntı bir şahsiyet hakkındaysa konuyu onun bağlı olduğu konudan seçer (ör. Osmanlı Devleti).
- **Konu düzenine geçiş (bir kez):** Bilgi Arşivim’de “Önizle” ile ne değişeceği gösterilir: “Din ve Maneviyat” ve
  “Ahlak ve Değerler” → Din ve Ahlak, “Psikoloji” → Zihin ve Beyin; alıntılardaki konular listeye katılır; etiketler
  silinir (kişiler ve notlardaki #etiketler kalır). Önce yedek indirme düğmesi vardır; onaylamadan hiçbir şey değişmez.
- **Etiketler ve bağlantılar (Obsidian tarzı):** alıntılara ve notlara isteğe bağlı etiket; notlarda `#etiket` ve
  `[[Kitap adı]]`; alıntılar/notlar arası iki yönlü “ilgili” bağlantısı; kitapta “Bu kitaba bağlantı verenler”.
  Etiketler, Konular sayfasının “Etiketler” sekmesinde yeniden adlandırılır, birleştirilir, silinir.
- **Kitap raporu:** kitap sayfasında “Rapor oluştur”: yalnızca o kitaptaki alıntılarından, notlarından ve değerlendirmenden
  özet, temalar (sayfalarıyla), öne çıkan alıntılar, düşüncelerin ve düşünmek için sorular. Dışarıdan bilgi eklenmez;
  öne çıkan alıntılar kayıtlı alıntılarla harfiyen eşleşmeyen her şey atılır, olmayan sayfa numaraları silinir.
  Rapor kitapla saklanır/eşitlenir, Markdown dışa aktarıma girer; yeni alıntı eklenince “Yenile” uyarısı çıkar.
- **Haftalık ve aylık özet** (ana sayfada “Okuduklarının izi”, tümü: `#/ozetler`): amaç okuduklarını unutmamak.
  Hafta (pazartesi–pazar) ve ay bitince, uygulamayı açtığında biten son dönemin özeti kendiliğinden hazırlanır
  (Ayarlar → Haftalık ve aylık özet ile kapatılabilir; kapalıyken listeden “Hazırla” ile istenir).
  - Cihazda hesaplanan: alıntı/not/kitap sayısı, Sefer’de o dönemde okunan sayfalar (Sefer bu cihazda açıldıysa),
    başlanan ve biten kitaplar, etiketler, seçilen alıntılar ve **Unutma** bölümü (en az 3 hafta önce kaydedilmiş,
    tercihen aynı etiketli alıntılar).
  - Gemini ile (1 istek): tarafsız genel özet, kitap kitap kısa özet, temalar ve dönemin satırları. Yalnızca o dönemin
    kayıtları gönderilir; her bölüm dayandığı kayıtları belirtmek zorundadır. Kaynağı olmayan, başka kitabın kaydına
    dayanan ya da kayıtlarda geçmeyen tırnaklı söz içeren bölümler atılır ve sayısı gösterilir.
  - Özet alıntı metnini değil kayıt kimliğini saklar; alıntılar her zaman kayıtlı hâliyle gösterilir. Dönemin kayıtları
    sonradan değişirse “Güncelle” önerilir. Anahtar/internet yoksa ya da istek başarısız olursa yalnızca cihaz bölümleri
    kaydedilir; başarısız değerlendirme en erken 12 saat sonra kendiliğinden bir kez daha denenir.
  - Hesap açıksa özetler eşitlenir; diğer cihaz aynı özet için yeniden istek göndermez (açılışta önce eşitleme beklenir).
  - Markdown olarak kopyalanabilir/indirilebilir; alıntılar kart olarak paylaşılabilir.
- **Bağlantı haritası** (Alıntılarım → Harita, Etiketler → Harita): etiketler (turkuaz daire) ve kitaplar (safran
  dikdörtgen) ile aralarındaki bağlar. Bağlar: aynı alıntıda birlikte kullanılan etiketler, kitapta geçen etiketler,
  alt etiketler (kesikli çizgi) ve [[Kitap]] ya da ilgili alıntı bağlantılarıyla kitaplar arası bağ. Düğüme dokununca
  komşuları öne çıkar, panelde birlikte kullanılan etiketler, kitaplar, “Alıntıları gör” ve “Arşivine sor” (soru
  hazırlanır, gönderilmez) çıkar. **Konular** etiketlerin birlikte kullanımından cihazda kendiliğinden çıkarılır
  (yapay zekâ kullanılmaz). Sürükleyerek gezme, iki parmak/tekerlekle yakınlaştırma, arama, kitapları gizleme ve
  ekran okuyucular için **Liste** görünümü vardır. En çok 150 etiket ve 120 kitap gösterilir.
- **Alt etiketler:** `felsefe/stoacılık` gibi eğik çizgiyle yazılır (notta `#felsefe/stoacılık`). Etiketler ekranında
  üst etiketin altında girintili listelenir; yazılmamış üst etiket alt etiketlerinin toplamı olarak görünür.
  Üst etiketle filtrelemek alt etiketlerin alıntılarını da getirir.
- **Arşivine sor** (Alıntılarım → “Arşivine sor” veya ana sayfa): “Sabır hakkında hangi kitaplarda ne not almıştım?” gibi
  sorular yalnızca senin alıntı ve notlarından yanıtlanır. Önce cihazda soruyla ilgili kayıtlar bulunur (arşiv küçükse
  hepsi gönderilir, ~45 bin karakter sınırı); Gemini her paragraf için dayandığı kayıtları belirtmek zorundadır.
  Kaynağı olmayan ya da kayıtlarda geçmeyen tırnaklı alıntı içeren paragraflar atılır ve bu ekranda belirtilir.
  Kaynaklar senin kayıtlı metninle, kitaba giden kartlar olarak gösterilir. Her soru 1 istek; sohbet cihazda saklanmaz
  (sayfa yenilenince silinir), takip sorularında son iki soru-cevap bağlam olarak gider.
- **Kapak bağlantısı:** kitap formunda kapağın yanındaki “Bağlantıdan” ile kapak görselinin adresi yapıştırılabilir
  (tarayıcıda “Resim adresini kopyala”). Site izin veriyorsa görsel küçültülüp cihaza kopyalanır; izin vermiyorsa
  adres yalnızca gerçekten bir resimse bağlantı olarak saklanır (çevrimdışı görünmeyebilir, alıntı kartına eklenemez).
  Resim olmayan sayfa bağlantıları reddedilir; kitap sayfası bağlantısı için “Otomatik doldur” kullanılır.
- **Alıntı kartı:** her alıntıdaki paylaş düğmesi alıntıyı kitap adı, yazar ve sayfayla görsel karta çevirir.
  Biçim: gönderi 4:5, hikâye 9:16, kare; tema: Gece, Gündüz, Kâğıt. Telefonda paylaş menüsü açılır (WhatsApp,
  Instagram…); desteklemeyen tarayıcıda PNG indirilir. Kart cihazda çizilir, internet gerekmez.
  Kitabın kapağı varsa “Kitap kapağı: Ekle / Ekleme” seçeneği çıkar; eklenince kapak, kitap adı ve yazarın solunda
  gölgeli bir kitap olarak durur (hikâye biçiminde daha büyük). Kapak, izin vermeyen bir siteden bağlantı olarak
  kaydedilmişse karta eklenemez; bu durumda uyarı gösterilir ve kart kapaksız hazırlanır.
- **Ana sayfa:** kitap / okunan / tamamlanan / alıntı / not sayıları, okunmakta olan kitaplar, son alıntılar,
  rastgele eski bir alıntı, bekleyen taramalar, yedek hatırlatması.
- **Ayarlar:** Gemini anahtarı ve model kimliği, bağlantı testi, tarama çözünürlüğü, açık/koyu tema,
  yazı boyutu (Sefer ile aynı seçenekler; isteğe bağlı olarak Sefer’i izler), yedekleme/geri yükleme, depolama bilgisi, kurulum yardımı, gizlilik açıklaması, tüm verileri silme (çift onay).
- **PWA:** ana ekrana eklenebilir, çevrimdışı açılır (arşiv ve elle ekleme çalışır, tarama kapanır),
  yeni sürüm çıktığında “Güncelle” bildirimi gösterir.

## Kurulum ve kullanım

1. Uygulamayı aç: https://omerfarukcetin.github.io/satir-izi/
2. Ana ekrana ekle:
   - **Android (Chrome):** menü ⋮ → “Ana ekrana ekle / Uygulamayı yükle”
   - **iPhone / iPad (Safari):** Paylaş → “Ana Ekrana Ekle”
   - **Bilgisayar (Chrome / Edge):** adres çubuğundaki yükleme simgesi
3. https://aistudio.google.com/apikey adresinden **faturalandırması açık olmayan** bir projeye ait ücretsiz
   Gemini API anahtarı al.
4. **Ayarlar → Gemini yapay zekâ** bölümüne anahtarı yapıştır, “Bağlantıyı test et” ve “Kaydet” düğmelerine bas.
5. **Kitaplarım → Kitap ekle** ile bir kitap oluştur.
6. **Tara** sekmesinden sayfanın fotoğrafını çek → gerekirse kırp → “İşaretli metinleri çıkar” → kontrol et → kaydet.

### Model

Varsayılan model `gemini-3.5-flash-lite`. Google model adlarını değiştirirse veya ücretsiz katmandaki
modeller değişirse **Ayarlar → Model kimliği** alanından güncelle. Model adı kodda sabit değildir.
Kota dolduğunda uygulama ücretli bir modele veya ücretli kullanıma kendiliğinden geçmez.

### Tarama ipuçları

- Sayfayı düz tut, gölge düşürme; çizgiler net görünsün.
- Silik kurşun kalem veya küçük punto için **Ayarlar → Tarama → Yüksek** çözünürlüğü seç.
- Sayfada uzun bir bölüm işaretliyse Gemini bazen telif koruması nedeniyle aktarmayı durdurur. Böyle olursa
  fotoğrafı yalnızca işaretli bölümü kapsayacak şekilde kırp veya alıntıyı elle ekle.

## Hesap kurulumu (bir kez)

Satır İzi, Emanet ve Sefer'in kullandığı Supabase projesini kullanır (`js/config.js`). Bu projede yalnızca iki ayar yapılır:

1. **Tabloları oluştur:** Supabase paneli → **SQL Editor** → New query → `supabase/satir-izi.sql` dosyasının tamamını
   yapıştırıp **Run**. (Birden çok kez çalıştırılabilir; Emanet/Sefer tablolarına dokunmaz.)
2. **Yönlendirme adresini ekle:** Authentication → **URL Configuration** → Redirect URLs listesine
   `https://omerfarukcetin.github.io/satir-izi/` ekle. Hesap onay ve şifre yenileme e-postalarındaki bağlantılar
   bu sayede Satır İzi'ye döner.

Bu iki adım yapılmadan giriş çalışır ama eşitleme “Bulut tablosu henüz kurulmamış” uyarısı verir.

## Veri, gizlilik ve güvenlik

- Giriş yapılmazsa kitaplar, alıntılar ve notlar yalnızca bu tarayıcının **IndexedDB** deposunda tutulur.
- Giriş yapılırsa aynı veriler, eşitlenen ayarlar ve Gemini API anahtarı Supabase'de `satir_izi_state` tablosunda,
  hesaba özel tek satırda saklanır. Satır güvenliği (RLS) sayesinde yalnızca hesap sahibi okuyup yazabilir.
  Taslaklar, toplu tarama fotoğrafları ve cihaz tercihleri buluta gitmez.
- Çıkış yaparken “Bu cihazdan sil” seçilirse arşiv ve API anahtarı o cihazdan temizlenir (ortak cihazlar için).
- Uygulama tarayıcıdan **kalıcı depolama** izni ister. İzin verilirse tarayıcı yer darlığında verini kendiliğinden silmez.
  Yine de **düzenli JSON yedeği al**. Uygulama 14 günde bir yedek hatırlatması gösterir.
- **API anahtarı** varsayılan olarak yalnızca oturum boyunca bellekte tutulur. “Bu cihazda hatırla” seçilirse
  tarayıcının yerel deposuna şifrelenmeden yazılır. Hesapla giriş yapıldıysa anahtar hesaba da kaydedilir ve diğer
  cihazlara gelir. Anahtar hiçbir JSON yedeğine, otomatik bulut yedeğine, dışa aktarma dosyasına veya
  Service Worker önbelleğine girmez, loglanmaz.
- Tarama sırasında yalnızca o sayfanın fotoğrafı, senin anahtarınla doğrudan Google Gemini API'ye gönderilir.
  **Ücretsiz katmanda Google gönderilen içeriği ürünlerini geliştirmek için kullanabilir.** Hassas sayfaları tarama.
- Fotoğraflar kalıcı arşivde saklanmaz. Onay ekranında kaydettiğinde veya taslağı sildiğinde geçici fotoğraf da silinir.
- Yapay zekâ çıktısı hiçbir zaman HTML olarak işlenmez. Bütün içerik `textContent` ile basılır ve sayfada
  Content-Security-Policy tanımlıdır.

## Yedekleme ve dışa aktarma

| İşlem | Nerede |
|---|---|
| Tüm verileri JSON olarak yedekle / geri yükle | Ayarlar → Yedekleme |
| Geri yüklerken **birleştir** veya **üzerine yaz** | Geri yükleme sırasında sorulur. “Üzerine yaz” önce mevcut verinin yedeğini indirir |
| Tek kitabı Markdown / TXT / CSV olarak dışa aktar | Kitap detayı → Dışa aktar |
| Tüm kitapları Markdown / TXT / CSV olarak dışa aktar | Ayarlar → Yedekleme |

Yedek dosyasında şema sürümü (`schemaVersion: 2`) bulunur. İlk sürümün (v1) yedekleri de geri yüklenebilir.
Bozuk veya geçersiz bir dosya mevcut veriye dokunmaz; bütün geri yükleme tek bir veritabanı işleminde yapılır.
Markdown çıktısı Obsidian ile uyumludur.

## Geliştirici notları

Bağımlılık ve derleme adımı yoktur: HTML + CSS + Vanilla JavaScript (ES modülleri).

```text
satir-izi/
├── index.html              Uygulama kabuğu (CSP dahil)
├── manifest.webmanifest
├── sw.js                   Service Worker (sürümlü önbellek)
├── .nojekyll
├── supabase/satir-izi.sql  Bulut tabloları (RLS ile)
├── fonts/                  Plus Jakarta Sans (gömülü, diğer projelerle aynı)
├── assets/icons/           192, 512, maskable, apple-touch
├── css/style.css
└── js/
    ├── app.js              Başlatma, navigasyon, SW kaydı ve güncelleme bildirimi
    ├── config.js           Supabase adresi ve herkese açık anahtar
    ├── sync.js             Giriş, kayıt düzeyinde eşitleme, bulut yedeği
    ├── account.js          Hesap arayüzü (giriş, çıkış, bulut yedekleri)
    ├── bridge.js           Sefer köprüsü (bağımsız modül; Sefer içe aktarır)
    ├── vendor/supabase.js  supabase-js 2.45.4 (Emanet ile aynı dosya)
    ├── router.js           Hash yönlendirici (#/kitaplar, #/kitap/:id, #/tara, #/onay/:id …)
    ├── database.js         IndexedDB, şema, v1 → v2 migrasyonu, kayıt fabrikaları
    ├── store.js            Bellekteki durum ve veri değiştiren işlemler
    ├── home.js             Ana sayfa
    ├── books.js            Kitap listesi, detay, kitap formu, kişisel notlar
    ├── highlights.js       Alıntı düzenleme, Alıntılarım, onay ekranı
    ├── scan.js             Tara ekranı (tek sayfa)
    ├── batch.js            Toplu tarama: hazırlık, ilerleme, toplu onay
    ├── batch-runner.js     Sıralı tarama kuyruğu (duraklat, devam, kurtarma)
    ├── review.js           Ortak onay bileşeni ve tek sayfa onay ekranı
    ├── scanner.js          Görsel açma, döndürme, kırpma, optimize etme
    ├── gemini.js           Gemini API, sistem talimatı, JSON şeması, Türkçe hata eşleme
    ├── backup.js           JSON yedekleme / geri yükleme
    ├── export.js           Markdown, TXT, CSV
    ├── settings.js         Ayarlar ekranı, tema
    ├── ui.js · icons.js · utils.js
```

### Yerelde çalıştırma

```bash
python3 -m http.server 8000
# http://localhost:8000 adresini aç (Service Worker için localhost veya HTTPS gerekir)
```

### Yeni sürüm yayınlarken

1. `sw.js` içindeki `CACHE_VERSION` ve `js/utils.js` içindeki `APP_VERSION` değerlerini artır.
2. Yeni bir JS/CSS dosyası eklediysen `sw.js` → `ASSETS` listesine ekle.
3. Veritabanı yapısı değişiyorsa `database.js` içinde `DB_VERSION` değerini artır ve `upgrade()` fonksiyonuna,
   mevcut veriyi koruyan bir migrasyon adımı ekle. **Depoları hiçbir zaman silme.**

### Veritabanı

`satir-izi` veritabanı, sürüm 3: `books`, `highlights`, `notes`, `scanJobs`, `scanDrafts`, `settings`.
`scanJobs` deposunda toplu tarama iş kayıtları (`kind: 'job'`) ve fotoğrafları (`kind: 'photo'`, Blob olarak) tutulur;
fotoğraflar onaydan sonra silinir ve yedeğe girmez.
İlk sürümün `data` deposu (alıntıları gömülü kitap dizisi) açılışta otomatik olarak yeni depolara taşınır.
Kayıt kimlikleri korunur. Eski depo güvenlik için silinmeden bırakılır. Eski varsayılan modeli kullananlar
`gemini-3.5-flash-lite` modeline geçirilir; özel model seçimi korunur.

## Sefer ile bağlantı (geliştirici notu)

İki uygulama aynı alan adında (`omerfarukcetin.github.io`) çalışır; bu yüzden aynı tarayıcıda Supabase oturumu ve
cihazdaki veriler ortaktır. Sefer, `../satir-izi/js/bridge.js` modülünü içe aktarır. Köprü:

- Satır İzi veritabanını **sürüm belirtmeden** açar, hiçbir zaman şema yükseltmesi tetiklemez ve her işlemden sonra kapatır.
- `listBooks`, `getBook`, `setProgress` (Sefer → mutlak okunan sayfa, bitti bilgisi, görev bilgisi), `unlink`,
  `quoteOfDay`, `queuePages` / `takeInbox` (Satır İzi → Sefer “bugün okudum” gelen kutusu) sunar.
- Sayfa ilerlemesinin tek kaynağı Sefer’in günlük kayıtlarıdır; böylece aynı sayfa iki kez sayılmaz.
  Bağlı kitapta Satır İzi’deki “Okunan sayfa” alanı salt okunurdur.
- Köprünün dışa açtığı işlevler değiştirilirken Sefer’deki çağrılar da güncellenmelidir.

## Sürüm geçmişi

### 3.63.1 — eskiden okunan kitap bu aya sayılmasın

- Kitap formunda durum “Tamamlandı” yapılınca bitirme tarihine bugün yazılıyordu ama alan kapalı “Diğer alanlar” bölümünde kaldığı için görünmüyordu; eskiden okunan kitap bu ay bitirilmiş sayılıyordu. Artık bölüm açılır, “Bugünün tarihi yazıldı…” uyarısı çıkar ve **Tarihini bilmiyorum (boş bırak)** düğmesiyle tarih silinebilir. Tarihsiz tamamlanan kitap aylık istatistiğe ve Story’lere girmez (İstatistik’te sayısı ayrıca yazar).

### 3.63.0 — Reels'te canlı efektler

- Reels ayarlarında **Canlı efektler** (varsayılan açık): kelimeler okundukları an hafifçe zıplayıp yerine oturur, vurgulu ifade biraz daha büyür ve kısa bir an parlar.
- **Açılışta vuruş:** açılış cümlesi kelime kelime iri gelip yerine "çarpar"; her çarpmada ekran hafifçe sarsılır, ilk ve son kelimede flaş patlar, görüntü içeri doğru yakınlaşır. Sonrasında kamera yavaşça nefes alır gibi hareket eder.
- Beş şablon ve altı rengin hepsinde çalışır; kapatılınca videolar eskisi gibi sade olur.

### 3.62.0 — yeni Reels şablonları ve renkler

- İki yeni şablon: **Odak** (tam ekran iri yazı, üstte hikâye çubukları, köşede silik sayfa numarası, sayfalar yukarı kayarak değişir) ve **Defter** (çizgili, spiralli defter yaprağı; yazı satırların üstünde, vurgular el çizimi dalgalı alt çizgiyle, yaprak yukarı kalkarak değişir).
- Reels ayarlarına **Renk** seçimi: Koyu, Açık, Zümrüt, Gece, Pudra, Nane. Beş şablonun hepsi her renkle çalışır; seçilmezse her şablon kendi rengiyle gelir (Sinematik ve Sayfa çevir koyu, Kaydır zümrüt, Odak gece, Defter açık). Açık temalarda video sonunda siyaha değil zemin rengine kararır.
- Yazı tipi her şablonda Plus Jakarta Sans.

### 3.61.1 — Reels'te tek yazı tipi

- Reels şablonlarının (Sinematik, Sayfa çevir, Kaydır) tüm yazıları artık uygulamanın yazı tipiyle (Plus Jakarta Sans): alıntı, açılış cümlesi, başlık, sayfa numarası ve kapanış. Videolar alıntı kartı videolarıyla aynı görünür.

### 3.61.0 — Reels şablonları

- Alıntı kartında yeni **Reels** satırı: **Sinematik** (koyu zemin, altın vurgular, ilerleme çubuğu), **Sayfa çevir** (kitap sayfası, sayfa çevirme, fosforlu kalem) ve **Kaydır** (karusel kartları, sayfa noktaları). Videolar her zaman dikey 9:16.
- Alıntı cümlelere göre sayfalara bölünür (uzun cümle virgülden, kısa sayfa komşusuyla birleşir). Kelimeler okunuş hızıyla belirginleşir; seslendirme seçiliyse sesle aynı anda ilerler, sonda kitap adı okunurken kapanış sayfası gelir.
- **Açılış cümlesi** (ilk 2 saniye) ve **vurgulanacak ifadeler** elle yazılabilir ya da “Yapay zekâyla öner” ile Gemini’den alınır; öneride vurgular yalnızca alıntıda harfi harfine geçenlerden seçilir. Bu ayarlar alıntıya özel, yalnızca cihazda saklanır.
- Kapanış: kapak, sayfa, kitap adı, yazar, “Kaydet • Paylaş” ve imza. Kayıt, mevcut video kaydı ve MP4 düzeltmesiyle yapılır (`recordAnim`). Kod: `js/reels.js`.

### 3.60.1 — kota uyarısı daha açık

- Gemini 429 hatası artık ayrıştırılıyor: **dakikalık** sınır (“… saniye bekleyip tekrar deneyin”) ile **günlük** kota ayrı söylenir; hangi modelin dolduğu yazılır. Günlük kotanın ne zaman yenileneceği cihazın saatiyle verilir (Türkiye’de kışın 11:00, yazın 10:00; iki saatten azsa kaç dakika kaldığı da).
- Toplu taramada dakikalık sınır da işi duraklatır (sınırsız yeniden deneme yok).

### 3.59.5 — yıldız ve ⋯ alt satırda

- Alıntı kartında yıldız ve ⋯ artık en altta, “Ayrıntılar” ile aynı satırda (solda Ayrıntılar, sağda yıldız ve ⋯; Ayrıntılar yoksa yalnız sağda). Üst satır yalnızca sayfa numarası gibi bir bilgi varsa görünür; yoksa kart doğrudan metinle başlar.

### 3.59.4 — alıntı metninde sol çizgi yok

- Alıntı metninin solundaki dikey çizgi ve girinti kaldırıldı; kart zaten çerçeve. Metin, altındaki kategori satırıyla aynı hizadan başlar ve satıra daha çok kelime sığar.

### 3.59.3 — sade alıntı kartı

- Üst satırında gösterilecek bilgi olmayan alıntı kartında (ör. makale sayfasındaki sayfasız alıntılar) yıldız ve ⋯ ayrı bir satır kaplamaz; sağ üst köşeye yaslanır, metin hemen başlar.
- Yazarı olmayan makale kaydedilebiliyor (yalnızca kitapta yazar zorunlu).
- Makale sayfasında site adı bağlantıyla aynıysa iki kez yazılmaz.

### 3.59.2 — videolar Instagram'a gidiyor

- Telefon tarayıcısının kaydettiği MP4 parçalı yazılıyor (`moov` içinde süre 0, örnekler `moof`/`mdat` parçalarında): galeri “0 sn” gösteriyor, Instagram “medyaya erişilemiyor” diyordu. Kayıt bitince video `js/mp4fix.js` ile tek parçalı, süresi yazılı sıradan MP4’e çevrilir (`moov` önde). Görüntü ve ses yeniden kodlanmaz; zaman damgaları aynı kalır. Bir hata olursa video olduğu gibi kullanılır.
- Alıntı kartı videosu ve kitap story videosu için geçerli.

### 3.59.1 — seslendirmenin sonundaki patlama

- Yapay zekâ seslendirmesi bazen sona yüksek, kırpılmış bir gürültü ekliyordu (videonun son saniyesinde “cızırt”). Sesin son 0,8 saniyesinde konuşmanın olağan seviyesini belirgin aşan ya da kırpılan bölüm, ayrıca sessizlikle bitmeyen (son 160 ms’si hâlâ yüksek) seslerin sondaki parçası atılır; sondaki boşluk payı atılan parçaya taşmaz.
- Ses tepe seviyesi 0,9 ile sınırlandı (filtreden sonra da): kırpılma bozulması olmaz.
- Videoya giden sesin sonuna 1,5 sn sessizlik eklenir; kayıt biterken sesin son parçası kesilmez, ses izi görüntüyle birlikte biter.
- Seslendirme yanıtı “yarıda kesildi” bilgisiyle gelirse bir kez daha istenir.

### 3.59.0 — Instagram ile paylaşım

- **Ayarlar › Instagram:** kullanıcı adı (bağlantı da yapıştırılabilir, `@` ve adres ayıklanır) ve her paylaşıma eklenecek sabit etiketler. İkisi de eşitlenen ayarlardır.
- **Kart imzası:** paylaşım kartının altında küçük iki satır simgesi ve `@kullanıcıadı` (kullanıcı adı yoksa uygulamanın adı).
- **Hazır açıklama:** kart penceresinde düzenlenebilir “Instagram açıklaması”: alıntı, yazar, kitap, sayfa; alıntının konuları, şahsiyetleri ve yazarı etiket olur, sabit etiketler eklenir (en çok 2200 karakter, 30 etiket). Paylaş’a dokununca panoya kopyalanır; Instagram paylaşılan metni almadığı için açıklama alanına yapıştırılır.
- **Paylaşıldı işareti:** kart paylaşılınca alıntı “Paylaşıldı” olarak işaretlenir (geri alınabilir); ⋯ menüsünden elle de işaretlenip kaldırılabilir. Alıntılar › Filtre’de “Paylaşılmadı” süzgeci.
- **Paylaşım listesi** (`#/paylasim`): ⋯ › “Paylaşım listesine ekle” ile alıntılar sıraya girer; ana sayfada “Sıradaki paylaşım” kartı, tek dokunuşla kart hazırlanır. Paylaşılan alıntı listeden çıkar; “Paylaşılanlar” bölümü tarihleriyle durur.
- Uygulama Instagram’a kendiliğinden bir şey göndermez; son adım telefonun Paylaş menüsünde kişinindir.

### 3.49.0 — Bir İki Satır

- Uygulamanın görünen adı **Bir İki Satır** oldu: sayfa başlığı, menü, ana ekran adı (manifest), PDF ve Story imzası, Sefer’deki “… ayarları” düğmesi. Adres (`/satir-izi/`), repo ve veriler değişmedi; kurulu uygulama ve eşitleme olduğu gibi çalışır.
- Ad **Ayarlar › Gelişmiş › Uygulama adı**’ndan değiştirilebilir (en çok 40 karakter, “Varsayılan” ile geri alınır). Ad eşitlenen ayarlar arasındadır; Sefer de aynı adı okur. Telefonda ana ekrandaki simgenin altındaki ad, uygulama yeniden kurulunca değişir.
- Ada ek gelen cümleler (“…’nde”, “…’nin”) ada bağlı olmayacak biçimde yeniden yazıldı (“kütüphanede”, “uygulamanın”).

### 3.47.0 — Makaleler

- Kitaplarım’ın üstünde **Kitaplar · Makaleler** seçimi (son seçilen cihazda hatırlanır). Makaleler kitaplarla aynı kayıtta tutulur (`type: 'makale'`); alıntıları Alıntılar, Konular, Şahsiyetler, Harita, PDF ve “Arşivine sor”da kitap alıntıları gibi yer alır.
- **Makale ekle** (Kitaplarım › Makaleler, Ekle menüsü ya da Kitap ekle menüsü): bağlantı, başlık, yazar, yayın/site, durum, okuduğum tarih ve not. Bağlantı yapıştırılınca site adı önerilir; yalnızca `http://` ve `https://` bağlantılar kabul edilir ve yeni sekmede açılır.
- Makale eklenince **Metin yapıştır** penceresi açılır: altı çizilen kısımlar yapıştırılır, her paragraf ayrı alıntı olur, yapıştırılan sıra korunur. Otomatik analiz açıksa konu ve şahsiyet önerileri kitaplardaki gibi gelir.
- Makalelerin kapağı, sayfa ilerlemesi, Story’si ve Sefer bağlantısı yoktur; Sefer’e makaleler gönderilmez. Kitap sayıları, istatistikler, dönem özetindeki başlanan/biten kitaplar ve Story’ler makaleleri saymaz.

### 3.39.2 — web'de konu ve şahsiyet sayfası

- Geniş ekranda bir konu, şahsiyet ya da kategori açılınca alıntılar sayfayı boydan boya kaplamaz; Liste'deki gibi iki-üç sütun kart olarak dizilir. Telefon görünümü değişmedi.

### 3.39.1 — Sefer'de biten kitap kütüphanede de biter

- Sefer'de bitirilen kitap Satır İzi'nde hâlâ “Okunuyor” görünüyorsa (bitiş bilgisi ulaşmadıysa ya da kitap Sefer'e elle yazıldığı için bağlı değilse) Sefer bir sonraki açılışta onu Tamamlandı yapar; bitiş tarihi Sefer'de bittiği gün olur. Yalnızca son 60 günde bitenlere bakılır; bitişten sonra Satır İzi'nde değiştirilen kitaba (ör. yeniden okumaya başlandıysa) dokunulmaz.
- Sefer'e elle yazılmış kitap, Satır İzi'nde aynı adla okunan ya da okunacak tek bir kitap varsa ona bağlanır; ilerleme artık kütüphaneye de yansır.
- Köprü kitap bilgisine güncelleme ve bitiş tarihini ekledi; `setProgress` bitiş tarihini alabiliyor.

### 3.39.0 — 10 üzerinden puan

- Kitap puanı yıldız (1-5) yerine 1-10 arası. Kitap sayfasında “★ 8/10” gibi görünür; düzenleme formunda ve Kitaplarım filtresinde (9 ve üstü, 8 ve üstü…) 10’luk seçim var.
- Eski puanlar bir kez iki katına çevrilir (4 yıldız → 8/10). Kayıtlara `r10` işareti konur, böylece ikinci kez çevrilmez; eşitlemeden ve yedekten gelen eski kayıtlar da aynı şekilde çevrilir. Kaydın güncelleme tarihi değişmez.
- Sefer’de kitap bitince verilen puan da 1-10; Sefer’in eski sürümünden 5’lik puan gelirse iki katına çevrilir.

### 3.38.1 — haritada şahsiyetler

- Bilgi haritasında “#kişi” üst düğümü ve “#kişi/…” etiketleri gösterilmez; şahsiyetler kendi adlarıyla düğüm olur ve tıklanınca Şahsiyetler sayfasına gider.
- Konu, şahsiyet, etiket ve kitap ayrı renklerle gösterilir (açık ve koyu temada renk körlüğüne göre denetlendi); açıklamada dördü de yazılıdır.

### 3.38.0 — web’de kart düzeni
- Geniş ekranda (900 px üstü) Alıntılar › Liste iki-üç sütun kart; Konular her kategori bir kart, konular içinde sayılı çip (en çok alıntısı olan önde); Şahsiyetler baş harfli kişi kartları. Telefon görünümü değişmedi.

### 3.37.0 — Kitaplarım’da filtre ve gruplama
- Arama satırındaki filtre düğmesi: Grupla (duruma / kategoriye / yazara göre) ve Filtrele (kategori, yazar, puan, bitirme yılı). Etkin filtreler durum çiplerinin altında × ile kaldırılır; gruplama cihazda hatırlanır.
- Kitabın kategorisi: kitap bilgisindeki kategori; boşsa alıntılarının en sık kategorisi.

### 3.36.0 — liste, konular ve tarama sadeleşti
- Alıntılar › Liste: konu seçimi açılır liste yerine aramanın altında yatay çipler (en çok alıntısı olan konular önde, “Diğer…” tam liste); alıntı sayısı yalnızca filtre/arama varken.
- Konular: Kategori ekle, Kategorileri düzenle, İstatistikler ve Etiketler başlıktaki tek ⋯ menüsünde.
- Tarama: başlıkta geri düğmesi, Toplu tara Ekle menüsünde; fotoğraf araçları tek satır simge; sayfa no tek satır (“Otomatik”); “Alıntıları çıkar” geniş düğme.
- Onay ekranı: fotoğraf “Fotoğrafla karşılaştır” altında katlı; sayfa no tek satır; her alıntıda böl ve çıkar simge; işaret türü seçimi kalktı (sonradan düzenlenebilir); Yeni alıntı / Birleştir / Tümünü seç listenin altında, gerektiğinde.

### 3.35.0 — beş ekran sadeleşti
- Alıntı sayfası: işlem düğmeleri metnin üstünden kalktı; kartın altında Paylaş · Kopyala · Düzenle, analiz ve silme ⋯ menüsünde; kitap adı tekrar edilmiyor. Listede ⋯ artık menü açıyor.
- Alıntı penceresi: önde metin, sayfa, not, kategori, konu, şahsiyet; ana fikir, tür, etiketler, işaret, ilgili alıntılar ve favori “Diğer alanlar” altında katlı; öneri çipleri 3’e indi.
- Kitaplarım: başlıktaki Toplu ekle / Kitap ekle kalktı (Ekle menüsünde: yeni, daha önce okunmuş, toplu); sıralama görünüm düğmesine taşındı.
- Konular: otomatik analiz ve onaysız uygulama ayarları Ayarlar › Yapay zekâ’ya taşındı; üstte yalnızca yapılacak iş varsa kısa uyarı.
- Kitap sayfası: alıntılar önde; notlar, rapor, değerlendirme, Sefer ve geri bağlantılar katlı bölümler (açık/kapalı hatırlanır, not ekleyince Notlarım açılır).

### 3.34.2
- Alt sayfalarda (alıntı, kitap, konu, şahsiyet, PDF…) geri düğmesi başlıkla aynı satırda, solda yuvarlak düğme; sayfa kaydırılınca başlıkla birlikte üstte sabit kalır.

### 3.34.1
- Kitaplarım görünüm düğmesi her durumda çalışıyor (önce “Tümü”de etkisizdi): Raflar (varsayılan), Liste, Kapaklar; seçim cihazda hatırlanır.

### 3.34.0 — özetlerde konular, Günün satırı konuları
- Haftalık/aylık özette “Konular”: o dönem en çok hangi konularda alıntı kaydettiğin (çubuklu, konu sayfasına bağlı; Markdown’a da girer).
- Sefer › Ayarlar › Görünüm › Günün satırı › Konular: Günün satırı yalnızca seçtiğin konulardan gelir (boşsa tüm arşiv;
  seçili konularda alıntı yoksa tüm arşivden).

### 3.33.0 — Gelişmiş ayarlar, konuya sor
- Ayarlar: sık kullanılanlar üstte (hesap, görünüm, yapay zekâ, özetler, yedek); tarama, Sefer bağlantısı, depolama,
  gizlilik ve verileri silme “Gelişmiş” altında katlı. Sefer içinde başlık “Satır İzi ayarları”.
- Arşivine sor: “Nereye sorayım?” ile tüm arşiv ya da bir konu / şahsiyet; yalnızca o kapsamdaki alıntılar gönderilir.
  Konu ve şahsiyet sayfalarında “Bu konuya / şahsiyete sor” simgesi; örnek sorular kapsama göre.

### 3.32.3
- Alıntı düzenlerken Etiketler alanının önerilerinde şahsiyetler (kişi/…) artık çıkmıyor; onlar yalnızca Şahsiyetler alanında.

### 3.32.2
- Sefer içinde: Satır İzi menüsü Kitaplarım · + Ekle · Alıntılar (simgeli); Ekle, ekleme menüsünü açar, yüzen + düğmesi yok; Satır İzi ayarları Sefer › Ayarlar'da.
- Kitaplarım liste görünümünde uzun kitap adları satırı taşırmıyor.

### 3.32.1
- PDF sayfası: yazılar uygulamanın standart yazı tipi ve boyutlarında; alt menü ve Ekle düğmesi gizli; Sefer'den ayrı sekmede açılınca Geri yerine Kapat. Alt menüde “Alıntılarım” → “Alıntılar”.

### 3.32.0 — daha az onay, sade kart
- “Önerileri onaysız uygula” (Alıntılar › Konular, varsayılan kapalı, eşitlenir): yapay zekâ konuyu listeden seçtiyse
  kategori, konu, şahsiyet, ana fikir ve tür onaysız yazılır, kartta küçük ✦ işaretiyle; elle düzenleyince işaret kalkar.
  Yeni konu önerileri ve kart menüsünden elle istenen analizler yine onayını bekler.
- Sade alıntı kartı: kapalıyken sayfa, kitap (tek satır), metin (uzunsa 6 satır) ve Kategori › Konu; “Ayrıntılar” ya da
  metne dokununca ana fikir, not, şahsiyetler, etiketler ve tarih açılır. Tek alıntı sayfasında kart açık gelir.

### 3.31.2
- Konu ve şahsiyet sayfalarının başlığı sadeleşti: ad sayfa başlığı, altında tek satır bilgi; PDF ve Harita sağ üstte simge; “Tümü” kalktı (Geri aynı işi görür); arama listenin üstüne indi; kitap adı kartta tekrar edilmiyor.

### 3.31.1
- Alıntılar bölüm çubuğu dört sayfada da aynı yerde (Konular'da fazladan boşluk ve Harita'da iki satıra taşan bilgi düzeltildi).

### 3.31.0 — sade kullanım
- Alıntılar tek yerde: Alıntılar sekmesinin üstünde Liste · Konular · Şahsiyetler · Harita bölümleri. Ayrı “Bilgi
  Arşivim” ve “Konular” sayfaları kalktı (eski adresler yeni bölümlere açılır); konu/şahsiyet sayfaları buradan açılır.
  Konular’da alıntısı olmayan kategoriler en altta tek satırda; istatistikler katlanır; etiketler isteğe bağlı bağlantıda.
- Tek “Ekle” düğmesi (+): Tara sekmesinin yerine her ekranın sağ altında — fotoğraftan alıntı, elle alıntı yaz
  (kitap seçilir, okunan kitap önde), toplu tara, kitap ekle. Alt menü 4 sekmeye indi (Sefer içinde 3).

### 3.30.0 — PDF’te özet ve ilgili kitaplar
- Özet: kitap raporu varsa ondan (özet ve temalar); yoksa “Özet oluştur” ile yalnızca bu alıntılardan, tarafsız, kaynakları
  doğrulanmış kısa özet (Gemini; yalnızca istenince, kapsam başına saklanır, alıntılar değişince uyarır).
- İlgili kitaplar: kütüphanendeki, ortak konu ya da şahsiyeti olan kitaplar (yapay zekâsız), durumu ve ortak noktasıyla;
  konu/şahsiyet PDF’inde ilgili konular ve şahsiyetler de. İkisi de açılıp kapatılabilir.

### 3.29.0 — PDF ve kolay harita
- PDF olarak al: kitap sayfasında (Diğer › PDF olarak al), Bilgi Arşivim’de konu, şahsiyet, kategori ve etiket sayfalarında
  (PDF düğmesi). Sade, A4’e uygun sayfa; notlar, ana fikir, konu bilgisi ve sıralama seçilebilir. Tarayıcının
  “PDF olarak kaydet” özelliği kullanılır; Sefer içindeyken sayfa yeni sekmede açılır.
- Harita: Alıntılarım ve Bilgi Arşivim başlıklarında “Harita” düğmesi; konu, şahsiyet ve kitap sayfalarından
  “Haritada gör” ile harita o konu/kitap seçili ve ortalanmış açılır.

### 3.28.3
- Kitaplarım mobilde yana kaymıyor: kapak rafları ve durum çipleri sayfayı genişletmiyor; raflar başlıklarla hizalı.

### 3.28.2
- Eşitleme: takılan bulut isteği eşitlemeyi kilitlemiyor (her isteğe üst süre); gönderilemeyen değişiklik bir sonraki kontrolde yeniden gönderiliyor.

### 3.28.1
- “Yapay zekâ ile analiz et”: arka planda analiz sürerken karttan istenen analiz atlanıyordu, düzeltildi. Düzenleme penceresindeki düğme anahtar ya da internet yokken sessizce kapalı kalmıyor, nedenini yazıyor; hata olursa tam mesaj görünüyor.

### 3.28.0 — Şahsiyetler
- Şahsiyetler ayrı bölüm: düzenleyicide ayrı alan, kartta ayrı satır, Konular sayfasında sekme; şahsiyetler konulara bağlanır.
- Konu sayfasında şahsiyetler, şahsiyet sayfasında bağlı konular; yeniden adlandır / birleştir / kaldır.
- Yapay zekâ unvanla anılan kişiyi (Hakan, Padişah) tanır; şahsiyet adını konu ya da etiket yapmaz.

### 3.27.1
- Bilgi Arşivim mobilde yana kaymıyor; konu çipleri alt satıra geçiyor, sekmeler sığıyor; listede olmayan konular da dizinde görünüyor.

### 3.27.0 — konu esaslı arşiv
- Arşivin temeli konu başlıkları: kategori › ana konu (+ isteğe bağlı yan konu); etiketler isteğe bağlı, en çok 2.
- Konu listesi (eşitlenir) ve Konular sayfası: ekle, yeniden adlandır, birleştir, taşı, sil.
- Yapay zekâ konuyu listeden seçer; uymazsa onaylanacak “yeni konu” önerir.
- Bir kerelik, önizlemeli konu düzenine geçiş (kategoriler birleşir, eski etiketler silinir, kişiler kalır).
- Kartta “Kategori › Konu” öne çıktı; Alıntılarım’da konu filtresi; Bilgi Arşivim’de kategoriye göre konu dizini;
  haritada konular da düğüm.

### 3.10.0 — mevcut ekranlar sadeleşti
- **Kitaplarım:** bölümlere ayrılmış ince satırlar (Okuyorum, Okuyacaklarım, katlı Bitirdiklerim ve Yarım bıraktıklarım),
  isteğe bağlı kapak ızgarası görünümü (seçim hatırlanır), tek “Kitap ekle” (Yeni kitap / Daha önce okuduğum kitap).
  Taşan durum filtreleri ve kesik sıralama seçicisi kaldırıldı; aramada bölümsüz tek liste.
- **Sayfa tara:** büyük “Fotoğraf çek” düğmesi en üstte, kitap seçimi tek satır, sayfa numarası ve “İşaretli metinleri çıkar”
  fotoğraf seçilince görünür, eksik anahtar/çevrimdışı uyarısı tek satır, gizlilik notu katlanır, “Toplu tara” başlıkta.
- **Etiketler:** alt etiket satırının bozulması düzeltildi; tek kart içinde ince satırlar (etiket + sayı), işlemler ⋯ menüsünde.
- **İstatistik:** üç grafik yerine tek grafik + Kitap/Sayfa/Alıntı seçici; “Kişisel not” kutusu yerine “Günde ort. sayfa”;
  açıklama katlanır notta.
- **Ayarlar:** bölümler katlanır, başlıkta kısa durum (Anahtar kayıtlı, Sefer ile aynı, Son yedek…); anahtar yoksa Yapay zekâ
  bölümü açık gelir; “Hatırla” uyarısı yalnızca işaretlenince görünür.
- **Sefer içinde:** üst menü ince sekme şeridi (simge + kısa ad: Ana, Kitaplar, Tara, Alıntılar, Ayarlar).
- Uzun sayfa açıklamaları kısaldı.

### 3.9.2
- Kapak düzeltmesi: saydam zeminli kapaklar (ör. açılı duran kitap fotoğrafları) JPEG'e çevrilirken zemini siyahlaşıyordu.
  Artık saydamlık korunur (WebP, desteklenmezse PNG) ve saydam kenarlar kırpılır; JPEG'e çevrilen görsellerde saydam alan beyaz olur.
- Alıntı kartı bu tür kapakları kırpmadan, kendi biçimi ve gölgesiyle çizer; etrafı düz siyah/beyaz zeminli eski kapakların
  zeminini kartta otomatik ayıklar (kapağın kendisi siyahsa dokunmaz).
- Kitap formunda, önceden kaydedilip etrafı siyahlaşmış kapaklar için “Kenarları temizle” önerisi.

### 3.9.1
- Ana sayfada “Okudukların kaybolmasın.” başlığı ve renkli kutu kaldırıldı; sayfa doğrudan “Sayfa tara”, “Kitap ekle” ve “Arşivine sor” ile başlıyor.

### 3.9.0
- Alıntı kartında **Kapakla uyumlu** renkler: kitabın kapağından cihazda çıkarılan üç palet (Koyu, Açık, Canlı).
  Yazı her palette en az 4.5:1, vurgu en az 3:1 kontrastla okunur; renksiz (siyah-beyaz) kapaklarda nötr paletler.
  Seçim hatırlanır ve her kitapta o kitabın kapağına göre uygulanır; kapağı olmayan veya renkleri okunamayan
  (izin vermeyen siteden bağlantı olarak kaydedilmiş) kapakta Gece paleti kullanılır.

### 3.8.0
- Alıntı kartı düzenleyicisi üç sekmede: **Düzen** (biçim: gönderi 4:5, hikâye 9:16, kare, yatay 16:9; düzen: Klasik,
  Ortalı, Kapak üstte, Sade, Kart; hizalama: sola, ortaya, sağa, iki yana), **Renk ve zemin** (10 renk paleti, özel zemin
  ve yazı rengi, degrade / düz / desenli / bulanık kitap kapağı / kendi fotoğrafın) ve **Yazı** (Modern, Klasik, İtalik;
  küçük/orta/büyük; kitap adı, yazar, sayfa, küçük kapak ve imzayı gösterme/gizleme). Seçimler bir sonraki kart için
  hatırlanır; seçilen fotoğraf yalnızca o pencerede bellekte tutulur, hiçbir yere kaydedilmez ya da gönderilmez.

### 3.7.0
- Sade kitap sayfası: künye bilgileri (yayınevi, kategori, tarihler) tek soluk satırda, başlığın yanında düzenle simgesi;
  sekiz düğme yerine “Sayfa tara”, “Alıntı ekle” ve “Diğer” menüsü (toplu tara, toplu alıntı, not ekle, dışa aktar,
  düzenle, sil); rapor yokken tek satır, varken katlanır kart; alıntılar notlardan önce; küçük sıralama seçicisi.

### 3.6.2
- Yazı boyutları tek ölçekte (Sefer ile aynı: 12/13/14/15/17/24 px): elle verilmiş 32 ara boyut ölçeğe bağlandı; form alanları 16 yerine 15 px (iOS'ta odaklanınca yakınlaştırmasın diye yalnızca orada 16 px); Ayarlar başlıkları diğer başlıklarla aynı.

### 3.6.1
- Alıntılarım: kitap ve sıralama seçicileri küçük ve tek satırda; uzun kitap adı sayfayı yana taşırmıyor. Telefonda başlık düğmeleri ve Sefer içindeki üst menü daha ince.

### 3.6.0
- Temalar Sefer ile aynı: Lacivert, Krem, Beyaz, Siyah, Zümrüt, Kum ve Cihaza göre (Sefer'deki gibi cihaz gece modundayken
  Sefer'in seçtiği koyu tema, gündüz modundayken açık tema; varsayılan Lacivert/Beyaz). “Sefer ile aynı olsun” açıkken
  Sefer'de seçilen tema ve yazı boyutu kullanılır, Sefer'de değişince açık Satır İzi sayfasına anında geçer.
  Renk örnekli tema seçici. Haritanın renkleri her tema için doğrulandı.

### 3.5.0
- Sade ana sayfa: küçük başlık (Sayfa tara, Kitap ekle, Arşivine sor), aynı anda en fazla bir uyarı (bekleyen tarama >
  giriş önerisi > yedek; hesapla giriş yapılmışsa yedek uyarısı çıkmaz), tek satır sayılar (kitap, alıntı, bu yıl biten →
  İstatistik), okunan kitaplar ilerleme çubuklu kısa satırlar, son alıntılar ve “Eski bir satır” düğmesiz önizleme.

### 3.4.1
- Özetler listesinde art arda gelen boş dönemler tek satırda toplanır.

### 3.4.0
- Haftalık ve aylık özet (Okuduklarının izi).

### 3.3.0
- Bağlantı haritası ve kendiliğinden çıkan konu kümeleri.
- Alt etiketler (felsefe/stoacılık).

### 3.2.2
- Eşitleme düzeltmeleri: iki cihaz aynı anda yazdığında birinin değişikliği kaybolabiliyordu; artık yazma yalnızca
  okunan bulut sürümü değişmediyse yapılır, değiştiyse yeniden okunup birleştirilir (en fazla 4 deneme).
- Açık kalan sayfa (bilgisayar, Sefer içindeki sekme) buluttaki değişikliği 30 sn'de bir ve pencereye dönüldüğünde
  kontrol eder (yalnızca sürüm alanı okunur).
- Uygulama arka plana geçerken bekleyen değişiklik beklemeden gönderilir.
- Ayarlar → Hesap ve eşitleme → “Eşitleme ayrıntıları”: bu cihaz ve buluttaki kayıt sayıları, son hata, sürüm.

### 3.2.1
- Kapak görselini bağlantıdan ekleme.

### 3.2.0
- Alıntı kartına kitap kapağı ekleme seçeneği.

### 3.1.0
- Arşivine sor: kaynak gösteren, doğrulamalı soru-cevap.
- Alıntı kartı paylaşımı (4:5 / 9:16 / kare, 3 tema).

### 3.0.0
- Kitap raporu (yapay zekâ, yalnızca kullanıcının kayıtlarından, doğrulamalı).
- Yazı ölçeği Sefer ile aynı (24/17/15/14/13 px; masaüstünde biraz büyük).
- Ana sayfadan “Kişisel not” sayısı kaldırıldı.

### 2.9.0
- Bağlantıdan doldururken sayfadaki kapak görseli de alınır; katalog adla aramasında da kapak gelir.
  Kopyalanamayan kapaklar adresiyle saklanır, açılamazsa harf kapağa döner.

### 2.8.1
- Bağlantıdan doldurma: Google araması kaldırıldı (ücretsiz katmanda kapalı olduğu için kota hatası veriyordu).
  Sayfa okunamazsa bağlantıdaki ad Google Books / Open Library’de aranır.

### 2.8.0
- Kitap bağlantısından otomatik doldurma (Gemini URL bağlamı, gerekirse Google araması; ISBN bulunursa katalogla tamamlanır).

### 2.7.0
- Etiket yönetimi (yeniden adlandır, birleştir, sil) ve yapay zekâ ile etiket önerisi (tekli ve toplu).

### 2.6.0
- Geçmiş kitap ekleme, toplu elle alıntı girişi, İstatistik ekranı, etiket girişi ve Etiketler sayfası,
  `[[Kitap]]` / `#etiket` bağlantıları, ilgili alıntı/not bağlantıları ve geri bağlantılar.

### 2.5.0
- Renkler Sefer ile aynı: Gece temasında lacivert zemin ve turkuaz/safran vurgular, Gündüz temasında açık mavi-beyaz.
  Satır İzi Sefer’in Kitaplar sekmesinde aynı uygulamanın parçası gibi görünür.

### 2.4.1
- Görünüm ayarları Sefer ile aynı: Tema (Gece / Gündüz / Cihaza göre) ve 5 kademeli yazı boyutu.
  “Sefer ile aynı olsun” (varsayılan) açıkken seçimler Sefer’den alınır ve Sefer’de değişince anında uygulanır.

### 2.4.0
- Kitap formunda otomatik doldurma: kapak/arka kapak fotoğrafı (Gemini) ve ISBN araması (Google Books, Open Library).

### 2.3.0
- Sefer bağlantısı: köprü modülü, Sefer içinde gömülü düzen, bağlı kitapta Sefer kutusu ve “Bugün okudum”,
  masaüstü menüsünde ve Ayarlar’da Sefer’e geçiş.
- Eşitlemeler artık sırayla çalışır; “Şimdi eşitle” işlemin bitmesini bekler.

### 2.2.0
- Hesap ve eşitleme: Emanet/Sefer ile aynı Supabase hesabıyla giriş, kayıt düzeyinde birleştirme, silme izleri,
  ayarların ve Gemini API anahtarının eşitlenmesi, günlük otomatik bulut yedeği ve geri yükleme.
- Çıkış yaparken verileri cihazda bırakma veya silme seçeneği; hesap değişiminde onay.
- JSON geri yükleme ve “Tüm verileri sil” giriş yapılmışken buluta da doğru yansıyor.

### 2.1.0
- Toplu fotoğraf tarama: çoklu seçim, sıralama, döndürme/kırpma, sıralı kuyruk, bekleme süresi, ilerleme ekranı,
  duraklat/durdur/yeniden dene, kota ve kesinti sonrası devam, toplu onay ekranı.
- Kitap detayına “Toplu tara” butonu; ana sayfa ve kitap ekranında bekleyen taramalar.
- Veritabanı sürüm 3 (yalnızca dizin eklendi; veri değişmedi).

### 2.0.1
- Yazı tipi diğer projelerle aynı yapıldı: cihaza gömülü Plus Jakarta Sans (değişken 200–800, Latin + Latin Genişletilmiş). İnternetsiz de çalışır.

### 2.0.0
- Kod modüllere ayrıldı. Alt navigasyon (mobil) ve yan menü (masaüstü), açık/koyu tema, yazı boyutu ve SVG ikonlar eklendi.
- IndexedDB v2 yapısına geçildi; v1 verisi otomatik ve kayıpsız taşınıyor. Kalıcı depolama izni isteniyor.
- Kitaplara yeni alanlar eklendi, yazar zorunlu oldu. Arama, filtre ve sıralama geldi.
- Gemini: sistem talimatı ayrı gönderiliyor, yapılandırılmış JSON şeması kullanılıyor, işaret türü ve belirsiz bölgeler
  ekleniyor, sayfadaki metinler talimat sayılmıyor. Türkçe hata mesajları ve bağlantı testi eklendi.
- Tarama: döndürme, kırpma, sürükle-bırak, yapıştırma, iptal, çözünürlük ayarı. Sonuçlar kalıcı taslak olarak saklanıyor.
- Onay ekranı: fotoğraf önizlemesi, birleştirme/ayırma, seçerek kaydetme, mükerrer kayıt ve “[okunamadı]” uyarıları.
- Alıntılar: kişisel not, etiketler, favoriler, kopyalama, düzenlenme tarihi. Kitap düzeyinde kişisel notlar eklendi.
- Yedekleme: şema sürümü, birleştirme veya üzerine yazma, v1 yedek uyumu, hatırlatma. TXT ve CSV dışa aktarma eklendi.
- Service Worker: sürümlü önbellek, gerçek çevrimdışı açılış ve güncelleme bildirimi. Ayrı maskable ikon eklendi.

### 1.0.0
- İlk sürüm: kitap ekleme, tek fotoğraf tarama, Markdown ve JSON yedek.

## Sonraki aşama (planlanan)

Gelişmiş arama filtreleri (etiket, kategori, tarih, kitap durumu) ve etiket yönetimi, seçili sayfaların fotoğrafını
saklama, PDF çıktısı; ardından Aşama 3 (tekrar sistemi, istatistikler, yapay zekâ etiketleme, senkronizasyon).
