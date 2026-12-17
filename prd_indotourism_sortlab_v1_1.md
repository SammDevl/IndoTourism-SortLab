# Product Requirements Document (PRD)

## IndoTourism SortLab — Web Benchmark & Visualisasi Quick Sort (Iteratif vs Rekursif)

| Atribut Dokumen | Detail | 
| ----- | ----- | 
| **Nama Produk** | IndoTourism SortLab | 
| **Versi Dokumen** | 1.2 (Revisi Format Ekspor Utama ke PDF) | 
| **Tanggal** | 17 Desember 2026 | 
| **Status** | Siap Masuk Tahap Implementasi | 
| **Sumber Data** | Indonesia Tourism Destination Dataset (`kaggle.com/datasets/aprabowo/indonesia-tourism-destination`) — **Diunggah Manual** | 
| **Format Ekspor Utama** | PDF (`.pdf` — Laporan & Tabel Akademik), CSV, JSON | 
| **Platform Target** | Aplikasi Web Berbasis Browser (Desktop-first, Responsif, 100% Client-Side) | 

## 1. Ringkasan Eksekutif & Tujuan Produk

**IndoTourism SortLab** adalah aplikasi web interaktif yang dirancang untuk mengurutkan data destinasi wisata dan riwayat kunjungan dari dataset *Indonesia Tourism Destination* menggunakan dua varian algoritma **Quick Sort**: versi **Rekursif** dan versi **Iteratif dengan *Explicit Stack***. Sistem ini berfokus pada perbandingan performa empiris, penggunaan memori *stack*, serta stabilitas eksekusi ketika dihadapkan pada variasi distribusi data—terutama skenario **data yang sudah terurut (*already sorted*)** dan **hampir terurut (*nearly sorted*)** yang kerap memicu kasus terburuk $O(n^2)$ dan risiko *call stack overflow*.

Seluruh data pengujian dimasukkan melalui **unggahan berkas CSV manual** (*100% client-side, tanpa server eksternal*), dan hasil eksperimen dapat langsung diekspor menjadi **dokumen laporan PDF (`.pdf`)** yang rapi, lengkap dengan tabel perbandingan, grafik performa, dan metadata pengujian untuk kebutuhan laporan akademik maupun presentasi.

### Tujuan Utama (Goals)

1. **Perbandingan Algoritma yang Adil (*Fair Benchmark*):** Menyediakan lingkungan uji terstandar untuk membandingkan waktu eksekusi, jumlah perbandingan (*comparisons*), jumlah pertukaran (*swaps*), dan kedalaman maksimum *stack* antara Quick Sort iteratif dan rekursif.

2. **Demonstrasi Kasus Terburuk:** Membuktikan secara empiris dampak strategi pemilihan *pivot* pada data yang sudah terurut naik/turun, hampir terurut, maupun penuh duplikat (*tie values* pada rating).

3. **Eksplorasi Data Wisata Nyata:** Menyajikan hasil pengurutan destinasi berdasarkan **rating** dan **jumlah kunjungan** dalam tampilan tabel yang mudah difilter dan dicari.

4. **Media Edukasi Visual:** Membantu pemahaman cara kerja partisi dan perbedaan perilaku *Call Stack* vs *Explicit Stack* melalui mode visualisasi langkah demi langkah pada subset data kecil.

5. **Kesiapan Laporan Akademik:** Menghasilkan dokumen **PDF siap cetak/submit** yang berisi tabel terstruktur, grafik hasil benchmark, dan catatan metodologi pengujian.

### Di Luar Ruang Lingkup (Non-Goals)

* Membundel berkas dataset CSV statis di dalam repositori aplikasi.

* Sistem rekomendasi wisata berbasis *machine learning* (*collaborative filtering*).

* Autentikasi pengguna, manajemen akun, atau penyimpanan hasil eksperimen jangka panjang di *cloud database* pada rilis MVP.

* Pembandingan dengan algoritma pengurutan di luar Quick Sort (seperti Merge Sort atau Timsort), kecuali ditambahkan sebagai fitur ekstensi di fase berikutnya.

## 2. Target Pengguna

