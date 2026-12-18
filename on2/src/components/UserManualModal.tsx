import React, { useEffect, useMemo, useRef, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  MANUAL_CHAPTERS,
  ManualChapter,
  ManualFigureKey,
} from '../data/manualContent';
import { ManualDiagram } from './ManualDiagrams';
import overviewImg from '../assets/images/manual_workstation_overview_1797546175423.jpg';
import lcdArrangerImg from '../assets/images/manual_lcd_arranger_1797546175726.jpg';
import midiKaraokeImg from '../assets/images/manual_midi_karaoke_1797546178171.jpg';
import eqDspImg from '../assets/images/manual_eq_dsp_rack_1797546178271.jpg';
import keyboardLiveImg from '../assets/images/manual_keyboard_live_1797546180065.jpg';

interface UserManualModalProps {
  open: boolean;
  onClose: () => void;
}

const FIGURE_ASSETS: Record<ManualFigureKey, { src: string; alt: string }> = {
  overview: {
    src: overviewImg,
    alt: 'Gambaran umum workstation keyboard arranger ORGEN NUSANTARA PWD SX600',
  },
  lcd_arranger: {
    src: lcdArrangerImg,
    alt: 'Layar LCD arranger dan tombol kontrol variasi, tempo, intro, fill, dan ending',
  },
  midi_karaoke: {
    src: midiKaraokeImg,
    alt: 'Pemutaran file MIDI dengan tampilan chord dan koneksi keyboard',
  },
  eq_dsp: {
    src: eqDspImg,
    alt: 'Equalizer grafis 7-band, efek DSP reverb delay, dan stereo peak meter',
  },
  keyboard_live: {
    src: keyboardLiveImg,
    alt: 'Permainan dua tangan chord kiri dan melodi kanan pada papan tuts keyboard arranger',
  },
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function assetUrlToDataUrl(url: string): Promise<string> {
  if (!url) return '';
  if (url.startsWith('data:')) return url;
  try {
    const res = await fetch(url);
    if (!res.ok) return url;
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : url);
      reader.onerror = () => resolve(url);
      reader.readAsDataURL(blob);
    });
  } catch {
    // Canvas fallback if fetch is blocked
    return await new Promise<string>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 1280;
          canvas.height = img.naturalHeight || 720;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            resolve(canvas.toDataURL('image/jpeg', 0.88));
            return;
          }
        } catch {
          // ignore tainted canvas
        }
        resolve(url);
      };
      img.onerror = () => resolve(url);
      img.src = url;
    });
  }
}

