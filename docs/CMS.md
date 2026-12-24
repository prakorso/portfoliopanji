# Mengelola isi portofolio

Semua tulisan dan gambar di situs ini diubah lewat **/admin**. Cukup kata sandi
— tidak perlu akun GitHub, tidak perlu menyentuh kode.

<https://portfoliopanji.netlify.app/admin>

---

## Cara pakai

1. Buka `/admin`, masukkan kata sandi.
2. Pilih halaman atau project di daftar sebelah kiri.
3. Ubah isinya. Tombol **Simpan** baru menyala kalau memang ada yang berubah.
4. Klik **Simpan**. Dalam waktu sekitar satu menit situs sudah ikut berubah.

Yang bisa diubah: Homepage, About, Experience, Skills, Contact, nama situs &
footer, serta tiap project lengkap dengan bab studi kasus, metrik, media dan
tautannya. Gambar diunggah langsung dari komputer lewat tombol di field-nya.

### Pratinjau di sebelah kanan

Panel kanan menampilkan **situs yang sesungguhnya**, bukan tiruannya — komponen
dan CSS yang sama persis dengan yang dilihat pengunjung. Isinya disuapi draf
yang sedang kamu ketik, jadi perubahan terlihat sebelum disimpan, dan tidak
ada yang bisa "melenceng" antara pratinjau dan hasil akhir.

Klik sebuah isian, dan panel itu menggulir ke elemen yang dikendalikan isian
tersebut lalu menyorotnya. Jadi tidak perlu lagi menebak-nebak isian ini yang
mana di halaman.

Tiga tombol di pojok kanan atas panel mengganti lebarnya: layar penuh, tablet,
atau HP — untuk memeriksa tampilan di layar kecil tanpa membuka perangkat lain.
Untuk project, ada pilihan tambahan: melihat **halaman studi kasusnya** atau
**kartunya di beranda**, karena isi project muncul di dua tempat.

Kalau sebuah isian tidak ketemu di halaman yang sedang dipratinjau, akan muncul
keterangan kecil — biasanya karena isinya masih kosong, atau memang hanya
dipakai di halaman lain.

Tombol **Sembunyikan pratinjau** memberi form seluruh lebar layar kalau sedang
tidak diperlukan.

### Daftar yang bisa ditambah dan diurutkan

Milestone karier, bab studi kasus, metrik, media — semuanya daftar. Tiap baris
punya tombol `↑` `↓` untuk mengurutkan dan `✕` untuk menghapus, dan tombol
**+ Tambah** di bawahnya. Baris bisa diciutkan supaya daftar panjang tetap
terbaca.

### Project baru

Isi kolom **Project baru** di bawah daftar, lalu **Buat**. Project baru sengaja
dibuat dengan *Featured* mati, jadi belum muncul di homepage sampai isinya siap
dan saklar itu dinyalakan.

---

## Kenapa menyimpan tidak lagi menunggu deploy

Dulu tiap perubahan kecil memicu build ulang Netlify. Sekarang tidak, karena
tiga hal bekerja bersama:

| Bagian | Tugasnya |
| --- | --- |
| `netlify/functions/content.mjs` → `/api/content` | Membaca berkas konten langsung dari repo dan menyajikannya sebagai satu JSON. |
| `src/lib/liveContent.js` | Dipanggil situs saat dibuka; kalau isinya beda dengan yang ikut terbangun, isi baru yang dipakai. |
| `scripts/skip-content-build.mjs` | Dipasang sebagai `ignore` di `netlify.toml`; commit yang hanya menyentuh konten tidak memicu build. |

Kalau `/api/content` sedang bermasalah, situs tetap tampil memakai konten yang
ikut terbangun di dalam bundle — jadi tidak pernah kosong.

Menambah atau menghapus project tetap memicu satu build, karena daftar berkas
yang ikut terbangun berubah. Mengubah isi project tidak.

---

## Yang disimpan di mana

Isi situs tetap berupa berkas YAML di dalam repo:

```
content/
  homepage.yml  about.yml  experience.yml  skills.yml  contact.yml  general.yml
  projects/
    rumah-123.yml  axioo-pongo.yml  perkasa-motors.yml
public/uploads/            gambar yang diunggah
```

Tiap kali menyimpan, server membuat satu commit atas nama pemilik situs. Jadi
riwayat perubahan tetap lengkap dan bisa dikembalikan kapan saja lewat git,
tanpa pemiliknya perlu berurusan dengan GitHub.

Field yang ada diambil dari `src/admin/fields.yml`. Menambah field di situ
langsung memunculkan isiannya di `/admin` — tidak ada tempat kedua yang perlu
diubah.

---

## Pengaturan yang perlu ada di Netlify

Dua nilai, keduanya di **Site configuration → Environment variables**, dan
sebaiknya ditandai *secret*:

| Nama | Isi |
| --- | --- |
| `ADMIN_PASSWORD` | Kata sandi untuk masuk ke `/admin`. Pilih sendiri. |
| `GITHUB_TOKEN` | Token GitHub dengan izin tulis ke repo ini, supaya server bisa menyimpan. |

Tanpa yang pertama, `/admin` menolak login dan mengatakan apa yang kurang.
Tanpa `GITHUB_TOKEN`, login tetap bisa tapi menyimpan akan ditolak dengan
pesan yang jelas.

> **Setelah menambah atau mengganti salah satu nilai di atas, picu deploy ulang
> sekali** — di Netlify: **Deploys → Trigger deploy → Deploy site**. Nilai yang
> ditandai *secret* baru sampai ke function pada deploy berikutnya, bukan
> seketika. Selama belum di-deploy ulang, `/admin` masih mengira kata sandinya
> belum diisi.

Kunci yang menandatangani sesi tidak disimpan di mana-mana: ia diturunkan dari
kata sandi itu sendiri memakai scrypt. Jadi hanya ada satu rahasia yang perlu
dijaga, dan mengganti kata sandi otomatis memutus semua sesi yang masih
terbuka. (Kalau suatu saat ingin kunci yang terpisah, isi
`ADMIN_SESSION_SECRET` dan nilai itu yang dipakai.)

`GITHUB_TOKEN` sebaiknya *fine-grained personal access token* yang dibatasi ke
repo `prakorso/portfoliopanji` saja, dengan izin **Contents: Read and write**.

---

## Kalau ada yang tidak beres

| Gejala | Artinya |
| --- | --- |
| "Situs ini belum punya kata sandi admin" | `ADMIN_PASSWORD` belum diisi — atau sudah diisi tapi situsnya belum di-deploy ulang sejak itu. |
| "Situs ini belum punya GITHUB_TOKEN" | Token belum diisi, jadi server belum bisa menulis ke repo. |
| "Berkas itu berubah saat Anda menyunting" | Ada perubahan lain yang masuk duluan. Muat ulang halaman, lalu ulangi suntingan. |
| Sudah disimpan tapi situs belum berubah | Tunggu sekitar satu menit, lalu muat ulang. Jawaban `/api/content` disimpan 60 detik di tepi jaringan supaya situs tetap ringan. Kalau lebih dari itu dan masih belum berubah, periksa `GITHUB_TOKEN` — tanpa token, situs membaca lewat CDN GitHub yang cache-nya 5 menit. |
