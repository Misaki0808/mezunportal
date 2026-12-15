# Tasarım sistemi

Son güncelleme: **2026-11-15** (görünüm A). Kanonik token kaynağı `src/app/globals.css`'tir; bu
belge görsel niyeti ve kullanım kurallarını açıklar, CSS değerini ikinci kez yönetmez.

## Yön

Sıcak, samimi, insancıl; akademik ve resmî olmayan bir ürün. Açık temada soğuk **kâğıt** zemin üstünde beyaz kartlar, koyu temada **lacivert** zemin (kullanıcı onaylı, 10 Kasım: #0E1A38; yerleşim: görünüm A, aşağıda),
koyu metin, **İris** ana renk, **Mercan-pembe** vurgu, **Nane** destek; uyarı/hata renkleri yalnız anlam taşır. Köşeler yumuşak
(`--radius-*`), metin “sen” diliyle kısa ve içtendir. Kullanıcı çoğunlukla telefondan,
kısa aralıklarla girer: hızlı tarama, az metin, net tek eylem.

- Marka paleti **İris + Mercan** (kullanıcı kararı; İstanbul Üniversitesi renkleri kullanılmaz, `docs/decisions.md`).
- **AI izi yok** (kullanıcı kararı, 9 Kas): yıldız/ışıltı/✳ gibi süs simgesi, stok ya da yapay zekâ görseli kullanılmaz; yalnız anlam taşıyan sade
  simge kalır. Mercan, Claude turuncusundan (≈#D97757) uzak, pembeye yakın tutulur. `no-ai-traces.test.ts` bekçisidir.
- **Logo** `mezunportal.` (kullanıcı kararı, 3. tur): küçük harf, kep “o” harfinde (yatık), “mezun” koyu → “portal” İris (n–p yapışık, renk
  geçişi), nokta yuvarlak ve Mercan. Çizim dış hatlıdır (`BrandLogo`, `public/brand/*.svg`); küçük yerlerde (favicon, uygulama simgesi) ayrı
  sadeleştirilmiş simge, yalnız kepli “o” (`BrandMark`). Renkler `--brand-*` token'larıdır.
  Ana eylem, bağlantı, odak ve seçili durum İris (`primary`). Mercan (`accent`) **az** kullanılır: öne çıkan rozet/sayı,
  ikincil müjde; sayfada birincil eylem rengi olamaz. Nane = başarı/“müsait” (`success`).
- **Gradyan ve parlama yok:** arayüzde renk geçişi, bulanık ışıma (`blur`) ve nabız animasyonlu süs daireleri kullanılmaz
  ("AI izi", kullanıcı kararı). Tek renk geçişi logodaki n–p harfleridir. Çerçeve ve doluluk çubuğu düz İris'tir.
- **Mercan kuralı:** mercan zeminde metin koyudur (`on-accent`); beyaz metin AA değildir. Mercanı metin/ikon olarak
  beyaz üstünde kullanma — `accent-strong` (AA) kullan.
- **Tema üç durumludur:** Koyu (varsayılan: çerezsiz ya da bozuk çerezli ziyaretçiye site koyu açılır, cihaz açık olsa da), Açık, Sistem (cihazın
  `prefers-color-scheme` ayarı). Seçim `theme` çerezinde (1 yıl) kalır ve saygı görür; sunucu `<html data-theme>`'yi çerezden (yoksa varsayılandan) yazar
  (ilk boyamada yanıp sönme yok); düğme üst çubukta, üçlü seçim `/hesap` altındadır.
  Aynı token adları koyu temada yeniden tanımlanır (`globals.css`; elle koyu ve sistem koyusu blokları birebir aynıdır,
  `contrast.test.ts` sapmayı yakalar), bileşende sabit renk yazılmaz (`text-white`, `#hex` yok; yalnız token). Koyu temada ana renk
  açılır, üstündeki metin koyudur.
- **Yazı tipi:** başlıklar (h1–h3) Plus Jakarta Sans, metin Inter; `next/font/google` ile derlemede indirilip kendinden
  barındırılır, `latin-ext` alt kümesi Türkçe harfler içindir (CSP `font-src 'self'` ile uyumlu).
- Panel ve formlar yoğun olabilir; giriş/tanıtım sayfası biraz daha anlatısal olabilir, ama aynı
  token ve bileşenleri kullanır.
- Gölge işlevseldir, hiyerarşinin yerine geçmez. Radius ölçeği kart/input/buton arasında tutarlı.
- Gerçek durumlar zorunludur: yükleniyor, boş, hata, devre dışı (sebebiyle), odak, yıkıcı onay.
- **Eylem geri bildirimi tek kalıptır (kart 207):** (1) basınca ANINDA bekleyen düğme (`Button loading`; ikinci tıklama yutulur, istek tek gider); (2) başarıda
  **toast** — kısa, bağlama uygun, sıcak ("Profilin güncellendi.", "İlanın incelemeye gönderildi."), yönlendirmede de görünür; sayfayı aşağı iten satır içi başarı
  kutusu yok (düzen zıplar); (3) hatada hata satır içi `role="alert"` ve kararlı `errorCode` metniyle gösterilir, **girilen veri korunur** (başarıda form temizlenir);
  (4) sayfa geçişinde `loading.tsx` iskeleti. Ortak parçalar: `useAction` (kilit + bekleyen durum + toast + hata), `useToast`, `PageSkeleton`. Hareket ölçülü: toast
  girişi 160 ms, dönen simge ve giriş animasyonu `prefers-reduced-motion`'da kapalı; gradyan/parlama/konfeti yok. Telefonda eylem çubuğu (`ActionBar`) ekranın alt şeridine SABİTTİR: alt gezinmenin hemen üstünde, her kaydırma konumunda aynı yerde; ana alanın alt dolgusu çubuk yüksekliği kadar artar; çubuğun altına düşen içerik (formdan sonra gelen bağlantılar dahil) sayfa sonunda çubuğun üstünde kalır. Toast çubuğun üstünde durur, birincil düğmeyi örtmez. Ekran klavyesi açıkken çubuk akışa döner. Yeni alt çubuk `ActionBar` ile çizilir, çağıran `sticky`/`fixed`/`bottom-*` vermez.
- **Boş durum** `EmptyState` ile verilir (simge + kısa başlık + tek eylem); çıplak bir "veri yok" paragrafı değildir.
  Tabloda tek tek soluk görünen sayaç/"yeterli veri yok" satırları kısa metin ve rozetle (`Badge`) gösterilir.
- **Listede satır eylemleri** ortak bir koşula (ör. gerekçe yazma) bağlıysa düğmeler sessizce kapalı kalmaz: tıklanınca sebep
  alanın altında söylenir ve odak o alana gider. Tek düğmede `Button disabled` sebebiyle birlikte kullanılır.
- **Sekmeler** dar şeritte üçe kadar eşit genişlikte yerleşir. Daha çok sekme varsa üç tam hedef görünür. Yatay kaydırma tam
  sekmeye oturur. Kalan tarafta kenar solması ve kaydırma düğmesi görünür. Sol/sağ oklar ile Home/End odağı ve seçimi taşır.
  Seçili sekme yalnız şerit içinde görünür alana alınır. Sayfanın dikey konumu korunur.
- Tema belirteci olmayan sınıf (`text-muted`, `bg-background`, `bg-surface-subtle`…) yazılmaz: stilsiz kalır. Köşe yalnız
  `rounded-control` / `rounded-card` / `rounded-sheet` ölçeğindendir.

## Görünüm A · Gece ve Kâğıt (kullanıcı kararı, 15 Kasım)

Ekranı içerik doldurur, yanlarda boşluk kalmaz; ürün premium ve güven veren durur; açık ve koyu tema birlikte vardır. Marka değişmez (logo, İris,
Mercan, Nane, yazı tipleri). Ölçü ilkeleri (değerler `globals.css`'te):

- **Zemin ve yüzey:** sayfa zemini `bg` (açık temada kâğıt), kart ve paneller `surface` (açık temada beyaz, koyu temada bir ton açık lacivert). Kart
  `Card`; köşe kart 16 px, düğme ve girdi 12 px (`rounded-card`, `rounded-control`); gölge ince ve iki katmanlı (`shadow-card`). Her şey çerçeveli kutu
  olmaz: liste içeriği kartın içinde ince çizgiyle ayrılmış satırlardır, aynı tip kutulardan duvar örülmez.
- **Yan menü iki temada da lacivert** (`side-*` token'ları; kullanıcının sevdiği renk açık temada burada yaşar). Bilgisayarda (≥ 1024 px) 252 px, sabit,
  tam boy: logo, öne çıkan hedef (aşağıda "Mentor önce"), ana grup (yalnız gerçek rotası olan öğeler; yer tutucu ya da "yakında" öğesi yok), "Hesap" grubu (Bildirimler + okunmamış rozeti,
  Profilim `/profil`, Hesap ayarları `/hesap`), yöneticide "Yönetici" grubu, altta kullanıcı kartı (hesap ayarlarına bağlanır). Etkin öğe: etkin zemin + solda 3 px Mercan çizgi. Kart yalnız gerçek veriyi yazar
  (ad, bölüm kodu · sınıf ya da rol); veri yoksa satır çıkar, uydurulmaz. Koyu temada yan menü içerikten bir ton koyudur ve sağ kenarı çizgilidir.
- **Üst çubuk** (bilgisayar, 72 px, alt çizgili): arama, tema düğmesi, bildirim zili (okunmamışta nokta), avatar (hesap ayarları `/hesap`). Arama şimdilik **deneyim aramasıdır**
  (`/deneyimler?q=`, en az iki karakter); genel arama ekranı yok, olunca yönü değişir. Telefon üst çubuğu yapışkandır: logo, tema, zil, avatar.
  Üst çubuk iki boyda da yapışkan olduğundan odaklanan öğe onun arkasında kalmasın diye `AppShellClient` görünen çubuğun yüksekliğini `--app-header-h` olarak yayımlar ve
  `globals.css` odaklanabilir öğelere bu kadar `scroll-margin-top` verir (kart 568). Odaklanamayan bölümler (bağlantıyla kaydırılan başlıklar) kendi `scroll-mt-*` payını taşır. Alt gezinme için karşılığı `scroll-above-bars`.
- **Telefon:** yan menü yok; altta beş öğe, beşincisi sayfa değil alt sayfa açar. Kime göre çizileceğini sunucu doğrulanmış etkin üyelikten
  seçer (yalnız görünüm; yetki vermez):
  - **Öğrenci:** Ana sayfa, İlanlar, ortada **Mentor bul** (`/mentorlar`), Mesajlar (okunmamış sayısı), **Daha fazla** (Randevular, Deneyimler,
    Havuz, Mezunlar, Etkinlikler, Ders rehberi).
  - **Mezun / akademisyen:** ortada **Randevular** (`/randevular`, yanıt bekleyen talep sayısı); Daha fazla'da Mentorlar.
  - **Yönetici ve doğrulanmamış hesap:** Ana sayfa, İlanlar, Mentorlar, Randevular ve **Menü**. Firma hesabı üye kabuğunu almaz.

  Ortadaki düğme İris zeminli yuvarlaktır ve **çubuğun içinde kalır**: yukarı taşsaydı
  hemen üstündeki sabit eylem çubuğunun birincil düğmesini örterdi. Çubuk yüksekliği yaklaşık 62 px'tir (ilk ekrandaki liste kartları altında kalmasın). Alt sayfada ayrıca Hesap (Bildirimler + okunmamış
  rozeti, Profilim `/profil`, Hesap ayarları `/hesap`) ve yöneticide Yönetici (Yönetim) grupları vardır. Alt sayfadaki bir ekran açıkken düğme ve o
  satır etkin görünür; alt sayfa klavye ve ekran okuyucuyla kullanılır (odak hapsi, Esc, kapatınca odak düğmeye döner). Hesap ayarlarına üst
  çubuktaki avatar da götürür. Öğrenci mentorun gelen isteği varsa "Daha fazla" düğmesinde mercan nokta görünür.
- **Mentor önce (bilgisayar):** aynı hedef yan menünün en üstünde İris zeminli satırdır (yükseltilmiş yuvarlak yok) ve düz listede yinelenmez.
- **Öğrenci ana sayfası:** başlığın altında tek birincil kart "Bir mentorla konuş": yaklaşan randevu varsa zamanı ve katılma bağlantısı, yoksa en
  çok üç müsait mentor (benzerler önde; yalnız formda seçilebilir saati olanlar) ve her birinde "Randevu iste" (randevu formuna tek dokunuş). Yanıt bekleyen talep ayrı satırdır. Sayaç kutuları
  yoktur; CV'den doldurma profil kartındadır. Öğrenci mentorun gelen istekleri ilk kartın altında ad, saat ve "Yanıtla" ile görünür.
- **Mezun / akademisyen mentor ana sayfası:** başlığın altında tek birincil kart, sırayla bir durum: yanıt bekleyen istekler (ad, zaman, not; en çok
  üç, satır ayrıntıya gider) → yoksa sıradaki randevu → o da yoksa ve mentorluk açıkken öğrenci randevu isteyemiyorsa saat açma uyarısı. Başlık
  düğmesi, sayaç kutuları ve yaklaşan randevu paneli yoktur. Randevu ayrıntısında "Onayla" ve "Reddet" telefonda alt eylem çubuğundadır;
  `/randevular` mentor görünümünde bekleyen istekler sayısıyla ayrı ve en üsttedir. Mentor ayarlarında haftalık saatler yaygın aralıklarla tek
  dokunuşla doldurulur; kayıt yine "Kaydet" iledir.
- **İçerik genişliği:** `AppShellClient` içeriği en çok 1280 px, telefonda 16 px, bilgisayarda 28/32 px dolguyla verir ve **masaüstünde ortalar** (yan menünün
  sağındaki alanda sola yaslı değil; kullanıcı sağ boşluğu "bomboş" buldu, kart 561). Kabın doğrudan çocukları `mx-auto` alır: dar sayfa kökleri
  (`max-w-2xl/3xl/4xl`) kendi genişliğinde ortada durur, geniş liste sayfaları dolu kalır; sayfa kendi `mx-auto max-w-* px-* py-*` kabını kurmaz, yalnız okuma
  ölçüsünü (`max-w-*`) tutar. İstisna: hem kabukta hem oturumsuz (kabuksuz) açılabilen sayfalar (hukuki metinler, ödül doğrulama, bildirim bağlantı ekranları,
  hata sınırı, yükleme iskeleti) kendi ortalanmış kapsayıcısını taşır ve kabukta yalnız dolgusunu `[.app-content_&]:p-0` ile sıfırlar (kabuk içeriğinin
  `app-content` sınıfı bu yüzden durur); giriş ekranları ve `global-error` kabuk dışıdır.
- **Sayfa başlığı** (`PageHeader`): üst etiket (12 px, büyük harf, ana renk), `h1` (telefonda 26, bilgisayarda 34 px, Plus Jakarta 800), kısa açıklama;
  eylemler bilgisayarda aynı satırda sağda (`actions`), telefonda başlığın altında. Tek birincil eylem.
- **Yönetim:** pano gerçek sayısı sıfırdan büyük kuyrukları üstte gösterir; sıfır kuyruklar araç bağlantılarında kalır, bütün görünür kuyruklar
  boşsa sakin boş durum çıkar. `AdminFrame` başlığı ve `AdminList`/`AdminListItem` satırları kabuğun genişliğine uyar: bilgisayarda bölünmüş tek yüzey,
  telefonda ayrı kartlar; eylemler geniş ekranda sağda, telefonda tek birincil eylemle alt sıradadır. Bu sunum yetenek/kapsam denetimini değiştirmez.
- **Oturumsuz sayfalar** (giriş, kayıt öncesi, hukuki metinler, doğrulama sayfası): yan menü yok, yalnız logo (ve "Giriş yap"); aynı token'lar. Bilgisayarda
  giriş formu ortada bir kart, gönder düğmesi formun altındadır; telefonda başparmak hizası için ekranın dibindedir.
- **Kontrast:** her iki temada metin 4,5:1, arayüz sınırı 3:1 (`contrast.test.ts`, yan menü çiftleri dahil). Açık tema kâğıt zemini ölçüdeki `#f3f4f9` yerine
  `#f4f5fa`'dır: İris metin ve Nane sınır `#f3f4f9` üstünde AA'nın hemen altında kalıyordu.

## Mobil öncelik

- Tasarım 360 px'ten başlar; asgari kontrol genişlikleri 360/390, 768 ve 1440.
- Mobilde üst başlık + **alt gezinme** (5 sekme); ≥ 1024 px'te yan menü.
- Filtre ve ikincil işlemler mobilde **alt sayfa (sheet)**, masaüstünde yan panel/modal.
- Tablolar mobilde kayıpsız **kart listesine** döner; eylem veya sütun sessizce kaybolmaz. `ResponsiveRows` kartında ilk hücre
  başlık, son hücre eylem gibi tam genişliktir; ortadaki değerler iki sütuna iner (kart kısa kalır).
- Dokunma hedefi ≥ 44 px; form alanlarında doğru `inputmode` ve `autocomplete`; klavye açıkken
  gönder düğmesi görünür kalır.
- Yatay kaydırma yok. Uzun metin “devamını göster” ile kısalır. Sayfa yatay kaymaz; sekme şeridi kendi kabında kayabilir, kenarda devam ipucu (kenar gölgesi) görünür.
- Web app manifest ve ikon: kullanıcı “ana ekrana ekle” ile uygulama gibi açabilir.

### Ortak başlık ve renk dağılımı

- **Sayfa başlığı:** her sayfa `PageHeader` kullanır (üst etiket İris, `h1` Plus Jakarta Sans, açıklama ikincil metin, sağda eylemler; `h1` sınıfı sayfada yazılmaz).
- **Renk dağılımı:** İris ana eylem ve bağlantı; **Mercan** yalnız küçük vurgularda (`IconChip tone="accent"`, `Badge tone="accent"`); **Nane** başarı/veri/rapor
  çipleri. Kısayol ve yönetim kartlarında simge çipleri (`IconChip`) sırayla İris, Mercan, Nane kullanır; çip dekoratiftir, anlamı metin taşır.
- **Tanıtım sayfası** (`landing.css`) sabit `#hex` metin rengi kullanmaz; belirteç kullanır (kontrast testi).

### Kontrast tablosu (WCAG AA)

Kanonik koruma `src/lib/contrast.test.ts` (her çift her iki temada; normal metin ≥ 4.5, sınır ≥ 3). Seçilmiş çiftler:

| Çift | Kullanım | Açık | Koyu |
|---|---|---|---|
| `fg` / `bg` | Metin | 16.1 | 14.1 |
| `fg-muted` / `surface` | İkincil metin | 6.4 | 7.7 |
| `fg-subtle` / `surface-strong` | Soluk metin | 4.9 | 4.8 |
| `primary` / `bg` | Bağlantı / İris metin | 4.7 | 6.8 |
| `on-primary` / `primary` | Birincil düğme | 4.9 | 6.8 |
| `on-primary-soft` / `primary-soft` | Soft rozet | 10.1 | 7.4 |
| `on-accent` / `accent` | Mercan zemin | 6.6 | 7.8 |
| `accent-strong` / `bg` | Mercan metin | 6.3 | 6.8 |
| `on-accent-soft` / `accent-soft` | Mercan soft | 7.8 | 8.2 |
| `on-success-soft` / `success-soft` | Başarı rozeti | 7.1 | 9.9 |
| `success` / `bg` | Nane sınır/simge (3:1) | 3.2 | 8.5 |
| `on-warning-soft` / `warning-soft` | Uyarı | 8.7 | 10.2 |
| `on-danger` / `danger` | Yıkıcı düğme | 6.5 | 7.6 |
| `on-danger-soft` / `danger-soft` | Hata | 9.2 | 9.2 |
| `border-control` / `bg` | Kontrol sınırı (3:1) | 4.1 | 5.0 |

Bilinen sınırlar: `primary` metni `primary-soft` üstünde AA değildir (4.3 açık, 4.6 koyu) → soft zeminde `on-primary-soft` kullan (ghost düğmenin
hover'ında `primary-hover`, 5.8); `contrast.test.ts` bekçisi aynı sınıf dizgesinde `primary-soft` zemin + çıplak `text-primary`'yi yasaklar;
Mercan (`accent`) beyaz zeminde 3:1'in altındadır → sınır/ikon için `accent-strong`; Nane metin için değil, simge/sınır içindir
(metin `on-success-soft`).

## Bileşen kuralları

- Yalnız `src/components/ui` kullanılır; tek ekran için yeni Button, Modal, Select sistemi yazılmaz.
  Eksik bileşen `ORTAK DOSYA İSTEĞİ` ile istenir.
- Sayfa başına bir belirgin birincil eylem. Yıkıcı eylem kırmızıdır, onay ister ve sonucunu
  açıklar.
- Form etiketi placeholder'a bırakılmaz; hata alanın altında ve alanla ilişkili.
- Uzun açıklama paragrafı yerine **“i” düğmesi** ve açılır bölüm.
- Devre dışı düğme sebebini yazar (“Bu ay kapasite doldu”).
- Durum rozetleri renk + metinle (renk tek sinyal değildir).
- **Basınca görünüm** (kullanıcı kararı, Sarraf'tan): kart ve düğme basınca yalnız hafifçe
  küçülür; liste satırı zemin rengi almaz, yazı hafif solar ve satır hafifçe büyür.
- Hareket bilgi taşımıyorsa azaltılır; `prefers-reduced-motion` korunur.

## Bileşen envanteri

`src/components/ui` (tek giriş: `@/components/ui`): Button/IconButton, Input/Textarea/Select/Checkbox/
RadioGroup/Switch, Field (etiket satırı + “i” yardım; girişin altında ipucu, ardından hata), Card, Badge, Tag, Avatar, Modal/Sheet,
Tabs, Toast, Skeleton, EmptyState/ErrorState, Pagination, Stepper, ActiveFilters. Canlı örnekleri `/ui-ornekleri`
galerisindedir (yalnız `local`/`test`). Düzen `src/components/layout/app-shell.tsx`.

- **Liste filtreleri** (`/ilanlar`, `/mentorlar`): sık kullanılanlar arama satırıyla birlikte, az kullanılanlar tek “Diğer filtreler”de;
  seçili her filtre `ActiveFilters` etiketi olur (etiketin tamamı kaldırır, serbest değer alan adıyla yazılır: “Şirket: …”; yanında
  “Filtreleri temizle”). Durum adrestedir. Mentor dizininde telefonda hızlı filtreler tek satırda kaydırılır ve sağdaki ok gizli
  filtreleri açığa çıkarır. Sektör seçimi mobil “Filtreler” alt sayfasındadır.
- **Modal / Sheet:** Modal masaüstünde ortada pencere, Sheet masaüstünde sağ yan panel; ikisi de
  mobilde alt sayfadır. Filtre ve ikincil işlem için Sheet.
- **Basınca görünüm:** `press-control` (kart/düğme küçülür) ve `press-row` (liste satırı: zemin
  rengi yok, yazı solar, satır büyür) `globals.css` yardımcı sınıflarıdır.
- **Bağlantıyı düğme gibi göstermek:** `buttonClasses()` (örn. `next/link` ile).
- **Devre dışı düğme** `disabledReason` olmadan derlenmez; **hata** `ErrorState`'te `errorCode`
  ile gösterilir, ham mesaj değil.

## Metin

Bütün metinler `messages/tr.json`'dadır; terimler aşağıdaki “Terimler” bölümüne uyar. Düğmeler emir
kipi. Kısa cümle, sen dili (“Profilini tamamla”), resmî kurum dili yok.

## Erişilebilirlik kapısı

- Normal metin WCAG AA 4.5:1; büyük metin ve arayüz sınırı 3:1.
- Görünür odak, mantıklı sekme sırası, modal odak tuzağı ve dönüşü, klavyeyle tamamlanabilir akış.
- Görsellerde alternatif metin; ikon düğmelerde erişilebilir ad.
- Async sonuç ve form hatası uygun canlı bölgeyle duyurulur.
- **Eylemden sonra odak kaybolmaz (kart 352):** düğme eylemle kalkar ya da pasifleşirse odak `BODY`'ye düşmez. `useAction` (elle gerekirse
  `captureFocus` + `rescueFocus`, `src/components/ui/focus-rescue.ts`) odağı önce düğmeye, düğme gittiyse sonuç işaretli öğeye (`data-focus-result`),
  yoksa sayfanın `h1`'ine taşır; başka öğe odağı almışsa (pencere kendi dönüşünü yaptı) dokunmaz. Hatalı gönderimde odak ilk hatalı alana gider;
  çok alanlı formda alan iletileri sessizdir (`FieldAnnounceContext`) ve tek özet uyarı duyurulur. Aynı ileti ardışık gelirse tek toast olur;
  yeni işlem ya da pencere açılınca önceki başarı/hata iletisi silinir.

## Tasarım görevi akışı

1. Var olan ekran ve bileşenleri incele.
2. `globals.css` ve bu belgedeki sınırlarla çöz.
3. 390, 768, 1440; klavye; uzun metin turu.
4. Yeni kalıcı desen doğduysa bileşen ve bu belge birlikte güncellenir.

## Terimler

Kullanıcıya görünen her metin (arayüz ve e-posta) aynı kavramı aynı kelimeyle söyler. Metinlerin
kendisi `messages/tr.json`'dadır; burada yalnız kelime seçimi tutulur. Kodda karşılıkları
İngilizcedir.

### Kişiler ve roller

| Terim | Anlamı | Kodda |
|---|---|---|
| Öğrenci | Doğrulanmış öğrenci üyeliği | `STUDENT` |
| Mezun | Belgesi onaylanmış mezun | `ALUMNI` |
| Akademisyen | Kurumsal e-postayla doğrulanmış öğretim elemanı | `ACADEMIC` |
| Mentor | Görüşme veren, CV inceleyen, SSS cevaplayan kişi (mezun, akademisyen ya da öğrenci mentor) | `MentorProfile` |
| Öğrenci mentor | 3. sınıf ve üstü doğrulanmış öğrenci; kendiliğinden mentordur, istediği an bırakabilir (K-08) | — |
| Bölüm/Fakülte/Sistem yöneticisi | Kapsamlı yönetici yetkileri | `AdminGrant` |
| Kurucu üye | Pilot döneminde katkı verenlerin platform içi etiketi | `FOUNDING_MEMBER` |

### İçerik ve etkileşim

| Terim | Anlamı | Kullanma |
|---|---|---|
| Deneyim | Staj, Erasmus, yarışma vb. hakkında yapılandırılmış paylaşım | “gönderi”, “yorum” |
| Randevu | Talep edilmiş ya da onaylanmış görüşme planı | “toplantı” |
| Görüşme | Gerçekleşmiş randevu | “seans” |
| Müsait değilim | Mentorun geçici olarak talep almaması | “tatil modu” |
| SSS | Yayınlanmış soru-cevap | “forum” |
| SSS talebi | Öğrencinin SSS'ye önerdiği soru | — |
| CV incelemesi | Mentorun CV'ye yazılı yorumu | “CV değerlendirmesi” |
| İletişim talebi | E-posta/telefon gibi bilgilerin açılması için istek | “bağlantı isteği” |
| İlan | Mezun ya da akademisyenin paylaştığı staj/iş duyurusu | “fırsat”, “iş fırsatı” |
| Çevrimiçi | Görüşme biçimi (karşısı: Yüz yüze) | “online”, “çevrim içi” |
| Katkı puanı | Katkılardan gelen puan | “skor”, “XP” |
| Güvenilirlik | Öğrencinin randevuya katılım göstergesi | “puan” |
| Moderasyon | Yayın öncesi yönetici incelemesi | “onay süreci” |
| Görünürlük | Bir alanı kimin görebildiği | “gizlilik seviyesi” |

### Durum adları

| Kodda | Ekranda |
|---|---|
| `DRAFT` / `IN_MODERATION` / `PUBLISHED` / `REJECTED` | Taslak / İncelemede / Yayında / Reddedildi |
| `REQUESTED` / `CONFIRMED` / `DECLINED` / `CANCELLED` / `EXPIRED` | Bekliyor / Onaylandı / Reddedildi / İptal edildi / Süresi doldu |
| `COMPLETED` / `NO_SHOW` | Gerçekleşti / Katılım olmadı |
| `PENDING` / `VERIFIED` (doğrulama) | Doğrulama bekliyor / Doğrulandı |

### Düğme ve eylem metinleri

Emir kipi, kısa: “Kaydet”, “Gönder”, “Randevu al”, “Onayla”, “Reddet”, “Yayımla”, “İptal et”,
“CV yükle”, “İletişim iste”, “Geri al”. Mastar (“Kaydetmek”) ve “Tamam” gibi belirsiz metin yok;
yıkıcı eylem ne olacağını söyler (“Hesabımı sil”).

### Ses

Sen dili, kısa cümle, sıcak ama ciddi. Kalıp sözcük yok (“keşfet”, “kolayca”, “sorunsuz”, “tek tıkla”): yapılacak işi söyle (“Deneyimlere bak”). Emir kipine “lütfen” eklenmez. Kesme işareti düz ('). Resmî kurum dili (“işleminiz gerçekleştirilmiştir”) yok:
“Randevun onaylandı.”