| Persona | Kebutuhan Utama | Fitur Kunci | 
| ----- | ----- | ----- | 
| **Mahasiswa / Peneliti Informatika** | Memperoleh data eksperimen valid (waktu, *swaps*, *comparisons*, kedalaman *stack*, bukti *stack overflow*) dan menyimpannya sebagai laporan siap kumpul. | Benchmark Lab, Generator Skenario Data, Ekspor Laporan PDF (`.pdf`), CSV/JSON | 
| **Dosen / Pengajar** | Memperagakan secara visual perbedaan *explicit stack* dan *call stack* serta mengapa *pivot* yang buruk merusak performa Quick Sort. | Mode Visualisasi Langkah-demi-Langkah, Panel Isi *Stack* | 
| **Analis / Pengguna Umum** | Menjelajahi peringkat destinasi wisata berdasarkan rating tertinggi maupun destinasi paling sering dikunjungi. | Unggah CSV Manual, Eksplorasi & Filter Tabel Destinasi | 

## 3. Spesifikasi Data, Unggah Manual & Pipeline Persiapan (ETL)

### 3.1 Alur Unggah Berkas CSV Manual (*Dual Dropzone & Auto-Detection*)

Saat pengguna pertama kali membuka aplikasi (*empty state*), sistem menampilkan area **Unggah Dataset Uji** yang menerima berkas CSV secara *drag-and-drop* maupun dialog pemilih berkas:

* **Deteksi Peran Otomatis Berdasarkan Header:** Pengguna dapat menyeret satu atau beberapa berkas CSV sekaligus. Sistem mengenali jenis berkas secara otomatis melalui *signature* nama kolom (tidak bergantung pada nama berkas):

  * **Data Master Destinasi (`tourism_with_id.csv`):** Terdeteksi jika memuat kolom inti seperti `Place_Id`, `Place_Name`, `Rating`.

  * **Data Log Kunjungan / Rating (`tourism_rating.csv`):** Terdeteksi jika memuat kolom inti seperti `User_Id`, `Place_Id`, `Place_Ratings`.

* **Fallback *Column Mapping*:** Jika berkas yang diunggah memakai penamaan header berbeda (misalnya hasil olahan ulang di Excel/Pandas), sistem menampilkan dialog pemetaan kolom manual (*pilih kolom ID, Nama, Rating, dsb.*) sebelum melanjutkan.

### 3.2 Dukungan Mode Unggah Parsial

Aplikasi tetap fungsional tanpa memaksa pengguna selalu mengunggah seluruh berkas:

| Berkas yang Diunggah | Metrik & Mode yang Aktif | Keterangan / Pembatasan | 
| ----- | ----- | ----- | 
| **Keduanya** (`tourism_with_id.csv` + `tourism_rating.csv`) | `dest_rating`, `avg_user_rating`, `visit_count`, dan `raw_visit_rating` | Mode penuh; seluruh filter kota/kategori dan agregasi kunjungan aktif. | 
| **Hanya** `tourism_with_id.csv` | `dest_rating` (plus *stress-test scaling*) | Opsi `visit_count` dan `raw_visit_rating` dinonaktifkan dengan petunjuk *"Unggah tourism_rating.csv untuk mengaktifkan metrik kunjungan"*. | 
| **Hanya** `tourism_rating.csv` | `visit_count` (agregasi frekuensi `Place_Id`), `avg_user_rating`, dan `raw_visit_rating` | Kolom nama destinasi ditampilkan sebagai `Place #ID` karena master metadata belum tersedia. | 

### 3.3 Validasi Parsing, Pembersihan & Keamanan

* **Kompatibilitas Format Berkas:** Mendeteksi otomatis pemisah kolom (*delimiter* koma `,` atau titik koma `;`), menghapus *UTF-8 BOM* di awal berkas, dan menangani tanda kutip ganda (*quoted fields*).

* **Normalisasi Tipe & Nilai Kosong:** Memangkas spasi berlebih (*trim*), mengonversi kolom numerik secara ketat, melaporkan jumlah baris valid vs baris dilewati pada kartu **Ringkasan Kualitas Data**.

