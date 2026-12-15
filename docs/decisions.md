# Kararlar

Append-only. Bir kararı getiren PR'da, kodla birlikte yazılır; böylece kodu onaylamak kaydı da
onaylar. Her kayıt **nedenini** yazar, neyin değiştiğini değil (diff onu zaten gösterir).
Bitirme raporunda ve savunmada “bunu neden böyle yaptın” sorusunun kaynağıdır.

Biçim: `## YYYY-AA-GG · başlık` + 2–5 cümle gerekçe + varsa reddedilen seçenekler.

---

## 2026-11-07 · Staj odaklı konumlandırma
Danışman hocanın mezun portalı tezinden gelen gözlem: mezun portalları öğrenci ilgisi görmediği
için söner. Platform bu yüzden staj odaklı kuruldu; öğrencinin gelmek için gerçek sebebi
yapılandırılmış staj bilgisi ve ulaşılabilir mentorlardır. LinkedIn grubundan farkı
bulunabilirlik, kontrollü iletişim ve veri sahipliğidir (`README.md` §1).

## 2026-11-07 · Next.js + TypeScript + PostgreSQL
Kodun büyük kısmını yapay zekâ ajanları yazacağı için en güvenilir yazdıkları yığın seçildi;
ön yüz ve arka uç tek projede, tek dilde. PostgreSQL Türkçe tam metin araması, `pg_trgm`,
exclusion constraint ve iş kuyruğunu tek yerde verir. Reddedilen: ayrı backend (NestJS) —
bu ölçekte gereksiz karmaşıklık.

## 2026-11-07 · Better Auth (Auth.js değil)
Auth.js ekibi Eylül 2025'te Better Auth'a katıldı; Auth.js bakım modunda ve yeni projeler için
Better Auth öneriliyor. Auth.js v5 beta'da Temmuz 2026'da kritik kimlik doğrulama açıkları
yayımlandı. Better Auth Prisma adaptörü, e-posta bağlantısıyla giriş, LinkedIn sağlayıcısı ve
oturum iptalli ban özelliği sunuyor.

## 2026-11-07 · Redis yerine pg-boss
Kuyruk ve zamanlanmış işler PostgreSQL'de durur; ek altyapı ve maliyet yok. Bu ölçekte yeterli.

## 2026-11-07 · Şimdilik yalnız yerel; canlı ortam P1-18'de
Kullanıcı kararı: proje sonuna kadar (~8 ay) sunucuya para verilmeyecek. Coolify'ın kendisi
ücretsizdir ama sunucu gerekir. Telefon testi faz sonunda aynı Wi-Fi üzerinden yapılır.
Canlıya alım pilot öncesi, sunucu kararıyla (K-02).

## 2026-11-07 · Google Meet linki platformun kendi hesabıyla
Her mentorun Google hesabını bağlatmak hem zahmetli hem Google'ın uygulama onay sürecine takılır.
Toplantıyı platform hesabı oluşturur, davet iki tarafa gider; yalnız e-posta paylaşılır, telefon
paylaşılmaz. Gmail herkeste olduğu için Teams yerine Meet.

## 2026-11-07 · LinkedIn'den yalnız giriş; iş geçmişi PDF ile
LinkedIn'in ücretsiz katmanı yalnız ad, e-posta ve fotoğraf verir; iş geçmişi partner onayı
gerektirir. Kazıma kullanım şartlarını ihlal eder. Kullanıcı CV'sini ya da LinkedIn PDF'ini
yükler, yapay zekâ ayrıştırır, kullanıcı onaylar.

## 2026-11-07 · CV, PDF olarak doğrudan LLM'e
PDF girdisini kabul eden bir model taranmış CV'leri de ayrı OCR olmadan okur. Bu “görüntü
işleme” değil belge ayrıştırmadır. Maliyet CV başına bir sentin altında; emniyet sağlayıcıdaki
harcama sınırı ve kullanıcı başına günlük sınırdır. Uygulama içi aylık bütçe sayacından
vazgeçildi (gereksiz karmaşıklık).

## 2026-11-07 · Puan sistemi ve hile önleme
Puan yalnız doğrulanmış olaydan doğar (iki taraf onayı, moderasyon). Aynı ikiliye ayda bir puanlı
görüşme, tekrarlarda azalan çarpan. Gecikmeli puan yalnız yüksek puanlı olaylarda (kullanıcı
kararı). LinkedIn rozeti yalnız Yılın Mezunu'na; ödüller puanla otomatik değil, bölüm kararıyla.

## 2026-11-07 · Kapsamdan çıkarılanlar
Canlı sohbet (sunucu yükü, websocket), chatbot (maliyet), ayrı mobil uygulama (mobil uyumlu web
yeterli), konaklama (güvenlik/sorumluluk), dönemlik mentorluk (mezunu yorar; aynı mentorla tekrar
görüşmek zaten mümkün), şirket puanlama (itibar/hukuk riski).

## 2026-11-07 · H3'te PR başına kullanıcı onayı yok (canlıya kadar)
Sarraf'ta ortak canlı sistem ve gerçek kullanıcılar olduğu için gerekliydi. Burada her şey yerelde
ve sahte veriyle; kullanıcıyı her PR'da durdurmak işi yavaşlatır. Canlıya alıma kadar reviewer
etki incelemesi ve PM onayı yeterli; ücret/hesap gerektiren şeyler yine kullanıcıya gider.

## 2026-11-07 · Kod tanımlayıcıları İngilizce
Ajanların en güvenilir yazdığı biçim, Türkçe karakter sorunları yok. Arayüz ve belgeler Türkçe.

## 2026-11-07 · Çalışma süreci: Sarraf'ın 7 Kasım dersleri
Birleştirmeyi otomat değil PM yapar, sırayla ve betikle; iki birleştirme aynı anda koşunca biri
eski main'e göre çalışıp çakışmıştı. Her PR tek push: her push CI koşturur ve özel repoda Actions
dakikası sınırlıdır. Roller ekran görüntüsü almaz (makine yükü, çakışma); görsel kontrolü PM'in
ara sıra yaptığı tarayıcı turu ve kullanıcının faz sonu telefon denemesi yapar. Ürün/UX
kararlarını PM verir ve panoda gösterir; kullanıcıya yalnız onun verebileceği kararlar sorulur.

## 2026-11-07 · Repo adı `mezunportal` (K-01)
Kullanıcı kararı: "Repo adı mezunportal; K-01 cevaplandı." Çalışma adı MezunPortal ürün adı olarak
da kaldı; GitHub deposu `Misaki0808/mezunportal`.

## 2026-11-07 · Repo görünürlüğü public (K-13)
Kullanıcı kararı: "public yap repoyu." Önceki öneri private'tı; gerekçe: ücretsiz planda private
repoda dal koruması çalışmıyor (HTTP 403), public repoda `main` korunabiliyor. Sonuç olarak repoya
sır, kişisel veri ve gerçek test hesabı bilgisi asla girmez (`.env*`, `korunan/` Git dışı); roller ve
PM belgeleri repo dışındadır.

## 2026-11-07 · TypeScript 6.0.3 ve ESLint 9 (güncel major değil)
`typescript` son sürümü 7.x, fakat `typescript-eslint` (eslint-config-next'in kullandığı)
`typescript <6.1` ister; ESLint 10 ise eslint-config-next'in eklentilerinde (react, import, jsx-a11y)
henüz desteklenmiyor (eşlenik uyarısı). Kararlı ve uyumlu en yeni kombinasyon seçildi: TypeScript
6.0.3 + ESLint 9.39. Araç zinciri 7.x/10'u desteklediğinde yükseltilir. Reddedilen: uyarıyla
bırakmak (lint çalışma anında kırılabilir).

## 2026-11-07 · İçerik güvenlik politikası `unsafe-inline`
Next.js App Router satır içi betik üretir; nonce'lu CSP her sayfayı dinamik yapar ve önbelleği
bozar. Başlangıçta `script-src 'self' 'unsafe-inline'` kullanılır (geliştirmede ek olarak
`unsafe-eval`, HMR için `ws:`); `object-src 'none'`, `frame-ancestors 'none'`, `base-uri` ve
`form-action` `'self'`. Nonce'a geçiş, Faz 1 sonunda dinamik render maliyetiyle birlikte
değerlendirilir. HSTS yalnız `APP_ENV=prod` iken eklenir.

## 2026-11-07 · Yapılandırma tercihleri (iskelet)
Vitest `@/` takma adı `vite-tsconfig-paths` yerine `resolve.alias` ile verilir (ek bağımlılık yok).
`package.json` `"type": "module"` (Node 24 TypeScript dosyalarını doğrudan çalıştırır; `messages:check`
hata kodu kaydını `src/lib/errors.ts`'ten okur). Prettier `*.md`, `.agents/` ve `tsconfig.json`'ı kapsamaz: belgeler elle
yazılır, kapı kod ve yapılandırmaya bakar; `next build` tsconfig'i kendi biçiminde yeniden yazar. pnpm `allowBuilds`: `@parcel/watcher` ve `@swc/core`
derleme betikleri kapalı (yalnız next-intl'in kullanılmayan çıkarım araçları); yeni betik isteyen
paket kurulumu kırar ve onay gerektirir. Hata kodları `UPPER_SNAKE` yazılır: next-intl anahtardaki
noktayı yol ayırıcı sayar. `next.config.ts` `agentRules: false`: `next dev` aksi halde `AGENTS.md`'ye kendi
bloğunu yazar; o dosya yalnız kullanıcı onaylı kartla değişir.

## 2026-11-07 · Prisma 7.10.1 (npm "latest" bir RC)
`prisma` npm `latest` etiketi 8.0.0-rc.33 gösteriyor (D11: RC yok); kararlı hat 7.10.1'dir ve plan da
Prisma 7'yi söyler. `prisma`, `@prisma/client` ve `@prisma/adapter-pg` 7.10.1'e sabit. `.env`
dosyalarını Prisma 7 kendiliğinden yüklemediği için `prisma.config.ts` Node'un yerleşik
`process.loadEnvFile`'ı ile `.env.local`'ı okur (`dotenv` eklenmedi). Üretilen istemci Git dışı
`src/generated/prisma`'dadır.

## 2026-11-07 · Seed çalıştırıcısı `tsx`; Prisma betikleri
Üretilen Prisma istemcisi uzantısız içe aktarır (`./enums`), Node'un yerleşik TypeScript desteği
bunları çözemez; seed `tsx` ile çalışır (`tsx` onaylı bağımlılık, `esbuild` derleme betiği kapalı).
`prisma` ve `@prisma/engines` derleme betikleri açık onaylı (şema motoru ikilisi).

## 2026-11-07 · Veritabanlı testler ayrı proje; sessiz atlama yok
`*.db.test.ts` dosyaları Vitest `db` projesindedir ve her koşuda `DATABASE_URL_TEST` veritabanını
sıfırlayıp migration'ları boş veritabanına uygular (adı `_test` ile bitmeyen veritabanı reddedilir).
`DATABASE_URL_TEST` yoksa `pnpm test` düşer: sessizce atlayan test "yeşil" görünüp migration'ı
denetlemez. Veritabanı gerekmeyen hızlı koşu için `pnpm test:unit`. Reddedilen: `skipIf` ile
koşullu atlama.

## 2026-11-07 · `/api/health` veritabanı kapalıyken 503
Sağlık yanıtı `db: ok|down` taşır; veritabanı ulaşılamazsa HTTP 503 ve kararlı `errorCode`
(`DB_UNAVAILABLE`) döner. Bağlantı adresi, kimlik bilgisi ve sürücü hata metni yanıta ve loga girmez
(günlüğe yalnız hata türü yazılır). Dağıtım sağlık kontrolleri (P1-18) 503'ü "hazır değil" sayar.

## 2026-11-07 · `pnpm db:reset` ajan koruması
Prisma 7 `migrate reset`, bir yapay zekâ ajanından çalıştırıldığında kullanıcının açık onayı olmadan
reddediyor (`PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION`). Bu onayı ajanlar kendi başlarına vermez.
Ajanlar boş veritabanında `pnpm db:deploy` + `pnpm db:seed` kullanır; sıfırlama kullanıcıya gider.
Test veritabanı sıfırlaması ayrıdır: `_test` ad kontrolüyle global kurulumda yapılır.

## 2026-11-07 · Yerel süreçler ve worktree yalıtımı (P0-04)
Yeni süreç yöneticisi bağımlılığı yerine Node'un yerleşik süreç/ağ araçları kullanılır;
web ve worker aynı başlatıcıdan kapanır. Port `APP_URL`'den türetilir: ek env değişkenine
ve port ile adresin ayrı tutulmasına gerek kalmaz. Worktree hazırlama mevcut ayarı korur,
veritabanını sıfırlamaz; eşzamanlı port seçimi kilit ve kayıtlı worktree ayarlarıyla korunur.
Kullanıcı modeli henüz olmadığı için seed hesap üretmez; rol yer tutucuları P1-02'de büyütülür.

## 2026-11-07 · Tasarım sistemi: yerel öğeler, satır içi ikon, sistem yazı tipi
Bileşenler mümkün olduğunca yerel HTML öğelerine yaslanır: `<dialog>` (Modal/Sheet; odak tuzağı,
Esc ve arka planı etkisizleştirme tarayıcıdan gelir), `<select>`, `<input type=checkbox|radio>`
(Switch `role="switch"` ile). Gerekçe: erişilebilirliği ve mobil davranışı yeniden yazmak yerine
tarayıcıya bırakmak daha az kod ve daha az hata. İkon kütüphanesi ve ağdan yazı tipi yok: birkaç
satır içi SVG (`ui/icons`), sistem yazı tipi yığını. Modal mobilde alt sayfa, ≥ 768 px'te ortada
pencere; Sheet mobilde alt sayfa, ≥ 768 px'te sağ yan panel. Reddedilen: Radix/Headless UI (yeni
bağımlılık, bu ölçekte gereksiz).

## 2026-11-07 · Devre dışı sebebi tip düzeyinde zorunlu
`Button` için `disabled` verildiğinde `disabledReason` zorunludur (TypeScript ayırt edilmiş
birleşim); sebep düğmenin altında görünür ve `aria-describedby` ile bağlanır. Kural belgede kalmaz,
derleyici denetler. Yükleniyor durumu ayrıdır: `loading` düğmeyi kilitler (çift gönderim yok) ve
duyurur.

## 2026-11-07 · `/ui-ornekleri` kapısı güvenli tarafa düşer
Galeri yalnız `APP_ENV` `local` ya da `test` iken açılır; tanımsız, hatalı ya da `prod` değer 404
verir (`src/lib/app-env.ts`). Sayfa `force-dynamic`tir: aksi halde derleme anındaki `APP_ENV`
sayfaya gömülür ve `prod`'da açık kalabilirdi.

## 2026-11-07 · Gezinme sekmeleri yer tutucu
Ürün sayfaları Faz 1'de gelecek; alt çubuk/yan menü şimdilik genel adlarla (Ana sayfa, Deneyimler,
Mentorlar, Randevular, Profil) kurulu ve yalnız Ana sayfa bağlantıdır, diğerleri “yakında” olarak
etkisizdir. Sekme listesi ürün kararı değildir; Faz 1'de PM netleştirir (`AppShell` içindeki
`NAV_ITEMS`).

## 2026-11-07 · Bileşen testleri: jsdom, dosya başına ortam
Bileşen testleri `*.test.tsx` dosyalarında `// @vitest-environment jsdom` ile jsdom'da koşar
(`@testing-library/react`, `user-event`, `jest-dom`); Vitest ortamı genel olarak değişmez, birim
testleri node'da kalır. `@testing-library/dom`, `@testing-library/react`'ın zorunlu eş
bağımlılığıdır. Token kontrastı (`src/lib/contrast.test.ts`) `globals.css`'i okur: ekran bileşeni
kaynağını taramaz, renk değerini ölçer.

## 2026-11-07 · Yetki: saf kural + olgu yükleyici; oturum bağlantısı kapalı başlar
Yetki kararı `rules/authorization.ts`'te SAF işlevdir (olgular girer, karar çıkar; veritabanı/oturum yok),
böylece `docs/security.md` matrisi hızlı ve tablo-güdümlü sınanır. `permissions/` yalnız olguları yükler
(`loadActor`) ve kararı hata koduna çevirir; bağımlılıklar enjekte edilir (testte gerçek veritabanı + sahte
oturum). Oturumdaki kullanıcı kimliği tek yerden gelir (`permissions/session.ts`); Better Auth gelene kadar
`null` döner, yani her koruma `AUTH_UNAUTHENTICATED` verir (fail-closed). Reddedilen: kararı korumalara
dağıtmak (matrisi sınamak için her seferinde veritabanı gerekir ve kural kopyalanır).

## 2026-11-07 · Yönetici yetkisi üyelik yerine geçmez; askıdaki kullanıcıya hiçbir şey açılmaz
Matris yönetici sütunlarını “üye” gibi ✓ gösteriyor ama yetki tablosu ayrıdır. En az yetki ilkesiyle:
yönetici işlemi için kapsamı kapsayan etkin `AdminGrant` + doğrulanmış etkin üyelik birlikte gerekir
(doğrulanmamış kullanıcı yalnız kendi profilini görür kuralı yöneticiyi de bağlar). Yetki yok ise sebep
`AUTH_FORBIDDEN` olur (doğrulama durumu hakkında ipucu verilmez). Askıdaki kullanıcının oturumu zaten yoktur
(ban oturumları düşürür); yetki katmanı da kendi profilini dahil hiçbir şeyi açmaz — matristeki “kendi
profilini görür”den bilinçli olarak daha sıkı. Silinmiş hesap oturumsuz sayılır (varlık sızdırılmaz).
Gevşetmek gerekirse tek yer `evaluateAccess`'tir.

## 2026-11-07 · Kimlik ve yetki kısıtları veritabanında da durur
Kuralı yalnız uygulamaya bırakmak, bir hatada sessizce delinir. Veritabanı şunları zorlar: aynı
kullanıcı+bölüm+rolde tek etkin üyelik (kısmi benzersiz indeks), rol↔doğrulama yolu uyumu (alan adıyla mezun
doğrulanamaz), doğrulama alanı tutarlılığı, `AdminGrant` kapsam↔hedef uyumu ve tek etkin yetki
(`NULLS NOT DISTINCT`), `MentorProfile` ayar sınırları, ve `AdminAuditLog` için güncelleme/silme/TRUNCATE'i
reddeden tetikleyici (yalnız-ekleme değişmezi). Bedel: kısıtlar ham SQL'dir (Prisma ifade edemez; `migrate diff`
şemayla fark üretmez, doğrulandı) ve testler tabloları silerek temizleyemez — veritabanlı testler yalıtılmış
fixture ile çalışır, test veritabanı her koşuda sıfırlanır. Tetikleyici ihlali Prisma'da `P2003` görünür.

## 2026-11-07 · `User` tablosunda “rol” alanı yok
Better Auth admin eklentisi kullanıcıya bir `role` alanı koyabilir; yetki kararı BURADAN verilmez, yalnız
`Membership` ve `AdminGrant`'tan. Şemada böyle bir alan olmaması “yanlışlıkla rol okuma”yı imkânsız kılar
(şema testi korur). Eklenti alanı kendisi isterse P1-02 ekleyici migration ile, yetkiye bağlanmadığını
belirterek ekler. Ban alanları (`banned`, `banReason`, `banExpires`) şimdiden vardır; süresi dolmuş askı
kalkmış sayılır.

## 2026-11-07 · Rol geçişi: ekle-ve-kapat, yetki işlemde yeniden, satır kilidi
Öğrenci → mezun geçişi hiçbir satırı silmez: `STUDENT` `endedAt` alır, `ALUMNI` eklenir (ya da belge akışında
bekleyen satır doğrulanır). Yetki, geçiş işleminin İÇİNDE güncel veriyle yeniden değerlendirilir (bayat
`Actor` yetki vermez); kullanıcının üyelik satırları `FOR UPDATE` ile kilitlenir, ikinci çağrı güncel durumu
görür ve `ALREADY_TRANSITIONED` döner (idempotent, ikinci denetim kaydı yok). İşlem kaydı aynı işlemdedir:
kayıt yazılamazsa geçiş de geri alınır. İçerik ve puan `userId`'ye bağlıdır; hiçbir model `Membership`'e
yabancı anahtarla bağlanamaz (şema testi korur).

## 2026-11-07 · Sınıf hesabı: Eylül sınırı, düzeltme −3…+3
Akademik yıl Eylül'de başlar (Europe/Istanbul); gerçek kayıt/ders dönemi tarihleri bölümden bölüme
değişir, bu yüzden basit ve açıklanabilir bir sınır seçildi. Hazırlık ve dondurma düzeltme değerini (−1)
kullanır; normal süreyi (4 yıl) aşan öğrenci `extended` olarak işaretlenir ama sınıfı büyümeye devam eder
(K-08 “3. sınıf ve üstü” uzatmadakileri kapsar). Düzeltme aralığı `rules/classYear` ile veritabanı CHECK'inde
aynıdır.

## 2026-11-07 · İşlem kaydı politikası: kişisel veri ağı
`recordAdminAction` bilinmeyen eylem/hedef türünü ve kişisel veri taşıyan metadata/gerekçeyi yazmadan
reddeder (alan adı sözcükleri, e-posta/telefon/kimlik numarası desenleri). Bu bir ağdır, asıl kural “yalnız
kimlikler yazılır” olarak kalır; desenler UUID/seed kimliklerini yanlış alarma sokmaz (testle sabitlendi).
Gerekçe isteyen eylemler (`ADMIN_ACTIONS`) gerekçesiz çağrıldığında `AUDIT_REASON_REQUIRED` döner.

