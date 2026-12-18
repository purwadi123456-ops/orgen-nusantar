import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  audioEngine,
  DEFAULT_MIDI_PART_MUTES,
  DEFAULT_STYLE_PART_MUTES,
  EngineUiSnapshot,
  KendangPadType,
  MidiPartMutes,
  StylePartMutes,
} from './audio/AudioEngine';
import {
  ParsedMidiFile,
  parseStandardMidiBuffer,
  parseUploadedStyleFile,
  UploadedStyleDefinition,
} from './audio/midiParser';
import { evaluateChordFromNotes, getChordIntervals } from './audio/parsers';
import { DEFAULT_DSP_STATE, DspProcessorState, sanitizeDspState } from './audio/dspPresets';
import { ArpeggiatorState, DEFAULT_ARP_STATE, sanitizeArpState } from './audio/arpeggiator';
import { ChoirState, DEFAULT_CHOIR_STATE, sanitizeChoirState } from './audio/choirEngine';
import {
  ChordDifficulty,
  ChordGameMode,
  ChordGameStats,
  ChordQuestion,
  doesHeldNotesMatchChord,
  generateChordQuestion,
  getChordTargetMidis,
  loadChordGameStats,
  saveChordGameStats,
} from './audio/chordTrainer';
import { createCustomStyleFromPreset, RHYTHM_PRESETS } from './audio/rhythmPresets';
import { MidiDeviceStatus, webMidiManager } from './audio/webMidi';
import { ArpeggiatorPanel } from './components/ArpeggiatorPanel';
import { ChoirHarmonyPanel } from './components/ChoirHarmonyPanel';
import { KeyboardStage } from './components/KeyboardStage';
import { ChordGameFeedback, LcdChordGame } from './components/LcdChordGame';
import { LcdScreen } from './components/LcdScreen';
import { MainFillEndPanel } from './components/MainFillEndPanel';
import { MasterEqDspPanel } from './components/MasterEqDspPanel';
import { RhythmPatternEditorPanel } from './components/RhythmPatternEditorPanel';
import { StyleControlPanel } from './components/StyleControlPanel';
import { TopBar } from './components/TopBar';
import { UserManualModal } from './components/UserManualModal';
import { DockTab, UploadedSongItem, YoutubePlayerDock } from './components/YoutubePlayerDock';
import { ChordBookSong, parseSimpleChordSymbol } from './data/chordBookData';
import {
  CHORD_KEY_MAP,
  ChordType,
  FingeringMode,
  formatMidiName,
  KeyboardMode,
  KeyZone,
  LcdTab,
  MELODY_KEY_MAP,
  NOTE_NAMES,
  RegistrationSlot,
  SONGBOOK,
  StyleItem,
  STYLES,
  VOICES,
} from './data/workstationData';

const STORAGE_KEY = 'orgen_pwd_sx600_v1';

const DEFAULT_REGISTRATIONS: Array<RegistrationSlot | null> = [
  { styleIdx: 0, voiceIdx: 0, tempo: 142, transpose: 0, reverbOn: true, melodyOctave: 0 },
  { styleIdx: 2, voiceIdx: 2, tempo: 112, transpose: 0, reverbOn: true, melodyOctave: 0 },
  { styleIdx: 4, voiceIdx: 7, tempo: 82, transpose: 0, reverbOn: true, melodyOctave: 0 },
  { styleIdx: 7, voiceIdx: 1, tempo: 96, transpose: 0, reverbOn: true, melodyOctave: 0 },
];

const SPLIT_POINT_OPTIONS = [54, 60, 65] as const; // F#3, C4, F4

interface PersistedWorkstationState {
  kbMode: KeyboardMode;
  fingerMode: FingeringMode;
  sustainMode: boolean;
  reverbOn: boolean;
  leftVoiceOn: boolean;
  dualVoiceOn: boolean;
  voice2Idx: number;
  splitPointMidi: number;
  melodyOctave: number;
  masterVol: number;
  styleVol: number;
  melodyVol: number;
  songVol: number;
  styleIdx: number;
  voiceIdx: number;
  customStyles: UploadedStyleDefinition[];
  registrations: Array<RegistrationSlot | null>;
  dspState: DspProcessorState;
  arpState: ArpeggiatorState;
  choirState: ChoirState;
}

function loadPersistedState(): PersistedWorkstationState {
  const defaults: PersistedWorkstationState = {
    kbMode: 'DUAL',
    fingerMode: 'SINGLE',
    sustainMode: false,
    reverbOn: true,
    leftVoiceOn: false,
    dualVoiceOn: false,
    voice2Idx: 11,
    splitPointMidi: 60,
    melodyOctave: 0,
    masterVol: 85,
    styleVol: 90,
    melodyVol: 100,
    songVol: 85,
    styleIdx: 0,
    voiceIdx: 0,
    customStyles: [],
    registrations: [...DEFAULT_REGISTRATIONS],
    dspState: sanitizeDspState(DEFAULT_DSP_STATE),
    arpState: sanitizeArpState(DEFAULT_ARP_STATE),
    choirState: sanitizeChoirState(DEFAULT_CHOIR_STATE),
  };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedWorkstationState>;
    const customStyles = Array.isArray(parsed.customStyles)
      ? parsed.customStyles.filter(
          (s): s is UploadedStyleDefinition =>
            Boolean(
              s &&
                typeof s.id === 'string' &&
                typeof s.name === 'string' &&
                s.pattern &&
                Array.isArray(s.pattern.drums),
            ),
        )
      : [];
    const maxStyleIdx = STYLES.length + customStyles.length - 1;
    const clamp = (v: unknown, min: number, max: number, fb: number) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : fb;

    const registrations: Array<RegistrationSlot | null> = Array.isArray(parsed.registrations)
      ? [0, 1, 2, 3].map((i) => {
          const slot = parsed.registrations?.[i];
          if (!slot || typeof slot !== 'object') return DEFAULT_REGISTRATIONS[i];
          return {
            styleIdx: clamp(slot.styleIdx, 0, maxStyleIdx, 0),
            voiceIdx: clamp(slot.voiceIdx, 0, VOICES.length - 1, 0),
            tempo: clamp(slot.tempo, 50, 240, 120),
            transpose: clamp(slot.transpose, -12, 12, 0),
            reverbOn: typeof slot.reverbOn === 'boolean' ? slot.reverbOn : true,
            melodyOctave: clamp(slot.melodyOctave, -2, 2, 0),
            dualVoiceOn: typeof slot.dualVoiceOn === 'boolean' ? slot.dualVoiceOn : false,
            voice2Idx: clamp(slot.voice2Idx, 0, VOICES.length - 1, 11),
            leftVoiceOn: typeof slot.leftVoiceOn === 'boolean' ? slot.leftVoiceOn : false,
          };
        })
      : [...DEFAULT_REGISTRATIONS];

    const splitPointMidi = SPLIT_POINT_OPTIONS.includes(parsed.splitPointMidi as 54 | 60 | 65)
      ? (parsed.splitPointMidi as number)
      : 60;

    return {
      kbMode: parsed.kbMode === 'SPLIT' ? 'SPLIT' : 'DUAL',
      fingerMode: parsed.fingerMode === 'MULTI' ? 'MULTI' : 'SINGLE',
      sustainMode: Boolean(parsed.sustainMode),
      reverbOn: typeof parsed.reverbOn === 'boolean' ? parsed.reverbOn : defaults.reverbOn,
      leftVoiceOn: Boolean(parsed.leftVoiceOn),
      dualVoiceOn: Boolean(parsed.dualVoiceOn),
      voice2Idx: clamp(parsed.voice2Idx, 0, VOICES.length - 1, defaults.voice2Idx),
      splitPointMidi,
      melodyOctave: clamp(parsed.melodyOctave, -2, 2, 0),
      masterVol: clamp(parsed.masterVol, 0, 100, defaults.masterVol),
      styleVol: clamp(parsed.styleVol, 0, 100, defaults.styleVol),
      melodyVol: clamp(parsed.melodyVol, 0, 100, defaults.melodyVol),
      songVol: clamp(parsed.songVol, 0, 100, defaults.songVol),
      styleIdx: clamp(parsed.styleIdx, 0, maxStyleIdx, 0),
      voiceIdx: clamp(parsed.voiceIdx, 0, VOICES.length - 1, 0),
      customStyles,
      registrations,
      dspState: parsed.dspState
        ? sanitizeDspState(parsed.dspState)
        : {
            ...sanitizeDspState(DEFAULT_DSP_STATE),
            reverb: {
              ...DEFAULT_DSP_STATE.reverb,
              enabled: typeof parsed.reverbOn === 'boolean' ? parsed.reverbOn : defaults.reverbOn,
            },
          },
      arpState: parsed.arpState
        ? sanitizeArpState({ ...parsed.arpState, enabled: false })
        : sanitizeArpState(DEFAULT_ARP_STATE),
      choirState: parsed.choirState
        ? sanitizeChoirState({ ...parsed.choirState, enabled: false })
        : sanitizeChoirState(DEFAULT_CHOIR_STATE),
    };
  } catch {
    return defaults;
  }
}

