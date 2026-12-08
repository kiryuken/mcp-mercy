# Kontribusi

## Menyiapkan lingkungan

Gunakan Node.js yang memenuhi `engines` di `package.json`. Versi pengembangan disediakan di `.nvmrc`.

```bash
nvm use
npm ci
npm run check
```

`nvm` bersifat opsional. Node.js dapat dipasang dengan pengelola versi lain.

## Pembagian modul

| Lokasi                                      | Tanggung jawab                                                   |
| ------------------------------------------- | ---------------------------------------------------------------- |
| `bin/mcp-mercy.mjs`                         | Menghubungkan server ke transport stdio                          |
| `bin/mercy.mjs`                             | Entry point perintah `mercy`                                     |
| `bin/login.mjs`                             | Menjaga kompatibilitas `npm run login`                           |
| `src/cli.mjs`                               | Menangani serve, login, status, dan konfigurasi harness          |
| `src/login.mjs`                             | Menjalankan login browser manual dan fallback tautan             |
| `src/browser.mjs`                           | Mendeteksi browser dan membuka URL sesuai sistem operasi         |
| `src/harness.mjs`                           | Menghasilkan konfigurasi OpenCode, Claude Code, dan Codex        |
| `src/pdf.mjs`, `src/pdf-worker.mjs`         | Memvalidasi unduhan PDF publik dan mengekstrak teks dalam worker |
| `scripts/install.sh`, `scripts/install.ps1` | Installer POSIX dan Windows                                      |
| `src/server.mjs`                            | Mendaftarkan tool dan membentuk respons MCP                      |
| `src/schemas.mjs`                           | Memvalidasi parameter dan kombinasi argumen OAI                  |
| `src/catalog.mjs`                           | Membaca form, hasil pencarian, dan detail katalog                |
| `src/repository.mjs`                        | Membaca metadata dan label dokumen EPrints                       |
| `src/oai.mjs`                               | Membaca XML OAI-PMH dan token batch                              |
| `src/http.mjs`                              | Menangani HTTP, timeout, dan batas ukuran respons                |
| `src/auth.mjs`                              | Memeriksa dan menyimpan state Portal lokal                       |
| `src/config.mjs`                            | Menyediakan endpoint dan konfigurasi sesi                        |
| `src/html.mjs`                              | Menormalkan teks dan tautan hasil parser                         |

## Perubahan kode

Gunakan ES modules dan gaya format Prettier yang disediakan proyek. Saat memperbaiki parser, tambahkan fixture sintetis yang mewakili struktur sumber serta assertion untuk perilaku yang berubah. Jangan memasukkan respons berisi data sesi, cookie, akun pribadi, atau materi akses terbatas.

Semua output stdout server harus berupa pesan MCP. Gunakan stderr jika perlu melaporkan kegagalan startup. Panggilan tool harus mengembalikan `isError: true` untuk kegagalan yang dapat ditindaklanjuti oleh klien.

Jalankan pemeriksaan sebelum mengirim perubahan:

```bash
npm run format
npm run check
npm run test:coverage
npm audit --audit-level=moderate
npm run test:pack
npm pack --dry-run
```

Jalankan `npm run test:live` jika mengubah struktur permintaan atau asumsi terhadap sumber kampus. Uji live tidak menggunakan akun dan mengambil satu PDF publik untuk menguji pembacaan teks. Login browser interaktif perlu diperiksa manual bila alurnya berubah. Fixture PDF offline harus sintetis dan tidak memuat dokumen pengguna.

Override `minimatch` mengharuskan minimal 11.0.8 pada rantai tooling ESLint. [Advisori minimatch](https://github.com/advisories/GHSA-hqmv-qgp3-jx75). Evaluasi kembali override setelah upstream memakai versi yang sudah ditambal.

## Pull request

Jelaskan masalah, perubahan perilaku, dan hasil verifikasi. Perbarui dokumentasi ketika nama parameter, respons, persyaratan runtime, atau konfigurasi berubah. Catat perubahan pengguna di bagian `Unreleased` pada changelog.

## Rilis npm

Setelah maintainer menyetujui pull request dan versi, siapkan tarball dari commit rilis melalui `npm pack`. Cocokkan isinya dengan hasil pengujian paket, lalu terbitkan tarball tersebut dengan akun maintainer npm. Catat versi dan tanggal rilis di changelog dan buat tag GitHub pada commit rilis.

```bash
npm pack
npm publish ./mcp-mercy-1.2.0.tgz
npm view mcp-mercy@latest version
npm install --global mcp-mercy@latest
mercy --version
```

Sesuaikan nama tarball dengan versi di `package.json`. Verifikasi `mercy serve` menampilkan enam tool penulisan dari instalasi registry melalui klien MCP. [Persyaratan autentikasi publikasi npm](https://docs.npmjs.com/requiring-2fa-for-package-publishing-and-settings-modification/)

## Push pertama ke GitHub

Untuk folder proyek yang belum memiliki riwayat Git, jalankan dari root proyek setelah menyiapkan repositori kosong `kiryuken/mcp-mercy`.

```bash
git init -b main
git add .
git status --short
git commit -m "Prepare mcp-mercy for release"
git remote add origin https://github.com/kiryuken/mcp-mercy.git
git push -u origin main
```

Periksa daftar file sebelum commit. `node_modules`, file sesi, konfigurasi lokal, dan `.env` sudah dikecualikan melalui `.gitignore`. Nama direktori checkout boleh berbeda dari nama repositori; identitas paket dan server tetap `mcp-mercy`.
