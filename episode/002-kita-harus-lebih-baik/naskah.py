"""Naskah film: dialog, pelaku, dan emosi. Satu-satunya sumber teks dialog dan subtitle."""

FPS = 30
DURASI = 90.0
FRAME = int(FPS * DURASI)

B, P = "boby", "pandu"

# (scene, pelaku, teks, kecepatan bicara >1 = lebih lambat, jeda sebelum baris dalam detik relatif)
DIALOG = [
    (1, B, "Eh, Pandu! Lama banget nggak ketemu. Gimana kabarmu?", 0.96, 0.0),
    (1, P, "Baik, By. Eh, nggak kerasa ya, sekarang udah 2027.", 1.0, 1.0),
    (2, B, "Ngomong-ngomong, apa pencapaian paling berkesanmu di 2026?", 0.97, 2.0),
    (2, P, "Aku akhirnya bisa bantu orang tua dari hasil kerja sendiri. Walaupun sedikit, tapi itu bikin aku bangga.", 1.0, 1.1),
    (3, B, "Kalau aku... sebenarnya 2026 nggak sepenuhnya indah.", 1.06, 1.5),
    (3, P, "Kenapa?", 1.05, 0.9),
    (3, B, "Banyak rencana yang gagal. Bahkan ada saatnya aku ngerasa tertinggal dari orang lain.", 1.05, 1.1),
    (4, P, "By, kita nggak harus selalu menang di setiap perjalanan. Kadang bertahan aja udah jadi pencapaian.", 1.02, 1.5),
    (4, B, "Bener juga ya. Setidaknya aku masih punya kesempatan buat mencoba lagi.", 1.0, 1.1),
    (5, B, "Terus, apa target terbesarmu di 2027?", 0.97, 1.3),
    (5, P, "Aku pengen punya usaha sendiri, lebih mandiri, dan bisa bahagiain orang tua.", 1.0, 0.9),
    (6, P, "Kalau kamu sendiri?", 1.0, 1.0),
    (6, B, "Aku pengen bangun sesuatu dari nol. Punya penghasilan sendiri, mengembangkan kemampuan, dan membuktikan kalau aku juga bisa sukses.", 0.97, 0.9),
    (7, B, "Tapi kamu nggak takut gagal lagi?", 1.02, 1.4),
    (7, P, "Takut, pasti. Tapi aku lebih takut kalau sepuluh tahun lagi ternyata aku nggak pernah mencoba.", 1.02, 1.1),
    (8, B, "Kalau salah satu dari kita berhasil duluan, jangan lupa sama yang satunya.", 0.97, 1.9),
    (8, P, "Tenang. Kita sukses bareng-bareng, atau setidaknya saling bantu sampai berhasil.", 1.0, 0.8),
    (9, B, "Semoga 2027 jadi tahun yang lebih baik.", 1.0, 1.6),
    (9, P, "Amin. Bukan cuma banyak mimpi, tapi tahun ini kita harus mulai mewujudkannya.", 1.0, 0.9),
]

AWAL_DIALOG = 2.9    # detik; sebelumnya: establishing shot dan judul
AKHIR_DIALOG = 84.4  # detik; sesudahnya: teks penutup

TEKS_JUDUL = ("2027", "KITA HARUS LEBIH BAIK")
TEKS_PENUTUP = ("Jangan takut memulai.", "Masa depan dimulai dari langkah hari ini.")
