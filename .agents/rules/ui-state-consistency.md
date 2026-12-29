# Aturan Konsistensi State & Pembaruan Data UI

Untuk mencegah kedipan tampilan (*flicker*), data usang setelah *refresh*, maupun jeda pembaruan status saat pengguna menekan tombol aksi, seluruh halaman dan modal **wajib** mengikuti kaidah berikut:

1. **Selalu Gunakan `cache: 'no-store'` untuk Data Dinamis**:
   - Setiap `fetch` ke endpoint pengajuan, detail, riwayat, atau status persetujuan (baik di Portal Mahasiswa maupun Dashboard Staff/Prodi/Akademik) harus menyertakan `{ cache: 'no-store' }` agar *refresh* halaman selalu menampilkan kondisi terbaru dari database.

2. **Dilarang Merender Form Aksi Kondisional dari Data Parsial**:
   - Modal detail yang memuat data terbaru secara asinkron tidak boleh merender blok aksi kondisional (seperti form **Tanda Tangan / Ajukan Kembali**) sebelum pemuatan detail selesai (`!loadingDetail`).
   - Endpoint daftar (`GET` list) yang digunakan sebagai `initialItem` modal harus menyertakan field penentu status secara utuh (misalnya `riwayat` lengkap, bukan `take: 1`), sehingga tampilan awal tidak pernah berubah tiba-tiba setelah detail termuat.

3. **Pembaruan State Langsung Setelah Aksi Mutasi (Zero-Delay)**:
   - Setelah aksi **Setujui**, **Tolak**, **Batalkan**, **Arsipkan**, atau **Kirim Ulang** berhasil (`res.ok`), perbarui state item aktif (`selectedItem`) dan daftar tabel (`items`) langsung dari respons API (`json.data`) sebelum/sambil menjalankan penyegaran latar belakang (`fetchData()`), sehingga perubahan status langsung terlihat tanpa jeda.