export default function App() {
  const initialPrefsRef = useRef<PersistedWorkstationState | null>(null);
  if (!initialPrefsRef.current) {
    initialPrefsRef.current = loadPersistedState();
  }
  const initPrefs = initialPrefsRef.current;

  const [engineSnap, setEngineSnap] = useState<EngineUiSnapshot>(() => audioEngine.getSnapshot());

  // UI & Workstation state
  const [lcdTab, setLcdTab] = useState<LcdTab>('HOME');
  const [lcdCursorIdx, setLcdCursorIdx] = useState(0);
  const [dockVisible, setDockVisible] = useState(true);
  const [dockTab, setDockTab] = useState<DockTab>('UPLOAD');
  const [stylePartMutes, setStylePartMutes] = useState<StylePartMutes>(() => ({
    ...DEFAULT_STYLE_PART_MUTES,
  }));
  const [midiPartMutes, setMidiPartMutes] = useState<MidiPartMutes>(() => ({
    ...DEFAULT_MIDI_PART_MUTES,
  }));
  const [eqDspOpen, setEqDspOpen] = useState(false);
  const [rhythmEditorOpen, setRhythmEditorOpen] = useState(false);
  const [arpPanelOpen, setArpPanelOpen] = useState(false);
  const [choirPanelOpen, setChoirPanelOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [panicSignal, setPanicSignal] = useState(0);

  const [manualOpen, setManualOpen] = useState(false);

  // Hardware Web MIDI status
  const [midiStatus, setMidiStatus] = useState<MidiDeviceStatus>(() => ({
    supported: webMidiManager.isSupported(),
    connected: false,
    deviceNames: [],
  }));

  // Uploaded Styles (.sty/.json), MIDI (.mid/.midi), and Audio Songs (.mp3/.wav)
  const [uploadedStyleDefs, setUploadedStyleDefs] = useState<UploadedStyleDefinition[]>(
    () => initPrefs.customStyles,
  );
  const [midiList, setMidiList] = useState<ParsedMidiFile[]>([]);
  const [activeMidiId, setActiveMidiId] = useState('');
  const [songList, setSongList] = useState<UploadedSongItem[]>([]);
  const [activeSongId, setActiveSongId] = useState('');
  const [uploadNotice, setUploadNotice] = useState('');
  const songUrlsRef = useRef<string[]>([]);

  const uploadedStyles = useMemo<StyleItem[]>(
    () =>
      uploadedStyleDefs.map((def) => ({
        id: def.id,
        name: def.name,
        cat: def.cat,
        tempo: def.tempo,
        groove: 'custom',
      })),
    [uploadedStyleDefs],
  );

  const allStyles = useMemo(() => [...STYLES, ...uploadedStyles], [uploadedStyles]);

  const [styleIdx, setStyleIdx] = useState(initPrefs.styleIdx);
  const [voiceIdx, setVoiceIdx] = useState(initPrefs.voiceIdx);
  const [tempo, setTempo] = useState(() => {
    const initialList: StyleItem[] = [
      ...STYLES,
      ...initPrefs.customStyles.map((def) => ({
        id: def.id,
        name: def.name,
        cat: def.cat,
        tempo: def.tempo,
        groove: 'custom' as const,
      })),
    ];
    return initialList[initPrefs.styleIdx]?.tempo ?? STYLES[0].tempo;
  });
  const [transpose, setTranspose] = useState(0);
  const [masterVol, setMasterVol] = useState(initPrefs.masterVol);
  const [styleVol, setStyleVol] = useState(initPrefs.styleVol);
  const [melodyVol, setMelodyVol] = useState(initPrefs.melodyVol);
  const [songVol, setSongVol] = useState(initPrefs.songVol);

  const [acmp, setAcmp] = useState(true);
  const [syncStart, setSyncStart] = useState(true);
  const [syncStop, setSyncStop] = useState(false);
  const [autoFill, setAutoFill] = useState(true);
  const [sustainMode, setSustainMode] = useState(initPrefs.sustainMode);
  const [dspState, setDspState] = useState<DspProcessorState>(() => initPrefs.dspState);
  const [arpState, setArpState] = useState<ArpeggiatorState>(() => initPrefs.arpState);
  const [choirState, setChoirState] = useState<ChoirState>(() => initPrefs.choirState);
  const [reverbOn, setReverbOn] = useState(initPrefs.dspState.reverb.enabled);
  const [leftVoiceOn, setLeftVoiceOn] = useState(initPrefs.leftVoiceOn);
  const [dualVoiceOn, setDualVoiceOn] = useState(initPrefs.dualVoiceOn);
  const [voice2Idx, setVoice2Idx] = useState(initPrefs.voice2Idx);
  const [splitPointMidi, setSplitPointMidi] = useState(initPrefs.splitPointMidi);
  const [melodyOctave, setMelodyOctave] = useState(initPrefs.melodyOctave);
  const [registrations, setRegistrations] = useState<Array<RegistrationSlot | null>>(
    () => initPrefs.registrations,
  );
  const [activeRegIdx, setActiveRegIdx] = useState<number | null>(null);

  const [kbMode, setKbMode] = useState<KeyboardMode>(initPrefs.kbMode);
  const [fingerMode, setFingerMode] = useState<FingeringMode>(initPrefs.fingerMode);

  const [chordLabel, setChordLabel] = useState('C Major');
  const [melodyStatus, setMelodyStatus] = useState('READY');
  const [pressedKeys, setPressedKeys] = useState<Set<string>>(() => new Set());

  // Interactive LCD Chord Practice & Guessing Game state
  const [chordGameMode, setChordGameMode] = useState<ChordGameMode>('PLAY');
  const [chordDifficulty, setChordDifficulty] = useState<ChordDifficulty>('EASY');
  const [chordQuestion, setChordQuestion] = useState<ChordQuestion>(() => generateChordQuestion('EASY'));
  const [chordGameScore, setChordGameScore] = useState(0);
  const [chordGameStreak, setChordGameStreak] = useState(0);
  const [chordGameStats, setChordGameStats] = useState<ChordGameStats>(() => loadChordGameStats());
  const [chordGuideOn, setChordGuideOn] = useState(true);
  const [chordGameFeedback, setChordGameFeedback] = useState<ChordGameFeedback>({
    status: 'idle',
    message: '',
  });
  const chordAdvanceTimerRef = useRef<number | null>(null);

  // Refs for low-latency audio/keyboard handlers
  const heldChordNotesRef = useRef<Set<number>>(new Set());
  const heldMelodyNotesRef = useRef<Set<number>>(new Set());
  const activeMelodySoundedRef = useRef<Map<number, number>>(new Map());
  const activeKeyCodesRef = useRef<Map<string, { midi: number; zone: KeyZone }>>(new Map());
  const midiPedalDownRef = useRef(false);
  const pedalSustainedNotesRef = useRef<Set<number>>(new Set());
  const tapTimesRef = useRef<number[]>([]);

  const chordGameRef = useRef({
    mode: chordGameMode,
    difficulty: chordDifficulty,
    question: chordQuestion,
    score: chordGameScore,
    streak: chordGameStreak,
    stats: chordGameStats,
    solved: chordGameFeedback.status === 'correct',
  });
  chordGameRef.current = {
    mode: chordGameMode,
    difficulty: chordDifficulty,
    question: chordQuestion,
    score: chordGameScore,
    streak: chordGameStreak,
    stats: chordGameStats,
    solved: chordGameFeedback.status === 'correct',
  };

  const liveFlagsRef = useRef({
    acmp,
    syncStart,
    syncStop,
    sustainMode,
    leftVoiceOn,
    splitPointMidi,
    melodyOctave,
    fingerMode,
    lcdTab,
    lcdCursorIdx,
    arpEnabled: arpState.enabled,
    arpSource: arpState.source,
  });
  liveFlagsRef.current = {
    acmp,
    syncStart,
    syncStop,
    sustainMode,
    leftVoiceOn,
    splitPointMidi,
    melodyOctave,
    fingerMode,
    lcdTab,
    lcdCursorIdx,
    arpEnabled: arpState.enabled,
    arpSource: arpState.source,
  };

  // Hydrate AudioEngine with persisted preferences & custom styles on mount
  useEffect(() => {
    audioEngine.setCustomStyles(initPrefs.customStyles);
    audioEngine.styleIdx = initPrefs.styleIdx;
    audioEngine.setVoiceIdx(initPrefs.voiceIdx);
    audioEngine.setDualVoice(initPrefs.dualVoiceOn, initPrefs.voice2Idx);
    audioEngine.setTempo(tempo);
    audioEngine.setMasterVolume(initPrefs.masterVol);
    audioEngine.setStyleVolume(initPrefs.styleVol);
    audioEngine.setMelodyVolume(initPrefs.melodyVol);
    audioEngine.setMidiVolume(initPrefs.songVol);
    audioEngine.setDspState(initPrefs.dspState);
    audioEngine.setArpState(initPrefs.arpState);
    audioEngine.setChoirState(initPrefs.choirState);

    const unsub = audioEngine.subscribe(setEngineSnap);
    return () => {
      unsub();
      if (chordAdvanceTimerRef.current !== null) {
        clearTimeout(chordAdvanceTimerRef.current);
      }
      webMidiManager.disconnect();
      audioEngine.panic();
      songUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-save user preferences, registrations & uploaded custom styles to localStorage
  useEffect(() => {
    try {
      const payload: PersistedWorkstationState = {
        kbMode,
        fingerMode,
        sustainMode,
        reverbOn,
        leftVoiceOn,
        dualVoiceOn,
        voice2Idx,
        splitPointMidi,
        melodyOctave,
        masterVol,
        styleVol,
        melodyVol,
        songVol,
        styleIdx,
        voiceIdx,
        customStyles: uploadedStyleDefs,
        registrations,
        dspState,
        arpState,
        choirState,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [
    kbMode,
    fingerMode,
    sustainMode,
    reverbOn,
    leftVoiceOn,
    dualVoiceOn,
    voice2Idx,
    splitPointMidi,
    melodyOctave,
    masterVol,
    styleVol,
    melodyVol,
    songVol,
    styleIdx,
    voiceIdx,
    uploadedStyleDefs,
    registrations,
    dspState,
    arpState,
    choirState,
  ]);

  // Keep engine voiceIdx always synced with React state
  useEffect(() => {
    audioEngine.setVoiceIdx(voiceIdx);
  }, [voiceIdx]);

  // ---------- Handlers ----------
  const handleInitAudio = useCallback(() => {
    audioEngine.initAudioContext();
  }, []);

  const handleRequestLandscape = useCallback(async () => {
    audioEngine.initAudioContext();
    const rootEl = document.documentElement;
    try {
      if (!document.fullscreenElement && rootEl.requestFullscreen) {
        await rootEl.requestFullscreen();
      }
    } catch {
      // ignore if fullscreen denied
    }
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (mode: string) => Promise<void>;
      };
      if (orientation && orientation.lock) {
        await orientation.lock('landscape');
      }
    } catch {
      // ignore if orientation lock unsupported
    }
  }, []);

  const handlePanic = useCallback(() => {
    heldChordNotesRef.current.clear();
    heldMelodyNotesRef.current.clear();
    activeMelodySoundedRef.current.clear();
    activeKeyCodesRef.current.clear();
    pedalSustainedNotesRef.current.clear();
    midiPedalDownRef.current = false;
    audioEngine.panic();
    setPanicSignal((n) => n + 1);
    setPressedKeys(new Set());
    setMelodyStatus('READY');
  }, []);

  const handleFactoryReset = useCallback(() => {
    handlePanic();
    const freshDsp = sanitizeDspState(DEFAULT_DSP_STATE);
    const freshArp = sanitizeArpState(DEFAULT_ARP_STATE);
    const freshChoir = sanitizeChoirState(DEFAULT_CHOIR_STATE);
    const freshRegs = DEFAULT_REGISTRATIONS.map((r) => (r ? { ...r } : null));

    // Reset hanya setelan pengguna (Style bawaan & Custom Style tetap aman)
    setKbMode('DUAL');
    setFingerMode('SINGLE');
    setSustainMode(false);
    setAcmp(true);
    setSyncStart(true);
    setSyncStop(false);
    setAutoFill(true);
    setLeftVoiceOn(false);
    setDualVoiceOn(false);
    setVoice2Idx(11);
    setSplitPointMidi(60);
    setMelodyOctave(0);
    setTranspose(0);
    setStyleIdx(0);
    setVoiceIdx(0);
    setTempo(STYLES[0].tempo);
    setMasterVol(85);
    setStyleVol(90);
    setMelodyVol(100);
    setSongVol(85);
    setDspState(freshDsp);
    setArpState(freshArp);
    setChoirState(freshChoir);
    setReverbOn(freshDsp.reverb.enabled);
    setRegistrations(freshRegs);
    setActiveRegIdx(null);
    setChordLabel('C Major');
    setLcdTab('HOME');
    setLcdCursorIdx(0);
    setEqDspOpen(false);
    setRhythmEditorOpen(false);
    setArpPanelOpen(false);
    setChoirPanelOpen(false);
    setResetConfirmOpen(false);

    audioEngine.styleIdx = 0;
    audioEngine.setVoiceIdx(0);
    audioEngine.setDualVoice(false, 11);
    audioEngine.setTempo(STYLES[0].tempo);
    audioEngine.setTranspose(0);
    audioEngine.acmp = true;
    audioEngine.autoFill = true;
    audioEngine.chordRoot = 0;
    audioEngine.chordType = 'Major';
    audioEngine.setMasterVolume(85);
    audioEngine.setStyleVolume(90);
    audioEngine.setMelodyVolume(100);
    audioEngine.setMidiVolume(85);
    audioEngine.setDspState(freshDsp);
    audioEngine.setArpState(freshArp);
    audioEngine.setChoirState(freshChoir);
    audioEngine.notifyChoirChordChanged(0, 'Major');
    const cleanStyleMutes: StylePartMutes = { ...DEFAULT_STYLE_PART_MUTES };
    const cleanMidiMutes: MidiPartMutes = { ...DEFAULT_MIDI_PART_MUTES };
    setStylePartMutes(cleanStyleMutes);
    setMidiPartMutes(cleanMidiMutes);
    audioEngine.setStylePartMutes(cleanStyleMutes);
    audioEngine.setMidiPartMutes(cleanMidiMutes);

    setMelodyStatus('SETELAN PENGGUNA DIKEMBALIKAN KE AWAL');
  }, [handlePanic]);

  const handleToggleAcmp = useCallback(() => {
    setAcmp((prev) => {
      const next = !prev;
      audioEngine.acmp = next;
      return next;
    });
  }, []);

  const handleToggleSyncStart = useCallback(() => {
    setSyncStart((prev) => !prev);
  }, []);

  const handleToggleSyncStop = useCallback(() => {
    setSyncStop((prev) => !prev);
  }, []);

  const handleToggleStartStop = useCallback(() => {
    if (audioEngine.isPlaying) {
      audioEngine.stopArranger();
    } else {
      audioEngine.startArranger();
    }
  }, []);

  const handleToggleAutoFill = useCallback(() => {
    setAutoFill((prev) => {
      const next = !prev;
      audioEngine.autoFill = next;
      return next;
    });
  }, []);

  const handleToggleSustain = useCallback(() => {
    setSustainMode((prev) => {
      const next = !prev;
      if (!next) audioEngine.stopAllSustainedVoices();
      return next;
    });
  }, []);

  const handleToggleReverb = useCallback(() => {
    setDspState((prev) => {
      const nextRev = !prev.reverb.enabled;
      const nextDsp: DspProcessorState = {
        ...prev,
        dspEnabled: nextRev ? true : prev.dspEnabled,
        reverb: { ...prev.reverb, enabled: nextRev },
      };
      audioEngine.initAudioContext();
      audioEngine.setDspState(nextDsp);
      setReverbOn(nextRev);
      setMelodyStatus(nextRev ? `REVERB: ${prev.reverb.mode.toUpperCase()} ON` : 'REVERB: OFF');
      return nextDsp;
    });
  }, []);

  const handleChangeDsp = useCallback((next: DspProcessorState) => {
    const clean = sanitizeDspState(next);
    setDspState(clean);
    setReverbOn(clean.dspEnabled && clean.reverb.enabled);
    audioEngine.setDspState(clean);
  }, []);

  const handleToggleEqDsp = useCallback(() => {
    audioEngine.initAudioContext();
    setRhythmEditorOpen(false);
    setArpPanelOpen(false);
    setChoirPanelOpen(false);
    setEqDspOpen((prev) => !prev);
  }, []);

  const handleChangeArp = useCallback((next: ArpeggiatorState) => {
    const clean = sanitizeArpState(next);
    setArpState(clean);
    audioEngine.setArpState(clean);
  }, []);

  const handleToggleArpPanel = useCallback(() => {
    audioEngine.initAudioContext();
    setEqDspOpen(false);
    setRhythmEditorOpen(false);
    setChoirPanelOpen(false);
    setArpPanelOpen((prev) => !prev);
  }, []);

  const handleChangeChoir = useCallback((next: ChoirState) => {
    audioEngine.initAudioContext();
    const clean = sanitizeChoirState(next);
    setChoirState(clean);
    audioEngine.setChoirState(clean);
  }, []);

  const handleToggleChoirPanel = useCallback(() => {
    audioEngine.initAudioContext();
    setEqDspOpen(false);
    setRhythmEditorOpen(false);
    setArpPanelOpen(false);
    setChoirPanelOpen((prev) => !prev);
  }, []);

  const handleQuickToggleArp = useCallback(() => {
    audioEngine.initAudioContext();
    setArpState((prev) => {
      const next: ArpeggiatorState = { ...prev, enabled: !prev.enabled };
      audioEngine.setArpState(next);
      setMelodyStatus(next.enabled ? `ARP ON (${next.rate})` : 'ARP: OFF');
      return next;
    });
  }, []);

  const handleCreateCustomStyle = useCallback((def: UploadedStyleDefinition) => {
    audioEngine.initAudioContext();
    const newIdx = audioEngine.registerCustomStyle(def);
    setUploadedStyleDefs((prev) => [...prev, def]);
    setStyleIdx(newIdx);
    setLcdCursorIdx(newIdx);
    setTempo(def.tempo);
    audioEngine.styleIdx = newIdx;
    audioEngine.setTempo(def.tempo);
    setMelodyStatus(`CUSTOM: ${def.name.toUpperCase()}`);
  }, []);

  const handleToggleRhythmEditor = useCallback(() => {
    audioEngine.initAudioContext();
    setEqDspOpen(false);
    setArpPanelOpen(false);
    setChoirPanelOpen(false);
    setRhythmEditorOpen((prev) => {
      const next = !prev;
      if (next && uploadedStyleDefs.length === 0) {
        const starter = createCustomStyleFromPreset(RHYTHM_PRESETS[0], 'Custom Koplo 1');
        const newIdx = audioEngine.registerCustomStyle(starter);
        setUploadedStyleDefs([starter]);
        setStyleIdx(newIdx);
        setLcdCursorIdx(newIdx);
        setTempo(starter.tempo);
        audioEngine.styleIdx = newIdx;
        audioEngine.setTempo(starter.tempo);
      }
      return next;
    });
  }, [uploadedStyleDefs.length]);

  const handleSelectCustomStyleById = useCallback(
    (id: string) => {
      const offset = uploadedStyleDefs.findIndex((d) => d.id === id);
      if (offset === -1) return;
      const globalIdx = STYLES.length + offset;
      const target = uploadedStyleDefs[offset];
      setStyleIdx(globalIdx);
      setLcdCursorIdx(globalIdx);
      setTempo(target.tempo);
      audioEngine.styleIdx = globalIdx;
      audioEngine.setTempo(target.tempo);
    },
    [uploadedStyleDefs],
  );

  const handleUpdateCustomStyle = useCallback(
    (updated: UploadedStyleDefinition) => {
      audioEngine.updateCustomStyle(updated);
      setUploadedStyleDefs((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      const offset = uploadedStyleDefs.findIndex((d) => d.id === updated.id);
      if (offset >= 0 && styleIdx === STYLES.length + offset) {
        setTempo(updated.tempo);
        audioEngine.setTempo(updated.tempo);
      }
    },
    [styleIdx, uploadedStyleDefs],
  );

  const handleTogglePlayCustomStyle = useCallback(
    (id: string) => {
      audioEngine.initAudioContext();
      const offset = uploadedStyleDefs.findIndex((d) => d.id === id);
      if (offset >= 0) {
        const globalIdx = STYLES.length + offset;
        const target = uploadedStyleDefs[offset];
        if (styleIdx !== globalIdx) {
          setStyleIdx(globalIdx);
          setLcdCursorIdx(globalIdx);
          setTempo(target.tempo);
          audioEngine.styleIdx = globalIdx;
          audioEngine.setTempo(target.tempo);
          if (!audioEngine.isPlaying) {
            audioEngine.startArranger();
          }
          return;
        }
      }
      if (audioEngine.isPlaying) {
        audioEngine.stopArranger();
      } else {
        audioEngine.startArranger();
      }
    },
    [styleIdx, uploadedStyleDefs],
  );

  const handleToggleLeftVoice = useCallback(() => {
    setLeftVoiceOn((prev) => {
      const next = !prev;
      if (!next) audioEngine.stopLeftChordVoice();
      setMelodyStatus(next ? 'CHORD: SUARA PAD' : 'CHORD: PINDAH NADA');
      return next;
    });
  }, []);

  const handleToggleDualVoice = useCallback(() => {
    setDualVoiceOn((prev) => {
      const next = !prev;
      audioEngine.initAudioContext();
      audioEngine.setDualVoice(next, voice2Idx);
      if (next) {
        audioEngine.playMelodyTone(67, 0.78);
        setMelodyStatus(`DUAL: +${VOICES[voice2Idx]?.short || 'R2'}`);
      } else {
        setMelodyStatus('DUAL: OFF');
      }
      return next;
    });
  }, [voice2Idx]);

  const handleSelectVoice2 = useCallback(
    (idx: number) => {
      if (!VOICES[idx]) return;
      audioEngine.initAudioContext();
      setVoice2Idx(idx);
      setDualVoiceOn(true);
      audioEngine.setDualVoice(true, idx);
      audioEngine.playMelodyTone(67, 0.78);
      setMelodyStatus(`R2: ${VOICES[idx].short.toUpperCase()}`);
    },
    [],
  );

  const handleCycleSplitPoint = useCallback(() => {
    setSplitPointMidi((prev) => {
      const curIdx = SPLIT_POINT_OPTIONS.indexOf(prev as 54 | 60 | 65);
      const next = SPLIT_POINT_OPTIONS[(curIdx + 1) % SPLIT_POINT_OPTIONS.length];
      setMelodyStatus(`SPLIT: ${formatMidiName(next)}`);
      return next;
    });
    handlePanic();
  }, [handlePanic]);

  const handlePitchBend = useCallback((semitones: number) => {
    audioEngine.setPitchBend(semitones);
  }, []);

  const handleToggleMidiMuteMelody = useCallback(() => {
    const next = !audioEngine.getSnapshot().midiMuteMelody;
    audioEngine.setMidiMuteMelody(next);
    setMelodyStatus(next ? 'MIDI: MINUS-ONE' : 'MIDI: FULL MELODI');
  }, []);

  const handleToggleStylePartMute = useCallback((part: keyof StylePartMutes) => {
    setStylePartMutes((prev) => {
      const next: StylePartMutes = { ...prev, [part]: !prev[part] };
      audioEngine.setStylePartMutes(next);
      const labelMap: Record<keyof StylePartMutes, string> = {
        drums: 'KENDANG/DRUM',
        bass: 'BASS',
        chord: 'CHORD/GITAR',
        melody: 'GAMELAN/MELODI',
      };
      setMelodyStatus(
        next[part] ? `STYLE MUTE: ${labelMap[part]} OFF` : `STYLE: ${labelMap[part]} ON`,
      );
      return next;
    });
  }, []);

  const handleToggleMidiPartMute = useCallback((part: keyof MidiPartMutes) => {
    setMidiPartMutes((prev) => {
      const next: MidiPartMutes = { ...prev, [part]: !prev[part] };
      audioEngine.setMidiPartMutes(next);
      const labelMap: Record<keyof MidiPartMutes, string> = {
        drums: 'DRUM/KENDANG',
        bass: 'BASS',
        chord: 'CHORD/GITAR',
        pad: 'STRINGS/PAD',
        lead: 'LEAD/BRASS',
      };
      setMelodyStatus(
        next[part] ? `MIDI MUTE: ${labelMap[part]} OFF` : `MIDI: ${labelMap[part]} ON`,
      );
      return next;
    });
  }, []);

  const handleResetPartMutes = useCallback(() => {
    const cleanStyle: StylePartMutes = { ...DEFAULT_STYLE_PART_MUTES };
    const cleanMidi: MidiPartMutes = { ...DEFAULT_MIDI_PART_MUTES };
    setStylePartMutes(cleanStyle);
    setMidiPartMutes(cleanMidi);
    audioEngine.setStylePartMutes(cleanStyle);
    audioEngine.setMidiPartMutes(cleanMidi);
    setMelodyStatus('SEMUA MUTE INSTRUMEN DIRESET');
  }, []);

  const handleToggleRecord = useCallback(async () => {
    if (audioEngine.getSnapshot().isRecording) {
      const result = await audioEngine.stopRecording();
      if (result) {
        const link = document.createElement('a');
        link.href = result.url;
        link.download = result.filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(() => URL.revokeObjectURL(result.url), 15000);
        setMelodyStatus('REKAMAN DIUNDUH!');
      } else {
        setMelodyStatus('REKAMAN BERHENTI');
      }
    } else {
      const ok = audioEngine.startRecording();
      setMelodyStatus(ok ? '● MEREKAM AUDIO...' : 'REKAM TIDAK DIDUKUNG');
    }
  }, []);

  const handleChangeMelodyOctave = useCallback((delta: number) => {
    setMelodyOctave((prev) => {
      const next = Math.max(-2, Math.min(2, prev + delta));
      setMelodyStatus(`OKTAF: ${next > 0 ? `+${next}` : next}`);
      return next;
    });
  }, []);

  const handleChangeTempo = useCallback((delta: number) => {
    setTempo((prev) => {
      const next = Math.max(50, Math.min(240, prev + delta));
      audioEngine.setTempo(next);
      return next;
    });
  }, []);

  const handleTapTempo = useCallback(() => {
    const now = performance.now();
    const prevTaps = tapTimesRef.current;
    // Reset sequence if more than 1.5s since last tap
    const filtered = prevTaps.length > 0 && now - prevTaps[prevTaps.length - 1] > 1500 ? [] : prevTaps;
    const nextTaps = [...filtered, now].slice(-4);
    tapTimesRef.current = nextTaps;
    if (nextTaps.length >= 2) {
      let sum = 0;
      for (let i = 1; i < nextTaps.length; i++) {
        sum += nextTaps[i] - nextTaps[i - 1];
      }
      const avgMs = sum / (nextTaps.length - 1);
      if (avgMs >= 240 && avgMs <= 1300) {
        const bpm = Math.max(50, Math.min(240, Math.round(60000 / avgMs)));
        setTempo(bpm);
        audioEngine.setTempo(bpm);
        setMelodyStatus(`TAP: ${bpm} BPM`);
      }
    } else {
      setMelodyStatus('TAP LAGI...');
    }
  }, []);

  const handleChangeTranspose = useCallback((delta: number) => {
    setTranspose((prev) => {
      const next = Math.max(-12, Math.min(12, prev + delta));
      audioEngine.setTranspose(next);
      return next;
    });
  }, []);

  const handleSaveRegistration = useCallback(
    (slotIdx: number) => {
      const snap: RegistrationSlot = {
        styleIdx,
        voiceIdx,
        tempo,
        transpose,
        reverbOn,
        melodyOctave,
        dualVoiceOn,
        voice2Idx,
        leftVoiceOn,
      };
      setRegistrations((prev) => {
        const next = [...prev];
        next[slotIdx] = snap;
        return next;
      });
      setActiveRegIdx(slotIdx);
      setMelodyStatus(`REG ${slotIdx + 1} TERSIMPAN!`);
    },
    [dualVoiceOn, leftVoiceOn, melodyOctave, reverbOn, styleIdx, tempo, transpose, voice2Idx, voiceIdx],
  );

  const handleRecallRegistration = useCallback(
    (slotIdx: number) => {
      const slot = registrations[slotIdx];
      if (!slot) {
        setMelodyStatus(`REG ${slotIdx + 1} KOSONG`);
        return;
      }
      const safeStyleIdx = slot.styleIdx < allStyles.length ? slot.styleIdx : 0;
      const safeVoiceIdx = slot.voiceIdx < VOICES.length ? slot.voiceIdx : 0;
      const safeVoice2Idx =
        typeof slot.voice2Idx === 'number' && slot.voice2Idx < VOICES.length ? slot.voice2Idx : 11;
      const nextDual = Boolean(slot.dualVoiceOn);
      const nextLeft = Boolean(slot.leftVoiceOn);

      audioEngine.initAudioContext();
      setStyleIdx(safeStyleIdx);
      setVoiceIdx(safeVoiceIdx);
      setTempo(slot.tempo);
      setTranspose(slot.transpose);
      setReverbOn(slot.reverbOn);
      setMelodyOctave(slot.melodyOctave);
      setDualVoiceOn(nextDual);
      setVoice2Idx(safeVoice2Idx);
      setLeftVoiceOn(nextLeft);
      setActiveRegIdx(slotIdx);

      audioEngine.styleIdx = safeStyleIdx;
      audioEngine.setVoiceIdx(safeVoiceIdx);
      audioEngine.setDualVoice(nextDual, safeVoice2Idx);
      audioEngine.setTempo(slot.tempo);
      audioEngine.setTranspose(slot.transpose);
      setDspState((prev) => {
        const nextDsp: DspProcessorState = {
          ...prev,
          reverb: { ...prev.reverb, enabled: slot.reverbOn },
        };
        audioEngine.setDspState(nextDsp);
        return nextDsp;
      });
      if (!nextLeft) audioEngine.stopLeftChordVoice();
      setMelodyStatus(`REG ${slotIdx + 1}: ${VOICES[safeVoiceIdx].short.toUpperCase()}`);
    },
    [allStyles.length, registrations],
  );

  const handleChangeMasterVol = useCallback((vol: number) => {
    setMasterVol(vol);
    audioEngine.setMasterVolume(vol);
  }, []);

  const handleChangeStyleVol = useCallback((vol: number) => {
    setStyleVol(vol);
    audioEngine.setStyleVolume(vol);
  }, []);

  const handleChangeMelodyVol = useCallback((vol: number) => {
    setMelodyVol(vol);
    audioEngine.setMelodyVolume(vol);
  }, []);

  const handleChangeSongVol = useCallback((vol: number) => {
    setSongVol(vol);
    audioEngine.setMidiVolume(vol);
  }, []);

  const handleTriggerIntro = useCallback((idx: number) => {
    const res = audioEngine.triggerSection('INTRO', idx);
    if (res.enableSyncStart) setSyncStart(true);
  }, []);

  const handleTriggerMain = useCallback((varIdx: number) => {
    audioEngine.triggerMain(varIdx);
  }, []);

  const handleTriggerFill = useCallback((fillNo: number) => {
    audioEngine.triggerFillType(fillNo);
  }, []);

  const handleTriggerBreak = useCallback(() => {
    audioEngine.triggerBreak();
  }, []);

  const handleTriggerEnding = useCallback((endIdx: number) => {
    audioEngine.triggerSection('ENDING', endIdx);
  }, []);

  const clearChordAdvanceTimer = useCallback(() => {
    if (chordAdvanceTimerRef.current !== null) {
      clearTimeout(chordAdvanceTimerRef.current);
      chordAdvanceTimerRef.current = null;
    }
  }, []);

  const loadNextChordQuestion = useCallback(
    (diff: ChordDifficulty, modeForAudio: ChordGameMode, playSound = true) => {
      clearChordAdvanceTimer();
      const prevQ = chordGameRef.current.question;
      const nextQ = generateChordQuestion(diff, prevQ);
      setChordQuestion(nextQ);
      setChordGameFeedback({ status: 'idle', message: '' });
      if (playSound) {
        audioEngine.playPracticeChord(
          nextQ.root,
          nextQ.type,
          modeForAudio === 'GUESS' ? 'block' : 'arp',
        );
      }
    },
    [clearChordAdvanceTimer],
  );

  const registerChordGameWin = useCallback(() => {
    const cg = chordGameRef.current;
    if (cg.solved) return;
    cg.solved = true;
    clearChordAdvanceTimer();

    const nextStreak = cg.streak + 1;
    const pts = 10 + Math.min(15, (nextStreak - 1) * 3);
    const nextScore = cg.score + pts;

    setChordGameStreak(nextStreak);
    setChordGameScore(nextScore);
    setChordGameFeedback({
      status: 'correct',
      message: `✓ BENAR! ${cg.question.label} (+${pts})`,
    });
    setMelodyStatus(`✓ AKOR BENAR: ${cg.question.label}`);
    audioEngine.playGameFeedback(true);

    const updatedStats: ChordGameStats = {
      bestPlayScore:
        cg.mode === 'PLAY' ? Math.max(cg.stats.bestPlayScore, nextScore) : cg.stats.bestPlayScore,
      bestGuessScore:
        cg.mode === 'GUESS' ? Math.max(cg.stats.bestGuessScore, nextScore) : cg.stats.bestGuessScore,
      bestStreak: Math.max(cg.stats.bestStreak, nextStreak),
    };
    setChordGameStats(updatedStats);
    saveChordGameStats(updatedStats);

    chordAdvanceTimerRef.current = window.setTimeout(() => {
      const latest = chordGameRef.current;
      loadNextChordQuestion(latest.difficulty, latest.mode, true);
    }, 950);
  }, [clearChordAdvanceTimer, loadNextChordQuestion]);

  const handleChangeChordGameMode = useCallback(
    (nextMode: ChordGameMode) => {
      if (nextMode === chordGameRef.current.mode) return;
      clearChordAdvanceTimer();
      setChordGameMode(nextMode);
      setChordGameScore(0);
      setChordGameStreak(0);
      const nextQ = generateChordQuestion(chordGameRef.current.difficulty, chordGameRef.current.question);
      setChordQuestion(nextQ);
      setChordGameFeedback({ status: 'idle', message: '' });
      audioEngine.playPracticeChord(nextQ.root, nextQ.type, nextMode === 'GUESS' ? 'block' : 'arp');
    },
    [clearChordAdvanceTimer],
  );

  const handleCycleChordDifficulty = useCallback(() => {
    const order: ChordDifficulty[] = ['EASY', 'MED', 'PRO'];
    const curIdx = order.indexOf(chordGameRef.current.difficulty);
    const nextDiff = order[(curIdx + 1) % order.length];
    setChordDifficulty(nextDiff);
    loadNextChordQuestion(nextDiff, chordGameRef.current.mode, true);
  }, [loadNextChordQuestion]);

  const handleReplayPracticeChord = useCallback((style: 'block' | 'arp') => {
    const q = chordGameRef.current.question;
    audioEngine.playPracticeChord(q.root, q.type, style);
  }, []);

  const handleSkipChordQuestion = useCallback(() => {
    setChordGameStreak(0);
    loadNextChordQuestion(chordGameRef.current.difficulty, chordGameRef.current.mode, true);
  }, [loadNextChordQuestion]);

  const handleSelectGuessOption = useCallback(
    (optRoot: number, optType: ChordType) => {
      const cg = chordGameRef.current;
      if (cg.solved) return;
      if (optRoot === cg.question.root && optType === cg.question.type) {
        registerChordGameWin();
      } else {
        setChordGameStreak(0);
        setChordGameFeedback({
          status: 'wrong',
          message: '✕ Belum tepat · coba dengar lagi',
          wrongOptionKey: `${optRoot}:${optType}`,
        });
        audioEngine.playGameFeedback(false);
      }
    },
    [registerChordGameWin],
  );

  const handleSwitchLcdTab = useCallback(
    (tab: LcdTab) => {
      setLcdTab(tab);
      if (tab === 'STYLE') setLcdCursorIdx(styleIdx);
      else if (tab === 'VOICE') setLcdCursorIdx(voiceIdx);
      else if (tab === 'SONG') setLcdCursorIdx(0);
      else if (tab === 'CHORD') {
        const cg = chordGameRef.current;
        audioEngine.playPracticeChord(
          cg.question.root,
          cg.question.type,
          cg.mode === 'GUESS' ? 'block' : 'arp',
        );
      }
    },
    [styleIdx, voiceIdx],
  );

  const handleSelectStyle = useCallback(
    (idx: number) => {
      const st = allStyles[idx];
      if (!st) return;
      setStyleIdx(idx);
      setLcdCursorIdx(idx);
      setTempo(st.tempo);
      audioEngine.styleIdx = idx;
      audioEngine.setTempo(st.tempo);
      setLcdTab('HOME');
    },
    [allStyles],
  );

  const handleSelectDockTab = useCallback((tab: DockTab) => {
    setDockVisible((prevVis) => {
      if (prevVis && dockTab === tab) return false;
      return true;
    });
    setDockTab(tab);
  }, [dockTab]);

  const handleLoadChordBookSong = useCallback((song: ChordBookSong) => {
    audioEngine.initAudioContext();
    const safeStyleIdx = song.styleIdx < STYLES.length ? song.styleIdx : 0;
    const safeVoiceIdx = song.voiceIdx < VOICES.length ? song.voiceIdx : 0;
    const parsedStart = parseSimpleChordSymbol(song.startingChord) ?? {
      root: 0,
      type: 'Major' as ChordType,
      label: 'C Major',
    };

    setStyleIdx(safeStyleIdx);
    setVoiceIdx(safeVoiceIdx);
    setTempo(song.tempo);
    setChordLabel(parsedStart.label);
    setLcdCursorIdx(safeStyleIdx);
    setLcdTab('HOME');

    audioEngine.styleIdx = safeStyleIdx;
    audioEngine.setVoiceIdx(safeVoiceIdx);
    audioEngine.setTempo(song.tempo);
    audioEngine.chordRoot = parsedStart.root;
    audioEngine.chordType = parsedStart.type;
    audioEngine.notifyChoirChordChanged(parsedStart.root, parsedStart.type);
    setMelodyStatus(`BUKU CHORD: ${song.title.toUpperCase()}`);
  }, []);

  const handleTriggerChordFromBook = useCallback(
    (root: number, type: ChordType, label: string) => {
      audioEngine.initAudioContext();
      audioEngine.chordRoot = root;
      audioEngine.chordType = type;
      audioEngine.notifyChoirChordChanged(root, type);
      setChordLabel(label);
      const flags = liveFlagsRef.current;
      if (!audioEngine.isPlaying && flags.syncStart && flags.acmp) {
        audioEngine.startArranger();
      } else if (flags.leftVoiceOn) {
        const intervals = getChordIntervals(type);
        audioEngine.startLeftChordVoice(intervals.map((iv) => 48 + root + iv));
        window.setTimeout(() => {
          if (heldChordNotesRef.current.size === 0) {
            audioEngine.stopLeftChordVoice();
          }
        }, 700);
      }
      setMelodyStatus(`CHORD: ${label.toUpperCase()}`);
    },
    [],
  );

  const handleOpenUploadPanel = useCallback(() => {
    setDockVisible(true);
    setDockTab('UPLOAD');
  }, []);

  const handleUploadStyleFiles = useCallback(async (files: FileList) => {
    audioEngine.initAudioContext();
    let lastIdx = -1;
    let lastTempo = 126;
    let loadedCount = 0;
    const newDefs: UploadedStyleDefinition[] = [];

    for (const file of Array.from(files)) {
      try {
        const def = await parseUploadedStyleFile(file);
        const newIdx = audioEngine.registerCustomStyle(def);
        newDefs.push(def);
        lastIdx = newIdx;
        lastTempo = def.tempo;
        loadedCount++;
      } catch {
        setUploadNotice(`Gagal membaca style: ${file.name}`);
      }
    }

    if (loadedCount > 0 && lastIdx >= 0) {
      setUploadedStyleDefs((prev) => [...prev, ...newDefs]);
      setStyleIdx(lastIdx);
      setLcdCursorIdx(lastIdx);
      setTempo(lastTempo);
      audioEngine.styleIdx = lastIdx;
      audioEngine.setTempo(lastTempo);
      setUploadNotice(`Style berhasil diunggah (${loadedCount} file) & tersimpan otomatis!`);
      setLcdTab('HOME');
    }
  }, []);

  const handleDeleteCustomStyle = useCallback(
    (id: string) => {
      // Lindungi Style bawaan agar tidak pernah bisa dihapus
      if (STYLES.some((s) => s.id === id)) return;
      const removedOffset = uploadedStyleDefs.findIndex((d) => d.id === id);
      if (removedOffset === -1) return;
      const removedGlobalIdx = STYLES.length + removedOffset;
      audioEngine.removeCustomStyle(id);
      setUploadedStyleDefs((prev) => prev.filter((d) => d.id !== id));

      setStyleIdx((cur) => {
        let next = cur;
        if (cur === removedGlobalIdx) next = 0;
        else if (cur > removedGlobalIdx) next = cur - 1;
        audioEngine.styleIdx = next;
        const fallbackTempo =
          next < STYLES.length
            ? STYLES[next].tempo
            : uploadedStyleDefs.filter((d) => d.id !== id)[next - STYLES.length]?.tempo ?? STYLES[0].tempo;
        setTempo(fallbackTempo);
        audioEngine.setTempo(fallbackTempo);
        return next;
      });
      setUploadNotice('Style kustom dihapus.');
    },
    [uploadedStyleDefs],
  );

  const handleUploadMidiFiles = useCallback(async (files: FileList) => {
    audioEngine.initAudioContext();
    let lastMidi: ParsedMidiFile | null = null;
    const parsedBatch: ParsedMidiFile[] = [];

    for (const file of Array.from(files)) {
      try {
        const buf = await file.arrayBuffer();
        const parsed = parseStandardMidiBuffer(buf, file.name);
        parsedBatch.push(parsed);
        lastMidi = parsed;
      } catch {
        setUploadNotice(`File MIDI tidak valid: ${file.name}`);
      }
    }

    if (parsedBatch.length > 0 && lastMidi) {
      setMidiList((prev) => [...prev, ...parsedBatch]);
      setActiveMidiId(lastMidi.id);
      audioEngine.loadMidiFile(lastMidi, false);
      const chordTag =
        lastMidi.chords.length > 0
          ? lastMidi.chordSource === 'XF'
            ? `, ${lastMidi.chords.length} chord XF`
            : lastMidi.chordSource === 'TEXT'
              ? `, ${lastMidi.chords.length} chord teks`
              : `, ${lastMidi.chords.length} chord otomatis`
          : '';
      setUploadNotice(
        `MIDI "${lastMidi.name}" siap diputar (${lastMidi.notes.length} nada${chordTag}).`,
      );
    }
  }, []);

  const handleUploadSongFiles = useCallback((files: FileList) => {
    audioEngine.initAudioContext();
    const added: UploadedSongItem[] = [];
    for (const file of Array.from(files)) {
      const url = URL.createObjectURL(file);
      songUrlsRef.current.push(url);
      added.push({
        id: `song-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name.replace(/\.[^.]+$/, ''),
        url,
      });
    }
    if (added.length > 0) {
      const latest = added[added.length - 1];
      setSongList((prev) => [...prev, ...added]);
      setActiveSongId(latest.id);
      setUploadNotice(`Lagu "${latest.name}" siap diputar!`);
    }
  }, []);

  const handleSelectMidi = useCallback((midi: ParsedMidiFile) => {
    setActiveMidiId(midi.id);
    setDockVisible(true);
    setDockTab('UPLOAD');
    audioEngine.loadMidiFile(midi, false);
  }, []);

  const handleTogglePlayMidi = useCallback(() => {
    if (audioEngine.getSnapshot().midiPlaying) {
      audioEngine.pauseMidi();
    } else {
      audioEngine.playMidi();
      setLcdTab((prev) => (prev === 'CHORD' ? prev : 'HOME'));
    }
  }, []);

  const handleStopMidi = useCallback(() => {
    audioEngine.stopMidi();
  }, []);

  const handleSeekMidi = useCallback((sec: number) => {
    audioEngine.seekMidi(sec);
  }, []);

  const handleChangeMidiTempoScale = useCallback((scale: number) => {
    audioEngine.setMidiTempoScale(scale);
  }, []);

  const handleDeleteMidi = useCallback(
    (id: string) => {
      const remaining = midiList.filter((m) => m.id !== id);
      setMidiList(remaining);
      if (activeMidiId === id) {
        audioEngine.stopMidi();
        const next = remaining[0] || null;
        setActiveMidiId(next ? next.id : '');
        if (next) {
          audioEngine.loadMidiFile(next, false);
        }
      }
      setUploadNotice('File MIDI dihapus.');
    },
    [activeMidiId, midiList],
  );

  const handleSelectSong = useCallback((songId: string) => {
    setActiveSongId(songId);
    setDockVisible(true);
    setDockTab('UPLOAD');
  }, []);

  const handleDeleteSong = useCallback(
    (id: string) => {
      const target = songList.find((s) => s.id === id);
      if (target) {
        URL.revokeObjectURL(target.url);
        songUrlsRef.current = songUrlsRef.current.filter((u) => u !== target.url);
      }
      const remaining = songList.filter((s) => s.id !== id);
      setSongList(remaining);
      if (activeSongId === id) {
        setActiveSongId(remaining[0]?.id || '');
      }
      setUploadNotice('File lagu dihapus.');
    },
    [activeSongId, songList],
  );

  const handleTriggerKendangPad = useCallback((pad: KendangPadType) => {
    audioEngine.triggerKendangPad(pad, 1.0);
    setMelodyStatus(`KENDANG: ${pad.toUpperCase()}`);
  }, []);

  const handleSelectVoice = useCallback((idx: number) => {
    if (!VOICES[idx]) return;
    audioEngine.initAudioContext();
    audioEngine.setVoiceIdx(idx);
    setVoiceIdx(idx);
    setLcdCursorIdx(idx);
    // Play a short audition note so the user immediately hears the new voice
    audioEngine.playMelodyTone(67, 0.78);
  }, []);

  const handleStepVoice = useCallback((delta: number) => {
    setVoiceIdx((prev) => {
      const next = (prev + delta + VOICES.length) % VOICES.length;
      audioEngine.initAudioContext();
      audioEngine.setVoiceIdx(next);
      audioEngine.playMelodyTone(67, 0.78);
      setLcdCursorIdx(next);
      return next;
    });
  }, []);

  const handleLoadSongbook = useCallback((idx: number) => {
    const sg = SONGBOOK[idx];
    if (!sg) return;
    const rootIdx = Math.max(0, (NOTE_NAMES as readonly string[]).indexOf(sg.chord));
    setLcdCursorIdx(idx);
    setStyleIdx(sg.styleIdx);
    setVoiceIdx(sg.voiceIdx);
    setTempo(sg.tempo);
    setChordLabel(`${sg.chord} Major`);

    audioEngine.styleIdx = sg.styleIdx;
    audioEngine.setVoiceIdx(sg.voiceIdx);
    audioEngine.setTempo(sg.tempo);
    audioEngine.chordRoot = rootIdx;
    audioEngine.chordType = 'Major';
    audioEngine.notifyChoirChordChanged(rootIdx, 'Major');
    setLcdTab('HOME');
  }, []);

  // ---------- Piano Note On / Note Off ----------
  const handleNoteOn = useCallback((midi: number, zone: KeyZone, velocity = 0.92) => {
    const flags = liveFlagsRef.current;
    const keyToken = `${zone}:${midi}`;
    setPressedKeys((prev) => {
      if (prev.has(keyToken)) return prev;
      const next = new Set(prev);
      next.add(keyToken);
      return next;
    });

    const clampedVel = Math.max(0.22, Math.min(1.0, velocity));

    if (zone === 'CHORD') {
      heldChordNotesRef.current.add(midi);
      const res = evaluateChordFromNotes(heldChordNotesRef.current, flags.fingerMode);
      const inChordGame = flags.lcdTab === 'CHORD';
      if (res) {
        audioEngine.chordRoot = res.root;
        audioEngine.chordType = res.type;
        audioEngine.notifyChoirChordChanged(res.root, res.type);
        setChordLabel(res.label);
        if (!inChordGame && !audioEngine.isPlaying && flags.syncStart && flags.acmp) {
          audioEngine.startArranger();
        }
        if (flags.acmp && (flags.leftVoiceOn || inChordGame)) {
          const intervals = getChordIntervals(res.type);
          const leftMidis = intervals.map((iv) => 48 + res.root + iv);
          audioEngine.startLeftChordVoice(leftMidis);
        }
      }
      audioEngine.setArpHeldChordNotes(Array.from(heldChordNotesRef.current));
      if (!flags.acmp) {
        if (flags.sustainMode || midiPedalDownRef.current) {
          audioEngine.startSustainedMelodyTone(midi, clampedVel * 0.82);
        } else {
          audioEngine.playMelodyTone(midi, clampedVel * 0.82);
        }
      }

      if (inChordGame && !chordGameRef.current.solved) {
        const target = chordGameRef.current.question;
        const matchedDirect = doesHeldNotesMatchChord(
          heldChordNotesRef.current,
          target.root,
          target.type,
        );
        const matchedEvaluated =
          Boolean(res) && res!.root === target.root && res!.type === target.type;
        if (matchedDirect || matchedEvaluated) {
          registerChordGameWin();
        }
      }
    } else {
      const soundedMidi = Math.max(24, Math.min(108, midi + flags.melodyOctave * 12));
      heldMelodyNotesRef.current.add(midi);
      activeMelodySoundedRef.current.set(midi, soundedMidi);
      pedalSustainedNotesRef.current.delete(soundedMidi);
      setMelodyStatus(`NOTE: ${formatMidiName(soundedMidi)}`);

      const arpDrivesMelody =
        flags.arpEnabled && (flags.arpSource === 'MELODY' || flags.arpSource === 'BOTH');
      if (arpDrivesMelody) {
        audioEngine.setArpHeldMelodyNotes(Array.from(activeMelodySoundedRef.current.values()));
      } else if (flags.sustainMode || midiPedalDownRef.current) {
        audioEngine.startSustainedMelodyTone(soundedMidi, clampedVel);
      } else {
        audioEngine.playMelodyTone(soundedMidi, clampedVel);
      }

      if (flags.lcdTab === 'CHORD' && !chordGameRef.current.solved) {
        const target = chordGameRef.current.question;
        if (doesHeldNotesMatchChord(heldMelodyNotesRef.current, target.root, target.type)) {
          registerChordGameWin();
        }
      }
    }
  }, [registerChordGameWin]);

  const handleNoteOff = useCallback((midi: number, zone: KeyZone) => {
    const flags = liveFlagsRef.current;
    const keyToken = `${zone}:${midi}`;
    setPressedKeys((prev) => {
      if (!prev.has(keyToken)) return prev;
      const next = new Set(prev);
      next.delete(keyToken);
      return next;
    });

    if (zone === 'CHORD') {
      heldChordNotesRef.current.delete(midi);
      if (!flags.acmp) audioEngine.stopSustainedMelodyTone(midi);
      if (heldChordNotesRef.current.size > 0) {
        const res = evaluateChordFromNotes(heldChordNotesRef.current, flags.fingerMode);
        if (res) {
          audioEngine.chordRoot = res.root;
          audioEngine.chordType = res.type;
          audioEngine.notifyChoirChordChanged(res.root, res.type);
          setChordLabel(res.label);
          if (flags.acmp && flags.leftVoiceOn) {
            const intervals = getChordIntervals(res.type);
            audioEngine.startLeftChordVoice(intervals.map((iv) => 48 + res.root + iv));
          }
        }
      } else {
        if (flags.leftVoiceOn || flags.lcdTab === 'CHORD') audioEngine.stopLeftChordVoice();
        if (flags.syncStop && audioEngine.isPlaying) {
          audioEngine.stopArranger();
        }
      }
      audioEngine.setArpHeldChordNotes(Array.from(heldChordNotesRef.current));
    } else {
      heldMelodyNotesRef.current.delete(midi);
      const soundedMidi = activeMelodySoundedRef.current.get(midi) ?? midi;
      activeMelodySoundedRef.current.delete(midi);
      audioEngine.setArpHeldMelodyNotes(Array.from(activeMelodySoundedRef.current.values()));
      if (midiPedalDownRef.current) {
        pedalSustainedNotesRef.current.add(soundedMidi);
      } else {
        audioEngine.stopSustainedMelodyTone(soundedMidi);
      }
      if (heldMelodyNotesRef.current.size === 0) {
        setMelodyStatus('READY');
      }
    }
  }, []);

  const handleSetKbMode = useCallback(
    (mode: KeyboardMode) => {
      setKbMode(mode);
      handlePanic();
    },
    [handlePanic],
  );

  const handleConnectWebMidi = useCallback(async () => {
    audioEngine.initAudioContext();
    const status = await webMidiManager.connect({
      onNoteOn: (midi, velocity) => {
        const zone: KeyZone = midi < liveFlagsRef.current.splitPointMidi ? 'CHORD' : 'MELODY';
        handleNoteOn(midi, zone, velocity);
      },
      onNoteOff: (midi) => {
        const zone: KeyZone = midi < liveFlagsRef.current.splitPointMidi ? 'CHORD' : 'MELODY';
        handleNoteOff(midi, zone);
      },
      onSustainPedal: (pressed) => {
        midiPedalDownRef.current = pressed;
        if (!pressed) {
          const activeHeld = new Set(activeMelodySoundedRef.current.values());
          pedalSustainedNotesRef.current.forEach((n) => {
            if (!activeHeld.has(n)) audioEngine.stopSustainedMelodyTone(n);
          });
          pedalSustainedNotesRef.current.clear();
        }
      },
      onPitchBend: (semitones) => {
        audioEngine.setPitchBend(semitones);
      },
      onStatusChange: (nextStatus) => {
        setMidiStatus(nextStatus);
        if (nextStatus.connected) {
          setMelodyStatus(`MIDI: ${nextStatus.deviceNames[0] || 'TERHUBUNG'}`);
        } else if (nextStatus.error) {
          setMelodyStatus('MIDI TIDAK AKTIF');
        }
      },
    });
    if (status.supported && !status.connected && !status.error) {
      setMelodyStatus('COLOK USB/OTG MIDI');
    }
  }, [handleNoteOff, handleNoteOn]);

  // ---------- Global Keyboard Shortcuts & Window Blur ----------
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (manualOpen && e.code === 'Escape') {
        e.preventDefault();
        setManualOpen(false);
        return;
      }

      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') {
        return;
      }

      if (manualOpen) {
        return;
      }

      const { lcdTab: curTab, lcdCursorIdx: curIdx } = liveFlagsRef.current;
      if (curTab === 'STYLE' || curTab === 'VOICE' || curTab === 'SONG') {
        const totalSongs = SONGBOOK.length + midiList.length + songList.length;
        const listLen =
          curTab === 'STYLE'
            ? allStyles.length
            : curTab === 'VOICE'
              ? VOICES.length
              : totalSongs;
        if (listLen > 0) {
          if (e.code === 'ArrowDown') {
            e.preventDefault();
            setLcdCursorIdx((curIdx + 1 + listLen) % listLen);
            return;
          }
          if (e.code === 'ArrowUp') {
            e.preventDefault();
            setLcdCursorIdx((curIdx - 1 + listLen) % listLen);
            return;
          }
          if (e.code === 'Enter') {
            e.preventDefault();
            if (curTab === 'STYLE') {
              handleSelectStyle(curIdx);
            } else if (curTab === 'VOICE') {
              handleSelectVoice(curIdx);
            } else if (curIdx < SONGBOOK.length) {
              handleLoadSongbook(curIdx);
            } else if (curIdx < SONGBOOK.length + midiList.length) {
              const targetMidi = midiList[curIdx - SONGBOOK.length];
              if (targetMidi) handleSelectMidi(targetMidi);
            } else {
              const targetSong = songList[curIdx - SONGBOOK.length - midiList.length];
              if (targetSong) handleSelectSong(targetSong.id);
            }
            return;
          }
        }
      }

      if (e.repeat) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleToggleStartStop();
        return;
      }

      if (e.code === 'Escape') {
        e.preventDefault();
        if (resetConfirmOpen) {
          setResetConfirmOpen(false);
        } else if (choirPanelOpen) {
          setChoirPanelOpen(false);
        } else if (arpPanelOpen) {
          setArpPanelOpen(false);
        } else if (rhythmEditorOpen) {
          setRhythmEditorOpen(false);
        } else if (eqDspOpen) {
          setEqDspOpen(false);
        } else {
          handlePanic();
        }
        return;
      }

      if (e.code === 'Tab') {
        e.preventDefault();
        handleTriggerFill(audioEngine.fillType || 1);
        return;
      }

      if (e.code === 'F1' || e.code === 'F2' || e.code === 'F3' || e.code === 'F4') {
        e.preventDefault();
        const varIdx = parseInt(e.code.slice(1), 10) - 1;
        handleTriggerMain(varIdx);
        return;
      }

      if (e.code === 'F5' || e.code === 'F6' || e.code === 'F7' || e.code === 'F8') {
        e.preventDefault();
        const regIdx = parseInt(e.code.slice(1), 10) - 5;
        handleRecallRegistration(regIdx);
        return;
      }

      if (activeKeyCodesRef.current.has(e.code)) return;

      if (Object.prototype.hasOwnProperty.call(CHORD_KEY_MAP, e.code)) {
        e.preventDefault();
        const midi = CHORD_KEY_MAP[e.code];
        activeKeyCodesRef.current.set(e.code, { midi, zone: 'CHORD' });
        handleNoteOn(midi, 'CHORD');
      } else if (Object.prototype.hasOwnProperty.call(MELODY_KEY_MAP, e.code)) {
        e.preventDefault();
        const midi = MELODY_KEY_MAP[e.code];
        activeKeyCodesRef.current.set(e.code, { midi, zone: 'MELODY' });
        handleNoteOn(midi, 'MELODY');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const info = activeKeyCodesRef.current.get(e.code);
      if (!info) return;
      handleNoteOff(info.midi, info.zone);
      activeKeyCodesRef.current.delete(e.code);
    };

    const onBlur = () => {
      handlePanic();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    allStyles.length,
    handleLoadSongbook,
    handleNoteOff,
    handleNoteOn,
    handlePanic,
    handleRecallRegistration,
    handleSelectMidi,
    handleSelectSong,
    handleSelectStyle,
    handleSelectVoice,
    handleToggleStartStop,
    handleTriggerFill,
    handleTriggerMain,
    eqDspOpen,
    rhythmEditorOpen,
    arpPanelOpen,
    choirPanelOpen,
    resetConfirmOpen,
    manualOpen,
    midiList,
    songList,
  ]);

  const activeCustomStyleId = useMemo(() => {
    if (styleIdx >= STYLES.length) {
      return uploadedStyleDefs[styleIdx - STYLES.length]?.id ?? uploadedStyleDefs[0]?.id ?? null;
    }
    return uploadedStyleDefs[0]?.id ?? null;
  }, [styleIdx, uploadedStyleDefs]);

  const eqDspActive = useMemo(() => {
    const eqEngaged = dspState.eqEnabled && dspState.eqBands.some((g) => Math.abs(g) > 0.05);
    const fxEngaged =
      dspState.dspEnabled &&
      (dspState.reverb.enabled ||
        dspState.delay.enabled ||
        dspState.chorus.enabled ||
        dspState.drive.enabled);
    return eqEngaged || fxEngaged;
  }, [dspState]);

  const sectionLabel = useMemo(() => {
    const letters = ['A', 'B', 'C', 'D'];
    const romans = ['I', 'II', 'III'];
    if (engineSnap.sectionType === 'INTRO') return `INTRO ${romans[engineSnap.subVar] || 'I'}`;
    if (engineSnap.sectionType === 'ENDING') return `END ${romans[engineSnap.subVar] || 'I'}`;
    if (engineSnap.sectionType === 'FILL') return `FILL ${engineSnap.fillType}`;
    if (engineSnap.sectionType === 'BREAK') return 'BREAK';
    return `MAIN ${letters[engineSnap.mainVar] || 'A'}`;
  }, [engineSnap.fillType, engineSnap.mainVar, engineSnap.sectionType, engineSnap.subVar]);

  const practiceGuideMidis = useMemo(() => {
    if (lcdTab !== 'CHORD' || chordGameMode !== 'PLAY' || !chordGuideOn) return undefined;
    const raw = getChordTargetMidis(chordQuestion.root, chordQuestion.type, 36);
    // Keep all guide keys comfortably inside the visible Chord deck (C2=36 .. B3=59)
    return new Set(raw.map((m) => (m > 59 ? m - 12 : m)));
  }, [chordGameMode, chordGuideOn, chordQuestion, lcdTab]);

  return (
    <div
      className="flex flex-col w-full h-[100dvh] border-2 border-[#3b4252] overflow-hidden"
      style={{ background: 'linear-gradient(180deg, #2b313d 0%, #1c2028 45%, #12151b 100%)' }}
    >
      <TopBar
        dockVisible={dockVisible}
        dockTab={dockTab}
        audioReady={engineSnap.audioReady}
        isPlaying={engineSnap.isPlaying}
        beat={engineSnap.beat}
        tempo={tempo}
        isRecording={engineSnap.isRecording}
        eqDspOpen={eqDspOpen}
        eqDspActive={eqDspActive}
        rhythmEditorOpen={rhythmEditorOpen}
        arpOpen={arpPanelOpen}
        arpEnabled={arpState.enabled}
        choirOpen={choirPanelOpen}
        choirEnabled={choirState.enabled}
        manualOpen={manualOpen}
        midiStatus={midiStatus}
        onRequestLandscape={handleRequestLandscape}
        onSelectDockTab={handleSelectDockTab}
        onConnectWebMidi={handleConnectWebMidi}
        onToggleEqDsp={handleToggleEqDsp}
        onToggleRhythmEditor={handleToggleRhythmEditor}
        onToggleArpPanel={handleToggleArpPanel}
        onToggleChoirPanel={handleToggleChoirPanel}
        onToggleManual={() => setManualOpen((prev) => !prev)}
        onToggleRecord={handleToggleRecord}
        onInitAudio={handleInitAudio}
        onPanic={handlePanic}
        onRequestFactoryReset={() => setResetConfirmOpen(true)}
      />

      <div
        className={`workstation-dashboard border-b-2 border-[#0b0d11] shrink-0 items-stretch ${
          dockVisible ? '' : 'hide-dock'
        }`}
        style={{ background: 'linear-gradient(180deg, #252a34 0%, #191d24 100%)' }}
      >
        {/* Left Speaker Grille */}
        <div className="speaker-grille-col speaker-grille-bg border border-[#334155] rounded-[6px] flex flex-col items-center justify-center px-[2px] py-[4px] shadow-[inset_0_2px_6px_rgba(0,0,0,0.7)] min-w-0">
          <span className="speaker-label-vertical text-[7.5px] font-extrabold text-[#94a3b8] tracking-[1px] whitespace-nowrap">
            PWD SX600
          </span>
        </div>

        {/* Left Panel: Style Control */}
        <StyleControlPanel
          acmp={acmp}
          syncStart={syncStart}
          syncStop={syncStop}
          isPlaying={engineSnap.isPlaying}
          sectionType={engineSnap.sectionType}
          subVar={engineSnap.subVar}
          pendingSection={engineSnap.pendingSection}
          tempo={tempo}
          transpose={transpose}
          onToggleAcmp={handleToggleAcmp}
          onToggleSyncStart={handleToggleSyncStart}
          onToggleSyncStop={handleToggleSyncStop}
          onToggleStartStop={handleToggleStartStop}
          onTriggerIntro={handleTriggerIntro}
          onChangeTempo={handleChangeTempo}
          onTapTempo={handleTapTempo}
          onChangeTranspose={handleChangeTranspose}
        />

        {/* Center LCD Screen */}
        <LcdScreen
          lcdTab={lcdTab}
          lcdCursorIdx={lcdCursorIdx}
          chordGameNode={
            <LcdChordGame
              mode={chordGameMode}
              difficulty={chordDifficulty}
              question={chordQuestion}
              score={chordGameScore}
              streak={chordGameStreak}
              stats={chordGameStats}
              guideOn={chordGuideOn}
              detectedChordLabel={chordLabel}
              feedback={chordGameFeedback}
              onChangeMode={handleChangeChordGameMode}
              onCycleDifficulty={handleCycleChordDifficulty}
              onToggleGuide={() => setChordGuideOn((prev) => !prev)}
              onReplayChord={handleReplayPracticeChord}
              onSkipQuestion={handleSkipChordQuestion}
              onSelectGuessOption={handleSelectGuessOption}
            />
          }
          styles={allStyles}
          styleIdx={styleIdx}
          voiceIdx={voiceIdx}
          dualVoiceOn={dualVoiceOn}
          voice2Idx={voice2Idx}
          leftVoiceOn={leftVoiceOn}
          arpEnabled={arpState.enabled}
          arpBadgeText={`ARP ${arpState.rate}`}
          choirEnabled={choirState.enabled}
          sectionLabel={sectionLabel}
          activeRegIdx={activeRegIdx}
          tempo={tempo}
          chordLabel={chordLabel}
          bar={engineSnap.bar}
          beat={engineSnap.beat}
          isPlaying={engineSnap.isPlaying}
          midiPlaying={engineSnap.midiPlaying}
          midiPositionSec={engineSnap.midiPositionSec}
          midiName={engineSnap.midiName}
          midiChordLabel={engineSnap.midiChordLabel}
          midiNextChordLabel={engineSnap.midiNextChordLabel}
          midiChordSource={engineSnap.midiChordSource}
          uploadedMidis={midiList}
          uploadedSongs={songList}
          onSwitchTab={handleSwitchLcdTab}
          onHoverCursor={setLcdCursorIdx}
          onSelectStyle={handleSelectStyle}
          onDeleteCustomStyle={handleDeleteCustomStyle}
          onSelectVoice={handleSelectVoice}
          onLoadSongbook={handleLoadSongbook}
          onSelectUploadedMidi={handleSelectMidi}
          onSelectUploadedSong={handleSelectSong}
          onOpenUploadPanel={handleOpenUploadPanel}
        />

        {/* Triple Dock: Upload Style / MIDI / Song + YouTube Karaoke + Buku Chord */}
        <YoutubePlayerDock
          visible={dockVisible}
          activeTab={dockTab}
          onChangeTab={setDockTab}
          uploadedStylesCount={uploadedStyles.length}
          midiList={midiList}
          activeMidiId={activeMidiId}
          midiPlaying={engineSnap.midiPlaying}
          midiPositionSec={engineSnap.midiPositionSec}
          midiDurationSec={engineSnap.midiDurationSec}
          midiTempoScale={engineSnap.midiTempoScale}
          midiMuteMelody={engineSnap.midiMuteMelody}
          midiPartMutes={midiPartMutes}
          songList={songList}
          activeSongId={activeSongId}
          uploadNotice={uploadNotice}
          masterVol={masterVol}
          songVol={songVol}
          transpose={transpose}
          panicSignal={panicSignal}
          onUploadStyleFiles={handleUploadStyleFiles}
          onUploadMidiFiles={handleUploadMidiFiles}
          onUploadSongFiles={handleUploadSongFiles}
          onSelectMidi={handleSelectMidi}
          onTogglePlayMidi={handleTogglePlayMidi}
          onToggleMidiMuteMelody={handleToggleMidiMuteMelody}
          onToggleMidiPartMute={handleToggleMidiPartMute}
          onStopMidi={handleStopMidi}
          onSeekMidi={handleSeekMidi}
          onChangeMidiTempoScale={handleChangeMidiTempoScale}
          onDeleteMidi={handleDeleteMidi}
          onSelectSong={handleSelectSong}
          onDeleteSong={handleDeleteSong}
          onLoadChordBookSong={handleLoadChordBookSong}
          onTriggerChordFromBook={handleTriggerChordFromBook}
        />

        {/* Right Panel: Main / Fill / End */}
        <MainFillEndPanel
          sectionType={engineSnap.sectionType}
          mainVar={engineSnap.mainVar}
          subVar={engineSnap.subVar}
          fillType={engineSnap.fillType}
          autoFill={autoFill}
          pendingSection={engineSnap.pendingSection}
          onTriggerMain={handleTriggerMain}
          onTriggerFill={handleTriggerFill}
          onToggleAutoFill={handleToggleAutoFill}
          onTriggerBreak={handleTriggerBreak}
          onTriggerEnding={handleTriggerEnding}
        />

        {/* Right Speaker Grille */}
        <div className="speaker-grille-col speaker-grille-bg border border-[#334155] rounded-[6px] flex flex-col items-center justify-center px-[2px] py-[4px] shadow-[inset_0_2px_6px_rgba(0,0,0,0.7)] min-w-0">
          <span className="speaker-label-vertical text-[7.5px] font-extrabold text-[#94a3b8] tracking-[1px] whitespace-nowrap">
            PURWADI
          </span>
        </div>
      </div>

      {/* Keyboard Toolbar + Live Kendang Pads, Voice Quick Strip, and Piano Stage */}
      <KeyboardStage
        kbMode={kbMode}
        fingerMode={fingerMode}
        sustainMode={sustainMode}
        reverbOn={reverbOn}
        leftVoiceOn={leftVoiceOn}
        dualVoiceOn={dualVoiceOn}
        voice2Idx={voice2Idx}
        splitPointMidi={splitPointMidi}
        melodyOctave={melodyOctave}
        registrations={registrations}
        activeRegIdx={activeRegIdx}
        masterVol={masterVol}
        styleVol={styleVol}
        melodyVol={melodyVol}
        songVol={songVol}
        voiceIdx={voiceIdx}
        chordLabel={chordLabel}
        melodyStatus={melodyStatus}
        pressedKeys={pressedKeys}
        guideMidis={practiceGuideMidis}
        onSetKbMode={handleSetKbMode}
        onSetFingerMode={setFingerMode}
        onToggleSustain={handleToggleSustain}
        onToggleReverb={handleToggleReverb}
        onToggleLeftVoice={handleToggleLeftVoice}
        onToggleDualVoice={handleToggleDualVoice}
        onSelectVoice2={handleSelectVoice2}
        onCycleSplitPoint={handleCycleSplitPoint}
        onPitchBend={handlePitchBend}
        onChangeMelodyOctave={handleChangeMelodyOctave}
        onRecallRegistration={handleRecallRegistration}
        onSaveRegistration={handleSaveRegistration}
        onChangeMasterVol={handleChangeMasterVol}
        onChangeStyleVol={handleChangeStyleVol}
        onChangeMelodyVol={handleChangeMelodyVol}
        onChangeSongVol={handleChangeSongVol}
        onQuickSelectVoice={handleSelectVoice}
        onStepVoice={handleStepVoice}
        onTriggerKendangPad={handleTriggerKendangPad}
        eqDspOpen={eqDspOpen}
        eqDspActive={eqDspActive}
        rhythmEditorOpen={rhythmEditorOpen}
        arpOpen={arpPanelOpen}
        arpEnabled={arpState.enabled}
        arpRate={arpState.rate}
        choirOpen={choirPanelOpen}
        choirEnabled={choirState.enabled}
        stylePartMutes={stylePartMutes}
        midiPartMutes={midiPartMutes}
        onToggleStylePartMute={handleToggleStylePartMute}
        onToggleMidiPartMute={handleToggleMidiPartMute}
        onResetPartMutes={handleResetPartMutes}
        onToggleEqDsp={handleToggleEqDsp}
        onToggleRhythmEditor={handleToggleRhythmEditor}
        onToggleArpPanel={handleToggleArpPanel}
        onToggleChoirPanel={handleToggleChoirPanel}
        onQuickToggleArp={handleQuickToggleArp}
        onNoteOn={handleNoteOn}
        onNoteOff={handleNoteOff}
      />

      {/* Master 7-Band Graphic EQ & Digital Sound Effects (DSP) Processor Rack */}
      <MasterEqDspPanel
        open={eqDspOpen}
        dspState={dspState}
        tempo={tempo}
        onChangeDsp={handleChangeDsp}
        onClose={() => setEqDspOpen(false)}
      />

      {/* Rhythm Pattern Editor & Preset Selector for Custom Styles */}
      <RhythmPatternEditorPanel
        open={rhythmEditorOpen}
        customStyles={uploadedStyleDefs}
        activeCustomStyleId={activeCustomStyleId}
        isPlaying={engineSnap.isPlaying}
        activeMainVar={engineSnap.mainVar}
        onSelectCustomStyle={handleSelectCustomStyleById}
        onCreateCustomStyle={handleCreateCustomStyle}
        onUpdateCustomStyle={handleUpdateCustomStyle}
        onDeleteCustomStyle={handleDeleteCustomStyle}
        onSelectVariation={handleTriggerMain}
        onTogglePlayCustomStyle={handleTogglePlayCustomStyle}
        onClose={() => setRhythmEditorOpen(false)}
      />

      {/* Melodic Accompaniment Arpeggiator Pattern Selector & Rate Control */}
      <ArpeggiatorPanel
        open={arpPanelOpen}
        arpState={arpState}
        tempo={tempo}
        chordLabel={chordLabel}
        activeVoiceIdx={voiceIdx}
        onChangeArp={handleChangeArp}
        onClose={() => setArpPanelOpen(false)}
      />

      {/* Synthesized Harmony Backing Choir Generator synced to Chord Progression */}
      <ChoirHarmonyPanel
        open={choirPanelOpen}
        choirState={choirState}
        tempo={tempo}
        transpose={transpose}
        chordLabel={chordLabel}
        midiChordLabel={engineSnap.midiChordLabel}
        onChangeChoir={handleChangeChoir}
        onClose={() => setChoirPanelOpen(false)}
      />

      {/* Illustrated Interactive User Manual (Buku Panduan Manual) */}
      <UserManualModal open={manualOpen} onClose={() => setManualOpen(false)} />

      {/* User Settings Reset Confirmation Modal */}
      {resetConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="resetModalTitle"
          className="fixed inset-0 z-[980] bg-black/70 flex items-center justify-center p-4"
          onClick={() => setResetConfirmOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[395px] bg-[#0b0f18] border border-[#334155] rounded-[8px] shadow-[0_20px_50px_rgba(0,0,0,0.9)] overflow-hidden"
          >
            <div className="flex items-center justify-between px-[14px] py-[10px] bg-[#111827] border-b border-[#1e293b]">
              <h3 id="resetModalTitle" className="text-[13px] font-bold text-[#fde047]">
                Reset Pengaturan Pengguna ke Bawaan?
              </h3>
              <button
                type="button"
                onClick={() => setResetConfirmOpen(false)}
                className="text-[#94a3b8] hover:text-white text-[12px] font-bold cursor-pointer px-[4px]"
              >
                ✕
              </button>
            </div>
            <div className="p-[14px] flex flex-col gap-[12px] text-[12px] text-[#cbd5e1] leading-relaxed">
              <p>
                Hanya setelan pengguna (pilihan aktif Style &amp; Voice, Dual R2, Mode Chord,
                Tempo, Transpose, Oktaf, Titik Split, Volume Mixer, Master EQ &amp; DSP, serta
                Slot Registration Memory) yang akan dikembalikan ke setelan awal.
              </p>
              <div className="bg-[#064e3b]/35 border border-[#10b981]/50 rounded-[5px] px-[10px] py-[7px] text-[11px] text-[#a7f3d0]">
                Style bawaan maupun Custom Style / file unggahan Anda tetap aman dan tidak akan
                dihapus.
              </div>
              <div className="flex items-center justify-end gap-[8px] pt-[4px]">
                <button
                  type="button"
                  onClick={() => setResetConfirmOpen(false)}
                  className="bg-[#1e293b] hover:bg-[#334155] border border-[#475569] text-[#e2e8f0] text-[11px] font-bold px-[12px] py-[6px] rounded-[5px] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleFactoryReset}
                  className="bg-[#d97706] hover:bg-[#f59e0b] border border-[#fde68a] text-white text-[11px] font-bold px-[12px] py-[6px] rounded-[5px] cursor-pointer"
                >
                  Ya, Reset Setelan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
