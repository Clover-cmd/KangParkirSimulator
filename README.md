# Kang Parkir Simulator

Game 3D simulator tukang parkir Indonesia. Kamu mulai sebagai anak lapak di
minimarket, menagih kendaraan yang mau cabut dengan timing bar
merah-kuning-hijau, merekrut karyawan, merebut wilayah lapak lain, sampai
jadi Bos Parkir.

Dibuat oleh **Fikri** · TikTok [@gtfelaina](https://www.tiktok.com/@gtfelaina) ·
GitHub [Clover-cmd](https://github.com/Clover-cmd)

![Gameplay](docs/screenshots/02-gameplay-pagi.png)

## Download

APK Android (debug-signed untuk sideload, bukan Play Store) ada di
[Releases](https://github.com/Clover-cmd/KangParkirSimulator/releases):

- `kang-parkir-simulator-v6.0.0.apk` — Android 7.0+ (minSdk 24), landscape,
  sekitar 107 MB (aset tekstur/audio/art nyata di dalam paket).
- File `.sha256` di release yang sama untuk verifikasi checksum.

Halaman landing: [`docs/landing-page.html`](docs/landing-page.html)

## Fitur v6.0.0

- **Open world satu peta terhubung**: 6 lapak fisik (Mart Biru, Mart Merah,
  Warkop Jaya, Pasar Rakyat, Kampus Nusantara, Masjid Al-Ikhlas), jalan
  utama, gang, kawasan rumah, ruko, SPBU, bengkel, halte. Jalan/lari bebas
  atau naik motor player antar-lapak.
- **Waktu berjalan terus** pagi–siang–sore–senja–malam dengan UI
  Hari ke-N, jam, fase, dan cuaca. Rumah player untuk tidur, makan, mandi,
  dan Mode Dekor kamera drone (14 katalog furniture/wallpaper/lantai).
- **Wireframe overlay model**: pengaturan Overlay Model Mati / Halus / Tegas
  (default Halus) — garis panel selektif di kendaraan, motor, karakter,
  bangunan, dan furnitur.
- **Valet Premium**: parkirkan mobil pelanggan ke slot sempit, nilai
  kerapian/kecepatan, tip sampai Rp45.000.
- **Karcis & QRIS**: nomor karcis, pembayaran tunai/QRIS, statistik di
  panel Bos; yang kabur dikejar pakai pluit.
- **Cuaca ekstrem**: hujan deras, jalan licin, banjir menutup slot, cone
  tumbang angin, pelanggan minta payung.
- **Kejadian jalanan**: kecelakaan kecil, motor mogok, ban bocor, kunci
  hilang, dompet tertinggal, anak hilang.
- **Bengkel & balapan**: modifikasi motor player (cat, velg, knalpot, lampu,
  stiker, mesin) dan balapan antar-lapak.
- **Bisnis sampingan**: tambal ban, cuci motor, warung kopi, jas hujan,
  penitipan helm di lapak yang dikuasai.
- **Perebutan wilayah dinamis**: rival menyerang saat kamu pergi; tahan
  dengan karyawan/CCTV/pagar, negosiasi, atau duel pluit.
- **Pelanggan bercerita**: nama, masalah, misi kecil, hadiah dan reputasi.
- **Festival**: Lebaran, tahun baru, konser, bola, pasar malam.
- **Mode Bos Parkir**: atur harga, jadwal karyawan, keamanan, bisnis, dan
  ekspansi kota sebelah dari kantor rumah.
- Cerita karier 6 bab dengan dua ending, tim karyawan (gaji, kelelahan,
  moral), event viral, kepribadian pelanggan, collider kendaraan, dan
  animasi kendaraan keluar (mundur dulu baru maju ke jalan).

Tarif dasar: motor Rp2.000, sport Rp3.000, mobil Rp5.000,
mobil mewah Rp20.000 (+tip).

## Screenshot

| Menu | Overlay Tegas | Badai & banjir |
|---|---|---|
| ![Menu](docs/screenshots/01-menu.png) | ![Overlay](docs/screenshots/03-overlay-tegas.png) | ![Badai](docs/screenshots/06-badai-banjir.png) |

| Festival | Panel Bos | Malam |
|---|---|---|
| ![Festival](docs/screenshots/09-festival.png) | ![Bos](docs/screenshots/10-bos-panel.png) | ![Malam](docs/screenshots/11-malam.png) |

## Performa

Grafis default **Rendah + Auto Quality** supaya playable di HP lemah:
resolusi adaptif, tanpa MSAA/shadow/reflection di Rendah, tekstur tier
rendah, dressing lapak dimuat lazy per lapak aktif, LOD/culling zona, dan
overlay model hanya untuk model dekat. Ada pilihan Rendah/Sedang/Tinggi.

## Teknologi

- [Three.js](https://threejs.org/) + [Vite](https://vitejs.dev/) untuk game.
- Build web di-inline jadi satu `index.html` mandiri
  ([`inline-dist.mjs`](inline-dist.mjs)) karena WebView Android memuat dari
  `file:///android_asset/` dan script module dari `file://` diblokir CORS.
- Shell Android native tipis di [`android-manual/`](android-manual/)
  (satu `MainActivity` WebView), dipaketkan dengan `aapt2`/`d8`/`apksigner`
  lewat [`build-apk.sh`](build-apk.sh) — tanpa Gradle.
- Generator aset prosedural (tekstur/audio) di [`tools/`](tools/).

## Build sendiri

Butuh Node.js 20+, JDK 17+, dan Android SDK (platform 35, build-tools 35).

```sh
npm ci
npm run build          # build web ke dist/
./build-apk.sh         # build + inline + paket APK debug-signed
```

APK hasil build: `kang-parkir-simulator-v6.0.0.apk` di root repo
(atur lokasi dengan `OUT_APK=/path/ke/file.apk ./build-apk.sh`).
`ANDROID_HOME`/`ANDROID_SDK_ROOT` dipakai bila ter-set.

Untuk main di browser saat mengembangkan: `npm run dev`.

## Catatan

- APK rilis ditandatangani debug key untuk sideload/testing.
- Model dan aset bersifat stylized procedural.
- Lisensi belum ditentukan oleh pembuat; semua hak cipta pada Fikri.
