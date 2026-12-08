# Constraint DOCX

Gunakan `writing_document_constraints` sebelum mengekspor dokumen. Tool ini menyediakan 116 pengaturan dalam 11 kelompok dan menerima profil dari pengguna. Nilai di bawah adalah contoh. Isi profil berdasarkan pedoman penulisan atau hasil konfirmasi untuk dokumen Anda.

| Kelompok                    | ID                       | Cakupan                                                                                                             |
| --------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Page Setup                  | `pageSetup`              | Ukuran, dimensi, orientasi, margin, kolom, dan pemisah bagian                                                       |
| Typography                  | `typography`             | Font, warna, penekanan, kapitalisasi, skala, spasi karakter, superskrip, subskrip, dan bahasa pemeriksaan           |
| Paragraph Formatting        | `paragraphFormatting`    | Perataan, spasi, inden, tab, aliran paragraf, dan pemenggalan kata                                                  |
| Heading & Structure         | `headingStructure`       | Gaya heading, hierarki, penomoran, pemisah bab, dan paragraf pengantar                                              |
| Abstract Formatting         | `abstractFormatting`     | Gaya, jumlah kata dan paragraf, kata kunci, bahasa, dan halaman abstrak                                             |
| Header, Footer & Pagination | `headerFooterPagination` | Posisi, jarak, angka Romawi/Arab, variasi halaman, restart, dan field nomor halaman                                 |
| Table Formatting            | `tableFormatting`        | Lebar, perataan, border, sel, caption, atribusi, dan aliran tabel                                                   |
| Figure Formatting           | `figureFormatting`       | Perataan, rasio, DPI efektif, lebar maksimum, pembungkusan, caption, atribusi, dan teks alternatif                  |
| Citation & References       | `citationReferences`     | Gaya, font, inden gantung, urutan, DOI/URL, kecocokan, dan kelengkapan rujukan                                      |
| Automatic Document Elements | `automaticElements`      | Daftar isi, daftar ilustrasi, caption, referensi silang, pembaruan field, dan tautan                                |
| Document Quality Assurance  | `qualityAssurance`       | Konsistensi, galat tata letak, objek yang hilang, revisi, komentar, metadata, integritas, dan hasil inspeksi render |

## Menyiapkan profil

Panggil `writing_document_constraints({})` untuk melihat semua kelompok. Setiap kelompok memuat `items` dengan nama field, tipe nilai, dan satuan atau pilihan jika tersedia. Pilih `category` untuk mendapatkan JSON Schema lengkap dari kelompok tersebut dalam `profileSchema` dan `observedSchema`. Kirim `profile` untuk memeriksa tipe dan mengembalikan konfigurasi yang dapat digunakan klien. Tanpa profil, tool mengembalikan katalog dengan `configuredCount: 0`.

- `profile.document` memuat constraint yang diperiksa pada lingkup dokumen.
- `profile.sections` memuat constraint yang diperiksa pada bagian bernama, misalnya `frontMatter`, `abstract_en`, atau `chapter_1`. Gunakan ID yang sama ketika melaporkan pengamatan. Kedua lingkup dievaluasi secara independen.
- Field numerik menerima nilai tepat atau rentang inklusif `{ "min": 0, "max": 1 }`. Isi salah satu atau kedua batas. Field seperti panjang memakai milimeter, font dan spasi paragraf memakai poin, sedangkan dimensi gambar dapat memakai DPI untuk resolusi efektif.
- Untuk pengamatan DOCX, konversi nilai ukuran dalam _twip_ ke milimeter dengan mengalikan `25.4 / 1440`. Gunakan rentang sempit bila butuh toleransi pembulatan. Sebagian pengaturan Word, termasuk margin dan penomoran, dapat berbeda per bagian. [Properti bagian WordprocessingML](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.wordprocessing.sectionproperties)
- Objek seperti gaya heading atau perataan sel menerima properti yang ingin diperiksa. Untuk array seperti pemisah bagian dan tab stop, nilai serta urutan harus sama.

Contoh input `writing_document_constraints`:

```json
{
  "profile": {
    "document": {
      "pageSetup": { "paperSize": "A4", "leftMargin": { "min": 29.95, "max": 30.05 } },
      "typography": {
        "fontFamily": "Times New Roman",
        "fontSize": 12,
        "proofingLanguage": "id-ID"
      },
      "qualityAssurance": { "docxIntegrity": true, "renderedPageInspection": true }
    },
    "sections": {
      "frontMatter": {
        "headerFooterPagination": { "romanPageNumbers": true, "pageNumberRestart": 1 }
      },
      "chapter_1": {
        "headerFooterPagination": { "arabicPageNumbers": true, "pageNumberRestart": 1 },
        "headingStructure": {
          "heading1": { "bold": true, "outlineLevel": 1 },
          "bridgingParagraph": true
        }
      }
    }
  }
}
```

## Memeriksa dokumen hasil ekspor

Gunakan `writing_workflow` dengan `outputFormat: "docx"` untuk mendapatkan langkah pengisian profil sebelum penulisan dan pemeriksaan DOCX setelah ekspor. Tetap periksa isi Markdown melalui `writing_validate`.

Setelah membuat DOCX, ambil pengaturan dari file yang dihasilkan dan lengkapi pemeriksaan visual melalui Word atau perender yang kompatibel. Kirim profil yang sama ke `writing_validate_document` bersama `observed`. Bentuk `observed.document` dan `observed.sections` mengikuti profil. Isi nilai yang terukur pada `observed`, misalnya `leftMargin: 30.01`. Hilangkan field yang belum dapat diperiksa. Gunakan pengamatan per bagian jika hasil format berbeda antarbagian.

| Jenis pengamatan                                                                 | Cara memperoleh nilai                                                                                                                                                               |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ukuran halaman, margin, font, dan style                                          | Baca DOCX dan selesaikan pewarisan pengaturan bagian, style, serta format langsung.                                                                                                 |
| Jumlah kata, kecocokan sitasi, referensi, caption, dan teks alternatif           | Periksa isi dokumen dan bandingkan dengan profil.                                                                                                                                   |
| Nomor halaman yang tampil, halaman kosong, isi di luar margin, dan posisi visual | Render DOCX dan tinjau halaman yang relevan.                                                                                                                                        |
| Integritas DOCX, revisi terlacak, komentar, dan metadata                         | Periksa kemasan serta bagian WordprocessingML. [Struktur dokumen WordprocessingML](https://learn.microsoft.com/en-us/office/open-xml/word/structure-of-a-wordprocessingml-document) |

Setiap temuan memuat `category`, `key`, `sectionId` bila berlaku, `expected`, `actual` bila tersedia, dan `status`. `summary` menghitung hasil per field yang terkonfigurasi.

| Status dokumen   | Arti                                                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `pass`           | Semua nilai yang dikonfigurasi cocok dengan pengamatan yang dilaporkan.                                                               |
| `fail`           | Setidaknya satu pengamatan berbeda dari profil.                                                                                       |
| `incomplete`     | Sebagian pengamatan wajib masih kosong dan tidak ada kegagalan yang diketahui. Temuan yang belum diperiksa berstatus `not_evaluated`. |
| `not_configured` | Profil kosong.                                                                                                                        |

Klien mengekspor DOCX dan menyediakan hasil pengamatan. MCP mengevaluasi nilai tersebut dan mengembalikan `assessment: "observed_values"`. Untuk koreksi, perbarui file DOCX, amati kembali bagian yang berubah, lalu ulangi validasi. Berikan file Word kepada pengguna sebagai lampiran atau tautan yang bisa dibuka.