## 2026-11-07 · Eylemler hata fırlatmaz, `ActionResult` döner; Zod mesajı `ErrorCode`'dur
Next.js üretimde fırlatılan hata mesajlarını istemciden gizler; ekranın alanın altında kararlı koda karşılık gelen
Türkçe metni göstermesi için beklenen hatalar değer olarak döner: `{ ok, data } | { ok:false, errorCode, params?,
fieldErrors? }` (`src/contracts/result.ts`). Şemalarda hata mesajı doğrudan bir `ErrorCode`'dur (`{ error:
'DOCUMENT_TOO_LARGE' }`); `failureFromZod` bunu alan → kod haritasına çevirir, kayıtsız mesaj `VALIDATION_INVALID`
olur. Beklenmeyen hata `SERVER_UNEXPECTED` olur; ham mesaj, yığın ve değer dışarı sızmaz. Eylemin olası kodları
sözleşmede `*_ACTION_ERRORS` olarak durur (ekran hangi kodları metne çevireceğini oradan bilir).

## 2026-11-07 · Giriş yanıtı kayıt durumunu ele vermez (sözleşmede görünür)
`requestSignInLink` ve `requestEmailChange` tek bir başarılı yanıt döner: `CHECK_EMAIL`. Olası hatalar yalnız
geçersiz biçim ve hız sınırıdır; `AUTH_ACCOUNT_SUSPENDED`, `RESOURCE_NOT_FOUND` ya da `EMAIL_DOMAIN_NOT_ALLOWED`
bu eylemlerin kod listesinde yoktur (test korur). Askı bildirimi bağlantıya TIKLANDIKTAN sonra, e-posta sahipliği
kanıtlandığında `/giris?hata=AUTH_ACCOUNT_SUSPENDED` ile gösterilir.

## 2026-11-07 · Auth env'i ayrı şema; geliştirme sırrı yalnız local/test'te geçer
`BETTER_AUTH_SECRET` ve SMTP ayarları `getAuthEnv()` ile ayrı doğrulanır: aksi halde bu değişkenleri henüz taşımayan
mevcut `.env.local` dosyalarında `/api/health` ve bütün sayfalar kırılırdı. `.env.example` genel, sır olmayan bir
geliştirme değeri taşır ki yeni worktree'ler giriş akışını hemen çalıştırsın; `APP_ENV=prod` ile `dev-only…` sır
env doğrulamasını düşürür (test korur). LinkedIn anahtarları isteğe bağlıdır ve ikisi birlikte verilir.

## 2026-11-07 · Sözleşme PR'ında yeni tablolar: oturum, hesap, doğrulama, hız sınırı, mezun belgesi, e-posta kaydı
Better Auth adaptörünün istediği `Session`/`Account`/`Verification` ve `rateLimit.storage = "database"` için
`RateLimit` (süreçler ve yeniden başlatma arasında korunur; bellek deposu worker/HMR'da sıfırlanırdı).
`GraduationDocument` belge dosyasının karar anında silinmesini veritabanında zorlar (`storageKey` ↔ durum CHECK).
`EmailLog` giden kutusunun idempotans anahtarını tutar, gövde/adres tutmaz. Servis kartı için notlar: Better Auth
`telemetry` kapalı olmalı; `account.encryptOAuthTokens` açık olmalı (LinkedIn jetonları); oturumda IP/user-agent
saklanması gerekçelendirilmeli ya da kapatılmalı.

## 2026-11-07 · Telefon denemesinde geliştirme göstergesi kapalı
Faz 0 turunda Next.js göstergesi 390 px genişlikte alt gezinmedeki Ana sayfa öğesini örtüyordu.
Telefon denemesi geliştirme sunucusuyla yapıldığı için gösterge `devIndicators: false` ile kapatılır;
derleme ve çalışma zamanı hata katmanı açık kalır. [Next.js 16.4.5 belgesi](https://nextjs.org/docs/app/api-reference/config/next-config-js/devIndicators).

## 2026-11-07 · Field ipucu girişin altında
Aynı satırdaki alanlardan yalnız birinde ipucu olduğunda girişler farklı yükseklikte kalıyordu.
İpucu girişin altında, hatadan önce gösterilir; etiket satırında etiket, zorunlu işareti ve yardım
düğmesi kalır. Yardım düğmeli ve düğmesiz etiket satırları aynı asgari yüksekliği kullanır. İpucu/hata
`aria-describedby` bağları korunur, böylece düzen düzeltmesi ekran okuyucuya verilen
açıklamayı değiştirmez.

## 2026-11-07 · Audit kimlik değerlerinde biçim doğrulamalı ayrım
Telefon/kimlik numarası desenleri rastgele UUID ve seed kimliklerinin alt dizilerine denk
gelebiliyor; rol geçişi bu nedenle aralıklı olarak geri alınıyordu. Yalnız kimlik anahtarlarında
(`id`, `ids`, `Id`/`Ids` veya `_id`/`_ids` son eki) tam UUID ve 24 hex seed biçimi metin
taramasından ayrılır. Alan adı yasağı önce uygulanır; telefon/e-posta/TC biçimleri kimlik
anahtarında da reddedilir. Serbest metin ve gerekçede istisna yoktur.

## 2026-11-08 · Kayıtta bölüm seçimi ve LinkedIn kapalıyken sebep (P1-02 sözleşmesi)
PM kararı: kullanıcı kayıt sırasında bölümünü seçer. `listSelectableDepartments` oturumdaki e-postanın
alan adıyla eşleşen üniversitenin bölümlerini döner; kişisel e-postalı mezunda alan adı üniversiteyi
göstermediği için bütün bölümler döner ve doğrulama mezun belgesiyle yapılır. İstemci e-posta ya da
üniversite göndermez. LinkedIn anahtarı yoksa giriş seçeneği `enabled: false` ve bir `errorCode`
(`AUTH_PROVIDER_NOT_CONFIGURED`) taşır: ekran düğmeyi gizlemek yerine devre dışı gösterip sebebini yazar.
Başlatma eylemi hedef yolu istemciden almaz (açık yönlendirme yok).

## 2026-11-08 · Hesabım ve doğrulama gezinmesi
Profil sekmesi Hesabım merkezine açılır; doğrulama, e-posta ve çıkış buradan erişilir. Yönetim
bağlantısı yalnız sunucuda yetki korumalarını geçen yöneticilere gösterilir; yönetim sayfası ayrıca
sunucuda korunur. Giriş sonrası hedef ana sayfa kalır, doğrulanmamış üyeye doğrulama kartı gösterilir.

## 2026-11-08 · Better Auth HTTP yüzeyi beyaz liste; giriş sunucu eylemlerinden geçer
Better Auth yüzlerce uç açar (admin eklentisinin `impersonate-user`/`set-role`/`remove-user`, kayıt, parola,
doğrudan `sign-in/magic-link`). Hiçbirine istemciden ulaşılması gerekmez ve doğrudan giriş ucu bizim hız
sınırımızı ve nötr yanıtımızı atlardı. `/api/auth/` altında yalnız kullanıcının bağlantıya tıklamasıyla
tetiklenen üç GET ucu açıktır (`magic-link/verify`, `verify-email`, `callback/linkedin`); gerisi 404. Giriş,
e-posta değiştirme ve çıkış `auth.api` ile sunucu eylemlerinden yapılır. İki kat savunma: HTTP beyaz listesi
VE eklentinin rol sisteminin kapatılması (`adminRoles: []`, tek rol izinsiz): `User.role='admin'` olsa bile
`auth.api.impersonateUser` reddedilir (davranış testi). Bağlantı hataları `/giris?hata=<ErrorCode>`'a çevrilir
(askıdaki kullanıcının 403'ü dahil: Better Auth bu durumda yönlendirme değil JSON verir).

## 2026-11-08 · Hız sınırı: eylem düzeyinde kendi sayacımız, e-posta başına asıl koruma
Better Auth'un yerleşik sınırlayıcısı yalnız HTTP isteklerinde çalışır ve IP'ye dayanır; IP başlığı
taklit edilebilir. Asıl koruma e-posta başınadır (saatte 5 bağlantı: posta bombardımanını keser), istemci
adresi tamamlayıcıdır. Sayaç tek atomik `INSERT … ON CONFLICT` ile sayar (eşzamanlı 20 çağrıdan tam `max`
kadarı geçer, testli), anahtarlar HMAC ile özetlenir. Bedel: bir saldırgan bir kurbanın kotasını (5/saat)
tüketip girişini geciktirebilir; bağlantı 10 dakika geçerli ve test girişi/yönetici yolları ayrı olduğundan
kabul edildi. Better Auth'un kendi sınırlayıcısı da açık (veritabanı depolu) ve açık kalan GET uçlarını korur.

## 2026-11-08 · KVKK veri en azlığı: oturumda IP/user-agent yok, LinkedIn jetonları saklanmaz
Oturum satırında IP ve user-agent tutmak yetki kararına gerekmez; kanca (`sessionCreateBefore`) bunları null
yazar (hız sınırı IP'yi kendi anahtarında özetler). LinkedIn yalnız kimlik kanıtıdır: girişten sonra sağlayıcı
API'sine bir daha gidilmediği için erişim/yenileme/kimlik jetonları ve süreleri hiç saklanmaz
(`accountTokensStripped`). Şifreleyip saklamak (`encryptOAuthTokens`) yerine hiç saklamamak seçildi: sızabilecek
sır yok. Reddedilen: jetonları şifreli tutmak (yalnız ileride sağlayıcı API'si gerekirse).

## 2026-11-08 · Hesap bağlama: güvenilir sağlayıcı listesi boş
Aynı e-postalı LinkedIn hesabı mevcut kullanıcıya YALNIZ sağlayıcı e-postayı doğrulanmış bildirirse bağlanır
(Better Auth varsayılanı); `trustedProviders` boştur, `allowDifferentEmails` kapalıdır. Böylece doğrulanmamış
bir sağlayıcı e-postasıyla başkasının hesabını devralmak mümkün değildir.

## 2026-11-08 · Mezun belgesi: dosya yaşam döngüsü ve işlem sırası
Yükleme: dosya ÖNCE depoya yazılır, sonra kayıt; kayıt başarısızsa dosya geri silinir (artık dosya kalmaz).
Karar: aynı veritabanı işleminde yetki yeniden doğrulanır, belge satırı kilitlenir, üyelik güncellenir, işlem
kaydı yazılır ve dosya SİLİNİR; silme başarısızsa karar geri alınır (karar yazılıp dosya kalması, "dosya karar
anında silinir" kuralını bozardı). Çok nadir ters durum (silme sonrası işlem tamamlanamaz): belge bekleyen kalır
ve dosyası yoktur; yönetici gerekçeyle reddeder, başvuran yeniden yükler. Bekleyen mezun üyeliği yükleme
anında oluşur (öğrenci üyeliği onaya kadar etkin kalır, erişim kesilmez); onayda öğrenci → mezun geçişi
(`applyAlumniTransitionPlan`, giriş yılı öğrenci satırından devralınır), retle bekleyen satır `REJECTED` olup
kapanır ve yeniden başvuru yeni satır açar. Karar e-postası işlemden SONRA kuyruğa verilir (başarısızlığı
kararı etkilemez). Dosya yalnız belgenin bölümünü kapsayan doğrulanmış yöneticiye yetki kontrollü rotadan akar.

## 2026-11-08 · Kayıtta bölüm listesi ve alan adı kuralı
`listSelectableDepartments` oturumdaki e-postanın alan adıyla EŞLEŞEN üniversitenin bölümlerini döner,
eşleşme yoksa (mezun, kişisel e-posta) hepsini (PM kararı). Alan adı eşleşmesi TAM eşleşmedir: kayıtlı alan
adının alt alan adı ya da benzeri (`x.ogr…`, `evil-ogr…`) eşleşmez; başka üniversitenin adresi bu
üniversitenin bölümünü doğrulayamaz. Öğrenci ve personel listesi aynı alan adını içerirse iki rol de
beyan edilebilir. Mezun alan adıyla asla doğrulanmaz.

## 2026-11-08 · Sunucu eylemi gövde sınırı 6 MB
Next.js 16 sunucu eylemleri varsayılan olarak 1 MB gövde kabul eder; 5 MB PDF + çok parçalı form zarfı için
`experimental.serverActions.bodySizeLimit = '6mb'` (`next.config.ts`; testle sabit). Sözleşme sınırı (5 MB)
şema ve servis katmanında ayrıca doğrulanır; gövde sınırı yalnız taşıma tavanıdır.

## 2026-11-08 · Hesap silmede yayınlanmış içerik kullanıcıya sorulur (K-09, P1-03 sözleşmesi)
PM kararı: hesap silinirken kullanıcıya sorulur; varsayılan **yayınlanmış deneyimleri sil**, isterse
**anonimleştirip bırak** (yazar bağı koparılır; hiçbir yanıtta yazar görünmez). Her iki seçenekte oturumlar
düşer, kişisel alanlar anında temizlenir, dosyalar silinir, giriş kapanır; ekran sonuçları seçeneğin altında
açıklar (`ACCOUNT_DELETION_EFFECTS`). Onay: kullanıcı kendi e-postasını yazar. Kullanıcı satırı silinmez,
anonimleştirilir: rıza ve işlem kaydı hukuki kanıt olarak kalır. Gerekçe: KVKK silme hakkı ile platform
içeriğinin sürekliliği arasında seçimi kullanıcıya bırakmak; varsayılan, en çok veriyi silen seçenektir.

## 2026-11-08 · Görünürlük karar tablosu ve iletişim talebi durumları (P1-03 sözleşmesi)
Görünürlük `rules/visibility` karar tablosundadır: sahibi hep tam görür; yönetici yalnız görev ekranında ve
maskeli görür; `PRIVATE` onaylı iletişim talebiyle de açılmaz; dışarıdakine hiçbir alan dönmez. İletişim
talebinde ret gerekçesi yoktur (talep edene neden söylenmez); başkasının talebine erişim `RESOURCE_NOT_FOUND`
döner (varlığı sızmaz). Onaylı talep de “açık” sayılır: aynı ikili için yeni talep ancak kapanınca açılır.

## 2026-11-08 · KVKK sözleşmesinde çıktı ve SQL sınırları
PostgreSQL CHECK, NULL sonucu reddetmez: iletişim alanları açıkça NULL dışlanarak ve tek boyut
şartıyla korunur. Onaylı olmayan talep ya da talepte istenmeyen alan çıktıdaki `revealed` içine
giremez. JSON veri dökümünde talepler yalnız kendi skaler alanlarını taşır; genel nesne şeması
karşı tarafın e-posta/telefon nesnesini kabul edebildiği için kapalı bir şemaya daraltılır.
Bu sınırlar servis kartında da zorlanır; sözleşme doğrulaması yetkilendirmenin yerini almaz.

## 2026-11-08 · KVKK servisi: hız sınırları, hesap silmede anonimleştirme ve dosya silme (P1-03 servisi)
Uygulama hız sınırları yeni tablo yerine Better Auth'un `RateLimit` tablosunda, `app:` önekli anahtarla ve
tek atomik SQL'le (sabit pencere) tutulur: iletişim talebi günde 10, veri dökümü saatte 5, hesap silme
denemesi saatte 5. Hesap silmede kullanıcı satırı anonimleştirilir (ad yer tutucu, e-posta
`deleted-<id>@deleted.invalid`, telefon/görsel boş): rıza ve işlem kaydı kanıt olarak bağlı kalır, eski
e-postayla bu hesaba giriş yolu kalmaz. Bekleyen belge dosyası varken dosya silme bağlı değilse işlem hiç
başlamaz. Depolama adaptörü bağlıdır; dosyalar commit öncesinde idempotent silinir. Silme hatasında
hesap ve belge anahtarları rollback ile korunur; tekrar denenebilir. Kısmi dosya silinip commit
başarısız olursa bekleyen belge yeniden yüklenebilir (belge kararıyla aynı dış sistem sınırı). İletişim talebinde yalnız “onaylı
talebe açık” alan istenebilir (PRIVATE kimseye açılmaz, MEMBERS zaten görünür).

## 2026-11-08 · E-posta giden kutusu: işlemli kayıt, sınırlı taşıma
EmailLog ve pg-boss işi aynı PostgreSQL işleminde eklenir; idempotency anahtarı için transaction
kilidi hem eşzamanlı istekleri hem worker teslimlerini sıralar. Şablon metnini çağıran hazırlar;
worker yalnız taşır. EmailLog gövde/adres içermez; pg-boss yükleri kısa süreli saklanır ve ham
SMTP yanıtları kaydedilmez. Geçici hatalar iki kez yeniden denenir; terminal broker hataları
ayrı kuyrukla kalıcı, gövdesiz kayda dönüşür.

SMTP dış sistemdir: sağlayıcı kabulünden hemen sonra süreç/bağlantı kaybolursa yerel SENT kaydı
commit olmadan kalabilir. Bu dar belirsizlikte yeniden deneme çift teslim üretebilir; Message-ID
idempotency anahtarının sabit özetinden üretilir ama SMTP genelinde kesin tek teslim garantisi
vermez. Bu adım normal yinelenen çağrıları ve kayıtlı SENT teslimlerini engeller; böyle bir garantiyi
varmış gibi sunmaz. Sağlayıcı düzeyinde idempotency API'si P1-18 sağlayıcı kararıyla değerlendirilir.

## 2026-11-08 · Hesap silme ve belge yükleme aynı kullanıcı kilidini paylaşır

Hesap silme kullanıcı satırını işlem başında kilitler, silinme işaretini koyar ve belge anahtarlarını
kilit altında toplar; işlem sonrasında kalan kayıtlı anahtarları yeniden tarar. Belge yükleme de aynı
kullanıcı satırını kilitleyip silinmiş hesabı reddeder ve önceden yazılan dosyayı temizler. Böylece
silme sürerken başlayan yükleme silinmiş hesaba belge kaydı ve artık dosya bırakamaz.

## 2026-11-08 · Giriş ekranında odaklı düzen (PM ekran turu kararı)
Giriş ve e-postanı kontrol et sayfalarında uygulama alt gezinmesi/yan menü yerine logo ve içerik
vardır. LinkedIn yapılandırılmamışsa düğmesi ve ayraç gösterilmez; açıkken formun üstünde ikonlu
ikincil düğmedir. E-posta sözcüğü bölünmez, alan ipucu öğrenci/akademisyene üniversite,
mezuna kişisel adresini önerir; sabit üniversite alan adı arayüze yazılmaz.

## 2026-11-08 · KVKK ekranında onay kapısı ve hukuki taslaklar
Giriş sonrası ana sayfa, hesap ve doğrulama ekranları sunucunun rıza durumundaki `blocking`
sonucuyla onay adımına gider; ekran rıza/yetki kuralını tekrar hesaplamaz. Zorunlu onaylar ilk
kayıtta ve yeni sürümde boş başlar; aktarım rızası isteğe bağlıdır. Hukuki sayfalar mevcut
taslaklardan gelir, K-03 yer tutucusu ve hukuk onayı durumu açıkça gösterilir. Rızalar otomatik
verilmez; ekran kanıtı aracının test girişi de onay adımında durabilir.

## 2026-11-08 · P1-04 profil tamamlama ve pilot etiketler (PM kararı)

Profil yüzdesi kullanıcıya uygulanabilir adımların eşit ağırlıklı oranıdır; açık olmayan mentor adımı
paydaya ve eksiklere girmez. Rol ve bölüm beyanı zorunludur, diğer adımlar atlanabilir ama atlananlar
eksik sayılır. CV adımı P1-06'da paydaya eklenir. İlgi ve hedef etiketleri pilot için sabit seed ile
başlar, sonraki aşamada değiştirilebilir. Profil verisi P1-04 servisinde hesap silme/anonimleştirme
ve yalnız kendi verisini içeren veri dökümü akışlarına bağlanır.

## 2026-11-08 · P1-04 açık “atla” biçimi (PM kararı)

Atlanabilir adımın durumu `COMPLETED | SKIPPED | PENDING` olarak saklanır; “tercih etmedim” (`interested:
false`) bir cevaptır, atlama değildir, boş seçim de kaydetme sayılmaz. Atlama kayıtlı veriyi silmez ama
adım yüzdede eksik kalır; ilerleme noktası kalıcıdır. Rol ve bölüm adımı atlanamaz; ilk girişi bitirmek
kalan bekleyen adımları atlanmış sayar. Gerekçe: ekran ile servis aynı ayrımı tek yerden okur ve sonradan
“eksik adımı tamamla” daveti yalnız gerçekten atlananı hedefler.

## 2026-11-08 · P1-04 profil yazımı ve KVKK yaşam döngüsü

İlk giriş kayıtları hesap silmeyle aynı kullanıcı satırını kilitler ve hesap durumunu kilitten sonra
yeniden okur; böylece eşzamanlı kayıt silinmiş hesaba profil bırakamaz. Profil yayınlanmış içerik
değildir: K-09'un iki seçeneğinde de profil ve etiket ilişkileri silinir, ortak sözlük kalır. JSON dökümü
yalnız kullanıcının kendi profilini açık alan seçimiyle içerir. Mentor isteği bir tercihtir, üyeliği
doğrulamaz ve etkin mentor profili açmaz. P1-07 deneyim verisi gelene kadar öğrencinin mentor adımı
güvenli biçimde kapalıdır; sınıf düzeltmesi sunucudaki üyelikten hesaplanır.

## 2026-11-08 · CV hattı: kullanıcıya bağlı tablolar, sağlayıcıdan bağımsız LLM
CV'den gelen kalemler (eğitim, pozisyon, dil, sertifika, beceri) `Profile`'a değil doğrudan `User`'a bağlıdır:
P1-05'in bağımlılığı P1-03'tür, `Profile` P1-04'te gelir ve iki adım birbirini beklemesin. Beceri, `data.md`
taslağındaki `Tag(SKILL)` yerine `Skill` sözlüğü + `UserSkill` olarak kuruldu (şirket/unvanla aynı eşleme yolu;
birleştirme TD-010). LLM sağlayıcısı K-04'te açık olduğundan arayüz yalnız PDF, talimat ve JSON Şeması alır, ham
`unknown` döner; doğrulama servistedir. Sahte adaptör `local`/`test`'te çalışır ve `prod`'da env doğrulamasını
düşürür. Reddedilen: sağlayıcı SDK'sına bağlı arayüz (K-04 cevabı hattı yeniden yazdırırdı).

## 2026-11-08 · CV önerisi yalnız açık kararla yazılır
Fark üç sonuç verir: yeni, değişen, çakışan (elle düzeltilmiş kalem). Uygulama yalnız kullanıcının kalem kalem
kabul ettiği anahtarları yazar; çakışan kalem ayrıca `overwriteMine` ister; kullanıcı öneriyi onay ekranında
düzeltirse kalem "elle düzeltilmiş" olur ve sonraki CV'de çakışma olarak çıkar. CV'de olmayan değer fark sayılmaz
(eksik bilgi profildekini silmez). Kalem anahtarı yalnız öneriden türer; profil/CV değişmişse karar reddedilir
(`CV_REVIEW_STALE`) ve hiçbir şey yazılmaz. Sözlükte eşleşmeyen değer yalnız kullanıcı onaylayınca yönetici
kuyruğuna girer (atılan CV kuyruğu kirletmez).

## 2026-11-08 · CV yükleme sınırları ve saklama
Sayfa sayımı bağımlılıksız ve sezgiseldir (sayfa nesneleri ile `/Pages` `/Count`'unun büyüğü; sıkıştırılmış nesne
akışları açılır, ad kaçışları çözülür); asıl maliyet sınırı 5 MB + günlük sınır + sağlayıcı harcama sınırıdır.
Günlük hak yalnız doğrulamayı geçen yüklemede harcanır (sabit 24 saatlik pencere, mevcut sayaçla). Kullanıcı başına
tek işlenen ve tek onay bekleyen CV vardır (kısmi benzersiz indeks); yeni yükleme eski bekleyen sonucu atar. Yurt
dışı rızası hem yüklemede hem iş başında okunur. Son uygulanan CV dosyası kalır; uygulamada/atmada eski dosyalar,
hatada ise dosya hemen silinir; açık inceleme talebine bağlı dosya silinmez (kayıt kancası `CV_FILE_HOLDS`).

## 2026-11-08 · Deneyim görünürlüğü ve anonim çıktı sınırı (K-07, P1-07)

PM kararı: yayınlanmış içerik üniversitedeki tüm doğrulanmış üyelere görünür; bölüm/fakülte ayrımıyla
kısıtlanmaz ve başka üniversiteye açılmaz. Moderasyon kapsamı yazım anındaki bölüme göre korunur.
Anonim deneyimde yazar kendi listesi ve moderasyon dahil hiçbir çıktı şemasına girmez; eski veri
belgesindeki moderatör istisnası kaldırıldı. Depodaki yazar bağı sahiplik/hesap silme içindir; K-09
anonimleştirmede yayınlanmış içerikte boşaltılabilir. Şikâyetin raportörü de çıktıya taşınmaz.

Sözleşme eksik taslağı tür bazlı tam şablondan ayırır; tür değişince ilgisiz alanlar reddedilir.
Yayın/ret kararına ait alanlar SQL CHECK'le birlikte tutulur; yayınlama yetkisi ve durum geçişleri
servis kartında zorlanır. CV davetinin isteğe bağlı Position kimliği yalnız girdidedir; sahipliği
P1-05/06 bağlandığında sunucuda doğrulanır. Arama vektörü ve sözlük FK'sı P1-08'e bırakıldı.

## 2026-11-08 · Arama: ASCII katlamalı çift indeks ve sözcük bazlı yazım hatası toleransı
“ISTANBUL” tr-TR kuralıyla “ıstanbul” olur ve “İstanbul” kaydını bulamazdı; kullanıcı ise noktasız I'yı da noktalı
yazar. Bu yüzden üretilmiş sütun her alanı hem tr-TR küçük harf + Türkçe gövdeleme hem ASCII katlanmış basit sözlükle
indeksler (işlevler yerelden bağımsızdır; `lower()` veritabanı yerel ayarına bağlı olurdu). Yazım hatası toleransı
tüm sorgu üzerinde değil SÖZCÜK başınadır: tüm sorguya benzerlik “marker staj” gibi sorguda tek ortak sözcükle her
şeyi eşleştiriyordu. Gövde metninde yazım hatası aranmaz (ağır ve gürültülü); şirket, şehir, ülke ve tür adı
üzerinde yapılır. Sektör süzgeci şirket sözlüğü üzerindendir (`companyId` → `Company.sectorId`); şirketi sözlüğe bağlı olmayan deneyim sektör süzgecinde çıkmaz.
Yazarı silinmiş, askıdaki ya da yazar bağı kopmuş (K-09 anonimleştirme) deneyim içeriği korur ama yazarsız görünür.


## 2026-11-08 · İlk giriş adımlarına dönüş

Hesabım'daki Profilim / Başlangıç adımları satırı ilk giriş tercihlerini yeniden açar;
atlanan uygulanabilir ilk adım öne gelir. Geri düğmesi kullanıcıyı önceki uygulanabilir
adıma taşır ve bu oturumda seçilmiş değerleri korur. Gerekçe: atlanan seçimler sonradan
tamamlanabilir ve kullanıcı adımlar arasında veri kaybetmeden gezinebilir.

## 2026-11-08 · Tur düzeltmesi: dönüş yolu, yönetimde rıza, geliştirme günlüğü (PM kararı)

Faz 1 ekran turunun güvenlik/KVKK bulguları için:
- Oturumsuz kullanıcı hata ekranı yerine girişe yönlenir; gitmek istediği yol `?donus=` ile taşınır ve
  yalnız site içi göreli yol kabul edilir (açık yönlendirme yerine sessizce ana sayfa).
- Rıza kapısı yönetim sayfalarını ve eylemlerini de kapsar; kontrol yetkiden sonradır.
  Deneyim moderasyonunda kuyruk, şikâyet listesi, kararlar ve yalnız moderatör yetkisiyle
  görülen detaylar da bu kapıdadır; yazarın kendi kaydına ve üyenin normal yayın erişimine ek kısıt getirilmez.
- `next dev` günlüğünde sunucu eylemi argümanları ve istek URL günlükleri kapalıdır; URL’lerde kodlanmış kişisel veri bulunabilir. Telefon testi geliştirme
  sunucusuyla yapıldığı için geliştirme günlüğü de kişisel veri kuralına tabidir.
- İletişim hedefi önizlemesi talep edilemeyen her hedefe aynı yanıtı verir.

## 2026-11-08 · Deneyim servisi: anonim çıktı, atomik moderasyon ve K-09

Detay, deneyimlerim ve moderasyon kuyruğu tek kapalı çıktı dönüştürücüsünden geçer; anonim yazar
kimliği audit metadata'sına da girmez. K-07 sorgusu doğrulanmış etkin üyeliğin üniversitesine bakar;
yetkili moderatör kendi yönetim kapsamını kullanır. Yazım anındaki bölüm sonradan değişmez.
Deneyim/şikâyet işlemleri User → Experience kilit sırasını hesap silmeyle paylaşır; hesap durumu ve
yetki işlem içinde güncel veriden tekrar okunur. Karar ile audit aynı transaction'dadır.

Yayınlanmış deneyim doğrudan düzenlenmez; ret sonrası düzenleme taslağa döner ve yeniden moderasyon
ister. Şikâyet DB sayacı 10/24 saat ve tek açık kişi/hedef kaydıyla sınırlıdır. K-09'un iki seçiminde
kişisel/yayınlanmamış içerik ve kişinin şikâyet metinleri silinir; anonimleştirme yayınlanmış deneyimde
yazar bağını koparır. Zorunlu temizleme işleyicileri ek test/özellik işleyicileriyle devre dışı kalmaz.
Kendi JSON dökümü deneyimleri bütün durumlarıyla içerir; başka kullanıcının deneyimi/kimliği eklenmez.
K-08 artık yalnız kullanıcının kendi yayınlanmış deneyimlerini sayar; sınıf eşiği ayrıca korunur.

## 2026-11-08 · CV iş denemelerinin nesli ve son dosyanın korunması

Aynı CV işi yeniden teslim edilirse attempts sayacı atomik UPDATE RETURNING ile deneme nesli olur;
sonuç/yeniden deneme yalnız o nesli günceller. Hata temizliği satırı kilitleyip güncel durum/nesli
kontrol etmeden PDF silmez: eski işin geç hatası yeni PARSED/APPLIED dosyasını yok edemez. Onaylanan
ad düzeltmeleri mevcut eğitim/dil/sertifika kalemlerine de uygulanır; CV yazımı User kilidi altında
kanonik askı/silinme kontrolünü yeniden yapar. Çıktı üst sınırı UTF-8 baytlarıyla ölçülür.

## 2026-11-08 · Deneyim ekranları: rotalar ve anonimlik sınırı (P1-07)

Deneyim yazma ve yönetimi `/deneyimlerim`, `/deneyim/yeni`, `/deneyim/[id]` (+ `/duzenle`) ve
`/yonetim/deneyimler` altındadır; `/deneyimler` yolu P1-08 akışı için boş bırakıldı. Form alanları tür
şablonundan okunur (`experienceTemplateSchema`): sözleşme değişince ekran kendiliğinden değişir, tür değişince
yeni türde sorulmayan alan içeriğe girmez ve kullanıcıya söylenir. Anonim deneyimde ekran yazar bilgisini hiç
çizmez; anonim yanıtta yazar alanı olmadığı için sahibin kendi anonim deneyimini şikâyet edememesi kullanıcının
kendi listesinden anlaşılır (ilk 50 yayınlanmış kayıt; kaçırılırsa yalnız fazladan bir düğme görünür, yetki
sunucudadır). Moderasyon kuyruğu içeriği açılır bölümde gösterir; karar ve şikâyet çözümü gerekçeli penceredir.

## 2026-11-08 · Yönetim paneli: kapsam, askı ve toplu rapor kuralları
Askıya alma Better Auth ban alanlarına yazılır ama eklentinin HTTP ucu kapalı olduğundan kendi servisimiz yazar (oturumlar
aynı işlemde silinir). Askı hesap geneli olduğu için hedefin bütün etkin üyelikleri yöneticinin kapsamında olmalıdır; aksi
halde yalnız sistem yöneticisi yapar. Yetkili kullanıcıyı yalnız sistem yöneticisi askıya alır (bölüm yöneticisi
üstünü susturamasın), kimse kendi hesabı/yetkisi üzerinde işlem yapamaz ve son sistem yetkisi kaldırılamaz. Mezun
istihdam raporu ve Excel yalnız toplu sayı verir: kişi satırı yok, yalnız sözlükle eşleşen adlar, üç kişiden küçük
gruplar bastırılır — serbest metin ve tek kişilik gruplar kimliği ele verirdi. Excel `.xlsx`tir (Türkçe karakterler için
UTF-8, CSV'nin BOM sorunu yok). Sözleşme iki dosyadır: panel sorguları (W2) ve kullanıcı/yetki eylemleri.

## 2026-11-08 · Yönetici atama/kaldırma tek kilitle sıralanır; üyelik düzeltmede geçmiş korunur
İki sistem yöneticisi aynı anda birbirini kaldırırsa yetki yüklemesi ve yazma sıralanmadığında ikisi de başarılı olup
sistemde yönetici kalmayabilirdi. Atama/kaldırma tek bir tavsiye kilidiyle sıralanır ve yetki kilitten SONRA yüklenir:
ikinci istek güncel durumda yetkisizdir. Üyelik düzeltmede bölüm/rol değişirse eski satır silinmez, kapatılır ve
yöneticice doğrulanmış yenisi açılır; yalnız yıl düzeltmesi yerinde yapılır. Bekleyen/reddedilen üyelik düzeltilmez
(kendi akışı vardır: belge onayı/ret); düzeltme rolün yıl kısıtlarına (öğrenci giriş, mezun mezuniyet, akademisyen
hiçbiri) uymak zorundadır. Rol düzeltmesinde mentor uygunluğunun yeniden hesabı bu adımda yoktur: mentor profili
yetki anında okunur, K-08 eşiği yalnız mentor olma isteğinde denetlenir.

## 2026-11-08 · Yönetim sözleşmesinde değer maskesi ve açık onay

Maskeli telefon/e-posta çıktı alanları maske biçimini doğrular; yalnız alanı masked diye adlandırmak ham
veri sızıntısını engellemez. P1-11 kartına göre yıkıcı/yetki değiştiren kullanıcı işlemleri açık
confirmed:true ister; askı kaldırma da gerekçelidir. Sözlük silme ve eşleşmeyeni atmada onay/gerekçe
sözleşmede zorunludur. Excel bağlantısı yalnız filtre şemasından geçen alanları taşır; kişisel ya da
bilinmeyen URL parametresi eklenmez. Bu alanlar ekranın onay penceresi ile sunucu doğrulamasını bağlar.

## 2026-11-08 · Profil içeriği: beceri = Tag, görünürlük sunucuda, bağlantılar izinli listeyle
Beceri modeli (TD-010) PM kararıyla `Tag` (tür SKILL) + kullanıcı-etiket bağıdır; böylece benzer yol önerisi ve dizin
tek sözlükle çalışır. Serbest yazılan beceri normalleştirilip kişisel etiket (`curated = false`) olarak açılır,
yönetici kuyruğuna düşer ve başkalarına ASLA önerilmez (başkasının metni sızmasın); hesap silinince ya da son bağı
kalkınca silinir. Eski `UserSkill` verisi taşındı, tablo daraltma migration'ına bırakıldı (TD-013). Başkasının
profilinde gizli alan yanıttan çıkarılır, `null` yazılmaz (anahtar bile sızdırmaz); hedef silinmiş/askıda/doğrulanmamış
ya da ortak üniversite yoksa varlığı sızmayan `RESOURCE_NOT_FOUND`. Sosyal bağlantılar yalnız `https` ve sabit alan adı
listesindedir (sorgu/parça atılır, IDN/alt alan benzerleri geçmez); saklı veri okunurken de yeniden doğrulanır.
CV onayına başlık/özet/şehir kalemi eklendi (bağlantı ve iletişim bilgisi LLM'den alınmaz); elle yazılan alan
çakışma olarak sorulur. "Reddet" ayrı eylem değildir: kalem için karar vermemek yazmamaktır (onaysız yazma yok).
Tamamlama göstergesi okuma anında hesaplanır (ilk giriş adımları + başlık/şehir, eğitim, ≥ 3 beceri, uygulanmış CV).

Kişisel beceri koruması yalnız yeni öneri ucunda değil ilk girişin eski SKILL liste ucunda da
uygulanır. LinkedIn kullanıcı adı yüzde kodlaması çözüldükten sonra tek ad olarak doğrulanır;
kodlanmış ayraç/kontrol ve bozuk/çift kodlama profil yolu olamaz. Beceri migration'ının geri
alması önce yeni becerileri eski modele taşır, önceki kurallı etiket/bağları korur. Yeniden
uygulama görünür adı kaybetmez ve kurallı etiketi kişisele düşürmez.

## 2026-11-08 · Yönetim yazımları yetki iptali ve hesap silmeyle sıralanır

Askı ve üyelik düzeltmesi de atama/kaldırmanın aynı tavsiye kilidini alır; güncel yetki
kilitten sonra okunur. Böylece yetkisi kaldırılan yöneticinin bekleyen yazımı sonradan
uygulanmaz. Aktörün kullanıcı satırındaki paylaşım kilidi askı/silmeyle yetki okumasını
sıralar. Hedef kullanıcı kilidi atama ve üyelik düzeltmesinden önce alınır; hesap silme ve
mezun geçişiyle ortak sıra User → Membership'tir. Silme ile yarışan atama silinmiş hesapta
etkin yetki bırakamaz ve ters satır kilidi sırası oluşmaz.

## 2026-11-08 · Yönetim paneli servis payı: eşleşmeyen değer çözümü, istihdam raporu, Excel
`UnmatchedValue.dismissedAt` (ekleyici migration): "at" kararı sütunla tutulur; çözülmüş ya da atılmış değer yeniden
gelirse yalnız sayaç artar, kuyruk yeniden açılmaz (CHECK: ikisi birden olamaz). "Bağla" değeri kaydın takma adı yapar ve
sözlük bağı boş profil kalemlerini bağlar (kalem metni değişmez; tarama pilot ölçeğinde 5.000 pozisyonla sınırlıdır, kalanı
sonraki CV ile bağlanır). Sektörde takma ad yoktur: sektöre "bağla" geçersiz, "yeni kayıt" geçerlidir. Sözlük yazmaları tür
başına danışma kilidiyle (`pg_advisory_xact_lock`) serileşir: ad/takma ad çakışma denetimi yarış altında da doğrudur;
kilit sırası her yerde tür kilidi → satır kilididir. Silinen kayda bağlı eşleşmeyen değerler kuyruğa döner.
İstihdam raporu: kişi başına tek temsilci pozisyon (güncel > en son biten), yalnız sözlükle eşleşen adlar; küçük gruplar
(< 3) `Diğer`'de birleşir, o da < 3 ise hiç gösterilmez. Excel için ExcelJS kullanıldı (`docs/engineering.md` yığınında,
onaylı); dosya bellekte üretilir, işlem kaydı ve hız sınırıyla aynı işlemdedir. Kullanıcı aramasında `LIKE` özel karakterleri
kaçırılır (Prisma `contains` kaçırmaz).

Panelde SKILL kullanım sayısı ve bağlama `Tag(SKILL)`/`ProfileTag` üzerinden yürür; eski
`UserSkill` aktif kullanım sayılmaz. Profil yazımıyla aynı etiket anahtarı kullanılır; kişisel
bağlar kurallı etikete çiftlemeden taşınır, yeniden adlandırma bağları korur, sözlük silinince
kullanıcının metni kişisel beceri olarak kalır. Excel rotası sayfa kapısına güvenmez: yetki
sonrası zorunlu onay transaction içinde, hız sayacı ve dosyadan önce doğrulanır. Audit okuması
eski metadata'nın iç içe değer/anahtarlarında da kişisel veriyi gizler. Üyelikler yetki
hesabından önce sunum amacıyla kesilmez; eski ama etkin kapsam üyeliği kaybolmamalıdır.

## 2026-11-08 · Mentor dizini: görünürlük, müsaitlik ve benzer yol kuralı (P1-09)
Dizinde yalnız görünür mentor vardır: etkin `MentorProfile`, silinmemiş ve askıda olmayan hesap, doğrulanmış etkin
üyelik, arayanla aynı üniversite (K-07); arayan kendini görmez. Süzgeçler yalnız daraltır, kapsam oturumdan gelir.
"Deneyim türü" süzgeci yalnız ADLI yayınlanmış deneyime bakar: anonim deneyim mentoru süzgeçle de ele vermez.
Müsaitlik tek kuralda (`rules/mentorAvailability`): "müsait değilim" (`pausedUntil` gelecekte) ve bu ayki kapasitenin
dolması; kapasite 0 olan mentor doludur. Doluluk veritabanı süzgecinde değil bellekte hesaplanır (kaynak enjekte edilir),
bu yüzden "yalnız müsait" sayfalaması kapasite süzgecinden SONRA yapılır; tarama pilot ölçeğinde 500 mentorla sınırlıdır.
Onaylı randevu sayacı P1-10'a kadar 0 döner (`services/mentor-load.ts`).
"Sana benzer yol izleyenler" (`rules/similarity`, saf): sektör, ilgi, beceri, hedef, bölüm örtüşmesi puanlanır; en az bir
GÜÇLÜ gerekçe (sektör/ilgi/beceri) şarttır, yalnız ortak hedef/bölüm öneri sebebi değildir. Gerekçe değerleri yalnız iki
tarafın da sahip olduğu öğelerdir; öneri havuzu yalnız müsait görünür mentorlardır; en çok 5. Profilden giriş noktaları
yalnız uygunluk bayrağı döner (randevu P1-10, CV incelemesi P1-15).
`Profile.completionScore` tek kaynak: `loadProfileCompletion`/`syncCompletionScore` (`services/profile.ts`) profil
sayfasındaki yüzdeyle aynı işlevdir; profil içeriği, ilk giriş adımı ve CV uygulama yazımları aynı işlemde günceller.
İlk giriş ekranının kendi yüzdesi (yalnız ilk giriş adımları) ayrı bir göstergedir. Üyelik doğrulaması gibi profil dışı
değişimler skoru bir sonraki profil yazımında yansıtır; okuma yolundaki yüzde her zaman güncel hesaplanır.
Pilot sözlük seed'i (TD-011, PM onaylı): sektör 10, unvan 15 (takma adlı), beceri 14; şirket yazılmaz (eşleşmeyen
kuyruğundan gelir). Tekrar koşulabilir; var olan kayda dokunmaz, başka kaydın takma adıyla çakışan takma adı atlar.

## 2026-11-08 · Üretilmiş arama sütunları ve GIN indeksleri şemada modellenir
`prisma migrate dev`, şemada olmayan GENERATED ALWAYS arama sütunları (`Experience.searchVector`/`searchKeys`) ve 6 GIN
indeksi için sonraki her migration'a yanlış `ALTER`/`DROP INDEX` yazıyordu; uygulanırsa arama bozulurdu. İndeksler
`@@index(type: Gin, ops: raw("gin_trgm_ops"))`, sütunlar `@default(dbgenerated())` ile modellenince `migrate diff` boş
çıktı. Bedel: `searchKeys` istemcide sıradan `String?` görünür; Prisma istemcisinde global `omit`
(`src/lib/prisma-options.ts`) ile hiçbir sorguda varsayılan dönmez, ham SQL arama yine okur (`searchVector`
`Unsupported` olduğundan istemcide zaten yoktur). Migration bekçi testi (`prisma/migration-guard.test.ts`) ikinci kemer
olarak kalır. Reddedilen: yalnız elle düzeltme notu (insan hatasına açık).

## 2026-11-08 · Bildirim tercihleri ve yıllık doğrulama (P1-12)

Zorunlu hesap/güvenlik iletileri kapatılamaz; diğer türler varsayılan açık olup hem kuyruğa alınırken hem de teslimden
önce güncel tercihle denetlenir. İşler İstanbul saatiyle günlük çalışır ve dönem/olay anahtarıyla yinelenir. Öğrenci
posta geçişi için doğrulanmış üyeliğin üniversitesindeki öğrenci alan adı ve mevcut sınıf hesabının dördüncü yılı
kullanılır. Mezun yanıtları seçime bağlı HMAC, 30 günlük süre ve veritabanında koşullu tek kullanım taşır; kimlik
oturumdan doğrulanır. E-posta tarayıcılarının bağlantıyı açması yanıt kaydetmez: kullanıcı ayrıca onaylar. Jeton URL
parçasında taşınır (sunucu istek günlüğüne gitmez); e-posta ile açılan farklı sekmeden dönüş için tarayıcıda geçici tutulur ve sonuçta silinir.
Bağlı olmayan mezun belgesi artıkları, yeni yükleme olasılığına karşı en az bir saat sonra taranır.

## 2026-11-08 · Kullanım metrikleri: kişisel veri içermeyen olay, bastırılmış panel (P1-13)
Kendi `Event` tablomuz; üçüncü taraf analitik yok. Kişisel veri koruması üç katmanlıdır: tür başına `strict` Zod şeması (serbest
metin alanı hiç yok, arama olayında yalnız süzgeç TÜRÜ ve sonuç kovası), veritabanı CHECK'i (düz nesne, kısa, `@`/uzun rakam
yok) ve panelde küçük hücre bastırma (ayrı kullanıcı < 3 → `OTHER`, o da < 3 ise gizli). Olay yazımı işlem dışından, ateşle-ve-unut
yapılır: başarısız ekleme açık işlemi bozmaz ve hata kullanıcı akışına yansımaz; profil eşiği olayı yazım işlemi bittikten sonra
önceki/sonraki skor karşılaştırmasıyla bir kez yazılır. Rol ve bölüm olay anındaki birincil üyelikten (akademisyen > mezun >
öğrenci) anlık görüntü olarak saklanır; sonradan rol değişse de geçmiş sayı kayar. Anonim deneyim yayın olayı kullanıcıya,
role ve bölüme bağlanmaz (anonimlik sızmasın); küçük hücre gizleniyorsa tür toplamı da gizlenir. Saklama: hesap silmede `userId` hemen,
24 ay sonra `detachOldEvents` ile kopar (zamanlı iş TD-014). Panel kapsamı `admin-access` yardımcılarıyla yüklenir (yetki işlemin içinde yeniden okunur). Excel ExcelJS ile (#32 ile aynı sürüm), `DATA_EXPORT` kaydı hedefi `USAGE_METRICS`.



### P1-13 bağımsız inceleme düzeltmesi

Panel ve Excel işlemleri işlem içinde zorunlu rızayı kontrol eder. Gizlenen küçük hücre varsa tür toplamı da gizlenir;
böylece gösterilen hücrelerin toplamdan çıkarılmasıyla küçük grubun sayısı açığa çıkmaz. Olay yazımı kullanıcı satırıyla
silinmeye karşı sıralanır ve silinmiş hesap tekrar bağlanmaz; eşzamanlı profil eşiği yazımları tekilleştirilir. CV uygulamasında eşik için skorlar işlem içinde alınır; işlemden sonra başarısız ek sorgu kullanıcıya yanlış hata döndürmez.

## 2026-11-08 · Randevu motoru: veritabanı kısıtı, takvim süpürmesi, kapasite tanımı (P1-10)
Çakışma kuralı iki exclusion constraint'tir (mentor ve öğrenci için, yalnız `REQUESTED`/`CONFIRMED`) ve aynı öğrencinin aynı
mentora yanıt bekleyen tek talebi kısmi benzersiz indeksle sınırlanır; servis önce slotu yeniden üretip doğrular, eşzamanlı
yarışta kaybeden `APPOINTMENT_SLOT_TAKEN` alır. Onayda kapasite, mentor profili satırı kilitlenerek serileştirilir: kapasite 1
iken eşzamanlı iki onaydan yalnız biri geçer. Kapasiteyi `CONFIRMED`, `COMPLETED` ve `NO_SHOW` harcar (İstanbul takvim ayı);
dizin ve randevu aynı tanımı kullanır (`services/mentor-load.ts`). Zaman aşımı D11: talepten 72 saat sonra ya da başlangıçtan
12 saat önce, hangisi erkense; süpürme ve yanıt satır kilidiyle yarışır, tek sonuç doğar.
Takvim çağrısı istekte değil `appointment.sweep` süpürmesinde yapılır: dış servis çökse de onay bozulmaz, en çok 3 deneme,
sonra (ya da adaptör kapalı / yurt dışı aktarım rızası yok) `calendarFailedAt` dolar ve mentor linki elle ekler. Gerçek Google
adaptörü kullanıcı onayını bekler (E4); arayüz, sahte adaptör ve elle link yolu tamamdır. Bildirimler commit sonrası, en iyi
gayretle ve idempotent anahtarla e-posta kuyruğuna gider (e-posta hatası randevuyu geri almaz). Hesap silmede açık randevular
sistem iptali olur ve kişisel serbest metin temizlenir. Bulgu (düzeltildi): `.ics` metin kaçışında `\;` yanlışlıkla `;`
yazılmıştı (testin beklentisi de aynı hatayı taşıyordu); mutasyon testi yakaladı.


### P1-10 incelemesi: randevu yazımında güncel hesap ve sınırlı takvim denemesi

Randevu mutasyonları yetki okunmadan önce User satırını paylaşılmış kilitle tutar; talep iki tarafı kimlik sırasıyla kilitler. Böylece askı/hesap silme yazımı beklenirken eski yetkiyle işlem tamamlanmaz ve karşılıklı taleplerde ters kilit sırası oluşmaz. Kapasite için MentorProfile, durum için Appointment kilidi korunur. Üst üste binen takvim işleri deneme hakkını satır kilidi altında ayırır; toplam üç hakkın üstüne çağrı yapmaz. Dış çağrı transaction dışında ve aynı iş anahtarıyla idempotent kalır. Hesap silme, kişinin daha önce yazdığı iptal gerekçesini de temizler; ICS metninde CR/LF'nin her biçimi kaçırılır.

Randevu talebinde slotun zaman/biçim geçerliliği doluluk süzülmeden doğrulanır; dolu geçerli slotun son kararı exclusion constraint'e bırakılır. Böylece kazanan önce commit ettiğinde de, çağrılar aynı anda yazdığında da kullanıcıya aynı SLOT_TAKEN sebebi döner; liste dolu slotları göstermemeye devam eder.

Bağımsız worker React server koşuluyla çalıştığından randevu e-posta kataloğundaki basit adlandırılmış alanlar React/Next içe aktarmadan doldurulur. Randevunun kullandığı profil kuralı da oturum bağlayan permissions giriş noktası yerine doğrudan actor/guards yardımcılarını alır. Böylece takvim süpürmesi e-posta worker'ının başlamasını engellemez; ayrı Node sürecinde gerçek iş modülü içe aktarma ve metin üretimi testlidir.

## 2026-11-08 · Görüşme sonrası yanıt ve güvenilirlik (P1-14)

PM kararı: son 12 ayda `COMPLETED` ve `NO_SHOW` sayılır; iptaller ve geri bildirim verme oranı paydaya girmez. Üçten az
görüşme Yeni, en az üçte katılım oranı %80 veya üzeri Güvenilir, diğerleri Dikkat'tir; kullanıcıya sayı ile nedeni
gösterilir. Gerçekleşme için iki tarafın olumlu yanıtı gerekir; mentor öğrencinin katılmadığını bildirirse `NO_SHOW`
olur. Her taraf yalnız bir kez yanıtlar ve diğer tarafın özel notu veri dökümüne girmez.

### CV incelemesi · talep sınırı ve dosya ömrü

Mentorun aylık sınırı İstanbul takvim ayındaki oluşturulmuş talepleri sayar; kapanmış talepler de o ayın kapasitesini tüketir. Mentor ve öğrenci satırları kilitlenerek eşzamanlı talepler sınırı aşamaz. Talep yalnız son uygulanmış CV dosyasına bağlanır; açık talepler bu dosyayı saklama süpürgesinden korur. Yanıt veya 14 günlük süre sonunda erişim hemen kesilir; başka açık talebi olmayan eski dosya temizlenir, kişinin son uygulanmış CV’si korunur. Faydalı işareti tamamlanmış talep üzerinde bir kez kaydedilir; puan P1-16 tarafından işlenir. CV inceleme bildirimleri, deneyim davetlerinden bağımsız ve varsayılan açık bir kullanıcı tercihidir.
### P1-11 incelemesi: yönetim sayfasında yanıt başlamadan kapsam denetimi

App Router yükleme sınırı yanıtı başlattıktan sonra sayfadaki red HTTP 200 kalabildiği için yönetim layout'u mevcut yetki kapısını önce çalıştırır. Proxy'nin kendisinin yazdığı istek yolu yalnız doğru yeteneği seçer; yetki yine sunucu servisinden gelir. Kapsam dışı sayfa ve kullanıcı ayrıntısı üst grup hata sınırıyla Türkçe 404 döner; eylemlerin kendi yetki denetimleri de korunur. Ortak yönetim listeleri izin verilen uzun, boşluksuz değerleri hücre içinde böler; mobil kart ve masaüstü tablo sayfayı genişletmez.

### PM kararı · Profil eşikleri ve veri saklama

`PROFILE_THRESHOLD` eşik başına kullanıcıyla bağlı son 24 aylık pencerede bir kez yazılır; bağ koparıldıktan veya pencere
dolduktan sonra yeniden geçişte yeni olay yazılabilir. KVKK veri en aza indirme için daha uzun süre yaşayan ayrı kullanıcı
işaretçisi tutulmaz.

### P1-09 incelemesi: ortak filtre gönderimi ve profil girişleri

Mentor dizini ve arama aynı filtre kabuğunu kullanır. Bekleyen gezinme sırasında Uygula yerel disabled taşır; mentor dizini de çip kaldırma/temizleme kaynaklı ikinci gezinmeyi reddeder. Uzun beceriler kartta erişilebilir tam başlıkla kısalır, öneri gerekçeleri satıra bölünür. Profil görünürlüğü denetimi geçtikten sonra mevcut mentor uygunluk servisiyle iletişim ve kapalı girişlerin nedenleri bağlanır; görünmeyen profilde ek sorgu yapılmaz. Randevu/CV incelemesi eylem ekranları kendi kartlarındadır; uygunluk bayrağı yeni yetki vermez.
### P1-12 incelemesi: ortak hesaplı uçtan uca testler

Bildirim bağlantısı testi seed öğrencisinin pozisyonuna bağlı kayıt oluşturur; profil/CV testi aynı öğrencinin pozisyonlarını temizler. Bu nedenle ortak hesap kullanan uçtan uca dosyalar tek işçiyle koşar. Her şablonun güncel tercihe uyması ve bağlantının hesap/imza/süre/tek kullanım sınırları bağımsız negatif testlerle korunur. Olay commit edildikten sonra kuyruğa yazım başarısızsa otomatik telafi bu pakette yoktur; ana işlemin başarısı korunur.

### Bildirim niyeti ve kuyruk telafisi

Moderasyon, iletişim, CV daveti ve randevu bildirimlerinde olayın niyeti iş değişikliğiyle aynı veritabanı işlemine yazılır. Niyet yalnız tür, alıcı ve kaynak kimlikleri taşır; ad, e-posta, serbest metin ve bağlantı saklamaz. Dakikalık pg-boss aktarıcısı kaydı kilitleyip mevcut tercih denetimli e-posta kapısına aynı tekilleştirme anahtarıyla yollar; başarısızlıkta kayıt kalır, başarılı kuyruk yazımından sonra silinir. Kuyruk kabulü sonrası kesintide tekrar aynı anahtar kullanılır. Randevu metni güncel kayıttan hazırlanır, silinmiş hesaplara gönderilmez.
### P1-14 incelemesi: form erişimi ve yalıtılmış iş testi

Formun taraf denetimi hesap layout'unda loading başlamadan yapılır; yabancı kullanıcı gerçek, Türkçe 404 alır. Sayfa ve gönderim eylemi kendi denetimini korur. İstek yolu yalnız proxy'nin yazdığı başlıktan seçilir, erişim kararı katılımcı servisinindir. Görüşme işi testi bağlantı ayarlarını sahte değerlerle kurup temizler; rolün yerel env dosyasına dayanmaz. İki tarafın onayı, tek yanıt ve gösterge kapsamı bağımsız yarış/negatif testleriyle korunur.

### P1-10 ekran incelemesi: yarış sonrası güncel slot ve doğru sekme

Sunucu bir slotu dolu/bayat diye reddettiğinde ekran eski seçimi bırakır, o slotu geçici listeden çıkarır ve sunucu listesini yeniden ister; hata metni korunur. Randevu listesinin rol başlığı yalnız başarılı liste yanıtıyla birlikte değişir; bekleyen ikinci tıklama veya hata, eski veriyi başka rolün başlığı altında göstermez. Görüşme formuna giriş mevcut geri bildirim servisinin taraf/zaman/gönderim kontrolünden gelir.

### P1-18 — dağıtım ve toplu davet sınırı

İşletim sağlayıcısı seçilmeden aynı imaj ayrı web ve worker süreçleri olarak çalışır; web
başlangıcı yalnız `migrate deploy` yapar, seed üretime taşınmaz. Yedek DB ile dosyayı tutarlı
almak için süreçlerin durdurulmasını, geri yükleme boş ayrı hedefi gerektirir. Toplu davet yalnız
sistem yöneticisine açılır; kayıtlı hesaplara bildirim tercihini aşarak gönderilmez. Henüz hesabı
olmayan alıcının adresi outbox içinde uygulama sırrından türetilen anahtarla kimliği doğrulanmış
şifreli tutulur; iş kaydı ve niyet aynı işlemde yazılır, başarılı aktarımdan sonra niyet silinir.
SMTP teslimi ve altyapı seçimi ayrıca işletim kararına bağlıdır.

### P1-13 ekran incelemesi: toplamdan küçük grup çıkarımını engelleme

Gizlenen hücre varsa etkin kullanıcı toplamı da gizlenir; görünür grubun kişi sayısı toplamdan çıkarılarak küçük grup hesaplanamaz. Aynı servis izdüşümü panelin HTML/RSC verisine ve Excel özetine uygulanır. Kullanım sayfasında zorunlu rıza ve yönetici yetkisi loading başlamadan kontrol edilir; rızasız/yetkisiz erişim gerçek 404, dosya rotası 403 döner. Diğer sayfaların yeniden onay akışı korunur.

Gün sonu müsaitliği sözleşmede 1440 dakikadır; yerel saat alanı 24:00 kabul etmediği için bitişte 00:00 gösterilir ve sunucuya yine 1440 gider. Alan ipucu gün sonu anlamını açıklar.
### P1-15 incelemesi: CV bildiriminde işlemsel telafi

CV talep, yanıt ve süre dolumu bildirimleri #45'in niyet kaydını aynı veritabanı işleminde oluşturur. Hızlı kuyruk denemesi başarısız olsa da niyet kalır; ortak aktarım işi aynı iş anahtarıyla mevcut CV bildirim kapısına döner. Niyette yalnız talep kimliği ve olay türü bulunur; alıcı talebin taraflarıyla yeniden eşleştirilir, not/CV/e-posta kopyalanmaz. Metinleri ve CV dosyasını temizleyen hesap silme, artık bulunmayan talebin bekleyen bildirimini de gönderimsiz sonlandırır.

### TD-017 — bildirim niyetinde sınırlı tekrar ve kalıcı hata

Çözülemeyen davet dahil aktarım hataları beş denemeyle sınırlıdır; üstel bekleme niyetin kilitli
işleminde saklanır ve kilitten sonra yeniden kontrol edilir. Son hatada yük temizlenir, sabit kodlu
kalıcı hata kaydı tutulur ve operatör günlüğüne kişisel veri içermeyen tek uyarı yazılır. Bu işletim
kaydı otomatik işin sonucudur; insan yönetici eylemi olarak kaydedilmez. Kalıcı hata aynı iş
anahtarının tekrar sahnelenmesiyle canlanmaz; diğer niyetler ve hesap silme ilerler. Geçici kuyruk
kesintilerinde aynı idempotency anahtarıyla teslim güvencesi korunur.

## 2026-11-08 · Puan motoru ve hile önleme (P1-16)

**Yazım yolu.** Puan, olayı üreten işlemin DIŞINDA ve kendi işleminde yazılır (deneyim yayını, iki tarafın onayıyla `COMPLETED`
olan görüşme, öğrencinin “faydalı” işareti). Gerekçe: moderasyon, form ve CV akışı puan hatasıyla bozulmasın; kaçan puanı günlük
`points.finalize` işi son 14 günü aynı kurallarla yeniden tarayarak tamamlar, `points.backfill` ise tarihin tamamını. Her yazım
`(userId, action, sourceType, sourceId)` anahtarıyla idempotenttir; hata sabit metinle yutulur (`points: award failed`).

**Çarpanlar.** Puan = taban × yüzde / 100, tam sayı ve aşağı yuvarlanır (ör. 10 × %25 = 2). Olay anı görüşmenin başlangıcıdır
(gecikme ve takvim ayı bundan hesaplanır). İkili tavanı sıradan bağımsızdır: aynı İstanbul ayında çarpanı > 0 başka görüşme varsa
yeni görüşme 0 alır; yoksa son 180 günde ÖNCEKİ puanlı görüşme sayısına göre %100 → %50 → %25. Geri alınan görüşme ayın hakkını
serbest bırakır; geri almak diğer kayıtları yeniden hesaplamaz. Eşzamanlı iki tamamlanma ikili advisory kilidiyle sıralanır.
Kural değişikliği yalnız yeni kayıtları etkiler (`basePoints` kayıt anını saklar).

**Gizlilik.** Hiçbir çıktıda kaynak (deneyim, randevu, CV) ya da karşı taraf kimliği yoktur: anonim deneyimin puanı yazar–içerik
bağını sızdırmaz. Puan ve geçmiş yalnız sahibine görünür; yönetici ekranları yalnız sistem yöneticisine açıktır. Hesap silinince
puan kayıtları, etiketler ve şüphe işaretleri silinir; başkalarının kayıtlarındaki karşı taraf bağı kopar.

**Kurucu üye etiketi (K-10).** Pilot süresince ilk yayınlanan ADLI deneyim etiket verir; ANONİM deneyim puan verir ama etiket
vermez (etiket herkese görünür, anonimlik sızmasın). Geri alınan etiket kendiliğinden yeniden verilmez. Pilot bitişi isteğe bağlı
`FOUNDING_MEMBER_UNTIL` (`YYYY-MM-DD`, İstanbul günü dahil; boşsa pilot açık) env'inde; bitiş sonradan değişince verilmiş etiket
korunur. Etiket, kaynağı olan puan kaydına bağlıdır: o kayıt geri alınırsa etiket düşer.

**Şüphe taraması (K-11 eşikleri, PM onayladı).** `rules/pointsSuspicion.ts` `SUSPICION_THRESHOLDS`: 24 saatte ≥ 40 puan
(`BURST`); son 90 günde toplam ≥ 15 puanın ≥ %60'ı ve ≥ 3 kaydı tek karşı taraftan (`SINGLE_COUNTERPART`); aynı ikilide iki
tarafın görüşme yanıtı ≤ 60 sn arayla ≥ 3 kez, 180 günde (`SYNC_FEEDBACK`). İşaret ceza değildir: puanı geri almaz; yalnız karar
verilene dek kullanıcının BEKLEYEN puanı kesinleşmez. Aynı kanıt (`evidenceKey`) iki kez, aynı (kullanıcı, kural) için iki açık işaret
olmaz. Sistem yöneticisi onaylarsa işarete bağlı kayıtlar `FRAUD_CONFIRMED` ile geri alınır; reddederse puana dokunulmaz.



### P1-13 ekran incelemesi: toplamdan küçük grup çıkarımını engelleme

Gizlenen hücre varsa etkin kullanıcı toplamı da gizlenir; görünür grubun kişi sayısı toplamdan çıkarılarak küçük grup hesaplanamaz. Aynı servis izdüşümü panelin HTML/RSC verisine ve Excel özetine uygulanır. Kullanım sayfasında zorunlu rıza ve yönetici yetkisi loading başlamadan kontrol edilir; rızasız/yetkisiz erişim gerçek 404, dosya rotası 403 döner. Diğer sayfaların yeniden onay akışı korunur.

## 2026-11-08 · SSS akışı: kimliksiz yayın, benzer soru kapısı, puan yayınla birlikte (P1-17)

**Gizlilik.** Soran mentora ve moderatöre, cevap yazanlar birbirine ve moderatöre hiç görünmez; yayın çıktısı yalnız soru,
cevap ve tarihtir. Moderatörün düzenlediği yayın metni soran ve TÜM cevap yazanların ad/soyadını (ek almış biçimler dahil:
“Ahmet'e”, “ahmete”) ve e-posta/telefon/kimlik numarası biçimini içeremez; denetim yayın anında sunucudadır
(`FAQ_IDENTITY_LEAK`) ve bilerek katıdır (sızıntı geri alınamaz); yalnız ad ÖNEKİ eşleşmesi engel değil moderatör onaylı uyarıdır (kart 122, aşağıda). Soru ve cevap
gönderiminde e-posta/telefon biçimi de erken reddedilir. Yayın, kaynak talebin bölümünün üniversitesindeki doğrulanmış
üyelere açıktır (K-07). Karar notu (ret gerekçesi, yönlendirme notu) yalnız soran öğrenciye görünür; bildirim e-postası notu
taşımaz.

**Benzer soru kapısı.** Yazarken `suggestSimilarFaqs` (saatte 60) en çok 5 öneri verir: tam soruda `pg_trgm` benzerliği ≥ 0,35
ya da bütün sözcüklerin tam metinde eşleşmesi. Gönderim aynı işlevi kullanır; öneri varken onaysız gönderim
`FAQ_SIMILAR_EXISTS` ile reddedilir, öğrenci önerileri gördüğünü `similarAcknowledged` ile onaylayınca geçer. Talep hız sınırı
günde 3; reddedilen deneme sayaç tüketmez (sayaç kayıtla aynı işlemdedir).

**Puan.** Yalnız yayında ve `docs/data.md` gereği yayınla AYNI işlemde yazılır (soran 2, seçilen cevap 5, seçilmeyen her cevap
1); kaynak anahtarı (talep / cevap kimliği) çift yazımı önler ve günlük uzlaştırma ile `points.backfill` aynı kuralı kullanır.
Karşı taraf kaydedilmez: soran ve cevap yazanlar birbirini tanımaz, bu da karşılıklı puan anlaşmasını zorlaştırır.

**Moderasyon.** Yayın/ret/yönlendirme talebin YAZILDIĞI bölümün kapsamıyla işlem içinde doğrulanır ve `MODERATION_PUBLISH`,
`MODERATION_REJECT`, `MODERATION_REDIRECT` ile aynı işlemde kaydedilir. Yönlendirilen öğrenci mentor dizini bağlantısını görür.
Hesap silinince yayınlanmamış talepler (cevaplarıyla) silinir, yayınlanmışta soran bağı kopar; yazılan cevaplar silinir, seçilmiş
cevap kimliksiz kalır; yayınlanan SSS kimlik taşımadığı için kalır.

## 2026-11-08 · Tur 2 düzeltmeleri: beklenen durumlar, panolu ana sayfa, ekran klavyesi

**Beklenen durumlar alarm değildir.** Rol dışı sayfa, henüz açılmayan form, giriş/doğrulama/onay gerektiren ekranlar gibi
normal sonuçlar `ErrorState` içinde ortak bir durum görünümüyle çizilir (`src/lib/expected-states.ts`): nötr simge,
`role="status"`, h1 durum başlığı ve TEK eylem. Başlık ve eylem metni katalogdadır; ham mesaj yoktur. Listede olmayan kod ya da
`onRetry` verilen satır içi kullanım gerçek hata olarak kalır ("Bir sorun oluştu", kırmızı simge, `role="alert"`). Yönetim alt
sayfalarında eylem "Yönetim paneline dön"dür (yol bağlamından).

**Ana sayfa kişisel pano.** Girişli ve doğrulanmış kullanıcıya karşılama, bekleyen işler (yanıt bekleyen iletişim/CV talebi,
doldurulacak görüşme formu, yöneticiye moderasyon sayısı; yalnız sıfırdan büyükler), rol bazlı 4 büyük kısayol ve yöneticiye
"Yönetim". Sayılar sunucuda oturumdaki kullanıcının KENDİ kayıtlarından hesaplanır (`getHomeSummary`); yönetici sayısı panel
servisinin kapsam kesişiminden gelir. Randevu talebi sayısı `/randevular`a gider; SSS kısayolu/sayısı ekranı main'e girince eklenir (kanca yorumlarda).

**Ekran klavyesi.** Alttaki eylem çubukları (`ActionBar`, bütün formlar) ve alt gezinme, ekran klavyesi açıkken (görsel görünüm
alanı ≥ 140 px küçülür ve bir metin girişi odaktadır) gizlenir/akışa döner (`KeyboardState`). Seçenekler: (a) eylemleri her zaman
form sonuna almak — mobilde eylem çubuğunun hızlı erişimini kaybettirir; (b) çubuğu klavyenin üstünde tutmak — iOS'ta layout
görünümü küçülmediği için çubuk klavyenin ARKASINDA kalır; (c) seçilen: klavye açıkken akışa dön, kapalıyken ekrana sabit kal (kart 453, 477). Gerçek
cihaz doğrulaması telefon testine yazıldı (`docs/engineering.md`).

**Açık şüpheye yeni kanıt ve oturumsuz eylemde dönüş (kart 116).** Karar bekleyen işaret varken aynı kural için bulunan yeni
kanıt artık sessizce atlanmaz: işarete sayaç, son görülme ve en çok 5 sayısal özet eklenir (tekrar anahtarı listesiyle
idempotent; asıl kanıt kimlikleri değişmez, böylece onay yalnız işaretin kanıtını geri alır, kalanı sonraki tarama yeni işaretle
yakalar). Seçenekler: (a) her yeni kanıta ayrı işaret — kısmi benzersiz indeks "tek açık işaret" kuralını bozar; (b) kanıtı
işarete katıp onayda hepsini geri almak — yönetici görmediği kaydı geri almış olur; (c) seçilen: sayaç + özet. Oturumu düşmüş
kullanıcının eyleminde `AUTH_UNAUTHENTICATED` her formda ayrı ele alınmaz; sunucu eylemlerinin ortak çıkışı `failAction` girişe
`?donus=` ile yönlendirir (`safeReturnPath`), `ErrorState`'in "Giriş yap" bağlantısı da aynı yolu taşır.

**Marka paleti: İris + Mercan (kullanıcı isteği ve açık onayı, 8 Kas).** Önceki mavi/gri palet "çok sıkıcı" bulundu; İstanbul Üniversitesi
renklerine dayanmama kararı verildi. Seçilen: İris `#5B5BF6` ana, Mercan `#FF7A59` vurgu, Nane `#0F9F8F` destek, sıcak nötrler,
yalnız büyük alanda marka geçişi, `prefers-color-scheme` ile koyu tema; başlık Plus Jakarta Sans, metin Inter
(`next/font/google`, kendinden barındırılır; yeni npm bağımlılığı yok). Mercan zeminde metin koyu (beyaz AA değil), `primary`
metni `primary-soft` üstünde AA değil (soft zeminde `on-primary-soft`). Seçenekler: (a) yalnız İris + nötr — canlılık yok;
(b) Mercan'ı ana renk yapmak — beyaz metinle AA sağlanamaz; (c) seçilen: İris ana, Mercan az kullanılan vurgu. Kontrast
testi iki temayı da korur (`src/lib/contrast.test.ts`). Risk: ilk derleme ağa muhtaç (Google Fonts indirmesi).

