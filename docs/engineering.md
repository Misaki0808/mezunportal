# Mühendislik rehberi

Son güncelleme: **2026-11-07**. Ajan çalışma ve belge yönlendirmesi için önce `AGENTS.md` okunur.

## Stack

- Node.js 24 LTS (`.nvmrc`), pnpm 11 (`packageManager`; tek paket, monorepo değil)
- Next.js 16+ (App Router, `src/`) · React · TypeScript `strict` + `noUncheckedIndexedAccess`
- Tailwind CSS · next-intl (tek dil `tr`, önek yok) · yazı tipleri `next/font/google` (Inter + Plus Jakarta Sans, `latin-ext`;
  derleme İLK seferde fonts.googleapis.com'a erişir ve dosyaları kendinden barındırır — çevrimdışı ilk derleme başarısız olur,
  sonraki derlemeler `.next/cache`ten gider; çalışma anında dış istek yok)
- PostgreSQL 16+ (`pg_trgm`, `btree_gist`, `turkish` tam metin araması)
  ve ICU harmanlaması `tr-TR-x-icu`: adla sıralanan listeler (mezun dizini, şirket listesi) Türkçe harf sırasını sorgu düzeyinde
  `COLLATE "tr-TR-x-icu"` ile alır. Canlı Postgres'te ICU gerekir; harmanlama yoksa sorgu hata vermez, veritabanının varsayılan
  sırasına düşer (Ç, Ö, Ş, Ü, İ, Ğ ile başlayan adlar Z'den sonra gelebilir).
- Prisma 7 · Better Auth · Zod · pg-boss · ExcelJS
- Vitest (birim ve servis), Playwright (çekirdek akış testleri ve PM'in tarayıcı turu)
- Node sürümü `.nvmrc`'de, CI ile aynı; makinenin varsayılanı farklıysa test sonucu değişebilir
- Docker Compose (yerel PostgreSQL + Mailpit) · GitHub Actions (CI)

## Sürüm tuzakları — eski örneklerle kod yazma

Ajanların eğitim verisinde eski sürümlerin örnekleri çoktur; kurulumda saatler kaybolur.

- **Next.js 16+:** `middleware.ts` yerine `proxy.ts` kullanılır.
- **Prisma 7:** generator `provider = "prisma-client"` ve **`output` zorunlu** (istemci
  `node_modules`'a üretilmez; içe aktarma üretilen yoldan). İstemci **driver adapter** ile
  kurulur (`@prisma/adapter-pg`). CLI ayarı ve bağlantı adresi kökteki `prisma.config.ts`'tedir;
  env açıkça yüklenir. `pg` sürücüsünün bağlantı zaman aşımı varsayılanı Prisma 6'dan farklıdır;
  bağlantı havuzu ayarı açıkça verilir.
- **Üretilmiş arama sütunları (`Experience.searchVector`/`searchKeys`) ve 6 GIN indeksi:** artık
  şemada modelli (`@@index(type: Gin)` + `@default(dbgenerated())`), `migrate dev` boş fark üretir;
  `searchKeys` istemcide global `omit` ile varsayılan dönmez (`src/lib/prisma-options.ts`). Yine de
  bir migration bu sütun/indekslere `ALTER`/`DROP` içeriyorsa SQL'den o satırları sil (`--create-only`);
  yedek bekçi: `prisma/migration-guard.test.ts`. Gerekçe: `docs/decisions.md`.
- **Türkçe içerir süzgeçleri:** `tr_ascii` ifade indeksleri Prisma'nın ifade edemediği
  indekslerdir; kanonik tanımları `turkish_text_filters` migration'ındadır. Kullanıcı metni
  `escapeLike` sonrası bağlı parametre olur; sıradan `ILIKE` Türkçe I/ı için eşdeğer değildir.
  Pozisyonun ham alanı ve şirket/unvan sözlüğü ayrı sorgu dallarında aranır; tablolar arası
  `LEFT JOIN ... OR` yerine her dal kendi trigram indeksini kullanabilir. Dizin eşleşmelerinin
  üniversite kapsamı SQL içinde daraltılır; kimlik listesi bütün veritabanından toplanmaz.
- **Kimlik:** Better Auth kullanılır; **Auth.js/NextAuth kullanılmaz** (bakım modunda).
- **Beta, canary, RC sürüm yok.** Bütün bağımlılıklar kararlı sürümde ve lockfile ile sabittir.
- Yeni bir kütüphanenin kurulum biçiminden emin değilsen, kurulu sürümün belgesine bak;
  hafızadaki örneğe güvenme.

## Uygulama ilkeleri

- Strictliği delmek yerine tipi kaynağında düzelt. `any`, geniş cast, `@ts-ignore` ve gerekçesiz
  `eslint-disable` yok.
- Server Action ince kalır: yetki → Zod doğrulaması → servis. İş kuralı `src/server/rules`'ta,
  saf ve testli.
- Zod doğrulaması yetkilendirme değildir; aktör kimliği oturumdan gelir.
- İstemciye giden veri açık `select` ile seçilir; Prisma nesnesi olduğu gibi döndürülmez.
- Tarih veritabanında UTC, ekranda `Europe/Istanbul`; biçimlendirme merkezi yardımcılardadır.
- Türkçe büyük/küçük harf `tr-TR` ile (`toLocaleLowerCase('tr-TR')`).
- Kimlik ön-seçimi + ayrıntı okuması yapan sorgularda (hafif tarama sonra gövde okuması) ikinci okuma ilkiyle AYNI yetki/görünürlük
  koşulunu taşır; durum ve şüphe gibi karar girdileri ikinci okumadaki güncel satırdan hesaplanır, arada düşen kayıt sayfadan düşer.
- Dış servis arayüz + adaptör arkasındadır; sahte ve gerçek uygulama aynı sözleşmeye uyar
  (`docs/architecture.md` “Dış servisler”).

## Hata kodları

- Kullanıcıya dönen her hata kararlı bir `errorCode` taşır: `src/lib/errors.ts` yardımcıları
  (`codedConflict`, `codedNotFound`, `codedForbidden`, `codedValidation`, `codedRateLimited`).
- Dinamik değer `params`'a girer; kişisel veri ve sır girmez.
- Her kod `messages/tr.json` `errors.codes` altına eklenir. **Bekçi testleri:** kayıt ↔ metin
  eşleşmesi ve kodsuz `throw` sayısının sıfır olması.
- Ekrana ham `err.message` basılmaz; `errorCode` → metin üzerinden gösterilir.
- Sayfa koruması `guardPage` kodlu ret nedenini korur: oturumsuzluk girişe, eksik üyelik
  doğrulamaya, rol reddi rol durumuna, eksik zorunlu onay onay ekranına yönelten mevcut
  `ErrorState` ile gösterilir. Askı ve silinmiş hesap için mevcut yetki kodları değişmez;
  silinmiş hesap oturumsuz sayılır. Ret sonrasında sayfanın içerik sorgusu çalışmaz.
  Next kontrol sinyalleri aynen fırlatılır; kodsuz arıza tek güvenli günlük ve
  `SERVER_UNEXPECTED` olur.

## Yerel paralel çalışma

Dört ajan aynı makinede ayrı worktree'lerde çalışır. Tek veritabanı ve tek port paylaşılırsa
çakışırlar: bir dalın eklediği migration diğer dalda yoktur ve Prisma veritabanını sıfırlamak
ister; iki geliştirme sunucusu aynı portu ister.

- **Her worktree'nin kendi veritabanı ve portu vardır.** `sh scripts/worktree-env.sh` worktree
  adından veritabanı adı (`mezun_<slug>`, test için `mezun_<slug>_test`) ve sabit bir port
  dilimi üretir, `.env.local`'ı yazar, veritabanını oluşturur. Hepsi aynı PostgreSQL
  konteynerindedir; Mailpit ortaktır.
- Yeni worktree'de ilk iş bu script, sonra `pnpm db:deploy && pnpm db:seed`. Ajanlar
  `db:reset` çalıştırmaz.
- **Geliştirme sunucusu yalnız kanıt alırken açılır,** iş bitince kapatılır. Aynı anda tek ağır
  iş (tam build, Playwright koşusu).
- `main`'i dalına birleştirdikten sonra migration'ları yeniden uygula (`pnpm db:migrate`).

## Test stratejisi

| Değişiklik | Asgari kanıt |
|---|---|
| Saf kural / yardımcı | Birim testi + mutasyon (kuralı kır, test düşsün, geri al) |
| Şema / migration | Boş ve seed'li veritabanında koşum + ilgili servis testi (`*.db.test.ts`) |
| Yetki / KVKK / puan | Mutlu yol + yanlış rol, başka bölüm, askıdaki kullanıcı, tekrar ve yarış negatifleri |
| Görünürlük | Sunucu yanıtı JSON'unda gizli alanı arayan sızıntı testi |
| Dış servis | Sahte adaptörle başarı, zaman aşımı ve hata yolu |
| Ekran | İlgili bileşen testi + sonuçta “ekranda nasıl denenir” (390/1440); görsel kontrol PM'in tarayıcı turunda |
| Çekirdek akış | Bir Playwright testi (`tests/e2e/`) |

**Veritabanlı testler** `*.db.test.ts` adını taşır, ayrı Vitest projesinde (`db`) sırayla koşar ve
yalnız `DATABASE_URL_TEST` veritabanını kullanır. Adı `_test` ile bitmeyen veritabanına dokunmaz;
başlamadan önce o veritabanının `public` şeması düşürülür ve bütün migration'lar boş veritabanına
uygulanır. `DATABASE_URL_TEST` yoksa `pnpm test` gürültülü düşer (sessiz atlama yok); veritabanı
gerekmeyen kontrol için `pnpm test:unit`.
DB projesinde ortak makine yükü için test başına süre sınırı 15 saniye, birim testlerinde 5 saniyedir.
Vitest 5 saniyeyi aşan yavaş testleri raporlar; sürekli yavaşlayan testi düzeltmek gerekir.
Standart raporlayıcı açıkça seçilidir; ajan ortamının otomatik minimal raporu yavaş testin
adını ve süresini gizleyemez.

**macOS'te uzun test/kapı koşusu:** Mac'in boşta uyumasını koşunun tamamı boyunca engelle
(ör. `caffeinate -i pnpm test:gate`; etkin koruma `pmset -g assertions` ile görülür).
Kısa süreli bir korumanın koşu bitmeden sona ermemesine dikkat et. Maintenance Sleep sırasında
Node ve Docker birlikte durabilir; 15 saniyelik testin 10 dakika sonra zaman aşımına düşmesi
SQL kilidi sanılabilir (TD-024'ün doğrulanmış kök nedeni). Uykuya denk gelen koşuyu uyanınca
yeniden başlat; test süresi ve gerçek hata için yeniden deneme kuralları korunur.

Kapsam yüzdesi için test yazılmaz; yanlış aktör, yanlış durum, tekrar ve hata yolları kanıtlanır.
Ekran kaynağı deseni testle değil lint kuralıyla korunur.

**Ekran kaynağını tarayan test yazılmaz** (bileşen dosyasını metin olarak okuyup desen arayan
test); kural saf işleve çıkarılır, test onu sınar. Vitest eşzamanlılığı en çok `--maxWorkers=2`.

**Çekirdek akış testleri:** her çekirdek adım kendi akışı için bir Playwright testi bırakır
(giriş, ilk giriş akışı, CV onayı, deneyim yazma/moderasyon, arama, randevu, yönetim). CI bunları
koşmaz; PM'in yerel birleştirme kapısı ve reviewer yerelde koşar (bkz. "CI").

### CI

Tek iş akışı (`.github/workflows/ci.yml`), her PR'da ve `main`'e itmede, duvar saatiyle **≤ 5 dakika**
(kullanıcı kararı: "az ve öz"). Üç iş paralel koşar, pnpm önbelleği açıktır, aynı dalda yeni itme eski koşuyu
iptal eder: (1) tür denetimi (`prisma generate`, `typecheck`, `prisma validate`), (2) kalite (`lint`,
`format:check`, `messages:check`), (3) hızlı birim testleri (`test:local` + `test:unit`: veritabanı gerektirmeyen Vitest
projesi). Ortam değişkenleri iş akışında sahte değerdir; gerçek hizmete bağlanılmaz.
**CI'da yok (yerel kapıda):** veritabanı testleri (`*.db.test.ts`), `pnpm build`, Playwright e2e, CodeQL; PM
birleştirmeden önce bunları yerelde, makinede tek ağır iş kuralıyla koşar. Yeni bir iş CI'ya eklenecekse süre
bütçesi (5 dk) ve neden yerelde yetmediği gerekçesiyle `docs/decisions.md`'ye yazılır. GitHub ayarları (kod
değil; PM açar): gizli anahtar taraması + push koruması ve Dependabot **uyarıları** (otomatik PR yok); ikisi de
ücretsiz ve koşu süresi almaz.

### Erişilebilirlik turu (P2-14)

`tests/e2e/a11y-tour.spec.ts` (yardımcılar `tests/e2e/a11y.ts`, kütüphane yok) girişsiz, öğrenci ve yönetici ekranlarını **açık ve koyu temada, 390 ve 1440 px'te** gezer ve şunları denetler: tek `main`
ve görünür `h1`, adsız etkileşimli öğe yok, her metin WCAG AA kontrastında (gerçek renkler ve zemin hesaplanır), yatay taşma yok, açık zemin krem / koyu zemin koyu, klavyeyle Tab'a basınca
her odak hedefi görünür bir odak göstergesi taşır ve odak bir yere sıkışmaz. Tek başına koşar: `pnpm exec playwright test tests/e2e/a11y-tour.spec.ts --workers=1` (tek ağır iş kuralıyla). Koyu zemin
değeri değişirse tur yeniden koşulur. **İlk koşuda bulunup giderilenler:** 27 ekran/bileşen kabuğun `<main>`'inin içine ikinci bir `<main>` koyuyordu (ekran okuyucuda iki ana bölge);
sayfa bileşenleri artık `main` kullanmaz, kabuk sağlar. Etkinlik düğmeleri koyu temada `text-white` ile 2,27:1 kontrastlıydı, `text-on-primary` oldu. Tarih/saat girişlerinin iç parçaları tarayıcının
kendi odak halkasını çizer; tur bunları ana öğe düzeyinde atlar.

### Safari (WebKit) + iPhone turu (kart 200)

Bütün otomatik turlar Chromium'da koşar; öğrencilerin önemli kısmı iPhone (Safari = WebKit) kullandığı için **isteğe bağlı** bir WebKit projesi vardır, CI ve varsayılan `pnpm test:e2e` değişmez. İlk kurulumda `pnpm exec playwright install webkit` (ücretsiz tarayıcı indirmesi, pakete bir şey eklemez). Koşmak için `E2E_WEBKIT=1 pnpm exec playwright test --project=webkit-iphone tests/e2e/webkit-iphone.spec.ts` (`E2E_WEBKIT=1` WebKit projesine yalnız `webkit-*.spec.ts` dosyalarını verir: `--project` verilmese bile bütün testler WebKit'e kaymaz, Chromium da koşar; desen yola değil dosya adına bağlıdır (`tests/e2e/webkit-specs.ts`, birim testi `src/test/e2e-webkit-specs.test.ts`), yani çalışma kopyasının yolunda `webkit-` geçmesi sorun değildir; `playwright test` hiç test bulamazsa hata verir (çıkış 1), `--pass-with-no-tests` kullanma; tek ağır iş kuralıyla varsayılan tek işçi; bilinçli paralel koşu `E2E_WORKERS=2` ile seçilir. Her işçi ayrı geçici seed veritabanı ve uygulama sunucusu kullanır; koşu bitince kendi veritabanları silinir, kesilmiş koşu artıkları sonraki koşuda yalnız etkin olmayan koşuların kilidi alınarak temizlenir; koşucu `kill -9` ile kesildiyse önce portu tutan yetim `next dev` sunucusunu kapat, yoksa sonraki koşu "is already used" ile hemen düşer ve bu temizlik hiç çalışmaz). `webkit-iphone.spec.ts` yalnız bu projede çalışır: çekirdek ekranları açık + koyu 390 px'te gezer ve yatay taşmayı, 16 px altı giriş alanını (iOS odakta yakınlaştırır), alt gezinme ile yapışkan çubuk çakışmasını, tarih/saat girişlerinin yerel türünü/boyunu, modal kaydırma kilidini, logo/kep SVG'sini ve odak halkasını ölçer; kapı/yetki/bulunamadı ekranını ölçerse başarısız olur (sahte yeşil olmasın). `WEBKIT_OUT=<klasör>` verilirse görüntü ve ölçüm JSON'u oraya yazılır; mevcut spec'leri tek tek WebKit'te koşmak için kasıtlı kapı `E2E_WEBKIT=all` (`E2E_WEBKIT=all pnpm exec playwright test --project=webkit-iphone tests/e2e/<dosya>`); Safari'de anlamsız olan spec'ler (`skip-link.spec.ts`: Safari varsayılanında Tab bağlantıyı odaklamaz) WebKit'te gerekçeyle atlanır. **Emülatör yapamaz, gerçek iPhone gerekir:** çentik/güvenli alan değerleri (`env()` = 0; yalnız `viewport-fit=cover` ve CSS'te `env(safe-area-inset-*)` kullanımı denetlenir), ekran klavyesinin açılması, iOS tarih çarkı, örtüye dokunup sürükleyince sayfanın kaymaması (emülatörde yalnız kilit mekanizması ölçülür). **Kaydırma çubuğu boşluğu:** WebKit'te yer kaplayan gerçek çubuk her kipte 0 px ölçülür; `scroll-lock-layout.spec.ts` bu yüzden kilidin `scrollbar > 0` dalını (gövde sağ boşluğu, `--scroll-lock-gutter`, `data-scroll-lock-gutter`) yalnız Chromium'da sınar, WebKit'te yalnız aç/kapa ve temizlik ölçülür; boşluk her koşuda kilitten önce ölçülür, 15 px varsayılmaz.

### Yük altında altyapı kaynaklı düşmeler (P2-14)

Birleştirme kapısında yük altında iki kez `[vitest-pool-runner]: Timeout waiting for worker to respond` ile kodla ilgisiz 3–8 test düştü. Vitest'in işçi
başlatma/durdurma sınırı (60 sn) kütüphane içinde **sabittir**, yapılandırmayla büyütülemez (`fsModuleCache` zaten varsayılan olarak açıktır). Bu yüzden iki önlem var:
(1) **`pnpm test:gate`**: `pnpm test` ile aynı kapsam; yalnız işçi zaman aşımı mesajı taşıyan dosyaları **bir kez** yeniden koşar (`scripts/test-gate.mjs`; assert, derleme,
bilinmeyen ya da karışık hata asla yeniden denenmez, kırmızı kalır). Birleştirme betiği tam test için bunu çağırır. Dosya "geçti" sayılıp işçi yine de başlatılamadıysa Vitest bunu JSON raporuna yazmaz, yalnız çıktıda "Unhandled Error: Failed to start forks worker for test files …" verip 1 ile çıkar: `test:gate` çıktıyı yakalayıp ayrıştırır ve yakalanmamış hataların **hepsi** işçi başlatma/zaman aşımı kalıbındaysa ve her birinden dosya yolu çıkıyorsa yalnız o dosyaları bir kez yeniden koşar (kalıba uymayan tek bir hata, dosyası çıkarılamayan hata ya da sayıyla tutmayan bölüm kırmızıdır). `main()`in çıkış kodu mantığı (yeniden koşunun sonucunu döndürmesi, gerçek hatayı yeniden denememesi) sahte `pnpm` ile gerçek giriş noktasını koşan uçtan uca testle korunur (`scripts/test-gate.test.mjs`; testin kendini yeniden koşturmaması için iç anahtar `TEST_GATE_NESTED=1` betik testlerini atlar). (2) Alt süreç başlatan bekçi testleri (`node --import tsx`,
react-server koşulu) `src/test/subprocess.ts` süreleriyle yazılır: test 30 sn, alt süreç 25 sn, `beforeAll(warmUpSubprocess)` ile tek seferlik ısınma (birim varsayılanı 5 sn yük altında
yetmiyordu). Yeni bir alt süreç testi aynı yardımcıyı kullanır.

### Tarayıcı testinde formun hazır olması

SSR alanının görünmesi ya da `networkidle`, React olaylarının bağlandığını kanıtlamaz: erken doldurulan değer hidratasyonda sunucu değeriyle ezilebilir.
Doldurmadan önce `tests/e2e/hydration.ts` içindeki `waitForFormReady` yardımcısına o formun düğmesini/alanını ver. Yardımcı en yakın **o bileşene ait** `useHydrated()` işaretini bekler;
başka bir sayfa kabuğunun işareti yeterli değildir. Yerel HTML GET formu ya da aynı bileşenin durum değiştiren etkileşimiyle açılan pencere ayrıca değerlendirilir.
`hydration.spec.ts`, JavaScript istekleri tutulurken SSR'nin hazır sayılmadığını ve bırakılınca gerçek alan doğrulamasının çalıştığını ölçer; sabit bekleme ve süre artırımı kullanılmaz.

### Bileşen testinde bayat düğüm (kart 379)

Düğmeyi bir kez sorgulayıp "etkinleşmesini" beklemek yük altında rastgele düşer. `Button` sebep yazan devre dışı hâlde düğmeyi `<span>` içine sarar, etkinleşince
sarmalayıcıyı bırakır; React düğmeyi yeni bir düğümle değiştirir. Devre dışıyken yakalanan düğüm DOM'dan çıkar ve sonsuza dek devre dışı kalır; sorgu geçişin ortasına
denk gelirse `expect(düğüm).toBeEnabled()` 1 sn sonra düşer (`alumni-story/admin.test.tsx`: yük altında 80 koşuda 2 kırmızı, düzeltmeden sonra 0/80). Kural: yük altında
değişebilen durumu (devre dışı ↔ etkin, yükleniyor ↔ hazır) beklerken öğeyi **her yoklamada yeniden sorgula** (`waitFor(() => expect(screen.getByRole(...)).toBeEnabled())`),
tıklamayı da taze düğüme yap. Anlık `expect(...)` yalnız aynı React işlemiyle yazılan eşzamanlı durumu sınarken kullanılır. `useAction` hata yolunda hata ve `busy` aynı commit içinde güncellenir; bekleme burada savunmacıdır.

**Geçiş (`useTransition`) sürerken (kart 502).** Hata ya da başarı iletisi görününce geçişin bittiği varsayılmaz: iletiyi yazan tur ile `isPending`'i kapatan tur ayrı render
olabilir; o aralıkta düğme başka adla ("Kaydediliyor…") ya da anahtar/yonga pasiftir ve eşzamanlı sorgu bulamaz, tıklama yutulur. İletiden sonra etkileşimden ya da eski
adı aramaktan önce etkinleşmeyi `waitFor` içinde bekle. Tarama yöntemi: `useTransition`'ı bitişini 20–250 ms geciktiren geçici bir `react` taklidiyle (`vi.mock('react')`,
yalnız `unit` projesi) bütün bileşen testlerini koş; eşzamanlı arayan test deterministik kırmızı olur (kart 502'de yedi test, 20/60/250 ms'de aynı yedisi; #217 ve #235 aynı
sınıftı). Odak kurtarma gibi gerçek zaman pencereleri 250 ms'de yapıntı kırmızı verebilir; sonucu bağımsız gecikmeli eylemle de doğrula. Aynı bekleme ve yeniden sorgulama kuralı `useAction.busy`, elle yönetilen `pending` ve eylem sonucunu bekleyen sınamalar için de geçerlidir.

### Performans (P2-14)

`pnpm test:perf` (yalnız yerel; `pnpm test` ve CI'da koşmaz) iki hacimde liste/arama yanıt sürelerini ve kritik planları ölçer: **10× deneme verisi**
(120 deneyim, 60 ilan, 30 şirket; hedef p95 < 300 ms) ve **stres** (3.000 deneyim, 1.500 ilan, 100 şirket, 600 kullanıcı, 200 aday; gerileme sınırı p95 < 1 sn).
Ölçüm, üretimde autovacuum'un yaptığı gibi veri yüklendikten sonra `ANALYZE` çalıştırır; `PERF_OUT=<dosya>` ayrıntılı JSON ve `EXPLAIN` çıktısı yazar.
Plan testi indeks **kullanılabilirliğini** (`enable_seqscan = off`) denetler; küçük tabloda sıralı tarama geçerli bir plan seçimidir.
Mutlak süre eşiği makine yüklüyken anlamsızdır (`alumni-directory.perf` p95 < 300 ms eşiği yüklüyken 8 koşunun 5'inde kırmızıydı); o test bunun yerine sorgu sayısını (N+1), aynı döngüde ölçülen başvuru sorgusuna medyan oranını (kaba sınır) ve seçici şirket/unvan sorgularında `SET LOCAL enable_seqscan = off` ile planda beklenen GIN indekslerinin bulunmasını (indeks kaybının deterministik bekçisi) denetler, mutlak p95'i yalnız bilgi olarak yazar. Aynı sebeple tek `it` içine yüzlerce veritabanı turu sığdırma: `monthly-digest.db.test.ts` tek testte 222 tur yapıyordu ve yüklü kapıda 15 sn payını aştı, şimdi bağımsız testler (özet bölümün bütün deneyimlerini saydığı için her test kendi kurumunu kurar).

Son ölçüm (yerel, p50/p95 ms): 10× hacimde en yavaş yüzey 52 ms (ilan arama), hepsi bütçe içinde. Stres hacminde: ilan listesi 123/178, ilan arama (metin) 306/361,
deneyim arama (metin) 212/281, mülakat tüyoları (tüm şirketler) 431/494, aday arama 36/48, diğerleri < 80. **Bu turda düzeltilenler:** ilan görünürlük koşulu ilişkili
`EXISTS`/skaler alt sorgudan küme üyeliğine alındı (ilan listesi 1,2 sn → 0,18 sn, davranış aynı); `Experience(companyId, status)` indeksi eklendi (şirket sayfası/mülakat
tüyoları/başvuru takvimi sıralı taramadan çıktı). **Bilinen sınırlar (pilot ölçeğinin üstünde):** mülakat tüyoları güvenli gruplardan sonra arayüzde sayfalıdır; hesap hâlâ O(n),
gerekirse önbellek/özet tablosu sonraki fazda değerlendirilir. Metin aramasında sıralama her eşleşen satırda `ts_rank_cd` + `word_similarity` hesaplar.

Firma deneyim görünümünde kimlik denetimi sayfalamadan önce üniversitedeki yayınları tarar (O(n)); mentor sıralaması da kapsamlı adayları sorgu anında hesaplar. Pilot üstü hacimde güvenli önbellek ve sayfalama ayrıca ölçülmelidir.

Kart 205 sonrası yerel tekrar ölçümünde mülakat tüyoları 10× hacimde 18/25 ms, stres hacminde 377/391 ms (p50/p95); güvenli sonuçların sayfalanması hesap karmaşıklığını değiştirmez.

TD-022 ölçümü: 30 ısınmış tekrar ve `EXPLAIN (ANALYZE, BUFFERS)` ile 10× ve stres yeniden ölçülür; üç hedef (ilan/deneyim metin araması ve tüm şirketlerin mülakat tüyoları) için stres p95 < 300 ms beklenir. Şirket süzgeçli mülakat tüyolarında kapsam indeksi kullanılabilir; tüm şirketlerde planlayıcı farklı indeks seçebilir. Kimlik ve k-anonim denetimleri sayfalamadan önce çalışır.

## Komutlar

```bash
pnpm install --frozen-lockfile
pnpm db:generate                 # Prisma istemcisini üretir (temiz checkout'ta typecheck'ten önce)
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test                        # birim + veritabanlı testler (DATABASE_URL_TEST ister)
pnpm test:unit                   # yalnız birim testleri (veritabanı gerekmez)
pnpm test:local                  # yerel ortam/port kuralları (veritabanı gerekmez)
pnpm messages:check
pnpm prisma validate
pnpm build
pnpm test:e2e
pnpm evidence <yol> --as <rol>
pnpm db:migrate | db:deploy | db:seed | db:reset   # Prisma; ayrıntı "Yerel geliştirme"
```

### Ekip araçları

`sh scripts/session-start.sh` uzakları günceller; dalın `origin/main` karşısındaki durumunu,
worktree'leri ve açık PR'ları gösterir. BAYAT veya PULL DÜŞTÜ uyarısında sıfırdan farklı çıkar;
çalışma dosyalarına dokunmaz. Kartın tabanını ayrıca güncel `origin/main` ile karşılaştır.

`pnpm test:e2e` Chromium ile worktree `APP_URL` portunda ayrı bir geliştirme sunucusu açar;
portta sunucu varsa onu kullanmak yerine durur. `.env.local` veya süreçte `APP_URL` gerekir. İlk kurulumda
`pnpm exec playwright install chromium` gerekir. `pnpm evidence /`
çalışan sunucudan 390×844 ve 1440×900 tam sayfa görüntüleri ile konsol hata/uyarı raporu üretir.
`--width 360`, `--width 390` veya `--width 1440` yalnız seçilen genişliği çeker; 360 görünümü 360×780'dir.
`--theme dark` veya `--theme light` renk temasını seçer.
`APP_URL` adresi `--url` yerine kullanılabilir; `--out` çıktı kökünü değiştirir. Varsayılan çıktı,
ana repo yanındaki `pm-handoff/kanit/<tarih>/` altında her çalışmaya ayrı bir klasördür. Rapor
konsol içeriği barındırabilir; yalnız sahte veriyle kullanılır. `--as student`, `seniorMentor`,
`alumniMentor`, `academic`, `departmentAdmin` veya `systemAdmin` seed test hesabıyla oturum açar;
yalnız yerel/test ortamında ve yerel sunucuda çalışır. Oturum tarayıcı belleğinde kalır. Öğrenci
girişinin uçtan uca testi için yerel Mailpit (SMTP 1025, HTTP 8025) ve seed verileri gerekir.

### Sahte kırmızı: üretilmiş Prisma istemcisi

Prisma 7 istemcisi `output` yoluna üretilir ve depoda durmaz. Temiz checkout'ta ya da şema
değişikliğinden sonra üretilmemişse typecheck kodla ilgisiz hatalar verir (bilinmeyen model
alanları, bulunamayan modül). **Kural:** kapı beklenmedik bir yerde kırmızıysa kovalamadan önce
`pnpm prisma generate` ve kök `pnpm typecheck`; hata hâlâ duruyorsa gerçektir.

## Bağımlılık ve config

- Önce mevcut kütüphaneyle çözmeyi dene. Yeni bağımlılık bakım, güvenlik, lisans ve boyut
  gerekçesiyle ve onayla eklenir.
- Yeni env: `.env.example` + `src/lib/env.ts` doğrulaması + aşağıdaki “Env grupları”.
- Sır için varsayılan gerçek değer, log veya `NEXT_PUBLIC_*` kullanılmaz.

## Yerel ortam

**Şimdilik canlı ortam yoktur** (kullanıcı kararı, `docs/decisions.md`). Bütün geliştirme,
test, ekran doğrulaması ve hocaya gösterim yerelde, sahte örnek veriyle yapılır. Canlıya alım Faz 1'in
son adımıdır (P1-18).

### Ortamlar

| Ortam | `APP_ENV` | Kaynak | Veri | E-posta |
|---|---|---|---|---|
| Yerel | `local` | çalışma kopyası | seed (sahte) | Mailpit |
| CI | `test` | GitHub Actions | test verisi | sahte adaptör |
| Canlı | `prod` | P1-18, sunucu kararıyla (K-02) | gerçek | gerçek SMTP (K-05) |

### Yerel geliştirme

Önkoşullar: `.nvmrc` ile eşleşen Node.js, `package.json` içindeki pnpm sürümü ve çalışan Docker.
Komutları klonun kök dizininde sırayla çalıştır.
Makinede aynı anda yalnız bir ağır iş çalıştırılır. Ekip provalarında Git dışı
`pm-handoff/araclar/agir-is.sh` sırayı yönetir; temiz klonun kurulum komutları aşağıdadır.
Vitest en çok iki, Playwright bir işçi (`--workers=1`) kullanır; Playwright yalnız ilgili senaryolarda koşulur.
Watch modu kullanma; iş bitince açtığın geliştirme sunucusunu, worker ve tarayıcı süreçlerini kapat.

```bash
pnpm install --frozen-lockfile
docker compose up -d             # PostgreSQL + Mailpit (yalnız 127.0.0.1)
sh scripts/worktree-env.sh       # bu worktree'ye veritabanı + port + .env.local
pnpm db:generate                 # Prisma istemcisi (temiz checkout)
pnpm db:deploy && pnpm db:seed   # şema + deterministik sahte veri
pnpm dev:all                     # web + worker
```

`worktree-env.sh`, `.env.example` kopyasındaki uygulama adresini ve iki veritabanı adını
bu çalışma kopyasına göre ayarlayıp `.env.local` dosyasını oluşturur; mevcut dosyayı ve veritabanlarını korur.
Adı worktree'den üretir; `w1-`, `w2-`, `r1-`, `r2-`, `pm-` öneklerinin port dilimleri
sırasıyla 3100, 3200, 3300, 3400, 3900'den başlar (100 port). Ana kopya 3000 kullanır.
Adın sabit özetinden sapma seçer; dolu/diğer worktree'ye ayrılmış portta sıradakini dener.
Eşzamanlı hazırlamalar yerel kilitle sıralanır; 60 saniyeden eski (ölmüş koşudan kalan) kilit
kendiliğinden kaldırılır. Klasör adı başka worktree'nin veritabanı adına dönüşüyorsa (ör. `r1-a b`
ve `r1-a_b`) betik durur; worktree'yi farklı adla aç. Mevcut dosya yanlış veritabanına/rol portuna
bakıyorsa değiştirmeden durur; ayarı elle incele. Veritabanlarını yalnız paylaşılan
`mezunportal` Compose projesinde oluşturur; konteyner zaten çalışıyor olmalıdır.

`pnpm dev`, `dev:all`, `dev:lan` portu `.env.local` içindeki `APP_URL`'den okur ve Next.js'e
`--port` ile verir; Next.js aksi halde `.env.local` içindeki portu seçmez. `dev:all` web ile
ayrı Node worker sürecini başlatır. Worker `email.send` kuyruğunu ve kalıcı başarısızlık kuyruğunu işler; sağlık satırı da üretir. Ctrl+C veya süreçlerden birinin çıkışı ikisini de kapatır. Worker kapanışı 20 sn ile sınırlıdır: temiz kapanışta çıkış 0; hata ya da süre aşımında sabit satır ve çıkış 1 (süreç yetim kalmaz); ilk sinyalden 1 sn sonra gelen ikinci sinyal hemen çıkar.
Normal geliştirme yalnız `127.0.0.1`'e açılır; LAN modu aşağıdadır.
Tarayıcıda `.env.local` içindeki `APP_URL` adresini kullan. Yalnız 127.0.0.1 ile prova yapacaksan
bu adresin ana makinesini de `127.0.0.1` olarak ayarla; portu koru.

- **PostgreSQL kimliği** (`mezun` / `mezun`) yalnız `127.0.0.1`'e bağlı yerel konteynere aittir;
  sır değildir ve canlıya taşınmaz. Veritabanı adresi biçimi:
  `postgresql://mezun:mezun@127.0.0.1:5432/<veritabanı>`.
- **Migration:** geliştirmede `pnpm db:migrate` (yeni migration üretir/uygular), yeni ya da boş
  veritabanında `pnpm db:deploy`. Şema yalnız bu komutlarla değişir.
- **`pnpm db:reset` Prisma 7 koruması:** komut veritabanını siler; Prisma bunu bir yapay zekâ
  ajanından çalıştırıldığında **kullanıcının açık onayı olmadan reddeder**. Ajanlar yeni worktree'de
  `db:reset` yerine `db:deploy` + `db:seed` kullanır; sıfırlama gerekiyorsa kullanıcıya gider.
  Prisma 7'de `migrate reset` seed'i kendiliğinden çalıştırmaz: sıfırlamadan sonra `pnpm db:seed`.
- Paylaşılan konteynerleri başka roller çalışırken durdurma; yalnız kendi geliştirme
  sunucunu kapat. Kullanıcı bütün işleri bitirdiğinde `docker compose stop` kullanabilir;
  veritabanı hacmi (`postgres-data`) silinmez.

- **Worktree başına veritabanı ve port:** her worktree kendi `mezun_<slug>` (ve test için
  `mezun_<slug>_test`) veritabanını ve sabit bir port dilimini kullanır; hepsi aynı PostgreSQL
  konteynerinde. Ayrıntı yukarıda “Yerel paralel çalışma”.
- **Mailpit:** `http://localhost:8025`; giriş bağlantıları ve bütün bildirimler buraya düşer.
- **Dosyalar:** Git dışı `.data/files/`.
- **Seed:** kurumlar ve rol başına altı test kullanıcısı hazırdır (öğrenci, öğrenci mentor, mezun mentor,
  akademisyen, bölüm yöneticisi, sistem yöneticisi: doğrulanmış üyelik, mentor profili, yönetici yetkisi).
  Modül sırası ve deterministik kimlik/zaman üreticisi `prisma/seed-framework.ts`'tedir. E-postalar
  `@test.mezunportal.local` (gerçek alan adı değil); parola üretilmez. Yerel test girişi hazırdır;
  hesap bilgileri Git dışı `korunan/test-hesaplari.md`'de tutulur. Sonraki özellikler
  kendi örnek verisini modül sırasına ekler.
- **Giriş ve e-posta:** e-posta bağlantıları `getAuthEmailPort()` üzerinden işlemli giden kutusuna
  (`enqueueEmail`) yazılır; teslim için `pnpm dev:all` çalışmalıdır. Telefon ve
  yerel denemede **test girişi** (`signInAsTestPersona`, yalnız `local`/`test`) seed kullanıcısı olarak
  e-posta olmadan oturum açar. Giriş akışı Mailpit'ten (`http://localhost:8025`) denenir.
- `.env.example`, CV ve takvim için `fake` sağlayıcıyı seçer; bu yerel kurulumda gerçek dış servis
  anahtarı gerekmez. Sağlayıcıyı boş bırakmak o hattı kapatır; aşağıdaki env grupları davranışı açıklar.
  Google Takvim'i gerçek hesapla bağlamak için ilgili anahtarları ayrıca yapılandır; LinkedIn girişi kapalı kalır (anahtar verilmez).

### Env grupları

Kanonik liste `.env.example` ve `src/lib/env.ts`'tir; burada çoğaltılmaz. Gruplar: uygulama
(`APP_ENV`, `APP_URL`, `GIT_SHA`; geliştirme portu `APP_URL` üzerinden dev betiğince seçilir), veritabanı
(`DATABASE_URL`; yalnız testler için `DATABASE_URL_TEST`, adı `_test` ile biter),
kimlik (Better Auth sırrı, LinkedIn), e-posta, LLM, Google Takvim, depolama, iş kuyruğu. Sırlar yalnız
`.env.local` ve `korunan/`'dadır. Eksik ya da geçersiz değişken `EnvValidationError` fırlatır; mesaj
yalnız değişken adını taşır.

**Kimlik doğrulama ve e-posta grubu** (`getAuthEnv()`, ayrı şema: yalnız giriş/e-posta kodu okur, `/api/health`
ve diğer sayfalar bağlı değildir): `BETTER_AUTH_SECRET` (≥ 32 karakter; `.env.example`'daki genel `dev-only…` değeri
yalnız `local`/`test`'te kabul edilir, `prod`'da env doğrulamasını düşürür), `SMTP_HOST`/`SMTP_PORT`/`SMTP_SECURE`
(yerelde Mailpit 127.0.0.1:1025), `SMTP_USER`+`SMTP_PASSWORD` (ikisi birlikte; Mailpit için boş), `EMAIL_FROM`,
ve İSTEĞE BAĞLI `LINKEDIN_CLIENT_ID`+`LINKEDIN_CLIENT_SECRET` (ikisi de yoksa LinkedIn kapalıdır).
**Dosya depolama grubu** (`getStorageEnv()`, varsayılanlı; `.env.local`'a eklenmesi gerekmez): `STORAGE_DRIVER`
(`local`) ve `STORAGE_LOCAL_PATH` (varsayılan `.data/files`, Git dışı, çalışma dizinine göre yani worktree
başına). Sürücüler `src/server/external/storage/` (yerel, bellek/sahte); arayüz `put/get/delete`. Mevcut
`.env.local` dosyalarına eklenmesi gerekmez; yeni worktree'ler `.env.example`'dan alır.
**CV ayrıştırma / LLM grubu** (`getLlmEnv()`, varsayılanlı): `LLM_PROVIDER` boşsa CV ayrıştırma KAPALIDIR
(yükleme `CV_PROVIDER_NOT_CONFIGURED` ile reddedilir, ekran sebebi gösterir, elle giriş açık); `fake` deterministik
sahte adaptördür ve yalnız `local`/`test`'te kabul edilir (`prod`'da env doğrulamasını düşürür).
`openai-compatible` için `LLM_BASE_URL` ve `LLM_MODEL` gerekir; `LLM_API_KEY` yerel Ollama'da boş olabilir.
Canlıda HTTPS zorunludur (yalnız localhost/127.0.0.1 HTTP istisnası). Uzak sağlayıcı seçimi K-04'e bağlıdır.
`CV_PARSE_DAILY_LIMIT` (1–50, varsayılan 5) kullanıcı başına günlük sınırdır. Worker (`pnpm dev:all`)
`cv.parse` kuyruğunu yalnız sağlayıcı seçiliyken dinler. Ortam ayarı değişince web ve worker yeniden başlatılır. Yerel model için:

```bash
brew install ollama
ollama serve
ollama pull <model>
# .env.local: LLM_PROVIDER=openai-compatible, LLM_BASE_URL=http://127.0.0.1:11434/v1, LLM_MODEL=<model>, LLM_API_KEY=
```

Yerel model ilk yüklemede yavaş olabilir: tek çağrı 90 sn, iki çıktı denemesi ve PDF işlemi için kuyruk 240 sn.
İsteğe bağlı sentetik PDF ölçümü: `RUN_LLM_ACCURACY=1 LLM_PROVIDER=openai-compatible pnpm exec vitest run --project unit src/server/external/llm/real-accuracy.test.ts --maxWorkers=1` (diğer LLM değişkenleri yerel ortamda verilmiş olmalı).

**Takvim / Meet grubu** (`getCalendarEnv()`, varsayılanlı): `CALENDAR_PROVIDER` boşsa takvim KAPALIDIR (online randevu
yine onaylanır; mentor görüşme linkini elle ekler); `fake` deterministik sahte adaptördür ve yalnız `local`/`test`'te
kabul edilir (`prod`'da env doğrulamasını düşürür). `google` gerçek Google Takvim/Meet adaptörüdür ve `GOOGLE_CLIENT_ID` ile
`GOOGLE_CLIENT_SECRET` zorunludur (eksikse yalnız eksik anahtarın adıyla env düşer); anahtarlar `fake`/boşken gerekmez. Yenileme
jetonu env'de DEĞİL, veritabanında AES-256-GCM ile şifreli durur (anahtar `BETTER_AUTH_SECRET`'tan türer: sır değişirse bağlantı
yeniden kurulur). Adaptörler `src/server/external/calendar/`.

### Google Takvim / Meet'i bağlama (tek seferlik, kullanıcı + sistem yöneticisi)

1. **Hesap:** platform için ayrılmış bir Gmail (randevu davetleri bu hesabın takviminden gider). Faturalandırma gerekmez (Calendar API ücretsiz).
2. **Google Cloud:** yeni proje → *APIs & Services* → **Google Calendar API**'yi etkinleştir.
3. **OAuth izin ekranı:** *External*; uygulama adı, destek e-postası; kapsam olarak yalnız `.../auth/calendar.events`. **Publish app** ile "Yayında"
   yap: "Test" modunda yenileme jetonu 7 günde düşer. (Doğrulama istenmeyebilir; hassas kapsamda "doğrulanmamış uygulama" uyarısı görünürse
   *Gelişmiş → devam* ile ilerlenir, kullanıcı sayısı küçüktür.)
4. **Kimlik bilgileri:** *OAuth client ID* → *Web application*; **Authorized redirect URI** = `<APP_URL>/api/google/callback` (adres
   `/yonetim/google` sayfasında da yazar; yerelde `http://localhost:<port>/api/google/callback`).
5. **Sunucu ayarı:** `GOOGLE_CLIENT_ID` ve `GOOGLE_CLIENT_SECRET` değerlerini `korunan/google.env`'e (Git dışı) yaz ve ortam değişkeni olarak ver;
   `CALENDAR_PROVIDER=google`; uygulamayı yeniden başlat.
6. **Bağla:** sistem yöneticisi olarak `/yonetim/google` → **Google Takvim'i bağla** → platform Gmail'iyle izin ver. Başarıda sayfa "Bağlı"
   gösterir; işlem kaydına `INTEGRATION_CONNECT` düşer. Kesmek için aynı sayfada **Bağlantıyı kes** (jeton Google'da da iptal edilir).
7. **Kesinti ve yeniden deneme:** randevu onaylı kalır ve mentor bağlantıyı elle ekleyebilir.
   Yönetici bağladıktan sonra iki tarafın güncel aktarım rızası varsa, gelecekteki onaylı çevrimiçi
   randevulardan başarısız olmuş ve bağlantısız kalanlar sonraki süpürmede tekrar denenir.

**Puan motoru grubu** (`getPointsEnv()`, isteğe bağlı): `FOUNDING_MEMBER_UNTIL` (`YYYY-MM-DD`, İstanbul günü, o gün dahil)
kurucu üye etiketinin (K-10) pilot bitişidir; BOŞSA pilot açıktır ve etiket verilmeye devam eder. Bitişten sonra yayınlanan
deneyim etiket doğurmaz; verilmiş etiket değer değişince geri alınmaz.

### Telefon testi (faz sonu)

Her faz bitince kullanıcı telefondan test eder; faz içinde telefon testi yoktur.

1. Bilgisayar ve telefon aynı Wi-Fi'da.
2. `pnpm dev:lan` sunucuyu `0.0.0.0`'a açar ve telefonda açılacak IPv4 adreslerini yazar.
   Yalnız güvenilen ev/okul Wi-Fi'ında kullan; deneme bitince Ctrl+C ile kapat.
   Birden çok ağ adresi varsa Wi-Fi arayüzünün adresini seç. Terminaldeki adresi telefonda aç;
   güvenlik duvarı sorarsa yalnız bu yerel deneme için erişime izin ver. LAN modunda bağlantı
   kökü süreçte ilk ağ adresine ayarlanır; `.env.local` değiştirilmez.
3. P0-04'te hesap gerekmeden ana sayfa açılır (390/1440); test girişi P1-02'de gelir.
   O aşamadan sonra telefonda test girişiyle rol hesaplarına girilir (giriş bağlantısı yerel adrese
   bağlı olduğu için telefonda test girişi kullanılır).
4. “Ana ekrana ekle” ile uygulama gibi açılabilir.
5. Gerçek cihazda ayrıca doğrulanır (tarayıcı turunda ekran klavyesi denenemez): form ekranlarında (deneyim yaz,
   ilan ver; bildirim tercihleri sayfasında yazı alanı yok, klavye açılmaz) bir alana dokununca klavye açılırken alt gezinme gizlenmeli, eylem çubuğu formun
   sonunda kalmalı ve klavye kapanınca eski düzene dönmelidir (`KeyboardState`, `docs/decisions.md` tur 2).
6. Kontrol listesi faz kapanış paketindedir (`faz-kapanis` skill'i).

Hocaya gösterim de aynı yolla, bilgisayardan ya da telefondan, sahte veriyle yapılır.

#### Faz 2 deneme rehberi (kullanıcının test turu)

Hazırlık: `pnpm db:deploy && pnpm db:seed` (örnek şirketler, deneyimler, farklı durumlarda ilan/etkinlik ve yerel ödül dönemleri gelir; kaynak `prisma/seed-phase2.ts` ve `prisma/seed-awards.ts`). Göreli tarihler yeniden seed koşulduğunda tazelenir; aşağıdaki ödül dönemi istisnasına dikkat et. Bilgisayarda `pnpm dev:all` açıkken
`APP_URL` adresinde başlayabilirsin; e-posta teslimi için worker da çalışır. Fotoğraf/CV yüklerken `.env.local` içindeki `APP_URL` ile aynı adresi kullan; `localhost` ile `127.0.0.1` arasında geçiş yapma. Telefon için yukarıdaki
“Telefon testi” adımlarını izle. Her hesap için `/giris/test?persona=<hesap>` adresini aç ve **"Test hesabıyla giriş yap"** düğmesine bas
(rol seçici: `/giris/test`; hesaplar orada "Öğrenci", "Öğrenci mentor", "Mezun mentor", "Akademisyen", "Bölüm yöneticisi", "Sistem yöneticisi" adıyla durur). **Onaylarını tamamla:** onay ekranı açılmadıysa `/onay` adresine git; "Aydınlatma metnini okudum." ve "Kullanım şartlarını kabul ediyorum." kutularını işaretle, "Seçimlerimi kaydet"e bas (bu ekranda alt sekme çubuğu yoktur; kaydedince ana sayfaya, bir sayfadan yönlendirildiysen o sayfaya dönersin). Kaydedince ana sayfadan denemeye devam et. Telefonda alt çubuk öğrencide (öğrenci mentor dahil) **Ana sayfa · İlanlar · Mentor bul · Mesajlar · Daha fazla**, mezun ve akademisyende **Ana sayfa · İlanlar · Randevular · Mesajlar · Daha fazla**. Deneyimler, Havuz, Mezunlar, Etkinlikler ve Ders rehberi **Daha fazla** içinde (öğrencide Randevular, mezun ve akademisyende Mentorlar da oradadır); **Profilim** gerçek profilini (`/profil`), **Hesap ayarları** ayarlarını (`/hesap`) açar. Bildirimler üstteki zildedir. Bilgisayarda aynı sayfaları soldaki menüden aç; yöneticiysen Yönetim grubu da görünür.
Hesaplar: `student` Deniz (öğrenci), `seniorMentor` Elif, `alumniMentor` Mert (mezun), `academic` Selin,
`departmentAdmin` Kerem (bölüm yöneticisi), `systemAdmin`. E-postalar Mailpit'te (`http://localhost:8025`). Bulgularını aşağıdaki küçük tabloya ya da pm-handoff'taki
`BULGU-LISTESI-SABLONU-FAZ2.md` dosyasına yaz.

| Akış | Hesap → adım |
|---|---|
| İlk giriş (gerçek e-posta bağlantısı) | Çıkış yapmış tarayıcıda `/` → "İÜ e-postanla başla" → okul adresi (örn. `deniz.deneme@ogr.iu.edu.tr`) → "Giriş bağlantısı gönder"; "E-postanı kontrol et" ekranı yazdığın adresi, "10 dakika geçerlidir ve yalnız bir kez kullanılabilir" notunu ve "Farklı adres gir" düğmesini gösterir; Mailpit'teki e-postada "Giriş yap" → onay ekranı (alt çubuk yok) → "Seçimlerimi kaydet" → ana sayfa → "Doğrulamaya git" → bölüm + giriş yılı → "Doğrulamayı tamamla" → "Başlangıç adımlarına geç" → "Neler ilgini çekiyor?" başlığının hemen altındaki (ilgi alanı listesinin üstündeki) "Adın doğru mu?" kartında e-postadan türeyen adı düzelt → "Kaydet" ("Hesap ayarları → Ad soyad"dan da değişir). Mezun: kişisel adres → aynı akış, ana sayfada "Doğrulamaya git" → "Mezun belgeni yükle" → bölüm + mezuniyet yılı + PDF → "Belgeyi gönder" → "Belgen incelemeye gönderildi." → "Doğrulama durumunu gör" → "Belgen inceleniyor" → `departmentAdmin`/`systemAdmin`: `/yonetim/belge-kuyrugu` → "Onayla" → e-posta (konu "Mezun belgen incelendi", düğme "Başlangıç adımlarına geç"). Bağlantı başka tarayıcıda açılırsa isteyen sekme bekler (yardım cümlesi yazar); aynı bağlantı ikinci kez açılırsa "Giriş bağlantısı geçersiz ya da süresi dolmuş." |
| Ana sayfa ve tanıtım | Çıkış yapmış tarayıcıda `/` (açık/koyu, kendiliğinden değişen dönen satır; durdur/devam et düğmesi yok; bilgisayarda fare başlık bölgesinin üzerindeyken veya odak bu bölgenin içindeyken bekler, telefonda dokunmak satırı durdurmaz); giriş yapınca ana sayfa (adınla karşılama, profil tamamlama durumu ve kısayollar) |
| İlan sekmeleri ve paylaşma | `student` (1. sınıf): İlanlar → "Kişisel ilanlar" / "Dışarıdan ilanlar"; paylaşma düğmesi yok, sınıf gerekçesi var. `seniorMentor` (4. sınıf) ve `alumniMentor`: "İlan paylaş" / İlanlarım → "İlan ver" → "Kendi ilanım (girişim, ekip, staj, iş)" ya da "Başka bir sitede gördüğüm ilan" → üç adımı doldur → "İncelemeye gönder". Dış ilan için gerçek bir `https://` kaynak adresi; kişisel ekip ilanında kurum zorunlu değil. `departmentAdmin`: ilan yönetiminde "Yayımla" → "Onayla"; ilan seçilen sekmede görünmeli. Kişisel ilanın yazar adı iletişim talebi onayına kadar gizli, dış ilanda kaynak alan adı görünür. |
| İlan eşleşme bildirimi | `student`: **Profilim → Başlangıç adımlarına git** ("Neler ilgini çekiyor?"; daha önce bitirdiysen düzenleme akışı açılır) → "Veri analitiği" ve "Yazılım geliştirme"yi işaretle → "Devam et"; ilan yayınlanınca ana sayfada "Sana uygun ilanlar"da görünür. E-posta hemen gelmez, günde en çok bir özet gider (Mailpit); kapatmak için `/hesap/bildirimler` → "İlan eşleşmeleri" |
| İletişim talebi (ilandan) | `student`: "İletişim iste" düğmesi olan ilanda (örnek: "İş Analizi Stajyeri") "İletişim iste"ye bas, açılan sayfada "Talep gönder" → `alumniMentor`: `/hesap/iletisim` → "Gelen" → "Onayla"; öğrencinin "Gönderilen" listesinde onaydan önce yazar adı yok |
| İlan şikâyeti | `student`: bir ilan sayfasında "Bu ilanı şikâyet et" → neden seç → "Şikâyeti gönder" ("Şikâyetin alındı. Teşekkürler."); `systemAdmin`: `/yonetim/sikayetler` → "İlan şikâyetleri" → "İlanı kaldır" → gerekçe (en az 3 karakter) → "Onayla"; ilan listeden kalkar |
| Öğrenci mentor | `seniorMentor`: Hesap ayarları → mentorluk ayarlarında en az bir müsait saat ekle; `student` ile "Mentor bul"da görünmeli. "Mentorluğu bırak" → dizinden kalkmalı; "Mentorluğa dön" → saatleri korunarak dönmeli. 1–2. sınıf hesabı yalnız randevu alır. Öğrenci mentorun gerçekleşmiş görüşme puanı mezun/akademisyen görüşmesinin yarısıdır; mevcut randevuları bırakınca iptal olmaz. |
| Görüşme geri bildirimi | Görüşme tamamlandıktan sonra `student` ve mentor kendi hesabından Randevular → "Görüşmeni değerlendir": gerçekleşme yanıtı, üç soru ve 0,5 adımlı puan → "Yanıtı gönder". Tekil yanıtlar diğer katılımcıya açılmamalı; bölüm yöneticisi görüşme geri bildirimleri ekranında kendi kapsamını inceleyebilir. |
| Günlük hayat deneyimi | `student`: Deneyimlerim → yeni deneyim → "Günlük hayat" → "Öğrendiklerim"i doldur → "Moderasyona gönder"; staja özgü alanlar zorunlu olmamalı. Boş günlük kotayla üç gönderim yapılabilir, dördüncü sınır hatası vermeli; gün İstanbul takvimine göre yenilenir. Yönetici onayından sonra Deneyimler'de görünmeli; detaydan deneyim şikâyeti de denenebilir. |
| Havuz | `student`: Daha fazla → Havuz → "Soru sor" → "Soruyu gönder"; adın/rolün/bölümün görünür. Normal soru 15 dakika sonra yayımlanır; incelemeye düşerse yönetici kararını bekler. `alumniMentor`: soruya "Cevabı gönder"; başka hesapla "Ben de merak ediyorum" / "Faydalı buldum"; soruyu soran "En iyi cevap seç" ve seçimi kaldırmayı dener. Eski SSS içeriklerinde "Arşiv" görünür, yazar adı görünmez. |
| Firma başvurusu ve sınırlar | Çıkış yap → Giriş → "Firma olarak başvur" → yerel denemeye ait kurumsal biçimde yeni adres (örn. `firma-deneme@example.org`, üniversite/kişisel posta sağlayıcısı değil) → Mailpit'teki giriş bağlantısı → zorunlu onaylar → firma adı, görev, bölüm → "Başvuruyu gönder". Başvuru beklerken firma içeriği açılmamalı. `departmentAdmin`: Firma başvuruları → gerekçe yaz → "Onayla"; firma hesabına dön → firma ana sayfası, Mentorlar, Deneyimler, Havuz. Deneyim yazarları görünmemeli; üye yazma sayfaları, Havuz soru formu ve Mesajlar firmaya açılmamalı. |
| Firma aday rızası ve iletişim | `student`: Hesap ayarları → "İş arayanlara görün" açıkken "Firmalar da aday kartımı görebilsin" için ayrı rıza ver ve kaydet. Onaylı firma: Adaylar'da anonim kartı gör → "İletişim iste"; öğrenci gelen talepte temsilci yerine firma adını görmeli, onaydan önce kimlik açılmamalı. Yeni bekleyen taleple rızayı geri almayı dene: kart firma aramasından kalkmalı, bekleyen firma talebi kapanmalı. |
| Mesaj isteği ve engel | `student` (Deniz): "Mentor bul"da `seniorMentor` (Elif) için "Mesaj gönder" → en çok 500 karakterlik "İsteği gönder". Seed bu ikiliye randevu eklemez; bu turu aralarında randevu veya sohbet oluşturmadan önce yap. `seniorMentor`: alt çubukta "Mesajlar" → "Kabul et" ya da yanıtla; ardından iki yönde yazış. "Kişiyi engelle" → "Engelle": iki yönde yeni mesaj durmalı; Mesaj ayarları → "Engeli kaldır". Mesaj isteği alma tercihini kapatınca randevusu veya sohbeti olmayan başka üyede yeni istek girişi kaybolmalı. |
| Mentorluk yolu (telefon) | `student`: ana sayfa → "Bir mentorla konuş" → `Mert Yıldız` satırında "Randevu iste" → saat seç → "İsteği gönder" → "Talebin gönderildi". Ana sayfada "Mert Yıldız ile talebin yanıt bekliyor" görünür. Sonra "Mentor bul" → `Elif Kaya` kartında "Randevu iste" → saat seç (Mert isteğinle çakışan saatler listede çıkmaz) → "İsteği gönder". `alumniMentor`: ana sayfa "Yanıtını bekleyen 1 istek" → "Yanıtla" → "Onayla" → "İşlem kaydedildi." `seniorMentor`: ana sayfa "Yanıtını bekleyen 1 istek" → "Yanıtla" → "Onayla". `student`: ana sayfada "Sıradaki randevun" → "Randevuyu aç"; zilde onay bildirimi. |
| Randevulu ikiliyle mesaj | `student` (Deniz) → `alumniMentor` (Mert) → "Mesaj gönder": seed bu ikiliyi tamamlanmış görüşmeyle kurar; istek/kabul adımı olmadan doğrudan "Gönder" görünmeli. |
| Mesaj silme ve şikâyet | Alıcı: karşı tarafın bir mesajında "Şikâyet et" → neden → "Şikâyeti gönder"; gönderen ardından aynı mesajı silsin. Sohbette içerik kalkmalı; `systemAdmin`: şikâyet yönetiminde yalnız şikâyet edilen mesajın kopyası görünmeli, sohbetin kalanı görünmemeli. Gerekçeyle "Mesajı kaldır" ya da "Şikâyeti reddet" kararı kopyayı temizler. Şikâyetten önce silinmiş başka mesajda şikâyet girişi olmamalı. |
| Bildirim kutusu | `student`: üst çubuktaki zil ("Bildirimler, N okunmamış") → `/bildirimler`: gün başlıklı gruplu liste; bir bildirime dokunmak onu okundu yapar; "Hepsini okundu yap"; kutu boşken "Henüz bildirimin yok" |
| Ters arama | `student`: `/hesap/staj-ariyorum` ("İş arayanlara görün") → anahtarı aç → açılan rıza kutusunu işaretle → "Kaydet"; "Mezunlar seni böyle görür" önizlemesinde ad yok; `alumniMentor`: `/adaylar` → "İşe alım yapıyorum"u aç → "Aday ara" → kartta ad yok → "İletişim iste" → "İstek gönder"; öğrenci anahtarı kapatıp kaydedince kart aranmada yok |
| Referans | `alumniMentor`: `/referans/yeni` (öğrenciyle önceden onaylı iletişim talebi gerekir, öğrenci listede görünür) → öğrenciyi seç, "Kurum adı"nı yaz → "Beyan gönder"; `student`: `/hesap/referanslar` → "Onayla"; sonra `departmentAdmin`: `/yonetim/referanslar` → "Onayla" (öğrenci onaylamadan yönetimde görünmez); mentorun puanı `/profil` sayfasındaki "Katkı puanın" bölümünde (`/hesap/guvenilirlik` yalnız öğrenci hesabında açılır) |
| Şirket sayfaları | `student`: `/sirketler` → "Örnek Yazılım A.Ş." → "Başvuru" sekmesi (üç kişiden az olan aylar "Gizli" yazar; "Takip et" burada) |
| Mülakat tüyoları | `student`: `/mulakat-tuyolari` → şirket seç → “Tüyoları göster” → yayımlanmış deneyimlerden gelen anonim tüyoları tek tek gör |
| Başvuru takvimi | `student`: `/basvuru-takvimi` → şirket seç → "Takvimi göster" (aylar, "+ Takip et", anonim deneyim varken kesit gizlenir) |
| Beceri açığı | `student`: `/profil` → "Hedefime ne kadar yakınım?" (hedef pozisyon seç → "Hedefi kaydet") |
| Yılın / Ayın mezunu | `departmentAdmin`: `/yonetim/yilin-mezunu` (bölüm, yıl, tören tarihi → "Tören tarihini kaydet" → "Adayları göster"), `/yonetim/ayin-mezunu` ("Hikâyeleri göster" → "Hikâyeyi onayla" ya da "Düzenleme iste"). Tören tarihini 30 günden uzak bir güne koy (ör. 35 gün sonrası; yakın tarih "Formda eksik ya da uymayan bir alan var" hatası verir). "Bu mezunu seç" liste donunca (törenden 30 gün önce) açılır; kendi kaydettiğin tarih için liste henüz donmamıştır, bunu ve tarih sınırını hata sayma. Seçimi örnek veriyle dene: yıl **2023** yaz → "Adayları göster" ("Liste donduruldu"), `Mert Yıldız` satırında "Bu mezunu seç" → "Karar gerekçesi" → "Ödül kararını onayla"; yıl **2024**'te ödül `alumniMentor`'a zaten verilmiştir. Mezun tarafı `alumniMentor`: `/odullerim` (2024 ödülü hazırdır; yayın rızası anahtarı → "Kaydet"), `/hesap/hikayem` (hikâyeyi yaz, en az 50 karakter; rıza anahtarını aç, "Kaydet", sonra "İncelemeye gönder"); öğrenci hesabı bu iki sayfayı görmez ("Bu sayfa senin rolün için değil"); kamuya açık doğrulama `/dogrula/<kod>` (adresi "Doğrulama bağlantısını kopyala" düğmesi verir; telefon `http://` ağ adresindeyse tarayıcı panoyu kapatabilir; eski kopyalama yöntemi de başarısızsa "Kopyalanamadı…" yazar ve adres altta seçili bir alanda çıkar, elle kopyala) |
| Etkinlik | `student`: `/etkinlikler` → etkinliğe dokun → "Katılıyorum"; etkinlik başlayınca `departmentAdmin`: `/yonetim/etkinlikler` → "Katılım ekranı" (QR + altı haneli kod, kod 2 dakikada bir yenilenir); QR'ı telefon kamerasıyla aç (adres `/etkinlik-katilim#…` biçimindedir; sayfayı kodsuz açarsan "Bu bağlantı geçerli değil" görünür, bu beklenen) → etkinlik sayfasında kod hazır gelir → "Katılımı doğrula"; incelemedeki etkinliği onaylamak için önce "İşlem gerekçesi"ne en az 3 karakter yaz, sonra "Onayla". Seed'deki etkinlik bir hafta sonra, kod yalnız başlangıç–bitiş arasında çalışır: QR denemesi için yöneticin başlangıcı yakın bir deneme etkinliği oluşturup yayımlayabilir |
| Aylık özet | `departmentAdmin`/`systemAdmin`: `/yonetim/aylik-ozet` (önizleme); `student`: `/hesap/aylik-ozet` (özet); aboneliği `/hesap/bildirimler` → "Aylık özet" açıp kapatır |
| Google Meet | `systemAdmin`: `/yonetim/google` (sayfa açık; yerelde "sahte takvim" açık olduğu için gerçek Meet bağlantısı oluşmaz; gerçek bağlantı için anahtarlar gelince bağla); online randevuda Meet bağlantısı otomatik, bağlı değilse mentor elle ekler |
| Mezun rehberi ve Türkçe arama | `alumniMentor`: Profilim → "Mezun rehberinde görün" kutusunu aç (otomatik kaydolur). `student`: Daha fazla → Mezunlar (`/mezunlar`), "Sektör" → "Bilişim ve Yazılım"; örnek veride Mert listelenmeli; sonra "Tümü"ne dön. "Mezun ara" alanında `yıldız`, `YILDIZ`, `Yıldız`, `yildiz` aynı sonucu vermeli. Mezun görünürlüğü kapatınca rehberden kalkar. |
| Profil fotoğrafı | Profilim → "Profil fotoğrafı" (`/profil/fotograf`) → "Fotoğraf seç" (JPEG/PNG/WebP, en çok 5 MB) → önizlemeyi ayarla → ayrı fotoğraf rızasını işaretle → "Fotoğrafı kaydet". Profilde fotoğrafını gör; fotoğraf sayfasında "Rızamı geri al ve fotoğrafımı sil" ile geri al. |
| CV ile profil doldurma | Profilim → "CV yükle" (`/profil/cv`); "İzin ekranına git" görünürse metni okuyup CV okuma için isteğe bağlı aktarım rızasına karar ver. İzin verirsen "Seçimlerimi kaydet" → CV sayfasına dön → "PDF seç" → "CV'yi oku" → önerileri incele. Yalnız bir beceriyi "Kabul et", diğerlerini kararsız bırak → "Seçilenleri uygula". Kararsız kalemler profile yazılmaz. Yerel model kapalıysa veya okuma tamamlanmazsa iletiyi bulguya yaz; gerçek kişisel veriyle zorlamana gerek yok. |
| Görünüm ve klavye | Hesap ayarları → Görünüm: "Sistem", "Açık", "Koyu"; üst çubuktaki güneş/ay düğmesi açık-koyu arasında geçer. Tab ile gezinti (ilk durak "İçeriğe geç"), her düğmenin adı okunuyor mu |

Seçmeli ders rehberi: `student`: `/ders-rehberi` (değerlendirilmiş dersler kart; değerlendirmesizler yarıyıla göre kısa liste, "Henüz yeterli değerlendirme yok" her yarıyıl başlığında bir kez); mezun işaretlemesi `/profil/dersler`; yönetim `/yonetim/dersler`. Ayın mezunu içeriğini seed uydurmaz (hikâye ve rıza ekrandan); Yılın Mezunu için iki donmuş dönem ve bir verilmiş ödül seed'dedir, yayın rızasını mezun kendisi verir (`docs/decisions.md`).

**Süreye bağlı adımlar:** Etkinliğin QR kodu yalnız başlangıç–bitiş aralığında çalışır.
Yönetici `/yonetim/etkinlikler` formundan başlangıcı birkaç dakika sonra olan bir deneme
etkinliği oluşturup gerekçeyle onaylayabilir; öğrenci kaydolup etkinlik başlayınca QR'ı dener.
Ödül seçimi liste törenden 30 gün önce donunca açılır. `pnpm db:seed` (yalnız `APP_ENV` `local`/`test`)
bunun için yıl 2023 (ödülsüz, seçim açık) ve yıl 2024 (Mert'e verilmiş ödül) dönemlerini ekler;
yeniden koşmak onlara dokunmaz. Ortak demo veritabanında tarih/dondurma komutu çalıştırma.

**Bulgu şablonu** (telefondan hızlı not için; ayrıntılı hâli pm-handoff'taki `BULGU-LISTESI-SABLONU-FAZ2.md`):

| Nerede (adres ya da ekran) | Ne oldu | Görüntü (dosya adı) |
|---|---|---|
| | | |

### Canlıya alım

Sağlayıcıya bağlı değildir; sunucu ve alan adı (K-02), gerçek SMTP (K-05), kurum verisi (K-03)
ve işletim kararı kullanıcıya aittir. Bu depo hesap açmaz veya dış servise yayın yapmaz.

- `.nvmrc` ile eşleşen Node içeren çok aşamalı `Dockerfile` uygulamayı ve ayrı worker'ı aynı
  imajdan çalıştırır. Kaynak commit'i `--build-arg GIT_SHA=<commit>` ile derleyin; çalışma zamanı
  ortamını `.env.example` ve `src/lib/env.ts` üzerinden, sırları imaja veya Git'e koymadan verin.
- `web` başlangıcı `prisma migrate deploy` uygular ve seed çalıştırmaz. Birden çok web kopyası
  açmadan önce migration'ın tamamlanmasını bekleyin; `worker` komutunu ayrı süreçte çalıştırın.
  İkisinin aynı veritabanına ve `STORAGE_LOCAL_PATH` için kalıcı, yazılabilir ortak hacme erişmesi
  gerekir. Worker için en az 90 saniyelik kapanış süresi ayırın. İmaj root olmayan kullanıcıyla çalışır. HTTPS, ters vekil, güvenli sırlar ve zamanlanmış
  yedekleri seçilen işletim ortamında sağlayın. `/api/health` durum, ortam, commit ve DB erişimini
  döndürür; test girişi ve arayüz örnekleri üretimde kapalıdır.
- Yerel imaj provası `docker-compose.image.yml` profilindedir; yalnız yerel PostgreSQL ve Mailpit
  ağına bağlanır. Ayrı `mezun_w2_p1_18_image` veritabanını önceden oluşturun, `GIT_SHA` ve geçici
  `BETTER_AUTH_SECRET` sağlayın; `docker compose -f docker-compose.image.yml --profile image up --build`
  ile web ve worker başlar. Bu profil canlı dağıtım reçetesi veya gerçek SMTP değildir.
- Yedek için PostgreSQL sunucusuyla uyumlu `pg_dump`, `pg_restore`, `psql`, `tar` ve SHA-256 aracı
  ve Node.js gerekir. Bağlantı URI’si komut argümanlarına konmaz; Prisma `schema` seçeneği yoksayılır (tüm DB yedeklenir),
  desteklenmeyen diğer URI seçenekleri reddedilir.
  Web ve worker'ı durdurarak DB ile dosyaların tutarlı anını alın; `DATABASE_URL` ve
  `STORAGE_LOCAL_PATH` tanımlıyken `sh scripts/backup.sh YENI_DIZIN` kullanın. Geri yükleme yalnız
  güvenilir yedekten, boş ayrı veritabanına ve henüz olmayan dosya yoluna yapılır:
  `RESTORE_DATABASE_URL=... RESTORE_STORAGE_PATH=... sh scripts/restore.sh YEDEK_DIZINI`.
  Kaynağın `DATABASE_URL` değerini de verin; eşit hedef reddedilir. Betik checksum doğrular, mevcut
  veriyi silmez; başarısız işlem kısmi hedef bırakabilir. Yedekler kişisel veri içerir, erişimi
  sınırlandırın, şifreli saklayın ve geri yüklemeyi düzenli olarak ayrı ortamda sınayın.
- Toplu davet yalnız rızalı sistem yöneticisine açıktır; 100 adres/işlem ve yönetici başına günde
  5 işlem sınırı vardır. Kayıtlı adresler atlanır; işlem kaydında adres tutulmaz. Davet adresi
  bekleyen bildirim niyetinde şifreli tutulur, kuyruk kabulünde silinir; worker kesintiden sonra
  yeniden dener. Uygulama sırrını değiştirmeden önce bekleyen davetleri boşaltın; aksi halde eski
  adresler çözülemez. Aktarım beş başarısız denemeyle sınırlıdır; aralarda 1, 2, 4, 8 dakika
  bekler. Son deneme niyeti `FAILED` yapar ve yükü temizler; bu durum tekrar sahnelenince de
  yeniden denenmez. Operatör `notification.intent: RETRY_EXHAUSTED` uyarısını izler; kalıcı
  hata kaydında yalnız sabit hata kodu, deneme sayısı ve hata zamanı bulunur, sağlayıcı hata
  metni veya şifreli yük yoktur. Yönetici nedeni giderdikten sonra gerekirse yeni davet gönderir;
  önceki kayıt otomatik canlandırılmaz. Hesap silme kalıcı hatalı niyetleri de kaldırır.
  SMTP teslimi ayrıca worker ve sağlayıcıya bağlıdır.

## Git ve PR

Rol protokolü Git dışı `prompts/README.md`'dedir.

### Akış

- `main` daima çalışır durumdadır: temiz checkout'ta kurulum, migration ve seed sorunsuz geçer.
- Kısa ömürlü, tek amaçlı dal ve küçük PR. Ad: `feat/<konu>`, `fix/<konu>`, `docs/<konu>`,
  `refactor/<konu>`, `test/<konu>`, `chore/<konu>`.
- PR her zaman **taslak** açılır; birleştirmeyi PM sırayla, betikle yapar (betik hazıra çevirir).
- **Her PR tek push:** repo herkese açık olduğundan CI ücretsizdir, yine de gereksiz itme yapma
  (yeni itme eski CI koşusunu iptal eder); ek push (reviewer düzeltmesi dahil) PM onayıyla, tek seferde.
- Sözleşme önce: servis + ekran diye bölünen işte önce şema ve `src/contracts` sözleşme PR'ı
  birleşir.

### Commit

Conventional Commits; faz planı kimliği gövdededir:

```text
<tip>(<kapsam>): <ne değişti>

P1-07 · <gerekiyorsa neden, risk, migration/env etkisi>
```

Tipler: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `perf`, `build`, `ci`. Commit atomik
ve çalışır olmalıdır.

### Risk sınıfı (H)

PR açıklamasına ve GitHub etiketine yazılır; reviewer'ın inceleme derinliğini belirler.

- **H1** — davranış değişmez: tip, isim, test, yorum, belge.
- **H2** — yeni ekran/eylem/alan; ekleyici migration; mevcut davranış ve veri değişmez.
- **H3** — veri değiştiren/silen migration; kimlik/oturum; yetki; görünürlük/KVKK; puan/hile
  kuralı; hesap silme; dış servis, env, CI; yeni bağımlılık.

**Onay:** canlıya alıma kadar H3 için bağımsız reviewer etki incelemesi ve PM onayı yeterlidir.
Ücret ya da hesap gerektiren her şey (yeni ücretli servis, API anahtarı, dış hesap) kullanıcıya
gider. Canlıya alımdan sonra (P1-18) veri değiştiren H3 migration'ı ve dağıtım işlemleri PR başına
kullanıcı onayı ve yedek doğrulaması ister.

### PR kontrol listesi

- [ ] Plan kimliği ve kartın payı (sözleşme / servis / ekran)
- [ ] Ne ve neden değişti; H sınıfı ve gerekçesi
- [ ] Yetki, kişisel veri ve görünürlük etkisi
- [ ] Migration (geri alma adımıyla), env, yeni bağımlılık var mı?
- [ ] Koşulan kapılar; koşmayanlar açıkça
- [ ] Ekran değiştiyse “ekranda nasıl denenir” satırları (390/1440)
- [ ] Çekirdek akış değiştiyse Playwright testi
- [ ] Sır, jeton, kişisel veri diff'te ya da logda yok
- [ ] `BACKLOG.md` / `docs/decisions.md` güncellemesi gerekiyor mu?
- [ ] Yapılmayanlar

### İnceleme odağı

- iş kuralının yanlış aktör, yanlış durum, tekrar ve yarış davranışı,
- yetki ve yatay erişim (başka bölümün verisi),
- sunucu yanıtında kişisel veri sızıntısı,
- transaction, idempotency ve eşzamanlılık,
- şema/env sapması, dış servis hata yolları,
- testlerin iddiayı gerçekten kapsaması.

Reviewer kusur bulmak zorunda değildir; bulgusuz geçiş normaldir.

### Merge sonrası

- `main`'de kapılar yeşil (CI'daki hızlı üç kapı + PM'in yerel tam kapısı); çekirdek akış testleri yerel kapıda yeşil.
- Tamamlanan `BACKLOG.md` maddesi silinir; oturum günlüğü eklenmez.
- Geçici dal ve test verisi temizlenir.

### Doküman

Uygulama değişince yalnız dayanıklı belge güncellenir; şema, rota ve env listesi belgeye
kopyalanmaz (`AGENTS.md` §6).

### E-posta giden kutusu ve worker (P1-02)

SMTP ayarlarının kanonik kaynağı `.env.example` ve `src/lib/env.ts`'tir. Önceden açılmış
worktree'lerde yeni SMTP satırlarını `.env.local` dosyasına ekle; `worktree-env` mevcut dosyayı
üzerine yazmaz. Worker `parseSmtpEnv` ile yalnız e-posta ayarlarını doğrular; Better Auth sırrı
ve LinkedIn anahtarları gerekmez. Kimlik ve worker aynı SMTP alan tanımlarını kullanır.
Yerelde yalnız `127.0.0.1`/`localhost:1025` Mailpit kabul edilir; `test` runtime sahte adaptör seçer.

Çağıran, metni katalogdan hazırlayıp `src/server/jobs/email.ts` içindeki `enqueueEmail` yardımcısına
`to`, `subject`, `text`, isteğe bağlı `html`, `template`, `idempotencyKey`, isteğe bağlı
`recipientUserId` verir; sonuç `{ emailLogId }` olur. Yardımcı yalnız sunucu içindir ve SMTP
çağırmaz. Yetki/kimlik akışının kontrolü çağırandadır; bu adım kullanıcı rotası açmaz.
İstek katmanı kuyruk hatasını kendi kararlı yanıtına dönüştürür (girişte adresin kayıt durumunu
belli etmez); sağlayıcı yanıtı/hata nesnesi istemciye veya günlüğe aktarılmaz.

`pnpm dev:all` web + worker'ı başlatır. Worker kendi girişinden Node `react-server` koşuluyla
çalışır; `server-only` sınırı korunur. Kuyruk aynı worktree veritabanında `pgboss` şemasındadır;
Prisma `public` şemasına ek tablo oluşturulmaz, sözleşmedeki `EmailLog` kullanılır. Durdururken
Ctrl+C; paylaşılan konteynerleri durdurma. Test kuyruğu yalnız kendi `_test` veritabanındadır.

Yerel teslim kanıtı Mailpit `http://localhost:8025` ve `/api/v1/messages` API'sinden alınır.
Mesaj gövdesi/alıcı yalnız kısa ömürlü kuyruk yükündedir; EmailLog gövde/adres taşımaz. Başarılı
ve başarısız işler 60 saniye sonrası bakımda temizlenir; bekleyen işin saklama sınırı 7 gündür (giriş ve e-posta değişikliği bağlantıları bir saat), tamamlanınca 60 saniye kuralı geçerlidir.
Yalnız maskeli alıcı ve sabit olay kodu loglanır. Kalıcı durum EmailLog üzerinde kalır.

Profil fotoğrafı çözme için doğrudan sabitlenen `sharp`, Linux `bookworm-slim` üretim
bağımlılıklarında da bulunmalıdır. `Dockerfile` içindeki `prod-deps` hedefi yerel native paketle
karıştırılmadan sınanır; ardından ağsız konteynerde küçük bir WebP üretimi native libvips'in
yüklendiğini doğrular. Görüntü sınırları ve gizlilik kuralı `docs/security.md` dosya bölümündedir.