* **Batasan Keamanan:** *Parsing* berjalan sepenuhnya di Web Worker browser (tidak pernah mengirim data keluar jaringan), batas ukuran berkas default maksimal **25 MB per file**, dan seluruh *string* dari CSV di-escape saat dirender ke DOM untuk mencegah XSS.

* **Manajemen Sesi:** Tersedia tombol **Ganti Dataset / Reset Sesi** yang menghapus data dari memori serta riwayat eksperimen lama agar pengujian lintas file tetap bersih.

### 3.4 Definisi Metrik & Aturan Agregasi

* **Rating Destinasi (`dest_rating`):** Diambil dari kolom `Rating` pada `tourism_with_id.csv` (dengan opsi perbandingan terhadap rata-rata aktual `Place_Ratings` dari `tourism_rating.csv`).

* **Jumlah Kunjungan Destinasi (`visit_count`):** Dimodelkan secara transparan sebagai **frekuensi kemunculan `Place_Id` pada `tourism_rating.csv`** (proksi jumlah ulasan/kunjungan tercatat).

* **Rating Kunjungan Individual (`raw_visit_rating`):** Mode pengurutan langsung pada tabel baris mentah `tourism_rating.csv` berdasarkan `Place_Ratings` atau `Place_Id` untuk menguji beban jumlah baris yang lebih besar.

* **Aturan *Tie-Breaking* Deterministik:** Pengguna dapat memilih kunci pembanding sekunder (misalnya: jika `Rating` sama, urutkan berdasarkan `visit_count`, lalu `Place_Id`).

### 3.5 Strategi Skalabilitas Data (*Stress-Test Mode*)

Karena jumlah destinasi unik dalam dataset asli berukuran relatif kecil (orde ratusan destinasi), sistem menyediakan dua mode ukuran data:

1. **Mode Dataset Asli:** Menggunakan seluruh rekaman aktual hasil agregasi tanpa duplikasi.

2. **Mode *Stress-Test / Synthetic Scaling*:** Melakukan *resampling* atau penggandaan terkontrol berbasis distribusi dataset asli (misalnya $N = 1.000,\; 5.000,\; 10.000,\; 25.000,\; 50.000$ baris) dengan `Place_Id` sintetis unik dan *seed* acak yang dapat direproduksi (*reproducible seed*).

### 3.6 Skenario Distribusi Data Pengujian

1. **Original / Acak (*Shuffled*):** Urutan bawaan file CSV atau diacak menggunakan *Fisher-Yates shuffle* berbasis *seed*.

2. **Sudah Terurut Naik (*Already Sorted Ascending*):** Pre-sorted dari nilai terkecil ke terbesar.

3. **Sudah Terurut Turun (*Reverse Sorted*):** Pre-sorted dari nilai terbesar ke terkecil.

4. **Hampir Terurut (*Nearly Sorted*):** Data diurutkan terlebih dahulu, kemudian dilakukan pertukaran (*swap*) acak pada persentase elemen yang dapat dikonfigurasi (default: 5% dan 10% gangguan).

5. **Banyak Duplikat / Nilai Seragam (*High Duplicates / All Equal*):** Menguji ketahanan skema partisi ketika sebagian besar atau seluruh kunci bernilai identik.

## 4. Spesifikasi Modul Ekspor Laporan PDF

### 4.1 Jenis Laporan PDF yang Dapat Diekspor

1. **Laporan Ringkasan Benchmark:** Perbandingan *side-by-side* Quick Sort Rekursif vs Iteratif untuk skenario Acak, Terurut Naik, Terurut Turun, Hampir Terurut, dan Duplikat Tinggi, disertai opsi penyertaan grafik performa.

2. **Laporan *Batch Sweep* (Skalabilitas):** Tabel data performa dan grafik kurva kompleksitas lintas ukuran $N$ (waktu median, *comparisons*, *swaps*, *max stack depth*, status).

3. **Daftar Top-$K$ Destinasi Terurut:** Menampilkan misalnya Top-10, Top-20, atau Top-50 destinasi hasil pengurutan berdasarkan `Rating` atau `Jumlah Kunjungan`.

### 4.2 Opsi Konfigurasi Generator `.pdf`

