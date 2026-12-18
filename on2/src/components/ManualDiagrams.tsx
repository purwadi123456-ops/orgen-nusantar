import React from 'react';
import { ManualDiagramKey } from '../data/manualContent';

/**
 * Crisp inline SVG technical schematics directly mirroring the actual
 * ORGEN NUSANTARA PWD SX600 workstation layout, controls, LCD, and QWERTY keymap.
 */
export const ManualDiagram: React.FC<{ diagramKey: ManualDiagramKey }> = ({ diagramKey }) => {
  if (diagramKey === 'workstation_layout') {
    return (
      <svg
        viewBox="0 0 820 330"
        className="w-full h-auto block rounded-[6px] border border-[#d6cebe] bg-[#101622]"
        role="img"
        aria-label="Skema tata letak 8 zona utama ORGEN NUSANTARA PWD SX600"
      >
        {/* Outer chassis */}
        <rect x="10" y="10" width="800" height="310" rx="10" fill="#171e2b" stroke="#3b475e" strokeWidth="2" />

        {/* Zone 1: Top Control Bar */}
        <rect x="20" y="20" width="780" height="30" rx="5" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.4" />
        <text x="32" y="39" fill="#f8fafc" fontSize="11" fontWeight="700" fontFamily="sans-serif">
          ORGEN NUSANTARA PWD SX600
        </text>
        <rect x="260" y="27" width="88" height="16" rx="3" fill="#070a10" stroke="#334155" />
        <circle cx="272" cy="35" r="3" fill="#ef4444" />
        <circle cx="282" cy="35" r="3" fill="#10b981" />
        <circle cx="292" cy="35" r="3" fill="#1e293b" />
        <circle cx="302" cy="35" r="3" fill="#1e293b" />
        <text x="315" y="38.5" fill="#94a3b8" fontSize="8.5" fontFamily="monospace">142</text>
        <rect x="356" y="27" width="72" height="16" rx="3" fill="#070a10" stroke="#334155" />
        <rect x="364" y="30" width="44" height="4" rx="1" fill="#10b981" />
        <rect x="410" y="30" width="10" height="4" rx="1" fill="#f59e0b" />
        <rect x="364" y="36" width="40" height="4" rx="1" fill="#10b981" />
        <rect x="406" y="36" width="12" height="4" rx="1" fill="#f59e0b" />
        <text x="436" y="39" fill="#bae6fd" fontSize="8" fontWeight="700" fontFamily="sans-serif">
          UNGGAH · YT · CHORD · MIDI · EQ/DSP · RHYTHM · ARP · CHOIR · REC · PANDUAN
        </text>
        <circle cx="786" cy="35" r="10" fill="#fbbf24" />
        <text x="786" y="39" textAnchor="middle" fill="#111827" fontSize="11" fontWeight="800" fontFamily="sans-serif">1</text>

        {/* Dashboard Row */}
        {/* Left Speaker */}
        <rect x="20" y="58" width="26" height="114" rx="5" fill="#1e293b" stroke="#334155" />
        <text x="33" y="115" textAnchor="middle" fill="#94a3b8" fontSize="8" fontWeight="700" fontFamily="sans-serif" transform="rotate(-90 33 115)">
          SPEAKER
        </text>

        {/* Zone 2: Style Control Left */}
        <rect x="52" y="58" width="160" height="114" rx="5" fill="#1b2333" stroke="#64748b" strokeWidth="1.2" />
        <text x="62" y="75" fill="#cbd5e1" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">STYLE CONTROL</text>
        <rect x="62" y="83" width="66" height="18" rx="3" fill="#0f172a" stroke="#10b981" />
        <text x="95" y="95" textAnchor="middle" fill="#6ee7b7" fontSize="8.5" fontWeight="700" fontFamily="sans-serif">ACMP / SYNC</text>
        <rect x="134" y="83" width="68" height="18" rx="3" fill="#0f172a" stroke="#ef4444" />
        <text x="168" y="95" textAnchor="middle" fill="#fca5a5" fontSize="8.5" fontWeight="700" fontFamily="sans-serif">START/STOP</text>
        <rect x="62" y="107" width="140" height="18" rx="3" fill="#0f172a" stroke="#334155" />
        <text x="132" y="119" textAnchor="middle" fill="#cbd5e1" fontSize="8.5" fontWeight="700" fontFamily="sans-serif">INTRO I · II · III</text>
        <rect x="62" y="131" width="140" height="32" rx="3" fill="#0f172a" stroke="#334155" />
        <text x="132" y="145" textAnchor="middle" fill="#fde047" fontSize="8.5" fontWeight="700" fontFamily="sans-serif">TEMPO -/+ · TAP</text>
        <text x="132" y="158" textAnchor="middle" fill="#7dd3fc" fontSize="8.5" fontWeight="700" fontFamily="sans-serif">TRANSPOSE -/+</text>
        <circle cx="200" cy="70" r="10" fill="#fbbf24" />
        <text x="200" y="74" textAnchor="middle" fill="#111827" fontSize="11" fontWeight="800" fontFamily="sans-serif">2</text>

        {/* Zone 3: Center LCD */}
        <rect x="218" y="58" width="236" height="114" rx="5" fill="#071324" stroke="#38bdf8" strokeWidth="1.8" />
        <rect x="220" y="60" width="232" height="18" rx="3" fill="#0f172a" />
        <text x="336" y="72" textAnchor="middle" fill="#e0f2fe" fontSize="8.5" fontWeight="700" fontFamily="sans-serif">
          HOME  |  STYLE (19)  |  VOICE  |  SONG  |  CHORD
        </text>
        <rect x="228" y="84" width="122" height="78" rx="4" fill="#0f2341" stroke="#38bdf8" strokeOpacity="0.4" />
        <text x="236" y="100" fill="#7dd3fc" fontSize="8" fontWeight="700" fontFamily="sans-serif">STYLE aktif</text>
        <text x="236" y="115" fill="#fde047" fontSize="10.5" fontWeight="800" fontFamily="sans-serif">Koplo Jaranan Pro</text>
        <text x="236" y="134" fill="#7dd3fc" fontSize="8" fontWeight="700" fontFamily="sans-serif">VOICE aktif</text>
        <text x="236" y="149" fill="#e0f2fe" fontSize="10" fontWeight="800" fontFamily="sans-serif">Suling Bambu</text>
        <rect x="356" y="84" width="90" height="78" rx="4" fill="#0f2341" stroke="#38bdf8" strokeOpacity="0.4" />
        <text x="364" y="100" fill="#38bdf8" fontSize="8" fontWeight="700" fontFamily="sans-serif">CHORD / MIDI</text>
        <text x="364" y="124" fill="#4ade80" fontSize="14" fontWeight="800" fontFamily="sans-serif">Am7</text>
        <text x="364" y="148" fill="#fde047" fontSize="8.5" fontWeight="700" fontFamily="sans-serif">NEXT: Dm7</text>
        <circle cx="442" cy="70" r="10" fill="#fbbf24" />
        <text x="442" y="74" textAnchor="middle" fill="#111827" fontSize="11" fontWeight="800" fontFamily="sans-serif">3</text>

        {/* Zone 4: Dock Upload / YouTube / Buku Chord */}
        <rect x="460" y="58" width="150" height="114" rx="5" fill="#131c2e" stroke="#0284c7" strokeDasharray="4 2" strokeWidth="1.4" />
        <text x="470" y="74" fill="#7dd3fc" fontSize="9.2" fontWeight="700" fontFamily="sans-serif">DOCK 3 TAB</text>
        <rect x="470" y="81" width="130" height="22" rx="3" fill="#0f172a" stroke="#334155" />
        <text x="535" y="95" textAnchor="middle" fill="#bae6fd" fontSize="8" fontWeight="700" fontFamily="sans-serif">Unggah STY / MID+Mute</text>
        <rect x="470" y="107" width="130" height="22" rx="3" fill="#0f172a" stroke="#334155" />
        <text x="535" y="121" textAnchor="middle" fill="#fca5a5" fontSize="8" fontWeight="700" fontFamily="sans-serif">YouTube Karaoke</text>
        <rect x="470" y="133" width="130" height="22" rx="3" fill="#291708" stroke="#f59e0b" />
        <text x="535" y="147" textAnchor="middle" fill="#fde047" fontSize="8" fontWeight="700" fontFamily="sans-serif">Buku Chord Pop &amp; Jawa</text>
        <text x="535" y="166" textAnchor="middle" fill="#94a3b8" fontSize="7.3" fontFamily="sans-serif">Bergantian + Mode Layar Penuh</text>
        <circle cx="598" cy="70" r="10" fill="#fbbf24" />
        <text x="598" y="74" textAnchor="middle" fill="#111827" fontSize="11" fontWeight="800" fontFamily="sans-serif">4</text>

        {/* Zone 5: Main / Fill / End Right */}
        <rect x="616" y="58" width="152" height="114" rx="5" fill="#1b2333" stroke="#64748b" strokeWidth="1.2" />
        <text x="626" y="75" fill="#cbd5e1" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">MAIN / FILL / END</text>
        <rect x="626" y="83" width="132" height="20" rx="3" fill="#0f172a" stroke="#f59e0b" />
        <text x="692" y="96" textAnchor="middle" fill="#fde047" fontSize="8.5" fontWeight="700" fontFamily="sans-serif">MAIN A · B · C · D</text>
        <rect x="626" y="108" width="132" height="20" rx="3" fill="#0f172a" stroke="#334155" />
        <text x="692" y="121" textAnchor="middle" fill="#cbd5e1" fontSize="8.5" fontWeight="700" fontFamily="sans-serif">FILL 1–4 · AUTO FILL</text>
        <rect x="626" y="133" width="132" height="26" rx="3" fill="#0f172a" stroke="#334155" />
        <text x="692" y="149" textAnchor="middle" fill="#fca5a5" fontSize="8.5" fontWeight="700" fontFamily="sans-serif">BREAK · ENDING I–III</text>
        <circle cx="756" cy="70" r="10" fill="#fbbf24" />
        <text x="756" y="74" textAnchor="middle" fill="#111827" fontSize="11" fontWeight="800" fontFamily="sans-serif">5</text>

        {/* Right Speaker */}
        <rect x="774" y="58" width="26" height="114" rx="5" fill="#1e293b" stroke="#334155" />
        <text x="787" y="115" textAnchor="middle" fill="#94a3b8" fontSize="8" fontWeight="700" fontFamily="sans-serif" transform="rotate(-90 787 115)">
          PURWADI
        </text>

        {/* Zone 6: Toolbar & Mixer */}
        <rect x="20" y="180" width="780" height="28" rx="4" fill="#111827" stroke="#475569" />
        <text x="32" y="198" fill="#e2e8f0" fontSize="8.7" fontWeight="700" fontFamily="sans-serif">
          DUAL/SPLIT · SINGLE/MULTI · SUSTAIN · REVERB · LEFT · DUAL R1+R2 · REG 1–4 · MIXER &amp; MUTE INSTRUMEN (KDG/BAS/CHD/MIDI)
        </text>
        <circle cx="786" cy="194" r="10" fill="#fbbf24" />
        <text x="786" y="198" textAnchor="middle" fill="#111827" fontSize="11" fontWeight="800" fontFamily="sans-serif">6</text>

        {/* Zone 7: Kendang Pads & Quick Voice Strip */}
        <rect x="20" y="213" width="780" height="26" rx="4" fill="#172030" stroke="#475569" />
        <text x="32" y="230" fill="#fde68a" fontSize="9" fontWeight="700" fontFamily="sans-serif">
          KENDANG PADS: [TAK] [DUT] [DANG] [THUNG] [KET] [GONG]   |   STRIP VOICE CEPAT: Suling · Sax · Saron · Piano · Strings...
        </text>
        <circle cx="786" cy="226" r="10" fill="#fbbf24" />
        <text x="786" y="230" textAnchor="middle" fill="#111827" fontSize="11" fontWeight="800" fontFamily="sans-serif">7</text>

        {/* Zone 8: Pitch Bend + Dual Piano Keybed */}
        <rect x="20" y="245" width="46" height="64" rx="4" fill="#0f172a" stroke="#64748b" />
        <rect x="35" y="254" width="16" height="36" rx="3" fill="#334155" stroke="#94a3b8" />
        <line x1="36" y1="272" x2="50" y2="272" stroke="#38bdf8" strokeWidth="2" />
        <text x="43" y="303" textAnchor="middle" fill="#94a3b8" fontSize="8" fontWeight="700" fontFamily="sans-serif">PB</text>

        {/* Left Chord Keys */}
        <rect x="74" y="245" width="330" height="64" rx="4" fill="#f8fafc" stroke="#38bdf8" strokeWidth="1.5" />
        {Array.from({ length: 14 }).map((_, i) => (
          <line key={`cl-${i}`} x1={74 + (i + 1) * 23.5} y1="245" x2={74 + (i + 1) * 23.5} y2="309" stroke="#cbd5e1" />
        ))}
        {[1, 2, 4, 5, 6, 8, 9, 11, 12, 13].map((k) => (
          <rect key={`cb-${k}`} x={74 + k * 23.5 - 7} y="245" width="14" height="36" rx="2" fill="#0f172a" />
        ))}
        <rect x="132" y="286" width="214" height="17" rx="3" fill="#0284c7" fillOpacity="0.92" />
        <text x="239" y="298" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">
          ZONA CHORD KIRI (C2 – B3)
        </text>

        {/* Right Melody Keys */}
        <rect x="414" y="245" width="386" height="64" rx="4" fill="#f8fafc" stroke="#10b981" strokeWidth="1.5" />
        {Array.from({ length: 16 }).map((_, i) => (
          <line key={`ml-${i}`} x1={414 + (i + 1) * 24.1} y1="245" x2={414 + (i + 1) * 24.1} y2="309" stroke="#cbd5e1" />
        ))}
        {[1, 2, 4, 5, 6, 8, 9, 11, 12, 13, 15].map((k) => (
          <rect key={`mb-${k}`} x={414 + k * 24.1 - 7} y="245" width="14" height="36" rx="2" fill="#0f172a" />
        ))}
        <rect x="498" y="286" width="218" height="17" rx="3" fill="#059669" fillOpacity="0.92" />
        <text x="607" y="298" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">
          ZONA MELODI KANAN (C4 – G6)
        </text>
        <circle cx="786" cy="259" r="10" fill="#fbbf24" />
        <text x="786" y="263" textAnchor="middle" fill="#111827" fontSize="11" fontWeight="800" fontFamily="sans-serif">8</text>
      </svg>
    );
  }

  if (diagramKey === 'top_bar') {
    return (
      <svg
        viewBox="0 0 820 155"
        className="w-full h-auto block rounded-[6px] border border-[#d6cebe] bg-[#0f172a]"
        role="img"
        aria-label="Skema Bar Kontrol Atas ORGEN NUSANTARA PWD SX600"
      >
        {/* Simulated top bar */}
        <rect x="16" y="22" width="788" height="38" rx="6" fill="#1e293b" stroke="#475569" strokeWidth="1.4" />
        <text x="28" y="45" fill="#ffffff" fontSize="10.5" fontWeight="800" fontFamily="sans-serif">PWD SX600</text>

        {/* Beat LEDs */}
        <rect x="108" y="30" width="78" height="22" rx="4" fill="#070a10" stroke="#38bdf8" />
        <circle cx="121" cy="41" r="4" fill="#ef4444" />
        <circle cx="133" cy="41" r="4" fill="#10b981" />
        <circle cx="145" cy="41" r="4" fill="#1e293b" />
        <circle cx="157" cy="41" r="4" fill="#1e293b" />
        <text x="166" y="44.5" fill="#cbd5e1" fontSize="9" fontFamily="monospace">142</text>

        {/* Peak Meter */}
        <rect x="194" y="30" width="96" height="22" rx="4" fill="#070a10" stroke="#10b981" />
        <text x="200" y="39" fill="#94a3b8" fontSize="7" fontFamily="monospace">L</text>
        <text x="200" y="48" fill="#94a3b8" fontSize="7" fontFamily="monospace">R</text>
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((seg) => (
          <g key={seg}>
            <rect
              x={210 + seg * 7}
              y="33"
              width="5"
              height="6"
              rx="1"
              fill={seg >= 9 ? '#ef4444' : seg >= 7 ? '#f59e0b' : '#10b981'}
              opacity={seg > 8 ? 0.35 : 0.95}
            />
            <rect
              x={210 + seg * 7}
              y="42"
              width="5"
              height="6"
              rx="1"
              fill={seg >= 9 ? '#ef4444' : seg >= 7 ? '#f59e0b' : '#10b981'}
              opacity={seg > 7 ? 0.35 : 0.95}
            />
          </g>
        ))}

        {/* Action buttons */}
        {[
          { x: 294, w: 46, label: 'UNGGAH', stroke: '#38bdf8' },
          { x: 343, w: 36, label: 'YT', stroke: '#f87171' },
          { x: 382, w: 44, label: 'CHORD', stroke: '#fbbf24' },
          { x: 429, w: 34, label: 'MIDI', stroke: '#34d399' },
          { x: 466, w: 44, label: 'EQ/DSP', stroke: '#22d3ee' },
          { x: 513, w: 46, label: 'RHYTHM', stroke: '#fbbf24' },
          { x: 562, w: 32, label: 'ARP', stroke: '#22d3ee' },
          { x: 597, w: 42, label: 'CHOIR', stroke: '#e879f9' },
          { x: 642, w: 32, label: 'REC', stroke: '#ef4444' },
          { x: 677, w: 44, label: 'RESET', stroke: '#fbbf24' },
          { x: 724, w: 54, label: 'PANDUAN', stroke: '#a78bfa' },
        ].map((btn) => (
          <g key={btn.label}>
            <rect x={btn.x} y="30" width={btn.w} height="22" rx="4" fill="#0f172a" stroke={btn.stroke} strokeWidth="1.2" />
            <text x={btn.x + btn.w / 2} y="44" textAnchor="middle" fill="#f8fafc" fontSize="7.7" fontWeight="700" fontFamily="sans-serif">
              {btn.label}
            </text>
          </g>
        ))}

        {/* Callout pointers */}
        <line x1="147" y1="62" x2="147" y2="92" stroke="#38bdf8" strokeDasharray="3 2" />
        <text x="147" y="106" textAnchor="middle" fill="#bae6fd" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">Tempo Beat LED</text>
        <text x="147" y="120" textAnchor="middle" fill="#94a3b8" fontSize="8.5" fontFamily="sans-serif">Merah=Beat 1 · Hijau=2–4</text>

        <line x1="242" y1="62" x2="242" y2="92" stroke="#10b981" strokeDasharray="3 2" />
        <text x="242" y="106" textAnchor="middle" fill="#a7f3d0" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">Stereo Peak Meter</text>
        <text x="242" y="120" textAnchor="middle" fill="#94a3b8" fontSize="8.5" fontFamily="sans-serif">Pantau volume L / R</text>

        <line x1="378" y1="62" x2="378" y2="92" stroke="#fbbf24" strokeDasharray="3 2" />
        <text x="378" y="106" textAnchor="middle" fill="#fef3c7" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">Dock &amp; USB MIDI</text>
        <text x="378" y="120" textAnchor="middle" fill="#94a3b8" fontSize="8.5" fontFamily="sans-serif">Unggah · YT · Buku Chord · MIDI</text>

        <line x1="536" y1="62" x2="536" y2="92" stroke="#e879f9" strokeDasharray="3 2" />
        <text x="536" y="106" textAnchor="middle" fill="#f5d0fe" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">Prosesor &amp; Backing</text>
        <text x="536" y="120" textAnchor="middle" fill="#94a3b8" fontSize="8.5" fontFamily="sans-serif">EQ/DSP · Rhythm · ARP · Choir</text>

        <line x1="704" y1="62" x2="704" y2="92" stroke="#f87171" strokeDasharray="3 2" />
        <text x="704" y="106" textAnchor="middle" fill="#fecaca" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">Rekam, Reset &amp; Manual</text>
        <text x="704" y="120" textAnchor="middle" fill="#94a3b8" fontSize="8.5" fontFamily="sans-serif">REC Live · Reset Aman · Panduan</text>
      </svg>
    );
  }

  if (diagramKey === 'lcd_screen') {
    return (
      <svg
        viewBox="0 0 820 200"
        className="w-full h-auto block rounded-[6px] border border-[#d6cebe] bg-[#0b1220]"
        role="img"
        aria-label="Skema perbandingan Layar LCD HOME pada mode Arranger dan mode MIDI Chord Live"
      >
        {/* Left: Arranger Mode */}
        <text x="205" y="24" textAnchor="middle" fill="#e2e8f0" fontSize="11" fontWeight="700" fontFamily="sans-serif">
          A. Tampilan LCD HOME — Mode Arranger Biasa
        </text>
        <rect x="20" y="34" width="370" height="148" rx="8" fill="#071324" stroke="#3b475e" strokeWidth="2" />
        <rect x="22" y="36" width="366" height="24" rx="5" fill="#0f172a" />
        <rect x="24" y="38" width="70" height="20" rx="3" fill="#0284c7" />
        <text x="59" y="51" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="800" fontFamily="sans-serif">HOME</text>
        <text x="132" y="51" textAnchor="middle" fill="#94a3b8" fontSize="9" fontWeight="700" fontFamily="sans-serif">STYLE (19)</text>
        <text x="208" y="51" textAnchor="middle" fill="#94a3b8" fontSize="9" fontWeight="700" fontFamily="sans-serif">VOICE (15)</text>
        <text x="282" y="51" textAnchor="middle" fill="#94a3b8" fontSize="9" fontWeight="700" fontFamily="sans-serif">SONG</text>
        <text x="352" y="51" textAnchor="middle" fill="#94a3b8" fontSize="9" fontWeight="700" fontFamily="sans-serif">CHORD</text>

        <rect x="30" y="68" width="204" height="104" rx="5" fill="#0f2341" stroke="#38bdf8" strokeOpacity="0.4" />
        <text x="40" y="84" fill="#7dd3fc" fontSize="8.5" fontWeight="700" fontFamily="sans-serif">STYLE (CAMPURSARI)</text>
        <rect x="176" y="74" width="50" height="14" rx="2" fill="#0f172a" stroke="#f59e0b" />
        <text x="201" y="84" textAnchor="middle" fill="#fde047" fontSize="8" fontWeight="800" fontFamily="sans-serif">MAIN A</text>
        <text x="40" y="104" fill="#fde047" fontSize="13" fontWeight="800" fontFamily="sans-serif">Campursari Congdut</text>
        <line x1="40" y1="115" x2="224" y2="115" stroke="#38bdf8" strokeOpacity="0.25" />
        <text x="40" y="131" fill="#7dd3fc" fontSize="8.5" fontWeight="700" fontFamily="sans-serif">VOICE (ETNIK)</text>
        <rect x="195" y="121" width="31" height="13" rx="2" fill="#3b0764" stroke="#d946ef" />
        <text x="210.5" y="130.5" textAnchor="middle" fill="#f5d0fe" fontSize="7.5" fontWeight="800" fontFamily="sans-serif">CHR</text>
        <text x="40" y="151" fill="#e0f2fe" fontSize="12.5" fontWeight="800" fontFamily="sans-serif">Suling Bambu Nusantara</text>

        <rect x="242" y="68" width="138" height="104" rx="5" fill="#0f2341" stroke="#38bdf8" strokeOpacity="0.4" />
        <text x="252" y="84" fill="#7dd3fc" fontSize="8.5" fontWeight="700" fontFamily="sans-serif">CHORD</text>
        <text x="370" y="84" textAnchor="end" fill="#94a3b8" fontSize="8.5" fontFamily="monospace">BAR 004:1</text>
        <text x="252" y="122" fill="#4ade80" fontSize="18" fontWeight="800" fontFamily="sans-serif">G Major</text>
        <text x="252" y="158" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace">♩=102</text>
        <circle cx="332" cy="154" r="4" fill="#ef4444" />
        <circle cx="344" cy="154" r="4" fill="#1e293b" stroke="#475569" />
        <circle cx="356" cy="154" r="4" fill="#1e293b" stroke="#475569" />
        <circle cx="368" cy="154" r="4" fill="#1e293b" stroke="#475569" />

        {/* Right: MIDI Chord Live Mode */}
        <text x="615" y="24" textAnchor="middle" fill="#e2e8f0" fontSize="11" fontWeight="700" fontFamily="sans-serif">
          B. Kotak CHORD Saat Memutar File MIDI
        </text>
        <rect x="430" y="34" width="370" height="148" rx="8" fill="#071324" stroke="#38bdf8" strokeWidth="2" />
        <rect x="444" y="48" width="212" height="120" rx="6" fill="#0c2a4a" stroke="#38bdf8" strokeWidth="1.5" />
        <text x="456" y="68" fill="#38bdf8" fontSize="9.5" fontWeight="800" fontFamily="sans-serif">MIDI CHORD · XF</text>
        <text x="644" y="68" textAnchor="end" fill="#94a3b8" fontSize="10" fontFamily="monospace">01:24</text>
        <text x="456" y="114" fill="#4ade80" fontSize="28" fontWeight="900" fontFamily="sans-serif">Dm7</text>
        <text x="456" y="152" fill="#cbd5e1" fontSize="10" fontWeight="600" fontFamily="sans-serif">▶ Sewu_Kutho.mid</text>
        <text x="644" y="152" textAnchor="end" fill="#fde047" fontSize="10.5" fontWeight="800" fontFamily="sans-serif">NEXT: G7</text>

        {/* Callout notes */}
        <text x="670" y="72" fill="#7dd3fc" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">• XF / TXT / AUTO</text>
        <text x="670" y="86" fill="#cbd5e1" fontSize="8.5" fontFamily="sans-serif">Sumber data chord</text>
        <text x="670" y="110" fill="#4ade80" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">• Chord Aktif</text>
        <text x="670" y="124" fill="#cbd5e1" fontSize="8.5" fontFamily="sans-serif">Ikut Transpose live</text>
        <text x="670" y="148" fill="#fde047" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">• Pratinjau NEXT</text>
        <text x="670" y="162" fill="#cbd5e1" fontSize="8.5" fontFamily="sans-serif">Siap baca chord berikut</text>
      </svg>
    );
  }

  if (diagramKey === 'choir_rack') {
    return (
      <svg
        viewBox="0 0 820 198"
        className="w-full h-auto block rounded-[6px] border border-[#d6cebe] bg-[#0b0f18]"
        role="img"
        aria-label="Skema kerja Harmony Backing Choir 3-Formant SATB ORGEN NUSANTARA PWD SX600"
      >
        {/* Header strip */}
        <rect x="16" y="14" width="788" height="28" rx="5" fill="#111827" stroke="#334155" />
        <text x="28" y="32" fill="#f8fafc" fontSize="10.5" fontWeight="800" fontFamily="sans-serif">
          HARMONY BACKING CHOIR · 3-FORMANT SATB ENGINE
        </text>
        <rect x="526" y="19" width="76" height="18" rx="3" fill="#9333ea" stroke="#e879f9" />
        <text x="564" y="31" textAnchor="middle" fill="#ffffff" fontSize="8.5" fontWeight="800" fontFamily="sans-serif">CHOIR: ON</text>
        <rect x="608" y="19" width="76" height="18" rx="3" fill="#059669" stroke="#6ee7b7" />
        <text x="646" y="31" textAnchor="middle" fill="#ffffff" fontSize="8.5" fontWeight="800" fontFamily="sans-serif">▶ AUDITION</text>
        <rect x="690" y="19" width="104" height="18" rx="3" fill="#083344" stroke="#22d3ee" />
        <text x="742" y="31" textAnchor="middle" fill="#a5f3fc" fontSize="8" fontWeight="800" fontFamily="sans-serif">FOLLOW MIDI: ON</text>

        {/* Left: Chord Sources */}
        <rect x="16" y="52" width="154" height="130" rx="6" fill="#111827" stroke="#38bdf8" strokeWidth="1.2" />
        <text x="93" y="70" textAnchor="middle" fill="#7dd3fc" fontSize="9.5" fontWeight="800" fontFamily="sans-serif">SUMBER CHORD</text>
        <rect x="26" y="80" width="134" height="40" rx="4" fill="#0c223b" stroke="#38bdf8" strokeOpacity="0.5" />
        <text x="93" y="96" textAnchor="middle" fill="#4ade80" fontSize="9.5" fontWeight="800" fontFamily="sans-serif">Tuts Chord Kiri</text>
        <text x="93" y="110" textAnchor="middle" fill="#cbd5e1" fontSize="8" fontFamily="sans-serif">Arranger Live (C–B)</text>
        <rect x="26" y="128" width="134" height="42" rx="4" fill="#082f49" stroke="#22d3ee" strokeOpacity="0.5" />
        <text x="93" y="145" textAnchor="middle" fill="#67e8f9" fontSize="9.5" fontWeight="800" fontFamily="sans-serif">Chord Lagu MIDI</text>
        <text x="93" y="159" textAnchor="middle" fill="#cbd5e1" fontSize="8" fontFamily="sans-serif">XF · TXT · AUTO + Transpose</text>

        {/* Arrow 1 */}
        <line x1="170" y1="117" x2="196" y2="117" stroke="#c084fc" strokeWidth="2" />
        <polygon points="196,112 204,117 196,122" fill="#c084fc" />

        {/* Center: SATB Voice-Leading + 3-Formant Filter Bank */}
        <rect x="206" y="52" width="388" height="130" rx="6" fill="#170f26" stroke="#c084fc" strokeWidth="1.4" />
        <text x="400" y="70" textAnchor="middle" fill="#f0abfc" fontSize="9.5" fontWeight="800" fontFamily="sans-serif">
          VOICE-LEADING SATB &amp; SINTESIS VOKAL 3-FORMANT
        </text>
        {[
          { x: 218, part: 'B', label: 'Bass', note: 'C3', pan: 36 },
          { x: 312, part: 'T', label: 'Tenor', note: 'G3', pan: 68 },
          { x: 406, part: 'A', label: 'Alto', note: 'E4', pan: 20 },
          { x: 500, part: 'S', label: 'Soprano', note: 'C5', pan: 78 },
        ].map((v) => (
          <g key={v.part}>
            <rect x={v.x} y="79" width="84" height="44" rx="4" fill="#23143a" stroke="#a855f7" strokeOpacity="0.7" />
            <rect x={v.x + 6} y="85" width="16" height="15" rx="2" fill="#9333ea" />
            <text x={v.x + 14} y="96" textAnchor="middle" fill="#ffffff" fontSize="8.5" fontWeight="800" fontFamily="monospace">{v.part}</text>
            <text x={v.x + 27} y="96" fill="#e2e8f0" fontSize="8.5" fontWeight="700" fontFamily="sans-serif">{v.label}</text>
            <text x={v.x + 78} y="96" textAnchor="end" fill="#f0abfc" fontSize="9" fontWeight="800" fontFamily="monospace">{v.note}</text>
            <rect x={v.x + 8} y="109" width="68" height="4" rx="2" fill="#1e293b" />
            <rect x={v.x + 8 + (v.pan / 100) * 58} y="108" width="10" height="6" rx="2" fill="#e879f9" />
          </g>
        ))}

        {/* Vowel & Sync badges */}
        <rect x="218" y="132" width="180" height="38" rx="4" fill="#111827" stroke="#475569" />
        <text x="308" y="147" textAnchor="middle" fill="#fde047" fontSize="8.5" fontWeight="800" fontFamily="sans-serif">
          5 VOKAL: AAH · OOH · EEH · MMM · MORPH
        </text>
        <text x="308" y="161" textAnchor="middle" fill="#94a3b8" fontSize="7.8" fontFamily="sans-serif">
          Filter Formant F1 · F2 · F3 + Vibrato + Breath
        </text>

        <rect x="406" y="132" width="178" height="38" rx="4" fill="#111827" stroke="#475569" />
        <text x="495" y="147" textAnchor="middle" fill="#67e8f9" fontSize="8.5" fontWeight="800" fontFamily="sans-serif">
          4 DINAMIKA: LEGATO · SWELL · PULSE · BLOOM
        </text>
        <text x="495" y="161" textAnchor="middle" fill="#94a3b8" fontSize="7.8" fontFamily="sans-serif">
          5 Voicing: SATB · Pop Trio · Gospel · Male · Female
        </text>

        {/* Arrow 2 */}
        <line x1="594" y1="117" x2="620" y2="117" stroke="#10b981" strokeWidth="2" />
        <polygon points="620,112 628,117 620,122" fill="#10b981" />

        {/* Right: Workstation Bus Output */}
        <rect x="630" y="52" width="174" height="130" rx="6" fill="#111827" stroke="#10b981" strokeWidth="1.2" />
        <text x="717" y="70" textAnchor="middle" fill="#6ee7b7" fontSize="9.5" fontWeight="800" fontFamily="sans-serif">JALUR AUDIO STUDIO</text>
        {[
          { y: 81, t: 'Slider Mixer STYLE', s: 'Seimbang dengan iringan' },
          { y: 113, t: 'Master 7-Band EQ & DSP', s: 'Reverb Hall / Chorus' },
          { y: 145, t: 'Peak Meter & ● REC', s: 'Terekam otomatis saat live' },
        ].map((box) => (
          <g key={box.t}>
            <rect x="640" y={box.y} width="154" height="27" rx="4" fill="#071a14" stroke="#10b981" strokeOpacity="0.45" />
            <text x="717" y={box.y + 11.5} textAnchor="middle" fill="#ecfdf5" fontSize="8.2" fontWeight="800" fontFamily="sans-serif">{box.t}</text>
            <text x="717" y={box.y + 22} textAnchor="middle" fill="#94a3b8" fontSize="7.4" fontFamily="sans-serif">{box.s}</text>
          </g>
        ))}
      </svg>
    );
  }

  // pc_shortcuts
  return (
    <svg
      viewBox="0 0 820 225"
      className="w-full h-auto block rounded-[6px] border border-[#d6cebe] bg-[#111827]"
      role="img"
      aria-label="Skema pintasan keyboard komputer QWERTY untuk ORGEN NUSANTARA PWD SX600"
    >
      {/* Function row */}
      <text x="20" y="22" fill="#fde68a" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">
        TOMBOL FUNGSI &amp; KONTROL CEPAT
      </text>
      {[
        { x: 20, w: 62, k: 'ESC', d: 'Tutup/Panic', c: '#ef4444' },
        { x: 90, w: 126, k: 'F1 · F2 · F3 · F4', d: 'MAIN A / B / C / D', c: '#f59e0b' },
        { x: 224, w: 126, k: 'F5 · F6 · F7 · F8', d: 'REG 1 / 2 / 3 / 4', c: '#38bdf8' },
        { x: 358, w: 86, k: 'TAB', d: 'Fill-In Aktif', c: '#a78bfa' },
        { x: 452, w: 118, k: 'SPASI (SPACE)', d: 'Start / Stop Style', c: '#10b981' },
        { x: 578, w: 112, k: '↑ / ↓ + ENTER', d: 'Pilih di LCD', c: '#cbd5e1' },
      ].map((f) => (
        <g key={f.k}>
          <rect x={f.x} y="30" width={f.w} height="34" rx="4" fill="#1e293b" stroke={f.c} strokeWidth="1.2" />
          <text x={f.x + f.w / 2} y="44" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="800" fontFamily="monospace">
            {f.k}
          </text>
          <text x={f.x + f.w / 2} y="57" textAnchor="middle" fill="#cbd5e1" fontSize="8" fontFamily="sans-serif">
            {f.d}
          </text>
        </g>
      ))}

      {/* Chord Row (QWERTY top) */}
      <text x="20" y="88" fill="#7dd3fc" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">
        ZONA CHORD KIRI (Baris Angka = Tuts Hitam · Baris Q–\ = Tuts Putih C2 s.d. A3)
      </text>
      {['2', '3', '5', '6', '7', '9', '0', '=', 'BK'].map((k, idx) => {
        const offsets = [44, 90, 182, 228, 274, 366, 412, 504, 550];
        return (
          <g key={`bk-${k}`}>
            <rect x={offsets[idx]} y="95" width="34" height="22" rx="3" fill="#020617" stroke="#38bdf8" />
            <text x={offsets[idx] + 17} y="110" textAnchor="middle" fill="#7dd3fc" fontSize="9" fontWeight="700" fontFamily="monospace">
              {k}
            </text>
          </g>
        );
      })}
      {['Q:C', 'W:D', 'E:E', 'R:F', 'T:G', 'Y:A', 'U:B', 'I:C', 'O:D', 'P:E', '[:F', ']:G', '\\:A'].map((item, idx) => {
        const [k, note] = item.split(':');
        const x = 20 + idx * 46;
        return (
          <g key={`cw-${k}`}>
            <rect x={x} y="121" width="42" height="26" rx="3" fill="#e0f2fe" stroke="#0284c7" />
            <text x={x + 21} y="133" textAnchor="middle" fill="#0c4a6e" fontSize="9.5" fontWeight="800" fontFamily="monospace">{k}</text>
            <text x={x + 21} y="143" textAnchor="middle" fill="#0369a1" fontSize="8" fontWeight="700" fontFamily="sans-serif">{note}</text>
          </g>
        );
      })}

      {/* Melody Row (ZXCV bottom) */}
      <text x="20" y="168" fill="#6ee7b7" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">
        ZONA MELODI KANAN (Baris S,D,G,H,J,L,;,' = Tuts Hitam · Baris Z–Shift = Tuts Putih C4 s.d. F5)
      </text>
      {['S', 'D', 'G', 'H', 'J', 'L', ';', "'"].map((k, idx) => {
        const offsets = [46, 98, 202, 254, 306, 410, 462, 566];
        return (
          <g key={`mbk-${k}`}>
            <rect x={offsets[idx]} y="174" width="34" height="19" rx="3" fill="#020617" stroke="#10b981" />
            <text x={offsets[idx] + 17} y="187" textAnchor="middle" fill="#6ee7b7" fontSize="9" fontWeight="700" fontFamily="monospace">
              {k}
            </text>
          </g>
        );
      })}
      {['Z:C4', 'X:D4', 'C:E4', 'V:F4', 'B:G4', 'N:A4', 'M:B4', ',:C5', '.:D5', '/:E5', 'SH:F5'].map((item, idx) => {
        const [k, note] = item.split(':');
        const x = 20 + idx * 52;
        return (
          <g key={`mw-${k}`}>
            <rect x={x} y="196" width="48" height="22" rx="3" fill="#d1fae5" stroke="#059669" />
            <text x={x + 14} y="210" textAnchor="middle" fill="#064e3b" fontSize="9" fontWeight="800" fontFamily="monospace">{k}</text>
            <text x={x + 35} y="210" textAnchor="middle" fill="#047857" fontSize="8" fontWeight="700" fontFamily="sans-serif">{note}</text>
          </g>
        );
      })}
    </svg>
  );
};
