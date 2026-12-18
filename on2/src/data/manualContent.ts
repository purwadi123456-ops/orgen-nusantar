export type ManualFigureKey =
  | 'overview'
  | 'lcd_arranger'
  | 'midi_karaoke'
  | 'eq_dsp'
  | 'keyboard_live';

export type ManualDiagramKey =
  | 'workstation_layout'
  | 'top_bar'
  | 'lcd_screen'
  | 'choir_rack'
  | 'pc_shortcuts';

export interface ManualFeatureItem {
  control: string;
  summary: string;
  detail: string;
}

export interface ManualTipBlock {
  title: string;
  body: string;
}

export interface ManualChapter {
  id: string;
  number: string;
  shortTitle: string;
  title: string;
  lead: string;
  figureKey: ManualFigureKey;
  figureCaption: string;
  diagramKey?: ManualDiagramKey;
  diagramCaption?: string;
  sections: Array<{
    heading: string;
    intro?: string;
    items: ManualFeatureItem[];
  }>;
  tips?: ManualTipBlock[];
}

export const MANUAL_CHAPTERS: ManualChapter[] = [
  {
    id: 'pengenalan',
    number: '01',
    shortTitle: 'Pengenalan Panel',
    title: 'Pengenalan & Tata Letak Panel Workstation',
    lead: 'ORGEN NUSANTARA PWD SX600 adalah workstation keyboard arranger digital karya Purwadi yang menggabungkan instrumen etnik Nusantara (Gamelan Jawa, Kendang Koplo, Angklung & Jaipong Sunda, Keroncong Cak-Cuk) dengan fitur arranger modern, pemutar MIDI bercord live, Master EQ/DSP, Rhythm Pattern Editor, Arpeggiator, dan Harmony Backing Choir otomatis.',
    figureKey: 'overview',
    figureCaption:
      'Gambar 1 — Gambaran umum tata letak workstation keyboard arranger dengan layar LCD tengah, panel kontrol style kiri/kanan, dan papan tuts dua zona.',
    diagramKey: 'workstation_layout',
    diagramCaption:
      'Skema 1 — Peta 8 zona utama pada layar ORGEN NUSANTARA PWD SX600 dari panel atas hingga papan tuts.',
    sections: [
      {
        heading: 'Delapan Zona Utama Antarmuka',
        intro:
          'Kenali pembagian area kerja pada layar agar Anda dapat mengoperasikan semua menu dengan cepat saat tampil live maupun berlatih.',
        items: [
          {
            control: '① Bar Kontrol Atas (Top Bar)',
            summary: 'Pusat indikator audio & tombol utilitas cepat',
            detail:
              'Memuat lampu kedip Tempo Beat LED, Stereo Peak Meter (L/R), tombol rotasi Lanskap, tombol Dock (UNGGAH / YOUTUBE / CHORD), koneksi USB/BT MIDI, EQ/DSP, Rhythm Editor, Arpeggiator, Backing Choir (CHOIR), Rekam Audio (REC), Aktivasi Audio, Panic, Reset Pengaturan, serta tombol Buku Panduan ini.',
          },
          {
            control: '② Panel Kontrol Style (Kiri)',
            summary: 'Kendali iringan, intro, tempo, dan transpose',
            detail:
              'Mengatur ACMP, Sync Start/Stop, tombol Start/Stop iringan, Intro I–III, Tempo +/- dan Tap Tempo, serta Transpose nada naik/turun hingga ±12 seminada.',
          },
          {
            control: '③ Layar LCD Tengah (5 Tab)',
            summary: 'Pusat informasi Style, Voice, Song, Chord MIDI & Latihan',
            detail:
              'Memiliki 5 tab utama: HOME (tampilan performa + live chord MIDI), STYLE (19 style bawaan + custom), VOICE (15 suara instrumen), SONG (Songbook, MIDI, MP3), dan CHORD (mode latihan & tebak chord interaktif).',
          },
          {
            control: '④ Dock Lipat (Unggah · YouTube · Buku Chord)',
            summary: 'Panel bergantian untuk file MIDI/Style, YouTube Karaoke & Buku Chord',
            detail:
              'Muncul di sebelah kanan LCD dengan 3 tab bergantian: UNGGAH (Custom Style, Pemutar MIDI + Mute Instrumen, Lagu MP3/WAV), YOUTUBE (pemutar karaoke), dan BUKU CHORD (lirik & chord sederhana Pop Indonesia & Lagu Jawa utuh dari Intro sampai Ending).',
          },
          {
            control: '⑤ Panel Variasi Main / Fill / End (Kanan)',
            summary: 'Pengatur dinamika aransemen lagu secara live',
            detail:
              'Berisi tombol MAIN A–D untuk pergantian intensitas musik, FILL 1–4, AUTO FILL otomatis, BREAK jeda dramatis, serta ENDING I–III untuk penutupan lagu yang rapi.',
          },
          {
            control: '⑥ Bilah Performa & Mixer Volume',
            summary: 'Mode tuts, efek cepat, Registration Memory & 4 slider',
            detail:
              'Mengatur mode keyboard DUAL/SPLIT, SINGLE/MULTI finger, Sustain, Reverb, Left Voice, Dual R1+R2, Oktaf Melodi, 4 slot Registration Memory (REG 1–4), dan 4 slider volume (Master, Style, Melody, Song/MIDI).',
          },
          {
            control: '⑦ Live Kendang Pads & Strip Voice Cepat',
            summary: '6 pad perkusi spontan dan pemilih voice instan',
            detail:
              'Memainkan ketukan kendang & gong secara langsung (TAK, DUT, DANG, THUNG, KET, GONG) serta berpindah instrumen melodi dengan satu ketukan.',
          },
          {
            control: '⑧ Papan Tuts & Roda Pitch Bend',
            summary: 'Area chord tangan kiri dan melodi tangan kanan',
            detail:
              'Tersedia tampilan 2 tingkat (DUAL) atau 1 baris lebar (SPLIT) lengkap dengan roda Pitch Bend untuk cengkok suling, rebab, saxophone, atau gitar.',
          },
        ],
      },
      {
        heading: 'Langkah Cepat Mulai Bermain (4 Langkah)',
        items: [
          {
            control: 'Langkah 1 — Aktifkan Audio',
            summary: 'Klik tombol AUDIO di pojok kanan atas atau langsung tekan tuts',
            detail:
              'Browser memerlukan sentuhan pertama untuk mengaktifkan mesin suara. Setelah lampu status berubah menjadi AUDIO AKTIF, seluruh instrumen siap berbunyi.',
          },
          {
            control: 'Langkah 2 — Pilih Style & Voice di LCD',
            summary: 'Buka tab STYLE dan VOICE pada layar LCD tengah',
            detail:
              'Pilih salah satu dari 19 style bawaan (misalnya Koplo Jaranan Pro, Campursari Congdut, Keroncong Asli, atau Pop Indonesia) lalu pilih instrumen melodi di tab VOICE.',
          },
          {
            control: 'Langkah 3 — Nyalakan ACMP & Sync Start',
            summary: 'Siapkan iringan otomatis di panel kiri',
            detail:
              'Pastikan ACMP menyala. Tekan SYNC START lalu pencet satu tuts di papan chord kiri (misalnya C) — iringan otomatis langsung mulai mengikuti chord Anda.',
          },
          {
            control: 'Langkah 4 — Mainkan Melodi & Variasi',
            summary: 'Gunakan tangan kanan untuk melodi dan panel kanan untuk variasi',
            detail:
              'Pindah dari MAIN A (verse tenang) ke MAIN C/D (reff ramai), tekan FILL saat pergantian bagian lagu, dan akhiri dengan tombol ENDING I–III.',
          },
        ],
      },
    ],
    tips: [
      {
        title: 'Penggunaan di Ponsel / Tablet',
        body: 'Putar perangkat ke posisi LANSKAP (mendatar) atau klik tombol LANSKAP di bar atas agar tuts chord dan melodi tampil lebih lebar dan nyaman disentuh banyak jari sekaligus.',
      },
    ],
  },
  {
    id: 'topbar',
    number: '02',
    shortTitle: 'Bar Kontrol Atas',
    title: 'Bar Kontrol Atas (Top Bar & Indikator)',
    lead: 'Bar tipis di bagian paling atas workstation memuat pemantau tempo dan level audio secara real-time, sekaligus tombol akses cepat untuk seluruh modul lanjutan.',
    figureKey: 'eq_dsp',
    figureCaption:
      'Gambar 2 — Tampilan panel pengukur level stereo LED dan modul pemrosesan audio studio yang menjadi acuan desain meter & efek PWD SX600.',
    diagramKey: 'top_bar',
    diagramCaption:
      'Skema 2 — Penjelasan urutan indikator dan tombol fungsi pada Bar Kontrol Atas.',
    sections: [
      {
        heading: 'Indikator Pemantau Real-Time',
        items: [
          {
            control: 'Lampu Tempo Beat LED (4 Titik + Angka BPM)',
            summary: 'Menampilkan ketukan bar 1–2–3–4 secara visual',
            detail:
              'Titik pertama menyala merah sebagai ketukan kuat (beat 1 / downbeat), sedangkan titik 2–4 menyala hijau mengikuti tempo aktif. Saat arranger berhenti, LED tetap berkedip lembut sebagai patokan tempo standby.',
          },
          {
            control: 'Stereo Peak Meter (L / R)',
            summary: 'Pengukur kekuatan sinyal stereo kiri & kanan real-time',
            detail:
              'Menampilkan bar hijau (aman), kuning (kencang), dan merah (batas puncak) lengkap dengan garis peak hold. Jika bar merah menyala terus, turunkan slider MASTER agar suara tetap jernih.',
          },
        ],
      },
      {
        heading: 'Tombol Utilitas & Modul Lanjutan',
        items: [
          {
            control: 'LANSKAP',
            summary: 'Mode layar penuh & kunci orientasi mendatar di HP/tablet',
            detail:
              'Meminta browser masuk ke layar penuh dan mengunci tampilan lanskap agar ruang bermain tuts maksimal.',
          },
          {
            control: 'UNGGAH / YOUTUBE / CHORD',
            summary: 'Membuka atau berganti tab di panel Dock samping kanan LCD',
            detail:
              'Tombol UNGGAH membuka panel impor file Style, MIDI, dan MP3/WAV; tombol YOUTUBE membuka pemutar video karaoke; tombol CHORD membuka Buku Chord & Lirik lagu Pop Indonesia dan Lagu Jawa secara bergantian di slot Dock yang sama.',
          },
          {
            control: 'MIDI (USB / OTG / Bluetooth)',
            summary: 'Menghubungkan keyboard fisik ke browser via Web MIDI',
            detail:
              'Colokkan keyboard MIDI eksternal menggunakan kabel USB/OTG lalu klik tombol MIDI. Setelah terhubung, label menampilkan jumlah perangkat aktif dan tuts fisik langsung mengendalikan chord & melodi.',
          },
          {
            control: 'EQ/DSP · RHYTHM · ARP · CHOIR',
            summary: 'Membuka 4 panel pengolah suara, ritme, arpeggio & paduan suara',
            detail:
              'EQ/DSP membuka Master 7-Band Equalizer & Efek Studio; RHYTHM membuka editor pola perkusi 16-step untuk Custom Style; ARP membuka Arpeggiator Melodik; CHOIR membuka generator Harmony Backing Choir (lampu CHOIR ON menyala ungu saat aktif).',
          },
          {
            control: 'REC (Rekam Audio Live)',
            summary: 'Merekam hasil permainan menjadi file audio unduhan',
            detail:
              'Klik REC untuk mulai merekam seluruh suara (Style, Backing Choir, Melodi, Kendang Pads, dan MIDI). Klik STOP REC untuk menghentikan rekaman dan otomatis mengunduh file audio ke perangkat Anda.',
          },
          {
            control: 'AUDIO AKTIF · PANIC · RESET · PANDUAN',
            summary: 'Kontrol mesin audio, hentikan nada macet, reset aman & buku manual',
            detail:
              'PANIC menghentikan seketika semua nada atau iringan yang tertahan. RESET mengembalikan pengaturan pengguna & status mute ke kondisi awal tanpa menghapus Style bawaan maupun Custom Style. PANDUAN membuka buku manual bergambar yang dapat dicetak atau diunduh offline lengkap beserta seluruh gambar ilustrasi & skema diagramnya.',
          },
        ],
      },
    ],
  },
  {
    id: 'lcd',
    number: '03',
    shortTitle: 'Layar LCD (5 Tab)',
    title: 'Layar LCD Tengah & 5 Tab Menu Utama',
    lead: 'Layar LCD biru di tengah dashboard menyajikan seluruh informasi permainan secara ringkas melalui lima tab navigasi: HOME, STYLE, VOICE, SONG, dan CHORD.',
    figureKey: 'lcd_arranger',
    figureCaption:
      'Gambar 3 — Ilustrasi layar LCD arranger dengan informasi style, voice, chord aktif, tempo, dan lampu tombol kendali di sekitarnya.',
    diagramKey: 'lcd_screen',
    diagramCaption:
      'Skema 3 — Anatomi tampilan LCD tab HOME pada mode Arranger normal dan mode Pemutar MIDI dengan Chord Live.',
    sections: [
      {
        heading: 'Penjelasan Lima Tab Layar LCD',
        items: [
          {
            control: 'Tab HOME (Layar Utama)',
            summary: 'Ringkasan Style, Voice R1/R2, Section, Chord & Tempo',
            detail:
              'Kotak kiri menampilkan nama Style aktif, kategori, badge section (MAIN A–D / INTRO / FILL / END), serta nama Voice aktif (otomatis menampilkan R1 + R2 jika Dual Voice aktif, beserta tanda ARP, CHR untuk Backing Choir, LFT, dan slot R1–R4). Kotak kanan menampilkan Chord live, nomor Bar:Beat, Tempo, dan 4 LED beat. Saat file MIDI diputar, kotak kanan otomatis berubah menampilkan MIDI CHORD (XF/TXT/AUTO), waktu berjalan, nama lagu, dan pratinjau NEXT chord berikutnya.',
          },
          {
            control: 'Tab STYLE',
            summary: 'Daftar 19 Style Bawaan & Custom Style unggahan',
            detail:
              'Klik nama style atau gunakan tombol Panah Atas/Bawah + Enter untuk memilih style. Tempo akan otomatis menyesuaikan tempo standar style tersebut. Tombol hapus (×) hanya muncul pada Custom Style buatan/unggahan pengguna—seluruh 19 style bawaan terlindungi dan tidak bisa dihapus.',
          },
          {
            control: 'Tab VOICE',
            summary: 'Daftar 15 instrumen etnik Nusantara & modern',
            detail:
              'Berisi Suling Bambu, Tenor Saxophone, Saron Barung, Bonang Penerus, Siter Kecapi, Rebab Gesek, Angklung Sunda, Gitar Cak, Gitar Cuk, Concert Grand Piano, DX7 Sweet E.Piano, Symphony Strings, Dynamic Brass, Saw Synth Lead Koplo, dan Kendang & Ketipung Solo.',
          },
          {
            control: 'Tab SONG',
            summary: 'Songbook preset, daftar MIDI unggahan, dan lagu MP3/WAV',
            detail:
              'Memuat 14 preset Songbook Nusantara (seperti Ojo Dibandingke, Begadang, Sewu Kutho, Bengawan Solo, Stasiun Balapan, Rungkad, Separuh Aku, Bintang Kehidupan) yang langsung mengatur Style, Voice, Tempo, dan Chord awal dalam satu klik, diikuti daftar file MIDI dan Audio yang sudah Anda unggah.',
          },
          {
            control: 'Tab CHORD (Latihan & Tebak Chord)',
            summary: 'Mode belajar chord interaktif langsung di layar LCD',
            detail:
              'Menyediakan dua mode permainan: (1) Mode MAIN (PLAY) — layar menampilkan target chord (misal Am7 atau G Major) dan menyalakan panduan tuts hijau pada papan tuts chord kiri (bisa dinyalakan/dimatikan lewat tombol GUIDE) untuk Anda pencet langsung; (2) Mode TEBAK (GUESS) — dengarkan bunyi chord yang diputar lalu pilih nama chord yang tepat dari 4 opsi. Dilengkapi 3 tingkat kesulitan (Mudah, Sedang, Mahir), tombol dengar ulang, lewati, serta pencatat skor & rekor streak.',
          },
        ],
      },
    ],
  },
  {
    id: 'style_arranger',
    number: '04',
    shortTitle: 'Style & Variasi',
    title: 'Kontrol Style, Variasi & 19 Style Bawaan Nusantara',
    lead: 'Panel Style di sebelah kiri dan Panel Main/Fill/End di sebelah kanan bekerja layaknya keyboard arranger profesional untuk mengatur jalannya iringan secara mulus tanpa jeda.',
    figureKey: 'lcd_arranger',
    figureCaption:
      'Gambar 4 — Tombol kendali Intro, Variasi A–D, Fill-In, Break, Ending, dan pengatur tempo pada panel arranger.',
    sections: [
      {
        heading: 'Panel Kiri — Kontrol Style, Tempo & Transpose',
        items: [
          {
            control: 'ACMP (Auto Accompaniment)',
            summary: 'Mengaktifkan pengiring bass, gitar, gamelan & pad sesuai chord',
            detail:
              'Jika ACMP menyala, tuts kiri mengendalikan harmoni seluruh instrumen pengiring. Jika ACMP dimatikan, hanya pola drum/kendang saja yang berbunyi.',
          },
          {
            control: 'SYNC START & SYNC STOP',
            summary: 'Mulai atau hentikan iringan secara otomatis dari tuts chord',
            detail:
              'Saat SYNC START aktif, iringan menunggu hingga Anda menekan tuts chord pertama. Saat SYNC STOP aktif, iringan berhenti seketika begitu jari diangkat dari tuts chord (cocok untuk teknik staccato/patah-patah).',
          },
          {
            control: 'START / STOP & INTRO I / II / III',
            summary: 'Menjalankan iringan langsung atau diawali pembukaan',
            detail:
              'INTRO I memberi ketukan bukaan singkat; INTRO II menghadirkan bukaan melodis (gamelan/angklung/arpeggio); INTRO III menyajikan pembukaan rampak penuh sebelum otomatis masuk ke bagian MAIN.',
          },
          {
            control: 'TEMPO (- / +) & TAP TEMPO',
            summary: 'Mengubah kecepatan iringan (50–240 BPM)',
            detail:
              'Gunakan tombol - dan + untuk mengatur BPM secara presisi, atau ketuk tombol TAP beberapa kali mengikuti ketukan lagu untuk menentukan tempo secara instan.',
          },
          {
            control: 'TRANSPOSE (- / +)',
            summary: 'Menaikkan atau menurunkan nada dasar (±12 seminada)',
            detail:
              'Sangat berguna untuk menyesuaikan tinggi rendah nada penyanyi tanpa mengubah posisi jari. Transpose bekerja serentak pada melodi, iringan style, suara MIDI, serta tampilan nama chord MIDI di layar LCD.',
          },
        ],
      },
      {
        heading: 'Panel Kanan — Main A–D, Fill-In, Break & Ending',
        items: [
          {
            control: 'MAIN A · B · C · D',
            summary: '4 tingkat keramaian aransemen pada setiap style',
            detail:
              'MAIN A paling tenang (cocok untuk bait/verse), MAIN B lebih terisi, MAIN C penuh semangat (cocok untuk reff), dan MAIN D klimaks rampak penuh. Jika AUTO FILL menyala, perpindahan variasi otomatis disisipi fill-in halus.',
          },
          {
            control: 'FILL 1 · 2 · 3 · 4 & AUTO FILL',
            summary: 'Isian transisi perkusi & kendang di akhir bar',
            detail:
              'Menambahkan variasi ketipung, ciblon, jaipong, atau drum roll menjelang pergantian birama. Tekan tombol Tab di keyboard komputer sebagai pintasan cepat Fill-In.',
          },
          {
            control: 'BREAK & ENDING I / II / III',
            summary: 'Jeda dramatis dan 3 pilihan penutupan lagu',
            detail:
              'BREAK mengheningkan iringan sejenak lalu masuk kembali dengan hentakan di ketukan terakhir bar. ENDING I–III menutup lagu dengan pola kadens khas tiap genre lalu menghentikan arranger otomatis.',
          },
        ],
      },
      {
        heading: 'Daftar Lengkap 19 Style Bawaan (Terlindungi)',
        intro:
          'Seluruh 19 style bawaan disusun selaras secara harmonis (mengikuti chord Mayor, Minor, 7th, Min7, Maj7, Sus4, Dim, dan Aug) dan tidak dapat terhapus saat reset.',
        items: [
          {
            control: 'Campursari (5 Style)',
            summary: 'Sragenan · Langgam Jawa Pelog · Koplo Ambyar · Congdut · Tayub Gending',
            detail:
              'Memadukan Kendang Ciblon, Saron Barung, Bonang Penerus, Siter Kecapi, Rebab Gesek, Kenong, Gong Ageng (diselaraskan dengan nada dasar), hingga perpaduan Cak-Cuk pada Campursari Congdut.',
          },
          {
            control: 'Keroncong (3 Style)',
            summary: 'Keroncong Asli Cak-Cuk · Keroncong Stambul Klasik · Keroncong Modern Bossa',
            detail:
              'Menampilkan petikan Cello Pizzicato khas keroncong, sahut-sahutan Cuk (ketukan) dan Cak (off-beat), Contrabass walking, Suling/Rebab liris, hingga sentuhan Bossa & E.Piano pada Keroncong Modern.',
          },
          {
            control: 'Dangdut & Dangdut Koplo (6 Style)',
            summary: 'Koplo Jaranan Pro · Dangdut Klasik Soneta · Koplo Pantura · Koplo Kendang Kempul · Dangdut Remix Organ · Dangdut Melayu Slow',
            detail:
              'Mencakup ketukan ikonik TAK-DUT-DANG ketipung koplo, kendang klasik Soneta, kendang kempul Banyuwangi, hentakan 4-on-the-floor Dangdut Remix organ tunggal, serta Orkes Melayu slow yang mendayu.',
          },
          {
            control: 'Pop Indonesia & Sunda Tradisi (5 Style)',
            summary: 'Pop Ballad · Pop Upbeat · Pop Akustik · Pop Slow Rock 90an · Angklung & Jaipong Sunda',
            detail:
              'Kit drum studio bersih tanpa kendang untuk seluruh genre Pop Indonesia, ditambah ensembel bambu Angklung Kurulung, Calung, Bass Arumba, Goong Sunda, dan Kendang Jaipong.',
          },
        ],
      },
    ],
  },
  {
    id: 'midi_youtube',
    number: '05',
    shortTitle: 'MIDI, Chord & YouTube',
    title: 'Pemutar MIDI, Mute Instrumen, YouTube & Buku Chord Pop/Jawa',
    lead: 'Dock lipat di sisi kanan LCD kini memiliki 3 tab bergantian: UNGGAH (Style/MIDI/MP3 lengkap dengan mute instrumen seperti Kendang/Drum), YOUTUBE Karaoke, dan BUKU CHORD berisi lirik & chord sederhana lagu Pop Indonesia dan Lagu Jawa utuh dari Intro sampai Ending.',
    figureKey: 'midi_karaoke',
    figureCaption:
      'Gambar 5 — Integrasi pemutaran lagu MIDI, pembacaan progresi chord secara real-time, mute instrumen, dan Buku Chord lirik utuh.',
    sections: [
      {
        heading: 'Pemutar MIDI, Tampilan Chord Live & Mute Instrumen',
        items: [
          {
            control: 'Unggah File MIDI (.MID / .MIDI / .KAR / .RMI)',
            summary: 'Masuk mode siaga (standby) — tidak langsung berbunyi saat diunggah',
            detail:
              'Setelah file MIDI dipilih, mesin langsung membaca seluruh track instrumen, tempo, dan data chord, lalu menunggu Anda menekan tombol Play agar tidak mengejutkan saat tampil di panggung.',
          },
          {
            control: 'Deteksi Chord Bawaan MIDI (XF · TXT · AUTO)',
            summary: 'Menampilkan chord aktif & pratinjau NEXT langsung di LCD HOME',
            detail:
              'Workstation otomatis membaca data chord bawaan Yamaha XF (meta-event standar file organ tunggal), simbol teks/marker chord (TXT), atau menganalisis harmoni bass & iringan secara otomatis (AUTO) bila file MIDI tidak memiliki tag chord. Tampilan chord otomatis bergeser saat Transpose diubah!',
          },
          {
            control: 'Kontrol Pemutar MIDI, Minus-One & Mute Per-Instrumen (DRM/BAS/CHD/PAD/LED)',
            summary: 'Matikan Kendang/Drum, Bass, Chord, Strings, atau Lead MIDI secara instan',
            detail:
              'Selain tombol Minus-One (🎤-1) untuk membisukan melodi utama, tersedia baris tombol MUTE langsung di kotak pemutar MIDI (🥁DRM, 🎸BAS, 🎹CHD, 🎻PAD, 🎺LED) dan di menu 🎚 MIX. Sangat berguna bila Anda ingin mematikan suara kendang/drum MIDI agar bisa menabuh kendang sendiri (atau live dengan pemain kendang asli).',
          },
        ],
      },
      {
        heading: 'Tab BUKU CHORD (Lagu Pop Indonesia & Lagu Jawa Utuh Intro–Ending)',
        items: [
          {
            control: 'Posisi Bergantian di Dock & Mode Baca Layar Penuh (⛶)',
            summary: 'Bergantian langsung dengan Tab UNGGAH dan YOUTUBE di sisi kanan LCD',
            detail:
              'Klik tab 📖 BUKU CHORD di Dock atau tombol 📖 CHORD di Bar Atas untuk membuka buku lagu. Klik ikon ⛶ untuk memperbesar Buku Chord menjadi jendela baca mengambang yang bisa digeser, lengkap dengan pengatur ukuran huruf (A− / A+) agar nyaman dibaca saat bermain.',
          },
          {
            control: 'Koleksi Lagu Jawa & Pop Indonesia Sederhana (Intro sampai Ending)',
            summary: 'Filter SEMUA · POP · JAWA dengan susunan bagian lengkap',
            detail:
              'Memuat lagu Jawa tradisional & campursari (Gambang Suling, Suwe Ora Jamu, Prau Layar, Gundul-Gundul Pacul, Padhang Bulan, Lir-Ilir, Kangen Kuto Solo) serta lagu Pop Indonesia & Koplo berchord sederhana. Setiap lagu ditampilkan utuh dan berwarna sesuai bagian: INTRO, BAIT 1, PRE-REFF, REFF, INTERLUDE, BAIT 2, REFF, hingga ENDING.',
          },
          {
            control: 'Tombol ▶ STYLE, Klik Chord Langsung, Transpose Otomatis & Auto Gulir',
            summary: 'Satu klik atur Style/Tempo lagu & klik badge chord untuk pindah iringan',
            detail:
              'Klik ▶ STYLE untuk otomatis memuat Style, Voice, Tempo, dan nada dasar yang cocok dengan lagu terpilih. Seluruh simbol chord otomatis ikut bergeser saat Transpose diubah, dan mengklik badge chord kuning di atas lirik langsung memindahkan chord iringan & Backing Choir. Gunakan tombol ↕ GULIR (kecepatan 1x–3x) untuk menggulir lirik otomatis dari Intro ke Ending.',
          },
        ],
      },
      {
        heading: 'Unggah Custom Style, Audio MP3 & YouTube Karaoke',
        items: [
          {
            control: 'Unggah Style (.STY / .PRS / .STL / .CKF / .JSON)',
            summary: 'Menambahkan style tambahan ke daftar LCD STYLE',
            detail:
              'File style keyboard yang diunggah otomatis diekstrak pola drum, bass, dan chord-nya ke dalam 4 variasi Main A–D, dan bisa diedit lebih lanjut di Rhythm Pattern Editor.',
          },
          {
            control: 'Unggah Lagu Audio (.MP3 / .WAV / .OGG)',
            summary: 'Pemutar backing track audio langsung di dalam workstation',
            detail:
              'Gunakan slider volume SONG/MIDI di bilah bawah untuk menyeimbangkan suara musik pengiring audio dengan permainan tuts live Anda.',
          },
          {
            control: 'Tab YOUTUBE Karaoke',
            summary: 'Putar video karaoke atau minus-one YouTube di sisi layar',
            detail:
              'Tempel link URL video YouTube lalu tekan ▶ PUTAR. Video dapat diperbesar menjadi jendela 16:9 mengambang agar lirik mudah dibaca sambil bermain orgen.',
          },
        ],
      },
    ],
    tips: [
      {
        title: 'Cara Membaca Kode Sumber Chord MIDI di LCD',
        body: 'Label "MIDI CHORD · XF" menandakan chord berasal langsung dari track Yamaha XF bawaan file MIDI. "TXT" berasal dari teks/marker chord, dan "AUTO" berarti sistem menghitung chord otomatis dari nada bass & iringan lagu.',
      },
      {
        title: 'Main Kendang Live Sambil Memutar Style atau MIDI',
        body: 'Buka 🎚 MIX lalu matikan 🥁 KDG / DRUM pada Style (atau klik 🥁DRM pada pemutar MIDI). Suara kendang otomatis akan senyap, namun 6 Live Kendang Pads (TAK, DUT, DANG, THUNG, KET, GONG) dan tuts melodi tetap berbunyi normal!',
      },
      {
        title: 'Paduan Suara Backing Otomatis Mengikuti Lagu MIDI',
        body: 'Nyalakan CHOIR dan pastikan opsi "Follow MIDI: ON" aktif di panel Harmony Backing Choir agar paduan suara SATB otomatis menyanyi mengikuti progresi chord lagu MIDI yang sedang diputar.',
      },
    ],
  },
  {
    id: 'dsp_rhythm_arp',
    number: '06',
    shortTitle: 'EQ, Rhythm, ARP & Choir',
    title: 'Master EQ/DSP, Rhythm Editor, Arpeggiator & Backing Choir',
    lead: 'Empat panel studio di Bar Kontrol Atas memberi kendali penuh untuk membentuk warna suara akhir, menyusun ketukan perkusi sendiri, menambahkan arpeggio melodik, serta menghadirkan paduan suara harmoni (Harmony Backing Choir) yang sinkron dengan progresi chord.',
    figureKey: 'eq_dsp',
    figureCaption:
      'Gambar 6 — Ilustrasi kontrol Equalizer grafis multi-band dan prosesor efek studio pada workstation.',
    diagramKey: 'choir_rack',
    diagramCaption:
      'Skema 4 — Alur kerja Harmony Backing Choir 3-Formant SATB dari progresi chord live / MIDI menuju Master EQ, DSP & Perekam.',
    sections: [
      {
        heading: 'Master 7-Band Graphic EQ & DSP Effects Processor',
        items: [
          {
            control: '7-Band Graphic Equalizer (63 Hz – 12 kHz)',
            summary: 'Pengatur karakter bass, mid, dan treble keseluruhan (±12 dB)',
            detail:
              'Tersedia 7 pita frekuensi (63Hz, 160Hz, 400Hz, 1kHz, 2.5kHz, 6kHz, 12kHz), tombol aktif/bypass, serta pilihan preset instan seperti Flat, Dangdut Punch, Gamelan Warm, Keroncong Acoustic, dan Pop Studio.',
          },
          {
            control: 'Modul DSP: Reverb · Delay · Chorus · Warm Drive',
            summary: '4 efek studio real-time yang bisa digabung bebas',
            detail:
              'Reverb menyediakan pilihan ruang (Hall, Room, Plate, Stage) untuk gema natural; Delay mendukung sinkronisasi otomatis ke tempo BPM; Chorus mempertebal suara strings/e-piano; Warm Drive memberi kehangatan analog.',
          },
        ],
      },
      {
        heading: 'Rhythm Pattern Editor & Preset Perkusi (Custom Style)',
        items: [
          {
            control: 'Grid 16-Step untuk Drum, Kendang, Bass, Chord & Saron',
            summary: 'Susun ketukan sendiri pada setiap variasi Main A–D',
            detail:
              'Buat Custom Style baru atau pilih Custom Style yang ada, klik kotak langkah 1–16 untuk menyalakan/mematikan bunyi Ketipung Dut, Kendang Tak, Dang, Ciblon, Jaipong, Kick, Snare, Hi-Hat, Gong, serta pola Bass dan Chord.',
          },
          {
            control: 'Pemilih Preset Pola Perkusi',
            summary: 'Isi cepat pola ritme siap pakai lalu modifikasi sesuka hati',
            detail:
              'Gunakan daftar preset bawaan editor untuk memuat kerangka dasar Koplo, Dangdut, Campursari, Sunda, atau Pop dalam satu klik, lalu ubah ketukan tertentu dan dengarkan langsung.',
          },
        ],
      },
      {
        heading: 'Arpeggiator Melodik (ARP)',
        items: [
          {
            control: 'Pemilih Pola (Pattern) & Kecepatan (Rate)',
            summary: 'Mengubah chord atau nada tahan menjadi petikan berirama otomatis',
            detail:
              'Pilih pola petikan (Up, Down, Up-Down, Pendulum, Random, Chord Pulse, atau pola etnik Siter/Gamelan), atur kecepatan ketukan (1/4, 1/8, 1/16, Triplet), Rentang Oktaf (1–3 oktaf), Gate, dan Swing.',
          },
          {
            control: 'Sumber Pemicu (CHORD / MELODY / BOTH) & Mode LATCH',
            summary: 'Tentukan apakah ARP mengikuti tangan kiri, kanan, atau keduanya',
            detail:
              'Aktifkan LATCH (Tahan) agar pola arpeggio tetap mengalir meski jari diangkat dari tuts, dan berganti otomatis mengikuti chord berikutnya. Sangat cocok untuk intro piano ballad, siter campursari, atau synth koplo.',
          },
        ],
      },
      {
        heading: 'Harmony Backing Choir (Paduan Suara Harmoni Otomatis)',
        intro:
          'Buka lewat tombol CHOIR di Bar Kontrol Atas atau bilah keyboard untuk menambahkan vokal latar sintesis 3-Formant yang halus dan otomatis mengikuti perpindahan chord.',
        items: [
          {
            control: 'Monitor Harmoni SATB Real-Time & Audition Hold',
            summary: 'Pantau nada tiap suara vokal (S·A·T·B) dan coba langsung tanpa menyalakan Style',
            detail:
              'Menampilkan 3 hingga 4 bagian vokal aktif (Soprano, Alto, Tenor, Bass) lengkap dengan nama nada ter-transpose, posisi pan stereo (L—R), dan status sumber (SYNC LIVE CHORD / SYNC MIDI CHORD). Tekan tombol ▶ Audition untuk mendengarkan suara paduan suara seketika pada chord aktif.',
          },
          {
            control: '5 Karakter Vokal Formant (AAH · OOH · EEH · MMM · MORPH)',
            summary: 'Membentuk warna vokal manusia lewat filter 3-Formant (F1, F2, F3)',
            detail:
              'Pilih AAH (terbuka megah), OOH (hangat untuk Pop Ballad), EEH (cerah untuk reff), MMM (senandung lembut untuk Keroncong), atau MORPH yang mengalun otomatis antara Ooh ↔ Aah.',
          },
          {
            control: '5 Susunan Voicing & 4 Mode Dinamika Sinkron Tempo',
            summary: 'SATB, Pop Trio, Gospel, Male, Female + Legato, Bar Swell, Beat Pulse & Chord Bloom',
            detail:
              'Susunan nada menggunakan teknik voice-leading agar perpindahan antar-chord mulus tanpa loncatan kasar. Mode BAR SWELL mengembang musikal tiap birama, BEAT PULSE berdenyut sesuai tempo lagu upbeat/dangdut, dan CHORD BLOOM mekar lembut setiap pergantian chord. Opsi Follow MIDI membuat choir otomatis mengiringi progresi chord lagu MIDI.',
          },
          {
            control: '5 Slider Ekspresi & 6 Preset Siap Pakai',
            summary: 'Choir Level, Attack Swell, Vibrato, Breath Air, Stereo Width & 6 Preset Nusantara/Studio',
            detail:
              'Sesuaikan volume, kelembutan masuk (60–900 ms), getaran vibrato alami, hembusan napas vokal, dan lebar stereo, atau klik langsung preset Pop Ballad Ooh, Cathedral SATB, Gospel Reff, Dangdut Backing, Keroncong Hum, atau Angelic Female. Seluruh suara choir otomatis melewati Master EQ, DSP Reverb, slider STYLE, dan fitur REC.',
          },
        ],
      },
    ],
  },
  {
    id: 'keyboard_mixer',
    number: '07',
    shortTitle: 'Tuts, Pads & Mixer',
    title: 'Papan Tuts, Kendang Pads, Registrasi Memori & Mixer',
    lead: 'Bagian bawah layar adalah area permainan langsung yang dirancang responsif untuk sentuhan layar HP/tablet, mouse, keyboard komputer, maupun keyboard MIDI fisik.',
    figureKey: 'keyboard_live',
    figureCaption:
      'Gambar 7 — Teknik permainan dua tangan: tangan kiri memegang chord pengiring sementara tangan kanan memainkan melodi dengan kontrol pads & mixer di atas tuts.',
    sections: [
      {
        heading: 'Pengaturan Papan Tuts & Ekspresi Suara',
        items: [
          {
            control: 'Mode DUAL vs SPLIT & Titik Split',
            summary: 'Pilih 2 papan bertingkat atau 1 papan panjang terbagi',
            detail:
              'Mode DUAL menempatkan tuts Chord di atas/kiri dan tuts Melodi di bawah/kanan agar mudah dimainkan di layar sentuh. Mode SPLIT menggabungkan jadi satu rentang tuts penuh dengan batas kiri/kanan yang bisa digeser (F#3, C4, atau F4).',
          },
          {
            control: 'SINGLE Finger vs MULTI Finger',
            summary: 'Cara membaca chord pada area tangan kiri',
            detail:
              'SINGLE cukup menekan 1 tuts untuk memainkan chord Mayor secara cepat (cocok bagi pemula). MULTI membaca 2–4 jari sekaligus untuk mendeteksi Major, Minor, 7th, Min7, Maj7, Sus4, Dim, dan Aug secara akurat.',
          },
          {
            control: 'SUSTAIN · REVERB · LEFT · DUAL R1+R2 · OKTAF',
            summary: 'Pembentuk kekayaan suara saat bermain melodi',
            detail:
              'SUSTAIN memperpanjang dengungan nada; LEFT membunyikan pad lembut saat tuts chord kiri ditekan; DUAL R1+R2 melapiskan dua instrumen sekaligus (misal Piano + Strings atau Suling + Rebab); tombol OKTAF (-2 s.d. +2) menggeser tinggi rendah tuts melodi.',
          },
          {
            control: 'Roda Pitch Bend (PB)',
            summary: 'Memberi efek cengkok dan tarikan nada secara halus',
            detail:
              'Geser roda Pitch Bend ke atas/bawah saat menahan nada melodi untuk menghasilkan cengkok alami khas suling dangdut, rebab Jawa, atau saxophone. Roda otomatis kembali ke tengah saat dilepas.',
          },
        ],
      },
      {
        heading: 'Live Kendang Pads, Registration Memory & Mixer 4 Kanal',
        items: [
          {
            control: '6 Live Kendang Pads (TAK · DUT · DANG · THUNG · KET · GONG)',
            summary: 'Mainkan aksen kendang dan gong secara spontan kapan saja',
            detail:
              'Sangat efektif untuk memberi sentuhan pembuka lagu, hentakan koplo di tengah reff, atau gong penutup di akhir frase.',
          },
          {
            control: 'Registration Memory (REG 1 · 2 · 3 · 4)',
            summary: 'Simpan & panggil instan kombinasi Style, Voice, Tempo & Efek',
            detail:
              'Atur Style, Voice R1/R2, Tempo, Transpose, Oktaf, dan Reverb favorit Anda, lalu klik ikon simpan di slot REG 1–4. Saat tampil live, cukup klik tombol REG 1–4 (atau tekan F5–F8) untuk berganti seluruh setelan lagu seketika.',
          },
          {
            control: '4 Slider Mixer & Mute Instrumen Style/MIDI (🎚 MIX)',
            summary: 'Atur volume 4 kanal sekaligus bisukan instrumen tertentu (Kendang/Drum, Bass, Chord, Gamelan)',
            detail:
              'Klik 🎚 MIX untuk membuka 4 slider (MASTER, STYLE, MELODI, SONG/MIDI) serta sakelar Mute Part Style (🥁 KDG/DRUM, 🎸 BASS, 🎹 CHORD/GITAR, 🎵 GAMELAN/SULING) dan Mute Part MIDI (DRM, BAS, CHD, PAD, LED). Saat ada instrumen dimatikan, tombol berubah merah menjadi 🎚 MIX•M sebagai pengingat, dan Live Kendang Pads tetap bisa dimainkan.',
          },
        ],
      },
    ],
  },
  {
    id: 'shortcuts_reset',
    number: '08',
    shortTitle: 'Pintasan & Tips',
    title: 'Pintasan Keyboard Komputer (QWERTY) & Pemeliharaan',
    lead: 'Jika menggunakan laptop atau PC tanpa keyboard MIDI eksternal, Anda tetap dapat memainkan chord, melodi, variasi, fill-in, dan registrasi memori secara penuh menggunakan keyboard komputer.',
    figureKey: 'keyboard_live',
    figureCaption:
      'Gambar 8 — Bermain arranger dengan kendali tangan kiri dan kanan yang terkoordinasi rapi.',
    diagramKey: 'pc_shortcuts',
    diagramCaption:
      'Skema 5 — Peta lengkap tombol QWERTY untuk tuts Chord Kiri, tuts Melodi Kanan, dan tombol kendali cepat F1–F8.',
    sections: [
      {
        heading: 'Daftar Pintasan Tombol Fungsi Komputer',
        items: [
          {
            control: 'Spasi (Space)',
            summary: 'Start / Stop iringan arranger',
            detail: 'Menjalankan atau menghentikan style aktif secara instan tanpa harus menggeser kursor mouse.',
          },
          {
            control: 'Tab',
            summary: 'Memicu Fill-In aktif',
            detail: 'Langsung menyisipkan pola fill-in di bagian akhir bar yang sedang berjalan.',
          },
          {
            control: 'F1 · F2 · F3 · F4',
            summary: 'Pindah cepat ke variasi MAIN A, B, C, atau D',
            detail: 'Jika AUTO FILL menyala, perpindahan variasi otomatis disertai fill-in transisi.',
          },
          {
            control: 'F5 · F6 · F7 · F8',
            summary: 'Memanggil slot Registration Memory REG 1–4',
            detail: 'Langsung mengganti kombinasi Style, Voice, Tempo, dan Transpose yang tersimpan pada slot tersebut.',
          },
          {
            control: 'Panah Atas / Bawah & Enter',
            summary: 'Menavigasi daftar pada tab LCD STYLE, VOICE, dan SONG',
            detail: 'Geser sorotan kuning naik-turun lalu tekan Enter untuk langsung mengaktifkan item terpilih.',
          },
          {
            control: 'Esc (Escape)',
            summary: 'Menutup jendela/panel aktif atau menjalankan PANIC',
            detail: 'Menutup pop-up EQ/DSP, Rhythm Editor, Arpeggiator, Backing Choir, atau Buku Panduan. Jika tidak ada panel terbuka, Esc menghentikan semua nada tertahan.',
          },
        ],
      },
      {
        heading: 'Reset Pengaturan Pengguna & Tips Performa Audio',
        items: [
          {
            control: 'Reset Pengaturan Pengguna (↺ RESET)',
            summary: 'Mengembalikan setelan pengguna ke awal secara aman',
            detail:
              'Mengembalikan Style/Voice aktif ke posisi awal, Tempo default, Transpose 0, Oktaf 0, Volume Mixer standar, seluruh Mute Instrumen kembali ON, EQ/DSP default, Arpeggiator & Backing Choir mati, dan mengembalikan Registration Memory awal. Seluruh 19 Style Bawaan serta Custom Style dan file unggahan Anda tetap aman dan tidak terhapus.',
          },
          {
            control: 'Unduh Panduan Bergambar Offline & Cetak PDF',
            summary: 'Simpan buku manual lengkap dengan seluruh foto ilustrasi & skema diagram',
            detail:
              'Klik tombol "Unduh Panduan (Bergambar)" di jendela Buku Panduan untuk mengunduh file HTML mandiri yang menyertakan seluruh gambar ilustrasi dan diagram teknis persis seperti di aplikasi sehingga tetap bisa dibaca tanpa internet.',
          },
          {
            control: 'Tips Audio Halus Bebas Putus-Putus',
            summary: 'Menjaga performa optimal di browser HP maupun laptop',
            detail:
              'Tutup tab browser lain yang berat saat memutar file MIDI padat atau merekam audio. Jaga Stereo Peak Meter di zona hijau–kuning agar hasil rekaman dan suara speaker tetap jernih tanpa distorsi.',
          },
        ],
      },
    ],
  },
];