* **Ukuran & Orientasi Kertas:** Pilihan **A4** atau **Letter**, orientasi **Portrait** (*default* untuk Top-$K$ & ringkasan singkat) atau **Landscape** (*direkomendasikan* untuk tabel benchmark dengan banyak kolom).

* **Cakupan Konten:**
  * *Header Laporan:* Judul kustom, subjudul/nama penyusun (opsional), tanggal ekspor otomatis, serta metadata konfigurasi dataset & browser.
  * *Toggle Grafik:* Opsi untuk menyertakan tangkapan grafik waktu eksekusi dan grafik kedalaman *stack* di bawah tabel.
  * *Header/Footer Halaman:* Penomoran halaman otomatis (`Halaman X dari Y`) dan catatan kaki definisi metrik (`visit_count`, `SO` = Stack Overflow, `TO` = Timeout).

* **Format Angka & Status:** Presisi desimal waktu eksekusi (2, 3, atau 4 angka), format pemisah ribuan (`.` Indonesia atau `,` internasional), serta penanda visual khusus berwarna/berikon untuk baris berstatus **`Stack Overflow`** dan **`Timeout`**.

* **Aksi Keluaran:** *Live Preview* halaman PDF di dalam modal (atau tampilan cetak terformat), tombol **Unduh File `.pdf`**, dan tombol **Cetak Langsung (*Print*)**.

### 4.3 Standar Tata Letak & Penanganan *Pagination*

* **Pembuatan 100% *Client-Side*:** PDF dihasilkan langsung di browser (misalnya menggunakan `jsPDF` + `jspdf-autotable` atau kanvas vektor resolusi tinggi) tanpa mengirim data ke server eksternal.

* **Pengulangan Header Tabel Otomatis:** Jika tabel panjang melintasi batas halaman, baris header kolom otomatis diulang di bagian atas halaman berikutnya (*no orphaned headers*).

* **Perlindungan Pemotongan Teks:** Nama destinasi panjang otomatis membungkus ke baris baru (*word wrap*) tanpa menabrak kolom sebelahnya atau terpotong di tepi kanan halaman.

* **Skala Grafik Tajam:** Grafik yang disematkan diekspor dalam resolusi tinggi (DPI memadai / SVG ke Canvas) agar tidak buram saat dicetak.

## 5. Persyaratan Fungsional (Functional Requirements)

Prioritas: **P0** (Wajib MVP), **P1** (Sangat Direkomendasikan), **P2** (Pengembangan Lanjutan).