function buildPrintableManualHtml(
  chapters: ManualChapter[],
  embeddedImages: Record<ManualFigureKey, string>,
): string {
  const tocHtml = chapters
    .map(
      (ch) =>
        `<li><a href="#bab-${escapeHtml(ch.id)}"><strong>Bab ${escapeHtml(ch.number)}</strong> — ${escapeHtml(ch.title)}</a></li>`,
    )
    .join('');

  const bodyHtml = chapters
    .map((ch) => {
      const figAsset = FIGURE_ASSETS[ch.figureKey];
      const figDataSrc = embeddedImages[ch.figureKey] || figAsset.src;
      const figureHtml = figDataSrc
        ? `
          <figure class="photo-fig">
            <div class="photo-frame">
              <img src="${figDataSrc}" alt="${escapeHtml(figAsset.alt)}" />
            </div>
            <figcaption>${escapeHtml(ch.figureCaption)}</figcaption>
          </figure>`
        : '';

      const diagramSvg = ch.diagramKey
        ? renderToStaticMarkup(<ManualDiagram diagramKey={ch.diagramKey} />)
        : '';
      const diagramHtml = diagramSvg
        ? `
          <figure class="diagram-fig">
            <div class="diagram-frame">${diagramSvg}</div>
            ${ch.diagramCaption ? `<figcaption>${escapeHtml(ch.diagramCaption)}</figcaption>` : ''}
          </figure>`
        : '';

      const sectionsHtml = ch.sections
        .map(
          (sec) => `
          <h3>${escapeHtml(sec.heading)}</h3>
          ${sec.intro ? `<p class="intro">${escapeHtml(sec.intro)}</p>` : ''}
          <dl>
            ${sec.items
              .map(
                (it) => `
              <div class="item">
                <dt>${escapeHtml(it.control)} <span class="sum">— ${escapeHtml(it.summary)}</span></dt>
                <dd>${escapeHtml(it.detail)}</dd>
              </div>`,
              )
              .join('')}
          </dl>`,
        )
        .join('');

      const tipsHtml = ch.tips
        ? ch.tips
            .map(
              (tip) =>
                `<div class="tip"><strong>Catatan Praktis — ${escapeHtml(tip.title)}:</strong> ${escapeHtml(tip.body)}</div>`,
            )
            .join('')
        : '';

      return `
        <section class="chapter" id="bab-${escapeHtml(ch.id)}">
          <div class="kicker">Bab ${escapeHtml(ch.number)} · ORGEN NUSANTARA PWD SX600</div>
          <h2>${escapeHtml(ch.title)}</h2>
          <p class="lead">${escapeHtml(ch.lead)}</p>
          ${figureHtml}
          ${diagramHtml}
          ${sectionsHtml}
          ${tipsHtml}
        </section>`;
    })
    .join('');

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Buku Panduan Manual Bergambar — ORGEN NUSANTARA PWD SX600</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Georgia, "Times New Roman", serif; background: #fbf9f5; color: #1c1917; margin: 0; padding: 32px 20px; line-height: 1.68; }
    .wrap { max-width: 860px; margin: 0 auto; }
    header { border-bottom: 2px solid #1c1917; padding-bottom: 18px; margin-bottom: 24px; }
    h1 { font-size: 28px; margin: 6px 0; color: #111827; }
    .meta { font-family: system-ui, -apple-system, sans-serif; font-size: 12px; color: #57534e; letter-spacing: 0.06em; text-transform: uppercase; font-weight: 700; }
    .toc { background: #f3efe7; border: 1px solid #d6cebe; border-radius: 8px; padding: 16px 20px; margin-bottom: 32px; }
    .toc-title { font-family: system-ui, sans-serif; font-size: 12px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; color: #1e3a8a; margin: 0 0 8px; }
    .toc ol { margin: 0; padding-left: 20px; font-family: system-ui, sans-serif; font-size: 13.5px; }
    .toc li { margin: 4px 0; }
    .toc a { color: #1c1917; text-decoration: none; }
    .toc a:hover { color: #1e3a8a; text-decoration: underline; }
    .chapter { margin-bottom: 40px; padding-bottom: 28px; border-bottom: 1px solid #d6cebe; }
    .kicker { font-family: system-ui, sans-serif; font-size: 11px; color: #1e3a8a; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
    h2 { font-size: 23px; margin: 6px 0 10px; color: #111827; }
    h3 { font-family: system-ui, sans-serif; font-size: 15.5px; color: #1e3a8a; margin: 22px 0 8px; padding-bottom: 5px; border-bottom: 1px solid #e5e0d8; }
    .lead, .intro { color: #44403c; font-size: 15px; }
    figure { margin: 18px 0 22px; page-break-inside: avoid; }
    .photo-frame { border-radius: 8px; overflow: hidden; border: 1px solid #d6cebe; background: #141923; }
    .photo-frame img { width: 100%; height: auto; aspect-ratio: 16 / 9; object-fit: cover; display: block; }
    .diagram-frame svg { width: 100%; height: auto; display: block; border-radius: 6px; border: 1px solid #d6cebe; }
    figcaption { font-size: 12.5px; color: #57534e; font-style: italic; margin-top: 7px; line-height: 1.5; }
    dl { margin: 0; }
    .item { padding: 11px 0; border-top: 1px solid #e7e2d8; page-break-inside: avoid; }
    dt { font-family: system-ui, sans-serif; font-weight: 700; font-size: 14px; color: #1e3a8a; }
    .sum { font-weight: 500; color: #57534e; }
    dd { margin: 4px 0 0; font-size: 14px; color: #292524; }
    .tip { margin-top: 14px; padding: 12px 14px; background: #f3efe7; border: 1px solid #d6cebe; border-radius: 6px; font-size: 13.5px; page-break-inside: avoid; }
    @media print {
      body { background: #ffffff; padding: 12px; }
      .chapter { page-break-before: auto; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="meta">Buku Panduan Resmi Pengguna Bergambar · Pengembang: Purwadi</div>
      <h1>ORGEN NUSANTARA PWD SX600</h1>
      <p>Panduan lengkap bergambar seluruh menu, layar LCD, 19 Style Nusantara, 15 Voice, Pemutar MIDI bercord live, Mute Instrumen Style &amp; MIDI, Buku Chord &amp; Lirik Pop/Jawa, Master EQ/DSP, Rhythm Editor, Arpeggiator, Harmony Backing Choir, dan Pintasan Keyboard.</p>
    </header>
    <nav class="toc">
      <div class="toc-title">Daftar Isi · ${chapters.length} Bab Lengkap</div>
      <ol>${tocHtml}</ol>
    </nav>
    ${bodyHtml}
  </div>
</body>
</html>`;
}

export const UserManualModal: React.FC<UserManualModalProps> = ({ open, onClose }) => {
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [downloading, setDownloading] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [activeChapterIdx, open]);

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!trimmedQuery) return [];
    const hits: Array<{
      chapterIdx: number;
      chapterNumber: string;
      chapterTitle: string;
      sectionHeading: string;
      control: string;
      summary: string;
      detail: string;
    }> = [];

    MANUAL_CHAPTERS.forEach((ch, chIdx) => {
      ch.sections.forEach((sec) => {
        sec.items.forEach((item) => {
          const hay =
            `${ch.title} ${sec.heading} ${item.control} ${item.summary} ${item.detail}`.toLowerCase();
          if (hay.includes(trimmedQuery)) {
            hits.push({
              chapterIdx: chIdx,
              chapterNumber: ch.number,
              chapterTitle: ch.shortTitle,
              sectionHeading: sec.heading,
              control: item.control,
              summary: item.summary,
              detail: item.detail,
            });
          }
        });
      });
    });

    return hits;
  }, [trimmedQuery]);

  if (!open) return null;

  const activeChapter = MANUAL_CHAPTERS[activeChapterIdx] || MANUAL_CHAPTERS[0];
  const figure = FIGURE_ASSETS[activeChapter.figureKey];
  const imageFailed = Boolean(failedImages[activeChapter.figureKey]);

  const handleDownloadHtmlManual = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const keys = Object.keys(FIGURE_ASSETS) as ManualFigureKey[];
      const entries = await Promise.all(
        keys.map(async (k) => [k, await assetUrlToDataUrl(FIGURE_ASSETS[k].src)] as const),
      );
      const embeddedImages = Object.fromEntries(entries) as Record<ManualFigureKey, string>;
      const html = buildPrintableManualHtml(MANUAL_CHAPTERS, embeddedImages);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Buku-Panduan-Bergambar-ORGEN-NUSANTARA-PWD-SX600.html';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    } finally {
      setDownloading(false);
    }
  };

  const handleJumpToChapter = (idx: number) => {
    setActiveChapterIdx(idx);
    setSearchQuery('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="userManualHeading"
      className="fixed inset-0 z-[990] bg-[#090d16]/80 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[1160px] h-[94dvh] max-h-[860px] bg-[#fbf9f5] text-[#1c1917] border border-[#d6cebe] rounded-[10px] shadow-[0_24px_64px_rgba(0,0,0,0.65)] flex flex-col overflow-hidden"
      >
        {/* Editorial Top Utility Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-[#f3efe7] border-b border-[#ded7ca] shrink-0">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold tracking-[0.06em] text-[#57534e]">
              Buku Panduan Manual · Pengembang: Purwadi
            </div>
            <h2
              id="userManualHeading"
              className="text-[17px] sm:text-[19px] font-bold text-[#1c1917] leading-snug truncate"
            >
              ORGEN NUSANTARA PWD SX600
            </h2>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-1 sm:flex-initial justify-end">
            <div className="relative flex-1 sm:w-[230px] max-w-[260px]">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari menu, tombol, atau fitur..."
                aria-label="Cari di buku panduan manual"
                className="w-full bg-white border border-[#d6cebe] focus:border-[#1e3a8a] focus:outline-none rounded-[6px] px-3 py-1.5 text-[12.5px] text-[#1c1917] placeholder:text-[#78716c]"
              />
            </div>

            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownloadHtmlManual()}
              className="px-3 py-1.5 text-[12px] font-semibold text-[#1e3a8a] bg-white hover:bg-[#eff6ff] disabled:opacity-60 border border-[#bfdbfe] rounded-[6px] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              {downloading ? 'Menyiapkan Gambar...' : 'Unduh Panduan (Bergambar)'}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup Buku Panduan"
              className="px-3 py-1.5 text-[12px] font-semibold text-white bg-[#1c1917] hover:bg-[#292524] rounded-[6px] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>

        {/* Mobile Chapter Selector Strip */}
        <div className="md:hidden flex items-center gap-1.5 overflow-x-auto px-3 py-2 bg-[#f7f4ee] border-b border-[#e5e0d8] shrink-0">
          {MANUAL_CHAPTERS.map((ch, idx) => {
            const isActive = !trimmedQuery && idx === activeChapterIdx;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => handleJumpToChapter(idx)}
                className={`px-2.5 py-1.5 rounded-[5px] text-[11.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-[#1e3a8a] text-white'
                    : 'bg-white text-[#44403c] border border-[#ded7ca] hover:border-[#a8a29e]'
                }`}
              >
                {ch.number}. {ch.shortTitle}
              </button>
            );
          })}
        </div>

        {/* Main 2-Column Editorial Book Body */}
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* Left Table of Contents Rail (Desktop) */}
          <aside className="hidden md:flex flex-col w-[264px] shrink-0 bg-[#f7f4ee] border-r border-[#e5e0d8] overflow-y-auto p-4">
            <div className="text-[11px] font-bold tracking-[0.06em] text-[#78716c] px-2 pb-2 mb-2 border-b border-[#e5e0d8]">
              Daftar Isi · 8 Bab Lengkap
            </div>
            <nav aria-label="Daftar bab buku panduan" className="flex flex-col gap-1">
              {MANUAL_CHAPTERS.map((ch, idx) => {
                const isActive = !trimmedQuery && idx === activeChapterIdx;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => handleJumpToChapter(idx)}
                    className={`text-left px-3 py-2.5 rounded-[6px] cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[#1e3a8a] text-white'
                        : 'text-[#292524] hover:bg-[#ebe6dc]'
                    }`}
                  >
                    <div
                      className={`text-[10.5px] font-semibold tabular-nums ${
                        isActive ? 'text-[#bfdbfe]' : 'text-[#78716c]'
                      }`}
                    >
                      Bab {ch.number}
                    </div>
                    <div className="text-[13px] font-semibold leading-snug mt-0.5">
                      {ch.shortTitle}
                    </div>
                  </button>
                );
              })}
            </nav>

            <div className="mt-auto pt-4 border-t border-[#e5e0d8] text-[11.5px] text-[#57534e] leading-relaxed px-2">
              <div className="font-semibold text-[#292524]">Ringkasan Spesifikasi</div>
              <div className="mt-1 tabular-nums">19 Style Nusantara · 15 Voice</div>
              <div className="tabular-nums">Buku Chord Pop &amp; Jawa · 14 Songbook</div>
              <div>Mute Instrumen Style &amp; MIDI</div>
              <div>MIDI Chord Live (XF / TXT / AUTO)</div>
              <div>EQ · DSP · ARP · Backing Choir</div>
            </div>
          </aside>

          {/* Right Editorial Reading Canvas */}
          <div
            ref={scrollContainerRef}
            className="flex-1 overflow-y-auto px-5 sm:px-9 py-6 sm:py-8 bg-[#fbf9f5]"
          >
            {trimmedQuery ? (
              <div className="max-w-[760px] mx-auto">
                <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-[#ded7ca]">
                  <div>
                    <div className="text-[12px] font-semibold text-[#1e3a8a]">Hasil Pencarian Panduan</div>
                    <h3 className="text-[22px] font-bold text-[#1c1917] mt-0.5">
                      “{searchQuery.trim()}”
                    </h3>
                  </div>
                  <div className="text-[12.5px] text-[#57534e] tabular-nums shrink-0">
                    {searchResults.length} topik ditemukan
                  </div>
                </div>

                {searchResults.length === 0 ? (
                  <div className="py-12 text-center text-[#57534e] text-[14px]">
                    Tidak ada menu atau fitur yang cocok dengan kata kunci tersebut. Coba kata seperti{' '}
                    <strong className="text-[#1c1917]">koplo</strong>,{' '}
                    <strong className="text-[#1c1917]">midi</strong>,{' '}
                    <strong className="text-[#1c1917]">transpose</strong>,{' '}
                    <strong className="text-[#1c1917]">arp</strong>, atau{' '}
                    <strong className="text-[#1c1917]">reset</strong>.
                  </div>
                ) : (
                  <div className="divide-y divide-[#e5e0d8] mt-2">
                    {searchResults.map((hit, idx) => (
                      <div key={`${hit.chapterNumber}-${hit.control}-${idx}`} className="py-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#57534e]">
                          <span>
                            Bab {hit.chapterNumber} · {hit.chapterTitle} · {hit.sectionHeading}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleJumpToChapter(hit.chapterIdx)}
                            className="text-[#1e3a8a] font-semibold hover:underline cursor-pointer"
                          >
                            Buka Bab {hit.chapterNumber} →
                          </button>
                        </div>
                        <div className="text-[15px] font-bold text-[#1c1917] mt-1">
                          {hit.control}{' '}
                          <span className="font-medium text-[#57534e]">— {hit.summary}</span>
                        </div>
                        <p className="text-[14px] text-[#44403c] leading-relaxed mt-1">
                          {hit.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <article className="max-w-[760px] mx-auto">
                {/* Chapter Header */}
                <header className="pb-5 border-b border-[#ded7ca]">
                  <div className="text-[12px] font-semibold text-[#1e3a8a] tabular-nums">
                    Bab {activeChapter.number} dari 0{MANUAL_CHAPTERS.length} · Panduan Fitur &amp; Menu
                  </div>
                  <h1 className="text-[24px] sm:text-[30px] font-bold text-[#1c1917] leading-tight mt-1.5 [text-wrap:balance]">
                    {activeChapter.title}
                  </h1>
                  <p className="text-[15px] text-[#44403c] leading-[1.7] mt-3">
                    {activeChapter.lead}
                  </p>
                </header>

                {/* Primary Illustrated Photograph Figure */}
                <figure className="my-6">
                  {imageFailed ? (
                    <div className="w-full aspect-[16/9] rounded-[8px] border border-[#d6cebe] bg-gradient-to-br from-[#1e293b] to-[#0f172a] flex flex-col items-center justify-center p-6 text-center text-[#e2e8f0]">
                      <div className="text-[13px] font-semibold text-[#93c5fd]">
                        Ilustrasi Bab {activeChapter.number}
                      </div>
                      <div className="text-[16px] font-bold mt-1">{activeChapter.title}</div>
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-[8px] border border-[#d6cebe] bg-[#141923]">
                      <img
                        src={figure.src}
                        alt={figure.alt}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [activeChapter.figureKey]: true }))
                        }
                        className="w-full aspect-[16/9] object-cover block"
                      />
                    </div>
                  )}
                  <figcaption className="text-[12.5px] text-[#57534e] italic mt-2 leading-relaxed">
                    {activeChapter.figureCaption}
                  </figcaption>
                </figure>

                {/* Annotated Technical Schematic SVG (where applicable) */}
                {activeChapter.diagramKey && (
                  <figure className="my-7">
                    <ManualDiagram diagramKey={activeChapter.diagramKey} />
                    {activeChapter.diagramCaption && (
                      <figcaption className="text-[12.5px] text-[#57534e] italic mt-2 leading-relaxed">
                        {activeChapter.diagramCaption}
                      </figcaption>
                    )}
                  </figure>
                )}

                {/* Detailed Feature Sections */}
                <div className="space-y-8 mt-7">
                  {activeChapter.sections.map((section) => (
                    <section key={section.heading}>
                      <h3 className="text-[17px] font-bold text-[#1c1917] pb-2 border-b border-[#e5e0d8]">
                        {section.heading}
                      </h3>
                      {section.intro && (
                        <p className="text-[14px] text-[#57534e] leading-relaxed mt-2.5">
                          {section.intro}
                        </p>
                      )}
                      <dl className="divide-y divide-[#ebe6dc] mt-2">
                        {section.items.map((item) => (
                          <div key={item.control} className="py-3.5">
                            <dt className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <span className="text-[14.5px] font-bold text-[#1e3a8a]">
                                {item.control}
                              </span>
                              <span className="text-[13px] font-medium text-[#57534e]">
                                · {item.summary}
                              </span>
                            </dt>
                            <dd className="text-[14px] text-[#292524] leading-[1.68] mt-1.5">
                              {item.detail}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </section>
                  ))}
                </div>

                {/* Practical Tips Box (subtle hairline border, no border-l-4) */}
                {activeChapter.tips && activeChapter.tips.length > 0 && (
                  <div className="mt-8 space-y-3">
                    {activeChapter.tips.map((tip) => (
                      <div
                        key={tip.title}
                        className="bg-[#f3efe7] border border-[#ded7ca] rounded-[8px] px-4 py-3.5"
                      >
                        <div className="text-[13px] font-bold text-[#1c1917]">
                          Catatan Praktis — {tip.title}
                        </div>
                        <p className="text-[13.5px] text-[#44403c] leading-relaxed mt-1">
                          {tip.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Chapter Footer Pagination */}
                <footer className="mt-10 pt-5 border-t border-[#ded7ca] flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={activeChapterIdx === 0}
                    onClick={() => setActiveChapterIdx((prev) => Math.max(0, prev - 1))}
                    className={`px-4 py-2 rounded-[6px] text-[13px] font-semibold border transition-colors ${
                      activeChapterIdx === 0
                        ? 'border-[#e5e0d8] text-[#a8a29e] cursor-not-allowed'
                        : 'border-[#d6cebe] bg-white text-[#1c1917] hover:bg-[#f3efe7] cursor-pointer'
                    }`}
                  >
                    ← Bab Sebelumnya
                  </button>

                  <span className="text-[12px] text-[#57534e] tabular-nums hidden sm:inline">
                    Halaman {activeChapterIdx + 1} / {MANUAL_CHAPTERS.length}
                  </span>

                  <button
                    type="button"
                    disabled={activeChapterIdx >= MANUAL_CHAPTERS.length - 1}
                    onClick={() =>
                      setActiveChapterIdx((prev) => Math.min(MANUAL_CHAPTERS.length - 1, prev + 1))
                    }
                    className={`px-4 py-2 rounded-[6px] text-[13px] font-semibold transition-colors ${
                      activeChapterIdx >= MANUAL_CHAPTERS.length - 1
                        ? 'border border-[#e5e0d8] text-[#a8a29e] cursor-not-allowed'
                        : 'bg-[#1e3a8a] hover:bg-[#1e40af] text-white cursor-pointer'
                    }`}
                  >
                    Bab Berikutnya →
                  </button>
                </footer>
              </article>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
