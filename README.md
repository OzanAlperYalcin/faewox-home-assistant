# Faewox Home

Home Assistant için tek çatı altında kişisel ev otomasyonu, Enerji & Tarife motoru, renkli ikon paketi ve minimalist Saat + Hava Durumu kartı entegrasyonu.

## Özellikler (v0.2.0)

- **Enerji, Tarife & Fatura Motoru:** Otomatik güç sensörü tanıma (tek tıkla ekle), kategoriler, paylaşımlı priz/sigorta çift sayım engelleme, Türkiye kademeli / 3 zamanlı tarife, EPDK 3.000 kWh yıllık sınır takibi, fatura girişi ve gerçek HA sensörleri (`sensor.faewox_ev_gucu`, `sensor.faewox_gunluk_enerji`, `sensor.faewox_gunluk_maliyet`).
- **Renkli İkon Paketi (`faewox:`):** 1.751 renkli SVG ikonu Bubble Card dahil tüm Home Assistant kartlarında (`icon: faewox:...`) kullanabilme.
- **Minimalist Saat & Hava Durumu Kartı (`custom:faewox-clock-weather-card`):** Büyük saat, Türkçe tarih ve renkli hava durumu ikonu + sıcaklık/durum kartı.
- **Akıllı Makine Takibi:** Çamaşır, bulaşık, kurutma makineleri için `Boş / Çalışıyor / Bitti` sensörü (`sensor.*_durumu`), `Boşaltıldı` düğmesi (`button.*_bosaltildi`), süre/kWh bilgili bildirim ve hatırlatma.
- **Kombi Termostat Zamanlama:** Haftalık gün/saat çalışma aralıkları (`00:00` gün sonu ve gece taşması destekli), elle derece değişimine saygı ve Evde/Dışarıda Eko/Kapalı desteği.
- **Kişiler & Otomatik Pil Takibi:** Evden çıkış/eve geliş aksiyonları, ev boşken kapı uyarısı ve günlük düşük pil bildirimi.
- **Tek Tıkla Işık & WLED Sahne Kaydı:** YAML yazmadan anlık ışık/WLED durumunu sahne olarak kaydetme (`select.*_sahne`).

## Lisans

GPL-3.0. Ayrıntılar ve ikon atıfları için [LICENSE](LICENSE) ve [NOTICE.md](NOTICE.md) dosyalarına bakın.