| ID | Modul | Deskripsi Kebutuhan | Prioritas | 
| ----- | ----- | ----- | ----- | 
| **FR-01** | Unggah CSV Manual | Aplikasi tidak memuat dataset bawaan; seluruh data masuk melalui unggahan manual (*dual dropzone*) dengan deteksi otomatis tipe berkas, *delimiter*, *BOM UTF-8*, serta fallback *column mapping*. | P0 | 
| **FR-02** | Agregasi & Mode Parsial | Mendukung mode penuh (dua berkas) maupun mode parsial (hanya satu berkas), disertai laporan jumlah baris valid/dilewati dan tombol **Reset / Ganti Dataset**. | P0 | 
| **FR-03** | Pemilihan Kunci & Arah | Pengguna dapat memilih target data (**Destinasi Agregat** atau **Log Kunjungan Mentah**), atribut pengurutan (**Rating** atau **Jumlah Kunjungan**), arah (**Ascending** / **Descending**), serta kunci *tie-breaker*. | P0 | 
| **FR-04** | Mesin Quick Sort Dual | Sistem mengimplementasikan **Quick Sort Rekursif** dan **Quick Sort Iteratif (Explicit Stack)** dalam kode terpisah yang memakai logika partisi dan komparator identik. | P0 | 
| **FR-05** | Konfigurasi *Pivot* & Partisi | Pengguna dapat memilih strategi *pivot*: **Elemen Pertama**, **Elemen Terakhir**, **Elemen Tengah**, **Median-of-Three**, atau **Acak (*Random*)**; serta skema partisi (**Lomuto** atau **Hoare**). | P0 | 
| **FR-06** | Optimasi *Explicit Stack* | Pada versi iteratif, tersedia opsi *toggle*: **Push Standar** vs **Push Partisi Terbesar Lebih Dulu** (*smaller-side-first processing*) untuk membatasi kedalaman *stack* di $O(\log n)$. | P1 | 
| **FR-07** | Generator Skenario | Sistem mampu menghasilkan kelima skenario distribusi (Acak, Terurut Naik, Terurut Turun, Hampir Terurut dengan slider % gangguan, dan Duplikat Tinggi) beserta pengaturan *random seed*. | P0 | 
| **FR-08** | *Stress-Test* & Proteksi | Benchmark berjalan di **Web Worker** terpisah, dilengkapi penangkapan *exception* *Call Stack Overflow* (`RangeError`), serta batas waktu eksekusi (*timeout*, mis. 15 detik per *run*) agar browser tidak macet. | P0 | 
| **FR-09** | Instrumentasi Metrik | Mencatat dan menampilkan waktu eksekusi (ms, median dari *multi-run* setelah *warm-up*), *comparisons*, *swaps*, *max stack depth*, dan status selesai (*Success / Stack Overflow / Timeout*). | P0 | 
| **FR-10** | Verifikasi Kebenaran | Validator otomatis memverifikasi output benar-benar monoton sesuai arah yang dipilih dan jumlah elemen (*multiset*) identik dengan input. | P0 | 
| **FR-11** | Grafik & Tabel Perbandingan | Dashboard menampilkan perbandingan berdampingan antara Iteratif dan Rekursif dalam bentuk grafik waktu eksekusi vs ukuran $N$, grafik kedalaman *stack*, serta tabel ringkasan lintas skenario. | P0 | 
| **FR-12** | Mode Visualisasi Edukatif | Khusus subset kecil ($N = 10$ hingga $50$), tersedia pemutar langkah (*Play, Pause, Step Forward, Step Back, Kecepatan*) yang menyoroti posisi *pivot*, penunjuk partisi, serta isi *Call Stack* vs *Explicit Stack*. | P1 | 
| **FR-13** | Filter Destinasi | Pada tampilan data destinasi hasil pengurutan, pengguna dapat memfilter berdasarkan `City`, `Category`, atau pencarian teks `Place_Name`. | P1 | 
| **FR-14** | Ekspor Laporan Standar | Mendukung ekspor riwayat & metrik benchmark dalam format **CSV** dan **JSON** (mencatat metadata nama berkas & jumlah baris). | P1 | 
| **FR-15** | Mode *Batch Sweep* | Menjalankan pengujian berjenjang lintas ukuran $N$ dan lintas skenario data dalam sekali klik untuk menghasilkan kurva kompleksitas. | P2 | 
| **FR-16** | Ekspor Laporan PDF | Menghasilkan berkas **`.pdf`** langsung di browser untuk tabel Benchmark, *Batch Sweep*, dan Top-$K$ Destinasi, lengkap dengan opsi ukuran/orientasi kertas, penyertaan grafik, penomoran halaman, *live preview*, unduh `.pdf`, dan cetak langsung. | P0 | 
| **FR-17** | Metadata Reproduksi di PDF | Menyertakan blok ringkasan konfigurasi di bagian awal/catatan kaki PDF (nama berkas CSV, tanggal uji, ukuran $N$, *seed*, skema partisi, `User-Agent` browser) agar hasil laporan mudah direproduksi. | P2 | 

## 6. Persyaratan Non-Fungsional (Non-Functional Requirements)

1. **Keadilan & Akurasi Pengukuran (*Benchmark Integrity*):**

   * Pengukuran waktu menggunakan `performance.now()` di dalam Web Worker tanpa operasi manipulasi DOM atau *console logging*.

   * Mendukung *warm-up run* sebelum menghitung median dari 3–10 pengulangan (dapat disetel ke 1 *run* saat menguji kasus terburuk $O(n^2)$).

   * Setiap pengujian memakai salinan *array* baru sebelum *timer* dimulai.

