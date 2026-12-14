<p align="center">
  <img src="custom_components/faewox_home/brand/icon@2x.png" width="120" alt="Faewox Home" />
</p>

<h1 align="center">Faewox Home</h1>

<p align="center">
  <strong>Home Assistant için Hepsi-Bir-Arada Kontrol Stüdyosu, 1.751 Renkli İkon Paketi ve Obsidian Özel Kartlar</strong><br/>
  Enerji · Beyaz Eşya · Haftalık Kombi Zamanlayıcı · Kişiler &amp; Piller · Anlık Sahneler · Özel Görsel Kartlar
</p>

---

## Ekran Görüntüleri

### Masaüstü Dashboard (`Evim` — Obsidian Tasarım)
![Masaüstü Dashboard](docs/images/dashboard-desktop.png)

### Mobil Görünüm (Cam Efektli Uygulama Alt Menüsü / Footer)
<p align="center">
  <img src="docs/images/dashboard-mobile.png" width="320" alt="Mobil Görünüm ve Alt Menü" />
</p>

### Faewox Home Kontrol Stüdyosu (Tek Panelden Tüm Otomasyonlar)
![Faewox Home Kontrol Stüdyosu](docs/images/control-studio.png)

### Görsel Kart Editörleri & Canlı İkon Arama/Seçici
![Canlı İkon Seçici](docs/images/icon-picker.png)

---

## Öne Çıkan Özellikler

### 1. Tek Panel Kontrol Stüdyosu (`/faewox-home`)
Home Assistant yan menüsüne yerleşen **Faewox Home** panelinden YAML yazmadan tüm ev otomasyonlarını yönetebilirsin:
- **Enerji & EPDK Tarife Takibi:** Evindeki güç sensörlerini otomatik keşfeder, kategorilere ayırır, ortak sigorta düşümü yapar; Türkiye EPDK Kademeli / Tek Fiyat / 3 Zamanlı tarifeleri ve fatura kayıtlarını takip eder (`sensor.faewox_ev_gucu`, `sensor.faewox_gunluk_enerji`, `sensor.faewox_gunluk_maliyet`).
- **Akıllı Beyaz Eşya (Çamaşır / Bulaşık / Kurutma):** Akıllı priz watt değerine göre çalışmayı otomatik algılar, süre tutar, bittiğinde bildirim + boşaltma hatırlatıcısı gönderir (`sensor.<makine>_durumu`, `button.<makine>_bosaltildi`).
- **Haftalık Kombi Termostat Zamanlayıcı:** Günlük başlangıç/bitiş saatleri (`00:00` gece yarısı destekli), evde kimse yokken Eko/Kapalı mod ve çalışma saatleri içinde elinle yaptığın derece değişikliklerine saygı duyan akıllı kontrol.
- **Kişiler, Güvenlik & Otomatik Pil Takibi:** Evden çıkınca kapatılacak/açılacak cihazlar, eve gelince açılacak/kapatılacak cihazlar, ev boşken kapı açıldığında **iOS Kritik Alarm** bildirimi ve tüm bataryaları otomatik tarayan düşük pil monitörü (`sensor.faewox_dusuk_pil_sayisi`).
- **Tek Tıkla Oda Sahneleri:** Odandaki ışıkların ve WLED presetlerinin anlık durumunu tek tıkla sahne olarak kaydet (`select.<oda>_sahne`).

### 2. 1.751 Renkli SVG İkon Paketi (`faewox:`)
- Tüm Home Assistant kartlarında (`faewox:washing-machine`, `faewox:gaming-desk-rgb`, `faewox:power-strip`, `faewox:tv-ambient-sync` vb.) tam renkli SVG ikonları kullanabilirsin.
- Tüm Faewox kart editörlerinde **canlı arama ve önizlemeli ikon seçici** yerleşik olarak gelir.

### 3. Özel Obsidian Kart Koleksiyonu (Tam Görsel Editörlü)
| Kart Tipi | Açıklama |
|---|---|
| `custom:faewox-clock-weather-card` | Yatay/dikey, transparan destekli, boyutlandırılabilir Saat + Tarih + Hava Durumu kartı |
| `custom:faewox-light-tile-card` | Bağımsız sürüklenebilir Akıllı Karo: Işık renk/efekt/segment penceresi, dönen çamaşır tamburu, global sağ üst rozet (Presence / Sayaç / Değer) |
| `custom:faewox-thermostat-card` | 270° dairesel Nest tarzı Kombi kadranı, sıcaklığa göre dinamik renk, Eko/Konfor hızlı tuşları |
| `custom:faewox-energy-gauge-card` | Altın/sarı anlık güç, kategori dağılımı, günlük ₺ maliyeti ve EPDK yıllık sınır çubuğu |
| `custom:faewox-system-hub-card` | 4 farklı renkli sistem halkası (CPU, Isı, RAM, SD) + dinamik renkli indirme/yükleme hız şeridi |
| `custom:faewox-cover-card` | Canlı pencere animasyonlu, yön tersleme (**Reverse**) ve çerçeve rengi destekli Stor Perde kartı |
| `custom:faewox-person-card` | Evde/Dışarıda durumu, son değişim süresi ve telefon batarya göstergeli Kişi kartı |
| `custom:faewox-select-card` | Her seçeneği kendi renginde gösteren özel açılır menülü, odadaki ışıkların ortalama rengini otomatik algılayan Seçim Kutusu |
| `custom:faewox-mobile-nav-card` | Sadece mobil/tablet ekranlarda (`≤768px`) görünen cam efektli uygulama alt menüsü (Footer) |

---

## Adım Adım Kurulum

### 1. HACS Üzerinden Kurulum (Önerilen)
1. Home Assistant'ta **HACS** → sağ üst **⋮ (Üç nokta)** → **Custom repositories (Özel depolar)** menüsünü aç.
2. Repository alanına bu deponun adresini yapıştır:
   ```
   https://github.com/OzanAlperYalcin/faewox-home-assistant
   ```
3. Category olarak **Integration** seç ve **Add** butonuna tıkla.
4. Listeden **Faewox Home** eklentisini bulup **Download (İndir)** de.
5. Home Assistant'ı yeniden başlat (**Ayarlar → Sistem → Yeniden Başlat**).

### 2. Entegrasyonu Etkinleştirme
1. **Ayarlar → Cihazlar ve Hizmetler → Entegrasyon Ekle** butonuna tıkla.
2. Arama kutusuna **Faewox Home** yaz ve kurulumu tamamla.
3. Sayfayı yenilediğinde sol menüde **Faewox Home** kontrol paneli otomatik olarak görünecektir.

### 3. Kartları Dashboard'a Ekleme
1. Dashboard'unda **Düzenle → Kart Ekle** de ve arama kutusuna **`Faewox`** yaz.
2. İstediğin kartı seç; görsel editörden varlıklarını, renklerini, ikonlarını (canlı arama ile) ve sağ üst rozetlerini kolayca ayarla.

---

## Lisans
Bu proje [GNU General Public License v3.0](LICENSE) ile lisanslanmıştır.
