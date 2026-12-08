# BMB 309 — Veritabanı Yönetimi Proje Sunumu ve Konuşma Notları

**Proje:** Pharma Intelligence System  
**Etkileşimli Slayt Dosyası:** `presentation/BMB309_Sunum_Slaytlari.html` (Herhangi bir tarayıcıda açın; `←` / `→` ok tuşlarıyla ilerleyin)  
**Hedef Süre:** 12–15 Dakika (8–10 dk anlatım + 4–5 dk canlı demo)  
**Grup Üyeleri:** `[Öğrenci 1 Adı]`, `[Öğrenci 2 Adı]`, `[Öğrenci 3 Adı]`

---

## Slayt 1 — Kapak
- **Başlık:** Pharma Intelligence System — İlişkisel Veritabanı Tabanlı Eczane Stok, Satış Analitiği ve Karar Destek Sistemi
- **Alt Bilgi:** BMB 309 Veritabanı Yönetimi | PostgreSQL 18.7 · FastAPI · React/TypeScript
- **Konuşma Notu (`[Konuşmacı 1]`):** Merhaba, bugün BMB 309 Veritabanı Yönetimi dersi kapsamında geliştirdiğimiz Pharma Intelligence System projesini sunacağız. Projemizin merkezinde 3NF ilişkisel bir PostgreSQL 18.7 veritabanı, atomik FEFO stok yönetimi ve eczane yöneticileri için tasarlanmış 11 modüllü bir karar destek uygulaması yer almaktadır.

## Slayt 2 — Problem Tanımı ve Proje Amaçları
- **Ekranda:** 4 temel sorun kartı (SKT israfı, eşzamanlı aşırı satış, tarihsel maliyet bozulması, dağınık karar desteği) ve projenin kapsam/gizlilik sınırı.
- **Konuşma Notu (`[Konuşmacı 1]`):** Eczanelerde aynı ürünün farklı son kullanma tarihli ve farklı alış maliyetli partileri bulunur. Basit stok tabloları süresi dolan ürünleri engelleyemez, eşzamanlı satışta negatif stok üretebilir ve fiyat güncellendiğinde geçmiş kârlılığı bozar. Biz tüm bu kuralları doğrudan veritabanında zorunlu kıldık ve tamamen sentetik veri kullanarak hasta gizliliği sınırını titizlikle koruduk.

## Slayt 3 — Teknoloji Seçimi ve Sistem Mimarisi
- **Ekranda:** Katmanlı mimari diyagramı (React/TS/Vite → FastAPI/SQLAlchemy → `pharma_app_user` & `pharma_analyst_user` → PostgreSQL 18.7) + PostgreSQL vs SQLite vs Neo4j karşılaştırma özeti.
- **Konuşma Notu (`[Konuşmacı 1]`):** SQLite dosya tabanlı kilitlemesi nedeniyle çok kullanıcılı eşzamanlı satış senaryoları için yetersizdi; Neo4j ise dersimizin ilişkisel SQL ve ACID işlem odağıyla örtüşmüyordu. PostgreSQL 18.7 satır düzeyinde `FOR UPDATE` kilitlemesi, PL/pgSQL tetikleyicileri ve en az yetkili rol mimarisiyle en doğru seçim oldu.

## Slayt 4 — İlişkisel Veritabanı Modeli ve ER Diyagramı
- **Görsel:** `docs/er_diagram.png`
- **Öne Çıkan Rakamlar:** `10` tablo (3NF), `11` yabancı anahtar (`ON DELETE RESTRICT`), `84` kısıt, `31` indeks, `5` görünüm, `9` tetikleyici, `16` fonksiyon.
- **Konuşma Notu (`[Konuşmacı 2]`):** Şemamız 3NF'ye uygundur. `purchase_items` ile `inventory_batches` arasındaki 1:1 ilişki sayesinde her partinin tedarikçisi, lot numarası, alış maliyeti ve son kullanma tarihi izlenebilir. `sale_items` tablosu ürün yerine doğrudan `batch_id` referansı tutar ve satış anındaki fiyat ile parti maliyetini tarihsel olarak kilitler.

## Slayt 5 — FEFO İşlem Mantığı, Eşzamanlılık ve Veritabanı Güvenliği
- **Ekranda:** `register_sale()` akış diyagramı (`FOR UPDATE` → `expiry_date >= sale_date` → `ORDER BY expiry_date, batch_id` → atomik `ROLLBACK`) + ADR-003 Güvenlik Katmanı (`pharma_tx_owner`, `pharma_app_user`, `pharma_analyst_user`).
- **Konuşma Notu (`[Konuşmacı 2]`):** Eşzamanlılık testimizde 10 birimlik stoğa aynı anda iki ayrı iş parçacığından 7'şer birimlik satış gönderildiğinde PostgreSQL satır kilidi sayesinde yalnızca 1 satış onaylanır, diğeri reddedilir ve stok 3 olarak mutabık kalır. Ayrıca uygulama hiçbir zaman `postgres` süper kullanıcısını kullanmaz; tüm `SECURITY DEFINER` fonksiyonlar süper kullanıcı olmayan `pharma_tx_owner` rolüne aittir.

## Slayt 6 — Sentetik Veri Mühendisliği ve Kronolojik Yükleme (Faz 05)
- **Ekranda:** Seed 42 · `2024-12-01` – `2026-11-30` · `1.000` ürün · `1.535` satın alma · `3.643` parti · **`50.000` satış** · `104.215` satış kalemi · `107.858` stok hareketi · `₺104,92M` ciro · `₺37,42M` brüt kâr (`%35,66` marj) · **`0` ihlal**.
- **Konuşma Notu (`[Konuşmacı 2]`):** En kritik mühendislik kararımız, 50.000 satışı toplu CSV kopyalamayla tetikleyicileri atlayarak yüklemek yerine `93,3` saniye içinde kronolojik olarak doğrudan `register_purchase()` ve `register_sale()` üzerinden geçirmemiz oldu. Böylece tüm 107.858 stok hareketi gerçek tetikleyicilerle oluştu ve 11 bütünlük kontrolünde 0 ihlal alındı.