2. **Responsivitas UI:** Antarmuka utama tetap interaktif saat komputasi berat berjalan, dilengkapi tombol **Batalkan Benchmark (*Abort/Terminate Worker*)**.

3. **Privasi & Kemudahan Deploy:** Diproses 100% lokal di browser — file CSV pengguna tidak pernah dikirim ke server luar; aplikasi dapat di-deploy sebagai situs statis.

4. **Keamanan Data:** Sanitasi *string* saat merender teks CSV ke DOM (mencegah XSS) dan pembatasan ukuran berkas unggahan (maks. 25 MB/file).

5. **Kualitas Cetak PDF:** Dokumen `.pdf` yang diekspor wajib terbaca tajam di berbagai pembaca PDF (Chrome PDF Viewer, Adobe Acrobat, Preview), tidak memiliki teks/tabel terpotong, dan mempertahankan kontras warna yang baik saat dicetak hitam-putih (*grayscale-friendly*).

6. **Aksesibilitas & Visualisasi:** Kombinasi warna ramah buta warna (*colorblind-safe palette*) disertai label teks/ikon jelas untuk setiap status.

## 7. Spesifikasi Inti Algoritma & Struktur Output

### 7.1 Matriks Kompleksitas Teoritis

| Kondisi Pengujian | Quick Sort Rekursif | Quick Sort Iteratif (Push Standar) | Quick Sort Iteratif (*Smaller-Side First*) | 
| ----- | ----- | ----- | ----- | 
| **Best / Average Time** | $O(n \log n)$ | $O(n \log n)$ | $O(n \log n)$ | 
| **Worst Time** (*pivot* buruk pada data terurut) | $O(n^2)$ | $O(n^2)$ | $O(n^2)$ | 
| **Auxiliary Space (Stack)** — Rata-rata | $O(\log n)$ (*Call Stack*) | $O(\log n)$ (*Explicit Stack*) | $O(\log n)$ (*Explicit Stack*) | 
| **Auxiliary Space (Stack)** — Kasus Terburuk | $O(n)$ (risiko *Stack Overflow*) | $O(n)$ (alokasi *Heap*) | $O(\log n)$ (aman dari *overflow*) | 

### 7.2 Kontrak Struktur Output Benchmark (JSON)

```json
{
  "run_id": "exp-20261217-001",
  "dataset_source": "tourism_with_id_aggregated",
  "record_count": 10000,
  "is_synthetic_scaled": true,
  "sort_key": "visit_count",
  "sort_order": "desc",
  "tie_breaker": "place_id_asc",
  "scenario": "nearly_sorted",
  "perturbation_pct": 5,
  "seed": 42,
  "partition_scheme": "lomuto",
  "pivot_strategy": "last",
  "trials": 3,
  "results": {
    "recursive": {
      "status": "stack_overflow",
      "median_time_ms": null,
      "comparisons": 0,
      "swaps": 0,
      "max_stack_depth": 9842,
      "is_sorted_verified": false,
      "error_message": "Maximum call stack size exceeded"
    },
    "iterative": {
      "status": "success",
      "smaller_first_optimization": true,
      "median_time_ms": 148.62,
      "comparisons": 24189320,
      "swaps": 9104215,
      "max_stack_depth": 14,
      "is_sorted_verified": true,
      "error_message": null
    }
  }
}
```

## 8. Arsitektur Sistem & Rekomendasi Teknologi

### 8.1 Alur Kerja Data

1. **Data Ingestion & Detection Layer (`csvDetector.ts`):** Deteksi *signature* header, *delimiter*, dan sanitasi *BOM* dari unggahan CSV manual.

2. **Aggregation Engine:** *Join* master destinasi dengan agregasi hitungan kunjungan dan rata-rata rating ulasan berdasarkan `Place_Id`.

3. **Scenario & Scaling Layer:** Membuat salinan data sesuai ukuran $N$ dan skenario urutan (acak, terurut, terurut terbalik, hampir terurut, duplikat tinggi).

4. **Web Worker Sorting Engine:** Menjalankan kedua varian Quick Sort secara terisolasi lengkap dengan penghitung metrik dan *exception trap*.

