# mcp-mercy

MCP Mercy menghubungkan klien AI ke Digilib dan UMB Repository Universitas Mercu Buana. Gunakan paket ini untuk mencari literatur, membaca PDF publik per halaman, menyusun abstrak atau BAB I, dan memeriksa format dokumen Word sebelum diserahkan.

Versi `1.2.0` membawa empat belas tool melalui MCP stdio, termasuk Academic Writing, pembaca PDF, serta profil dan validasi DOCX. Proyek ini merupakan integrasi independen dan tidak berafiliasi secara resmi dengan Universitas Mercu Buana. [Paket npm](https://www.npmjs.com/package/mcp-mercy) · [Riwayat versi](CHANGELOG.md)

## Instalasi dan pembaruan

Gunakan Node.js 22.22.0 atau lebih baru beserta npm. Node.js 24 juga telah diuji. Perintah yang sama bisa dipakai untuk pemasangan baru dan pembaruan di Linux, macOS, dan Windows.

```bash
npm install --global mcp-mercy@latest
mercy --version
```

Academic Writing dan DOCX tersedia mulai versi `1.2.0`. Periksa versi registry dengan `npm view mcp-mercy@latest version`. Muat ulang klien MCP setelah memperbarui instalasi agar sesi berikutnya menjalankan versi baru.

Pasang salah satu klien MCP dan jalankan di environment yang sama dengan Node.js, misalnya keduanya pada Windows native atau keduanya pada WSL. Akses internet dibutuhkan ketika memasang paket dan menelusuri sumber kampus. Browser grafis hanya diperlukan untuk alur login Portal opsional.

[Unduh Node.js](https://nodejs.org/en/download) · [Installer alternatif, pembaruan, dan penghapusan](docs/installation.md)

### Sambungkan ke klien MCP

`mercy config` mencetak konfigurasi dengan path absolut Node.js dan CLI. Tambahkan konfigurasi yang dihasilkan ke klien Anda.

| Klien        | Perintah                     | Panduan                                         |
| ------------ | ---------------------------- | ----------------------------------------------- |
| OpenCode 1.x | `mercy config opencode`      | [Konfigurasi](docs/installation.md#opencode)    |
| OpenCode V2  | `mercy config opencode --v2` | [Konfigurasi](docs/installation.md#opencode-v2) |
| Claude Code  | `mercy config claude`        | [Konfigurasi](docs/installation.md#claude-code) |
| Codex        | `mercy config codex`         | [Konfigurasi](docs/installation.md#codex)       |

Perintah server adalah `mercy serve`. Server menunggu pesan MCP di stdin dan mengirim respons melalui stdout. Binary `mcp-mercy` juga tersedia. [Contoh konfigurasi klien](examples/)

## Dari penelusuran literatur ke dokumen

### 1. Temukan sumber dan baca bukti

Mulai dari `catalog_fields` jika Anda perlu mengetahui filter untuk jurnal, tugas akhir, buku, penelitian, artikel, atau e-book. Gunakan `catalog_search` dan `catalog_item` untuk hasil serta detail katalog.

Untuk UMB Repository, cari record dengan `repository_search`, ambil metadata, abstrak, dan daftar file melalui `repository_item`, lalu baca halaman dari PDF publik dengan `pdf_read`. `repository_oai` menyediakan akses OAI-PMH untuk penelusuran metadata dan batch record.

```text
repository_search(query="rule-based chatbot", limit=6)
repository_item(eprintId="104934")
pdf_read(url="https://repository.mercubuana.ac.id/104934/1/Cover.pdf", page=10, maxPages=1)
```

Contoh memakai record publik. Periksa ulang file dari `repository_item` jika ketersediaannya berubah. `pdf_read` mengembalikan teks, nomor halaman fisik, tautan `citation`, dan SHA-256. Simpan tautan halaman untuk mendukung klaim. Jika `next` tersedia, teruskan dengan URL PDF yang sama serta `page` dan `pageOffset` dari `next`.

### 2. Susun dan periksa naskah

1. Muat `writing_rules` untuk abstrak atau BAB I. Gunakan `includeProposed: true` untuk melihat aturan usulan.
2. Panggil `writing_structure` untuk memilih template abstrak proposal, abstrak final, atau BAB I. Lengkapi konteks penelitian yang diminta.
3. Gunakan `writing_workflow` dalam mode `draft`, `review`, atau `revise`. Klien menggunakan aturan, template, dan bukti yang sudah dibaca untuk menyusun draf.
4. Jalankan `writing_validate` pada Markdown. Gunakan `isComplete: true` untuk bagian yang lengkap. Tool memeriksa antara lain format istilah, paragraf pengantar BAB I, dan kesamaan jumlah identifikasi permasalahan dengan pertanyaan penelitian. Klien meninjau kejelasan dan dukungan sumber melalui rubrik semantik.

```text
writing_rules(section="abstract", includeProposed=true)
writing_structure(section="abstract", researchStage="proposal")
writing_workflow(section="chapter_1", mode="draft", researchStage="proposal", outputFormat="docx")
```

Pakai hasil yang sudah tersedia untuk abstrak final. Cantumkan informasi yang belum tersedia saat menyusun proposal atau meninjau draf. [Panduan Academic Writing](docs/academic-writing.md)

### 3. Ekspor dan validasi DOCX

Gunakan `outputFormat: "docx"` pada `writing_workflow`. Workflow meminta klien menyiapkan pedoman format sebelum ekspor, memeriksa hasil, lalu menyerahkan file `.docx` sebagai lampiran atau tautan yang bisa dibuka pengguna.

`writing_document_constraints` menyediakan **116 pengaturan dalam 11 kelompok** yang mencakup halaman, tipografi, paragraf, heading, abstrak, header dan footer, tabel, gambar, sitasi, elemen otomatis, serta pemeriksaan kualitas. Isi profil berdasarkan pedoman pengguna. Gunakan `profile.document` untuk pengaturan dokumen dan `profile.sections` untuk variasi per bagian, misalnya angka Romawi di abstrak dan angka Arab mulai BAB I.

Klien yang mendukung ekspor Word menerapkan profil ketika membuat DOCX. Setelah membaca file atau hasil render, klien mengirim nilai yang diamati ke `writing_validate_document`. Pemeriksaan yang belum memiliki pengamatan dilaporkan sebagai `not_evaluated`.

Contoh argumen `writing_validate_document` dengan margin kiri dalam milimeter

```json
{
  "profile": {
    "document": {
      "pageSetup": { "paperSize": "A4", "leftMargin": { "min": 29.95, "max": 30.05 } }
    },
    "sections": {
      "abstract": { "headerFooterPagination": { "romanPageNumbers": true } },
      "chapter_1": {
        "headerFooterPagination": { "arabicPageNumbers": true, "pageNumberRestart": 1 }
      }
    }
  },
  "observed": {
    "document": { "pageSetup": { "paperSize": "A4", "leftMargin": 30.01 } },
    "sections": {
      "abstract": { "headerFooterPagination": { "romanPageNumbers": true } },
      "chapter_1": {
        "headerFooterPagination": { "arabicPageNumbers": true, "pageNumberRestart": 1 }
      }
    }
  }
}
```

Contoh instruksi yang bisa dikirim ke klien MCP

> Gunakan MCP Mercy untuk mencari sumber tentang chatbot layanan akademik. Baca halaman PDF yang mendukung klaim, lalu buat draf abstrak proposal dan BAB I. Terapkan profil DOCX dari pedoman yang saya berikan, periksa isi dan hasil ekspornya, lalu berikan file Word yang bisa saya buka.

[Panduan constraint DOCX, satuan, dan status validasi](docs/document-constraints.md)

## Daftar tool

| Tool                           | Kegunaan                                                                 |
| ------------------------------ | ------------------------------------------------------------------------ |
| `catalog_fields`               | Membaca nama field, nilai awal, dan pilihan filter katalog               |
| `catalog_search`               | Mencari jurnal, tugas akhir, buku, penelitian, artikel, dan e-book       |
| `catalog_item`                 | Membaca detail tugas akhir atau buku berdasarkan ID                      |
| `repository_search`            | Mencari metadata dan tautan dokumen EPrints                              |
| `repository_item`              | Membaca abstrak, penulis, dan label pembatasan akses per file            |
| `repository_oai`               | Mengakses enam operasi OAI-PMH dan batch lanjutan dengan token           |
| `pdf_read`                     | Membaca teks PDF publik per halaman, tautan kutipan, dan kelanjutan teks |
| `auth_status`                  | Memeriksa keberadaan sesi Portal lokal tanpa menampilkan nilai cookie    |
| `writing_rules`                | Memuat aturan dan usulan untuk abstrak atau BAB I                        |
| `writing_structure`            | Menampilkan template dan konteks yang masih diperlukan                   |
| `writing_workflow`             | Memandu penulisan, peninjauan, revisi, dan penyerahan hasil              |
| `writing_validate`             | Memeriksa Markdown dan melaporkan temuan per aturan                      |
| `writing_document_constraints` | Memuat katalog constraint, skema kelompok, dan profil tata letak DOCX    |
| `writing_validate_document`    | Membandingkan pengamatan dari DOCX atau hasil render dengan profil       |

[Referensi parameter, contoh panggilan, dan format respons](docs/tools.md)

## Login Portal opsional

Pencarian katalog, repository, dan PDF publik tersedia tanpa sesi Portal. Gunakan perintah ini untuk membuka browser login atau memeriksa sesi yang tersimpan.

```bash
mercy login
mercy login --url
mercy status
```

Selesaikan login dan CAPTCHA di browser, lalu tekan Enter pada terminal `mercy login`. State disimpan di `~/.mcp-mercy/portal-state.json` dengan izin `0600` pada POSIX. File tersebut dapat berisi kredensial sesi. Untuk pemilihan browser dan lokasi state, lihat [panduan konfigurasi](docs/configuration.md).

## Cakupan dan akses

- `pdf_read` menerima URL HTTPS dari `repository.mercubuana.ac.id` dan `digilib.mercubuana.ac.id` dengan unduhan maksimal 20 MiB. Halaman tanpa teks yang dapat diekstrak ditandai lewat `textAvailable: false`. Verifikasi kutipan terhadap halaman asli, terutama untuk tabel, kolom, dan rumus.
- `repository_item` melaporkan label akses yang terlihat pada setiap file. Nilai `restricted: null` berarti akses masih perlu diperiksa. `auth_status` memeriksa sesi Portal lokal. Akses PDF mengikuti izin pada repository.
- Pencarian repository mengikuti halaman sumber yang biasanya berisi 20 record. `limit` membatasi hasil lokal. Pada OAI-PMH, gunakan `resumptionToken` untuk melanjutkan setelah satu batch sumber.
- Aturan penulisan mencakup abstrak dan BAB I. Pedoman institusional, evaluasi semantik, dan persetujuan draf ditentukan pengguna atau pembimbing.
- Struktur HTML dan ketersediaan layanan kampus dapat berubah. MCP melaporkan respons bermasalah atau struktur utama yang gagal dikenali.

## Pengembangan

```bash
npm ci
npm run check
npm run test:coverage
npm run test:pack
npm run test:live
```

`check` mencakup lint, format, dan tes offline. `test:pack` memasang paket hasil build di luar checkout dan memeriksa tool melalui stdio. `test:live` menguji layanan kampus secara terpisah. GitHub Actions menjalankan pemeriksaan pada Node.js 22 dan 24 di Linux, macOS, dan Windows.

```text
bin/                       CLI dan entry point server
src/                       Riset, HTTP, parsing, dan autentikasi
src/writing/                Aturan, template, dan validasi naskah
src/writing/document/       Profil dan validasi tata letak DOCX
test/                      Unit, integrasi MCP, instalasi, dan layanan live
docs/                      Instalasi, konfigurasi, dan referensi tool
examples/                  Konfigurasi klien MCP
```

[Strategi pengujian](docs/testing.md) · [Kontribusi](CONTRIBUTING.md) · [Keamanan](SECURITY.md) · [Lisensi ISC](LICENSE)