**Mezun staj/iş ilanları: sözleşme ve veri modeli (P2-04, kart 129).** Plan `docs/faz2-plan.md`, kararlar D19 (PM, 8 Kas). İlan yazarı doğrulanmış
etkin üyelikli mezun/akademisyendir; moderasyon yazarın yazım anındaki bölümünün kapsamındadır (deneyimle aynı kalıp; `MODERATION_*`,
hedef `JOB_POSTING`); görünürlük K-07 üniversite düzeyindedir, hedef bölümler süzgeç ve eşleştirme içindir. Seçenekler ve gerekçeler:
(a) **Şikâyet:** plan "ReportTargetType genişler" diyordu, ama `Report` hedefe FK ile (Experience) bağlıdır; çok biçimli hedef için mevcut
tabloyu daraltmak yerine ayrı `JobPostingReport` seçildi (ekleyici, SSS'nin deneyimi sokmamasıyla aynı mantık). (b) **Son tarih** takvim günüdür
(`DATE`, İstanbul): ilan o günün sonuna kadar açıktır; "yayından en çok 60 gün" kuralı hem servis hem CHECK'tedir (yayın anı İstanbul gününe
çevrilir; gün sınırı testli). (c) **Okuyucu çıktısında yazar adı yoktur** (yalnız `authorKind`); `CONTACT_REQUEST` ilanında iletişim talebi bağlantısı
için `contactUserId` döner (D7), moderatör kuyruğunda görünen ad vardır. (d) **Puan:** `JOB_POSTING_PUBLISHED` 5 puan, 7 gün gecikmeli, ayda en çok
3 ilan puan getirir (fazlası çarpan 0), kesinleşmeden geri çekilen/kaldırılan ilanın puanı `POSTING_WITHDRAWN` nedeniyle geri alınır; yeni enum
değerleri (`PointAction`, `PointSourceType`, `PointRevokeReason`, `NotificationType`, `EventType`) PostgreSQL'de kaldırılamaz (geri alma notu
migration'da). (e) `PENDING` ilan son günü geçerse `EXPIRED` olur (kuyrukta bekletilmez). Hız sınırı: 30 günde 5 gönderim. Bildirim, servis ve
ekran ayrı kartlardadır (bu PR yalnız sözleşme, şema ve migration).

**Mezun ilanları: servis, D7 ve K-07 kararları (P2-04, kart 129).** (1) **D7 (PM):** `CONTACT_REQUEST` ilanında yazar kimliği okuyucuya HİÇ gitmez. `/iletisim-iste`
önizlemesi görünen ad döndürdüğü için ilan→yazar adı sızardı (ayrıca uuid7 hesap zamanını sızdırır); bu yüzden `contactUserId` sözleşmeden
kaldırıldı, iletişim talebi ilan üzerinden gider (`previewJobPostingContact`/`requestJobPostingContact`, girdi `jobPostingId`; sunucu yazarı çözer,
mevcut `ContactRequest` kaydı/bildirimi/hız sınırı; talebe sunucuca `source=JOB_POSTING` + `jobPostingId` (ilan silinirse SET NULL) + talep anındaki başlık/kurum
özeti yazılır). **Giden talep sızıntısı (W2 bulgusu, PM kararı):** giden listede hedef adı/kimliği PENDING'de görünürdü; ilan kaynaklı talepte `counterpart` artık
`null` ve `origin{başlık, kurum}` gösterilir, kimlik/ad yalnız `APPROVED`'da açılır (REVOKED'da yeniden gizli; ilan kapansa/silinse de sızmaz); veri dökümünde onaysız
giden talepte `targetId` yoktur; doğrudan profil talebi (kişiyi kendisi seçmiş) değişmedi. Önizleme ilan başlığı/kurum gösterir, olumsuz durumların hepsi tek genel yanıttır; talep notuna
"İlan: <başlık>" bağlamı eklenir; ad yalnız onayda açılır. Seçenekler: (a) uuid'siz takma ad — yeni tablo gerektirir; (b) mevcut `/iletisim-iste` — ad
sızar; (c) seçilen: ilan üzerinden, sunucuda çözümleme. (2) **K-07 (PM):** başka üniversitenin bölümü `JobPostingDepartment`'a veritabanında
bağlanabilir; kapı SERVİS katmanındadır (hedef bölümler ve kapsam bölümü yazarın üniversitesinden; gönderimde yeniden denetlenir, gerçek DB testi +
mutasyon). Tetikleyici bilerek yok: mevcut modüllerle tutarlı (kapsam servis katmanında). (3) **Süzgeç:** `organizationName` yalnız sözlüğe bağlı OLMAYAN
(serbest adlı) kurumu eşler; sözlük şirketi `companyId` ile seçilir, ikisi birlikte gönderilemez; süzgeç seçenekleri iki grubu ayrı satır verir. (4) **Puan:**
yalnız yayınlanmış (`PUBLISHED`/`EXPIRED`) ilana; ay tavanı yazar başına advisory kilidiyle sıralanır; süre dolumu puanı geri almaz, çekme/kaldırma
kesinleşmemiş puanı geri alır (`POSTING_WITHDRAWN`); `points.backfill` ilanı da işler. (5) **Süre dolumu:** `PENDING` ilan son günü geçerse
`EXPIRED` olur; taslak ve reddedilmiş ilan dokunulmaz. (6) Hesap silme yazarın ilanlarını (hedef bölüm ve şikâyetleriyle) siler; veri dökümü yalnız kendi
ilanlarını içerir.
**Girişsiz tanıtım sayfası (kullanıcı isteği, 8 Kas).** Girişsiz ana sayfada deneyim, mentor ve gerçekleşen görüşme için yalnız
sunucuda hesaplanan toplu sayılar gösterilir; üçten küçük toplam sayı yerine “Yeni başladık” görünür. Veri kaynağına ulaşılamazsa
ayrı bir belirsiz durum gösterilir. Örnek kartlar sentetiktir ve etkileşim almaz. Kahraman metni ilk HTML'de ve sabit koyu zeminde;
marka geçişi dekoratiftir. Hareket azaltma tercihinde içerik korunur ve hareket durur.

**SSS kimlik denetimi: engel ve uyarı (kart 122, PM kararıyla).** Önceki denetim 4+ harfli adları önek olarak eşleştirdiği için
"sisteme", "denizcilik" gibi sıradan sözcükler yayını engelliyordu. Türkçe yazım kuralı: özel isim ek alınca kesme alır
("Deniz'in"); kesmesiz ekli biçim ("denize", "sisteme", "Ahmete") çoğunlukla cins isimdir. Şimdi: **engel**
(`FAQ_IDENTITY_LEAK`, onayla aşılamaz) = adın tam sözcüğü (kesmeli ekli biçimler dahil: kesmede sözcük bölündüğü için tam eşleşir),
harfleri boşluk/noktalamayla bölünmüş ad, e-posta/telefon/kimlik biçimi, kullanıcı/kayıt kimliği; **uyarı**
(`FAQ_IDENTITY_WARNING`) = ad ile başlayan başka sözcük (kesmesiz ekli biçim ve önek: "sisteme", "Ahmete", "denizcilik").
Uyarıda moderatör eşleşen sözcükleri görür (en çok 5) ve "Kişisel bilgi değil, yayımla" ile `confirmNotPersonal` gönderir; yayın
olur ve `MODERATION_PUBLISH` işlem kaydına sabit gerekçe + `identityWarningConfirmed`/`warnedWordCount` (sözcükler kaydedilmez)
düşer. Seçenekler: (a) tümünü engel bırakmak — yanlış alarm; (b) önek ve ekli biçim denetimini kaldırmak — gerçek ad sızıntısı
ayırt edilemez; (c) seçilen: kesmeyle ayrılan/bölünmüş/tam ad engel, geri kalanı onaylı uyarı. Bilinen sınır: kesmesiz yazılmış
gerçek ad ("Ahmete sordum") artık engel değil uyarıdır; moderatör ad olduğunu ayırt edebilmelidir (ad moderatöre gösterilmez, yalnız
metindeki sözcük). Moderatör ekranı (uyarı + onay düğmesi) #54 main'e girince bağlanır.

**Referans kanıt zinciri (P2-03, PM kararı).** Mezun yalnız kendi onaylı iletişim talebi veya tamamlanmış görüşmesi bulunan öğrenciyi seçebilir; dosya/ekran görüntüsü alınmaz. Referans ve referansla kabul, öğrenci–mezun doğrulaması ardından kapsamlı yönetici kararıyla ilerler. Onaylanan referans 20, kabul 30 ek puandır; ikisi kendi yönetici kararından 14 gün sonra kesinleşir ve kendi bekleme süresinde iptal edilebilir. İkinci onayın iptali ilk onayın süresi dolmuş puanını geri almaz; kesinleştirme görevinin gecikmesi hak ediş tarihini değiştirmez. Aynı ikilide aynı İstanbul ayında sonraki referanslar puan çarpanı 0 alır. İnceleme işareti ceza değildir: aynı öğrenciye 180 günde üç veya 24 saatte toplam beş onaylı beyan, sıfır çarpanlı kayıtlar da sayılarak yöneticiye işaretlenir. Geri almada PostgreSQL enum değerleri kaldırılmaz; eski sürümün yeni değerleri okuyamaması durumunda veri korunarak ileri onarım gerekir.
**Ters yönlü arama ("staj arıyorum"): sözleşme ve veri modeli (P2-06, kart 140; D20/D28).** Seçimler: (1) **Rıza** yeni isteğe bağlı sürümlü belge `JOB_SEEKER_VISIBILITY`
(genel onay ekranında sorulmaz; kendi ayar ekranında önizlemeyle istenir); görünürlük **sorgu anında** son rıza satırına bakılarak denetlenir, bu yüzden geri alma
anında etkilidir (gecikmeli temizlik yok); geri alınca bekleyen talepler kapanır. (2) **Aday kimliği opaktır:** `Profile.seekerRef` rastgele (UUIDv4), kullanıcı
kimliği değildir; görünürlük kapanınca silinir, açılınca yenilenir (eski bağlantı geçersiz); `CHECK` bayrak ↔ ref tutarlılığını zorlar. Seçenekler: (a) kullanıcı
kimliğini döndürmek — uuid7 hesap zamanını sızdırır; (b) kullanıcı başına HMAC — çözümlenemez; (c) seçilen: saklanan rastgele ref. (3) **Kart beyaz listedir**
(bölüm, sınıf, ilgi etiketleri, dönem, kişisel veri biçimi ayıklanmış başlık satırı); ad/fotoğraf/e-posta/telefon/kullanıcı kimliği yoktur (şema testi
anahtar adlarını korur). (4) **D7 genelleştirildi:** `ContactRequestSource.SEEKER_PROFILE`; ilan ve aday kaynaklı taleplerde hedefin kimliği/adı yalnız `APPROVED`'da açılır
(`source !== PROFILE` kuralı; giden liste, döküm). (5) **Beyan:** mezunun "işe alım yapıyorum" beyanı `Profile.hiringDeclaredAt` (D28); aramayı yalnız doğrulanmış
etkin `ALUMNI` + beyan yapar. (6) **Hız:** günde 50 kart, ayda 20 talep; görüntülenme sayacı `Profile.seekerViewCount` (kim baktığı tutulmaz). Enum değerlerini
KULLANAN CHECK ayrı migration'dadır (PostgreSQL: yeni enum değeri aynı işlemde kullanılamaz). Rıza ve aydınlatma eki metni `docs/legal-drafts.md` §4 (taslak ⏸).


**D7 kaynaklar arası kimlik bağı (PM, kart 143).** Bekleyen iletişim talepleri kaynak ve bağlam başına tektir: PROFILE ve SEEKER_PROFILE ayrı, JOB_POSTING ilan başına ayrıdır. Böylece anonim aday/ilan talebi, bilinen profile gönderimde ALREADY_OPEN veya ortak requestId ile eşlenmez. Aday aramasını yalnız aynı SEEKER_PROFILE kaynağındaki açık talep etkiler. Hem açık hem onaylı talep tekilliği yalnız aynı kaynak/bağlam içindedir. Farklı kaynaklar birbirini engellemez ve birbirinin durumunu değiştirmez; başka kaynağın onayı bekleyenleri otomatik kapatmaz. Aynı çiftin farklı kaynaklarda birden çok onaylı kaydı olabilir; öğrenci gelen kutusunda bunları ayrı ayrı yönetir. Bu, PM’nin ilk tek-APPROVED/otomatik-kapatma kararının yerine geçer: bilinen profil onayı opak kart ile kişi arasındaki bağı açıklama izni değildir. İlan silinince kaynak anahtarı yetim kayıt id'siyle ayrılır. İndeks migration'ı veri silmez; geri almada bir çiftte birden fazla açık bağlam varsa durur (silerek çözmez), ileri onarım veya açık kullanıcı kararları gerekir.
**İlan eşleştirme (P2-05, PM kararı).** İlanın metninden etiket türetilmez: yazar sözlükten en çok beş etiket ve isteğe bağlı 1–4 sınıf alt kümesi seçer. Hedef bölüm zorunludur; sınıf seçiliyse öğrenci sınıfı içinde olmalı ve bildirim için en az bir ortak etiket bulunmalıdır. Etiketsiz ilan uygun bölüm/sınıf panosunda görünür, bildirim oluşturmaz. Yayın işlemindeki niyetler İstanbul gününe göre özetlenir; günde bir, kayan yedi günde en çok üç e-posta gönderilir. Küçük erişim sayıları (üçten az) gizlenir.

P2-05 geri alma: önce eski uygulama sürümüne dönülür; yeni eşleşme verisi korunacaksa yedeklenir. Yalnız bu özelliğin `JobMatchDigest`, `JobMatch`, `JobPostingTag` tabloları ve `JobPosting.targetGrades` sütunu kaldırılabilir; mevcut ilan/profil/etiket kayıtlarına dokunulmaz. PostgreSQL `NotificationType.JOB_MATCH` enum değeri silinmez, kullanılmadan kalır. Yerel geri alma provası yalnız ayrılmış test kopyasında yapılır; uygulanmış migration dosyaları değiştirilmez. DDL geri alındıktan sonra ileri dönüş yeni bir onarım migration’ıyla, kalan enum yeniden eklenmeden yapılır; özgün ADD VALUE satırı tekrar çalıştırılmaz.

**Şirket sayfasında gizlilik ve birleştirme (P2-09, kart 149).** Pozisyonlar bugün doğrulanmış aynı üniversite üyelerine profilde görünür olduğundan (PM A) yalnız etkin doğrulanmış ve askıda olmayan mezunlar sayılır; kişi listesi verilmez ve çalışan/geçmiş çalışan hücresi üç kişinin altında gizlenir. Gelecekte pozisyon görünürlüğü değişirse ortak `countableAlumniPositionsWhere` aynı kurala uyarlanır. Dönem ve popüler şirket eşiği deneyim satırına değil farklı yazara bakar. Aynı üniversitede anonim deneyim varsa mentor, çalışan ve dönem kesitleri birlikte bastırılır; aksi hâlde adları bilinen kesitlerle anonim yazarın kesişimi kurulabilir. Popüler sıralama anonim deneyimden etkilenmez. Şirket birleştirme geri alınamaz; deneyim, pozisyon, ilan ve eşleşmeyen değer bağlantıları taşınır, eski kimlik hedefe yönlenir ve işlem kaydı tutulur. `Company.searchKeys` ve trigram indeksi şemada modellenir; üretilmiş sütunu bekçi korur.

**Başvuru takvimi ve takip gizliliği (P2-11, kart 152).** Başvuru ayı yalnız kişinin kendi düzenleme formunda ve veri dökümünde, ayrıca en az üç farklı yazarlı toplu dağılımda kullanılır; deneyim detayına veya kartına girmez. Ayı eksik eski kayıtların mevsimi üç aya yaklaşık dağıtılır ve arayüz bu yaklaşımı açıklar. Anonim deneyim bulunan kapsamda tüm takvim kesiti gizlenir; sektör ile şirket sayılarının farkından küçük veya çakışan kümelerin çıkarılmasını önlemek için bu sektör ayları da gizlenir. Takip yalnız etkin doğrulanmış öğrenciye açıktır; hesap silmede takip ve anonimleştirilen içerikte başvuru ayı silinir. Aylık İstanbul işi outbox kullanır, teslimde güncel takip/tercih/eşik ve aynı günlük-haftalık e-posta kotası tekrar denetlenir. Niyet benzersiz anahtarı atomik ekleme ile korunur; eşzamanlı tekrarlar hata veya ikinci kayıt üretmez.
**Mülakat tüyolarında konumlandırma ve gizlilik (P2-10, kart 151).** Deneyimde yapılandırılmış pozisyon yoktur; şirket + pozisyon + dönem birleşimi anonim yazarı daraltabileceğinden pozisyon süzgeci sonraki fazın k-anonimlik değerlendirmesine bırakılır. Soru grupları en az üç farklı yazardan gelir; tekil grup sayıları yayımlanmaz. Kaynaklar sorgu anında görünürlük ve kimlik denetiminden geçer; ayrı soru tablosu tutulmaz. Kimliği engelleyen şirket bağlamı, soru ve sayım kaynaklarından ayrıdır: bağlı deneyimin geri çekilmesi veya yazarın askıya alınması diğer sorularda adını açmaz. Kimlik bağlamına yalnız halen veya moderasyon kaydıyla daha önce yayımlanmış kaynaklar girer; hiç yayımlanmamış özel taslak başkasının sorularını bastıramaz. Bu bağlam istemciye verilmez ve ayrı kişisel veri kaydı tutulmaz. Boşlukla bölünmüş telefon/e-posta da türevden düşer; aynı metnin güvenlik sonucu yalnız aynı istek ve şirket içinde yeniden kullanılır.

**Yılın Mezunu adayları ve kamuya açık doğrulama (P2-01, kart 157).** Akademik yıl İstanbul'da 1 Eylül'de başlar; aday listesi bölümün töreninden 30 gün önce dondurulur ve yalnız gerekçeli yönetici işlemiyle yeniden hesaplanır. Açık şüphe bayraklı adaylar dışarıda tutulur, şüpheli puan kayıtları sayılmaz; puan ödülü otomatik vermez. Doğrulama kodu rastgele 256 bit, kullanıcı yayını açıkça seçmeden sayfa kapalıdır ve rıza geri alındığında kapanır; hesap silme ödülü ve aday anlık görüntüsünü kaldırır. LinkedIn API kullanılmaz, yalnız sabit adrese parametreli bağlantı üretilir; kurum adı üniversite sözlüğünden, isteğe bağlı kurum kimliği yapılandırmadan gelir. Rıza metni hukuki onay bekleyen taslaktır.

Dondurma işinin çalışmadığı uzun kesintide geçmiş durum güvenilir biçimde yeniden kurulamaz. İki dakikadan geç kalmış otomatik dondurma bu yüzden sessizce güncel listeyi eski anlık görüntü diye sunmaz; yönetici gerekçeli yeniden hesaplamayla güncel durumu bilinçli olarak dondurur. D27 eki (kart 158): dondurmadan sonra doğrulanan şüphe adayı gerekçeli yeniden hesaplamaya kadar gizler; puan otomatik değişmez. Verilmiş ödül otomatik geri alınmaz; yöneticiye uyarı gösterilir ve ilk görüntülemede ödül/şüphe başına tek işlem kaydı tutulur, karar insanda kalır. Yerelde IP kotası tamamlayıcı savunmadır; yüksek entropili kodla birlikte bu kapsamda kabul edilmiştir. Canlıda güvenilir proxy/son hop kuralı TD-021 ve K-02 kapısıdır; kota aşımı da aynı bulunamadı yanıtını verir.
**Beceri açığı hedefi ve tamamlayıcı gizlilik (P2-07, kart 155).** GOAL etiketleri pozisyon olmadığı için öğrenci hedefini Title sözlüğünden açıkça seçer; profil ve kendi veri dökümünde saklanır. Aynı üniversitenin doğrulanmış etkin ve askıda olmayan her mezunu yalnız en son başlayan güncel pozisyonuna atanır; bilinmeyen başlangıçlar sona konur, eşit tarihte en eski kayıt kimliği seçilir ve hedef grupları ayrık kalır. Analizi isteyen kullanıcı, öğrenci ve mezun rolleri birlikte olsa da her hedefte kaynak kümesinden çıkarılır; kendi beceri değişikliği kaynak sayısı veya eşiği değiştiremez, diğer öğrencilerin analizinde sayılabilir. Zaman içinde mezun eklenmesi veya çıkmasıyla iki ölçümün karşılaştırılmasından doğan kalan risk, bant + yüzde beşlik adım + iki tarafta en az beş eşiğiyle PM tarafından kabul edildi. Bir beceri ancak sahip olan ve olmayan kümelerin her ikisi de en az beş kişi olduğunda görünür; grup büyüklüğü 10+/25+/50+ bandı ve yüzde beşlik adımla verilir. İlerleme yalnız güvenli satırlardan hesaplanır; bastırılan satırlar, sayıları veya toplamları yanıta girmez. Serbest kişisel beceriler sözlükle eşleşmiyorsa yayımlanmaz; uygulanan CV becerileri ve eş anlamlılar aynı sözlük kimliğinde birleşir. Profilde görünmeyen eski UserSkill satırları analize ve mentor filtresine girmez.

**Ayın mezunu bölüm kapsamı (P2-02, kart 159).** PM B kararı: her bölüm ve İstanbul takvim ayı için en çok bir mezun seçilir. Ana sayfa ve arşiv yalnız kullanıcının doğrulanmış etkin üyeliklerinin kendi bölümlerindeki, moderasyonlu ve güncel açık yayın rızalı hikâyeleri gösterir; başka bölüm/üniversite ve girişsiz tanıtım sayfası hikâyeyi alamaz. Rıza geri alındığında, açık veya doğrulanmış şüphe ortaya çıktığında ve hesap silindiğinde hikâye hemen kalkar; bu durumdaki mezun seçilemez. Bilinen diğer kişi adları ve kişisel bilgi biçimleri SSS kimlik kuralıyla denetlenir; bilinmeyen özel adları otomatik tanımanın garantisi olmadığından moderasyon gereklidir.