5. **Verification & Export Layer (`pdfExporter.ts`):** Validator hasil pengurutan, penyimpanan riwayat eksperimen, serta generator laporan PDF (`.pdf`) dan ekspor data CSV/JSON.

6. **Presentation & Visualization Layer:** Menampilkan dashboard grafik perbandingan, pemutar visualisasi *stack*, modal pratinjau PDF, dan tabel eksplorasi destinasi.

### 8.2 Rekomendasi Tech Stack

* **Frontend Framework:** React + TypeScript + Vite.

* **Styling:** Tailwind CSS.

* **CSV Parsing:** PapaParse.

* **Ekspor PDF:** `jsPDF` + `jspdf-autotable` (untuk tabel terstruktur & *auto-pagination* tajam).

* **Komputasi Latar Belakang:** Native Web Workers API.

* **Grafik Benchmark:** Recharts atau Chart.js.

## 9. Rancangan Navigasi & Alur Antarmuka (UI Flow)

1. **Landing / Gate Screen (Unggah Dataset):** Ketika belum ada CSV yang dimuat, tab *Benchmark Lab* dan *Visualizer* menampilkan *badge* terkunci dan mengarahkan fokus ke kartu **Unggah Dataset Uji**. Begitu minimal satu berkas valid terbaca, pengguna diarahkan ke ringkasan kualitas data dan tombol **"Mulai Benchmark"**.

2. **Dataset & Eksplorasi:** Ringkasan metrik dataset, distribusi kota/kategori, histogram rating, kontrol unggah/ganti CSV, serta tabel destinasi yang dapat difilter dan diurutkan.

3. **Benchmark Lab:** Panel konfigurasi kiri dan panel hasil kanan (kartu KPI, grafik perbandingan waktu & *stack depth*, tombol *Run / Batch Sweep / Abort*, serta tombol **"Ekspor PDF (.pdf)"**).

4. **Visualizer Edukatif:** Area *bar chart* interaktif untuk subset kecil ($N \le 50$) disertai dua panel paralel untuk **Call Stack** dan **Explicit Stack**.

5. **Riwayat & Ekspor:** Tabel log seluruh eksperimen sesi aktif, tombol unduh CSV/JSON, serta modal **Ekspor Laporan PDF** dua kolom (pengaturan kertas/judul/grafik di kiri, *live preview* halaman PDF di kanan).

## 10. Matriks Pengujian & Kriteria Keberhasilan

| ID Uji | Skenario Pengujian | Strategi Pivot / Fokus | Ekspektasi Sistem | 
| ----- | ----- | ----- | ----- | 
| **TC-01** | Data Asli (Acak) | Last / Median-of-Three | Kedua varian `success`, output identik & terverifikasi valid. | 
| **TC-02** | Sudah Terurut Naik (*Rating*) | First / Last ($N \ge 10.000$) | Melambat ke $O(n^2)$; rekursif berpotensi `stack_overflow` terdeteksi rapi; iteratif selesai atau kena *timeout* terkendali. | 
| **TC-03** | Terurut Terbalik (*Visit Count*) | Elemen Terakhir (skala besar) | Peningkatan drastis *comparisons*, *swaps*, dan kedalaman *stack*. | 
| **TC-04** | Hampir Terurut (5% & 10% gangguan) | Last vs Median-of-Three | Penurunan tajam waktu eksekusi saat beralih dari *Last Pivot* ke *Median-of-Three*. | 
| **TC-05** | Banyak Duplikat (Rating seragam) | Last / Middle | Skema Hoare maupun Lomuto tetap berjalan tanpa *infinite loop*, validator memastikan *multiset* utuh. | 
| **TC-06** | Optimasi *Explicit Stack* (*Smaller-First*) | Last pada Data Terurut | Kedalaman *explicit stack* tetap $O(\log n)$ dibanding $O(n)$ pada *push* standar. | 
| **TC-07** | Unggah CSV rusak / header tidak sesuai / file kosong | Validasi input | Menolak berkas dengan pesan galat spesifik atau membuka fallback *column mapping* tanpa *crash*. | 
| **TC-08** | Unggah CSV dengan *delimiter* `;`, *UTF-8 BOM*, atau nilai `NaN` | Normalisasi *parser* | Deteksi *delimiter* otomatis, hapus BOM, lewati baris cacat, tampilkan ringkasan baris valid/dilewati. | 
| **TC-09** | Mode unggah parsial (hanya satu CSV) | Dukungan parsial | Metrik tersedia aktif normal; metrik pasangan terkunci dengan instruksi unggah jelas. | 
| **TC-10** | Ganti dataset / Reset sesi | Isolasi eksperimen | Riwayat eksperimen & *state* lama dibersihkan sehingga tidak tercampur lintas dataset. | 
| **TC-11** | Ekspor `.pdf` multi-halaman (Top-50 & *Batch Sweep*) dengan nama destinasi panjang & grafik | *Pagination* & kualitas cetak PDF | Header tabel terulang rapi di halaman baru, teks panjang terbungkus tanpa terpotong, grafik tajam, dan file `.pdf` terbuka normal di pembaca PDF standar. | 

