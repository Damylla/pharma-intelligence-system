# BMB 309 — VERİTABANI YÖNETİMİ DÖNEM PROJESİ RAPORU

---

<div align="center">

**[ÜNİVERSİTE ADI]**  
**[FAKÜLTE / BÖLÜM ADI]**  

**BMB 309 — VERİTABANI YÖNETİMİ**

# PHARMA INTELLIGENCE SYSTEM
### İlişkisel Veritabanı Tabanlı Eczane Stok, Satış Analitiği, FEFO İşlem Yönetimi ve Karar Destek Sistemi

**Grup Üyeleri ve Öğrenci Numaraları:**  
- `[Öğrenci 1 Adı Soyadı]` — `[Öğrenci 1 Numarası]`  
- `[Öğrenci 2 Adı Soyadı]` — `[Öğrenci 2 Numarası]`  
- `[Öğrenci 3 Adı Soyadı]` — `[Öğrenci 3 Numarası]` *(gerektiği kadar güncelleyiniz)*  

**Ders Sorumlusu:** `[Öğretim Üyesi Ünvanı ve Adı Soyadı]`  
**Akademik Dönem / Teslim Tarihi:** `[Akademik Yıl / Dönem]` — `2026-12-08`  

</div>

---

## İçindekiler

1. [Giriş, Problem Tanımı ve Proje Amaçları](#1-giriş-problem-tanımı-ve-proje-amaçları)
2. [Literatür Taraması ve Teknolojik Altyapı](#2-literatür-taraması-ve-teknolojik-altyapı)
3. [Yöntem ve Sistem Tasarımı](#3-yöntem-ve-sistem-tasarımı)
   - [3.1 Veri Kaynağı ve Sentetik Veri Mühendisliği](#31-veri-kaynağı-ve-sentetik-veri-mühendisliği)
   - [3.2 İlişkisel Veritabanı Modeli ve Varlık-İlişki (ER) Diyagramı](#32-ilişkisel-veritabanı-modeli-ve-varlık-ilişki-er-diyagramı)
   - [3.3 Normalizasyon (1NF, 2NF, 3NF) ve Kontrollü Tekrar](#33-normalizasyon-1nf-2nf-3nf-ve-kontrollü-tekrar)
   - [3.4 Birincil Anahtarlar, Yabancı Anahtarlar, Kısıtlar ve İndeksleme](#34-birincil-anahtarlar-yabancı-anahtarlar-kısıtlar-ve-indeksleme)
   - [3.5 Atomik İşlemler, FEFO Tahsisi, Eşzamanlılık ve Güvenlik Mimarisi](#35-atomik-işlemler-fefo-tahsisi-eşzamanlılık-ve-güvenlik-mimarisi)
   - [3.6 Uygulama Mimarisi ve İleri Analitik Yöntemler](#36-uygulama-mimarisi-ve-ileri-analitik-yöntemler)
4. [Somut Proje Çıktıları, SQL Sorguları ve Doğrulama Sonuçları](#4-somut-proje-çıktıları-sql-sorguları-ve-doğrulama-sonuçları)
   - [4.1 Veritabanı Yükleme ve Bütünlük Doğrulama Çıktıları](#41-veritabanı-yükleme-ve-bütünlük-doğrulama-çıktıları)
   - [4.2 Açıklamalı SQL Sorguları ve Gerçek PostgreSQL Sonuçları](#42-açıklamalı-sql-sorguları-ve-gerçek-postgresql-sonuçları)
   - [4.3 Sorgu Performans Analizi (`EXPLAIN ANALYZE`) ve İndeks Değerlendirmesi](#43-sorgu-performans-analizi-explain-analyze-ve-indeks-değerlendirmesi)
   - [4.4 Keşifsel Veri Analizi, ABC/XYZ ve Talep Tahmini Bulguları](#44-keşifsel-veri-analizi-abcxyz-ve-talep-tahmini-bulguları)
   - [4.5 Çalışan Uygulama Arayüzü ve Gerçek Tarayıcı Ekran Görüntüleri](#45-çalışan-uygulama-arayüzü-ve-gerçek-tarayıcı-ekran-görüntüleri)
   - [4.6 Otomatik Test Paketi Sonuçları](#46-otomatik-test-paketi-sonuçları)
5. [Tartışma, Kısıtlar, Gelecek Çalışmalar ve Sonuç](#5-tartışma-kısıtlar-gelecek-çalışmalar-ve-sonuç)
6. [Kaynakça](#6-kaynakça)
7. [Ekler ve Yapay Zekâ Kullanım Beyanı](#7-ekler-ve-yapay-zekâ-kullanım-beyanı)

---

## 1. Giriş, Problem Tanımı ve Proje Amaçları

### 1.1 Gerçek Dünya Problemi
Eczaneler; yüzlerce ürün çeşidi, mevsimsel olarak dalgalanan müşteri talebi, farklı tedarikçi satın alma maliyetleri, parti (lot) bazlı son kullanma tarihleri ve sürekli stok hareketleri gibi birbiriyle sıkı biçimde ilişkili operasyonel süreçleri aynı anda yönetmek zorundadır. Bütünleşik ve kısıtlarla güvence altına alınmış bir ilişkisel veritabanı bulunmadığında şu temel sorunlar ortaya çıkmaktadır:

- **Son Kullanma Tarihi Kayıpları:** Önce süresi dolacak partilerin satışa önceliklendirilmemesi (FEFO eksikliği) nedeniyle raf ömrü geçen ürünlerin satılamaz hâle gelmesi ve sermaye kaybı oluşması.
- **Stok Uyumsuzluğu ve Aşırı Satış:** Eşzamanlı satış işlemlerinde stok kilitleme uygulanmaması sonucu negatif stok veya tutarsız envanter bakiyelerinin ortaya çıkması.
- **Tarihsel Kârlılık Hatası:** Güncel katalog satış veya alış fiyatlarının geçmiş işlemlere yansıtılması sonucu tarihsel brüt kâr ve marj hesaplamalarının bozulması.
- **Karar Desteği Eksikliği:** Yavaş hareket eden stokların, kritik düşük stoklu ürünlerin, kategori bazlı marj sürücülerinin ve aynı ürün için farklı tedarikçilerdeki birim maliyet farklarının zamanında fark edilememesi.

### 1.2 Proje Amaçları ve Kapsamı
**Pharma Intelligence System**, PostgreSQL 18.7 merkezli, 3NF ilişkisel veritabanı mühendisliğini modern bir karar destek web uygulamasıyla birleştiren uçtan uca bir sistemdir. Temel amaçlar şunlardır:

1. Üçüncü Normal Form (3NF) ilkelerine uygun, 10 tablolu ilişkisel bir eczane veritabanı tasarlamak ve tüm birincil/yabancı anahtarlar ile iş kurallarını veritabanı katmanında zorunlu kılmak.
2. Satın alma ve çok ürünlü satış işlemlerini atomik veritabanı işlemleri (transaction), **FEFO (First Expiry, First Out)** parti tahsisi, satır düzeyinde kilitleme (`FOR UPDATE`) ve değişmez tarihsel kayıt tetikleyicileriyle yönetmek.
3. Tekrarlanabilir (seed=42) 24 aylık sentetik eczane operasyon verisi (`1.000` ürün, `50.000` satış) üretip veritabanı bütünlük mekanizmalarını atlamadan kronolojik olarak yüklemek.
4. Gelişmiş SQL analitiği (`JOIN`, `LEFT JOIN`, `GROUP BY`, `HAVING`, alt sorgular, CTE, pencere fonksiyonları, görünümler, indeksler ve `EXPLAIN ANALYZE`), ABC/XYZ envanter sınıflandırması ve zaman serisi talep tahmini sunmak.
5. Teknik bilgisi olmayan bir eczane sahibinin dahi rahatlıkla kullanabileceği, sezgisel, yüksek kontrastlı ve responsive bir karar destek arayüzü geliştirmek.

**Kapsam Dışı Tutulan Alanlar (Gizlilik ve Etik Sınırı):** Sistem akademik bir prototiptir; gerçek hasta kayıtları, T.C. kimlik numaraları, reçete bilgileri, tıbbi tanı/ilaç etkileşimi önerileri, vergi/SGK geri ödeme muhasebesi ve gerçek eczane ticari verileri kesinlikle kapsam dışındadır.

---

## 2. Literatür Taraması ve Teknolojik Altyapı

### 2.1 Veritabanı Teknolojisi Seçimi ve Karşılaştırması
Eczane envanteri ve satış operasyonları; açık şema kuralları, katı referans bütünlüğü, ACID işlem garantileri, eşzamanlı yazma kontrolü ve karmaşık analitik toplulaştırmalar gerektirir. Tablo 1 proje kapsamında değerlendirilen veritabanı alternatiflerini özetlemektedir.

**Tablo 1.** Veritabanı Yönetim Sistemi Teknolojilerinin Karşılaştırması

| Kriter | PostgreSQL 18.7 (Seçilen) | SQLite | Neo4j (Graf VTYS) |
|---|---|---|---|
| Veri Modeli | İlişkisel (SQL, 3NF) | İlişkisel (Gömülü) | Graf (Düğüm-Kenar) |
| Eşzamanlı Yazma & Kilitleme | MVCC + Satır düzeyi `FOR UPDATE` [2] | Dosya düzeyi sınırlı kilitleme | İşlem destekli ancak ilişkisel raporlama ikincil |
| Sunucu Tabanlı RBAC & Güvenlik | Ayrıntılı rol, `SECURITY DEFINER`, şema izinleri [1] | Yerleşik kullanıcı/rol modeli yok | Rol tabanlı erişim mevcut |
| İleri SQL Analitiği | CTE, pencere fonksiyonları, kısmi indeksler, `EXPLAIN ANALYZE` [1] | Temel analitik destek | Cypher dili (ders odağı SQL dışı) |
| Proje Uygunluğu | BMB 309 gereksinimleri ve eşzamanlı stok yönetimi için en uygun | Çok kullanıcılı kilit testleri için yetersiz | Eczane işlem/muhasebe modeli için gereksiz karmaşıklık |

### 2.2 Farmasötik Envanter Yönetimi, FEFO ve ABC/XYZ Yaklaşımı
Dünya Sağlık Örgütü (WHO) depo ve stok yönetimi kılavuzları, farmasötik ürünlerde parti (lot) takibini ve son kullanma tarihine göre rotasyonu (FEFO — First Expiry, First Out) kritik bir operasyonel ilke olarak tanımlamaktadır [3]. Akademik literatürde ise hastane ve eczane envanter yönetiminde maliyet ve tüketim önceliklendirmesi için ABC-VEN matrisi yaygın biçimde incelenmiştir. Dessie Sevk Hastanesi üzerinde yürütülen çalışma (2020) geçmiş harcama verileriyle ABC-VEN sınıflandırmasının envanter kontrolündeki rolünü ortaya koymuş [4], yedi yıllık üçüncü basamak hastane verisini inceleyen güncel çalışma (2024) ise ABC-VEN analizinin envanter israfını azaltma stratejilerindeki önemini değerlendirmiştir [5].

Bu projede klinik VEN sınıflandırması (ilaçların hayatiyet düzeyi tıbbi uzmanlık gerektirdiğinden) kapsam dışı bırakılmış; bunun yerine finansal değer önemini ölçen **ABC** analizi (`%80 / %15 / %5` kümülatif eşikler) ile aylık talep değişkenliğini (Varyasyon Katsayısı, `CV = σ / μ`) ölçen **XYZ** analizi birleştirilerek yapılandırılabilir 9 hücreli **ABC × XYZ** karar matrisi geliştirilmiştir.

### 2.3 Uygulama ve Analitik Teknoloji Yığını
Erken planlama aşamasında (Faz 01–02) Streamlit prototipi düşünülmüş olsa da (`app.py` boş bırakılmıştı), üst düzey kullanıcı deneyimi, katı API ayrımı, en az yetkili veritabanı bağlantı havuzları ve modern erişilebilirlik standartları nedeniyle uygulama katmanı **FastAPI + SQLAlchemy 2.1 + Pydantic 2.14** arka ucu [7] ve **React 18 + TypeScript + Vite + Tailwind CSS + Recharts** ön yüzü [8] ile hayata geçirilmiştir (Mimari Karar Kaydı: `ADR-001` ve `ADR-006`). Tüm analitik modeller **Pandas, NumPy ve Scikit-learn** [9] üzerinde geliştirilmiş; temel iş metriklerinin tamamı PostgreSQL sorgularına bağlı tutulmuştur.

---

## 3. Yöntem ve Sistem Tasarımı

### 3.1 Veri Kaynağı ve Sentetik Veri Mühendisliği
Projede hiçbir gerçek hasta veya eczane verisi kullanılmamış; `src/synthetic/` paketi aracılığıyla tamamen deterministik (`RANDOM_SEED = 42`, saat dilimi `Europe/Istanbul`, para birimi `TRY`) **24 aylık** (`2024-12-01` – `2026-11-30`) sentetik operasyon veri seti üretilmiştir.

- **Üretilen Ana Varlıklar:** `15` kategori, `30` üretici, `10` tedarikçi, `1.000` ürün.
- **Simülasyon Özelliklerinin Ayrıştırılması:** `base_unit_cost`, `target_margin`, `popularity` ve `preferred_supplier_id` alanları yalnızca simülasyon dosyasında (`products_simulation_features.csv`) tutulmuş; PostgreSQL `products` tablosuna kesinlikle aktarılma­mıştır (`products_db.csv`).
- **Varsayımsal Davranış Modellemesi:** Log-normal ürün popülerliği dağılımı, kategori bazlı mevsimsellik (kış aylarında *Cold & Flu*, yaz aylarında *Sun Care* artışı), haftanın günü etkileri (Cuma-Cumartesi yüksek, Pazar düşük), 1–5 ürünlü sepetler ve kategori birlikte-satın-alma eğilimleri, 7 dönemlik çeyreklik fiyat/maliyet revizyonu (`6.984` fiyat güncellemesi), `25` ürünün pasifleştirilmesi, `12` hiç satılmayan ürün ve gerçekçi son kullanma tarihi / düşük stok senaryoları modellenmiştir.
- **Bütünlük Atlanmadan Kronolojik Yükleme:** `src/synthetic/loader.py`, sentetik kimlikleri PostgreSQL `IDENTITY` anahtarlarına dinamik olarak eşlemiş ve tüm `1.535` satın alma, `7.009` ürün olayı ve `50.000` satışı doğrudan PostgreSQL'in `register_purchase()`, `UPDATE products` ve `register_sale()` fonksiyonları üzerinden kronolojik sırayla `93.31` saniyede yüklemiştir.

> **Önemli Akademik Beyan:** Tüm fiyat, kâr marjı, mevsimsellik ve talep dağılımları doğrulanmış gerçek eczane istatistikleri değil, yalnızca akademik ve portföy gösterimi amaçlı açıkça tanımlanmış **varsayımsal sentetik modelleme kabulleridir**.

### 3.2 İlişkisel Veritabanı Modeli ve Varlık-İlişki (ER) Diyagramı
Veritabanı, eczane operasyonlarının tamamını kapsayan **10 ilişkisel tablo** üzerine kuruludur. Şekil 1, PostgreSQL 18.7 şemasından üretilen güncel Varlık-İlişki (ER) diyagramını göstermektedir.

![Şekil 1: İlişkisel Varlık-İlişki (ER) Diyagramı](../docs/er_diagram.png)

*Şekil 1. Pharma Intelligence System 10 Tablolu İlişkisel Varlık-İlişki (ER) Diyagramı (`docs/er_diagram.png`).*

**Tablo 2.** İlişkisel Tablolar, Birincil Anahtarlar ve Temel Sorumlulukları

| # | Tablo Adı | Birincil Anahtar | Yabancı Anahtarlar (`ON DELETE RESTRICT`) | İşlevsel Amaç |
|---|---|---|---|---|
| 1 | `categories` | `category_id` | — | Ürün kategorileri (`UNIQUE category_name`) |
| 2 | `manufacturers` | `manufacturer_id` | — | Üretici firmalar (`UNIQUE manufacturer_name`) |
| 3 | `suppliers` | `supplier_id` | — | Tedarikçiler (`UNIQUE supplier_name`) |
| 4 | `products` | `product_id` | `category_id`, `manufacturer_id` | Ürün ana kataloğu, güncel fiyat, minimum stok, aktiflik |
| 5 | `purchases` | `purchase_id` | `supplier_id` | Satın alma başlık kayıtları (`purchased_at`) |
| 6 | `purchase_items` | `purchase_item_id` | `purchase_id`, `product_id` | Alınan parti detayları (`lot_number`, `expiry_date`, `unit_cost`) |
| 7 | `inventory_batches` | `batch_id` | `purchase_item_id` (`UNIQUE`, 1:1) | Her partinin mevcut fiziksel stok bakiyesi (`quantity_on_hand`) |
| 8 | `sales` | `sale_id` | — | Satış başlık kayıtları (`sold_at`) |
| 9 | `sale_items` | `sale_item_id` | `sale_id`, `batch_id` | Parti bazlı satış satırları; tarihsel `unit_price` ve `unit_cost` |
| 10 | `stock_movements` | `movement_id` | `batch_id`, `sale_item_id` (`UNIQUE`), bileşik `(sale_item_id, batch_id)` | Değişmez stok hareket defteri (`PURCHASE` / `SALE`) |

### 3.3 Normalizasyon (1NF, 2NF, 3NF) ve Kontrollü Tekrar
- **Birinci Normal Form (1NF):** Tüm sütunlar atomik değerler içerir; tekrarlayan ürün/parti grupları ayrı satır tablolarına (`purchase_items`, `sale_items`) ayrılmıştır.
- **İkinci Normal Form (2NF):** İşlem başlıkları (`purchases`, `sales`) ile işlem kalemleri (`purchase_items`, `sale_items`) ayrılmış, kısmi anahtar bağımlılıkları ortadan kaldırılmıştır.
- **Üçüncü Normal Form (3NF):** `categories`, `manufacturers` ve `suppliers` bağımsız tablolara taşınarak geçişli bağımlılıklar giderilmiştir. Ciro, satılan malın maliyeti (SMM/COGS), brüt kâr, brüt kâr marjı ve envanter değeri saklanmak yerine SQL görünümleri ve sorgularıyla hesaplanır.
- **Kontrollü Operasyonel Tekrar:** `inventory_batches.quantity_on_hand` sütunu, `stock_movements` toplamından türetilebilmesine karşın eşzamanlı satış kilitleme performansı için bilinçli olarak tutulmuş; tutarlılığı atomik tetikleyiciler ve `vw_stock_reconciliation` mutabakat görünümü ile güvence altına alınmıştır. Benzer şekilde `sale_items.unit_price` ve `sale_items.unit_cost` alanları, tarihsel finansal analiz doğruluğu (BR-020 / BR-041) için anlık görüntü olarak saklanır.

### 3.4 Birincil Anahtarlar, Yabancı Anahtarlar, Kısıtlar ve İndeksleme
PostgreSQL 18.7 sistem kataloglarından (`pg_constraint`, `pg_indexes`, `pg_trigger`) doğrulanan yapısal bütünlük katmanı şunları içerir:
- **84 Kısıt:** `10` PRIMARY KEY, `11` FOREIGN KEY (tümü `ON DELETE RESTRICT`), `7` UNIQUE (bileşik `uq_sale_item_batch` dâhil), ve `56` CHECK / NOT NULL kısıtı (negatif fiyat/stok yasağı, boş metin yasağı, `PURCHASE`/`SALE` hareket işareti doğrulaması).
- **31 İndeks:** Kısıt indekslerine ek olarak 13 manuel B-tree ve kısmi indeks (`idx_purchase_items_product_expiry`, `idx_available_inventory WHERE quantity_on_hand > 0`, `idx_sales_date`, `idx_sale_items_batch`, `uq_batch_purchase_movement` vb.).
- **9 Tetikleyici:** Satın alma sonrası otomatik parti ve hareket oluşturma (`trg_purchase_inventory`), satış öncesi kilit/kronoloji/aktiflik/SKT/stok doğrulama (`trg_validate_sale_inventory`), satış sonrası stok düşme ve hareket kaydı (`trg_process_sale_inventory`), çapraz tablo hareket doğrulama (`trg_validate_stock_movement`) ve 5 işlem tablosunda tarihsel `UPDATE/DELETE` engelleyen koruma tetikleyicileri.

### 3.5 Atomik İşlemler, FEFO Tahsisi, Eşzamanlılık ve Güvenlik Mimarisi
- **FEFO ve Eşzamanlılık Kontrolü:** `register_sale(p_items, p_sold_at)` fonksiyonu ürünleri deterministik `product_id` sırasıyla işleyerek kilitlenme (deadlock) riskini azaltır; uygun partileri `ORDER BY pi.expiry_date, ib.batch_id FOR UPDATE OF ib` ile kilitler, süresi geçmiş (`expiry_date < sale_date`) veya satın alma tarihinden önceki partileri eler ve yetersiz stokta tüm çok ürünlü işlemi atomik olarak geri alır (`ROLLBACK`).
- **En Az Yetki (Least-Privilege) Güvenlik Mimarisi (`ADR-003`):** Rutin uygulama hiçbir zaman `postgres` süper kullanıcısını kullanmaz:
  - `pharma_tx_owner` (`NOLOGIN`, süper kullanıcı **değil**): Tüm `8` adet `SECURITY DEFINER` fonksiyonun (`register_purchase`, `register_sale` ve 6 denetimli ana-veri CRUD fonksiyonu) sahibidir; tümünde `search_path = pg_catalog, public, pg_temp` sabitlenmiştir.
  - `pharma_app_user` (`LOGIN`, `pharma_app` üyesi, süper kullanıcı **değil**): FastAPI operasyonel uçları bu rolle bağlanır; hiçbir tabloda doğrudan `INSERT/UPDATE/DELETE` yetkisi yoktur, tüm yazma işlemleri yalnızca denetimli veritabanı fonksiyonları üzerinden geçer.
  - `pharma_analyst_user` (`LOGIN`, `pharma_analyst` üyesi, süper kullanıcı **değil**): SQL Analytics Lab yalnızca bu salt-okunur rolle ve `SET TRANSACTION READ ONLY` içinde tanımlı sorgu kimliklerini çalıştırır; serbest kullanıcı SQL'i kesinlikle kabul edilmez.

### 3.6 Uygulama Mimarisi, İki Dilli Yerelleştirme ve İleri Analitik Yöntemler
- **Zaman Tutarlılığı (`ADR-005`):** Sentetik veri seti `2026-11-30` tarihinde sonlandığından, arayüz ve API **Simülasyon Referans Tarihi (`2026-11-30`)** ile **Canlı Operasyon Tarihi (Bugün, `Europe/Istanbul`)** kavramlarını açıkça ayırmaktadır.
- **İki Dilli Arayüz ve Minimalist Tasarım (`ADR-007`):** Uygulama, uluslararası portföy sunumu için **İngilizce (varsayılan)** ve Türk eczane sahipleri ile BMB 309 akademik değerlendirmesi için **Türkçe (`TR`)** olmak üzere eksiksiz iki dilli (`EN / TR`) merkezi bir yerelleştirme mimarisi (`frontend/src/i18n/`) sunar. Dil tercihi `localStorage` üzerinde kalıcı olarak saklanır; para birimi, sayı, yüzde ve tarih formatları (`tr-TR` / `en-US`) yerel kurallara göre uyarlanırken kaynak kod, SQL sorguları, şema tanımlayıcıları ve API sözleşmeleri İngilizce korunur.
- **Talep Tahmini Metodolojisi (Sızıntısız Aralık Kalibrasyonu):** Veri sızıntısını (data leakage) önlemek için rastgele bölme yerine katı kronolojik ayrım uygulanmıştır: **Eğitim** (`2024-12-01` – `2026-05-31`, 18 ay), **Doğrulama** (`2026-06-01` – `2026-08-31`, 3 ay — model seçimi ve belirsizlik kalibrasyonu) ve **Test** (`2026-09-01` – `2026-11-30`, 3 ay — dokunulmamış örneklem dışı değerlendirme). Gecikme özellikleri yalnızca geçmiş gözlemleri (`t-1, t-7, t-14, t-28`) kullanır; performans MAE, RMSE ve sıfıra yakın günlük değerlerde kararlı kalan **WAPE** ile ölçülür. Test penceresindeki **%80 ampirik tahmin aralığı** test setine hiç dokunulmadan yalnızca **Doğrulama kalıntılarının** %10–%90 yüzdeliklerinden kalibre edilir (`ADR-007`).

---

## 4. Somut Proje Çıktıları, SQL Sorguları ve Doğrulama Sonuçları

### 4.1 Veritabanı Yükleme ve Bütünlük Doğrulama Çıktıları
Tablo 3, kronolojik yükleme sonrasında PostgreSQL 18.7 üzerinden `src.synthetic.loader --verify-only` ile doğrulanan gerçek kayıt sayılarını ve finansal mutabakatı göstermektedir.

**Tablo 3.** Yüklenen Veritabanı Kayıt Sayıları ve Bütünlük Doğrulaması (`2026-12-08`)

| Tablo / Kontrol | Doğrulanan Değer | Durum |
|---|---:|:---:|
| `categories` / `manufacturers` / `suppliers` | `15` / `30` / `10` | PASS |
| `products` (Aktif / Pasif) | `1.000` (`975` aktif / `25` pasif) | PASS |
| `purchases` / `purchase_items` / `inventory_batches` | `1.535` / `3.643` / `3.643` | PASS |
| `sales` / `sale_items` / `stock_movements` | `50.000` / `104.215` / `107.858` | PASS |
| 24 Aylık Toplam Ciro (`TRY`) | `104.920.606,76` | Simülatör ile birebir eşleşme |
| 24 Aylık Tarihsel SMM / COGS (`TRY`) | `67.502.127,12` | Simülatör ile birebir eşleşme |
| 24 Aylık Brüt Kâr (`TRY`) ve Brüt Marj | `37.418.479,64` (`%35,66`) | Simülatör ile birebir eşleşme |
| 11 Bütünlük, Kronoloji, SKT ve Mutabakat Kontrolü | **`0` ihlal (`0` stok sapması)** | **PASS** |

### 4.2 Açıklamalı SQL Sorguları ve Gerçek PostgreSQL Sonuçları
`database/queries/` klasöründe yer alan 11 küratörlü sorgudan temsilî örnekler aşağıda açıklanmıştır:

#### Örnek Sorgu 1 (`Q01` — Çoklu `INNER JOIN`, `GROUP BY`, `HAVING` ve Pencere Fonksiyonu)
```sql
SELECT
    c.category_name,
    COUNT(DISTINCT s.sale_id) AS transactions,
    SUM(si.quantity) AS units_sold,
    SUM(si.quantity * si.unit_price)::NUMERIC(16,2) AS revenue_try,
    SUM(si.quantity * si.unit_cost)::NUMERIC(16,2) AS cogs_try,
    SUM(si.quantity * (si.unit_price - si.unit_cost))::NUMERIC(16,2) AS gross_profit_try,
    ROUND(SUM(si.quantity * (si.unit_price - si.unit_cost))
          / NULLIF(SUM(si.quantity * si.unit_price), 0) * 100, 2) AS gross_margin_pct,
    ROUND(SUM(si.quantity * si.unit_price)
          / NULLIF(SUM(SUM(si.quantity * si.unit_price)) OVER (), 0) * 100, 2) AS revenue_share_pct
FROM sale_items si
INNER JOIN sales s ON si.sale_id = s.sale_id
INNER JOIN inventory_batches ib ON si.batch_id = ib.batch_id
INNER JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id
INNER JOIN products p ON pi.product_id = p.product_id
INNER JOIN categories c ON p.category_id = c.category_id
GROUP BY c.category_name
HAVING SUM(si.quantity * si.unit_price) > 0
ORDER BY gross_profit_try DESC;
```
**Açıklama:** Altı normalize tabloyu birleştirerek her kategorinin tarihsel satış fiyatı ve tarihsel parti maliyetinden gerçek brüt kârını, marjını ve pencere fonksiyonuyla (`OVER ()`) toplam ciro payını hesaplar. `pharma_analyst_user` ile çalıştırıldığında 15 kategori döndürür; *Dermocosmetics* en yüksek ciro ve brüt kâr payına (`~%43,9` brüt marj) sahiptir.

#### Örnek Sorgu 2 (`Q02` — CTE, Analitik Görünüm ve `LAG()` Pencere Fonksiyonu)
```sql
WITH monthly AS (
    SELECT TO_CHAR(DATE_TRUNC('month', sale_date), 'YYYY-MM') AS month,
           SUM(total_revenue)::NUMERIC(16,2) AS revenue_try
    FROM vw_daily_sales
    GROUP BY DATE_TRUNC('month', sale_date)
)
SELECT month, revenue_try,
       LAG(revenue_try) OVER (ORDER BY month) AS prev_month_revenue,
       ROUND((revenue_try - LAG(revenue_try) OVER (ORDER BY month))
             / NULLIF(LAG(revenue_try) OVER (ORDER BY month), 0) * 100, 2) AS mom_growth_pct,
       SUM(revenue_try) OVER (ORDER BY month) AS cumulative_revenue_try
FROM monthly ORDER BY month;
```
**Açıklama:** `vw_daily_sales` görünümünü CTE ile aylık düzeye toplulaştırır; `LAG()` ile önceki aya göre büyüme oranını `NULLIF` korumasıyla sıfıra bölme hatası olmadan hesaplar (BR-045) ve kümülatif ciroyu izler.

#### Örnek Sorgu 3 (`Q03` — `LEFT JOIN`, `HAVING` ve Kullanıcı Tanımlı Fonksiyonlar)
Hiç satılmamış (`HAVING COUNT(si.sale_item_id) = 0`) ürünleri tespit ederek `get_physical_stock(p.product_id)` ve `get_inventory_value(p.product_id)` ile bağlı sermayeyi raporlar. Doğrulanan sonuç: **12 hiç satılmamış ürün** (TC-023).

#### Örnek Sorgu 4 (`Q05` — CTE + Kümülatif Pencere Fonksiyonu ile SQL ABC Sınıflandırması)
Tüm 1.000 ürünü kümülatif ciro payına göre `CASE` ifadesiyle A (`293` ürün, `%80,07` ciro), B (`302` ürün, `%14,94` ciro) ve C (`405` ürün, `%4,99` ciro) sınıflarına ayırır.

### 4.3 Sorgu Performans Analizi (`EXPLAIN ANALYZE`) ve İndeks Değerlendirmesi
`ANALYZE` ile güncel istatistikler oluşturulduktan sonra `src/analytics/generate_sql_and_benchmarks.py` aracılığıyla PostgreSQL 18.7 üzerinde 1 ısınma + 3 ölçüm ortancası alınarak gerçek `EXPLAIN (ANALYZE, BUFFERS)` sonuçları kaydedilmiştir (Tablo 4).

**Tablo 4.** PostgreSQL 18.7 `EXPLAIN (ANALYZE, BUFFERS)` İndeksli ve Sıralı Tarama Karşılaştırması (`docs/evidence/performance_benchmarks.md`)

| Kod | Sorgu Senaryosu | Dönen Satır | İndeksli Ortanca (ms) | Sıralı Tarama (ms) | Hızlanma | İndeks Kullanıldı mı? |
|---|---|---:|---:|---:|---:|:---:|
| `B1` | 30 Günlük Seçici Satış Penceresi (`idx_sales_date`) | `30` | `19,180` | `20,032` | `1,04x` | Evet |
| `B2` | Aktif Yüksek Hızlı Ürün İçin FEFO Parti Seçimi (`product_id=282`) | `2` | **`0,136`** | `0,991` | **`7,29x`** | Evet |
| `B3` | Tek Ürünün Son 50 Satış Geçmişi (`product_id=282`, `idx_sale_items_batch`) | `50` | **`4,686`** | `19,589` | **`4,18x`** | Evet |
| `B4` | 30 Gün İçinde SKT Dolacak Pozitif Stoklu Partiler (`idx_purchase_items_expiry`) | `42` | **`1,151`** | `1,241` | `1,08x` | Evet |
| `B5` | 24 Aylık Tüm Kategori Kârlılık Toplamı (`104.215` satır, `Q01`) | `15` | `464,175` | `446,337` | `0,96x` | Hayır (Tam tarama optimal) |
| `B6` | Tek Tedarikçi Satın Alma Analizi (`supplier_id=12`, `idx_purchases_supplier`) | `1` | `0,974` | `1,017` | `1,04x` | Evet |

**İndeks Ödünleşimi (Trade-off) Yorumu:** Tüm 6 kıyaslama sorgusu canlı, boş olmayan (`satır > 0`) kayıtlar üzerinde ölçülmüştür. Seçici operasyonel sorgularda — özellikle her satışta çalışan FEFO parti tahsisinde (`B2`, **`7,29x`** hızlanma) ve tekil ürün satış geçmişinde (`B3`, **`4,18x`** hızlanma) — B-tree ve kısmi indeksler belirgin gecikme düşüşü sağlamıştır. Buna karşılık tüm 24 aylık veriyi eksiksiz okuyan tam tablo analitik sorgusunda (`B5`) PostgreSQL maliyet tabanlı optimizatörü rastgele indeks erişimi yerine sıralı tarama + Hash Join planını tercih etmiştir. 31 indeksin yazma maliyeti ise kronolojik yüklemede `~536 satış/sn` gibi yüksek bir hızla kabul edilebilir düzeyde kalmıştır.

### 4.4 Keşifsel Veri Analizi, ABC/XYZ ve Talep Tahmini Bulguları

**Tablo 5.** 50.000 Satış İşlemi Betimsel İstatistikleri (`docs/evidence/eda_report.md`)

| Gösterge | Ölçülen Değer |
|---|---:|
| Ortalama / Medyan Sepet Tutarı (`TRY`) | `2.098,41` / `1.533,48` |
| Sepet Tutarı Standart Sapması (`TRY`) | `1.912,82` |
| Çeyrekler Arası Aralık (`P25 – P75`) | `689,10 – 2.900,43 TRY` |
| Sepet Başına Ortalama Farklı Ürün / Adet | `2,08` ürün / `2,70` adet |
| Katalog Ortalama / Medyan Güncel Fiyatı (`TRY`) | `860,55` / `615,21` |

![Şekil 2: 24 Aylık Ciro ve Tarihsel Brüt Kâr Eğilimi](../docs/evidence/charts/01_monthly_revenue_profit.png)

*Şekil 2. 24 Aylık Ciro ve Tarihsel Brüt Kâr Gelişimi (`docs/evidence/charts/01_monthly_revenue_profit.png`).*

![Şekil 3: Kategori Mevsimsellik Profilleri](../docs/evidence/charts/03_category_seasonality.png)

*Şekil 3. Sentetik Kategori Mevsimsellik Karşılaştırması — Kış (Cold & Flu) ve Yaz (Sun Care) Zirveleri (`docs/evidence/charts/03_category_seasonality.png`).*

![Şekil 4: ABC × XYZ Envanter Portföy Matrisi](../docs/evidence/charts/05_abc_xyz_matrix.png)

*Şekil 4. 24 Aylık ABC × XYZ Portföy Matrisi (`AX` grubundaki 157 ürün toplam cironun `%53,8`'ini oluşturmaktadır).*

**Tablo 6.** Kronolojik Örneklem Dışı Talep Tahmini Model Karşılaştırması (Dokunulmamış Test Dönemi: Eylül–Kasım 2026)

| Model | Model Ailesi | Doğrulama WAPE (%) | Test WAPE (%) | Test MAE (Adet) | Test RMSE (Adet) |
|---|---|---:|---:|---:|---:|
| **Seasonal Ridge (Fourier + Weekday)** *(Seçilen)* | İstatistiksel / Doğrusal | **`12,16`** | `14,12` | `27,55` | `34,34` |
| Autoregressive Ridge (Lags + Seasonality) | İstatistiksel / ML | `12,55` | `14,85` | `28,99` | `35,70` |
| Gradient Boosted Trees (HGBR) | Makine Öğrenmesi | `12,92` | `13,52` | `26,39` | `34,29` |
| Seasonal Naive (7-Day) | Referans (Baseline) | `17,69` | `17,26` | `33,68` | `42,35` |
| Naive (Previous Day) | Referans (Baseline) | `31,68` | `28,93` | `56,46` | `74,53` |

Model seçimi veri sızıntısını önlemek adına yalnızca Doğrulama WAPE değerine göre yapılmış (`Seasonal Ridge`, `%12,16`); seçilen model dokunulmamış test setinde 7 günlük mevsimsel saf modele göre **`3,14` puan** daha düşük WAPE (`%14,12`) elde etmiştir. Yalnızca Doğrulama kalıntılarıyla kalibre edilen sızıntısız **%80 ampirik tahmin aralığı**, dokunulmamış Eylül–Kasım 2026 test döneminde gerçek **`%71,4` örneklem dışı kapsama oranı** yakalamıştır (yaz doğrulama dönemine kıyasla sonbahar mevsimsel talep oynaklığındaki doğal artışı dürüstçe yansıtmaktadır). *Bu başarı sentetik veri üretimindeki yapısal mevsimselliğin doğrulanması niteliğindedir; gerçek dünya eczane veya klinik tahmin doğruluğu iddiası taşımaz.*

### 4.5 Çalışan Uygulama Arayüzü ve Gerçek Tarayıcı Ekran Görüntüleri
Uygulama 11 modülün tamamıyla hem **İngilizce (`EN`)** hem **Türkçe (`TR`)** dillerinde, koyu ve açık temalarda, masaüstü (`1440×900`) ve mobil (`390×844`) ekranlarda sıfır konsol hatası, sıfır başarısız HTTP isteği ve `0px` yatay taşma ile gerçek tarayıcıda doğrulanmıştır (`26` arşivlenmiş ekran görüntüsü).

![Şekil 5: Yönetici Özeti — Türkçe Koyu Tema (Varsayılan macOS Pro Görünüm)](../docs/evidence/screenshots/01b_executive_overview_dark_tr.png)

*Şekil 5. Yönetici Özeti (`TR`, Koyu Tema, 90 Günlük Dönem — Canlı PostgreSQL KPI'ları, Çift Serili Grafik ve Deterministik İş Zekâsı İçgörüleri).*

![Şekil 6: Yönetici Özeti — Türkçe Açık Tema](../docs/evidence/screenshots/02b_executive_overview_light_tr.png)

*Şekil 6. Yönetici Özeti (`TR`, Açık Tema — Ferah Apple Esintili Görünüm ve `EN | TR` Dil Geçiş Anahtarı).*

![Şekil 7: Stok Yönetimi — FEFO Parti Denetçisi Penceresi (Türkçe)](../docs/evidence/screenshots/05b_inventory_fefo_modal_tr.png)

*Şekil 7. Stok Yönetimi — Ürün Bazlı FEFO Parti Sıralaması, Lot Numaraları, Süresi Dolmuş ve Geçerli Parti Ayrımı (`TR`).*

![Şekil 8: Son Kullanma Tarihi ve Stok Riski İzleme](../docs/evidence/screenshots/07_expiry_stock_risk.png)

*Şekil 8. Expiry & Stock Risk — Süresi Dolmuş, Yaklaşan SKT (30/60/90g), Kritik Düşük Stok, Tükenen ve Pasif Ürün Finansal Riski.*

![Şekil 9: Talep Tahmini — Sızıntısız Test Doğrulaması ve %80 Güven Bandı (Türkçe)](../docs/evidence/screenshots/10b_demand_forecasting_tr.png)

*Şekil 9. Talep Tahmini (`TR`) — Kronolojik Geriye Dönük Test, 30 Günlük Öngörü ve Doğrulama Kalibreli %80 Güven Bandı (`%71,4` Test Kapsama).*

![Şekil 10: İşlem Merkezi — Çok Ürünlü FEFO Satış Önizlemesi (Türkçe)](../docs/evidence/screenshots/11b_transaction_center_tr.png)

*Şekil 10. İşlem Merkezi (`TR`) — Satış Öncesi Lot ve Tarihsel Maliyet Gösterimli Canlı FEFO Tahsis Önizlemesi.*

![Şekil 11: SQL Analitik Laboratuvarı — Salt-Okunur Çalıştırma ve EXPLAIN ANALYZE](../docs/evidence/screenshots/12_sql_analytics_lab.png)

*Şekil 11. SQL Analytics Lab — `pharma_analyst_user` Rolüyle Çalıştırılan Küratörlü BMB 309 Sorgusu ve `EXPLAIN (ANALYZE, BUFFERS)` Planı.*

![Şekil 12: Sistem Sağlığı, En Az Yetkili Roller ve 11/11 Bütünlük Denetimi (Türkçe)](../docs/evidence/screenshots/13b_system_health_tr.png)

*Şekil 12. Sistem Sağlığı (`TR`) — Canlı PostgreSQL 18.7 Durumu, 84 Kısıt / 31 İndeks / 9 Tetikleyici, En Az Yetkili Roller ve 0 İhlal Doğrulaması.*

### 4.6 Otomatik Test Paketi Sonuçları
Tüm değiştirici testler geçici izole PostgreSQL şemalarında çalıştırılarak ana 50.000 satışlık veri seti korunmuştur (`docs/test_plan.md`):
- **Pytest Süiti (`.\.venv\Scripts\python.exe -m pytest -v --tb=short`):** **`26/26 PASSED`** (`19,20 sn`) — kısıtlar, FEFO eşit-tarih bağı çözümü, tarihsel değişmezlik, negatif çapraz-tablo hareket manipülasyonu, çok iş parçacıklı eşzamanlı satış kilitlemesi (`10` birim stokta iki eşzamanlı `7` birim satıştan 1'i onaylandı, 1'i reddedildi, nihai stok `3`), rol/yetki izolasyonu, SQL enjeksiyon güvenliği, Seed 42 tekrarlanabilirliği, sayısal doğruluk, sızıntısız tahmin aralığı kalibrasyonu, iki dilli yapısal içgörü yükleri, canlı `/api/ready` ve API uçları ile sır sızıntısı denetimi.
- **SQL Entegrasyon Testleri:** `5/5 PASS` (`seed.sql`, `test_fefo.sql`, `test_advanced_transactions.sql`, `test_role_transactions.sql`, `test_security.sql`).
- **Windows Başlatıcı Yaşam Döngüsü Regresyon Süiti (`tests/test_launcher_ps51.ps1`):** **`14/14 PASS`** — Windows PowerShell 5.1 AST sözdizimi, `-Diagnostics`, eksik/hatalı `.env` (sıfır parola sızıntısı), port çakışması koruması, kısmi başlangıç geri alma (rollback), harici çalışma dizini, yinelenen örnek tespiti, soğuk başlangıçtan otomatik PostgreSQL 18.7 + FastAPI (`2,3–3,2 sn`) + Vite/proxy (`3,1–4,3 sn`) başlatma/durdurma/yeniden başlatma döngüleri ve sıfır `ECONNREFUSED` log denetimi.
- **Ön Yüz Derleme ve Gerçek Tarayıcı QA:** `tsc --noEmit` ve `vite build` (`0` hata, `2.085` modül); **İngilizce + Türkçe**, masaüstü (`1440×900`, Stok tablosu `1048px <= 1049.6px`) ve mobil (`390×844`, `0px` taşma) tarayıcı testleri ile soğuk başlangıçlı `start.bat` gerçek tarayıcı kabul testinde `0` konsol, `0` HTTP ve `0` proxy hatası doğrulanmıştır.

---

## 5. Tartışma, Kısıtlar, Gelecek Çalışmalar ve Sonuç

### 5.1 Hedeflerin Değerlendirilmesi ve Güçlü Yönler
Belirlenen tüm BMB 309 akademik hedefleri ve fonksiyonel gereksinimler doğrulanmış kanıtlarla tamamlanmıştır. Sistemin en güçlü yönü, iş kurallarının yalnızca arayüz koduna bırakılmayıp doğrudan PostgreSQL kısıtları, tetikleyicileri, satır kilitli FEFO fonksiyonları ve süper kullanıcı olmayan `SECURITY DEFINER` güvenlik sınırıyla veritabanı merkezinde güvence altına alınmasıdır.

### 5.2 Teknik Zorluklar ve Çözümler
1. **Windows Yerel Ayar (Locale) Sorunu:** PostgreSQL küme başlatması ASCII dışı Türkçe yerel ayar nedeniyle hata vermiş; `C` yerel ayarı ve `UTF-8` kodlamasıyla çözülmüştür.
2. **En Az Yetkili Katalog Görünürlüğü:** `pharma_app_user` rolüne geçildiğinde `information_schema.table_constraints` ve `triggers` görünümlerinin tablo sahibi olmayan rollerde 0 döndürdüğü gerçek tarayıcı denetiminde tespit edilmiş; `pg_constraint` ve `pg_trigger` sistem kataloglarına geçilerek gerçek `84` kısıt ve `9` tetikleyici görünür hâle getirilmiştir.
3. **Python 3.14.3 Uyumluluğu, `IDENTITY` Eşleme ve Bağımsız Denetim Bulguları:** Tüm bağımlılıklar `cp314-win_amd64` ön-derlenmiş tekerlekleriyle doğrulanmıştır. Bağımsız son kabul denetiminde; (i) geri alınan Faz 04 testlerinin `IDENTITY` sayaçlarını kaydırması nedeniyle sabit `product_id=12` kullanan performans kıyaslamasının 0 satır döndürdüğü tespit edilerek dinamik yüksek hızlı ürün seçimine geçilmiş (`7,29x` FEFO hızlanması), (ii) tahmin aralığı kalibrasyonunda test kalıntılarının kullanımı kaldırılarak salt Doğrulama kalıntılarına geçilmiş (`%71,4` gerçek test kapsaması), (iii) Türkçe modda (`lang="tr"`) CSS `uppercase` kuralının SQL sütun adlarını `TRANSACTİONS` biçimine çevirmesi giderilerek temiz küçük harf SQL tanımlayıcıları korunmuştur.
4. **Windows Başlatma ve Süreç Yaşam Döngüsü Güvenilirliği (ADR-008):** Manuel soğuk başlangıç testinde kullanıcı kontrollü PostgreSQL 18.7 kümesinin kapalı kalması (`10061`) ve `backend/routers/analytics.py` içindeki erken `scikit-learn`/`scipy` içe aktarmalarının FastAPI açılışını `24,83 sn` geciktirmesi sonucu Vite proxy `ECONNREFUSED` hatası ürettiği saptanmıştır. Analitik içe aktarmaların tembel (lazy) yüklemeye alınmasıyla FastAPI açılışı **`2,3–3,2 sn`** düzeyine indirilmiş; canlı veritabanı doğrulamalı `/api/ready` ucu, `strictPort: true` Vite ayarı, otomatik `pg_ctl` başlatmalı 5 aşamalı PowerShell 5.1 orkestratörü (`start.bat`/`start.ps1`/`launcher.config.json`) ve Windows `.venv` alt süreç (`venvlauncher.exe`) PID izlemesi uygulanarak 14/14 başlatıcı regresyon testi ve soğuk başlangıç tarayıcı kabulü geçilmiştir.

### 5.3 Proje Kısıtları
- Veri seti tamamen sentetiktir; gerçek eczane müşteri davranışı, ilaç etkileşimi veya ticari kârlılık kanıtı olarak yorumlanamaz.
- Vergi (KDV), indirim/kampanya, ürün iadesi, SGK reçete geri ödemesi ve tedarikçi teslim süresi (lead time) şema kapsamı dışındadır; bu nedenle Tedarikçi İstihbaratı modülünde uydurma güvenilirlik/teslimat puanı üretilmemiştir.
- Brüt kâr, kira/personel/vergi giderlerini içermeyen basitleştirilmiş bir göstergedir.

### 5.4 Gelecek Çalışmalar
- İade (sales return) ve fire/imha (write-off) hareket tiplerinin kontrollü muhasebe kurallarıyla `stock_movements` tablosuna eklenmesi.
- Tedarikçi sipariş-teslim tarihçesi (`ordered_at`, `received_at`) eklenerek gerçek tedarik süresi ve tedarikçi güvenilirlik analitiği geliştirilmesi.
- Çok şubeli eczane zincirleri için şube (`branch_id`) boyutunun ve rol bazlı kullanıcı kimlik doğrulamanın (JWT/OAuth2) eklenmesi.

### 5.5 Sonuç
Pharma Intelligence System, normalleştirilmiş ilişkisel veritabanı tasarımının, atomik FEFO işlem yönetiminin, en az yetkili veritabanı güvenliğinin ve SQL odaklı karar destek analitiğinin modern bir web arayüzüyle nasıl bütünleştirilebileceğini somut, test edilmiş ve tekrarlanabilir biçimde ortaya koymuştur.

---

## 6. Kaynakça

[1] PostgreSQL Global Development Group. *PostgreSQL 18 Documentation: The SQL Language*. Erişim: https://www.postgresql.org/docs/current/sql.html

[2] PostgreSQL Global Development Group. *PostgreSQL 18 Documentation: Explicit Locking and Concurrency Control*. Erişim: https://www.postgresql.org/docs/current/explicit-locking.html

[3] World Health Organization (WHO). *Warehouse and Stock Management (FEFO and Batch Traceability Guidelines)*. Erişim: https://emanual.who.int/p17new/s09/Pages/9-3-4-Warehouse-and-Stock-Management.aspx

[4] *Critical Analysis of Pharmaceuticals Inventory Management Using the ABC-VEN Matrix in Dessie Referral Hospital, Ethiopia* (2020). PubMed PMID: 32983944. Erişim: https://pubmed.ncbi.nlm.nih.gov/32983944/

[5] *Reducing Pharmaceutical and Non-Pharmaceutical Inventory Waste in Tertiary Hospital: Impact of ABC-VEN Analysis in a Zero-Waste Strategy Over 7 Years* (2024). PubMed Central PMCID: PMC11545607. Erişim: https://pmc.ncbi.nlm.nih.gov/articles/PMC11545607/

[6] PostgreSQL Global Development Group. *PostgreSQL Documentation: Writing SECURITY DEFINER Functions Safely*. Erişim: https://www.postgresql.org/docs/current/sql-createfunction.html#SQL-CREATEFUNCTION-SECURITY

[7] Ramírez, S. *FastAPI Official Documentation*. Erişim: https://fastapi.tiangolo.com/

[8] React Team. *React Official Documentation*. Erişim: https://react.dev/

[9] Pedregosa, F. et al. (2011). *Scikit-learn: Machine Learning in Python*. Journal of Machine Learning Research, 12, 2825–2830. Erişim: https://scikit-learn.org/stable/

---

## 7. Ekler ve Yapay Zekâ Kullanım Beyanı

- **Ek A — SQL Sorgu Kataloğu:** `database/queries/01_category_profitability.sql` – `11_historical_price_preservation.sql`
- **Ek B — Performans Ölçümleri:** `docs/evidence/performance_benchmarks.md`
- **Ek C — Gereksinim İzlenebilirlik Matrisi ve Test Raporu:** `docs/academic_requirements.md`, `docs/test_plan.md`
- **Ek D — Yapay Zekâ Kullanım Beyanı:** Geliştirme sürecinde planlama, kod iskeleti, test senaryoları ve teknik yazım desteğinde ChatGPT (Faz 01–04) ve Google Antigravity Kodlama Asistanı (Faz 05–12) kullanılmıştır. Tüm SQL şemaları, 50.000 satışlık veri yüklemesi, `EXPLAIN ANALYZE` ölçümleri, 26 Pytest testi ve 26 iki dilli tarayıcı ekran görüntüsü yerel ortamda fiilen çalıştırılarak doğrulanmış; hiçbir gerçek hasta/eczane verisi veya parola yapay zekâ araçlarıyla paylaşılmamıştır. Ayrıntılı faz kayıtları `docs/ai_usage.md` belgesinde sunulmuştur.