Ayın mezununda yalnız İris→Mercan baş harfli avatar kullanılır; uzak LinkedIn fotoğrafı üçüncü taraf isteği ve ayrı rıza gerektirdiğinden gösterilmez. Yerel fotoğraf yükleme ve sunma Faz 3'e ertelendi (PM kararı).

**Aylık özet ve ortak gönderim kotası (P2-13, kart 161).** Özet önceki takvim ayının bölüm deneyimlerini ve sorgu anında görünür diğer bölümleri kullanır; boş özet gönderilmez. İlan ve başvuru hatırlatmalarıyla ortak günlük/haftalık kotayı aşmamak için hak e-posta outbox işleminden önce kalıcı ayrılır. Kuyruğa yazma başarısız olduğunda o günün hakkı kullanılmamış olsa da korunur; ilk hafta ertesi gün yeniden denenir. E-posta tesliminde rıza, tercih ve içerik tekrar hesaplanır; içerik değişmişse eski e-posta gönderilmez. Bu seçim, çökme sonrasında kota aşımı ve artık görünmeyen verinin teslimi yerine bazı özetlerin gecikmesini kabul eder.

### P2-08 · YBS ders kaynağı

Kullanıcının verdiği 89 ders resmî seed listesidir; daha önceki hoca onayı koşulu kaldırıldı. OBS kaynağında Rusça II ve IV için aynı `FOYD0014` kodu kullanıldığından ders, bölüm + kod + yarıyıl ile ayırt edilir. Küçük sektör hücreleri ve tamamlayıcıları birlikte gizlenir.
**Etkinlik katılımı (P2-12, kart 163).** Etkinlik penceresinde iki dakikada değişen altı haneli kod ve aynı kodu taşıyan QR gösterilir. Kullanıcı onayıyla `qr` 0.7.2 seçildi (MIT veya Apache-2.0; bağımlılıksız, sunucuda çevrimdışı SVG üretir). QR bağlantısında etkinlik kimliği ve kısa kod URL parçasındadır; kişisel veri içermez ve kod sunucu günlüklerine gönderilmez. Etkinlik katılımı 5 puan, 3 gün bekleme ve İstanbul ayında dört puanlı etkinlik sınırıyla yazılır; iptal veya doğrulanmış şüphe puanı geri alır. İlk şüphe işaretinin kanıtı karar anında değiştirilmez; kalan etkinlik kanıtı günlük taramada ve puan kesinleştirilmeden önce yeniden değerlendirilir, böylece karar sırasında başka etkinlikte biriken kanıt kaybolmaz. Aynı saniyede veya aynı ağda en az üç katılım yalnız inceleme işaretidir, otomatik ceza değildir. Ağ değeri etkinliğe bağlı HMAC özeti olarak tutulur ve 30 gün sonra temizlenir; ham IP saklanmaz. Ağ başlığı güvenilir proxy yapılandırmasına bağlıdır, taklit edilebilir ve coğrafi/fiziksel katılım kanıtı değildir.

**LinkedIn profil PDF yolu (kart 172).** LinkedIn API veya kazıma yerine kullanıcının indirdiği PDF mevcut CV onay hattına kaynak işaretiyle girer; onaydan önce profil yazılmaz ve LinkedIn dosyası karar anında silinir. PDF metin çıkarıcı ve maskeleme durumu aşağıdaki kart 215 kararına göre belirlenir. Deneme modunun örnek verileri gerçek profil olarak sunulmaz.