### Metrik Keberhasilan Produk (KPI)

* **Akurasi Fungsional:** 100% hasil pengujian berstatus `success` lolos validator keurutan dan kesetaraan elemen.

* **Stabilitas Crash-Free:** 0% kasus tab browser membeku (*freeze*) selama menjalankan *stress-test* hingga $N = 50.000$.

* **Kesiapan Laporan PDF:** 100% berkas `.pdf` yang diekspor bebas pemotongan teks/tabel dan menyertakan penomoran halaman yang konsisten.

## 11. Roadmap Implementasi

* **Minggu 1 — Fondasi Data & Mesin Algoritma:** Setup proyek TypeScript/Vite, *Dual Dropzone* & `csvDetector.ts` (TC-07 s.d. TC-09), agregasi kunjungan, generator skenario data, modul Quick Sort Iteratif & Rekursif lengkap dengan validator & *unit test*.

* **Minggu 2 — Web Worker & Benchmark Lab:** Integrasi Web Worker dengan *error trap* *stack overflow* dan fitur *abort/timeout*, instrumentasi metrik *multi-run*, halaman Benchmark Lab, serta grafik perbandingan waktu dan kedalaman *stack*.

* **Minggu 3 — Visualisasi Edukatif, Eksplorasi & Ekspor PDF:** Pemutar langkah partisi dengan panel *Call Stack* vs *Explicit Stack*, filter/pencarian destinasi, *Batch Sweep*, ekspor CSV/JSON, serta pembangunan `pdfExporter.ts` dan modal pratinjau `.pdf` (TC-11).

* **Minggu 4 — Pengujian Lintas Browser & Rilis:** Eksekusi seluruh *Test Matrix* (TC-01 s.d. TC-11) di Chrome, Firefox, dan Safari, audit kualitas cetak PDF, kontras warna & responsivitas, lalu deployment statis.

## 12. Risiko & Mitigasi

| Risiko | Dampak | Mitigasi | 
| ----- | ----- | ----- | 
| Variasi batas *Call Stack* antar browser (V8 vs SpiderMonkey vs JavaScriptCore) | Nilai $N$ pemicu *stack overflow* berbeda | Catat `User-Agent` di ekspor JSON/PDF dan sediakan rentang *scaling* $N$ fleksibel hingga 50.000. | 
| Fluktuasi waktu eksekusi akibat *JIT optimization* dan *Garbage Collection* | Kurva grafik sedikit tidak mulus pada $N$ kecil | Jalankan *warm-up pass* sebelum pencatatan dan gunakan nilai **median** dari beberapa pengulangan. | 
| Beban komputasi $O(n^2)$ saat $N$ sangat besar | Pengguna menunggu lama | Terapkan *timeout* per eksekusi, tombol *Abort Worker*, serta peringatan sebelum menjalankan *pivot* ujung pada data besar yang terurut. | 
| Interpretasi "jumlah kunjungan" dari dataset rating | Potensi salah tafsir di laporan | Cantumkan catatan definisi eksplisit di UI dan catatan kaki laporan `.pdf` bahwa `visit_count` adalah proksi frekuensi rating pada `tourism_rating.csv`. | 