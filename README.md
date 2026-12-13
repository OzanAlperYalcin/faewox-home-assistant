# Faewox Home

Home Assistant için tek çatı altında kişisel ev otomasyonu, renkli ikon paketi ve minimalist Saat + Hava Durumu kartı entegrasyonu.

## Özellikler (v0.1.0)

- **Renkli İkon Paketi (`faewox:`):** 1.751 renkli SVG ikonu Bubble Card dahil tüm Home Assistant kartlarında (`icon: faewox:...`) kullanabilme.
- **Minimalist Saat & Hava Durumu Kartı (`custom:faewox-clock-weather-card`):** Büyük saat, Türkçe tarih ve renkli hava durumu ikonu + sıcaklık/durum kartı (görsel kart düzenleyici dahil).
- **Akıllı Makine Takibi:** Çamaşır, bulaşık, kurutma makineleri için akıllı priz gücü üzerinden `Boş / Çalışıyor / Bitti` sensörü (`sensor.*_durumu`), `Boşaltıldı` düğmesi (`button.*_bosaltildi`), süre/kWh bilgili mobil bildirim ve boşaltılmazsa hatırlatma.
- **Kombi Termostat Zamanlama:** Haftalık gün/saat çalışma aralıkları, çalışma saatleri içinde elle yapılan derece değişikliklerine saygı ve isteğe bağlı Evde/Dışarıda (Eko/Kapalı) desteği.
- **Kişiler & Otomatik Pil Takibi:** Evden çıkış/eve geliş aksiyonları, ev boşken kapı açılma uyarısı ve HA'daki tüm pil sensörleri için tek eşikli günlük düşük pil bildirimi.
- **Tek Tıkla Işık & WLED Sahne Kaydı:** YAML yazmadan anlık ışık/WLED durumunu sahne olarak kaydetme (`select.*_sahne`).

## HACS ile Kurulum

1. **HACS → Özel depolar (Custom repositories)** menüsüne şu adresi **Entegrasyon (Integration)** olarak ekleyin:
   `https://github.com/OzanAlperYalcin/faewox-home-assistant`
2. **Faewox Home** paketini indirin ve Home Assistant'ı yeniden başlatın.
3. **Ayarlar → Cihazlar ve Hizmetler → Entegrasyon Ekle → Faewox Home** adımıyla kurulumu tamamlayın.

## Lisans

GPL-3.0. Ayrıntılar ve ikon atıfları için [LICENSE](LICENSE) ve [NOTICE.md](NOTICE.md) dosyalarına bakın.