## Slayt 7 — Önemli SQL Sorguları ve `EXPLAIN ANALYZE` Performans Sonuçları
- **Ekranda:** `Q01` (6 tablolu JOIN + pencere fonksiyonu) ve boş olmayan canlı verilerle `B2` FEFO sorgusunda **`7,29x` hızlanma (`0,136 ms` vs `0,991 ms`)**, `B3` ürün satış geçmişinde **`4,18x` hızlanma (`4,686 ms` vs `19,589 ms`)**; tam tablo taramasında (`B5`, `104.215` satır) maliyet optimizatörünün dürüst analizi.
- **Yedek Görsel:** `docs/evidence/screenshots/12_sql_analytics_lab.png`
- **Konuşma Notu (`[Konuşmacı 2]`):** SQL Laboratuvarı'nda 11 küratörlü BMB 309 sorgusunu yalnızca salt-okunur `pharma_analyst_user` rolüyle çalıştırıp `EXPLAIN (ANALYZE, BUFFERS)` planlarını canlı izleyebiliyoruz.

## Slayt 8 — Analitik Bulgular: Mevsimsellik, ABC/XYZ ve Talep Tahmini
- **Görseller:** `docs/evidence/charts/03_category_seasonality.png`, `docs/evidence/charts/05_abc_xyz_matrix.png`, `docs/evidence/screenshots/10b_demand_forecasting_tr.png`
- **Ekranda:** `Class A` (`293` ürün = `%80,07` ciro), `Mevsimsel Ridge` Test WAPE `%14,12` (7 günlük mevsimsel saf modele göre `3,14` puan iyileşme); yalnızca Doğrulama kalıntılarıyla kalibre edilen sızıntısız %80 güven bandında `%71,4` test kapsaması.
- **Konuşma Notu (`[Konuşmacı 3]`):** Kronolojik Eğitim/Doğrulama/Test ayrımıyla veri sızıntısını engelledik; belirsizlik bandını dahi test verisine dokunmadan doğrulama kalıntılarından hesapladık. Sentetik verideki tahmin doğruluğunun gerçek dünya klinik/ticari doğruluk kanıtı olmadığını da hem arayüzde hem raporda şeffafça belirttik.

## Slayt 9 — Canlı Uygulama Demosu Akışı (İki Dilli EN/TR ve Yedek Ekran Görüntüleriyle)
- **Canlı Demo Adımları (4–5 Dakika — `start.bat` çift tıklama ile PostgreSQL 18.7 + FastAPI + Vite otomatik açılmış `http://localhost:5173`):**
  1. **Yönetici Özeti (`/`):** Üst çubuktaki **EN | TR** dil geçişini ve Koyu/Açık tema geçişini göster (`01b_executive_overview_dark_tr.png`, `02b_executive_overview_light_tr.png`), dönem filtresini `90G` → `24A` (`₺104,92 Mn`, `50.000` satış) değiştir, İş Zekâsı İçgörülerine değin.
  2. **Stok Yönetimi (`/inventory`):** Bir ürüne tıkla, **FEFO Parti Denetçisi** modalında `Süresi Doldu` ve `#1 Geçerli` partileri göster (`05b_inventory_fefo_modal_tr.png`).
  3. **SKT ve Stok Riski (`/risk`):** `30g` → `60g` eşiğini değiştirerek anlık SQL risk hesaplamasını göster (`07_expiry_stock_risk.png`).
  4. **İşlem Merkezi (`/transactions`):** Sepete ürün ekle ve **FEFO Tahsisini Önizle** ile lot + tarihsel maliyet önizlemesini göster (`11b_transaction_center_tr.png`).
  5. **SQL Laboratuvarı (`/sql-lab`):** `Q01` veya `Q10` sorgusunu `EXPLAIN (ANALYZE, BUFFERS)` açıkken çalıştırıp `pharma_analyst_user` rolünü vurgula (`12_sql_analytics_lab.png`).
  6. **Sistem Sağlığı (`/system-health`):** `84` kısıt, `31` indeks, `9` tetikleyici, `0` ihlal ve süper kullanıcı olmayan rolleri göster (`13b_system_health_tr.png`).
- **Acil Yedek Planı:** Demo anında ağ/sunucu sorunu olursa `docs/evidence/screenshots/` altındaki 26 iki dilli gerçek ekran görüntüsü (slayt destesine gömülü) doğrudan sunulur.

## Slayt 10 — Test Sonuçları, Kısıtlar, Gelecek Çalışmalar ve Kapanış
- **Ekranda:** `26/26` Pytest + `5/5` SQL testi + `14/14` PowerShell 5.1 Windows başlatıcı testi + `0` tarayıcı/proxy hatası (otomatik PostgreSQL 18.7 + FastAPI + Vite başlatan `start.bat`); kısıtlar (sentetik veri, vergi/iade/reçete kapsam dışı); gelecek çalışmalar (iade/fire hareketleri, teslimat süresi takibi, çok şubeli yapı) ve Yapay Zekâ Kullanım Beyanı.
- **Konuşma Notu (`[Konuşmacı 3]`):** Özetle; tüm iş kuralları PostgreSQL'de doğrulanmış, 26 otomatik testten tam puan almış, sezgisel ve tekrarlanabilir bir karar destek sistemi geliştirdik. Sorularınızı memnuniyetle yanıtlayabiliriz.