**LinkedIn ve hikâye korumaları (kart 179).** Gerçek PDF çıkarma, maskeleme ve metin sağlayıcısı birlikte hazır değilse LinkedIn seçimi kapalıdır; hazır olunca durum portlardan türetilir. LinkedIn PDF ve karar verilmemiş öneriler yüklemeden 24 saat sonra, kuyrukta takılsalar da dakika başı temizlenir; işçi kapalıysa gecikme olabilir. Hikâyede kişi adı denetimi aynı üniversitenin etkin üyelerindeki tam adlarla sınırlanır; iletişim bilgisi denetimi korunur ve adaylar trigram indeksiyle aranır.
**Gerçek Google Takvim/Meet adaptörü (kart 174; kullanıcı kararı 9 Kas: "olmazsa olmaz").** Yeni bağımlılık yok: Google REST `fetch` ile çağrılır (resmi `googleapis` istemcisi yüzlerce MB ve gereksiz yüzey). Yenileme jetonu env'de değil **veritabanında AES-256-GCM ile şifreli** (`IntegrationConnection`); anahtar yeni bir sır olarak eklenmedi, `BETTER_AUTH_SECRET`'tan HKDF ile türetilir (bağlam AAD olarak bağlanır). Sonuç: sır değişirse bağlantı yeniden kurulur (adaptör "yeniden bağla" durumuna alır, randevu elle linke düşer). Seçenekler: (a) jetonu env'e koymak (sunucuya elle kopyalama, döndürme zor; ilk plan); (b) panelden tek seferlik OAuth + şifreli DB (seçilen; yönetici bağlar/keser, işlem kaydı `INTEGRATION_CONNECT/DISCONNECT`). OAuth kodu akışı: yalnız `calendar.events` kapsamı, `access_type=offline` + `prompt=consent`, `state` ve PKCE yöneticinin tarayıcısındaki imzalı httpOnly çerezde (yöneticiye, 10 dk süreye bağlı). Etkinlik kimliği `idempotencyKey`'den türer: aynı anahtar çift etkinlik açmaz (409'da mevcut okunur). Bağlı değilken `CALENDAR_NOT_CONNECTED` (yeniden denenmez; randevu onaylı kalır, mentor elle ekler). Sınır: bağlanmadan önce onaylanmış randevulara sonradan otomatik bağlantı eklenmez. Erişim jetonu süreç belleğinde ~1 saat tutulur; bağlantı kesilince jeton Google'da da iptal edilir (diğer süreçlerdeki önbellek bu yüzden zarar vermez).
**Marka ve tanıtım sayfası yeniden (kart 167; kullanıcı kararları 9–10 Kas).** Kullanıcı arayüzü “aşırı AI slope” buldu: süs yıldızları kaldırıldı, mercan `#ff7a59`'dan `#ff6b7f`'a (pembeye) kaydırıldı, açık tema zemini krem (`#fffaf4`), koyu tema zemini lacivert (`#14224a`; PM önerisi, kullanıcı onayı bekliyor, değer yalnız `globals.css`'te) oldu. Logo 3. tur kararıyla `mezunportal.` (kepli “o”, yapışık n–p geçişi, yuvarlak mercan nokta); harfler Plus Jakarta Sans ExtraBold'dan dış hatlı çizildi, bu yüzden yazı tipi yüklenmese de logo bozulmaz. Seçenekler: (a) logoyu metin + CSS ile kurmak (taslak böyleydi; yazı tipi ve tarayıcı farkıyla kayar, favicon/e-postada yok); (b) dış hatlı SVG (seçilen). Tanıtım sayfası İÜ geneli yerine İÜ İktisat Fakültesi YBS'ye özel; ana başlık sabit, dokuz satır dönüyor (mesaj kataloğu dizi kabul etmediği için `rotating.line1…line9`). Sayılar yalnız 3 ve üstündeyse görünür. Telefon maketi, yörünge ve süs yıldızları kaldırıldı: yalnız tipografi, logo ve renk.
**CI az ve öz (kart 164; kullanıcı kararı 9 Kas: "10-15 dk koşmasın, önemli şeylere baksın").** Faz 0'dan kalan taslak PR #6 (Postgres hizmeti, tam test, build, 20 dk zaman aşımı, eski taban) kapatılıp yerine tek, hafif iş akışı açıldı. Seçenekler: (a) #6'yı güncellemek (tasarımı ağır; her kapıyı koşuyor); (b) yeni hafif iş akışı (seçilen): tür denetimi, kalite ve veritabanı gerektirmeyen birim testleri paralel, ≤ 5 dk. Veritabanı testleri, build ve e2e CI'da yok: PM'in yerel birleştirme kapısı zaten tam testi koşuyor ve CI'da Postgres kurmak süreyi uzatıyor. Repo herkese açık olduğundan Actions ücretsizdir.
**Marka ve tanıtım sayfası yeniden (kart 167; kullanıcı kararları 9–10 Kas).** Kullanıcı arayüzü “aşırı AI slope” buldu: süs yıldızları kaldırıldı, mercan `#ff7a59`'dan `#ff6b7f`'a (pembeye) kaydırıldı, açık tema zemini krem (`#fffaf4`), koyu tema zemini lacivert oldu (önce `#14224a` önerildi; kullanıcı 10 Kas'ta daha koyu `#0e1a38`'i seçti, değer yalnız `globals.css`'te; kep tahtası logo rengi `#14224a` kaldı, marka rengidir). Logo 3. tur kararıyla `mezunportal.` (kepli “o”, yapışık n–p geçişi, yuvarlak mercan nokta); harfler Plus Jakarta Sans ExtraBold'dan dış hatlı çizildi, bu yüzden yazı tipi yüklenmese de logo bozulmaz. Seçenekler: (a) logoyu metin + CSS ile kurmak (taslak böyleydi; yazı tipi ve tarayıcı farkıyla kayar, favicon/e-postada yok); (b) dış hatlı SVG (seçilen). Tanıtım sayfası İÜ geneli yerine İÜ İktisat Fakültesi YBS'ye özel; ana başlık sabit, dokuz satır dönüyor (mesaj kataloğu dizi kabul etmediği için `rotating.line1…line9`). Sayılar yalnız 3 ve üstündeyse görünür. Telefon maketi, yörünge ve süs yıldızları kaldırıldı: yalnız tipografi, logo ve renk.
**LinkedIn profil PDF yolu (kart 172).** LinkedIn API veya kazıma yerine kullanıcının indirdiği PDF mevcut CV onay hattına kaynak işaretiyle girer; onaydan önce profil yazılmaz ve LinkedIn dosyası karar anında silinir. PDF metin çıkarıcı ve maskeleme durumu aşağıdaki kart 215 kararına göre belirlenir. Deneme modunun örnek verileri gerçek profil olarak sunulmaz.

**Faz 2 ekran cilası (kart 190): ortak bileşen, tek köşe ölçeği, sekme kaymasız.** Faz 2 ekranları #80 tasarım yönünden önce ya da hızlı yazılmıştı: ham `<button>/<input>/<select>`, kit dışı `rounded-2xl/3xl`, tema belirteci olmayan sınıflar (`text-muted`, `bg-background` stilsiz kalıyordu) ve çıplak boş durum paragrafları vardı. Etkinlik, ders rehberi, aylık özet ve ilan ekranları `Field/Input/Button/Badge/Card/IconChip/EmptyState/PageHeader`'a taşındı; yalnız sunum katmanı değişti, iş kuralı ve sözleşme aynı. Üç tasarım kararı: (1) Listedeki onay/ret/iptal düğmeleri gerekçe yokken kapalı bırakılmaz (tıklanmadan neden kapalı olduğu anlaşılmıyordu); tıklanınca sebep alanın altında söylenir ve odak alana gider. (2) `Tabs`, seçili sekmeyi `scrollIntoView` yerine yalnız şerit içinde yatay kaydırır: sekme şeridi ilk ekranın altındaysa tarayıcı sayfayı aşağı kaydırıp başlığı kesiyordu (şirket sayfası, puan yönetimi). (3) `ResponsiveRows` mobil kartı ilk hücreyi başlık, son hücreyi eylem alanı yapıp ortadakileri iki sütuna indirir; etiketler (`dt`) korunur (puan yönetimi sayfası 390 px'te 4565 → 3905 px).
**Görüşme formu 404'ü rota grubu `loading.tsx` sınırının üstünde verilir (triyaj).** Rota grubuna ortak `loading.tsx` iskeleti eklenince (`(kimlik)/loading.tsx`) hesap layout'undaki `notFound()` iskeletin altında kaldı: yabancı görüşme formu veri vermiyordu ama durum kodu 404 yerine 200 dönüyordu (iskelet önce gider, durum sonradan değişmez). Taraf denetimi `(kimlik)/layout.tsx`'e (sınırın üstüne, `feedback-route.ts`) taşındı; hesap layout'undaki `notFound()` savunma katmanı olarak kaldı. Bu layout'tan fırlatılan 404 üst sınıra gittiği için Türkçe ekran kök `not-found.tsx`'ten gelir. Aynı nedenle `(randevu)` ve `(profil)` grup iskeleti altındaki "bulunamadı" sayfaları durum kodu 200 ile döner (içerik verisizdir, yabancı ve olmayan kayıt aynı ekranı verir); bu rotalar için 404 durum kodu şartı yoktur, değişirse aynı yöntemle grup layout'una taşınır.

**Kullanım hissi (kart 207): eylem geri bildirimi tek kalıp.** Onay/kayıt/gönder eylemlerinde başarı geri bildirimi ekrandan ekrana değişiyordu (satır içi kutu, tam ekran, yönlendirme, hiç): ana eylemlerin hiçbirinde toast yoktu ve satır içi kutular sayfayı aşağı itiyordu. Tek kalıp: anında bekleyen düğme, çift gönderim kilidi, başarıda toast (ortak `useAction` + `useToast`; toast kök düzende yaşadığı için yönlendirmeden sonra da görünür), hatada satır içi kararlı metin ve **korunan veri** (başarıda form temizlenir, başarıda yönetim gerekçesi sıfırlanır). Ölçüm (Chromium, 390, sunucu eylemi yavaşlatılıp kesilerek) tek bir senaryo dosyasıdır (`tests/e2e/feel.spec.ts`). `Button`'a `disabledReasonId` eklendi: aynı sebebi paylaşan düğme grubunda sebep her düğmenin altında tekrarlanmaz, `aria-describedby` tek yazılı ipucuna bağlanır. Yükleme iskeleti: `ilanlarim` ve etkinlik **listesi** için eklendi; etkinlik listesi `(liste)` rota alt grubunda tutulur çünkü bir `loading.tsx` altındaki `notFound()` durum kodunu 200'de bırakır ve `etkinlikler/[id]` gerçek 404 vermelidir. Kapsam dışı kalan: uygulama içi bildirim kutusu yok (`/hesap/bildirimler` yalnız tercih ekranı), bu yüzden "bildirimi okundu yap" yerine "bildirim tercihini kaydet" ölçüldü; "ilan başvurusu" harici bağlantıdır. Yılın Mezunu yönetiminde (R1/R2 provası): karar penceresi her açılışta ve kapanışta temiz başlar, pencere hatası ayrı durumdadır (önce sayfadaki tek `message` hem başarıyı hem hatayı pencerenin alanına basıyordu); karar gerekçesi ile yeniden hesaplama gerekçesi ayrı durum ve ayrı hata taşır (önce tek `reason` ikisini paylaşıyor, pencerede yazılan metin arkadaki alana sızıyordu). Tören tarihinin 30 gün kuralı istemcide sunucuyla aynı `awardFreezeAt` ile denetlenir ve sebep tarih alanının altında yazılır; sunucunun `VALIDATION_INVALID` yanıtı iki nedene sahiptir (tarih çok yakın ya da dönem zaten donmuş), bu yüzden alanın altındaki metin ikisini de söyler ve ayrı bir hata kodu açılmadı (sunucu sözleşmesi bu kartın kapsamı dışındadır). Seçimden sonra kazanan kart `Bu yılın mezunu` rozeti alır, diğer kartlarda kapalı düğmelerin sebebi sayfada tek bir yerde yazılır (`disabledReasonId`), başarı toast'ı kişinin adını söyler. Yönetimde ilan 'Yayımla/Reddet' penceresi tek cümlelik gövde taşır.
**Dialog Tab sırası ve Safari (kart 209 takip).** Modal ve alt sayfada Tab/Shift+Tab sırası görünür odaklanabilir denetimler üzerinden elle yürütülür: Safari'nin varsayılan klavye tercihi düğme ve bağlantıları atlayabildiği için yalnız ilk/son öğede müdahale etmek odağın pencereden kaçmasını engellemiyordu. İlk odak ve Esc sonrası dönüş korunur.
**Mülakat tüyolarında güvenli toplam ve sayfalama (kart 205).** Sayfalar ve toplam, k-anonimlik, bulanık soru birleştirme ve kimlik denetimi tamamlandıktan sonra yalnız gösterilebilir şirket gruplarından üretilir. Önce şirketleri saymak bastırılan gruplar hakkında bilgi verebilir; tüm adayları hesaplamanın O(n) maliyeti pilot için kabul edilir, gerekirse sonraki fazda güvenli özet veya önbellek değerlendirilir.
**Hukuki metinler resmî dilde kalır, canlıdan önce okunur (PM, Faz 2 kapanışı).** Arayüz "sen" dilindedir (`docs/design.md` "Ses"), ama KVKK belgeleri (`docs/legal-drafts.md`) hukuk geleneği gereği resmî "siz" dilinde kalır; taslak hâli pilot ve deneme için yeterlidir. Canlıya almadan önce üniversitenin KVKK birimi ya da bir hukukçu bu metinleri okur (`BACKLOG.md` PILOT-LEGAL). Reddedilen: belgeleri de "sen" diline çevirmek: hukuki okurun beklediği biçimi bozar ve kullanıcıya fazladan bir onay turu yükler.
**Tanıtım sayfası masaüstünde tam genişlik, dönen satırda durdur düğmesi yok (kullanıcı kararı, 12 Kas).** Kullanıcı masaüstü koyu temada sayfayı gördü: "yanlar boş duruyor", "durdur/devam et tuşunu kaldır, yazı sürekli değişsin", "10 yazı". Kullanıcı kararı (12 Kas): görünür durdur düğmesi kaldırıldı; hover/odakta bekleme + azaltılmış hareket tercihi korunur (satır ~3,6 sn'de döner; fare ya da klavye odağı kahraman metnindeyken bekler; `prefers-reduced-motion`'da hiç dönmez; ekran okuyucuya canlı bölge değil, ilk satır bir kez okunur). Bu, WCAG 2.2.2'nin (5 sn'den uzun hareketi durdurma mekanizması) kullanıcı tarafından bilinçli gevşetilmesidir; telafi hover/odak bekletmesi ve azaltılmış hareket tercihidir, `localStorage` tercihi ve düğme metinleri (`pause*`) silindi. Düzen: kahraman ≥ 64 rem'de iki sütun, sağda ürünün kendi bileşenleriyle çizilmiş ÖRNEK kart kompozisyonu (deneyim, mentor, ilan; "Örnek görünüm" etiketli, dekoratif ve `inert`, gradyan/parlama yok), kapsayıcı 80 rem (≥100 rem'de 90 rem), bölüm başlıkları ve kapanış iki sütun. Sayı bandı 5 sayıyı (deneyim, mentor, görüşme, ilan, şirket) simgeli kartlarda gösterir; hepsi yine k ≥ 3 kuralına tabidir (`publicLandingCount`), yeni sayılar herkese açık toplamlardır (kişi verisi yok). Dönen satırlar 10'a çıktı (6. ve 7. satır PM/kullanıcı onaylı metinle değişti).

**Hukuki metinlerin ikinci taslağı (kart 667).** Kullanıcının metinleri yeniden yazma isteği üzerine altı
belge güncel uygulama davranışına göre sadeleştirildi. Metinlerde arayüzün “sen” hitabı kullanılıyor.
Aydınlatmayı okuma beyanı, şartların kabulü ve isteğe bağlı aktarım rızası formda ayrı ifade ediliyor.
Yenilenen belgeler için `taslak-2` geçerli. Profil fotoğrafı ile mezun ve firma aday kartları,
ilgili rıza kendi ayar ekranında yenilenene kadar gizlenir. Düzenli dış aktarımın dayanağı ile sağlayıcı
ve saklama koşulları hukuk incelemesinde belirlenir.


**Tanıtım takibi: çok geniş ekranda sayfa ölçeği, dokunmatikte bekletme yok (kullanıcı kararının devamı, 12 Kas).** Kullanıcı "sayfanın tamamına yay" demişti; 80/90 rem kapsayıcı 2560 px'te içeriği genişliğin yalnız %56'sına (3440'ta %42'sine) bırakıyordu. Yalnız kapsayıcıyı büyütmek satırları uzatır, yazıyı ve kartları küçük bırakır; bu yüzden `.landing` ≥ 125 rem'den başlayarak kademeli `zoom` alır (1,15 → 2; eşikler 125/140/160/190/215 rem) ve sayfa bütün olarak (yazı, kit kartları, boşluklar) orantılı büyür: içerik 2560'ta ≈ %83'ü kaplar. `zoom` rem tabanlı kit bileşenlerini büyütebilen tek yoldur (`rem`/`vw` karışımı bileşen başına tek tek ayar ister); desteklemeyen tarayıcıda (Firefox < 126) `@supports` ile devreye girmez, sayfa 1440 px ortalı kalır ve bozulmaz. 1440/1920 değişmez. Ayrıca dönen satırın fare bekletmesi yalnız `(hover: hover) and (pointer: fine)` cihazlarda bağlanır: telefonda bir dokunuş `mouseenter` bırakır ve satır bir daha dönmezdi ("o yazı paso değişsin"). Klavye odağı ve azaltılmış hareket her cihazda bekletir/durdurur.

**Uygulama içi bildirim kutusu (P2-05 sözü, kart 217).** Ölçüm: `NotificationIntent` yalnız e-posta çıkış kutusudur ve gönderince satırı siler; uygulama içi tek kayıt `JobMatch` idi (düz liste, ham tarih başlıklı, okundu yok, yalnız öğrenci). Karar: ayrı kalıcı `InAppNotification` tablosu (ekleyici migration), `stageNotification`'ın AYNI işleminde yazılır; ilan eşleşmesi ise alıcı başına ilana özel kayıttır (`stageJobMatches`), bu yüzden aynı günün üç eşleşmesi "Profiline uyan 3 yeni ilan var." olarak toplanır. Kutu e-posta tercihlerinden bağımsızdır (tercih ekranı zaten "hangi e-postaları almak istediğini seç" der; ekrana not düşüldü). Kayıt `kind` + `refId` taşır; metin ve bağlantı sunucu kataloğundan kurulur (bildirimde kişisel veri yok, bağlantı veritabanından ya da istemciden serbest metin gelmez). Gruplama kuralı: aynı tür + aynı İstanbul günü; sayfalama güne göredir (bir grup iki sayfaya bölünmez, tek gün sayfayı aşarsa o gün bütün okunur). Bir günü keyfi kayıt sayısında kesmek kalan kayıtları imlecin gerisinde bırakacağından gün bütünüyle okunur; büyük grubun okundu işlemi istek başına kimlik sınırına uygun parçalara ayrılır. Rozet sayısı da ürün verisidir: ilk çizim ve GET merkezî zorunlu onay kapısından geçer, oturum/menü uygunluğu bu veri denetiminin yerine geçmez. Kutuya girmeyenler: aylık özet (içeriği gönderim anında hesaplanır), pilot davet (alıcı kişisel adres) ve ilan özeti niyeti (eşleşmenin kendisi girer). Rozet kök düzende sunucudan gelir; kök düzen gezinmede yeniden çizilmediği için gezinme, pencere odağı ve okundu işaretleme sonrası küçük bir GET (`/api/bildirimler/okunmamis`) ile tazelenir; sunucu eylemi değildir, böylece eylem sayan ölçümlere ve çift gönderim kilitlerine karışmaz. Eski ilan eşleşmeleri (`JobMatch`) `20261112040000_in_app_notification_backfill` migration'ıyla kutuya OKUNMUŞ olarak taşındı (PM onaylı veri taşıması): yalnız ekler (hiçbir satırı silmez/değiştirmez), idempotenttir (`key` benzersiz, `ON CONFLICT DO NOTHING`), kişisel veri taşımaz (tür + ilan kimliği + zaman), yalnız hâlâ yayındaki ilanları ve silinmemiş kullanıcıları alır; okunmuş işaretlenir ki yükleme anında kimsenin rozeti dolmasın. Geri almada `readAt = createdAt` kaynağı kanıtlamaz: uygulamanın önceden okunan satırları da bu eşitliği taşıyabilir. Deploy öncesi yedek alınır; yalnız bu çalıştırmada eklendiği kimlik bazında kanıtlanan satırlar geri alınır. Böyle bir kayıt yoksa toplu silme yapılmaz, ileri düzeltme veya yedekten kurtarma seçilir. Bu sayede `/hesap/bildirimler`'deki ham tarihli düz eşleşme geçmişi kaldırıldı: uygulama içi bildirimler TEK yerdedir (`/bildirimler`), tercih ekranı yalnız e-posta tercihleri ve kutuya bağlantıdır. Okunmamış sayısı 100'de sınırlıdır ("99+"); kutu kayıtları silinmez ("sınırsız"), hesap silmede temizlenir.

**LinkedIn PDF metin çıkarıcı (kart 215).** `unpdf` 2.1.0 (MIT) sunucuda yerel PDF.js metin çıkarımı için seçildi; `pdfjs-dist` doğrudan entegrasyonuna göre daha küçük bir arayüz sağlar. Güvenilmeyen PDF sınırlı, sonlandırılabilir iş parçacığında işlenir. Mevcut CV hattında güvenilir kişisel veri maskeleyici bulunmadığından gerçek LLM için LinkedIn seçimi kapalı kalır; maskeleme ve metin sağlayıcısı bağlanmadan ham PDF veya metin dışarı gönderilmez. İşleme sırasında süreç RSS'i 384 MB'tan fazla büyürse (sıkıştırma bombası: V8 yığın sınırı ArrayBuffer'ı saymaz, 300 MB'a açılan 300 KB'lık akış +557 MB tepe bellek yaptı) iş parçacığı süre dolmadan sonlandırılır. Normal CV akışı metin çıkarmaz; sağlayıcıya yalnız PDF gider (rıza kapısı, K-04).
**LinkedIn PDF metin çıkarıcı (kart 215).** `unpdf` 2.1.0 (MIT) sunucuda yerel PDF.js metin çıkarımı için seçildi; `pdfjs-dist` doğrudan entegrasyonuna göre daha küçük bir arayüz sağlar. Güvenilmeyen PDF sınırlı, sonlandırılabilir iş parçacığında işlenir. Mevcut CV hattında güvenilir kişisel veri maskeleyici bulunmadığından gerçek LLM için LinkedIn seçimi kapalı kalır; maskeleme ve metin sağlayıcısı bağlanmadan ham PDF veya metin dışarı gönderilmez. İşleme sırasında süreç RSS'i 384 MB'tan fazla büyürse (sıkıştırma bombası: V8 yığın sınırı ArrayBuffer'ı saymaz, 300 MB'a açılan 300 KB'lık akış +557 MB tepe bellek yaptı) iş parçacığı süre dolmadan sonlandırılır. Kart 231 güncellemesiyle normal CV de LinkedIn gibi yerelde metin çıkarma → kişisel veri maskeleme → metin sağlayıcısı yolunu kullanır; gerçek sağlayıcıya ham PDF gitmez. Kart 232 PM kararı: ad maskelemesi kurum adıyla çakışsa da gizlilik önceliklidir; kurum eki istisnası maskeyi atlatacağından eklenmez. Eşadlı okulun kısmen maskelenmesi bilinen sınırdır; kullanıcı öneriyi onay ekranında düzeltebilir.
**E2E: WebKit kapsamı ve tek işçi zorunluluğu (kart 225, 12 Kas).** İsteğe bağlı WebKit projesi `E2E_WEBKIT=1` ile proje adı verilmeden koşulunca 110 testin hepsini WebKit'te de koşuyordu (varsayılan Chromium listesi 96); artık yalnız `webkit-*.spec.ts` dosyalarını (14 test) koşar, tek tek spec'leri WebKit'te denemek için kasıtlı `E2E_WEBKIT=all` kapısı kaldı. Testler ortak seed hesaplarını paylaştığı için `--workers=2` yarış kırmızısı üretiyordu; yarış yalnız birkaç spec arasında değil aynı hesapları kullanan bütün dosyalar arasındadır (kartta adı geçen dört spec kendi aralarında iki koşuda da geçti), bu yüzden hesabı birkaç spec için ayırmak çözüm olmaz. Kök çözüm (spec başına ayrı hesap/persona) büyük bir iştir; o gelene kadar `global-setup.ts` paralel koşuyu sessiz kırmızı yerine açık hatayla reddeder.

**E2E test sunucusunda Node kullanımdan kaldırma uyarıları kapalı (kart 118 takibi, 12 Kas).** pg'nin "Calling client.query() when the client is already executing a query" uyarısı Prisma 7 sorgu yorumlayıcısından geliyor (BACKLOG TD-027); Next dev sunucusu onu tarayıcı konsoluna iletir ve hata katmanı sol altta "1 Issue" rozeti çizer. 390 px'te rozet alt gezinmenin "Deneyim" bağlantısını örter ve uyarı süreç başına bir kez çıktığından taze sunucuda ilk koşan spec'in tıklaması 120 sn asılırdı. `devIndicators: false` zaten açıktı ama hata rozetini gizlemez, hata katmanı bilinçli açık kalır. Bu yüzden yalnız `playwright.config.ts` test sunucusu `NODE_OPTIONS=--no-deprecation` ile açılır (normal dev, birim ve DB koşuları uyarıyı görmeye devam eder); `a11y-tour`'daki `nextjs-portal` atlaması kaldırıldı.


**Yönetimde şikâyet toplamı ve boş durumlar (kart 246).** Ana panelin sayısı yalnız deneyim raporlarını saydığı için dolu ilan kuyruğu sıfır görünüyordu. Toplam iki kuyruğun açık satırlarını kapsar; ilan filtresi listeyle aynı hedef bölüm kapsamını paylaşır (yazıldığı bölümle karıştırılmaz). Bölüm sayısı kadar OR/JOIN üretilmez; tek ilişkisel hedef filtresi kullanılır ve 130 bölümde aynı rapor tek sayılır. Boş durum bölümünü açıkça adlandırır; iki kuyruk boşsa tek mesaj gösterilir. Son ilan kararında boşluğa geçiş, mevcut odak dönüşünü korur.
**Faz 1 çekirdek ekranların görsel cilası (kart 237, 190'ın Faz 1 karşılığı).** Ölçüm (25 ekran × 360/390/1440 × açık/koyu, `pnpm evidence` yöntemi): taşma, tek h1/main, 44 px hedef, gradyan, çıplak alan ve 12 px altı yazı yok; tek ölçülebilir bulgu mentor dizininde mobil başlık atlamasıydı (h1 → kart h3; filtre paneli kapalıyken h2 yok, kartların üstüne gizli h2 eklendi). Asıl kayıp sunum hiyerarşisindeydi. Kararlar: (1) **Mentor yüzü** her yerde aynıdır: baş harf avatarı (`Avatar`, dekoratif), ad, güncel konum ("unvan · şirket"), müsaitlik rozeti; üye profilinde giriş noktaları başlığın ALTINDA durur (önce sayfa sonundaydı, uzun profilde ekranın dışında kalıyordu) ve tek birincil eylem **"Randevu iste"**dir; randevu kapalıysa açık olan iletişim isteği birincil olur (sayfada her zaman bir birincil eylem vardır). "Referans verdi: 0" gibi sıfır sayacı gösterilmez. (2) **Deneyim okuma:** mülakat tüyoları öğrencinin aradığı kısım olduğundan zeminli kutuda numaralı satırlarla, süreç adımları numaralı, tavsiye sol çizgiyle ayrılır; başlıkla aynı olan "Kurum" satırı detayda gizlenir (moderasyonda gösterilmeye devam eder); satır uzunluğu `max-w-2xl` ile 75 karakter altında kalır. "Geri" bağlantısı okuyucuyu "Deneyimlerim"e götürüyordu: okuyucu listeye ("Deneyimlere dön"), yazar kendi listesine döner; sahiplik belirsizse güvenli varsayılan liste. (3) **Ana sayfa:** karşılama her zaman ilk şeydir ("Profilini tamamla" kutusu karşılamanın altına indi, sayfa düzeyinde değil panonun `notice` yuvasında); karşılamanın altında rolüne göre tek sıcak cümle, bekleyen iş varsa sayıyı söyler; boş "Bekleyen işlerin" bölümü tek satırlık sakin onay kartı oldu (eylemler zaten hemen altındaki kısayollardır). İş kuralı, sözleşme ve yetki değişmedi; yalnız sunum katmanı.

**Faz 1 cilası ikinci tur (kart 251, 237'nin "bilinçli bırakılan" listesi).** Beş ekran yalnız sunum olarak yenilendi; iş kuralı, yetki ve veri değişmedi. (1) Kendi profilim ~3000 px'ti: bilgi bölümleri katlanır (varsayılan kapalı; başlık düğmesi `aria-expanded`, özet "2 kayıt" `aria-describedby` ile okunur ve başlığın erişilebilir adını bozmaz), "Ekle/Düzenle" bölümü açmadan çalışır ve kayıttan sonra bölüm açılır; ilk ekranda tamamlanma + tek "sıradaki adım" (`pickNextStep`: doğrulama → temel bilgi → eğitim → beceri → tercihler; CV zaten ayrı kart) ve CV kartı kalır. Katkı puanı özeti ilk ekranda kalır (P1-16 kararı, `points.spec` ilk ekranda arar); "Hedefime ne kadar yakınım?" paneli bölümlerin altına indi, kapalı değil: e2e'ler onu görünür bekliyor. (2) Hesap menüsünde 13 kartlık tek "Görüşmeler ve içerikler" grubu amaca göre bölündü (Profil · Görüşmeler ve mentorluk · Staj ve iş · Yazdıklarım ve sorular · Bildirimler · Gizlilik ve veriler · Yönetim · Oturum); bağlantı satırı tek bileşende (`AccountLink`), masaüstünde iki sütun. (3) Randevu ayrıntısında zaman çizelgesi (talep → mentor onayı → görüşme → geri bildirim) yalnız `status`tan türetilir (`buildTimeline`); yolun bittiği durumda çizelge orada durur ve kalan adımlar gösterilmez. İptal onaydan önce mi sonra mı olduğu görünümden bilinmediği için "onaylandı" iddia etmez. Meet bağlantısı bilgi kartından önce gelir; ekranda tek birincil eylem vardır. (4) Deneyim formu tek uzun sayfaydı: bölümler numaralı kart + ilerleme şeridi (ilk eksik bölüm "şu anki adım"; doğrulama ve gönderme akışı DEĞİŞMEDİ, bölümler istenen sırayla doldurulur). Kaydedilmemiş değişiklik son kayıtla karşılaştırılır (yazıp silen "değişmemiş" sayılır); sekme kapatma `beforeunload` ile, uygulama içi bağlantı tıklaması yakalama aşamasında durdurulup "taslağı kaydet ve çık / kaydetmeden çık / burada kal" ile sorulur. Bilinen sınır: bu sürüm tarayıcı geçmişindeki Geri/İleri geçişini korumaz; bu yolda kaydedilmemiş metin kaybolabilir. Otomatik kayıt yoktur; form açıklaması ayrılmadan önce taslağı kaydetmeyi ister. Bu sunum paketinde bağlantı ve sekme kapatma koruması ile sınırlıdır. (5) Randevu boş durumu: sebep sıcak dille, tek eylem "Mentor bul" (`/mentorlar`). Yeni bağımlılık, env, migration yok.
**Başarısız bildirim niyeti saklama süresi (TD-018, kart 259, PM kararı).** Yükü zaten temizlenmiş `FAILED` niyetler operatör incelemesi için `failedAt` üzerinden 90 gün tutulur; bu süreyi aşanlar mevcut günlük görev düzeneğinde tek silme sorgusuyla temizlenir. Üç ay inceleme için yeterlidir; sınırsız saklama veri en azlığına uymaz. Tam 90 günlük sınır sonraki günlük koşuya kalır; `PENDING` ve başka tablolar korunur, yeni günlük veya kişisel veri kaydı üretilmez. Şema/migration değişmez.
**Panoya kopyalama tek kalıp (kart 255, 247 provası bulgusu).** `navigator.clipboard` yalnız güvenli bağlamda (https, localhost) vardır; telefonu `http://` ağ adresiyle açınca tanımsızdı ve ödül sayfasındaki "Doğrulama bağlantısını kopyala" yakalanan hatada form cümlesini ("Alanları kontrol edip yeniden dene.") gösteriyordu. Sitede panoya yazan tek yer o sayfadaki iki düğmeydi; ortak `copyToClipboard` (`src/lib/copy-to-clipboard.ts`: önce pano, olmazsa seçim + `execCommand('copy')`, hiçbirinde fırlatmaz) ve `CopyButton` (`src/components/ui`) eklendi. Başarıda mevcut toast; ikisi de olmazsa bağlama uygun tek cümle ("Kopyalanamadı. Bağlantıyı aşağıdan seçip kopyalayabilirsin.") ve metin seçili, salt okunur bir alanda belirir, odak oraya gider. Yeni kopyala düğmesi `CopyButton` kullanır; metinler `messages/tr.json`'dan prop olarak gelir (bileşende sabit metin yok).
**PM ekran turu düzeltmeleri, öğrenci tarafı (kart 264).** Yalnız sunum; iş kuralı, yetki ve veri değişmedi. (1) Dosya seçici: tarayıcının dile göre değişen "Choose File · No file chosen" görünümü yerine ortak `FilePicker` (`src/components/ui`): düğme ("PDF seç", seçilince "Dosyayı değiştir") + dosya adı ("Henüz dosya seçilmedi"). Gerçek `<input type="file">` korunur ve alanı örter (görünmez); tıklama, sürükle-bırak, klavye ve `FormData` okuması aynen çalışır. Etiket `Field` ile, dosya adı ve hata `aria-describedby` ile bağlanır. CV, belge ve davet yüklemesinde kullanılır. (2) Girişli ana sayfa ≥1024 px'te iki sütun; kod sırası telefon sırasıyla aynı kaldı (odak sırası görsel sırayı izler, 390 düzeni değişmedi). Sol: karşılama, onay kutusu, hikâye, bekleyen işler; sağ: kısayollar, yönetim, "Sana uyan ilanlar". Kısayollar mentor hesabında da sağ sütunu doldursun diye sağda; yeni sorgu eklenmedi (sayfada yaklaşan randevu/etkinlik verisi yok). (3) Arama blokları: `/ilanlar`'daki tek satırlık kalıp ortak `SearchBar` oldu (`[ara] [Ara] [Filtreler]`; etiket görünmez, ipucu yer tutucuda ve ekran okuyucuya açıklama olarak). `/deneyimler` ve `/sirketler` bunu kullanır; `FilterShell` telefondaki "Filtreler" düğmesini arama satırına geçirir (`search` prop'u; mentor dizini eski yerleşimde kalır). Terim birliği (`docs/design.md` "Filtre"): kullanıcıya görünen bütün "Süzgeç" metinleri "Filtre" yapıldı (yalnız iki `filters` anahtarı değil; "Filtreleri uygula/temizle" da, yoksa düğme "Filtreler", işlem "Süzgeçleri uygula" derdi). (6) Tanıtım sayıları < 768 px'te 3 sütunlu kompakt satır (6 sütunlu ızgara 1–5 kartı dengeler); ≥768 px değişmedi. (7) CV kaynak seçimi ortak `RadioGroup`'a geçti. (8) Deneme verisi: tamamlanmış örnek randevu İstanbul saatiyle 11:00 (UTC 08:00); `upsert` `update: {}` olduğu için var olan veritabanlarında eski satır kalır, yeni kurulumda görünür. Yeni bağımlılık, env ve migration yok.

**Mezun/akademisyen günü düzeltmeleri (kart 265, PM kararı).** Randevu listesi kimlik biçiminden tarih çıkarmak yerine önce REQUESTED talepleri (başlangıç artan), sonra diğer gelecekteki kayıtları (başlangıç artan, tam şimdi dahil), sonra geçmişi (başlangıç azalan) sıralar; aynı saatte kimlik yalnız kararlı eşitlik bağıdır. Aynı sıralama imleçten sonraki sorguya da uygulanır; imleç yalnız kendi katılımcı/durum kapsamında çözülür. Üç sınırlı sorguyla grup geçişi yapılır, bütün geçmiş belleğe alınmaz. CV incelemeleri kısayolu mentor olabilen üyede kalır: ayarsız üyeye mentor ayarlarına yönlendiren açıklama gösterir; yeni yetki veya CV erişimi açılmaz. Diğer değişiklikler karar sonrası odak ve bağlama uygun metinlerdir.
**İşçi kapanışı süre sınırlı ve açıkça çıkar (kart 262, 256 incelemesi bulgusu).** Ölçüm: `email-worker.ts` SIGTERM'de bütün `stop()` adımlarını ~75 ms'de bitiriyor (DB varken de silinmişken de), yine de tam e2e koşusunun başlattığı işçi sonra çıkmıyordu (4 tam koşunun 4'ünde `ppid 1` yetim; `SIGTERM` bir kez geldiği için ikincisi `stopping` korumasıyla yok sayılıyordu). Karar: kapanış başarıyla biterse `process.exit(0)`; hata ya da 20 sn (15 sn pg-boss zarif kapanışı + pay) aşımında sabit satır ve çıkış 1; ilk sinyalden 1 sn sonra gelen ikinci sinyal hemen çıkar (1 sn içindeki kopya, Ctrl+C'nin işçiye hem doğrudan hem üst süreçten gelmesidir, yok sayılır). Çalışma ortamları artık birlikte kapatılır (`allSettled`): biri hata verirse ötekiler açık kalıp işçiyi yaşatmaz. Testler işçiyi SIGTERM → bekle → SIGKILL ile kapatır (`tests/e2e/email-worker.ts`). Not: 20 sn içinde bitmeyen bir iş, işçi çıkınca tamamlanmamış kalır; pg-boss onu süre aşımından sonra kuyruğun yeniden deneme ayarına göre yeniden dener (iş en az bir kez işlenir).

**Test kapısında işçi/bellek hatası (TD-023, PM kararı).** Yerel 16 GB makinede eşzamanlı rol ve PM yükünde `Worker exited unexpectedly` veya `ERR_WORKER_OUT_OF_MEMORY` altyapı kaynaklı olabilir; yalnız tanınan düşmüş dosyalar bir kez yeniden koşulur ve kapı çıktısı bunu açıkça yazar. İkinci koşu da düşerse kapı kırmızıdır; tekrarlanan bellek sızıntısı böylece gizlenmez. Gerçek assertion hataları yeniden denenmez; hata metninde işçi/bellek hata kodu geçse bile `AssertionError` ve DOM beklentisinin `Error: expect(...)` çıktıları gerçek hata sayılır.

**Stres araması ve mülakat tüyoları (TD-022).** İlanın etkin/doğrulanmış yazar üyeliği eşdeğer bir indeksli EXISTS ile kontrol edilir; hedef ve üniversite görünürlüğü aynıdır. Mülakat tüyolarının üniversite/şirket kimlik bağlamı için ekleyici kapsayıcı indeks kullanılır; k≥3, kimlik denetimi ve güvenli gruplardan sonra sayfalama değişmez. Şirket seçilince indeks kullanılır; tüm şirketlerde planlayıcı başka indeks seçebilir. Hesap O(n) kalır, kalıcı önbellek yoktur.
**Adım göstergesi kabın genişliğine göre (kart 275, 270 ölçümü).** `Stepper`'ın özet ("Adım 2 / 5: Ad" + çubuk) ile yatay liste arasındaki geçişi ekran genişliğine (`md`) bağlıydı. Yatay listenin en dar hâli adım sayısı ve etiket uzunluğuyla büyür (deneyim formunda 5 adımda 629 px); form sütunu ise 472 px'tir. Bu yüzden liste 768 px ve üstündeki HER ekranda sütundan 157 px taşıyordu; sayfa yatay kayması yalnız kabın sol kenarı + 629 px görüntü alanını aştığı genişliklerde (768, 769, 1024, 1025 px) göründü. Geçiş artık `@container` + `@3xl` (kap ≥ 48 rem) ile kabın genişliğine bağlı: dar form sütununda her ekranda özet, geniş kapta liste. Yalnız sunum; sütun genişliği değişmedi. Koruma: birim (kap sorgusu sınıfları) ve e2e (360–1280 arası 11 genişlikte sayfa ve liste taşması 0).
**Tablet düzeltmeleri, EK 1 ve EK 2 (kart 275).** (EK 1, #134 incelemesi) Belge formunda dosya seçmeden göndermek "Seçtiğin dosya boş." diyordu: tarayıcı seçilmeyen dosya girdisi için adsız, 0 baytlık bir `File` gönderir. `graduationDocumentFormInput` bunu "seçilmedi" sayar (`DOCUMENT_REQUIRED`); adı olan boş dosya `DOCUMENT_EMPTY` kalır, yeni hata kodu yok. CV formunda dosya seçilince "Bir PDF dosyası seç." hatası kalkar; toplu davette 30 KB üstü dosya reddi `FilePicker` alanına bağlı hata olur ("Dosya çok büyük."). `/ilanlar` da ortak `SearchBar`'ı kullanır. `SearchBar` satırı sarabilir ve `wideTrailing` verilince girdi en az 10 rem kalır (360 px'te "Filtreler (1)" ile girdi 105 px'e düşüyordu). Alt sınır HER ZAMAN uygulanmaz: sabit 160 px, filtre yokken de düğmeyi alt satıra itip `/ilanlar`'ın mobil ilk ekranındaki iki kartı 17 px aşağı kaydırıyordu (e2e yakaladı); `/ilanlar`'ın "Filtreler" düğmesi sayı göstermediği için uzamaz ve bayrağı vermez. (EK 2) `/randevular` 1920'de 512 px'lik telefon sütununda kalıyordu; ≥1280 px'te sütun `max-w-5xl` olur ve kartlar iki sütun akar, 390/768 px aynı kalır. Tek randevusu olan hesapta sağ yarı boş kalır (yeni sorgu eklenmedi). Yeni bağımlılık, env, migration yok.
**Koyu tema taraması (kart 280).** Koyu tema hiç bütünüyle taranmamıştı. 390 px koyu kipte 4 kişi + girişsiz kullanıcı için 88 ekran (90 rotanın ikisinde ayrıntı bağlantısı yok) ve 7 etkileşimli durum (filtre alt sayfaları, açık bölüm, bildirim, kapatma onayı) HESAPLANMIŞ stilden WCAG AA ölçüldü: 3000 metin, 5 yer tutucu, 190 kontrol, 991 simge. Metin ve yer tutucuda hata yok ve eşiğe 0,7 puandan yakın çift yok: token çiftleri (`contrast.test.ts`) ekranda doğru birleşiyor. Tek gerçek bulgu bir BİLEŞEN hatasıydı: toplu davetteki ham `<textarea>` kontrol sınırında dekoratif `border` token'ını kullanıyordu (koyu 1,77:1, açık 1,27:1; kontrol sınırı 3:1 ister). Kit `Field` + `Textarea` (`border-border-control`: koyu 5,49:1, açık 4,1:1) ve `Button`'a geçti. Token değeri değişmedi; yeni renk adı yok. Kalıcı koruma: `tests/e2e/dark-theme.spec.ts` seçili 15 ekranda aynı ölçümü koyu 390 px'te koşar (devre dışı, görünmez ve tarayıcı çizimli onay kutusu/radyo hariç). Bilinen sınır: tarayıcının kendi çizdiği onay kutuları ve radyo düğmeleri (`accent-primary`) hesaplanmış stilden ölçülemez; piksel ölçümü `/ilanlar` filtresindeki onay kutusunda sınır 4,65:1 verdi (geçer) ama kit `Checkbox`'tan farklı gri çizilir; kit bileşenine taşınması ayrı iştir. Ölçüm yalnız Chromium'dadır.
**E-posta şablonları turu (kart 291).** 37 e-posta (36 şablon, randevu onayı iki biçimde) sentetik veriyle gerçek üreticilerden (`decorateEmail`, `buildAppointmentEmail`, auth portu, özet) üretildi ve 360/390 genişlikte açık/koyu ölçüldü. Yatay taşma, 44 px altı düğme, harici/göreli bağlantı ve koyu kipte düşük karşıtlık yoktu. Bulunanlar ve çözümler (yalnız sunum katmanı; kuyruk, outbox ve gönderim mantığı değişmedi): (1) altbilgi 13 px'ti → 14 px, tercih bağlantısı dikey dolguyla ≥ 44 px dokunma alanı. (2) Ön izleme metni yoktu; gelen kutusu önizlemesi "mezunportal. Merhaba, …" ile başlıyordu → gizli `email-preheader` öğesi ilk cümleyi taşır (`preheaderOf`: selamlama ve bağlantı atılır; gerekçe/not satırları ilk cümleden sonra geldiği için kilit ekranına düşmez). (3) `<title>`, `<meta charset>` ve `supported-color-schemes` eksikti → eklendi. (4) Mezun "hâlâ çalışıyor musun" e-postasında "Hayır" cevabı düğme değil, yanında sıkışmış ham jetonlu uzun adresti → iki ayrı düğme (Evet birincil, Hayır ikincil çerçeveli); düz metin kopya da üç satıra ayrıldı. (4b) Ana eylem düğmesi cümle ortasında kalıyordu ("…giriş sayfasını aç: [Daveti kabul et]") → satır başında değilse kendi satırına iner. (5) Diğer ikincil iç bağlantılar (aylık özet aboneliği) artık uzun jeton yerine kısa adres gösterir; `href` aynıdır. (6) Dört konu satırı anlamsızdı ("Deneyimin hakkında", "SSS talebin hakkında", "İlanın hakkında", "Referansın hakkında") → "…incelendi" / "Referansında güncelleme var"; ret konularında "reddedildi" bilerek yazılmadı (kilit ekranında gerekçesiz görünmesin), "Sorun SSS'de yayınlandı" ("Sorun" = problem) "Sorduğun soru SSS'de yayınlandı" oldu. KRİTİK KISIT: aylık özetin gönderim anı denetimi (`notification-preferences.ts`) kayıtlı DÜZ METNİ yeniden üretilen metinle karşılaştırır; bu yüzden düz metin altbilgisi ve özet metni bu kartta DEĞİŞTİRİLMEDİ (değişirse kuyruktaki özetler sessizce düşer). (Bu kısıt kart 300 / TD-028 ile kalktı: denetim artık veriye bakar, bir sonraki kayda bkz.) HTML bu karşılaştırmaya girmez. Bilinen sınırlar (ölçülmedi): Gmail koyu kipi `prefers-color-scheme` yerine kendi dönüşümünü uygular; Outlook masaüstü `a` dolgusunu yok sayar (düğme metne yapışık görünebilir); `List-Unsubscribe` başlığı aktarım katmanında yok (gönderim mantığı bu kartın dışında); markadaki Mercan noktası açık zeminde 2,64:1 (logo metni olduğu için WCAG karşıtlık istisnası). Yeni bağımlılık, env, migration yok.
**Yerli onay kutusu ve radyolar kit bileşenlerine (kart 286, 280 taramasının kapsam dışı listesi).** Tarayıcının kendi çizdiği `<input type="checkbox|radio">` (13–20 px, gri) kit `Checkbox`/`RadioGroup`'tan farklıydı; koyu temada seçilmemiş yerli radyo düz koyu gri dolu daire gibi çizildiği için seçili/seçilmemiş ayrımı zorlaşıyordu. Kit'e küçük bir ek: `RadioGroup` seçeneğinin radyo girdisi `Radio` (`src/components/ui/radio.tsx`) olarak çıkarıldı (24 px, `border-control` halka, seçiliyken `primary` dolu; `RadioGroup` artık onu kullanır, davranış aynı). Kendi etiket kartını kuran ekranlar (geri bildirim büyük seçenekleri, SSS cevap kartları) kartlarını ve ≥ 44–48 px tıklama alanını koruyup yalnız girdiyi `Radio` yapar; iş arayan rıza onayı ve iletişim alanı seçimi kit `Checkbox`'tır. Form adı, değer, varsayılan seçili ve devre dışı durumlar aynıdır (sunucu eylemleri aynı alanı alır). Kit dışında `type="checkbox|radio"` yazmak ESLint kuralıyla (`eslint.config.mjs`, `no-restricted-syntax`) yasaktır: ilk sürümde kaynağı okuyan bir test vardı, ama `docs/engineering.md` "ekran kaynağı deseni testle değil lint kuralıyla korunur" der; R1 incelemesinde lint kuralına çevrildi, test silindi. İstisnalar: kitin kendisi, bileşen galerisi ve test dosyaları. Koyu tema korumasına (`dark-theme.spec.ts`) R1 notları eklendi: her rota için yanıt durumu 200 ve son adres doğrulaması (var olmayan sayfada da yeşil çıkıyordu) ve renk ayrıştırması tarayıcının kendi renk motoruyla (`oklab`/`color-mix`/saydam renkler artık şeffaf sayılmaz; çözülemeyen renk hata verir). Davet gönderiminin çift gönderim birim testi, formun yalnız durum (`pending`) tabanlı kilide güvendiğini ve iki hızlı tıklamada iki istek gittiğini ortaya çıkardı; diğer formlar gibi eşzamanlı `ref` kilidi eklendi.


**pg eşzamanlı sorgu uyarısı incelemesi (TD-027, kart 294).** Prisma 7.10.1, adapter-pg 7.10.1 ve pg 8.23.1 ile `loadActor` (`src/server/permissions/actor.ts`) işlem içinde üyelik, yetki ve mentor ilişkilerini yüklerken yorumlayıcı tek pg istemcisine eşzamanlı sorgu yollar; ayrı `Promise.all` kullanılan işlem yolları da vardır. Yerel yeniden üretim: `NODE_OPTIONS="--conditions=react-server --trace-deprecation" pnpm exec tsx scripts/td027-probe.ts`; uyarı sürerse çıkış 1, düzelince 0 olur (yalnız seed veritabanından okur). 13 Kasım 2026 itibarıyla kurulu 7.x Prisma/adapter ve 8.x pg sürümlerinden daha yeni kararlı sürüm bulunmadı. Yukarı akışta benzer hata açık: https://github.com/prisma/orm/issues/29407. Deneyde ilişkileri ayrı ve sıralı okumak 60 ölçümde aynı sonuçları verdi (yerelde medyan 5,48 → 5,42 ms; ağ gecikmesindeki maliyet ayrıca ölçülmedi), fakat yetki okuması dışında işlem içi eşzamanlı yollar kaldığından bu tek değişiklik borcu kapatmaz. PM kararı: Bu turda yetki çekirdeği değiştirilmez; düzeltme pg@9 geçişinde veya başka bir yetki işi sırasında güvenlik incelemesiyle ele alınır. Uyarı gizlenerek çözülmüş sayılmaz; e2e'deki mevcut geçici `--no-deprecation` istisnası ve TD-027, kapsamlı düzeltmeye kadar kalır.
**WebKit turu P3'leri (kart 284, R1 kart 282 bulguları).** Dört küçük düzeltme; renklere ve koyu tema token'larına dokunulmadı. (1) `CopyButton` başarısızlık alanı ve `FilePicker` sabit alt gezinmenin ve yapışkan çubuğun arkasında kalıyordu: `focus()` WebKit'te hiç kaydırmaz, Chromium'da alanı kenarda bırakır; ama `scrollIntoView({ block: 'nearest' })` `scroll-margin`'i iki motorda da uygular. Çözüm: `scroll-above-bars` payı (globals.css; alt gezinme 4,5 rem + çubuk) ve odaktan sonra açık `scrollIntoView`. `FilePicker` dokunma/fare odağında kaydırmaz (basma ile bırakma arasında sayfa kayarsa tıklama başka öğeye düşebilir; gerçek cihazda denenmedi), klavye odağında (`:focus-visible`) ve dosya seçilince kaydırır. (2) Boş GET alanları adrese girmez (`/ilanlar?q=ornek&departmentId=&…` → `?q=ornek`): `formdata` olayında boş metinler atılır (`omitEmptyFields`; Safari 15+, olay yoksa ya da JavaScript kapalıysa form eskisi gibi gider). (3) Arama girdisi için alt sınır 7,5 rem (120 px): 360 px'te satır tek kalır, 320 px'te (girdi 87-95 px, yerli temizle düğmesi "ornek"i kesiyordu) "Filtreler" alt satıra iner. (4) CV "CV'yi oku" çubuğu dosya seçilene kadar yapışkan DEĞİL: dosya yokken işe yaramaz ve 390/375/320 px'te seçicinin %44/%38/%60'ını örtüyordu; dosya seçilince yapışır ve seçici çubuğun üstüne alınır. Bedeli: ilk ekranda düğme dosya seçilene kadar alt gezinmenin altında kalır (önceden 390/375'te görünürdü). Ölçüm WebKit + Chromium, Playwright cihaz profili; gerçek iPhone'da denenmedi.

**Aylık özet gönderim anı denetimi veriye bağlandı (kart 300, TD-028).** `maySendNotification` aylık özeti gönderimde yeniden üretip konu ve DÜZ METNİ kuyruktakiyle karşılaştırıyordu (amaç meşru: bayat özeti göndermemek). Ölçüldü: tercih ve veri aynıyken yalnız `APP_URL` ya da `BETTER_AUTH_SECRET` (abonelik jetonu) değişince, ya da altbilgi/`tr.json` metni düzelince kuyruktaki bütün özetler o ay için sessizce düşüyordu; satır kullanıcı hiçbir şeyi kapatmadığı hâlde `EMAIL_PREFERENCE_DISABLED` yazıyor, günlük yoktu ve anahtar kaldığı için ay içinde yeniden denenmiyordu. Canlıya alımda `APP_URL` değişeceği için pilot öncesi kapatıldı. Karar: bayatlık VERİYLE ölçülür. `digestFingerprint` (`rules/digest.ts`): dönem + deneyim/ilan/etkinlik KİMLİKLERİ (küme) + başvuru dönemi etiketleri (firma/sektör adı) + puanlar, sha256 (metin, adres, jeton, `APP_URL`, gizli anahtar ve `tr.json` etiketleri girmez). Kuyruğa alırken `QueuedEmail.digestFingerprint` (kuyruk YÜKÜNDE, Prisma şeması ve migration değişmedi) yazılır, gönderimde aynı veriden yeniden hesaplanıp karşılaştırılır. Alan `queuedEmailSchema`'da olmak ZORUNDA: şemada olmazsa `safeParse` onu siler ve denetim sessizce eski metin karşılaştırmasına dönerdi; `queued[0].digestFingerprint` testle korunur. Parmak izinden ÖNCE kuyruğa alınmış kayıtlar (alan yok) geçiş dönemi için eski metin denetimiyle doğrulanır (bilinen sınır: onlar `APP_URL` değişimine duyarlı kalır; kuyruk yeni kayıtlarla dolunca bu dal ölü kalır). Sebep kodları: `decideNotification` karar SEBEBİYLE döner (`maySendNotification` yalnız boolean sarmalayıcıdır). `EMAIL_PREFERENCE_DISABLED` yalnız kullanıcı bildirimi gerçekten kapattığında yazılır; kuyruktaki içerik bayatsa `DIGEST_STALE`, `JOB_MATCH_STALE`, `APPLICATION_WINDOW_STALE` (bu iki dalın karşılaştırma mantığı değişmedi, yalnız kod); alıcı artık uygun değilse (hesap silindi/yasaklı, adres değişti, davetli artık üye, onay çekildi) `EMAIL_RECIPIENT_INELIGIBLE`. Bunlar `EmailLog.errorCode`'a yazılan İÇ dizgelerdir ve kullanıcıya dönmez; bu yüzden `src/lib/errors.ts` ve `messages/tr.json` `errors.codes` kaydına EKLENMEDİ (AGENTS §3 kuralı kullanıcıya dönen hata içindir); `EmailFailureCode` tipi ve db testleri korur. Bayat içerik `email.stale` olay adıyla günlüğe düşer (günlük kuralı aynı: alıcı, sebep ve gövde yazılmaz; sebep çıkış kutusu satırındadır). Kilit ekranı politikası (#144 P3'leri): konu satırında "reddedildi" yazılmamasıyla aynı gerekçeyle ön izleme (preheader) kişi adı, e-posta adresi, işveren adı ve gerekçe taşımaz; randevu e-postaları, e-posta değişikliği onayı ve "hâlâ çalışıyor musun" sabit, genel bir cümle kullanır (ayrıntı gövdede kalır), başka şablonun ilk cümlesinde e-posta adresi çıkarsa genel cümleye düşer; `email-presentation-security.test.ts` bunu gerçek üreticilerle ve katalogdaki bütün e-posta metinleri için tamlık denetimiyle korur (yeni şablon ilk cümlesine kişisel bilgi sızdırırsa test kırılır). Belge ret konusu "Mezun belgen onaylanamadı" → "Mezun belgen incelendi" (diğer ret konularıyla tutarlı).
**Boş platform turu (kart 298).** Bütün turlar zengin deneme verisiyle yapılmıştı; pilotun ilk günü platform neredeyse boş olacak. Kendi veritabanına yalnız zorunlu veri yazıldı (kurum/bölüm, ders sözlüğü, test kişileri, etiket, sözlük, puan kuralı; deneme içeriği ve örnek görüşme yok, test mentorları pasif) ve 6 kişi için (öğrenci, mezun, akademisyen, bölüm ve sistem yöneticisi, girişsiz) 120 ekran 390 px'te, öğrenci ve tanıtım sayfası ayrıca 1440 px'te gezildi; yatay taşma ve hata yok. İlkeler: (1) Filtre ya da arama yokken boş sonuç "bulunamadı" demez ("Bu filtrelerle deneyim bulunamadı", "Şirket bulunamadı" ilk gün yanlış anlatıyordu); "henüz yok" der. (2) Filtre/arama yokken "0 sonuç / 0 ilan / 0 soru / 0 şirketten soru bulundu" yazılmaz; sayaç ilk kayıtla ya da filtreyle görünür (`FilterShell.hideCount`). (3) Her boş ekranda tek, rol için doğru eylem (öğrenciye "ilan ver" denmez; ilan verebilen role "ilk ilanı sen paylaş"). (4) k≥3 eşiği ölü sayfa hissi vermeden, gerekçesiyle söylenir: şirket sayfası, mülakat tüyoları, başvuru takvimi (dönem), ders rehberi (ders sonucu) için "en az üç farklı kişi". Kural, sorgu ve eşik değişmedi; yalnız metin ve boş dal. Tanıtım sayfası "Şu ana kadar" sayıları: her sayı ayrı ayrı 3'ün altındaysa hiç basılmaz ve hiçbiri yoksa bant hiç çizilmez, yani 0 hiçbir yerde görünmez; bu zaten doğruydu ve testle kilitli (`landing.test.tsx`, `landing.test.ts`), yeni bir şey eklenmedi. Gizlilik notu da yalnız bant varken görünür. Bilerek bırakılanlar: (a) öğrencinin "Randevularım" boş durumundaki "Mentor bul" mentör yokken de boş mentör dizinine gider (dizin artık "deneyimlere bak" yolunu gösterir); (b) `/hesap/referanslar` boş metni tüm roller için ortak ve eylemsiz; (c) `/deneyimlerim`, `/ilanlarim` ve ilan verebilenin `/ilanlar` ekranında başlıktaki ve boş durumdaki eylem aynı hedefe gider (iki düğme, tek eylem); (d) mentor ve akademisyen için `/mentorlar` boş durumu rolden bağımsız "Deneyimlere bak" der (mentorluğu açma yolu ana sayfa ve hesaptadır); (e) `/hesap/sss` alan etiketi "Sorun" ("sorun" = problem okunabilir) ayrı küçük iş. Yeni bağımlılık, env, migration yok.

**Bayat çıkan aylık özet o ay kaybolmaz: ay başına en çok bir kez yeniden üretilir (kart 307, TD-028 devamı).** Kuyruktayken veri değişince özet `DIGEST_STALE` ile düşüyordu ve satırın kalıcı anahtarı (`monthly-digest:<kullanıcı>:<ay>`) o ay yeni özeti engelliyordu: kullanıcı o ayın özetini hiç almıyordu. PM kararı: bayat çıkan özet ertesi planlayıcı koşusunda taze veriyle bir kez daha üretilir. Uygulama: her deneme kendi anahtarını alır (ilk `…:<ay>`, yeniden üretim `…:<ay>:r1`; `monthlyDigestKey`, sınır `DIGEST_MAX_REGENERATIONS = 1`, `rules/digest.ts`). `nextMonthlyDigestKey` (`services/monthly-digest.ts`) sıradaki anahtarı seçer: satır yoksa o anahtar; satır yalnız `DIGEST_STALE` ile düşmüşse bir sonraki; gitmiş, kuyrukta bekleyen ya da başka nedenle düşmüş (tercih kapalı, alıcı uygun değil, taşıma hatası) satırdan sonra yeniden üretim YOK; `:r1` de bayat çıkarsa ay biter ve `DIGEST_STALE` kalır. Planlayıcı ve işçi aynı fonksiyonu çağırır; işçide kullanıcı kilidi altında ve işlemin içinde okunur, iki işçi yarışırsa ikincisi birincinin `:r1` satırını görüp çıkar, anahtar tekilliği çift gönderimi ayrıca engeller. **Karttaki "anahtar serbest bırakılır" ifadesinden ayrıldık:** bayat satırı yeniden adlandırmak yerine yeni anahtar türetildi. Anahtar el değiştirirse aynı kuyruk işinin yeniden teslimi satırı bulamaz (`EMAIL_LOG_MISSING` fırlatır, pg-boss denemeleri tüketilir), bayat satırın denetim izi kaybolur ve yeniden adlandırma ile yeni satır arasında yarış penceresi açılır; yeni anahtarda bayat satır olduğu gibi kalır. Bunun için `decideNotification` ayı anahtardan `.at(-1)` ile okumaz, `digestCycleOfKey` kullanır (`:r1` eki aksi halde her yeniden üretimi bayat sayardı). Kuyruk yükü, şema ve migration değişmedi. Bilinen sınır: planlayıcı ayın yalnız ilk 7 gününde koşar; bayatlık o pencereden sonra olursa yeniden üretim hakkı kullanılamaz (pencere ürün kararı, değiştirilmedi).
**Boş durum turundan kalan işler (kart 305).** (1) `/hesap/sss` alan etiketi "Sorun" ("sorun" = problem okunabiliyordu) → "Sorduğun soru" + yardım metni. (2) Boşken tek düğme: `/deneyimlerim` alttaki yapışkan "Deneyim yaz" çubuğu, `/ilanlarim` ve ilan verebilenin `/ilanlar` ekranı başlıktaki "İlan ver" gizlenir, boş durumun düğmesi kalır; dolu düzen aynı. (3) `/hesap/referanslar` boş durumu rolüne göre: mezun ("Referans verdim" tek eylem; başlıktaki gizlenir), öğrenci ve diğer roller eylemsiz ama nedeni yazılı ("referansı yalnız mezun başlatır"), inceleme kendi cümlesi. (4) `/mentorlar` boş dizin: mentor olabilen ama profili kapalı rolde "Mentor ayarlarını aç" (öğrencide "Deneyimlere bak" kalır); rol sayfada `getMyMentorSettings().eligible` ile bilinir. (5) Randevularım "Giden" boşken dizinde bu kullanıcının görebildiği hiç mentor yoksa "Mentor bul" yerine "henüz mentor listelenmiyor" + deneyimlere yönlendirme (`searchMentors({}).total === 0`; mentor varsa bugünkü). EK 6 (PM kararı): ret ve yönlendirme e-postalarının (deneyim, SSS ret ve mentora yönlendirme, ilan, mezun belgesi) önizlemesi de konu satırı gibi sonucu söylemez; nötr "… incelendi; ayrıntılar e-postada" der, sonuç gövdede kalır (`REVIEWED_PREVIEW`); politika testi her ret metnini kapsar ve katalogda adı ret/yönlendirme/red diyen yeni metin eklenince kırılır. Dikkat: yalnız ret nötr olunca onay e-postalarının önizlemesi ("… incelendi ve yayınlandı") hâlâ olumlu sonucu söylüyor, yani kilit ekranında "nötr = olumsuz" çıkarımı mümkün kalır; PM kararı yalnız retti, onay önizlemelerini de aynı nötr cümleye almak ayrı küçük iş önerisidir. EK 2 (#148 R1 notları): mülakat tüyolarında süzgeçle eşleşme yokken eski "henüz yok ve gizlilik" cümlesi yanlıştı → "Bu seçimle eşleşen soru yok" + süzgeci temizle (gizlilik cümlesi yalnız `insufficient` iken); aralık dışı sayfada toplam sayı ile "henüz yok" çelişiyordu → deneyim araması, mentör dizini, ilanlar, SSS ve mülakat tüyolarında "Bu sayfada sonuç yok" + ilk sayfa bağlantısı (deneyim araması ve SSS toplamı pencere sayımıyla 0 geldiği için sayaç da gizlenir); SSS arama sayacı testi eklendi. Yeni bağımlılık, env, migration yok.

**Gerçek ilk giriş turu (kart 313).** Test girişi olmadan gerçek akış (okul e-postası → e-postadaki bağlantı → onay → doğrulama → başlangıç; mezun: kişisel e-posta → belge → inceleme → yönetici onayı → onay e-postası) 390 px açık, sonra koyu ve 1440 px'te gezildi; hata yolları da denendi (İÜ dışı adres, büyük harf ve boşluklu adres, kullanılmış ve süresi dolmuş bağlantı, başka tarayıcıda açma, hız sınırı). Yalnız sunum değişti; kimlik, jeton ve hız sınırı mantığı aynı. (1) İlk onaydan sonra dönüş yolu yoksa ana sayfaya gidilir; eskiden `/hesap` ayarlar sayfasına düşüyordu ve sıradaki adım orada görünmüyordu. (2) Üyelik başarı ekranının tek eylemi "Başlangıç adımlarına geç" (`/baslangic`); eskiden "Durumu gör" iki ara sayfa daha açtırıyordu. Ana sayfadaki doğrulama kartı öğrenci ve akademisyeni doğrudan üyelik formuna götürür (araya tek düğmeli durum sayfası girmez); kişisel e-postayla gelen mezun (`emailKind === 'OTHER'`) için kart ve durum sayfası "Mezun belgeni yükle" der (eskiden öğrenciye yönelik genel metin). Ölçü (e2e adım farkı): onay kaydından başlangıç adımlarına 6 dokunuş (Ana sekmesi, Doğrulamaya git, Üyeliğini doğrula, Durumu gör, Ana sayfaya dön, Profilini tamamla) → 2 (Doğrulamaya git, Başlangıç adımlarına geç). (3) "E-postanı kontrol et" ekranı bağlantının süresini ve tek kullanımlık olduğunu söyler (süre e-postadaki `SIGN_IN_LINK_MINUTES` sabitinden gelir; ikisi birlikte değişir) ve adres yanlışsa girişe dönmeyi yazar. **Devredilen bulgu (mantığa dokunulmadı):** doğrulama ucunda IP başına 5 dakikada 10 isteklik sınır var; kampüs ağında aynı IP'den giren sınıf ilk girişte "Çok fazla deneme yaptın" görebilir. PM kararı W2'nin 314 kartına (EK B4) gitti. (4) **PM kararı (EK): onay e-postaları da nötr.** Konu ve ön izleme sonucu söylemez: deneyim, SSS (yayın ve mentora yönlendirme), ilan ve mezun belgesi onayları "… incelendi; ayrıntılar e-postada" der, sonuç gövdede kalır, düz metin gövdesi değişmedi. Gerekçe: kart 305'te yalnız ret nötr yapılınca onayın olumlu ön izlemesi kilit ekranında "nötr = olumsuz" çıkarımına izin veriyordu. Politika testi onay ve ret için tek kural ("ön izlemede inceleme sonucu yok"); katalogda adı onay/yayın/ret/yönlendirme diyen yeni bir metin listeye eklenmezse test kırılır. Randevu e-postalarının konusu hâlâ kararı söylüyor (ayrı iş).

**İlk giriş turu P3'leri (kart 316, 313 sonucu + #152 R1 notları).** (1) "E-postanı kontrol et" ekranı bağlantı istenen adresi (kullanıcının kendi yazdığı, maskesiz: maske yazım hatasını gizlerdi) ve "Farklı adres gir" bağlantısını gösterir. Adres URL'ye, çereze, sunucuya ve günlüğe girmez; yalnız o sekmenin `sessionStorage`'ında durur (sekme kapanınca gider; bellek kapalıysa ekran adressiz de eksiksizdir); ortak bilgisayarda sonraki kişi görmesin diye giriş tamamlanınca (oturumlu bir ekran çizilince) ve oturum kapatılınca da silinir; saklanan ve gösterilen adres en çok 254 karakterdir (testle kilitli). Başka tarayıcıda açılan bağlantı isteği yapan sekmeyi beklemede bırakır; otomatik algılama kimlik mantığına dokunurdu, bu yüzden sabit yardım cümlesi yazıldı ("başka bir tarayıcıda ya da cihazda açtıysan orada giriş yapmış olursun; bu sekmeyi kapatabilirsin"). (2) Zorunlu onay beklerken (oturum var, güncel onay yok) alt sekme çubuğu ve masaüstü yan menü çizilmez: sekmelerin hepsi onaya geri yolluyordu. Karar `AppShell`'de sunucudan gelir (`consentPending`), yol adından çıkarılmaz ve yalnız `CONSENT_REQUIRED` hatasında verilir (veritabanı gibi başka bir hata gezinmeyi gizlemez); yapışkan eylem çubuğu ekranın dibine iner. Başlangıç adımlarında (`/baslangic`) alt çubuk **açık kaldı**: oradaki sekmeler çalışıyor ve adım çubuğu alt gezinmenin yüksekliğine göre konumlu; kapatmak ayrı bir düzen işi. (3) Mezun belgesi onay e-postasının düğmesi "Başlangıç adımlarına geç" → `/baslangic` (eskiden durum sayfasıydı: bir ara sayfa); ret e-postası yeniden başvuru için durum sayfasında kalır. (4) Mülakat tüyolarında süzgeç varken boş sonuç tek eylem olarak "Filtreleri temizle"yi söyler. Eşleşme gerçekten yoksa başlık "Bu seçimle eşleşen soru yok"; gizlilik eşiğinin altında kalan bir şirket varsa "eşleşen yok" fazla kesindir (soru var ama gösterilemiyor olabilir), başlık "Bu seçimde henüz gösterilebilecek soru yok" olur ve altına gizlilik gerekçesi yazılır. Eşik ve hesap değişmedi; metin sayı, yer tutucu ya da şirket adı vermez (sabit dize; testle kilitli: ileride biri sayı eklerse kırılır). Süzgeçsiz hâl aynı kaldı. (5) Önizleme tamlık testi adlandırmaya değil içeriğe bağlandı: katalogdaki her e-posta metninin ham ön izlemesi (ilk cümle) sonuç sözcüğü ("yayınlandı", "onaylandı", "reddedildi", …) taşıyorsa metin ya nötr cümleye bağlı (`REJECTIONS`) ya da gerekçesiyle "bilerek serbest" (randevu onayı: PM kararı, gizli değil ve işe yarar; bağlantı eklendi: karar değil) olmalı; yeni şablon adı ne olursa olsun bu kuralı geçmeden eklenemez. `/mentorlar` ve `/randevular` sayfa dosyalarındaki üç bağlantı kararı (`canOpenMentoring`, `mentorsAvailable`, rol) testle kilitlendi. Kimlik, jeton ve hız sınırı mantığına dokunulmadı.

**Kampüs NAT ve yönetici kapsamı (kart 314).** Ortak kampüs IP'sinde 80 farklı kullanıcının beş dakikada giriş yapabilmesi için bağlantı isteği/doğrulama IP penceresi 120/5 dk, uygulama IP penceresi 200/saat, genel Better Auth penceresi 1000/dk; e-posta başına 5/saat ve tek kullanımlık özetli jeton korunur. Paylaşılan IP sınırı aşılırsa nötr yoğunluk mesajı gösterilir. IP'nin güvenilir proxy ile doğru belirlenmesi TD-021'dir. Kapsam dışı yönetici kayıtları olmayan kayıtla aynı yanıtı verir; mentor deneyim filtresi yalnız arayanın üniversitesindeki yayınları sayar.
**Beklenmedik hata günlüğe düşer (kart 321, R1 317 bulgusu).** Yük altında bir öğrencinin onay eylemi `SERVER_UNEXPECTED` döndüğünde sunucu günlüğünde hiçbir satır yoktu: `failAction`/`actionFailure` kodsuz hatayı yalnız kararlı koda çevirip yutuyordu, rota ve işçi görevlerinde de aynı boşluk vardı (`catch {}` ile 403/404/500, kuyruk işleyicisinde "ayrıntı loglanmaz"). Karar: kodlu olmayan hata TEK satır `action|route|job.unexpected` olarak yazılır; alanlar eylem/işlem adı (sabit), hata sınıfı adı, varsa güvenli hata kodu (Prisma `P2034`, pg `40001`, Node `ECONNRESET`); ileti, yığın izi, girdi ve kişisel veri yazılmaz. Hata sınıfı ve kodu sabit izin listesindedir; istemci kontrolündeki istek/eylem kimlikleri yazılmaz. Kodlu, doğrulama ve Next.js akış denetimi hataları sessiz kalır (gürültü yok). Kendi yeniden deneme ve kalıcı hata yönetimi olan yol (bildirim niyeti aktarımı: her gönderim hatası bekleme ya da kalıcı hata olarak kayda geçer, kalıcıda `notification.intent: RETRY_EXHAUSTED` uyarısı düşer) yönetilen hatayı `job.unexpected` yazmaz; yazsaydı her deneme gürültü olurdu. E-posta (taşıma hatası zaten e-posta olaylarında) ve CV (beklenen yeniden deneme dönüş değeridir, atılan hata değil) kuyruklarında yalnız yönetilmeyen hata yazılır. `failAction` ikinci bağımsız değişken (eylem adı) ister; 200 çağrı noktası işlev adıyla işlendi ve bekçi testi hem adın varlığını hem işlevle eşleşmesini denetler. Kapatılan uçlar: 34 eylem dosyası, 10 rota işleyicisi, e-posta teslimi ve başarısızlık kaydı, CV ayrıştırma ve başarısızlık kaydı, bildirim niyeti aktarımının kendi işlem hatası (`notification.relay`), bildirim görevleri, puan geri doldurma, randevu taraması. Bilerek açık bırakılanlar: kuyruk/sürücü başlatma hataları (adres taşıyabilir; zaten "unavailable" satırı var), `email-core` taşıma hataları (e-posta olaylarında görünür), Next.js'in kendi sunucu bileşeni hata çıktısı (Next yazar; uygulama denetiminde değil). Yeni bağımlılık, env, migration yok.

**Hata günlüğü izin listesi eki (kart 330, #159 incelemesi notu).** Kartın çıkış nedeni yük altı `SERVER_UNEXPECTED` idi ama izin listeleri o hataları kapsamıyordu: satır yalnız `source` ve `Error` diyordu. (a) `CODES`'a Prisma `P1001/P1002/P1008/P1017/P2010/P2024/P2028/P2037/P2039`, pg `53300/55P03/57P01`, uygulamanın kendi sabit kodları (`LlmError`, `CalendarError`, `GoogleOAuthError`); `NAMES`'a uygulamanın kendi hata sınıfları eklendi; her biri sabit ve açıklamalı, giriş yalnız `Set.has` ile olur, serbest metin geçmez. `DriverAdapterError` listeye **girmedi**: kendi test veritabanında yük hataları (bağlantı reddi, havuz dolu, işlem zaman aşımı, statement_timeout, kilit zaman aşımı, kilitlenme, bağlantı sonlandırma) tetiklenerek ölçüldü ve hiçbirinde uygulamaya sızmadı; Prisma 7 istemcisi onu `PrismaClientKnownRequestError` içine sarıyor (adaptör hatası yalnız `meta.driverAdapterError`'da). Ölçülen şekil: ham sorgu, kilitlenme, statement_timeout ve bağlantı sonlandırma `P2010`, model sorgusunda sürücü hatası `P2039`, işlem zaman aşımı `P2028`, işlem başlatamama `P1001`; `P2024` bu sürümde hiç oluşmadı (yine de listede). Yeni sınıf eklenince `NAMES`'a girmesi bekçi testiyle zorunludur. (b) Üst `code` genel kaldığı için (ham sorgu hep `P2010`) satıra isteğe bağlı `driverCode` eklendi: yalnız `meta.driverAdapterError.cause.originalCode|code`, yalnız aynı sabit listeden (`Set.has`); `errorCode`'un anlamı değişmedi, ana makine, ileti ve ayrıntı yine yazılmaz. (c) Yükte en çok görülen iki hata kodsuz düz `Error` gelir (havuz dolu: "timeout exceeded when trying to connect", bağlantı koptu: "Connection terminated unexpectedly"; ikisi de kendi sürücümle ölçüldü) ve ad/kod listeleri onları ayırt edemez. Satıra isteğe bağlı `errorKind` (`pool_timeout`, `connection_lost`) eklendi: ileti okunur ama yazılmaz, yalnız kütüphanenin iki sabit ifadesiyle TAM eşleşirse sabit etiket yazılır (regex, `startsWith`, `includes` yok); kişisel veri içeren ileti etiket de almaz. Bu, "ileti hiç okunmaz" ilkesini bilerek gevşetir: gevşeme tek `Map.get` ile sınırlı, çıktı yalnız iki sabit etiket. (d) `notification.relay` (aktarımın kendi işlem hatası) kayıt başına değil TUR başına tek satır yazar: havuz ya da bağlantı ortada çökerse sayfa başına 100 kayıt aynı hatayı üretirdi; başarısız sayacı yine kayıt kadar artar.

**Bölüm yöneticisi provası düzeltmeleri (kart 340, R2 kart 334 bulguları).** (1) İlan reddinde boş gerekçe hatası, gerekçe yazılıp ret başarılı olunca sayfada kalıyordu: hata yalnız pencere açılırken siliniyordu. Artık her denemenin başında silinir. Aynı kalıp ilan kapatmada (hata sayfada kalıyordu) ve şikâyet kuyruğunda (gerekçe uyarı bayrağı başarıdan sonra açık kalıp sıradaki şikâyetin penceresini hatalı açıyordu) da vardı, ikisi de düzeltildi; belge, deneyim, SSS, referans, etkinlik ve hikâye kuyrukları tarandı, temizdi. (2) İlan ve referans kararlarında bildirim yoktu. Etkinlik kuyruğundaki toast kalıbı kullanıldı; kuyruk satırı kalkıyor ve uzun kartlarda sayfa başına konan satır içi bir bildirim görünür alanın dışında kalabilir. Bildirim yalnız yönetici kararında çıkar: öğrencinin ve mezunun kendi yanıtlarında satır yeni durumunu zaten gösterir. (3) Yayınlanmış etkinlik iptal edilince iptal düğmesi kalktığı için odak `BODY`'ye düşüyordu. İptalde kart kuyruktan değil yalnız durumundan çıkar; odak, durumu "İptal edildi" olan kartın kendisine verilir. Sıradaki kartın "Etkinliği iptal et" düğmesine verilmez (onay kuyruğundaki "sıradaki eylem" kuralı burada yıkıcı bir eyleme götürürdü). (4) Yönetim yerleşimi hem rol reddini hem yetkili yöneticinin açtığı yabancı ya da olmayan kaydı aynı `notFound()` ile verir; Next 404 nedenini `not-found.tsx`'e taşımaz ve eski ekran ikisine de rol uyarısı basıyordu. Karar: 404 ekranı aynı yolun yetkisini yeniden denetler; yetki varsa "Aradığın sayfa bulunamadı", yoksa ya da denetim hata verirse rol uyarısı (güvenli taraf). Yol-yetenek haritası yerleşimle ortak dosyadadır, ikisi ayrışamaz. Kayıt hiç okunmadığı için yabancı ve olmayan kayıt hâlâ birebir aynı ekranı alır (K-07).
**Eylem sonrası odak ve tekrarlayan duyurular (kart 352, R1 348 bulguları).** 348 turunda randevu, belge, ilan, hikâye ve bildirim eylemlerinden sonra odak `BODY`'ye düşüyordu (düğme kalktı ya da pasifleşti), klavye ve ekran okuyucu kullanıcısı sayfa başına dönüyordu; deneyim formunda sekiz ayrı `alert`, hikâyede aynı metin hem `alert` hem `status`, "kaydedildi" iletisi sonraki hatada duruyordu. Karar: kalıp tek yerde, `src/components/ui/focus-rescue.ts`. `useAction` her eylemde odağı alır, eylem bitince odak kaybolduysa düğmeye ya da sonuç hedefine (`data-focus-result`, yoksa `h1`) taşır; başka öğe odaktaysa dokunmaz, sayfa değişimi yoklama süresince beklenir. Kapatmak için `focusTarget: false`. Hikâye editörü `useTransition` kullandığı için aynı yardımcıyı elle çağırır. Alan iletileri `FieldAnnounceContext` ile sessizleştirilebilir (deneyim formu): ileti `aria-describedby` ile alana bağlı kalır, duyuru tek özet uyarıdır ve odak ilk hatalı alana gider. Aynı metinli ardışık toast tek kutuda birleşir (süre yenilenir). Randevu detayındaki onay/ret/iptal odağı #169'un kalıbıyla (sonuç metnine odak) çözülür; bu PR yalnız pencere açılırken bayat iletiyi siler. Bilerek yapılmadı: her toast için odak taşıma (yalnız odak kaybolduğunda), canlı bölge içeriğini yeniden yazan genel bir "duyuru kuyruğu".

**İstemcide Zod jitless (kart 357).** Üretimde CSP `unsafe-eval` olmadan kalır. İstemci başlangıcında Zod `jitless` etkinleşir; böylece Zod'un `Function` yetenek yoklaması ve Firefox konsolundaki tekrarlanan CSP ihlali oluşmaz. Doğrulama aynı şemalarla yorumlanan yolda sürer.

**Ad soyad düzeltilebilir (kart 353, R1 348 bulgusu P2-1).** Yeni kullanıcının adı e-postanın yerel kısmından türetiliyordu (`nameFromEmail`: "kullanıcı sonra düzeltir") ama düzeltecek alan yoktu: "Merhaba, r1", mentor kartında ve randevu e-postasında "ayse yilmaz1989". PM kararı: "Ad soyad" alanı (1) ilk girişte `/baslangic`'te (türetilmiş değer ön dolu) ve (2) `/hesap/ad-soyad`'da. Şema değişmedi (`User.name`). Kurallar (`contracts/account-name.ts`, sunucuda uygulanır; istemci aynı şemayla yalnız anında geri bildirim verir): Unicode NFC, kırp, ardışık boşluğu teke indir, 2–80 karakter, harf (Türkçe dahil) sözcükleri arasında tek boşluk/kesme/tire; rakam, nokta, `@` ve simge yok, yani e-postadan türeyen "ayse yilmaz1989" ve "r1" düzeltilmeden kaydedilemez. Hata kararlı koddur (`ACCOUNT_NAME_INVALID`, alan hatası). Girdide kullanıcı kimliği yoktur (şema `strict`, kimlik oturumdan): başkasının adı değiştirilemez. Her değişiklik `USER_NAME_CHANGE` olarak işlem kaydına AYNI işlemde yazılır; eski ve yeni ad kayda girmez (kişisel veri), yalnız "ad değişti" (eylemi yapan = hedef). Aynı ad yeniden gönderilirse hiçbir şey yazılmaz. Kayıt şişmesin diye saatte 10 değişiklik sınırı (yeni kural; mevcut kimlik/hız sınırı mantığına dokunulmadı). `/baslangic`'te yeni bir ADIM eklenmedi: adımlar `OnboardingStep` enum'unda, yeni adım şema değişikliği olurdu (karar "şema değişmez" diyor). Bunun yerine ad kartı, son "hazırsın" ekranı hariç her adımın başlığının altında durur; zorunlu kılınmadı (COMPLETE'i adın geçerliliğine bağlamak e-posta türevi adlarla giren her akışı kırardı), ama geçersiz türetilmiş ad kartta açıkça uyarılır. Hesap silme yarışı (W2 363): ad güncellemesi hesap silme ve belge yüklemeyle AYNI kullanıcı satırı kilidini alır ve `deletedAt`'i işlemin içinde denetler; silinmiş hesapta `RESOURCE_NOT_FOUND` ve hiçbir yazma yok, böylece önceden yetkilendirilmiş bir ad isteği silmeden sonra devam edip anonim `User.name`'i gerçek ada geri yazamaz (gerçek eşzamanlı yarış DB testiyle sabit). Ad geçerliliği her sözcükte en az bir harf ister (yalnız birleşim işaretlerinden oluşan görünmez ad geçersiz). Mezun belgesi bekleyen kullanıcının güncel adını yönetici zaten görür; onaydan sonra değişiklik serbest ama kayıtlıdır. Aynı kartın P3'leri: `/dogrulama/belge` doğrulanmış ya da incelemede olan kullanıcıya formu değil durum ekranını gösterir; `/mentor/sss` mentor olabilen ama mentor ayarı etkin olmayan kullanıcıyı "rolün için değil" yerine mentor ayarına yönlendirir (mentor olamayan hâlâ gerçek rol reddini görür); alt gezinmede ve yan menüde Deneyimler artık İlanlar'dan farklı simge taşır; seed'de iki mentorun hafta içi 10:00–12:00 ve 14:00–16:00 müsaitliği vardır (kurallar haftalık tekrarlı olduğundan seed ne zaman koşarsa koşsun gelecekte slot üretir; yalnız hiç kuralı olmayan mentora yazılır, mentorun kendi düzenlemesi ezilmez).

**Öğrenci günü işlevsel turu (kart 347, `d34e49a`).** Öğrenci akışları (profil, beceri, CV, ilan, iletişim isteği, randevu, mülakat tüyoları, deneyim, SSS, bildirim, tercihler, KVKK) 390 açık, 390 koyu ve 1440'ta başarılı ve başarısız yolla sonuna kadar yürütüldü; her karardan sonra hata temizliği, bildirim, odak, çift tıklama ve geri tuşu ölçüldü. Yönetici turundaki "başarıdan sonra kalan hata" bu akışlarda çıkmadı; çıkan iki sınıf: (1) **Mesaj ekran dışında.** "İş arayanlara görün" ekranında hata ve "Tercihin kaydedildi." sayfanın en altındaydı, Kaydet ise ekrana yapışık çubukta: telefonda düğmeye basınca hiçbir şey olmuyor gibiydi (rıza kutusu işaretlenmeden ya da yalnız yıl seçilerek kaydedilince). Mesajlar toast'a değil çubuğun içine, düğmenin üstüne alındı: ekran kaydedilen durumu sayfada da gösteriyor, toast yalnız geçici bildirim olurdu. (2) **Basılan düğme kalkınca odak `BODY`'ye düşüyor** (beceri ve kalem silme, CV'de Düzelt/Reddet, iletişim isteği, randevu iptal/onay/ret, ilan şikâyeti, etkinlik katılımı). Her birinde odak, yerine gelen sonuç metnine ya da sıradaki anlamlı eyleme taşınır (beceri silince sıradaki becerinin kaldır düğmesi, kalem silince bölüm başlığı). CV incelemede yalnız "Düzelt" ve "Reddet" için gerekti: "Kabul et" ile "Kararı geri al" aynı yerdeki ilk düğme olduğundan React onu yeniden kullanır ve odak kalır; ona ayrı kod yazılmadı. Ayrıca randevu başlığı yarım cümleydi ("Mert Yıldız ile" → "Mert Yıldız ile randevu") ve profil özetine "telefon ve e-posta yazma" ipucu eklendi: özet üyelere açık, ama sunucu içine yazılan telefon/e-postayı reddetmiyor (SSS ve referans notu reddediyor); sunucu doğrulaması ayrı kart önerisidir. Bildirim kutusunda "Hepsini okundu yap" sonrası odak düşüyor; kart 352 aynı yere dokunduğundan bu kartta değiştirilmedi.


**Profil metni ve bekleyen iletişim isteği (kart 360).** SSS'de kullanılan kişisel veri biçimi denetimi tek saf yardımcıya taşındı; profil özeti/hedefi ve aynı şekilde doğrudan görünen diğer metinlerde telefon/e-posta/kimlik biçimi sunucuda reddedilir. CV onayı bu yazım kapısını aşamaz. Mevcut veri otomatik temizlenmez; yalnız eşleşme sayısı ölçülür. Profil iletişim formu yalnız aynı PROFILE bağlamındaki bekleyen isteği önceden açıklar ve yeni gönderimi kapatır; başka kaynakta/bağlamda bekleyen istek D7 gereği bu formu engellemez. Yabancı/olmayan hedef yanıtı ve hız sınırı değişmez.
**Oturum altyapı hatası (kart 351).** Çerez yokluğu, geçersiz oturum ve DB erişim hatası ayrılır: hata, girişe yönlendirmek yerine ortak geçici hata sınırına ve eylemlerde kararlı hata koduna gider. Çerez yalnız çözümlemeyi başlatır, yetki sağlamaz; veri erişimi fail-closed kalır.

**Oturum kesintisinde dosya ve rapor rotaları (kart 351 EK).** Oturum çözümü arızası altı korumalı rotada ortak sınırla 503 ve güvenli günlük üretir; yetkisiz ve kapsam dışı yanıtlar değişmez. İstek içi oturum sonucu paylaşılır, hata ekranı yeniden deneme sunar.


**KVKK silme envanteri (kart 366, PM kararı).** Hesap silme, kişinin yasak/belge ret/ilan şikâyeti ve gönderdiği iletişim talebinin serbest metnini de temizler. Geçmiş satırları korunur; boşluğu yasaklayan mevcut SQL kısıtlarında kişisel veri taşımayan katalog ifadesi kullanılır, migration ile değişmez gevşetilmez. Platformun Google bağlantısını kuran yönetici silinirse süreklilik yerine gizlilik seçilir: bağlantı NEEDS_RECONNECT, hesap etiketi null, eski şifreli yenileme jetonu yerine çözülemeyen sabit biçim yer tutucusu; adaptör önbelleği boşaltılır; başka süreçte tutulmuş adaptör de her API çağrısından önce kalıcı bağlantı durumunu denetler. Eski jeton yalnız commit sonrası bellekte sağlayıcı iptalinde kullanılır; ağ/çözümleme hatası hesap silmeyi engellemez. Bekleyen e-postalar iptal edilir; bilinen giriş alıcısı kimliğe bağlanır, eski kimliksiz kuyruk işi adresinden temizlenir. Teslim User FOR SHARE, silme FOR UPDATE alır; kullanıcı kilidi iş anahtarından önce gelir. Böylece SMTP önce başlamışsa silme bitişini bekler, silme önce başlamışsa teslim sonradan durur. Geçmiş hesaplara geriye dönük temizlik bu değişikliğin dışındadır; veri değiştiren migration yoktur.

**E-posta kuyruğa alma: karar işlemden önce, silme yarışı kilit sonrası (kart 377, #177 doğrulaması).** #177 gönderim kararını (`maySend`) alıcı kilidinden sonra, giden kutusu işleminin İÇİNE taşımıştı; karar havuzdaki istemciyle koştuğundan her kuyruğa alma iki bağlantı tutuyordu. Gerçek servis, gerçek DB ve gerçek pg-boss ile ölçüldü (havuz max 10): main'de 10/20/30/80 eşzamanlı giriş bağlantısı istemi hepsi başarılı (14-130 ms), #177'de havuz boyutu kadar (10) istekte bile 0/10, 80'de 0-3 başarı ("timeout exceeded when trying to connect", 5 sn); `contact.requested` için de aynı. Karar: tercih/bayatlık kararı main'deki gibi işlemden önce verilir; silme yarışı için işlem içinde yalnız alıcının durumu, `FOR SHARE` kilidinden sonra işlemin kendi bağlantısıyla okunur (`recipientDeleted`), böylece silmeyle yarışan üretici eski kararla iş açamaz ve ikinci bağlantı yoktur. Aynı ek commit'te takvim bağdaştırıcısı (`isConnected`, `loadRefreshToken`) geçici veritabanı hatasını kalıcı `CALENDAR_NOT_CONNECTED` yerine yeniden denenebilir `CALENDAR_UNAVAILABLE` yapar (W1 gözlemi, doğrulandı). Bilerek yapılmadı: `maySend`'i işlem istemcisine bağlamak (aylık özet kararı kendi işlemini açar, işlem istemcisinde `$transaction` yoktur).
**İlan formu alan hatasında odak (kart 360, #173 CI ek düzeltmesi).** Son adımda sunucunun önceki adıma ait alan hatası geldiğinde animasyon karesi React'in o adımı commit etmesinden önce çalışabilir; alan henüz DOM'da yoksa odak eski adım başlığında kalır. Yerel form odağı kare zamanlamasına bırakılmaz: en son odak isteği commit sonrası ve gönderim pasifliği bittikten sonra uygulanır. Ortak odak kurtarma davranışı değiştirilmez; form kendi hatalı alanını odakladığında yardımcı başka öğenin odağını çalmaz.
**Veri dökümü sürüm 2: alan düzeyi mühür ve eksik kayıtlar (kart 372, R1 370 P3'leri).** #175 yalnız `AwardCandidate.breakdown` için `UNREADABLE` işareti getirmişti; `Profile.completionScore=150` gibi başka bir bozuk değer (DB CHECK yok) hâlâ bütün dökümü 500'e düşürüyor ve ZodError bilinçli yutulduğu için günlükte iz bırakmıyordu. Karar: tek tek yama yerine döküm çıktısı sözleşmeye (`dataExportSchema`, her nesne `strict`) karşı tek geçişte mühürlenir (`dataExportSeal`): şemaya uymayan alan `"UNREADABLE"`, sözleşmede olmayan anahtar atılır (hata kapalı yönde), çağrı başına tek değersiz günlük satırı (`veriDokumu.alan`, yalnız sözleşme yolları). `formatVersion` 2'ye çıktı (alan tipi artık "dizi ya da `UNREADABLE`", yeni bölümler). İstemci yeniden ayrıştırmaz: eskiden ayrıştırma bilinmeyen anahtarı düşürüyor (sözleşmede olmayan bölüm indirilen dosyada yoktu) ve işaretli alanı hata sayıyordu. Kural: silmede kişisel sayılan her metin ya dökümdedir ya `docs/security.md`'de gerekçelidir. Bu yüzden dökümde artık kendi şikâyet metinlerin (silmede temizleniyor), bağladığın Google hesabının etiketi, oturum IP/tarayıcı kaydı, e-posta kaydı, yönetici yetkilerin ve kullanım olayların var; jeton/kimlik türü gizli değerler ve yönetici yazıları gerekçeyle dışarıda. Bilerek yapılmadı: ileti gövdesi dökümü, moderatör notu, geçmişe dönük sürüm 1 uyumluluk katmanı (dosya tek yönlü indirilir).
**Better Auth yazımları hesap silmeyle yarışmaz (kart 371, #171 notu).** Hesap silme kullanıcı satırını `FOR UPDATE` ile kilitler, ama Better Auth kendi işleminde çalışır. Gerçek eşzamanlı DB testiyle ölçüldü (silme işlemi handler ile açık tutuldu, yazma yolu başladı): (1) **P1:** silme sürerken tıklanan yeni adres doğrulaması anonimleştirilmiş `User.email`'i gerçek yeni adrese ve `emailVerified`'i `true`'ya geri yazıyordu (Prisma `update` önce bulup sonra id ile yazar; silme araya girince koşulsuz yazar); (2) silme sürerken tıklanan giriş bağlantısı silinmiş kullanıcıya oturum bırakıyordu (oturum satırı FK kilidinde bekleyip silme bitince yazılır; `accountStatusOf` `DELETED` döndüğü için bu oturum yetki vermez, ama "oturumlar silinir" sözü bozuluyordu); (3) hesap bağlama (LinkedIn) silinen kişinin sağlayıcı kimliğini geri yazabiliyordu; (4) silmeden sonra bekleyen giriş bağlantısı kayıtları (`Verification`) silinen kişinin e-postasını süre dolana kadar taşıyordu. Sıralı yollar (silmeden sonra tıklanan bağlantı, eski/yeni adres onayı) zaten güvenliydi: e-posta anonimleşince kullanıcı e-postayla bulunamaz. Karar: kanca ya da migration değil, ADAPTÖR düzeyinde tek yer: `guardDeletedUsers` Prisma istemcisini sarar. Oturum ve hesap oluşturma aynı işlemde kullanıcı satırına `FOR SHARE` alıp `deletedAt`'i okur (silme kilidi tutarken bekler, bitince silinmişi görür ve `DeletedUserError` ile reddeder; silme de bu yazma bitene kadar bekler, yani yazma silmenin temizliğinden sonra sızamaz); kullanıcı `update`/`updateMany` `deletedAt IS NULL` koşulu ister. `kanca` yetmezdi: Better Auth kancası hem veri yoksa hem satır kilidi alamadan çalışır, ve güncelleme kancası hedef kimliği görmez. Silme ayrıca e-postayı kimlik ya da değer olarak taşıyan `Verification` kayıtlarını iptal eder (önceden alınmış giriş bağlantısı artık geçersizdir, silinen hesap dirilmez ve yeni hesap da açmaz). Silinmeden önce e-posta değiştiyse silme onayı eşleşmez ve kararlı kodla reddedilir; hesap sağlam kalır (testte gözlendi). Şema değişmedi. Silme sürerken tıklanan ESKİ adres onayı (veritabanına yazmaz) yeni adrese doğrulama e-postası gönderiyordu (P3, ölçüldü); gönderim öncesi aynı `FOR SHARE` bakışıyla durdurulur (`isUserDeleted`).

**Mezun rehberi ve sektör süzgeci (15 Kas 2026, kullanıcı kararı).** Kullanıcı “chatbot mu yapcaz … filtreleme düzgün olmalı havacılık sektöründe calsanlari secebileyim mesela” dedi: chatbot ve doğal dil yerine açık, URL ile paylaşılabilen yapılandırılmış süzgeçler kullanılır. Rehbere katılım varsayılan kapalı, kişinin kendi tercihiyle açılır; aynı üniversitede doğrulanmış üyeler görür. Havacılık ve savunma ayrı seçeneklerdir; eski birleşik sektör ve bağlı şirketler değiştirilmez, yönetici uygun olanları taşır. Aydınlatma metni yeni amacı içerdiği için sürüm artırılır.

## 2026-11-15 · Görünüm A "Gece ve Kâğıt" (kart 384)

Kullanıcı mevcut görünüm için “yan tarafları falan … çok fazla boşluk var güzel hissettirmiyor premium hissettirmiyor” ve “hem karanlık hem açık mod olacak” dedi;
dört artı bir seçenek arasından **A**'yı seçti: “A kanka ya A'yı beğendim tamam. onu uygulatırsın.” Ölçü `docs/design.md` "Görünüm A" bölümündedir; ilk adım (bu kart)
token'lar, uygulama iskeleti ve sayfa başlığıdır, ekranlar sonraki kartlarla (ana sayfa, liste sayfaları) yeni düzene geçer.

Uygularken verilen kararlar: (1) **Kâğıt zemini `#f4f5fa`**, ölçüdeki `#f3f4f9` değil: İris metin (4,475:1) ve Nane arayüz sınırı (2,999:1) bu zeminde AA'nın hemen altında kalıyordu,
marka renklerini değiştirmek yerine zemin bir adım açıldı (4,52 ve 3,03). (2) Ölçüdeki üst çubuk araması "/arama"ya gidiyordu ama **böyle bir ekran yok**; arama gerçek olan deneyim aramasına
(`/deneyimler?q=`) gider ve etiketi bunu söyler. Genel arama ürün kararıdır, bu kartla yapılmadı. (3) Telefon alt çubuğu ölçüye uygun **beş sekmedir**; Deneyimler sekmeden çıktı (ana sayfa kısayolundan
ve Etkinlikler, Ders rehberi gibi Profil ekranından açılır). (4) Yan menü etkin ve alt kart zeminleri beyaz %10 ve %5'in **düz karşılığıdır** (kontrast testi hex ister; zemin tek renk olduğu için görünüm aynı).
(5) Sayfalar dar ve ortalanmış sütunlarını kendi kapsayıcılarında kuruyordu (60'tan fazla dosya); hepsine dokunmak yerine kabuk içeriği **tek CSS kuralıyla** sola yaslar ve dolguyu kendisi verir
(`.app-content`); sayfalar yeni düzene geçtikçe kapsayıcıları silinir ve kural kalkar. (6) Yan menü iki temada da lacivert olduğu için logo ona özel sabit renkli bir değişken aldı (`BrandLogo variant="on-dark"`);
`Card` zemini `bg`'den `surface`'e geçti (açık temada beyaz kart). (7) Okunmamış bildirim sayısı kabukta **tek yerde** (`UnreadProvider`) tazelenir: zil üç yerde çizilir (telefon üst çubuğu, bilgisayar üst
çubuğu, yan menü) ve her biri ayrı istek atmaz. (8) Yan menü alt kartı oturumdaki kişinin yalnız adını ve doğrulanmış üyeliğini (bölüm kodu, sınıf ya da rol) okur; görsel adresi, e-posta ve telefon taşınmaz. (9) Tema düğmesi (kart 383) bilgisayarda üst çubukta zilin soluna, telefonda üst çubukta zil ile
avatarın soluna oturdu; yan menü iki temada da lacivert olduğu için düğme orada değil (383'te yan menüdeydi, lacivert zeminde ayrı bir düğme biçimi gerekirdi). Düğme
zorunlu onay beklerken de görünür: görünüm tercihi onaya bağlı değildir. Yeni kâğıt zemine (`#f4f5fa`) ve koyu `fg` değerine (`#eef1fb`) bağlı e2e ve manifest
sabitleri güncellendi. Koyu token'lar `globals.css`'te iki blokta birden (elle ve sistem koyusu) değiştirilir; `contrast.test.ts` sapmayı yakalar (383, R1
incelemesinde 8 mutantla doğrulandı).

**CV modeli — sağlayıcıdan bağımsız bağlantı (kart 382).** Kullanıcı: “CV ile otomatik doldurma özelliği olmazsa bu uygulamanın pek bir anlamı kalmıyor”. Ücretsiz yerel Ollama ile başlamak ve canlı sağlayıcıyı ortam ayarıyla değiştirebilmek için tek OpenAI uyumlu adaptör kullanılır; gerçek sağlayıcıya yalnız yerelde maskelenmiş metin gider. Canlı sağlayıcı seçimi K-04 kapsamında açıktır.

**CV okuma — model yanıtı ve çağrı sınırı (kart 610).** Sunumda aynı yerel modelde 75 saniyelik başarılı okuma ve
90 saniyelik çağrı zaman aşımları görüldü. Tek çağrıya 105 saniye ayrıldı. İki çağrı 240 saniyelik iş süresine
PDF çıkarma ve durum yazımı payıyla sığıyor. Okunamayan veya Zod doğrulamasından geçmeyen yanıt aynı işte en fazla
bir kez yeniden istenir. Ardışık aynı satırlar ve kalemleri ayıran tek boş satır korunur. Örneğin iki ayrı alanı temsil eden
başlangıç ve bitiş yılları aynı olabilir. Yalnız maske içeren satırlar ayıklanır.

## 2026-11-14 · Kullanıcı kararları: program dili (K-06), veri sorumlusu (K-03), pilot zamanı (K-12)

**K-06, kurum değerleri.** Kullanıcı: “personel e-posta alanı doğru. ybs iktisat fakültesinde. program ingilizce.” Seed'teki değerler
(personel alanı `istanbul.edu.tr`, İktisat Fakültesi, YBS) doğru çıktı; öğrenci alanı (`ogr.iu.edu.tr`) daha önce kullanıcının kendi hesabıyla
doğrulanmıştı. YBS programının dili İngilizcedir. Program dili şemada ve arayüzde bir alan olmadığı için kod değişmedi ve alan eklenmedi
(tüketicisi yok, migration gerekmez); karar `prisma/seed-data.ts` açıklamasında durur, "geçici" işaretleri kalktı. Değerleri `prisma/seed-data.test.ts`
sabitler. Seed'deki ders listesi zaten İngilizce programla uyumludur (hazırlık yarıyılı, İngilizce ders adları). Bölüm adına (`Department.name`) "(İngilizce)" gibi
bir ek yazılmadı: karar programın dilini söylüyor, adı değiştirmiyor.

**K-03, veri sorumlusu.** Kullanıcı: “veri sorumlusu şu an benim çünkü siteyi ben yaptım bunu üniversiteye yıkamayız. bölüme belki yıkabiliriz ama o da
şu an değil … belki ileride … pilot uygulama ayakları yere bastığı zaman olabilir”. Veri sorumlusu şimdilik proje sahibidir (Efe Baydemir, gerçek kişi);
üniversiteye devredilmez, bölüme devri pilot oturunca yeniden değerlendirilebilir. Hukuki metin taslaklarında (`docs/legal-drafts.md` §1 ve §3 ile
`messages/tr.json` karşılıkları) **ad** yazıldı. İletişim ve başvuru adresi için kullanıcı 15 Kasım'da platform hesabını açtı
(`mezunportal.iu@gmail.com`); aydınlatma metninin iletişim satırına (§1) ve hak başvurusuna (§8) bu adres yazıldı; staj arayan görünürlüğü metninin (§4) “Kapsam dışı” satırı adresi tekrarlamaz, “§1'de yazılıdır” diye yönlendirir. Kişisel adres hiçbir metinde geçmez.
Ekrandaki taslak uyarısından "iletişim adresi henüz kesinleşmedi" cümlesi kalktı (artık doğru değil); kalan köşeli alanlar sağlayıcı adı ve hukuk görüşüdür (K-04, K-05),
bu yüzden "köşeli alanlar doldurulmadan metin yayına girmez" kuralı onlar için işlemeye devam eder. **Sürüm artmadı:**
`taslak-1` taslağın sürümüdür, pilot başlamadı ve gerçek kullanıcı bu metni onaylamadı ve önceki taslak eklemeleri (P2-14 ekleri) da sürümü artırmadı; sürüm, hoca ve
hukuk onaylı metin köke taşınırken artar (`BACKLOG.md` PILOT-LEGAL). Kalan: hoca onayı, hukuk okuması (gerçek kişi veri sorumlusunun
sicil/bildirim yükümlülüğü ve üniversiteyle ilişkinin metinde nasıl anlatılacağı hukukçuya sorulur).

**K-12, pilot zamanı.** Kullanıcı: “finaller bitsin 1 aylık tatilde pilotu çıkarır uygulamayı kullandırmaya başlarım”. Pilot, finaller bittikten sonraki
yaklaşık bir aylık tatilde başlar; kesin tarih yok. Pilotun kimlerle yapılacağı ve başarı ölçütleri hâlâ açıktır (`docs/faz2-plan.md` §1). **Çıkarım (PM, kullanıcının cümlesi değil):** bu karar canlıya alım
işlerinin (sunucu K-02, SMTP K-05, güvenilir proxy TD-021) tatilden önce bitmesi gerektiği anlamına gelir; işler ayrı kartlarla açılır.

## 2026-11-15 · LinkedIn ile giriş kapalı kalır

Kullanıcı: “iş geçmişi, okul ve yetenekleri alamayacaksam linkedin ile girişin ne anlamı var” ve LinkedIn ile girişin bırakılmasını istedi. LinkedIn'in açık
katmanı ("Sign In with LinkedIn using OpenID Connect") yalnız ad, e-posta ve fotoğraf verir; iş geçmişi, okul ve yetenekler ortaklık onayı ister (D1 ve "LinkedIn'den yalnız giriş; iş geçmişi PDF ile"
kararındaki kısıt değişmedi). Giriş yalnız e-posta bağlantısıyladır. Kod **silinmedi**: anahtarlar (`LINKEDIN_CLIENT_ID/SECRET`) verilmediği sürece düğme zaten gizlidir ve
sağlayıcı kapalıdır, ileride istenirse yeniden açmak anahtar vermekten ibarettir. LinkedIn kurum sayfası, uygulaması ve anahtarları artık bekleyen iş değil (`BACKLOG.md` E3 ertelendi);
LinkedIn profil PDF'iyle otomatik doldurma ayrı bir karardır (K-04, Gemini) ve bu kayıttan etkilenmez.
**Tema düğmesi: Sistem / Açık / Koyu, çerezde (kart 383, kullanıcı kararı 15 Kas: "hem karanlık hem açık mod olacak").** Tema yalnız `prefers-color-scheme` ile değişiyordu, düğme yoktu: koyu Mac kullanan kullanıcı açık modu hiç görmüyordu. (1) **Üç durum**, varsayılan Sistem (bugünkü davranış); seçim `theme` çerezinde (`system|light|dark`, httpOnly değil, 1 yıl, `SameSite=Lax`, https'te `Secure`), veritabanına yazılmaz. (2) **Yanıp sönme yok:** sunucu `<html data-theme>`'yi çerezden yazar (kök düzen çerezi okur; düzen zaten oturum için dinamikti), geçersiz/boş çerez `system`. Betik gerekmez: JavaScript kapalıyken de ilk boyama doğrudur; Sistem'de cihaz ayarı CSS medya sorgusundan gelir. (3) **Token kaynağı:** koyu değerler `globals.css`'te iki blokta (elle `:root[data-theme='dark']` ve sistem koyusu `@media … :root:not([data-theme='light'])`) birebir tekrar eder; CSS bir bildirim bloğunu hem medya koşuluna hem öznitelik seçiciye bağlayamaz. `light-dark()` ile tek kaynak denendi ve bırakıldı: Safari < 17.5 ve Chrome < 123'te bütün token'lar geçersiz olur, sayfa renksiz kalır. Sapmayı `contrast.test.ts` yakalar (iki bloğun bildirimleri eşit, `color-scheme` üç durumda doğru). `dark:` yardımcı sınıfı aynı kurala bağlı `@custom-variant`tır. (4) **Tarayıcı çubuğu rengi** (`theme-color`) seçimi izler (`generateViewport` çerezi okur; düğme anında günceller). (5) **Çerez bildirimi:** aydınlatma metninin "Çerezler" bölümü "yalnız zorunlu çerez" diyordu; görünüm tercihi işlevsel çerezi eklendiği için üç yerde (`messages/tr.json`, `docs/legal-drafts.md`, `docs/security.md`) düzeltildi. Metin sürümü `taslak-1` kalır; taslağın geri kalanı gibi hocanın/hukukun onayını bekler. (6) Hata ekranı (`global-error`) kök düzenin yerine geçtiği için çerezi istemcide okuyup uygular.

### Yerel profil fotoğrafı (16 Kasım 2026, kart 388)

Kullanıcı isteğiyle Faz 3 fikri pilot öncesi Faz 2 ekine alındı. Gösterim ayrı, geri alınabilir
rıza ve K-07 ile sınırlı; orijinal yerine metadata içermeyen iki kare WebP saklanır.
PM onayıyla ücretsiz `sharp` **0.35.5** doğrudan sabitlendi (Next'in getirdiği sürüm): görüntü
çözme uygulamanın güvenlik sınırıdır, Next'in özel iç API'sine/geçişli bağımlılığına bağlanmaz.
24 MP ve 5 MB sınırı, katı çözme hatası, animasyon/çok sayfa reddi ve tek işlem bütçesi
küçük sunucu kaynaklarını korur. Depolama/sunum herkese açık URL kullanmaz.

## 2026-11-16 · Kabuk e2e gerilemeleri: Profilim `/profil`, hesap ayarları `/hesap` (kart 400)

#185'ten sonra main'de 4 e2e kırmızıya düştü (158/162). Kökleri tek tek ölçüldü: (1) **Randevu saat şeridi 360 ve 390 px'te 4 px taşıyordu**: şerit (`slot-picker`) eski sayfa kapsayıcısının
20 px dolgusuna güvenip `-mx-5 px-5` ile kenara kadar uzanıyordu; kabuk dolgusu 16 px olunca (`.app-content` kuralı sayfa kapsayıcısının dolgusunu sıfırlar) şerit ekrandan 4 px dışarı çıktı.
Uzun yer notu ya da `min-w-0` ile ilgisi yok; şerit `-mx-4 px-4` oldu (kabuk dolgusuyla aynı). Başka `-mx-5` kullanımı yok. (2) **320 px başlık düğmeleri: ürün hatası yok.** 16 px dolguyla 288 px'e
"Deneyimlerim" + "Şirketlere bak" (139 + 8 + 139 px) 1,6 px payla yan yana sığıyor, taşma yok; eski test 20 px dolgunun yarattığı sarmayı sabit varsayıyordu. Test, gerçek sözleşmeyi ölçecek biçimde
yeniden kuruldu: ekranın içinde ve çakışmadan durur; metin %125 büyütülünce (gerçek kullanıcı ayarı) sarar ve aynı soldan hizalı başlar. (3) **"Profilim" `/profil`'e gider** (PM kararı; A ölçüsündeki
"Profilim `/hesap`" yanlış eşleşmeydi): yan menü Hesap grubunda "Profilim" `/profil`, ayrı "Hesap ayarları" `/hesap`; telefon alt çubuğundaki "Profil" sekmesi `/profil`; hesap ayarlarına kullanıcı kartı
(yan menü, "Hesap ayarları: <ad>") ve üst çubuktaki avatar ("Hesabım") götürür. (4) **SSS "kimliksiz görünür" testi gevşetilmedi, kapsamı doğru yere taşındı:** soran öğrencinin kendi görünümünde artık
adı kabuğun kullanıcı kartı taşır (sızıntı değil); iddia SSS içeriği (`main`) için ve ayrıca BAŞKA bir kullanıcının (cevaplayan mentor) tam sayfa HTML'i için ölçülür.

## 2026-11-16 · Görünüm A: Hesap, Profil, Bildirimler, Randevular ve telefon Menü alt sayfası (kart 387)

Kullanıcı kararı (15 Kas) uygulamanın devamı: “A kanka ya A'yı beğendim tamam. onu uygulatırsın.” Bu kart kabuğun üstüne dört ekran ailesini yeni kart diline taşır. Uygularken verilen kararlar:
(1) **Telefon alt çubuğu 5. öğe "Menü"** (PM kararı, #189 notuna karşılık): telefonda Deneyimler'e kalıcı yol yoktu ve Mezunlar yeni geldi; alt çubuk Ana sayfa · İlanlar · Mentorlar · Randevular · Menü oldu. Menü yeni bir sayfa
değil, mevcut `Sheet` bileşeninin alt sayfasıdır (`dialog.tsx`'e dokunulmadı): yerel `<dialog>` odak hapsi, Esc ve kapatınca odak geri dönüşünü kendisi sağlar. Açık/kapalı durumu bulunulan yola bağlıdır, sayfa değişince kendiliğinden kapanır
(etki ya da yönlendirme gerekmez). Profilim artık alt çubukta değil Menü'dedir; hesap ayarlarına üst çubuk avatarı da götürür. (2) **`/hesap`**: her grup TEK kart, satırlar ince çizgiyle ayrılır (eskiden telefonda tek çerçeve,
geniş ekranda 15 ayrı kutu); 1440'ta iki sütun (CSS sütunları, grup kartı bölünmez). Hesap ayarları alt sayfaları ortak `AccountFrame`'i kullanır (geri bağlantısı + `PageHeader`, üst etiket "Hesap", okunur genişlik, sola yaslı); form düzenleri
değişmedi. (3) **`/profil` ve `/uye/[id]`**: başlık kartı (avatar yeri `data-slot="profile-photo"`, ad, unvan · şirket, rozetler); fotoğraf kartı 388 gelince `Avatar`'ın `src`'i dolar, yer aynı kalır. Bölümler kartın içinde satır listesidir; başkasının
profili geniş ekranda iki sütun (içerik / beceri-dil-bağlantı-iletişim). Alan gizliliği değişmedi: ekran gizli alanın var olduğunu bile çizmez. (4) **`/bildirimler`**: gün başlığı + tek kart, çizgili satırlar; okunmamış satır hafif tonlu, nokta ve
kalın yazı birlikte (renk tek sinyal değil); "Hepsini okundu yap" `PageHeader` eylemidir. (5) **`/randevular`**: "Yaklaşan" (onay bekleyen ya da onaylı ve bitmemiş) ve "Geçmiş" bölümleri; satırda tarih bloğu (gün + kısa ay, İstanbul saatiyle), kişi, saat aralığı, biçim,
durum etiketi ve tek eylem (telefonda tam genişlik). Randevu ayrıntısı ve randevu al sayfaları kabuk dolgusunu kullanır; eylem düğmeleri telefonda tam genişlik, geniş ekranda satır içidir. (6) Bu sayfalardaki eski `mx-auto max-w-* px-*` kapsayıcıları
temizlendi; `.app-content` kuralı kalkmadı (diğer kartlar kaldırır).

## 2026-11-16 · Türkçe arama ve güncel mentor pozisyonu (kart 399)

Prisma ILIKE yerel ayarına bağlı I/ı farkı yerine mevcut `tr_ascii` iki tarafa uygulanır;
LIKE işaretleri düz metin kalır. Eşleşme deposu yalnız kimlik verir; yetki/görünürlük/sayfalama
koşullarını ham SQL içinde yeniden yazmak yerine mevcut servis sorgusu korur. İfade GIN indeksleri
katlamayı destekler; noktalama temizleyen `User.nameSearch`, literal `%/_` aramasının yerine geçirilmez.
Mentor şirket/unvan araması mezun rehberiyle aynı biçimde güncel pozisyonla sınırlanır: geçmiş
iş eşleşmesinin kartta bugünkü işmiş gibi görünmesi önlenir. Kullanım olayı yalnız `q` anahtarını
saklar, sorgu değerini saklamaz. Yeni işlev/eklenti/bağımlılık yoktur.

## 2026-11-17 · Kabuk içeriğinin geçici `.app-content` kuralı kaldırıldı (kart 430)

Kabuk içeriği dolguyu ve hizayı verir; eski `mx-auto max-w-* px-* py-*` kapsayıcıları ya da kuralın saklayıp bıraktığı sayfa
düzeyi dolgular (liste/dizin, yönetim, ayrıntı sayfalarındaki `pb-8`, form `pb-32`) kalktı, CSS kuralı silindi. Hem kabukta hem
oturumsuz açılan sayfalar (hukuki metinler, ödül doğrulama, bildirim bağlantıları, hata sınırı, yükleme iskeleti, dizin galerisi)
kendi ortalanmış kapsayıcısını korur ve kabukta `[.app-content_&]` değişkeniyle sıfırlar; giriş ekranları ve `global-error` kabuk
dışı olduğundan değişmedi. Sayfanın tek çocuğu olan `EmptyState`/`ErrorState` artık kendi `px-4 py-10` dolgusunu taşır (kural bunu
sıfırlıyordu). Şirket sekme şeridi telefonda `Tabs bleed` ile ekran kenarına uzanır. Yeni token/bağımlılık yoktur.

**Dar sekme şeridi (kart 626).** 360/390 px'te şirket ve ortak sekme satırlarında kısmi etiketler gezinmeyi belirsizleştiriyordu.
Dar kapta `Tabs`, üçe kadar eşit hedef sunar. Daha fazla sekmede üç tam hedefe hizalanan kaydırma, kenar solması ve önceki/sonraki
düğmeleri kullanılır. Kaydırma panel seçimini değiştirmez. Şirketin Mentorlar sekmesi ilk görünüme alınır. URL'yi değiştiren ilan bölümleri
ve Havuz sıralaması bağlantılardır.

## 2026-11-17 · Dizin aramasında sözlük eşleşmesi ve kapsam (kart 413)

Şirket/unvan aramasında katlanmış görünen ad ile mevcut sözlük normalizasyonu birlikte kullanılır;
şirketin hukuki eki ve unvan noktalaması eşleşmeyi bozmaz. LIKE işaretleri içeren sorgu literal kalır,
boş normalizasyon bütün sözlüğü eşleştirmez. Ham pozisyon ve sözlük eşleşmeleri ayrı UNION dallarında,
birlikte verilen şirket/unvan ise her dalda aynı pozisyona uygulanan AND ile değerlendirilir: mevcut GIN
indeksleri tablolar arası OR engeline takılmaz. Etkin doğrulanmış üyeliğin üniversite kapsamı kimlikler
uygulamaya alınmadan SQL içinde uygulanır; diğer görünürlük, sıralama ve sayfalama kuralları mevcut
serviste kalır. Böylece bütün DB'yi kapsayan kimlik listesi önlenirken yetki mantığı ikinci kez yazılmaz.
Yeni bağımlılık, indeks veya migration yoktur.

## 2026-11-17 · TD-027 işlem sorguları ve kalan Prisma sınırı (kart 434)

İşlemde aktörün çoklu ilişkisi ve yönetim kullanıcı/atama listelerindeki çoklu ilişkiler
toplu, sıralı okumalara ayrıldı; yetki ve maskeli sonuçlar korunur. Uygulamada aynı işlem
istemcisindeki açık `Promise.all` okumaları da sıralandı. Yerel `scripts/td027-probe.ts`
`NODE_OPTIONS="--conditions=react-server --trace-deprecation" pnpm exec tsx scripts/td027-probe.ts <kip>`
ile ölçülür: `actor` ve `admin` sıfır (`admin` kipi güncel zorunlu rızalı sistem yöneticisi ister); `relations` eski çok ilişkili sorguyu ve bir uyarıyı
yeniden üretir (çıkış 1). Basit üç sayaç denemesinde `parallel` ve `serial` ikisi de sıfırdır;
bütün `Promise.all` kullanımlarının kendi başına uyarı ürettiği iddia edilmez. pg uyarısı
süreç başına bir kez gösterildiğinden sayı bağımsız kip süreçleri içindir, tüm olayların sayısı
değildir. pg-boss kuyrukları kendi bağlantı havuzlarını kurar; Prisma havuzunu paylaşmaz. Kalan
Prisma içi çoklu ilişki sorunu çözülene kadar TD-027 ve e2e uyarı istisnası açık kalır.
Bastırmasız Next test sunucusunda yönetim ana sayfası, kullanıcı listesi ve yetki listesi
açılırken sıfır pg uyarısı ölçüldü; tam testte başka yollar için yedi uyarı kaldı.

## 2026-11-17 · Fotoğraf rızası sürüm değişimi

Günlük süpürme son rızası verilmiş ama eski sürümdeki fotoğrafı silmez; güncel rıza olmadan
görünmez kalır. Böylece metin sürümü yükselince geri alınmamış fotoğraflar topluca kaybolmaz.
Yeniden onay ve kalan dosyaların temizliği PILOT-LEGAL kapsamında ayrıca kararlaştırılır.

## 2026-11-18 · Telefonda eylem çubuğu sabit, toast çubuğun üstünde (kart 453)

Kuru koşuda "Onayların kaydedildi." toast'ı "Doğrulamayı tamamla" düğmesinin üst yarısını örtüyordu: ortak toast bölgesi
telefonda alt gezinmenin üstünde sabit 5 rem'de dururken dokuz ekran aynı şeridi bir eylem çubuğuyla tutuyordu. Toast'ı
üste almak liste ekranlarının ana eylemlerini ("İlan ver", arama) örterdi; çubuk yüksekliğini sayıyla tahmin etmek her yeni
çubukta bozulurdu. Karar: bütün alt eylem çubukları tek bileşen `ActionBar` (`src/components/ui/action-bar.tsx`); çubuk
kendi yüksekliğini `--action-bar-h` değişkenine yazar, toast bölgesi alt konumunu CSS'te `5rem + güvenli alan +
--action-bar-h` hesaplar (ölçüm kaydırmaya ya da olaya bağlı değil). `sticky` kendi üst kabının sonunu geçemediği için
sayfa sonunda çubuk ekranın alt şeridinden 96-120 px yukarıda kalıyordu (R2 455 B4); bu yüzden telefonda (< lg) çubuk
`fixed`: alt gezinmenin hemen üstünde, hep aynı yerde. Son içerik çubuğun altında kalmasın diye ana alanın alt dolgusu
`--action-bar-h` kadar artar (kart 477: akışta çubuk yerine konan yer tutucu boşluk, çubuğun altına düşen içeriği, örneğin formdan
sonra gelen bağlantıları, sayfa sonunda örtmeye devam ediyordu). lg ve üstünde kap `display: contents`, çubuk eski akışında. Ekran klavyesi açıkken çubuk akışa döner (sabit çubuk iOS'ta
klavyenin üstünde zıplamasın). Bekçi: `src/components/ui/action-bar*.test`, `tests/e2e/action-bar-pages.spec.ts` (sekiz gerçek
çubuklu sayfa, üç kaydırma konumu, sayfa sonunda altta kalan kontrol, dört toast), `tests/e2e/toast-layout.spec.ts`. Kart 477:
eskiden `.sticky-actions` kullanan yedi form da (deneyim, rıza, gizlilik, görüşme geri bildirimi, bildirim tercihleri, CV yükleme,
CV inceleme) `ActionBar`'a taşındı, `.sticky-actions` yardımcısı kalktı; kaynak taraması bu sınıfı bir daha kabul etmez.

## 2026-11-18 · E-posta teslim ve kuyruk saklama sınırı

E-posta en az bir kez teslim edilir: SMTP kabulü ile yerel commit arasında işçi kaybı çift teslim üretebilir. Her denemede aynı Message-ID kullanılır; bu, sağlayıcıların tek teslimini garanti etmez. Tamamlanmış yükler 60 saniye sonra beş saniyelik bakım döngüsünde temizlenir; kapalı veya yoğun sistemde temizlik gecikebilir.

## 2026-11-18 · Yönetici atamasında gerekçe

Yetki vermek hassas ve işlem kaydına geçen bir işlemdir; gerekçe hem ekranda hem sunucuda
zorunludur (kırpılmış 3–1000 karakter). İstemci ve sunucu ortak sözleşmeyi kullanır; işlem
kaydı kişisel veri içeren gerekçeyi reddeder. Böylece doğrudan eylem çağrısı ekran kuralını
atlayamaz.

## 2026-11-18 · Elle iş deneyimi açıklaması

Elle düzenlenen açıklama 1000 karakteri aşarsa veri kaybını önlemek için reddedilir ve alan
hatası gösterilir. CV ayrıştırmasında uzun açıklamanın kesilmesi mevcut davranış olarak korunur.

## 2026-11-18 · Bekleyen e-posta işinin saklama süresi

Ölçüm (kendi veritabanı, saklama süresi 30 saniyeye kısaltılmış): işçi kapalıyken kuyruğa giren 41 e-postadan, işçi açılınca
tüketici saniyede yaklaşık iki işi alırken beş saniyelik bakım süresi dolan bekleyen işleri yüküyle sildi; 30 e-posta hiç gitmedi,
`EmailLog` `QUEUED` kaldı, yeniden kuyruğa koyan bir yol yok. Az sayıda iş (2) tüketiciden önce silinmedi. Gerçek değer bir saat olduğundan
kayıp, işçi bir saatten uzun kapalı kalıp birikmiş işleri bakım yetişemeden silince oluşur. Bu yüzden bekleyen e-posta işi 7 gün saklanır
(`EMAIL_PENDING_RETENTION_SECONDS`); tamamlanan işin yük silmesi (60 saniye) değişmedi. Hesap güvenliği bağlantısı taşıyan şablonlar
(giriş, e-posta değişikliği; bildirim kataloğunda `ACCOUNT_SECURITY`) kısa ömürlüdür ve bağlantı yükü bekleme süresince durduğundan iş
başına bir saat olarak kalır; süresi dolan bağlantı zaten geçersiz olurdu. Bekleyen yükte alıcı adresi ve metin en çok 7 gün durur
(gönderebilmek için zorunlu); kullanıcı hesabını silerse bekleyen işler aynı işlemde silinmeye devam eder. Ölü mektup kuyruğu (`email.failed`)
bir saatte kaldı: orada kaybolan, zaten gönderilemeyen e-postanın başarısızlık kaydıdır. Diğer kuyruklarda (`cv`, `appointment`, `points`)
da kısa bekleme saklaması var; bu kartın kapsamı dışında, ayrıca değerlendirilir.

## 2026-11-18 · Kimlikli sayfalarda gerçek 404

Düzenleme, SSS ve şirket ayrıntısında yok/kapsam dışı kararı iskelet akışından önce verilir;
istemci formu için sahiplik ayrıca doğrulanır. Yönetim etkinliğinde yalnız kayıt ve bölüm kapsamı
kontrol edilir: kodun henüz geçerli olmaması, erişilebilir gelecekteki etkinliği 404 yapmaz.

## 2026-11-18 · Yılın Mezunu için örnek veri (seed)

Deneme turunda "Bu mezunu seç", yayın rızası ve doğrulama bağlantısı adımları görülsün diye seed'e
`prisma/seed-awards.ts` eklendi: 2023 akademik yılı için ödülsüz, 2024 için `alumniMentor`'a verilmiş
ödüllü iki donmuş dönem. Bu, "seed seçim uydurmaz" kuralından bilinçli sapmadır; çünkü tarihi geçmişe
alan SQL ya da dondurma komutu iş kurallarını atlatırdı. Dönem, kuralın izin verdiği hâlde
(tören − 30 gün + 1 dakika) kurulur, adaylar uygun doğrulanmış mezunlardır, ödül donmuş listedeki bir
adaya verilir, ayar ve seçim işlem kaydına yazılır. Yayın rızası seed'de yoktur: rıza kişinin kendi
kararıdır, mezun `/odullerim` ekranından verir. Yalnız `APP_ENV` `local` ya da `test` iken çalışır;
tanımsız ya da başka değerde yazmaz. Aynı bölüm ve yıl için döngü varsa dokunmaz, hiçbir şey silmez ya
da güncellemez; yıllar sabit ve arayüzün varsayılan yılından farklı olduğu için tören tarihi adımı
etkilenmez. Servis kodu `server-only` olduğundan seed satırları elle yazar; tutarlılığı DB testi
gerçek servislerle sınar.

## 2026-11-18 · Kullanıcı metninde NFC ile uzunluk

Kullanıcının sınırlı serbest metni doğrulama ve kayıttan önce kırpılıp NFC'ye dönüştürülür; uzunluk
Unicode kod noktalarıyla sayılır. Böylece ayrışık Türkçe harfler istemcide ve sunucuda aynı sınırı
kullanır. Var olan kayıtlar dönüştürülmez; kimlikler ve bağlantılar bu kuralla değiştirilmez.

## 2026-11-18 · CV ve puan kuyruğunda bekleyen iş saklaması

Kısaltılmış DB deneyinde işçi kapalıyken süresi dolan `appointment.sweep`, `cv.parse`, `cv.parse.failed` ve
`points.backfill` işleri bakımda silindi; daha uzun ömürlü işler tüketici açılınca birer kez işlendi. Randevu süpürmesi
dakikalık ve tekrarlanabilir olduğundan 10 dakika kaldı; başlayan randevunun kaçmış hatırlatması geri getirilemez.
CV işleri yalnız yükleme kimliği taşır ve var olan 24 saatlik yükleme ömrüne uyacak şekilde 24 saat bekler; puan geri
doldurma tek seferlik ve yükü boş olduğundan 7 gün bekler. Tamamlanan CV işleri 60 saniye sonra; boş yük taşıyan puan
işi, 10 dakikalık tekillik penceresi korunacak şekilde 600 saniye sonra bakımda silinir.
Eski kuyrukların ayarları worker açılışında güncellenir; daha önce üretilmiş işlerin mevcut bitiş zamanı değişmez.

## 2026-11-19 · İlan üzerinden iletişim notunda önek yok

İlan üzerinden iletişim talebinde kullanıcının notu olduğu gibi (kırpılmış, NFC) saklanır; D7 kararındaki "İlan: <başlık> —" öneki kalkar ve not sessizce kısaltılmaz, çünkü ilan başlığı ve kurum zaten ayrı kaynak alanlarında tutulup gelen ve giden kutusunda ayrıca gösterilir; eski kayıtlar değişmez.


## 2026-11-20 · KVKK hakları: CV ve askı

JSON boyutunu büyütmemek için özgün CV baytları döküme gömülmez; dosya yalnız sahibine ayrı ve önbelleksiz indirilir. Askıdaki hesap ürün işlemlerine kapalı kalır, hak başvurusu için aydınlatma metnine yönlendirilir.

## 2026-11-20 · Oturum turu kararları: API başlıkları, hız sınırı satırları, e-posta değişimi

`next.config` `headers()` rota işleyicilerinin kendi CSP/Referrer-Policy değerlerini ezdiği için (üretimde ölçüldü) politika `src/lib/api-security-headers.ts`'te tek yerde tanımlandı: `/api/*` varsayılanı `default-src 'none'; frame-ancestors 'none'; sandbox` + `no-referrer`; satır içi PDF gösteren iki rota (mezun belgesi, CV inceleme dosyası) `sandbox`'sız. `sandbox` Chrome'da PDF görüntüleyiciyi bozmadı ama WebKit'te ölçülemedi; ölçülmeyen kısıt Safari'ye yüklenmedi. Süresi dolmuş `RateLimit` satırları günlük `auth.purge` ile silinir (en uzun pencere 30 gün + 1 gün pay; tablo yalnız büyüyordu). E-posta değişimi tamamlanınca kullanıcının diğer oturumları kapanır (çalınmış çerez değişimle düşer; Better Auth'un `revokeOtherSessions` çağrısı kancalarda kullanılamadığından aynı anlam oturum tablosunda uygulanır). Silme, e-posta güncellemesinden SONRA çalışan `afterEmailVerification`'da değil güncellemeden ÖNCE `databaseHooks.user.update.before`'da yapılır: Better Auth e-postayı ve kancayı tek işlemde çalıştırmadığından sonradan silme hata verirse e-posta değişmiş ama öteki oturum açık kalırdı (kart 538 P1, arıza enjeksiyonuyla üretildi). Şimdi silme düşerse e-posta hiç değişmez (bağlantı yeniden kullanılabilir); silmeden sonra güncelleme düşerse yalnız oturumlar kapanmış olur (güvenli yön). Bedeli: yalnız e-posta değişimi bağlantısının doğrulanmış jeton yükü okunur (`emailChangeUserId`), imza yeniden doğrulanmaz. TD-021 (güvenilir istemci IP'si) kod değişikliği olmadan açık kalır, ölçüm özeti BACKLOG'a yazıldı.

## 2026-11-20 · Liste sıralaması ve sayfa kuralı

Adla sıralanan listeler (mezun dizini, şirket listesi) Türkçe harf sırasını sorgu düzeyinde `COLLATE "tr-TR-x-icu"` ile alır ve sayfalama veritabanında kalır; kolon harmanlaması ve şema değişmez, harmanlama yoksa sorgu varsayılan sıraya düşer. Bütün liste adreslerinde geçersiz parametre sessizce varsayılana düşer, aralık dışı sayfa (`?page=999`) 404 yerine son geçerli sayfaya yönlendirilir; şirket listesi sayfalanır, şirket sayfasında en yeni 10 ilan gösterilip tamamı `/ilanlar?companyId=` ile açılır. Liste arama kutularındaki sessiz `maxLength` bilinçli kabul edildi: arama için sayaç gerekmez.

## 2026-11-20 · Yükleme temizliği ve hakkı

Geri alma sırasında depolama da başarısız olursa kişisel dosya kayıtsız kalabileceğinden günlük iş, bir saatten eski ve kayıtla ilişkisi olmayan CV'leri mezun belgeleri gibi siler. CV günlük hakkı, kullanıcı kilidi altında kabul edilen yüklemeyle aynı işlemde tüketilir; eşzamanlı reddedilen ve başarısız işlemler hak tüketmez. Şifreli mezun belgeleri yöneticinin okuyamayacağı başvuruları önlemek için reddedilir; JavaScript içeren PDF kabul kuralı değişmez.


## 2026-11-20 · Hikâye kuyruğu sayfalı, takvim şirket seçicisi dar, kimlikte denetim karakteri yok

Ayın mezunu hikâye moderasyonu diğer kuyruklarla aynı imleçli sayfalamaya geçti. Sıra eskisi gibi puan ▸ gönderim zamanı ▸
kimlik olduğundan imleç bu üçlüyü taşır; sunucu önce gövdesiz hafif bir tarama yapar, gövdeleri yalnız sayfadaki hikâyeler
için okur (sayfa boyutu 20, en çok 50). Karar sonrası liste yeniden okunmaz, yüklenen sayfalar yerinde güncellenir.
Başvuru takvimindeki şirket seçicisi bütün şirketleri sayfaya gömmez; yalnız izleyicinin üniversitesinde yayımlanmış en az
bir staj deneyimi olan şirketleri (takvim toplamasıyla aynı koşul) ve URL'den gelen seçili şirketi taşır. Projede arama
kutulu hazır bir şirket seçici yok; yeni bileşen/bağımlılık eklenmedi.
İstemciden gelen kimlik, imleç ve anahtar metinleri ortak `idTextSchema` ile (`src/lib/id-text.ts`) kırpılır, 1–64 karakter
(imleçte 200) olmalıdır ve NUL dahil hiçbir denetim karakteri (`\p{Cc}`) içeremez; `%00` içeren kimlik veritabanına gitmeden
`VALIDATION_INVALID` döner (önceden beklenmeyen hataya dönüşüyordu). Serbest metin bu kuralın dışındadır (satır sonu geçerlidir).

## 2026-11-20 · Askıdaki kullanıcı KVKK yolunu giriş bağlantısına tıklayınca görür

Yönetici hesabı askıya alınca oturum kapanır ve kullanıcı `/hesap/veriler`, `/hesap/hesabi-sil` ekranlarına arayüzden ulaşamaz;
bu yüzden askı açıklaması (aydınlatma metni bağlantısı) yalnız oradaysa hiç görünmezdi. Aynı açıklama ve bağlantı, askıdaki
kullanıcının doğrulanmış giriş bağlantısına tıklayınca düştüğü giriş sayfası hatasında (`/giris?hata=AUTH_ACCOUNT_SUSPENDED`)
gösterilir. Hesap numaralandırma kuralı değişmez: bağlantı isteme formu kayıtlı, kayıtsız, askıdaki ve silinmiş adreste aynı
yanıtı verir; askı yalnız e-postanın sahibi bağlantıya tıklayınca görünür.

## 2026-11-26 · Doğrulanmış öğrenciler de ilan paylaşır (29 Kas kararıyla güncellendi)

Kullanıcı kararı (25 Kas, "Öğrenciler de paylaşsın"): "buraya atılan ilanlardan kesinlikle kabul alacaksın diye bir şey yok. fakat Youthall gibi
platformlara giden ilanları görüp insanlar buraya ilan paylaşmak da isteyebilir. eğer ki YBS bölümü ile ilgili olduğunu düşünüyorsa direkt ilanı buraya
da atabilir." Karar: doğrulanmış, askıda olmayan öğrenci ilan yazabilir; bu bölümde yalnız öğrenciyse yalnız `URL` (orijinal ilanın `https` adresi)
kullanır, iletişim talebi (`CONTACT_REQUEST`, mezunun kendi adına talebi) mezun/akademisyene özgü kalır. Aynı bölüm yöneticisi onayı ve aynı moderasyon
kapsamı sürer (yazım anındaki bölüm). Kural kayıtta ve gönderimde sunucuda yeniden yüklenen üyelikle uygulanır (mezunken yazılan iletişim talepli taslak,
bölümde yalnız öğrenci kalınca gönderilemez); istemci yalnız seçeneği gizler. Okuyucu kartı ve ayrıntısı paylaşanın türünü açık yazar ("Bir öğrenci
paylaştı · Kaynak: alan adı"); ad ve kimlik yine okuyucu çıktısında yoktur. `/ilanlar` başlığı ve açıklaması kabul garantisi ima etmez ("Staj ve iş
ilanları", "her ilan bölüm onayından geçer"), düğme "İlan paylaş" olur. Bu karar iki gizli engeli de ortaya çıkardı ve düzeltti: okuyucu görünürlük
SQL'i yazarın hâlâ `ALUMNI`/`ACADEMIC` üyeliği olmasını şart koşuyordu (düzeltilmeseydi onaylanan öğrenci ilanı hiç görünmezdi) ve yönetici kuyruğunda
ilanın dış bağlantısı görünmüyordu (öğrencinin paylaştığı bağlantıyı onaylayan hedefi göremezdi); kuyruğa bağlantı ve yazar rolü eklendi. Yazar türü
sıralaması akademisyen > mezun > öğrenci. **Kapsam dışı / bilinçli:** (1) puan kuralı değişmedi: öğrencinin yayımlanan ilanı da mevcut kuralla (5 puan,
7 gün gecikmeli, ayda en çok 3 ilan) puan yazar; öğrenciler zaten başka eylemlerle puan kazanıyor, ayda 3 tavanı sıradan kopyalamayı sınırlar. İstenirse
öğrenci ilanları puansız yapılabilir (tek koşul, `awardJobPostingInTx` çağrısı). (2) Mezun ve akademisyen ilanlarında paylaşan türü satırı çizilmez
(görünüm değişmedi). (3) Bağlantı hedefinin gerçekten ilan sayfası olduğu otomatik doğrulanmaz; denetim bölüm yöneticisinindir ve yönetici artık bağlantıyı görür.

## 2026-11-28 · Öğrenci ilanı yalnız 4. sınıf ve üstü öğrenciye açık

Kaynak: hocanın önerisi ("Sadece 4. sınıflara ilan koyabilme hakkı verelim, 1-2-3ler ilan koymak isterse 4lerden destek almak durumunda kalsın;
mezunlar zaten ilan koyabilir") ve kullanıcının kararı (28 Kas): 1-2-3. sınıf ilan açmaz, bilgiyi 4. sınıftan bir arkadaşına iletir; "destekliyorum"
akışı yoktur. 25 Kasım'daki "doğrulanmış öğrenci de paylaşsın" kararı bu eşikle daraltıldı. Etkin sınıf `rules/classYear` ile hesaplanır (uzatmadakiler
dahil); hazırlık, henüz başlamamış ve giriş yılı bilinmeyen öğrenci eşiğin altındadır. Kural kayıtta, gönderimde ve form bağlamında sunucuda, işlem içinde
yeniden yüklenen üyelikten uygulanır (`JOB_POSTING_STUDENT_GRADE_REQUIRED`); eşik bölüm bazlıdır, aynı bölümde mezun/akademisyen üyeliği olan kişi mezun
kuralına tabidir. Önceden açılmış taslak silinmez, yalnız kaydı ve gönderimi reddedilir; kendi ilanlarını listeleme ve kapatma sınıfa bağlı değildir.
Yayındaki öğrenci ilanı okuyucudan düşmez (okuyucu görünürlüğü yazarın rolüne bakar, sınıfına değil). Ekranda 1-2-3. sınıfa "İlan paylaş" ve "İlanlarım" yoktur,
kısa bir satır nedeni ve yolu söyler. Kapsam dışı: ilanların "kişinin açtığı / dışarıdan" diye ikiye ayrılması ayrı karttır.

## 2026-11-26 · İçerik masaüstünde ortalanır; başlangıç ve onay eylemleri akışta

Kullanıcı testinde masaüstünde her sayfada sağ taraf boş kaldı (1440 px'te bildirimler sol 32 / sağ 388 px, profil 32 / 260 px).
Neden: kabuk içeriği en çok 80 rem'di ama ortalanmıyordu ve dar sayfa kökleri (`max-w-*`) kabın soluna yaslanıyordu; görünüm A
iskeletindeki "kabuk içeriği sola yaslar" kararı (2026-11-15 kaydı, 5. madde) bunu bilerek böyle bırakmıştı, kullanıcı bunu istemedi.
Karar: kap `mx-auto` alır, doğrudan çocukları `[&>*]:mx-auto` ile kendi genişliğinde ortada durur. Liste sayfaları (ilanlar,
mezunlar, şirketler) kabı zaten doldurduğu için geniş kalır; sayfa başlığı içerikle aynı hizadadır. Özel sayfaların `mx-0`
sıfırlamaları kalktı, yalnız dolgu sıfırlaması (`p-0`) kaldı.
Başlangıç adımlarında ve `/onay`'da eylem düğmeleri sabit alt çubuk yerine formun sonunda akışta durur (`ActionBar enabled={false}`):
telefonda sabit çubuk kaydırınca da yerinde kalıp içeriği örtüyordu, masaüstünde içerikten kopuk ekranın dibine iniyordu. Geri
düğmesi dar ve sabit genişlikte, ana düğme aynı yükseklikte ve kalan alanı alır (uzun metin düzgün satıra bölünür). `/onay`'da her
belge kendi kartıdır (başlık, Zorunlu / İsteğe bağlı etiketi, "Metni oku", onay kutusu, küçük sürüm satırı); taslak uyarısı daha
sakin, kaydet düğmesi listenin sonundadır. Diğer ekranların sabit alt çubuğu değişmedi. Yeni bekçi: `layout-center.spec.ts`.
`action-bar-pages` turundan bu iki ekran çıktı, `toast-layout` örtülme sınaması görünürlük formuna taşındı.

## 2026-11-25 · Mülakat tüyoları (kart 564, kullanıcı kararı)

Şirket gizliliği ve KVKK kaygısıyla özellik “Mülakat tüyoları” olarak adlandırılır. Deneyim formu şirketin sorularını
birebir istemez; nasıl hazırlanıldığı ve nelere dikkat edildiği paylaşılır. Sayfa `/mulakat-tuyolari` adresindedir;
önceki adres filtreleri koruyan kalıcı (308) yönlendirmeyle çalışır. Veri modeli, mevcut içerik, görünürlük ve
en az üç farklı yazar eşiği değişmez; bu değişiklik yalnız adlandırma, yardım metni ve adrestir.

## 2026-11-25 · Yeni hesapta e-postadan ad tahmini

Yeni kayıtta e-posta yerel kısmındaki ayraçlar ad parçalarını belirtir; bitişik yazımda en uzun yaygın Türkçe ad öneki ve
kalan en az üç harf ayrılır. Kalan bölüm de yaygın bir adsa yanlış bölmeyi azaltmak için ayrılmaz. Bu yalnız düzeltilebilir
bir tahmindir; mevcut hesapların ve kimlik sağlayıcısından gelen adların üzerine yazılmaz.

## 2026-11-29 · Havuz (kart 575)

SSS yerine üniversite içindeki doğrulanmış kullanıcıların soru ve cevap yazdığı Havuz gelir; yeni
gönderilerde ad, rol ve bölüm görünür. Yayımlanmış eski SSS içeriği yalnız kimliksiz arşiv olarak
taşınır, açık eski talepler eski tablolarda kalır. Eski yazarı dolaylı tanımlamamak için arşivde bölüm gösterilmez ve bölüm filtrelerinde arşiv kayıtları yer almaz. 15 dakikalık bekleme, kullanıcı başına İstanbul takvim gününde
5 soru/20 cevap ve Türkçe katlanmış toplu çağrı sözcüklerinde bölüm yöneticisi onayı kötüye kullanımı
yavaşlatır. Merak ve beğeni kişiye birer kez, kendi içeriği hariçtir; beğeni puan getirmez. Soranın
en iyi cevabı değiştirmesi veya kaldırması puanı aynı işlemde düzeltir. Ayrıntı yanıtları seçili ve beğeni sırasıyla 50’şer imleçle gösterilir; görüntüleyen kendi bekleyen dahil tüm yanıtlarını her sayfada görür, diğer bekleyenler gizli kalır.

## 2026-11-28 · Öğrenci mentor, yarım görüşme puanı, “Günlük hayat” deneyimi ve günlük gönderim sınırı (kart 572, hoca önerisi)

**K-08 değişti.** Önceki kural (etkin sınıf ≥ 3 + ≥ 1 yayınlanmış deneyim + öğrencinin başvurusu) yerine doğrulanmış öğrenci üyeliği + etkin
sınıf ≥ 3 (uzatma dahil) kişiyi kendiliğinden **öğrenci mentor** yapar; yayınlanmış deneyim ve başvuru şartı kalktı. Kural hesaplanır
(Eylül'de 3. sınıfa geçen kendiliğinden mentor olur), tek seferlik veri doldurma yoktur. 1-2. sınıf, hazırlık ve sınıfı bilinmeyen öğrenci
mentor olamaz (`MENTOR_NOT_ELIGIBLE`). Arayüz adı “Öğrenci mentor” oldu; kod tanımlayıcıları (`seniorMentor` personası gibi) kalır.
- **Bırakma:** ayarlarda “Mentorluğu bırak” / “Mentorluğa dön”; durum yeni sütun yerine `MentorProfile.isActive`'tir (satırı olmayan öğrenci
  bırakırsa form varsayılanlarıyla kapalı bir satır açılır). Bırakan kişi dizinden çıkar ve ondan randevu alınamaz; ileri tarihli bekleyen/onaylı
  randevular sessizce iptal edilmez (mezun mentorun kapatma kuralıyla aynı), ekran açık randevu sayısını hatırlatır. Önceden mentorluğu
  kapatmış öğrenci “bırakmış” sayılır; başvurup açmış olan aynen devam eder. İlk giriş adımı başvuru yerine bilgilendirmedir.
- **Listede görünme:** öğrenci mentor en az bir müsaitlik kuralı eklemeden dizinde, şirket mentor sayımında ve açılış sayacında görünmez
  (otomatik açılan boş profiller listeyi doldurmasın); tek ortak koşul `services/mentor-listing.ts`'tedir. Mezun/akademisyen kuralı değişmedi.
- **Kime mentorluk:** öğrenci mentor kendisi hariç her öğrenciye (1-4. sınıf) randevu verebilir, başka mentordan randevu alabilir; kısıt yoktur,
  bekçi testi eklendi. Kart 586: güncel sınıf uygunluğu ortak `mentor-listing` koşulunda her istekte denetlenir; sınıfı sonradan
  3'ün altına düzeltilen öğrenci dizinden çıkar, slot/talep RESOURCE_NOT_FOUND alır. Profil tercihi ve ileri randevular korunur;
  sınıfı yeniden uygun olunca aktif profil ve müsaitlikle tekrar görünür. Saat çağırandan gelir (`rules/classYear`).
- **Yarım puan:** öğrenci mentorun görüşme puanı (`SESSION_ONLINE`, `SESSION_IN_PERSON`) mezun/akademisyenin yarısıdır; diğer eylemler aynı.
  `PointEntry` kısıtı (puan = taban × çarpan / 100, çarpan 0–100 tam sayı) yüzünden yarım çarpana yazılır: görüşme çarpanı bir kez daha
  yarıya inip **aşağı yuvarlanır** (100→50, 50→25, 25→12), puan tek aşağı yuvarlamayla çıkar (online 5/2/1, yüz yüze 7/3/1). Aşağı
  yuvarlama seçildi, çünkü ek sütun gerektirmeden kısıtla uyumlu kalır ve öğrenci mentor puanı hiçbir halde mezununkini aşamaz.
  Mentor türü puanın yazıldığı andaki doğrulanmış etkin üyelikten belirlenir (mezun/akademisyen üyeliği de olan kişi tam puan alır); geçmiş
  kayıtlar değişmez.

**Deneyim.** Yeni tür **“Günlük hayat”** (`DAILY_LIFE`, ekleyici migration): şirket, dönem, süre, ücret gibi staja özgü alanlar zorunlu
değildir, yalnız ne öğrenildiği zorunludur; form türe göre sadeleşir, filtrede ve kartta görünür. `/deneyimler` ve `/deneyim/yeni` her
deneyimin değerli olduğunu söyleyen kısa bir teşvik metni gösterir (1. sınıf da yazabilir). Deneyimi zaten her doğrulanmış üye yazabiliyordu.
- **Günlük sınır:** kişi başı en çok 3 deneyim gönderimi; sayım onaya gönderme anındadır ve mevcut `RateLimit` altyapısını kullanır
  (`experience-submit`, İstanbul takvim günü: 00:00 İstanbul'da sıfırlanır; kart 586 PM kararı). Ortak başlangıç yardımcısı
  `rules/istanbul-day.ts` `istanbulDayStart`'tır; diğer hız sınırlarının sabit pencereleri değişmez. Aşınca kararlı kod
  `EXPERIENCE_DAILY_LIMIT` döner ve işlem geri alınır. Neden yalnız gönderim sınırı: deneyim zaten yönetici onayından geçtiği için ayrıca
  bekleme süresi konmadı (kullanıcının onayladığı PM önerisi).
- **Puan:** “Günlük hayat” deneyimi de diğer deneyimler gibi yayınlanınca 5 puan (`EXPERIENCE_PUBLISHED`) verir (PM kararı); günde 3 sınırı ve yönetici
  onayı puan istismarını zaten sınırlar.

## 2026-11-28 · Görüşme sonrası değerlendirme

Yalnız iki tarafın da gerçekleşti dediği (COMPLETED) görüşmeler mentor ortalaması ve öğrenci özetinde sayılır. Mentor ortalaması geçerli bütün puanlardan hesaplanır; ardışık iki görünümün farkı son puanı yaklaşık ele verebilir, eşikle çözülemeyen bu risk kabul edildi.

İki taraf birbirinden bağımsız üç sabit soruyu ve 0,5–5 arası yarım adımlı puanı yanıtlar; gerçekleşmeyen görüşmede bu alanlar boş kalır. Eski kayıtlar korunur. Puan küçük tam sayı olarak yarım birimlerde saklanır. Mentor için görüşme alan kişilerin puan ortalaması ve adedi en az üç farklı görüşme alan kişinin değerlendirmesi varsa gösterilir; rol fark etmez. Tekil yanıt ve not karşı tarafa verilmez. Talep alan mentora öğrencinin özeti en az iki farklı başka mentorun yanıtıyla açılır; kendi yanıtını toplamdan çıkarma yoluyla diğer mentoru çözmesini önlemek için mevcut mentorun yanıtı özetten çıkarılır. Ham yanıtlar yalnız öğrencinin güncel bölüm kapsamındaki yöneticidedir. Hesap silinince diğer tarafın silinen kişiyi tarif edebilen cevapları, puanı ve notu temizlenir; gerçekleşme kanıtı korunur.


## 2026-11-29 · İstekle açılan ve periyodik yenilenen mesajlaşma

Kaynak: hocanın 28 Kas “İlla canlı chat akmasına gerek yok” önerisi, kullanıcının “5 de okey” onayı ve PM 582/592 kararları.
Websocket ve SSE kapsam dışı kalır. 15 Ara kullanıcı kararı (663) ile görünür sekmede açık sohbet ve gelen kutusu 12 saniyeden 3 saniyeye indi.
Değişmeyen yanıtta gövde gönderilmez. Bir sohbet açıkken masaüstü yan liste 15 saniyede bir yenilenir. Başarısız yoklama aralığı
30 saniyeye kadar katlanır ve başarıda normal aralığa döner. Gezinme rozeti 60 saniyelik yenilemenin yanı sıra sohbet okunduğunda hemen güncellenir.
Mesajlar’da “Yeni mesaj” araması ortak üniversitede halihazırda görünür mentorları, rehberi açık mezunları ve mevcut sohbet/randevu
taraflarını bulur. Staj adayının adı ancak arayanın onaylı aday iletişim talebinde zaten açıksa ve güncel aday görünürlüğü geçerliyse döner.
Üye başına dakikada 20 arama, engel ve mesaj isteği kuralları uygulanır.
Doğrulanmış etkin üyeler bölüm sınırı olmadan ilk 500 karakterlik istek gönderebilir; kabul veya alıcının yanıtı sohbeti açar.
Onaylı/gerçekleşmiş randevu ikilisi doğrudan yazışır. Retten sonra 30 gün tekrar isteği yoktur; ret/engel tek genel erişilemezlik kodudur.
Engel iki yönde yazmayı durdurur ve engelleyende sohbeti gizler. Tek mesaj 2000 karakter; yalnız HTTPS bağlantısı, dosya ve düzenleme yoktur.
Günlük 10 istek / 300 mesaj / 10 şikâyet İstanbul takvim günüdür. Yeni istek yalnız tercihe bağlı uygulama içi bildirimdir, mesaj e-postası yoktur
(13 Aralık'ta değişti: aşağıda “Okunmamış mesaj hatırlatması”).

Mevcut rapor tablosu deneyime bağlı olduğu için mesaj şikâyeti ayrı `MessageReport` kaydıdır. Konuşmaya ait benzersiz sıra konumu
incremental imleçtir; iki taraf/hesap silme yarışları aynı kullanıcı ve ikili kilitleriyle sıralanır. Yönetici sohbeti açamaz, yalnız kapsamındaki
şikâyet edilmiş tek mesajı görür; sistem yöneticisi tüm şikâyetleri görür.

Silme kabulünün açık istisnası (PM592, Seçenek B): silmede `Message.body` NULL olur; önceden şikâyet edilmiş mesajın kopyası yalnız
şikâyet açıkken delil olarak kalır. Her iki yönetici kararında snapshot yer tutucuya çevrilir. REMOVE mesajı da siler ve aynı mesajın diğer
açık şikâyetlerini kapatıp kopyalarını temizler. Önceden silinmiş mesaj şikâyet edilemez. Hesap silmede kopya her durumda temizlenir.
Veri dökümü yalnız kendi gönderdiği mesajlar ve kendi istek alma tercihidir; karşı taraf kimliği ve alınan içerik yoktur. Kişisel ilan mesaj girişi aynı ilan kaynaklı D7 onayını bekler; başka ilan veya profil onayı bu kimliği açmaz.
Aydınlatma taslağı mevcut taslak-1 içinde onay öncesi güncellenir; hoca/hukuk onayı gereği korunur. Tek PR teslim edilir, bağımsız inceleme
arka taraf ve ekran olarak iki geçiştir (PM592).
## 2026-11-29 · Firma hesabı

Firma üye değildir: kurumsal adresle başvuru ve bölüm yöneticisi onayı ayrı hesapta tutulur; etkin üyelikle birlikte bulunamaz. Erişim doğrulanmış firma için açık izin listesine bağlıdır. Mentorların firma sıralamasındaki görünürlüğü varsayılan açıktır ve mentor kapatabilir. Deneyimlerde firmaya yazar kimliği verilmez; metinde kimlik saptanırsa ya da silinmiş yazarın eski adı artık denetlenemiyorsa içerik firmaya sunulmaz. Böylece firma hakkındaki deneyimin yazarına yönelik baskı riski azaltılır.

## 2026-11-29 · Seed ve Prisma geçişli güvenlik düzeltmesi

Silinmiş deneme hesabı veya kapanmış deterministik üyeliği yeniden seed sırasında geri açılmaz; bu persona atlanır. Böylece tekrar seed kimlik çakışmasıyla durmaz ve silme tercihini tersine çevirmez. Prisma yapılandırmasının geçişli `effect` bağımlılığı güvenlik düzeltmesi için 3.22.1'e zorlanır; Prisma güncellendiğinde geçici override yeniden değerlendirilir.

## 2026-11-29 · İlanlarda kişisel ve dışarıdan bölüm

Kullanıcı kararı: ilanlar kişisel ve dışarıdan diye ayrılır; kişisel ilana iletişim talebi, dışarıdan ilana asıl HTTPS bağlantısı üzerinden başvurulur. Dördüncü sınıf ve üstü doğrulanmış öğrenci de mezun ve akademisyen gibi kişisel ilan açabilir. Proje / ekip arkadaşı ilanı yalnız kişisel bölümdedir ve kurum zorunlu değildir. D7 korunur: kişisel ilanda yalnız yazarın rolü görünür; adı ve kimliği iletişim talebi onaylanana dek gizlidir. Bölüm seçilmezse kişisel ilanlar açılır; yalnız dışarıdan ilan varsa o bölüm açılır. Bu karar önceki öğrenciye yalnız dış bağlantı kararının yerini alır.

## 2026-11-29 · Firma aday rızası ve iletişim

Öğrencinin firmalara görünürlüğü mezunlara görünürlükten ayrı, varsayılan kapalı bir rızadır; her iki
rıza da güncelse opak aday kartı ve en az iki farklı mentora dayanan destek özeti açılır. Geri alma
kartı ve bekleyen firma taleplerini kapatır. Firmadan gelen talepte alıcı yetkilinin kişi adı ve
kimliği yerine firma adını görür. Firma iletişim talepleri İstanbul takvim gününde 20 ile sınırlıdır.
Firma ilanları yalnız URL başvurulu dışarıdan ilandır ve puan üretmez.

## 2026-12-13 · Okunmamış mesaj hatırlatması

Mesajlaşma yalnız uygulama açıkken yenilendiği için uygulamayı açmayan kişi mesajı hiç görmeyebiliyordu (PM kartı 609).
Seçenekler: her mesaja e-posta (gürültü, kötüye kullanıma açık), hiç e-posta (29 Kasım kararı), gecikmeli ve seyrek hatırlatma.
Üçüncüsü seçildi: bir saati geçen okunmamış mesaj için kişi başına 24 saatte en çok bir e-posta; içerik ve gönderen adı yok;
ayrı tercih (varsayılan açık). Yeniden hatırlatma yalnız son hatırlatmadan sonra yeni okunmamış mesaj geldiyse gider; aynı mesaj
her gün e-posta üretmez (PM kararı, 13 Aralık). Hiç taşıma denemesi olmadan iptal edilen kayıt (tercih kapatıldı, mesaj okundu)
hatırlatma sayılmaz. Bekleyen mesaj isteği de sayılır, ama
alıcı "Mesaj istekleri" bildirimini kapattıysa sayılmaz. Sınır ayrı tabloda değil e-posta kayıtlarından okunur.

Geri alma: `messages.remind` işi `notification-worker`'dan çıkarılır ve kalıcı zamanlaması silinir (`DELETE FROM pgboss.schedule WHERE name = 'messages.remind';`); enum değeri ve migration yerinde kalır. PR tümden geri alınacaksa önce `MESSAGE_REMINDER` tercih satırları silinir (eski istemci bu değeri tanımaz).

## 2026-12-13 · Mentor önce gezinme ve öğrenci ana sayfası

PM kararı, kullanıcının 13 Ara isteği: “amaç mentörlük almak … insanların mentörlük almak için tıklayacağı ekran sayısı az olsun”.
Öğrencinin telefon çubuğunda ortadaki düğme “Mentor bul”, mezun/akademisyende “Randevular”dır; yönetici, firma ve doğrulanmamış hesap
gezinmesi değişmez. Düğme ve sekmeler uygulamadaki mevcut “Randevu” terimini kullanır (PM, 14 Ara). Öğrenci ana sayfasının ilk ve birincil öğesi mentor kartıdır: randevu formuna bir dokunuş (önce iki). Kalabalığı azaltmak
için öğrenci panosundan üç sayaç kutusu, ayrı randevu ve mentor panelleri, başlıktaki “CV’den profilini doldur / Mentor bul” düğmeleri ve
“Mentor bul” kısayolu kaldırıldı; CV düğmesi profil kartına indi. Mentor panosu değişmedi.

## 2026-12-13 · Anonim mülakat tüyoları ve örnek mezun hikâyesi (kart 608)

**A seçeneği (PM kararı, kullanıcı onayı bekler).** Şirket bazında her güvenli tüyo ve süreç adımı, yayımlanmış
deneyimlerden tek tek gösterilir. Üç yazar eşiği, benzer metin birleştirme ve tekrar sayacı kalkar. Tüyo yanıtında yazara
ve kaynak deneyime ait alanlar bulunmaz. Şirket sekmesi açıldığında bu yanıt ayrı bir istekle alınır. Mevcut üniversite,
moderasyon ve serbest metin kimlik denetimleri uygulanmaya devam eder. Şirketin çalışan sayısı ve başvuru dönemi gibi
diğer türevlerde mevcut eşikler geçerlidir.

Örnek veride şirket soruları yerine hazırlık önerileri vardır. Hikâyeler arşivinde yalnız bölüm üyelerine görünen,
giriş yapılamayan örnek mezuna ait rızalı ve onaylı bir hikâye seçilir. Seçim önceki İstanbul takvim ayını kullanır ve
seed tekrar çalışınca mevcut hikâyeyi, seçimi veya geri alınmış rızayı değiştirmez. Arşiv boşken doğrulanmış etkin
mezunlar hikâye yazabilir, diğer üyeler deneyimlere gidebilir.

## 2026-12-13 · ExcelJS arşivleme bağımlılığındaki glob uyarısı (kart 614)

ExcelJS 4'ün arşivleme zincirinde `archiver-utils`, `glob` 7'nin `glob.sync` arayüzünü kullanır. PM kararıyla
ana sürüm geçişi, arşivleme zincirinin uyumlu sürümüne bırakılır. Uygulama çalışma kitaplarını bellekte üretir ve uyarının ilgili olduğu
`archiver.glob()` yolunu kullanmaz. [Dependabot #8](https://github.com/Misaki0808/mezunportal/security/dependabot/8)
açık bırakılır. ExcelJS, yamalı `glob` sürümünü kullanan bir arşivleme zincirine geçtiğinde uyarı yeniden değerlendirilir.

Yamalı `unzipper`, S3 okuyucusunun bağımlılığını yalnız bu okuyucu çağrıldığında yükler. ExcelJS raporları bellekte
yazdığı için sunucu, ExcelJS'yi Next.js paketleme adımı yerine Node.js üzerinden yükler (`serverExternalPackages`).

## 2026-12-13 · Randevu isteği tek ekranda, en az dokunuşla

Kullanıcı isteği (13 Aralık): mentorluk almak için geçilen ekran ve dokunuş sayısı az olsun. Randevu talebi ekranında en yakın
gün önceden seçilidir; mentor iki biçimi de sunuyorsa **Çevrimiçi** önceden seçili gelir (değiştirilebilir, gönder düğmesinin
üstündeki özette yazar). Böylece karttan isteğe yol: aç, saat, gönder. Konu yongaları (CV, mülakat, staj, kariyer yolu) ayrı
alan açmaz; seçilen konu mentora giden notun ilk satırıdır (şema ve sunucu kuralları değişmez, not sınırı 500 kalır). Saat
bilerek önceden seçilmez: hangi saate istek gideceğine kullanıcı karar verir. Boş durumda mesajlaşma kuralları izin veriyorsa
ana eylem mesajdır; dar mentor kartında da "Randevu iste" görünür.

## 2026-12-14 · "Randevu iste" yalnız seçilebilir saati olan mentorda

Saat açmamış ya da bütün saatleri dolmuş mentorda kart "Randevu iste" gösteriyor, öğrenci boş forma düşüyordu. Dizin kartı ve
profil artık randevu formunun kuralıyla (`services/appointment-slots.ts`) en yakın saati yazar; saat yoksa düğme çıkmaz, birincil
eylem (yazılabiliyorsa) mesaj, yoksa profildir. Kural tek yerde kalsın ve sorgu sayısı mentor sayısıyla büyümesin diye hesap
topludur (`slotsByMentor`); tek mentor bunun özel hâlidir. Saati olmayan mentorda "Müsait" rozeti çizilmez (çelişiyordu).
Saat yazımı tarihlidir ("16 Ara Sal 14:00"): 21 günlük ufukta yalnız gün adı belirsiz kalırdı.

Birincil eylem, sunucunun gerçekten kabul edeceği eylemdir: "Mesaj gönder" profildeki mesaj hedefiyle aynı karardan çizilir
(engel, istek modu, mevcut sohbet, randevu); yanıt bekleyen talep varken "Randevu iste" yerine o talebe gidilir (ikinci talep
zaten reddedilir). Toplu kartlarda mentor başına yalnız ilk saat üretilir: şirket sayfası bütün mentorları birlikte ister.

## 2026-12-14 · Mentor tarafı hızlı yol ve saat açınca mentor satırı

Kart 628 (kullanıcının 13 Ara isteği: mentorluk hızlı olsun). PM kararı: mezun/akademisyen ana sayfasının ilk öğesi gelen kutusudur ve
bekleyen isteği onaylamak iki dokunuştur. Uygulamada eklenen kural (PM koşullu kabul, 14 Ara): ayar satırı olmayan mentor dizinde görünmediği için
yalnız saat eklemek işe yaramıyordu; kural içeren ilk haftalık kayıt, satır yoksa önerilen değerlerle AÇIK satırı kurar ve ayarlar ekranı bunu
kaydetmeden önce söyler. Var olan satır (kapalı olan dahil) değişmez, boş kayıt satır kurmaz. Şema değişmedi.
İnceleme sonrası (14 Ara): bildirim Kaydet'in hemen üstünde, sabit çubuktadır; kendiliğinden kurulan satırda firma sıralaması görünürlüğü
kapalı başlar (açmak ayarlarda bilinçli tercih); süresi dolmuş istek öne alınmaz ve bekleyen sayılmaz.
İkinci tur (14 Ara): haftalık kayıttan sonra firma kutusu sunucudaki tercihi gösterir (kaydedilmemiş elle seçime dokunulmaz);
randevu listesinin imleci ilk sayfanın anını ve kaydın grubunu taşır, arada süresi dolan ya da süpürülen istek sıradakileri atlatmaz.

## 2026-12-14 · Müsait filtresi seçilebilir saat ister (kart 640)

Saat açmamış mentorun filtreli listede görünmesi karttaki müsaitlik ve randevu eylemiyle çelişiyordu. Dizin, ara vermemiş ve
bu ay kapasitesi olan adaylarda randevu formunun kullandığı `slotsByMentor` ile ilk açık saati topluca arar. Sonuç sayısı,
sayfalar ve arama olayının kovası bu denetimden sonra belirlenir.

## 2026-12-14 · Rıza kararlarının sırası (kart 630)

Milisaniye çözünürlüğünde aynı anda görünen iki rıza kararında kimlik sırası yazım sırasını göstermez.
Fotoğraf yazımındaki kullanıcı kilidi ve artan zaman damgası tüm rıza belgeleri için kullanılır.
Karar zamanı, veritabanı oturumunun saat diliminden bağımsız olarak UTC yazılır.
Eski bir eşitlikte geri alma erişimi kapatır ve süpürme fotoğraf dosyalarını siler.
Rıza günlüğü yalnız eklenen kayıtları korur. [PostgreSQL işlem görünürlüğü](https://www.postgresql.org/docs/16/transaction-iso.html#XACT-READ-COMMITTED)

## 2026-12-14 · Mobil mentor yolunda ilk ekran ve öğrenci mentorun gelen istekleri (kart 643)

Mentor bul ekranında mobil başlık ve tek satır hızlı süzgeç ilk kartın eylemine alan açar. Sektör mobil filtrelere taşınır.
Alt çubukta mercan nokta bekleyen iş anlamını taşır. PM, 628'deki doğrudan yanıt yolunu öğrenci mentora da açtı.
"Bir mentorla konuş" ilk sırada kalır ve gelen randevu isteği hemen altında ayrıntıya bağlanır. Öğrencinin bekleyen
talebi varsa boş öneri metni başka mentor kalmadığını söyler.
## 2026-12-14 · Öğrencinin kendi randevusuyla çakışan saat açık sayılmaz; kartta tek ileti eylemi

Öğrencinin bir mentora bekleyen talebi varken başka mentorda aynı saat açık görünüyor, gönderince "başkası tarafından
alındı" deniyordu. Veritabanı aynı öğrenciye çakışan iki randevuyu zaten reddeder; artık saat hesabı bakan kişinin açık
randevularını (onaylı ya da süresi dolmamış talep) da dolu sayar. Kural tek yardımcıdadır (`viewerBusyOf`); form, kart,
profil, ana sayfa önerisi ve "Yalnız müsait olanlar" süzgeci aynı yerden okur. Yarışta yine yakalanırsa kod ayrıdır (`APPOINTMENT_MENTEE_OVERLAP`); mentorun
saati doluysa `APPOINTMENT_SLOT_TAKEN` kalır. Süresi dolan talep süpürme koşmadan da saati tutmaz: listede açılır ve yeni
talep, kendisini engelleyecek süresi dolmuş satırları aynı işlemde süpürmenin geçişiyle (`expireRequest`) kapatır;
aksi hâlde kısıtlar o satırı hâlâ saydığı için ekranda açık saat gönderilemiyordu. Yalnız kişinin randevu **aldığı** kayıtlar sayılır; öğrenci mentorun verdiği
görüşmeler sayılmaz (veritabanı da reddetmez).

Mentor kartında "İletişim iste" ile "Mesaj gönder" yan yana durmaz: yazılabiliyorsa "Mesaj gönder", yazılamıyorsa ve
mentorun talebe açık alanı varsa "İletişim iste". Bakanın yanıt bekleyen profil talebi varsa kart yeni talep açtırmaz,
"İletişim isteğin bekliyor" ile ona götürür. Profil sayfası ikisini de tutar.

## 2026-12-14 · Aynı kişi aynı saatte hem mentor hem danışan olamaz (sunucu tutar, migration yok)

Veritabanının çakışma kısıtları mentor ve öğrenci için ayrıydı; öğrenci mentor mentorluk verdiği saatte başka bir
mentordan randevu alabiliyordu. Bir önceki karardaki "yalnız aldığı kayıtlar sayılır" sınırı kalktı: saat hesabı iki
rolü de dolu sayar, istek ve onay da sunucuda reddeder.

- **Neden kısıt ya da trigger değil:** iki sütuna yayılan çakışma tek exclusion kısıtıyla yazılamaz; trigger ise
  `READ COMMITTED` altında yine kilit ister. Randevu yalnız iki yerden yazıldığı (istek, onay) için denetim orada ve
  `lockUsers(..., { exclusive: true })` (`FOR NO KEY UPDATE`, tek sıralı ifade) altındadır. `FOR SHARE` aynı kişinin iki
  işlemini sıraya sokmaz.
- **Onayda yalnız onaylı kayıt engeller.** Kuraldan önce iki rolde bekleyen çakışık talepler varsa ikisi de bekleyeni
  sayılsaydı hiçbiri onaylanamazdı; ilk onaylanan kazanır, öbürü `APPOINTMENT_MENTOR_OVERLAP` ya da
  `APPOINTMENT_MENTEE_BUSY` alır (reddedilebilir).
- **İstek sahibine neden söylenmez:** mentorun kendi aldığı randevu yüzünden reddedilen istek `APPOINTMENT_SLOT_TAKEN`
  alır; başkasının takvimi açılmaz.

## 2026-12-15 · "Müsait" süzgeci biçime, "Sana benzer" açık saate bakar

"Yüz yüze" ile "Yalnız müsait olanlar" birlikte seçiliyken, yüz yüzeyi profilinde açmış ama açık saatleri yalnız
çevrimiçi olan mentor da listeleniyordu; "Sana benzer" de aylık kapasitesi boş ama seçilebilir saati olmayan mentoru
öneriyordu. İkisi de tıklayanı istediğini alamayacağı forma götürüyordu.

- Biçim ve "yalnız müsait" birlikteyken saat o biçimde açık olmalıdır (biçimi boş kural profildeki bütün biçimlere
  açıktır); karttaki ilk saat de o biçimdendir. Biçim süzgeci tek başına profildeki biçimlere bakmayı sürdürür: liste
  o durumda müsaitlik iddiası taşımaz, kart her biçimdeki en yakın saati gösterir.
- "Sana benzer" yalnız bakanın formunda seçilebilir saat görecek mentoru önerir; sayı beşin altına inebilir.
- İlk saat istek başına bir kez, toplu hesaplanır ve kartlar onu yeniden kullanır.

## 2026-12-15 · Randevu sonrası kısa yollar (kart 650)

Hatırlatma randevunun ayrıntısını, geri bildirim çağrısı aynı görüşmenin formunu açar. Bağlantılar
uygulama içidir ve iki hedef de katılımcıyı oturumdan doğrular. Kapanan randevudan öğrenci aynı mentora
yeni istek açabilir. Bu giriş, mentor görünür ve açık olduğunda, bekleyen bir istek bulunmadığında ve
öğrenci formda seçilebilir bir saat görebildiğinde sunulur. Google aktarım açıklaması, davet etkinliği
oluşturulmuş çevrimiçi randevu ayrıntısında görünür.

## 2026-12-15 · Görülen saat randevu formunda seçili gelir

Kartta "En yakın: …" yazıyordu ama "Randevu iste" formu saat seçilmemiş açılıyor, kişi aynı saati bir daha arayıp
dokunuyordu. Kart, profil ve ana sayfa satırındaki bağlantı artık o saati (`saat`) ve dizinde tek biçim süzülüyorsa
biçimi (`bicim`) taşır; karttan isteğe iki dokunuş kalır.

- Parametre yalnız ön seçim ipucudur: form saati sunucunun o anki listesinde arar, bulamazsa hiçbir şey seçmez ve bunu
  bir satırla söyler; bozuk değer yok sayılır. Talep her zamanki gibi sunucuda doğrulanır.
- Biçim ipucu yalnız o ön seçili saate aittir: saat bulunamazsa ya da kişi elle saat seçerse düşer, görmediği bir biçimle
  istek gitmez.
- Ana sayfa satırı saati artık yazar: kişinin görmediği bir saat seçili gelmesin.

## 2026-12-15 · Randevu ayrıntısı görüşmenin saatine göre eylem gösterir (kart 657)

Katılma bağlantısı onaydan görüşmenin bitişine kadar görünür. Bitiş saati geçtiğinde, iki yanıt gelene kadar randevu
onaylı kalsa da ayrıntı görüşmenin bittiğini gösterir. Geri bildirim formu mevcut bir saatlik bekleme
sonunda açılır. Yeni istek için aynı mentorun hâlâ talebe açık ve danışana uygun bir saati olması gerekir.
Kapanan görüşmenin yeni istek eylemi telefonda alt gezinmenin üstünde durur.

## 2026-12-15 · Bildirimler yalnız ilgili olanı söyler; yeni ilan bildirimi varsayılan kapalı (kart 664)

Kullanıcı: “her ilanın bildirimi gelirse ohoooo.” Bildirim türleri tek tek tarandı. Geniş kitleye giden tek tür, yeni ilanın
profil etiketine uyan her öğrenciye bildirim kutusu satırı ve günlük e-posta üretmesiydi (`JOB_MATCH`). Gerisi kişinin kendi
işlemine bağlıdır (randevu, iletişim, referans, kendi ilanının sonucu).

- `JOB_MATCH` (“Sana uyan yeni ilanlar”) **kayıt yokken kapalıdır**; kişi açarsa bugünkü davranış sürer (profil etiketi uyan ilanda
  kutuda gün başına tek toplu satır, günde en çok bir e-posta). Varsayılan `NOTIFICATION_CATALOG` içinde türün yanında durur
  (`defaultEnabled`); okuma, yazma ve gönderim tek `notificationEnabled` yardımcısından geçer.
- Kayıtlı tercihlere dokunulmaz, veri taşıma yoktur: tercih satırı olan herkesin seçimi aynen geçerlidir. Kayıt tutmayan
  mevcut kullanıcı ilan bildirimini bir daha almaz (amaç budur); “eşleşme” kaydı (`JobMatch`: ana sayfa “Sana uygun ilanlar”
  ve aylık özet verisi) herkes için yazılmaya devam eder, yalnız bildirim itilmez.
- Aylık özet (`MONTHLY_DIGEST`) bu kapıya bağlanmadı: ayda tek ileti, en çok üç ilan ve kendi aboneliği var; `JOB_MATCH`'i açıkça
  kapatan kişi özetinde ilan görmez (eski davranış).
- Bu uygulamada ilan kaydetme/takip yoktur; “ilgilendiği ilan” bugün kişinin kendi ilanı ve iletişim talebi açtığı ilandır.
  Kaydetme eklenmedi. İletişim talebi açılan ilanın kapanması/süresi dolması için bildirim de eklenmedi (ayrı küçük kart).
- Tercih ekranı beş gruba ayrıldı (Mentorluk ve görüşmeler / Mesajlar ve iletişim / İlanlar ve staj / Profilin ve paylaşımların
  / Güvenlik). Her tür tam bir grupta olmak zorundadır (bekçi testi); güvenlik bildirimi kapatılamaz kalır.
- Zil (rozet) sayısı artık kutuda görünen okunmamış **satırı** sayar (aynı gün + aynı tür tek satır), ham kaydı değil: yirmi altı
  ilan kaydı tek rozettir. Üst sınır (`99+`) satır sayısına uygulanır.
- Tercih formu yalnız **değiştirilen** anahtarları kaydeder (kart 676, #315 incelemesi). Eskiden bütün türler giderdi; kaydı
  olmayan kişi yalnız “İletişim talepleri”ni kapatınca dokunmadığı “Sana uyan yeni ilanlar” da kapalı olarak yazılıyor ve aylık
  özetten ilanları düşürüyordu. Dokunulmayan tür kayıtsız kalır, varsayılanıyla yürür. Değişiklik yoksa sunucuya gidilmez.

## 2026-12-15 · İlgilenilen ilanların son başvurusu ve kapanışı (kart 679)

Kaydetme, kişiye özel bir liste ve açık ilgi işareti sağlar. İlanı kaydeden veya ilan üzerinden iletişim talebi
gönderen üye, son başvuruya iki İstanbul günü kala ve ilan kapandığında ya da süresi dolduğunda kutuda bildirim
görür. Bu ilgi açıkça belirtildiği için “Kaydettiğin ilanlar” tercihi varsayılan açıktır. Genel ilan eşleşmesi
tercihi ayrı kalır. Beş dakikalık görev olayları tekrar etmeyecek şekilde kaydeder. İki olay türü aynı İstanbul
gününde tek satırda görünür. Kaydettiklerim, görünürlük kapsamındaki kapanmış ilanların başlığını, kurumunu ve kapanış
tarihini açık ilanların altında gösterir. Üye bu karttan kaydını kaldırabilir. Tekil kapanış bildirimi ilgili kayıtlı kartı açar.

## 2026-12-15 · Site varsayılan olarak koyu açılır (kart 662)

Kullanıcı kararı: “sayfa default olarak dark mode olsun.” Tema çerezi yokken (ilk ziyaret, çıkış yapmış ziyaretçi, yeni
kullanıcı) ya da çerez bozukken site cihaz ayarına bakmadan koyu açılır; kart 383'teki “varsayılan Sistem” kararının yerini alır.

- Yalnız varsayılan değişti: Açık ve Sistem seçimi çerezde kalır ve saygı görür, geçiş düğmesi ve `/hesap` seçimi aynıdır.
  Çerezsiz kişide `/hesap` “Koyu”yu seçili gösterir. Çerez yalnız kişi seçince yazılır; yeni çerez ya da veri yok.
- İlk boyama doğru kalır: sunucu çerezsizken de `data-theme="dark"` yazar, tarayıcı çubuğu rengi (`theme-color`) ve ana ekrana
  eklenen uygulamanın açılış ekranı (`manifest`) koyu renkle gelir. Kök hata ekranı ayrı belge kurar. Tarayıcı bu ekranı
  ilk kez çizerken çerezi okur. Sunucudan gelen hata belgesinde sabit başlık betiği seçimi gövde çizilmeden uygular (kart 681).
- Bırakılan yol: varsayılan Sistem kalıp yalnız cihazı koyu olanlara koyu açmak (önceki davranış); kullanıcı cihaz ayarından
  bağımsız koyu istediği için seçilmedi. Mevcut kullanıcıların kayıtlı çerezine dokunulmaz.
- Test bağlamı `system` çerezi taşır (`tests/e2e/fixture.ts`): açık/koyu ekranı cihaz temasıyla ölçen spec'ler eskisi gibi
  çalışır, çerezsiz varsayılanı `theme-toggle.spec.ts` ayrıca sınar. E-posta şablonları bu karara bağlı değildir.

## 2026-12-15 · Gönderim kaydı 6 ay sonra silinmez, alıcı bağı koparılır (kart 677)

Kural “`EmailLog` 6 ay” diye yazılıydı ama zamanlı iş yoktu. İş eklendi: gönderim zamanı 6 ayı geçen satırda `recipientUserId` boşalır.
Silme seçilmedi: görüşme geri bildirimi taraması (`feedback-task`) yanıtlanmamış bütün eski randevuları `EmailLog.idempotencyKey` varlığıyla eler;
satır silinse her eski randevu için bildirim yeniden giderdi. Aynı anahtar başka e-postalarda da tekrar önleyicidir.

- Ölçüt `COALESCE(sentAt, createdAt)`: kuyrukta kalan ve başarısız satırda `sentAt` boştur, o zaman `createdAt`. Yalnız `createdAt` olsa kuyruğu
  sınırdan önce, teslimi sonra olan hatırlatma teslimden önce koparılır, mesaj hatırlatması geçmişi kaybedip aynı mesajı ikinci kez hatırlatırdı
  (`dueReminders` geçmişi aynı `COALESCE` ile okur; inceleme 680, 2. tur).
- Bazı anahtarlarda dahili hesap numarası geçer (`job-match:<userId>:…`, `appointment.feedback:<randevu>:<userId>`). Ad ve e-posta yoktur, numara
  yalnız hesap tablosuyla eşleşince kişiyi gösterir. Tam silme istenirse önce geri bildirim taramasına tarih sınırı konup anahtarlar çözülür (ayrı iş).
- Bağı kopan kaydı alıcı kimliğiyle okuyan her yer tarandı (inceleme 680). Etkilenen: **mesaj hatırlatması**. `dueReminders` son
  hatırlatmayı `recipientUserId` ile arıyordu; bağ kopunca geçmiş kayboluyor, iş anahtarı sabit `message-reminder:<id>:first`'e
  dönüyor ve çıkış kutusu eski ilk hatırlatmanın aynı anahtarını görüp yeni işi sessizce düşürüyordu (6 ay sonra gelen yeni mesaja
  hatırlatma yok). Çözüm: geçmişi olmayan kişide anahtar en yeni okunmamış mesajın zamanını taşır (`first-<ms>`), ve hiç
  hatırlatılmamış kişi yalnız son 6 ayın mesajı için sayılır; yoksa kopmuş geçmiş "hiç hatırlatılmadı" sanılıp eski bir mesaj için
  her 10 dakikada aday çıkar ya da tekrar hatırlatma giderdi. Aynı sınır gönderim anı denetiminde de var. Bağı kopan kaydın gönderim
  zamanı bu sınırdan eski olduğu için, sınırdan yeni bir mesaj o hatırlatmadan sonra gelmiştir (tekrar değil). Hiç hatırlatılmamış kişiye
  6 aydan eski bir mesaj için artık ilk hatırlatma gitmez (amaç bu).
- Etkilenmeyenler: geri bildirim taraması ve aylık özet kaydı anahtarla arar (anahtar kalır); çıkış kutusu `existing` yalnız
  anahtar bulur, alıcıyı iş yükünden alır; `cancelUserEmails` yalnız `QUEUED` satırı iptal eder (6 aydan eski `QUEUED` satırın işi
  zaten yoktur); veri dökümü (`dataExport`) kişinin bağlı satırlarını verir, 6 aydan eski kayıt kişiyle bağsız olduğu için dökümde yoktur.

## 2026-12-15 · Google Takvim kopuş uyarısı ve yeniden deneme (kart 668)

Yenileme jetonu reddedilince ya da çözülemeyince etkin bağlantı yeniden bağlanma durumuna alınır.
Durum değişikliği ve sistem yöneticilerinin uygulama içi uyarısı aynı işlemdedir. Böylece tekrar
eden hatalar aynı kopuşu çoğaltmaz ve bildirim bağlantı paneline açılır.

Sistem yöneticisi yeniden bağladığında yalnız gelecekteki onaylı çevrimiçi görüşmelerin başarısız
takvim denemeleri sıfırlanır. İki tarafın güncel son aktarım kararı etkin olmalı ve görüşmede
bağlantı veya takvim etkinliği bulunmamalı. Süpürme bağlantıyı kaydedip danışana mevcut
bağlantı bildirimini gönderir. Danışan ayrıntıda otomatik hazırlık veya mentorun ekleyeceği
bağlantı durumunu görür.

## 2026-12-15 · Kişiden kişiye isteklerde engel (kart 671)

İki yöndeki engel mesajın yanı sıra profil, ilan, aday ve firma kaynaklı iletişim taleplerini, CV incelemesini,
randevuyu ve referans tekliflerini kapsar. Yeni istek ve bildirim yazılmadan önce engel kontrolü, engelleme işlemiyle
aynı kullanıcı satırı kilitlerinde sıralanır. Erişilemeyen hedefin genel sonucu kullanılır. Var olan taleplerin durum
geçişleri için ayrıca ürün kararı gerekir.
