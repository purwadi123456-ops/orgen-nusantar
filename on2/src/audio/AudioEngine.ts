import {
  ChordType,
  PendingSection,
  SectionType,
  STYLES,
  VOICES,
  VoiceSynthType,
} from '../data/workstationData';
import {
  CustomStepDrum,
  formatMidiChordEvent,
  mapGmDrumToKendang,
  MidiChordSource,
  ParsedMidiFile,
  ParsedMidiNote,
  UploadedStyleDefinition,
} from './midiParser';
import { getChordIntervals } from './parsers';
import {
  DEFAULT_DSP_STATE,
  DspProcessorState,
  EQ_BAND_SPECS,
  ReverbRoomMode,
  sanitizeDspState,
} from './dspPresets';
import {
  ArpeggiatorState,
  buildArpSequence,
  DEFAULT_ARP_STATE,
  getArpStepDurationSec,
  sanitizeArpState,
} from './arpeggiator';
import {
  buildChoirVoicing,
  ChoirState,
  ChoirVoiceAssignment,
  DEFAULT_CHOIR_STATE,
  getVowelSpec,
  mapMidiSuffixToChordType,
  sanitizeChoirState,
} from './choirEngine';

export type KendangPadType = 'tak' | 'dut' | 'dang' | 'thung' | 'ket' | 'gong';

export interface StylePartMutes {
  drums: boolean;
  bass: boolean;
  chord: boolean;
  melody: boolean;
}

export interface MidiPartMutes {
  drums: boolean;
  bass: boolean;
  chord: boolean;
  pad: boolean;
  lead: boolean;
}

export const DEFAULT_STYLE_PART_MUTES: StylePartMutes = {
  drums: false,
  bass: false,
  chord: false,
  melody: false,
};

export const DEFAULT_MIDI_PART_MUTES: MidiPartMutes = {
  drums: false,
  bass: false,
  chord: false,
  pad: false,
  lead: false,
};

export interface ChoirTelemetry {
  active: boolean;
  auditioning: boolean;
  source: 'CHORD' | 'MIDI' | 'IDLE';
  chordRoot: number;
  chordType: ChordType;
  assignments: ChoirVoiceAssignment[];
}

export interface EngineUiSnapshot {
  audioReady: boolean;
  isPlaying: boolean;
  sectionType: SectionType;
  mainVar: number;
  subVar: number;
  fillType: number;
  pendingSection: PendingSection | null;
  bar: number;
  beat: number;
  midiPlaying: boolean;
  midiPositionSec: number;
  midiDurationSec: number;
  midiName: string;
  midiTempoScale: number;
  midiMuteMelody: boolean;
  midiChordLabel: string;
  midiNextChordLabel: string;
  midiChordSource: MidiChordSource;
  isRecording: boolean;
}

interface SustainedVoiceHandle {
  nodes: AudioScheduledSourceNode[];
  pitchOscs?: OscillatorNode[];
  env?: GainNode;
  release: number;
  intervalId?: number;
}

type SnapshotListener = (snapshot: EngineUiSnapshot) => void;

export class OrgenAudioEngine {
  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private analyserTimeBuf: Uint8Array<ArrayBuffer> | null = null;
  private stereoSplitter: ChannelSplitterNode | null = null;
  private leftAnalyser: AnalyserNode | null = null;
  private rightAnalyser: AnalyserNode | null = null;
  private leftTimeBuf: Uint8Array<ArrayBuffer> | null = null;
  private rightTimeBuf: Uint8Array<ArrayBuffer> | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterMixBus: GainNode | null = null;
  private eqInputBus: GainNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];

  // Master & Melody DSP Rack nodes
  private dspState: DspProcessorState = sanitizeDspState(DEFAULT_DSP_STATE);
  private dspFromMelodyGain: GainNode | null = null;
  private dspFromMasterGain: GainNode | null = null;
  private dspInputBus: GainNode | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private reverbSendGain: GainNode | null = null;
  private lastReverbMode: ReverbRoomMode = DEFAULT_DSP_STATE.reverb.mode;
  private lastReverbDecay = DEFAULT_DSP_STATE.reverb.decay;
  private delayNode: DelayNode | null = null;
  private delayFeedbackGain: GainNode | null = null;
  private delayToneFilter: BiquadFilterNode | null = null;
  private delayWetGain: GainNode | null = null;
  private chorusDelayNode: DelayNode | null = null;
  private chorusLfo: OscillatorNode | null = null;
  private chorusLfoDepthGain: GainNode | null = null;
  private chorusWetGain: GainNode | null = null;
  private drivePreGain: GainNode | null = null;
  private driveShaper: WaveShaperNode | null = null;
  private driveToneFilter: BiquadFilterNode | null = null;
  private driveWetGain: GainNode | null = null;

  private styleBus: GainNode | null = null;
  private melodyBus: GainNode | null = null;
  private reverbEnabled = true;
  private midiBus: GainNode | null = null;
  private midiCompressor: DynamicsCompressorNode | null = null;
  private midiPlaybackGate: GainNode | null = null;
  // Shared zero-allocation MIDI instrument filter buses (eliminates per-note BiquadFilter/Panner CPU load!)
  private midiFamilyBass: BiquadFilterNode | null = null;
  private midiFamilyWarm: BiquadFilterNode | null = null;
  private midiFamilyPad: BiquadFilterNode | null = null;
  private midiFamilyLead: BiquadFilterNode | null = null;
  private midiFamilyDrum: GainNode | null = null;
  private midiMuteBassGain: GainNode | null = null;
  private midiMuteWarmGain: GainNode | null = null;
  private midiMutePadGain: GainNode | null = null;
  private midiMuteLeadGain: GainNode | null = null;
  private midiDrumHiHatFilter: BiquadFilterNode | null = null;
  private midiDrumCymbalFilter: BiquadFilterNode | null = null;
  private midiDrumSnareFilter: BiquadFilterNode | null = null;
  private stylePartMutes: StylePartMutes = { ...DEFAULT_STYLE_PART_MUTES };
  private midiPartMutes: MidiPartMutes = { ...DEFAULT_MIDI_PART_MUTES };
  private activeMidiHandles = new Set<{ stop: () => void }>();
  private activeBus: 'style' | 'melody' | 'midi' = 'melody';
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 85;
  private styleVolume = 90;
  private melodyVolume = 100;
  private midiVolume = 85;

  // Live synth & arranger parameters synced from UI
  public styleIdx = 0;
  public voiceIdx = 0;
  public dualVoiceEnabled = false;
  public voice2Idx = 11; // Default R2: Symphony Strings
  public pitchBendSemitones = 0;
  public tempo = STYLES[0].tempo;
  public transpose = 0;
  public acmp = true;
  public autoFill = true;
  public chordRoot = 0;
  public chordType: ChordType = 'Major';

  // Live performance audio recorder
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private isRecording = false;

  // Left-hand chord pad voice (LEFT: ON / OFF)
  private activeLeftChordVoice: { oscs: OscillatorNode[]; env: GainNode } | null = null;

  // Arranger runtime state (Web Audio lookahead clock for jitter-free timing)
  public isPlaying = false;
  public sectionType: SectionType = 'MAIN';
  public mainVar = 0;
  public subVar = 0;
  public fillType = 1;
  public pendingSection: PendingSection | null = null;
  public bar = 1;
  public beat = 0;
  private step16 = 0;
  private timerId: number | null = null;
  private nextStepTimeSec = 0;
  private justStartedArranger = false;
  private justEnteredMainFromTransition = false;

  // Sustained melody voices (array per MIDI key to support Dual Voice R1 + R2)
  private activeSustainedVoices = new Map<number, SustainedVoiceHandle[]>();

  // Uploaded custom styles (.sty / .json)
  private customStyles: UploadedStyleDefinition[] = [];

  // Uploaded MIDI sequencer state (continuous anchored Web Audio timeline + 200ms lookahead)
  private midiFile: ParsedMidiFile | null = null;
  private midiPlaying = false;
  private midiPositionSec = 0;
  private midiAnchorAudioSec = 0;
  private midiAnchorSongSec = 0;
  private midiNextIdx = 0;
  private midiTickTimerId: number | null = null;
  private midiTempoScale = 1.0;
  private midiMuteMelody = false;
  private midiLastUiEmitSec = 0;
  private midiChordIdx = -1;
  private midiChordLabel = '';
  private midiNextChordLabel = '';

  // Melodic accompaniment arpeggiator runtime (Web Audio lookahead clock)
  private arpState: ArpeggiatorState = sanitizeArpState(DEFAULT_ARP_STATE);
  private arpTimerId: number | null = null;
  private arpNextStepTimeSec = 0;
  private arpStepIndex = 0;
  private arpHeldMelodyNotes: number[] = [];
  private arpHeldChordNotes: number[] = [];
  private arpLatchedMelodyNotes: number[] = [];
  private arpChordTriggered = false;
  private arpLastMidi: number | null = null;
  private arpLastStepIdx = -1;

  // Synthesized Harmony Backing Choir runtime (formant-filtered SATB voice-leading)
  private choirState: ChoirState = sanitizeChoirState(DEFAULT_CHOIR_STATE);
  private choirAuditioning = false;
  private choirIsSinging = false;
  private choirActiveSource: 'CHORD' | 'MIDI' | 'IDLE' = 'IDLE';
  private choirActiveChordRoot = 0;
  private choirActiveChordType: ChordType = 'Major';
  private choirAssignments: ChoirVoiceAssignment[] = [];
  private choirLastMidiSig = '';
  private choirVoices: Array<{
    oscSaw: OscillatorNode;
    oscTri: OscillatorNode;
    preFilter: BiquadFilterNode;
    vibLfo: OscillatorNode;
    vibGain: GainNode;
    voiceGain: GainNode;
    panner: StereoPannerNode;
  }> = [];
  private choirInputBus: GainNode | null = null;
  private choirFormantFilters: BiquadFilterNode[] = [];
  private choirFormantGains: GainNode[] = [];
  private choirChestFilter: BiquadFilterNode | null = null;
  private choirChestGain: GainNode | null = null;
  private choirBreathSource: AudioBufferSourceNode | null = null;
  private choirBreathFilter: BiquadFilterNode | null = null;
  private choirBreathGain: GainNode | null = null;
  private choirEnvGain: GainNode | null = null;
  private choirMasterGain: GainNode | null = null;
  private choirMorphTimerId: number | null = null;
  private choirMorphPhase = 0;
  private choirStopTimeoutId: number | null = null;

  private listeners = new Set<SnapshotListener>();

  public subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): EngineUiSnapshot {
    return {
      audioReady: Boolean(this.audioCtx && this.audioCtx.state === 'running'),
      isPlaying: this.isPlaying,
      sectionType: this.sectionType,
      mainVar: this.mainVar,
      subVar: this.subVar,
      fillType: this.fillType,
      pendingSection: this.pendingSection ? { ...this.pendingSection } : null,
      bar: this.bar,
      beat: this.beat,
      midiPlaying: this.midiPlaying,
      midiPositionSec: this.midiPositionSec,
      midiDurationSec: this.midiFile ? this.midiFile.durationSec : 0,
      midiName: this.midiFile ? this.midiFile.name : '',
      midiTempoScale: this.midiTempoScale,
      midiMuteMelody: this.midiMuteMelody,
      midiChordLabel: this.midiChordLabel,
      midiNextChordLabel: this.midiNextChordLabel,
      midiChordSource: this.midiFile ? this.midiFile.chordSource : 'NONE',
      isRecording: this.isRecording,
    };
  }

  public setTranspose(semitones: number): void {
    const clamped = Math.max(-12, Math.min(12, Math.round(semitones)));
    if (this.transpose === clamped) return;
    this.transpose = clamped;
    if (this.midiFile) {
      this.syncMidiChordAt(this.midiPositionSec);
      this.emit();
    }
    if (this.choirIsSinging) {
      this.retuneChoirVoices();
    }
  }

  public setCustomStyles(list: UploadedStyleDefinition[]): void {
    this.customStyles = [...list];
  }

  public registerCustomStyle(styleDef: UploadedStyleDefinition): number {
    this.customStyles.push(styleDef);
    return STYLES.length + this.customStyles.length - 1;
  }

  public removeCustomStyle(id: string): void {
    this.customStyles = this.customStyles.filter((s) => s.id !== id);
    const maxIdx = STYLES.length + this.customStyles.length - 1;
    if (this.styleIdx > maxIdx) {
      this.styleIdx = 0;
    }
  }

  public getCustomStyleByIndex(idx: number): UploadedStyleDefinition | null {
    if (idx < STYLES.length) return null;
    return this.customStyles[idx - STYLES.length] || null;
  }

  public updateCustomStyle(styleDef: UploadedStyleDefinition): void {
    const idx = this.customStyles.findIndex((s) => s.id === styleDef.id);
    if (idx >= 0) {
      this.customStyles[idx] = styleDef;
    } else {
      this.customStyles.push(styleDef);
    }
  }

  public getCurrentStep16(): number {
    if (!this.isPlaying) return -1;
    return (this.step16 + 15) % 16;
  }

  public previewDrumHit(hit: CustomStepDrum, vel = 0.9): void {
    this.initAudioContext();
    this.withBus('style', () => {
      this.triggerCustomDrumHit(hit, vel);
    });
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  private withBus<T>(bus: 'style' | 'melody' | 'midi', fn: () => T): T {
    const prev = this.activeBus;
    this.activeBus = bus;
    try {
      return fn();
    } finally {
      this.activeBus = prev;
    }
  }

  public initAudioContext(): void {
    if (!this.audioCtx) {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      try {
        // 'balanced' gives 2-3x healthier audio buffer margin against mobile/laptop crackles while staying snappy for keys
        this.audioCtx = new AudioContextClass({ latencyHint: 'balanced' });
      } catch {
        this.audioCtx = new AudioContextClass();
      }

      // Gentle master dynamics compressor so strong gamelan + kendang + melody stay punchy & clean
      this.compressor = this.audioCtx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-10, this.audioCtx.currentTime);
      this.compressor.knee.setValueAtTime(14, this.audioCtx.currentTime);
      this.compressor.ratio.setValueAtTime(4, this.audioCtx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.audioCtx.currentTime);
      this.compressor.release.setValueAtTime(0.16, this.audioCtx.currentTime);

      this.masterGain = this.audioCtx.createGain();
      this.masterGain.gain.value = this.volume / 100;

      // 3 Sub-mix balance buses (Style / Melody / MIDI with smooth dedicated limiter)
      this.styleBus = this.audioCtx.createGain();
      this.styleBus.gain.value = this.styleVolume / 100;
      this.melodyBus = this.audioCtx.createGain();
      this.melodyBus.gain.value = this.melodyVolume / 100;
      this.midiBus = this.audioCtx.createGain();
      this.midiBus.gain.value = this.midiVolume / 100;

      // Dedicated smooth bus limiter for multi-track MIDI so dense chords never clip or crackle
      this.midiCompressor = this.audioCtx.createDynamicsCompressor();
      this.midiCompressor.threshold.setValueAtTime(-14, this.audioCtx.currentTime);
      this.midiCompressor.knee.setValueAtTime(16, this.audioCtx.currentTime);
      this.midiCompressor.ratio.setValueAtTime(8, this.audioCtx.currentTime);
      this.midiCompressor.attack.setValueAtTime(0.003, this.audioCtx.currentTime);
      this.midiCompressor.release.setValueAtTime(0.2, this.audioCtx.currentTime);

      this.midiPlaybackGate = this.audioCtx.createGain();
      this.midiPlaybackGate.gain.value = 1;
      this.midiPlaybackGate.connect(this.midiCompressor);
      this.midiCompressor.connect(this.midiBus);

      // Build shared persistent MIDI instrument buses (zero per-note filter allocations!)
      this.midiMuteBassGain = this.audioCtx.createGain();
      this.midiMuteBassGain.gain.value = this.midiPartMutes.bass ? 0 : 1;
      this.midiMuteBassGain.connect(this.midiPlaybackGate);

      this.midiFamilyBass = this.audioCtx.createBiquadFilter();
      this.midiFamilyBass.type = 'lowpass';
      this.midiFamilyBass.frequency.value = 480;
      this.midiFamilyBass.Q.value = 0.7;
      this.midiFamilyBass.connect(this.midiMuteBassGain);

      this.midiMuteWarmGain = this.audioCtx.createGain();
      this.midiMuteWarmGain.gain.value = this.midiPartMutes.chord ? 0 : 1;
      this.midiMuteWarmGain.connect(this.midiPlaybackGate);

      this.midiFamilyWarm = this.audioCtx.createBiquadFilter();
      this.midiFamilyWarm.type = 'lowpass';
      this.midiFamilyWarm.frequency.value = 2400;
      this.midiFamilyWarm.Q.value = 0.6;
      this.midiFamilyWarm.connect(this.midiMuteWarmGain);

      this.midiMutePadGain = this.audioCtx.createGain();
      this.midiMutePadGain.gain.value = this.midiPartMutes.pad ? 0 : 1;
      this.midiMutePadGain.connect(this.midiPlaybackGate);

      this.midiFamilyPad = this.audioCtx.createBiquadFilter();
      this.midiFamilyPad.type = 'lowpass';
      this.midiFamilyPad.frequency.value = 1400;
      this.midiFamilyPad.Q.value = 0.6;
      this.midiFamilyPad.connect(this.midiMutePadGain);

      this.midiMuteLeadGain = this.audioCtx.createGain();
      this.midiMuteLeadGain.gain.value = this.midiPartMutes.lead ? 0 : 1;
      this.midiMuteLeadGain.connect(this.midiPlaybackGate);

      this.midiFamilyLead = this.audioCtx.createBiquadFilter();
      this.midiFamilyLead.type = 'lowpass';
      this.midiFamilyLead.frequency.value = 2900;
      this.midiFamilyLead.Q.value = 0.7;
      this.midiFamilyLead.connect(this.midiMuteLeadGain);

      this.midiFamilyDrum = this.audioCtx.createGain();
      this.midiFamilyDrum.gain.value = this.midiPartMutes.drums ? 0 : 0.92;
      this.midiFamilyDrum.connect(this.midiPlaybackGate);

      this.midiDrumHiHatFilter = this.audioCtx.createBiquadFilter();
      this.midiDrumHiHatFilter.type = 'highpass';
      this.midiDrumHiHatFilter.frequency.value = 7200;
      this.midiDrumHiHatFilter.connect(this.midiFamilyDrum);

      this.midiDrumCymbalFilter = this.audioCtx.createBiquadFilter();
      this.midiDrumCymbalFilter.type = 'bandpass';
      this.midiDrumCymbalFilter.frequency.value = 5200;
      this.midiDrumCymbalFilter.Q.value = 0.9;
      this.midiDrumCymbalFilter.connect(this.midiFamilyDrum);

      this.midiDrumSnareFilter = this.audioCtx.createBiquadFilter();
      this.midiDrumSnareFilter.type = 'bandpass';
      this.midiDrumSnareFilter.frequency.value = 1950;
      this.midiDrumSnareFilter.Q.value = 1.0;
      this.midiDrumSnareFilter.connect(this.midiFamilyDrum);

      // Master mix bus -> EQ input -> 7-Band Master Graphic EQ -> Master Compressor -> Master Gain -> Destination
      this.masterMixBus = this.audioCtx.createGain();
      this.masterMixBus.gain.value = 1;

      this.eqInputBus = this.audioCtx.createGain();
      this.eqInputBus.gain.value = 1;

      this.styleBus.connect(this.masterMixBus);
      this.melodyBus.connect(this.masterMixBus);
      this.midiBus.connect(this.masterMixBus);
      this.masterMixBus.connect(this.eqInputBus);

      // Build 7-Band Master Graphic Equalizer chain (60Hz .. 12kHz)
      this.eqFilters = EQ_BAND_SPECS.map((spec) => {
        const f = this.audioCtx!.createBiquadFilter();
        f.type = spec.type;
        f.frequency.value = spec.freq;
        f.Q.value = spec.q;
        f.gain.value = 0;
        return f;
      });
      let eqChainHead: AudioNode = this.eqInputBus;
      for (const filter of this.eqFilters) {
        eqChainHead.connect(filter);
        eqChainHead = filter;
      }
      eqChainHead.connect(this.compressor);

      // DSP Send Router (click-free crossfade between Melody-only and Full Master DSP)
      this.dspInputBus = this.audioCtx.createGain();
      this.dspInputBus.gain.value = 1;
      this.dspFromMelodyGain = this.audioCtx.createGain();
      this.dspFromMasterGain = this.audioCtx.createGain();
      this.melodyBus.connect(this.dspFromMelodyGain);
      this.masterMixBus.connect(this.dspFromMasterGain);
      this.dspFromMelodyGain.connect(this.dspInputBus);
      this.dspFromMasterGain.connect(this.dspInputBus);

      // 1) DSP Reverb Processor (Room / Stage / Hall / Cathedral)
      try {
        this.reverbConvolver = this.audioCtx.createConvolver();
        this.reverbConvolver.buffer = this.buildReverbImpulse(
          this.audioCtx,
          this.dspState.reverb.mode,
          this.dspState.reverb.decay,
        );
        this.lastReverbMode = this.dspState.reverb.mode;
        this.lastReverbDecay = this.dspState.reverb.decay;
        this.reverbSendGain = this.audioCtx.createGain();
        this.reverbSendGain.gain.value = 0;
        this.dspInputBus.connect(this.reverbSendGain);
        this.reverbSendGain.connect(this.reverbConvolver);
        this.reverbConvolver.connect(this.eqInputBus);
      } catch {
        // Fallback silently if ConvolverNode unsupported
      }

      // 2) DSP Echo / Delay Processor (Analog warm damped feedback loop)
      try {
        this.delayNode = this.audioCtx.createDelay(1.2);
        this.delayNode.delayTime.value = this.dspState.delay.timeMs / 1000;
        this.delayToneFilter = this.audioCtx.createBiquadFilter();
        this.delayToneFilter.type = 'lowpass';
        this.delayToneFilter.frequency.value = 3200;
        this.delayToneFilter.Q.value = 0.6;
        this.delayFeedbackGain = this.audioCtx.createGain();
        this.delayFeedbackGain.gain.value = 0;
        this.delayWetGain = this.audioCtx.createGain();
        this.delayWetGain.gain.value = 0;

        this.dspInputBus.connect(this.delayNode);
        this.delayNode.connect(this.delayToneFilter);
        this.delayToneFilter.connect(this.delayFeedbackGain);
        this.delayFeedbackGain.connect(this.delayNode);
        this.delayToneFilter.connect(this.delayWetGain);
        this.delayWetGain.connect(this.eqInputBus);
      } catch {
        // Fallback silently
      }

      // 3) DSP Chorus / Ensemble Processor (LFO-modulated short delay)
      try {
        this.chorusDelayNode = this.audioCtx.createDelay(0.1);
        this.chorusDelayNode.delayTime.value = 0.018;
        this.chorusLfo = this.audioCtx.createOscillator();
        this.chorusLfo.type = 'sine';
        this.chorusLfo.frequency.value = this.dspState.chorus.rateHz;
        this.chorusLfoDepthGain = this.audioCtx.createGain();
        this.chorusLfoDepthGain.gain.value = 0.0025;
        this.chorusWetGain = this.audioCtx.createGain();
        this.chorusWetGain.gain.value = 0;

        this.chorusLfo.connect(this.chorusLfoDepthGain);
        this.chorusLfoDepthGain.connect(this.chorusDelayNode.delayTime);
        this.chorusLfo.start();

        this.dspInputBus.connect(this.chorusDelayNode);
        this.chorusDelayNode.connect(this.chorusWetGain);
        this.chorusWetGain.connect(this.eqInputBus);
      } catch {
        // Fallback silently
      }

      // 4) DSP Tube Warmth / Overdrive Parallel Harmonic Exciter
      try {
        this.drivePreGain = this.audioCtx.createGain();
        this.drivePreGain.gain.value = 1.4;
        this.driveShaper = this.audioCtx.createWaveShaper();
        this.driveShaper.curve = this.buildWarmDriveCurve(24);
        this.driveShaper.oversample = '2x';
        this.driveToneFilter = this.audioCtx.createBiquadFilter();
        this.driveToneFilter.type = 'lowpass';
        this.driveToneFilter.frequency.value = 4200;
        this.driveToneFilter.Q.value = 0.7;
        this.driveWetGain = this.audioCtx.createGain();
        this.driveWetGain.gain.value = 0;

        this.dspInputBus.connect(this.drivePreGain);
        this.drivePreGain.connect(this.driveShaper);
        this.driveShaper.connect(this.driveToneFilter);
        this.driveToneFilter.connect(this.driveWetGain);
        this.driveWetGain.connect(this.eqInputBus);
      } catch {
        // Fallback silently
      }

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.audioCtx.destination);

      // Real-time Master Spectrum & Stereo L/R Peak Level Analyzers
      try {
        this.masterAnalyser = this.audioCtx.createAnalyser();
        this.masterAnalyser.fftSize = 256;
        this.masterAnalyser.smoothingTimeConstant = 0.78;
        this.masterAnalyser.minDecibels = -85;
        this.masterAnalyser.maxDecibels = -8;
        this.analyserTimeBuf = new Uint8Array(new ArrayBuffer(this.masterAnalyser.fftSize));
        this.masterGain.connect(this.masterAnalyser);

        this.stereoSplitter = this.audioCtx.createChannelSplitter(2);
        this.leftAnalyser = this.audioCtx.createAnalyser();
        this.rightAnalyser = this.audioCtx.createAnalyser();
        this.leftAnalyser.fftSize = 256;
        this.rightAnalyser.fftSize = 256;
        this.leftTimeBuf = new Uint8Array(new ArrayBuffer(this.leftAnalyser.fftSize));
        this.rightTimeBuf = new Uint8Array(new ArrayBuffer(this.rightAnalyser.fftSize));

        this.masterGain.connect(this.stereoSplitter);
        this.stereoSplitter.connect(this.leftAnalyser, 0);
        this.stereoSplitter.connect(this.rightAnalyser, 1);
      } catch {
        this.masterAnalyser = null;
        this.stereoSplitter = null;
        this.leftAnalyser = null;
        this.rightAnalyser = null;
      }

      // Parallel MediaStreamDestination tap for live stage recording (● REC)
      try {
        if (typeof this.audioCtx.createMediaStreamDestination === 'function') {
          this.recordDest = this.audioCtx.createMediaStreamDestination();
          this.masterGain.connect(this.recordDest);
        }
      } catch {
        this.recordDest = null;
      }

      // Apply current EQ & DSP processor state immediately to freshly built nodes
      this.applyDspStateToNodes();

      // Reusable 0.5s white noise buffer for mallet clicks, breath, and kendang skin slaps
      const bufLen = Math.floor(this.audioCtx.sampleRate * 0.5);
      this.noiseBuffer = this.audioCtx.createBuffer(1, bufLen, this.audioCtx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().then(() => this.emit());
    }
    this.emit();
  }

  private get outNode(): AudioNode {
    if (this.activeBus === 'style' && this.styleBus) return this.styleBus;
    if (this.activeBus === 'midi' && this.midiBus) return this.midiBus;
    if (this.melodyBus) return this.melodyBus;
    return this.compressor || this.masterGain!;
  }

  public setMasterVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(100, vol));
    if (this.masterGain && this.audioCtx) {
      this.masterGain.gain.setTargetAtTime(this.volume / 100, this.audioCtx.currentTime, 0.02);
    }
  }

  public setStyleVolume(vol: number): void {
    this.styleVolume = Math.max(0, Math.min(100, vol));
    if (this.styleBus && this.audioCtx) {
      this.styleBus.gain.setTargetAtTime(this.styleVolume / 100, this.audioCtx.currentTime, 0.02);
    }
  }

  public setMelodyVolume(vol: number): void {
    this.melodyVolume = Math.max(0, Math.min(100, vol));
    if (this.melodyBus && this.audioCtx) {
      this.melodyBus.gain.setTargetAtTime(this.melodyVolume / 100, this.audioCtx.currentTime, 0.02);
    }
  }

  public setMidiVolume(vol: number): void {
    this.midiVolume = Math.max(0, Math.min(100, vol));
    if (this.midiBus && this.audioCtx) {
      this.midiBus.gain.setTargetAtTime(this.midiVolume / 100, this.audioCtx.currentTime, 0.02);
    }
  }

  public setReverbEnabled(enabled: boolean): void {
    this.reverbEnabled = enabled;
    this.dspState = {
      ...this.dspState,
      reverb: { ...this.dspState.reverb, enabled },
    };
    this.applyDspStateToNodes();
  }

  public setDspState(next: DspProcessorState): void {
    this.dspState = sanitizeDspState(next);
    this.reverbEnabled = this.dspState.reverb.enabled;
    this.applyDspStateToNodes();
  }

  private buildReverbImpulse(ctx: AudioContext, mode: ReverbRoomMode, decaySec: number): AudioBuffer {
    const sr = ctx.sampleRate;
    const modeConfig: Record<ReverbRoomMode, { preDelayMs: number; damping: number; power: number }> = {
      room: { preDelayMs: 6, damping: 0.62, power: 3.1 },
      stage: { preDelayMs: 14, damping: 0.70, power: 2.7 },
      hall: { preDelayMs: 24, damping: 0.75, power: 2.35 },
      cathedral: { preDelayMs: 38, damping: 0.82, power: 1.95 },
    };
    const cfg = modeConfig[mode];
    const safeDecay = Math.max(0.4, Math.min(3.2, decaySec));
    const revLen = Math.max(Math.floor(sr * 0.35), Math.floor(sr * safeDecay));
    const preDelaySamples = Math.min(revLen - 1, Math.floor(sr * (cfg.preDelayMs / 1000)));
    const impulse = ctx.createBuffer(2, revLen, sr);
    for (let ch = 0; ch < 2; ch++) {
      const buf = impulse.getChannelData(ch);
      let lp = 0;
      const denom = Math.max(1, revLen - preDelaySamples);
      for (let i = preDelaySamples; i < revLen; i++) {
        const t = (i - preDelaySamples) / denom;
        const decay = Math.pow(1 - t, cfg.power);
        const raw = (Math.random() * 2 - 1) * decay;
        lp = lp * cfg.damping + raw * (1 - cfg.damping);
        buf[i] = lp * 0.68;
      }
    }
    return impulse;
  }

  private buildWarmDriveCurve(amountPct: number): Float32Array<ArrayBuffer> {
    const samples = 512;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    const k = 1 + (amountPct / 100) * 14;
    const norm = Math.tanh(k) || 1;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * k) / norm;
    }
    return curve;
  }

  private applyDspStateToNodes(): void {
    if (!this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    const st = this.dspState;

    // 7-Band Master Graphic EQ
    this.eqFilters.forEach((filter, idx) => {
      const targetGain = st.eqEnabled ? st.eqBands[idx] ?? 0 : 0;
      filter.gain.setTargetAtTime(targetGain, now, 0.02);
    });

    // DSP Routing (Melody-only vs Full Master)
    if (this.dspFromMelodyGain && this.dspFromMasterGain) {
      const useMaster = st.dspTarget === 'master';
      this.dspFromMelodyGain.gain.setTargetAtTime(useMaster ? 0 : 1, now, 0.025);
      this.dspFromMasterGain.gain.setTargetAtTime(useMaster ? 1 : 0, now, 0.025);
    }

    // 1) Reverb
    if (this.reverbConvolver && this.reverbSendGain) {
      if (st.reverb.mode !== this.lastReverbMode || Math.abs(st.reverb.decay - this.lastReverbDecay) > 0.05) {
        try {
          this.reverbConvolver.buffer = this.buildReverbImpulse(
            this.audioCtx,
            st.reverb.mode,
            st.reverb.decay,
          );
          this.lastReverbMode = st.reverb.mode;
          this.lastReverbDecay = st.reverb.decay;
        } catch {
          // ignore
        }
      }
      const revActive = st.dspEnabled && st.reverb.enabled;
      const revWet = revActive ? (st.reverb.mix / 100) * (st.dspTarget === 'master' ? 0.38 : 0.56) : 0;
      this.reverbSendGain.gain.setTargetAtTime(revWet, now, 0.03);
    }

    // 2) Echo / Delay
    if (this.delayNode && this.delayFeedbackGain && this.delayWetGain) {
      const delActive = st.dspEnabled && st.delay.enabled;
      this.delayNode.delayTime.setTargetAtTime(st.delay.timeMs / 1000, now, 0.03);
      this.delayFeedbackGain.gain.setTargetAtTime(
        delActive ? Math.min(0.68, (st.delay.feedback / 100) * 0.88) : 0,
        now,
        0.03,
      );
      const delWet = delActive ? (st.delay.mix / 100) * (st.dspTarget === 'master' ? 0.34 : 0.52) : 0;
      this.delayWetGain.gain.setTargetAtTime(delWet, now, 0.03);
    }

    // 3) Chorus / Ensemble
    if (this.chorusLfo && this.chorusLfoDepthGain && this.chorusWetGain) {
      const chActive = st.dspEnabled && st.chorus.enabled;
      this.chorusLfo.frequency.setTargetAtTime(st.chorus.rateHz, now, 0.03);
      this.chorusLfoDepthGain.gain.setTargetAtTime(0.0008 + (st.chorus.depth / 100) * 0.0055, now, 0.03);
      const chWet = chActive ? (st.chorus.mix / 100) * (st.dspTarget === 'master' ? 0.36 : 0.55) : 0;
      this.chorusWetGain.gain.setTargetAtTime(chWet, now, 0.03);
    }

    // 4) Warmth / Overdrive
    if (this.drivePreGain && this.driveShaper && this.driveWetGain) {
      const drActive = st.dspEnabled && st.drive.enabled;
      this.drivePreGain.gain.setTargetAtTime(1 + (st.drive.amount / 100) * 2.8, now, 0.025);
      this.driveShaper.curve = this.buildWarmDriveCurve(st.drive.amount);
      const drWet = drActive ? 0.14 + (st.drive.amount / 100) * 0.34 : 0;
      this.driveWetGain.gain.setTargetAtTime(drWet, now, 0.03);
    }

    // 5) Master Dynamics Compressor
    if (this.compressor) {
      this.compressor.threshold.setTargetAtTime(st.compressor.threshold, now, 0.03);
      this.compressor.ratio.setTargetAtTime(st.compressor.ratio, now, 0.03);
    }
  }

  public getEqFrequencyResponse(freqs: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
    const combinedDb = new Float32Array(new ArrayBuffer(freqs.length * 4));
    if (!this.dspState.eqEnabled || this.eqFilters.length === 0) {
      return combinedDb;
    }
    const mag = new Float32Array(new ArrayBuffer(freqs.length * 4));
    const phase = new Float32Array(new ArrayBuffer(freqs.length * 4));
    for (const filter of this.eqFilters) {
      try {
        filter.getFrequencyResponse(freqs, mag, phase);
        for (let i = 0; i < freqs.length; i++) {
          const m = Math.max(1e-5, mag[i]);
          combinedDb[i] += 20 * Math.log10(m);
        }
      } catch {
        // ignore if unsupported
      }
    }
    return combinedDb;
  }

  public getSpectrumData(binsOut: Uint8Array<ArrayBuffer>): number {
    if (!this.masterAnalyser || !this.audioCtx || this.audioCtx.state !== 'running') {
      binsOut.fill(0);
      return 0;
    }
    this.masterAnalyser.getByteFrequencyData(binsOut);
    if (!this.analyserTimeBuf) return 0;
    this.masterAnalyser.getByteTimeDomainData(this.analyserTimeBuf);
    let peak = 0;
    for (let i = 0; i < this.analyserTimeBuf.length; i++) {
      const v = Math.abs(this.analyserTimeBuf[i] - 128) / 128;
      if (v > peak) peak = v;
    }
    return Math.min(1, peak * 1.35);
  }

  public getStereoLevels(): { left: number; right: number; leftClip: boolean; rightClip: boolean } {
    if (
      !this.audioCtx ||
      this.audioCtx.state !== 'running' ||
      !this.leftAnalyser ||
      !this.rightAnalyser ||
      !this.leftTimeBuf ||
      !this.rightTimeBuf
    ) {
      return { left: 0, right: 0, leftClip: false, rightClip: false };
    }

    const measureChannel = (analyser: AnalyserNode, buf: Uint8Array<ArrayBuffer>) => {
      analyser.getByteTimeDomainData(buf);
      let peak = 0;
      let sumSq = 0;
      for (let i = 0; i < buf.length; i++) {
        const s = (buf[i] - 128) / 128;
        const a = Math.abs(s);
        if (a > peak) peak = a;
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / buf.length);
      const blended = peak * 0.58 + rms * 0.85;
      if (blended < 0.0025) return { level: 0, clip: false };
      const db = 20 * Math.log10(Math.min(1.15, blended));
      // Map -46 dB .. 0 dB onto 0 .. 1 for smooth studio VU ballistics
      const norm = Math.max(0, Math.min(1, (db + 46) / 46));
      return { level: norm, clip: peak >= 0.96 };
    };

    const l = measureChannel(this.leftAnalyser, this.leftTimeBuf);
    const r = measureChannel(this.rightAnalyser, this.rightTimeBuf);
    return { left: l.level, right: r.level, leftClip: l.clip, rightClip: r.clip };
  }

  public setVoiceIdx(idx: number): void {
    if (idx < 0 || idx >= VOICES.length) return;
    this.voiceIdx = idx;
    // Immediately clear any lingering sustained voices so newly played notes reflect the new voice cleanly
    this.stopAllSustainedVoices();
  }

  public setDualVoice(enabled: boolean, secondIdx?: number): void {
    this.dualVoiceEnabled = enabled;
    if (typeof secondIdx === 'number' && secondIdx >= 0 && secondIdx < VOICES.length) {
      this.voice2Idx = secondIdx;
    }
    this.stopAllSustainedVoices();
  }

  public setPitchBend(semitones: number): void {
    const clamped = Math.max(-2, Math.min(2, semitones));
    this.pitchBendSemitones = clamped;
    if (!this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    const cents = clamped * 100;
    this.activeSustainedVoices.forEach((handles) => {
      handles.forEach((h) => {
        h.pitchOscs?.forEach((osc) => {
          try {
            osc.detune.setTargetAtTime(cents, now, 0.015);
          } catch {
            // ignore
          }
        });
      });
    });
  }

  public setMidiMuteMelody(mute: boolean): void {
    this.midiMuteMelody = mute;
    this.emit();
  }

  public startRecording(): boolean {
    this.initAudioContext();
    if (!this.recordDest || typeof MediaRecorder === 'undefined' || this.isRecording) {
      return false;
    }
    try {
      this.recordedChunks = [];
      const mimeTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
      const supportedMime = mimeTypes.find((m) => MediaRecorder.isTypeSupported(m));
      const recorder = supportedMime
        ? new MediaRecorder(this.recordDest.stream, { mimeType: supportedMime })
        : new MediaRecorder(this.recordDest.stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          this.recordedChunks.push(ev.data);
        }
      };
      recorder.start(250);
      this.mediaRecorder = recorder;
      this.isRecording = true;
      this.emit();
      return true;
    } catch {
      this.isRecording = false;
      this.mediaRecorder = null;
      this.emit();
      return false;
    }
  }

  public stopRecording(): Promise<{ url: string; filename: string } | null> {
    return new Promise((resolve) => {
      const rec = this.mediaRecorder;
      if (!rec || !this.isRecording) {
        this.isRecording = false;
        this.emit();
        resolve(null);
        return;
      }
      rec.onstop = () => {
        const mime = rec.mimeType || 'audio/webm';
        const ext = mime.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(this.recordedChunks, { type: mime });
        this.recordedChunks = [];
        this.mediaRecorder = null;
        this.isRecording = false;
        this.emit();
        if (blob.size === 0) {
          resolve(null);
          return;
        }
        const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
        resolve({
          url: URL.createObjectURL(blob),
          filename: `orgen-nusantara-${stamp}.${ext}`,
        });
      };
      try {
        rec.stop();
      } catch {
        this.isRecording = false;
        this.mediaRecorder = null;
        this.emit();
        resolve(null);
      }
    });
  }

  /** Warm Left-hand Strings/Pad chord voice when LEFT: ON (sounds chord alongside ACMP!) */
  public startLeftChordVoice(notesMidi: number[]): void {
    this.initAudioContext();
    if (!this.audioCtx || notesMidi.length === 0) return;
    this.stopLeftChordVoice();
    this.withBus('melody', () => {
      if (!this.audioCtx) return;
      const now = this.audioCtx.currentTime;
      const env = this.audioCtx.createGain();
      const filter = this.audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1450, now);
      filter.Q.setValueAtTime(0.7, now);

      env.gain.setValueAtTime(0.0005, now);
      env.gain.linearRampToValueAtTime(0.16, now + 0.065);

      filter.connect(env);
      env.connect(this.outNode);

      const oscs: OscillatorNode[] = [];
      notesMidi.slice(0, 4).forEach((m) => {
        if (!this.audioCtx) return;
        const freq = this.midiToFreq(m, true);
        const o1 = this.audioCtx.createOscillator();
        const o2 = this.audioCtx.createOscillator();
        o1.type = 'triangle';
        o2.type = 'sawtooth';
        o1.frequency.setValueAtTime(freq, now);
        o2.frequency.setValueAtTime(freq * 1.003, now);
        const o2g = this.audioCtx.createGain();
        o2g.gain.setValueAtTime(0.28, now);
        o1.connect(filter);
        o2.connect(o2g);
        o2g.connect(filter);
        o1.start(now);
        o2.start(now);
        oscs.push(o1, o2);
      });

      this.activeLeftChordVoice = { oscs, env };
    });
  }

  public stopLeftChordVoice(): void {
    const cur = this.activeLeftChordVoice;
    if (!cur) return;
    this.activeLeftChordVoice = null;
    if (!this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    try {
      cur.env.gain.cancelScheduledValues(now);
      cur.env.gain.setTargetAtTime(0.0004, now, 0.055);
      cur.oscs.forEach((o) => {
        try {
          o.stop(now + 0.24);
        } catch {
          // ignore
        }
      });
    } catch {
      // ignore
    }
  }

  private midiToFreq(midi: number, useTranspose = true): number {
    const bend = this.activeBus === 'melody' ? this.pitchBendSemitones : 0;
    return 440 * Math.pow(2, (midi + (useTranspose ? this.transpose : 0) + bend - 69) / 12);
  }

  private triggerNoiseBurst(
    now: number,
    dur: number,
    filterFreq: number,
    q: number,
    gainVal: number,
    filterType: BiquadFilterType = 'bandpass',
  ): void {
    if (!this.audioCtx || !this.noiseBuffer) return;
    const src = this.audioCtx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.audioCtx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(filterFreq, now);
    flt.Q.setValueAtTime(q, now);
    const g = this.audioCtx.createGain();
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.outNode);
    src.onended = () => {
      try {
        src.disconnect();
        flt.disconnect();
        g.disconnect();
      } catch {
        // ignore
      }
    };
    src.start(now);
    src.stop(now + dur + 0.01);
  }

  // ============================================================================
  // ETHNIC JAVANESE & NUSANTARA MELODIC VOICES (DISTINCT SOUND FOR ALL 15)
  // ============================================================================

  /** 1. Suling Bambu Nusantara — breathy bamboo flute with pitch slide & vibrato */
  private playFluteTone(midi: number, vel = 0.85, dur = 0.95): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.melody) return;
    const now = this.audioCtx.currentTime;
    const freq = this.midiToFreq(midi);

    const o1 = this.audioCtx.createOscillator();
    const o2 = this.audioCtx.createOscillator();
    const o2Gain = this.audioCtx.createGain();
    const vib = this.audioCtx.createOscillator();
    const vibG = this.audioCtx.createGain();
    const filter = this.audioCtx.createBiquadFilter();
    const env = this.audioCtx.createGain();

    o1.type = 'sine';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(freq * 0.975, now);
    o1.frequency.exponentialRampToValueAtTime(freq, now + 0.065);
    o2.frequency.setValueAtTime(freq * 2, now);
    o2Gain.gain.setValueAtTime(0.16, now);

    vib.type = 'sine';
    vib.frequency.setValueAtTime(5.3, now);
    vibG.gain.setValueAtTime(0.001, now);
    vibG.gain.linearRampToValueAtTime(freq * 0.012, now + 0.24);
    vib.connect(vibG);
    vibG.connect(o1.frequency);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2800, now);

    env.gain.setValueAtTime(0.0008, now);
    env.gain.linearRampToValueAtTime(0.29 * vel, now + 0.065);
    env.gain.setTargetAtTime(0.21 * vel, now + 0.14, 0.12);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    o1.connect(filter);
    o2.connect(o2Gain);
    o2Gain.connect(filter);
    filter.connect(env);
    env.connect(this.outNode);

    // Soft bamboo breath chiff
    this.triggerNoiseBurst(now, 0.11, freq * 2.2, 3.0, 0.09 * vel, 'bandpass');

    o1.start(now);
    o2.start(now);
    vib.start(now);
    o1.stop(now + dur + 0.03);
    o2.stop(now + dur + 0.03);
    vib.stop(now + dur + 0.03);
  }

  /** 2. Tenor Saxophone Expressive */
  private playSaxophoneTone(midi: number, vel = 0.85, dur = 0.95): void {
    if (!this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    const freq = this.midiToFreq(midi);

    const o1 = this.audioCtx.createOscillator();
    const o2 = this.audioCtx.createOscillator();
    const o2Gain = this.audioCtx.createGain();
    const vib = this.audioCtx.createOscillator();
    const vibGain = this.audioCtx.createGain();
    const filter = this.audioCtx.createBiquadFilter();
    const env = this.audioCtx.createGain();

    o1.type = 'sawtooth';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(freq * 0.985, now);
    o1.frequency.exponentialRampToValueAtTime(freq, now + 0.06);
    o2.frequency.setValueAtTime(freq * 0.5, now);
    o2Gain.gain.setValueAtTime(0.3, now);

    vib.type = 'sine';
    vib.frequency.setValueAtTime(5.6, now);
    vibGain.gain.setValueAtTime(0.001, now);
    vibGain.gain.linearRampToValueAtTime(freq * 0.013, now + 0.22);
    vibGain.gain.exponentialRampToValueAtTime(0.0005, now + dur);
    vib.connect(vibGain);
    vibGain.connect(o1.frequency);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq * 1.35, now);
    filter.frequency.linearRampToValueAtTime(freq * 2.6, now + 0.12);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.65, now + dur);
    filter.Q.setValueAtTime(1.45, now);

    env.gain.setValueAtTime(0.0008, now);
    env.gain.linearRampToValueAtTime(0.32 * vel, now + 0.05);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    o1.connect(filter);
    o2.connect(o2Gain);
    o2Gain.connect(filter);
    filter.connect(env);
    env.connect(this.outNode);

    o1.start(now);
    o2.start(now);
    vib.start(now);
    o1.stop(now + dur + 0.03);
    o2.stop(now + dur + 0.03);
    vib.stop(now + dur + 0.03);
  }

  /** 3. Saron Barung Jawa — strengthened authentic bronze metallophone with ombak shimmer & mallet click */
  public playSaronTone(midi: number, vel = 0.9, dur = 1.25): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.melody) return;
    const now = this.audioCtx.currentTime;
    const freq = this.midiToFreq(midi);

    // Paired bronze fundamental (pengisep + pengumbang ombak beating ~3.2 Hz)
    const f1 = this.audioCtx.createOscillator();
    const f2 = this.audioCtx.createOscillator();
    const f2Gain = this.audioCtx.createGain();
    // Classic Javanese bronze bar inharmonic overtones (2.756x and 5.404x)
    const p1 = this.audioCtx.createOscillator();
    const p1Gain = this.audioCtx.createGain();
    const p2 = this.audioCtx.createOscillator();
    const p2Gain = this.audioCtx.createGain();

    const bodyFilter = this.audioCtx.createBiquadFilter();
    const env = this.audioCtx.createGain();

    f1.type = 'sine';
    f2.type = 'sine';
    f1.frequency.setValueAtTime(freq, now);
    f2.frequency.setValueAtTime(freq + 3.2, now);
    f2Gain.gain.setValueAtTime(0.55, now);

    p1.type = 'triangle';
    p1.frequency.setValueAtTime(freq * 2.756, now);
    p1Gain.gain.setValueAtTime(0.32, now);
    p1Gain.gain.exponentialRampToValueAtTime(0.008, now + Math.min(0.45, dur * 0.5));

    p2.type = 'sine';
    p2.frequency.setValueAtTime(freq * 5.404, now);
    p2Gain.gain.setValueAtTime(0.14, now);
    p2Gain.gain.exponentialRampToValueAtTime(0.002, now + 0.14);

    bodyFilter.type = 'peaking';
    bodyFilter.frequency.setValueAtTime(freq * 2.2, now);
    bodyFilter.Q.setValueAtTime(1.6, now);
    bodyFilter.gain.setValueAtTime(3.5, now);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.32 * vel, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.12 * vel, now + 0.28);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    f1.connect(bodyFilter);
    f2.connect(f2Gain);
    f2Gain.connect(bodyFilter);
    p1.connect(p1Gain);
    p1Gain.connect(bodyFilter);
    p2.connect(p2Gain);
    p2Gain.connect(bodyFilter);
    bodyFilter.connect(env);
    env.connect(this.outNode);

    // Crisp wooden mallet (tabuh saron) strike transient
    this.triggerNoiseBurst(now, 0.018, Math.min(4800, freq * 3.8), 2.5, 0.18 * vel, 'bandpass');

    f1.start(now);
    f2.start(now);
    p1.start(now);
    p2.start(now);
    f1.stop(now + dur + 0.03);
    f2.stop(now + dur + 0.03);
    p1.stop(now + dur + 0.03);
    p2.stop(now + dur + 0.03);
  }

  /** 4. Bonang Penerus Jawa — high bronze kettle-gong chime with rounded padded mallet attack */
  public playBonangTone(midi: number, vel = 0.88, dur = 1.0): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.melody) return;
    const now = this.audioCtx.currentTime;
    const freq = this.midiToFreq(midi + 12);

    const o1 = this.audioCtx.createOscillator();
    const o2 = this.audioCtx.createOscillator();
    const o2Gain = this.audioCtx.createGain();
    const o3 = this.audioCtx.createOscillator();
    const o3Gain = this.audioCtx.createGain();
    const env = this.audioCtx.createGain();

    o1.type = 'sine';
    o1.frequency.setValueAtTime(freq, now);
    o2.type = 'sine';
    o2.frequency.setValueAtTime(freq * 2.015, now);
    o2Gain.gain.setValueAtTime(0.32, now);
    o2Gain.gain.exponentialRampToValueAtTime(0.01, now + dur * 0.65);

    o3.type = 'triangle';
    o3.frequency.setValueAtTime(freq * 3.04, now);
    o3Gain.gain.setValueAtTime(0.16, now);
    o3Gain.gain.exponentialRampToValueAtTime(0.002, now + 0.2);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.34 * vel, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    o1.connect(env);
    o2.connect(o2Gain);
    o2Gain.connect(env);
    o3.connect(o3Gain);
    o3Gain.connect(env);
    env.connect(this.outNode);

    // Soft cloth-wrapped bonang mallet thump
    this.triggerNoiseBurst(now, 0.022, 1300, 1.8, 0.1 * vel, 'bandpass');

    o1.start(now);
    o2.start(now);
    o3.start(now);
    o1.stop(now + dur + 0.03);
    o2.stop(now + dur + 0.03);
    o3.stop(now + dur + 0.03);
  }

  /** 5. Siter Kecapi Jawa — bright metallic plucked double-string zither */
  public playSiterTone(midi: number, vel = 0.85, dur = 1.05): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.melody) return;
    const now = this.audioCtx.currentTime;
    const freq = this.midiToFreq(midi);

    const o1 = this.audioCtx.createOscillator();
    const o2 = this.audioCtx.createOscillator();
    const o2Gain = this.audioCtx.createGain();
    const filter = this.audioCtx.createBiquadFilter();
    const env = this.audioCtx.createGain();

    o1.type = 'sawtooth';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(freq, now);
    o2.frequency.setValueAtTime(freq * 2.004, now);
    o2Gain.gain.setValueAtTime(0.36, now);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(Math.min(5500, freq * 4.5), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(850, freq * 1.6), now + 0.35);
    filter.Q.setValueAtTime(1.6, now);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.32 * vel, now + 0.003);
    env.gain.exponentialRampToValueAtTime(0.07 * vel, now + 0.25);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    o1.connect(filter);
    o2.connect(o2Gain);
    o2Gain.connect(filter);
    filter.connect(env);
    env.connect(this.outNode);

    // Thumbnail pluck ping
    this.triggerNoiseBurst(now, 0.012, 4200, 3.0, 0.14 * vel, 'highpass');

    o1.start(now);
    o2.start(now);
    o1.stop(now + dur + 0.03);
    o2.stop(now + dur + 0.03);
  }

  /** 6. Rebab Gesek Jawa — expressive nasal bowed string with wide vibrato */
  public playRebabTone(midi: number, vel = 0.85, dur = 1.15): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.melody) return;
    const now = this.audioCtx.currentTime;
    const freq = this.midiToFreq(midi);

    const osc = this.audioCtx.createOscillator();
    const vib = this.audioCtx.createOscillator();
    const vibG = this.audioCtx.createGain();
    const formant = this.audioCtx.createBiquadFilter();
    const lp = this.audioCtx.createBiquadFilter();
    const env = this.audioCtx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq * 0.96, now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.09);

    vib.type = 'sine';
    vib.frequency.setValueAtTime(6.0, now);
    vibG.gain.setValueAtTime(0.001, now);
    vibG.gain.linearRampToValueAtTime(freq * 0.019, now + 0.25);
    vib.connect(vibG);
    vibG.connect(osc.frequency);

    formant.type = 'peaking';
    formant.frequency.setValueAtTime(1350, now);
    formant.Q.setValueAtTime(2.6, now);
    formant.gain.setValueAtTime(5.0, now);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2050, now);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.2 * vel, now + 0.13);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(formant);
    formant.connect(lp);
    lp.connect(env);
    env.connect(this.outNode);

    osc.start(now);
    vib.start(now);
    osc.stop(now + dur + 0.03);
    vib.stop(now + dur + 0.03);
  }

  /**
   * 7. Angklung Bambu Jawa Barat — single hollow bamboo tube knock ("centok")
   * Models twin octave-tuned carved bamboo tubes (tabung besar f0 + tabung kecil 2*f0)
   * hitting the slotted bamboo base frame (tabung dasar) with a crisp dry wooden clack.
   */
  public playAngklungStrike(
    midi: number,
    vel = 0.88,
    delaySec = 0,
    ringDur = 0.18,
  ): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.melody) return;
    const t = this.audioCtx.currentTime + delaySec;
    const v = velClamp(vel);
    const freq = this.midiToFreq(midi);
    // Subtle organic bamboo tube micro-detune per strike
    const jitter = 1 + (Math.random() - 0.5) * 0.004;

    // 1) Tabung Besar (Fundamental hollow bamboo tube)
    const tube1 = this.audioCtx.createOscillator();
    const tube1Env = this.audioCtx.createGain();
    tube1.type = 'sine';
    tube1.frequency.setValueAtTime(freq * jitter, t);
    tube1Env.gain.setValueAtTime(0.0006, t);
    tube1Env.gain.linearRampToValueAtTime(0.32 * v, t + 0.004);
    tube1Env.gain.exponentialRampToValueAtTime(0.0008, t + ringDur);

    // 2) Tabung Kecil (Octave hollow bamboo tube — signature bright Angklung Sunda double-tube voice)
    const tube2 = this.audioCtx.createOscillator();
    const tube2Env = this.audioCtx.createGain();
    tube2.type = 'sine';
    tube2.frequency.setValueAtTime(freq * 2.004 * jitter, t);
    tube2Env.gain.setValueAtTime(0.0006, t);
    tube2Env.gain.linearRampToValueAtTime(0.24 * v, t + 0.003);
    tube2Env.gain.exponentialRampToValueAtTime(0.0008, t + ringDur * 0.82);

    // 3) Cylindrical hollow bamboo cavity overtone (brief woody "pong" resonance)
    const cavity = this.audioCtx.createOscillator();
    const cavityEnv = this.audioCtx.createGain();
    cavity.type = 'sine';
    cavity.frequency.setValueAtTime(freq * 3.015 * jitter, t);
    cavityEnv.gain.setValueAtTime(0.0006, t);
    cavityEnv.gain.linearRampToValueAtTime(0.055 * v, t + 0.002);
    cavityEnv.gain.exponentialRampToValueAtTime(0.0005, t + 0.045);

    // 4) Bamboo-on-bamboo slot impact ("klok / tuk" wooden knock transient)
    const knock = this.audioCtx.createOscillator();
    const knockFilter = this.audioCtx.createBiquadFilter();
    const knockEnv = this.audioCtx.createGain();
    knock.type = 'triangle';
    const knockHi = Math.min(1850, Math.max(880, freq * 2.5));
    const knockLo = Math.min(920, Math.max(460, freq * 1.35));
    knock.frequency.setValueAtTime(knockHi, t);
    knock.frequency.exponentialRampToValueAtTime(knockLo, t + 0.014);
    knockFilter.type = 'bandpass';
    knockFilter.frequency.setValueAtTime(1450, t);
    knockFilter.Q.setValueAtTime(1.8, t);
    knockEnv.gain.setValueAtTime(0.001, t);
    knockEnv.gain.linearRampToValueAtTime(0.2 * v, t + 0.0015);
    knockEnv.gain.exponentialRampToValueAtTime(0.0008, t + 0.019);

    // Warm hollow wood lowpass smoothing
    const woodBus = this.audioCtx.createBiquadFilter();
    woodBus.type = 'lowpass';
    woodBus.frequency.setValueAtTime(4400, t);

    tube1.connect(tube1Env);
    tube1Env.connect(woodBus);
    tube2.connect(tube2Env);
    tube2Env.connect(woodBus);
    cavity.connect(cavityEnv);
    cavityEnv.connect(woodBus);
    woodBus.connect(this.outNode);

    knock.connect(knockFilter);
    knockFilter.connect(knockEnv);
    knockEnv.connect(this.outNode);

    // Dry bamboo frame clack burst
    this.triggerNoiseBurst(t, 0.013, 2350 + Math.random() * 550, 3.0, 0.15 * v, 'bandpass');

    tube1.start(t);
    tube2.start(t);
    cavity.start(t);
    knock.start(t);
    tube1.stop(t + ringDur + 0.02);
    tube2.stop(t + ringDur + 0.02);
    cavity.stop(t + 0.06);
    knock.stop(t + 0.026);
  }

  /**
   * 7b. Angklung Sunda "Kurulung" (One-shot authentic shaken bamboo rattle)
   * Fires discrete alternating left-right bamboo knocks (~16 strikes/sec) with natural decay.
   */
  private playAngklungTone(midi: number, vel = 0.88): void {
    if (!this.audioCtx) return;
    const strikePattern: Array<{ t: number; v: number; d: number }> = [
      { t: 0.0, v: 1.0, d: 0.19 },
      { t: 0.056, v: 0.72, d: 0.16 },
      { t: 0.114, v: 0.9, d: 0.17 },
      { t: 0.174, v: 0.68, d: 0.16 },
      { t: 0.236, v: 0.82, d: 0.17 },
      { t: 0.3, v: 0.62, d: 0.16 },
      { t: 0.366, v: 0.7, d: 0.17 },
      { t: 0.436, v: 0.48, d: 0.19 },
      { t: 0.51, v: 0.34, d: 0.24 },
    ];
    strikePattern.forEach((st, idx) => {
      const microJitter = idx === 0 ? 0 : (Math.random() - 0.5) * 0.005;
      this.playAngklungStrike(midi, vel * st.v, Math.max(0, st.t + microJitter), st.d);
    });
  }

  /** Angklung Pengiring (West Javanese multi-unit bamboo chord accompaniment: centok or kurulung) */
  private playAngklungChordShake(notesMidi: number[], strikes = 2, vel = 0.62): void {
    if (!this.audioCtx || notesMidi.length === 0) return;
    const perNoteVel = vel / Math.sqrt(notesMidi.length);
    notesMidi.forEach((m, noteIdx) => {
      const playerSpread = noteIdx * 0.008 + Math.random() * 0.004;
      for (let k = 0; k < strikes; k++) {
        const alt = k % 2 === 0 ? 1.0 : 0.74;
        const fade = strikes > 2 ? Math.pow(0.86, k) : 1.0;
        const tOffset = playerSpread + k * 0.058 + (k > 0 ? (Math.random() - 0.5) * 0.004 : 0);
        const ring = k === strikes - 1 ? 0.18 : 0.14;
        this.playAngklungStrike(m, perNoteVel * alt * fade, Math.max(0, tOffset), ring);
      }
    });
  }

  /** Calung / Gambang Bambu Sunda — struck hollow bamboo xylophone tube */
  private playCalungTone(midi: number, vel = 0.74, dur = 0.25): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.melody) return;
    const now = this.audioCtx.currentTime;
    const freq = this.midiToFreq(midi);

    const o1 = this.audioCtx.createOscillator();
    const o2 = this.audioCtx.createOscillator();
    const o2Gain = this.audioCtx.createGain();
    const env = this.audioCtx.createGain();

    o1.type = 'sine';
    o1.frequency.setValueAtTime(freq, now);
    o2.type = 'sine';
    o2.frequency.setValueAtTime(freq * 2.01, now);
    o2Gain.gain.setValueAtTime(0.22, now);
    o2Gain.gain.exponentialRampToValueAtTime(0.004, now + 0.08);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.32 * vel, now + 0.003);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    o1.connect(env);
    o2.connect(o2Gain);
    o2Gain.connect(env);
    env.connect(this.outNode);

    // Crisp bamboo mallet knock
    this.triggerNoiseBurst(now, 0.014, 1750, 2.4, 0.18 * vel, 'bandpass');

    o1.start(now);
    o2.start(now);
    o1.stop(now + dur + 0.02);
    o2.stop(now + dur + 0.02);
  }

  /** Bass Bambu Arumba Sunda — thick hollow bamboo bass tube struck with padded mallet */
  private playAngklungBass(midi: number, vel = 0.9, dur = 0.3): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.bass) return;
    const now = this.audioCtx.currentTime;
    const freq = this.midiToFreq(midi);

    const f1 = this.audioCtx.createOscillator();
    const f2 = this.audioCtx.createOscillator();
    const f2Gain = this.audioCtx.createGain();
    const env = this.audioCtx.createGain();

    f1.type = 'sine';
    f1.frequency.setValueAtTime(freq * 1.015, now);
    f1.frequency.exponentialRampToValueAtTime(freq, now + 0.025);

    // Hollow bamboo bass second harmonic
    f2.type = 'sine';
    f2.frequency.setValueAtTime(freq * 2, now);
    f2Gain.gain.setValueAtTime(0.26, now);
    f2Gain.gain.exponentialRampToValueAtTime(0.005, now + dur * 0.55);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.42 * vel, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    f1.connect(env);
    f2.connect(f2Gain);
    f2Gain.connect(env);
    env.connect(this.outNode);

    // Soft padded mallet wooden thud on thick bamboo tube
    this.triggerNoiseBurst(now, 0.022, 360, 1.6, 0.18 * vel, 'bandpass');

    f1.start(now);
    f2.start(now);
    f1.stop(now + dur + 0.02);
    f2.stop(now + dur + 0.02);
  }

  /** 8 & 9. Gitar Cak (high crisp) & Gitar Cuk (warm woody nylon) Keroncong */
  private playKeroncongPluck(midi: number, isCak: boolean, vel = 0.85): void {
    if (!this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    const freq = this.midiToFreq(isCak ? midi + 12 : midi);
    const dur = isCak ? 0.34 : 0.48;

    const o1 = this.audioCtx.createOscillator();
    const o2 = this.audioCtx.createOscillator();
    const o2Gain = this.audioCtx.createGain();
    const filter = this.audioCtx.createBiquadFilter();
    const env = this.audioCtx.createGain();

    o1.type = isCak ? 'sawtooth' : 'triangle';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(freq, now);
    o2.frequency.setValueAtTime(freq * (isCak ? 2 : 3), now);
    o2Gain.gain.setValueAtTime(isCak ? 0.3 : 0.18, now);

    filter.type = isCak ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(isCak ? 3200 : 1450, now);
    filter.frequency.exponentialRampToValueAtTime(isCak ? 1600 : 650, now + dur);
    filter.Q.setValueAtTime(isCak ? 1.4 : 1.1, now);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime((isCak ? 0.28 : 0.34) * vel, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    o1.connect(filter);
    o2.connect(o2Gain);
    o2Gain.connect(filter);
    filter.connect(env);
    env.connect(this.outNode);

    this.triggerNoiseBurst(now, 0.014, isCak ? 3800 : 1700, 2.0, 0.12 * vel, 'bandpass');

    o1.start(now);
    o2.start(now);
    o1.stop(now + dur + 0.02);
    o2.stop(now + dur + 0.02);
  }

  /** 10. Concert Grand Piano — crisp hammer strike + multi-harmonic brightness decay */
  private playPianoTone(midi: number, vel = 0.85, dur = 1.3): void {
    if (!this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    const freq = this.midiToFreq(midi);

    const o1 = this.audioCtx.createOscillator();
    const o2 = this.audioCtx.createOscillator();
    const o3 = this.audioCtx.createOscillator();
    const o2Gain = this.audioCtx.createGain();
    const o3Gain = this.audioCtx.createGain();
    const filter = this.audioCtx.createBiquadFilter();
    const env = this.audioCtx.createGain();

    o1.type = 'triangle';
    o2.type = 'sine';
    o3.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq, now);
    o2.frequency.setValueAtTime(freq * 2, now);
    o3.frequency.setValueAtTime(freq * 3, now);

    o2Gain.gain.setValueAtTime(0.35, now);
    o3Gain.gain.setValueAtTime(0.14, now);
    o3Gain.gain.exponentialRampToValueAtTime(0.005, now + 0.32);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(6800, freq * 7), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(700, freq * 1.8), now + 0.6);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.34 * vel, now + 0.005);
    env.gain.exponentialRampToValueAtTime(0.11 * vel, now + 0.35);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    o1.connect(filter);
    o2.connect(o2Gain);
    o2Gain.connect(filter);
    o3.connect(o3Gain);
    o3Gain.connect(filter);
    filter.connect(env);
    env.connect(this.outNode);

    this.triggerNoiseBurst(now, 0.012, 2200, 1.5, 0.09 * vel, 'lowpass');

    o1.start(now);
    o2.start(now);
    o3.start(now);
    o1.stop(now + dur + 0.03);
    o2.stop(now + dur + 0.03);
    o3.stop(now + dur + 0.03);
  }

  /** 11. DX7 Sweet E.Piano — true FM bell-tine synthesis */
  private playEPianoTone(midi: number, vel = 0.85, dur = 1.25): void {
    if (!this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    const freq = this.midiToFreq(midi);

    const carrier = this.audioCtx.createOscillator();
    const mod = this.audioCtx.createOscillator();
    const modGain = this.audioCtx.createGain();
    const tine = this.audioCtx.createOscillator();
    const tineGain = this.audioCtx.createGain();
    const env = this.audioCtx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, now);

    // Classic DX7 14:1 / 7:1 crystalline tine FM modulation
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 7, now);
    modGain.gain.setValueAtTime(freq * 2.4 * vel, now);
    modGain.gain.exponentialRampToValueAtTime(0.5, now + 0.24);
    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    tine.type = 'sine';
    tine.frequency.setValueAtTime(freq * 2.002, now);
    tineGain.gain.setValueAtTime(0.18, now);
    tineGain.gain.exponentialRampToValueAtTime(0.002, now + 0.55);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.32 * vel, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    carrier.connect(env);
    tine.connect(tineGain);
    tineGain.connect(env);
    env.connect(this.outNode);

    carrier.start(now);
    mod.start(now);
    tine.start(now);
    carrier.stop(now + dur + 0.03);
    mod.stop(now + dur + 0.03);
    tine.stop(now + dur + 0.03);
  }

  /** 12. Live! Symphony Strings — lush detuned sawtooth ensemble with slow swell */
  private playStringsTone(midi: number, vel = 0.85, dur = 1.25): void {
    if (!this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    const freq = this.midiToFreq(midi);

    const o1 = this.audioCtx.createOscillator();
    const o2 = this.audioCtx.createOscillator();
    const o3 = this.audioCtx.createOscillator();
    const filter = this.audioCtx.createBiquadFilter();
    const env = this.audioCtx.createGain();

    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    o3.type = 'triangle';
    o1.frequency.setValueAtTime(freq * 0.996, now);
    o2.frequency.setValueAtTime(freq * 1.004, now);
    o3.frequency.setValueAtTime(freq * 2, now);

    const o3Gain = this.audioCtx.createGain();
    o3Gain.gain.setValueAtTime(0.22, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1650, now);
    filter.frequency.linearRampToValueAtTime(2400, now + 0.25);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.22 * vel, now + 0.16);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    o1.connect(filter);
    o2.connect(filter);
    o3.connect(o3Gain);
    o3Gain.connect(filter);
    filter.connect(env);
    env.connect(this.outNode);

    o1.start(now);
    o2.start(now);
    o3.start(now);
    o1.stop(now + dur + 0.03);
    o2.stop(now + dur + 0.03);
    o3.stop(now + dur + 0.03);
  }

  /** 13. Dynamic Brass Section — punchy brassy horn filter bloom */
  private playBrassTone(midi: number, vel = 0.85, dur = 0.85): void {
    if (!this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    const freq = this.midiToFreq(midi);

    const o1 = this.audioCtx.createOscillator();
    const o2 = this.audioCtx.createOscillator();
    const filter = this.audioCtx.createBiquadFilter();
    const env = this.audioCtx.createGain();

    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq, now);
    o2.frequency.setValueAtTime(freq * 1.005, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(550, now);
    filter.frequency.exponentialRampToValueAtTime(3800, now + 0.065);
    filter.frequency.exponentialRampToValueAtTime(1400, now + dur);
    filter.Q.setValueAtTime(2.2, now);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.26 * vel, now + 0.035);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    o1.connect(filter);
    o2.connect(filter);
    filter.connect(env);
    env.connect(this.outNode);

    o1.start(now);
    o2.start(now);
    o1.stop(now + dur + 0.03);
    o2.stop(now + dur + 0.03);
  }

  /** 14. Saw Synth Lead Koplo — cutting resonant synth lead with sub-square */
  private playSynthLeadTone(midi: number, vel = 0.85, dur = 0.8): void {
    if (!this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    const freq = this.midiToFreq(midi);

    const o1 = this.audioCtx.createOscillator();
    const o2 = this.audioCtx.createOscillator();
    const o2Gain = this.audioCtx.createGain();
    const filter = this.audioCtx.createBiquadFilter();
    const env = this.audioCtx.createGain();

    o1.type = 'sawtooth';
    o2.type = 'square';
    o1.frequency.setValueAtTime(freq * 1.003, now);
    o2.frequency.setValueAtTime(freq * 0.5, now);
    o2Gain.gain.setValueAtTime(0.32, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(4600, now);
    filter.frequency.exponentialRampToValueAtTime(1800, now + dur);
    filter.Q.setValueAtTime(4.2, now);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.24 * vel, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    o1.connect(filter);
    o2.connect(o2Gain);
    o2Gain.connect(filter);
    filter.connect(env);
    env.connect(this.outNode);

    o1.start(now);
    o2.start(now);
    o1.stop(now + dur + 0.03);
    o2.stop(now + dur + 0.03);
  }

  private dispatchSingleVoiceTone(type: VoiceSynthType, midi: number, velocity: number): void {
    switch (type) {
      case 'perc': {
        const mod = midi % 7;
        if (mod === 0) this.playKendangDang(velocity);
        else if (mod === 1) this.playKendangTak(velocity);
        else if (mod === 2) this.playKetipungDut(velocity);
        else if (mod === 3) this.playKendangCiblonThung(velocity);
        else if (mod === 4) this.playKendangCiblonSlap(velocity);
        else if (mod === 5) this.playKendangDung(velocity);
        else this.playGong(velocity);
        return;
      }
      case 'flute':
        this.playFluteTone(midi, velocity);
        return;
      case 'saxophone':
        this.playSaxophoneTone(midi, velocity);
        return;
      case 'saron':
        this.playSaronTone(midi, velocity, 1.3);
        return;
      case 'bonang':
        this.playBonangTone(midi, velocity, 1.0);
        return;
      case 'siter':
        this.playSiterTone(midi, velocity, 1.05);
        return;
      case 'rebab':
        this.playRebabTone(midi, velocity, 1.15);
        return;
      case 'angklung':
        this.playAngklungTone(midi, velocity);
        return;
      case 'pluck_high':
        this.playKeroncongPluck(midi, true, velocity);
        return;
      case 'pluck_mid':
        this.playKeroncongPluck(midi, false, velocity);
        return;
      case 'piano':
        this.playPianoTone(midi, velocity);
        return;
      case 'epiano':
        this.playEPianoTone(midi, velocity);
        return;
      case 'strings':
        this.playStringsTone(midi, velocity);
        return;
      case 'brass':
        this.playBrassTone(midi, velocity);
        return;
      case 'lead':
        this.playSynthLeadTone(midi, velocity);
        return;
    }
  }

  /** Unified dispatcher for all 15 voices (supports Dual Voice Layer RIGHT 1 + RIGHT 2!) */
  public playMelodyTone(midi: number, velocity = 0.85): void {
    this.initAudioContext();
    if (!this.audioCtx) return;
    this.withBus('melody', () => {
      const v1 = VOICES[this.voiceIdx];
      this.dispatchSingleVoiceTone(v1.type, midi, velocity);
      if (this.dualVoiceEnabled && this.voice2Idx !== this.voiceIdx && VOICES[this.voice2Idx]) {
        const v2 = VOICES[this.voice2Idx];
        this.dispatchSingleVoiceTone(v2.type, midi, velocity * 0.56);
      }
    });
  }

  private createSingleSustainedHandle(
    voiceType: VoiceSynthType,
    midi: number,
    velocity: number,
  ): SustainedVoiceHandle | null {
    if (!this.audioCtx) return null;
    // Percussive/plucked instruments naturally play their full resonant decay envelope
    if (
      voiceType === 'perc' ||
      voiceType === 'saron' ||
      voiceType === 'bonang' ||
      voiceType === 'siter' ||
      voiceType === 'pluck_high' ||
      voiceType === 'pluck_mid'
    ) {
      this.withBus('melody', () => this.dispatchSingleVoiceTone(voiceType, midi, velocity));
      return null;
    }

    // Authentic Angklung Sunda sustained HOLD mode: continuous discrete bamboo kurulung shake!
    if (voiceType === 'angklung') {
      this.withBus('melody', () => this.playAngklungStrike(midi, velocity, 0, 0.19));
      let stroke = 1;
      const intervalId = window.setInterval(() => {
        const altVel = stroke % 2 === 1 ? 0.68 : 0.92;
        const humanOffset = Math.random() * 0.006;
        this.withBus('melody', () =>
          this.playAngklungStrike(midi, velocity * altVel, humanOffset, 0.17),
        );
        stroke++;
      }, 60);
      return { nodes: [], release: 0.16, intervalId };
    }

    this.activeBus = 'melody';
    const now = this.audioCtx.currentTime;
    // Base frequency without pitch bend so osc.detune smoothly tracks live pitchBendSemitones
    const freq = 440 * Math.pow(2, (midi + this.transpose - 69) / 12);
    const o1 = this.audioCtx.createOscillator();
    const o2 = this.audioCtx.createOscillator();
    const o2Gain = this.audioCtx.createGain();
    const filter = this.audioCtx.createBiquadFilter();
    const env = this.audioCtx.createGain();
    const nodes: AudioScheduledSourceNode[] = [o1, o2];
    const pitchOscs: OscillatorNode[] = [o1, o2];

    const initialCents = this.pitchBendSemitones * 100;
    o1.detune.setValueAtTime(initialCents, now);
    o2.detune.setValueAtTime(initialCents, now);

    let peak = 0.25 * velocity;
    let attack = 0.04;
    let release = 0.16;

    if (voiceType === 'saxophone') {
      o1.type = 'sawtooth';
      o2.type = 'triangle';
      o1.frequency.setValueAtTime(freq * 0.99, now);
      o1.frequency.exponentialRampToValueAtTime(freq, now + 0.055);
      o2.frequency.setValueAtTime(freq * 0.5, now);
      o2Gain.gain.setValueAtTime(0.28, now);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq * 2.1, now);
      filter.Q.setValueAtTime(1.4, now);
      const vib = this.audioCtx.createOscillator();
      const vibG = this.audioCtx.createGain();
      vib.type = 'sine';
      vib.frequency.setValueAtTime(5.5, now);
      vibG.gain.setValueAtTime(freq * 0.012, now);
      vib.connect(vibG);
      vibG.connect(o1.frequency);
      vib.start(now);
      nodes.push(vib);
      attack = 0.05;
      peak = 0.29 * velocity;
    } else if (voiceType === 'flute') {
      o1.type = 'sine';
      o2.type = 'triangle';
      o1.frequency.setValueAtTime(freq * 0.982, now);
      o1.frequency.exponentialRampToValueAtTime(freq, now + 0.06);
      o2.frequency.setValueAtTime(freq * 2, now);
      o2Gain.gain.setValueAtTime(0.16, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2600, now);
      const vib = this.audioCtx.createOscillator();
      const vibG = this.audioCtx.createGain();
      vib.type = 'sine';
      vib.frequency.setValueAtTime(5.2, now);
      vibG.gain.setValueAtTime(freq * 0.011, now);
      vib.connect(vibG);
      vibG.connect(o1.frequency);
      vib.start(now);
      nodes.push(vib);
      this.triggerNoiseBurst(now, 0.1, freq * 2.2, 3.0, 0.08 * velClamp(velocity), 'bandpass');
      attack = 0.065;
      peak = 0.27 * velocity;
    } else if (voiceType === 'rebab') {
      o1.type = 'sawtooth';
      o2.type = 'triangle';
      o1.frequency.setValueAtTime(freq * 0.97, now);
      o1.frequency.exponentialRampToValueAtTime(freq, now + 0.09);
      o2.frequency.setValueAtTime(freq, now);
      o2Gain.gain.setValueAtTime(0.2, now);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.Q.setValueAtTime(2.6, now);
      const vib = this.audioCtx.createOscillator();
      const vibG = this.audioCtx.createGain();
      vib.type = 'sine';
      vib.frequency.setValueAtTime(6.0, now);
      vibG.gain.setValueAtTime(freq * 0.018, now);
      vib.connect(vibG);
      vibG.connect(o1.frequency);
      vib.start(now);
      nodes.push(vib);
      attack = 0.12;
      peak = 0.24 * velocity;
      release = 0.22;
    } else if (voiceType === 'strings') {
      o1.type = 'sawtooth';
      o2.type = 'sawtooth';
      o1.frequency.setValueAtTime(freq * 0.996, now);
      o2.frequency.setValueAtTime(freq * 1.004, now);
      o2Gain.gain.setValueAtTime(0.85, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2100, now);
      attack = 0.15;
      peak = 0.2 * velocity;
      release = 0.28;
    } else if (voiceType === 'brass') {
      o1.type = 'sawtooth';
      o2.type = 'sawtooth';
      o1.frequency.setValueAtTime(freq, now);
      o2.frequency.setValueAtTime(freq * 1.005, now);
      o2Gain.gain.setValueAtTime(0.8, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(600, now);
      filter.frequency.exponentialRampToValueAtTime(3400, now + 0.08);
      filter.Q.setValueAtTime(2.0, now);
      attack = 0.035;
      peak = 0.23 * velocity;
    } else if (voiceType === 'lead') {
      o1.type = 'sawtooth';
      o2.type = 'square';
      o1.frequency.setValueAtTime(freq * 1.003, now);
      o2.frequency.setValueAtTime(freq * 0.5, now);
      o2Gain.gain.setValueAtTime(0.35, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(4200, now);
      filter.Q.setValueAtTime(4.0, now);
      attack = 0.012;
      peak = 0.22 * velocity;
    } else if (voiceType === 'epiano') {
      o1.type = 'sine';
      o2.type = 'sine';
      o1.frequency.setValueAtTime(freq, now);
      o2.frequency.setValueAtTime(freq * 2.002, now);
      o2Gain.gain.setValueAtTime(0.24, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3400, now);
      const fm = this.audioCtx.createOscillator();
      const fmG = this.audioCtx.createGain();
      fm.type = 'sine';
      fm.frequency.setValueAtTime(freq * 7, now);
      fmG.gain.setValueAtTime(freq * 2.0, now);
      fmG.gain.exponentialRampToValueAtTime(1, now + 0.25);
      fm.connect(fmG);
      fmG.connect(o1.frequency);
      fm.start(now);
      nodes.push(fm);
      attack = 0.008;
      peak = 0.28 * velocity;
    } else {
      // piano sustained
      o1.type = 'triangle';
      o2.type = 'sine';
      o1.frequency.setValueAtTime(freq, now);
      o2.frequency.setValueAtTime(freq * 2, now);
      o2Gain.gain.setValueAtTime(0.32, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3200, now);
      attack = 0.008;
      peak = 0.28 * velocity;
    }

    env.gain.setValueAtTime(0.0005, now);
    env.gain.linearRampToValueAtTime(peak, now + attack);
    o1.connect(filter);
    o2.connect(o2Gain);
    o2Gain.connect(filter);
    filter.connect(env);
    env.connect(this.outNode);
    o1.start(now);
    o2.start(now);

    return { nodes, pitchOscs, env, release };
  }

  // ---------- Sustained Melody Synthesis (HOLD Mode — Distinct Per Voice + Dual R1/R2 + Live Pitch Bend!) ----------
  public startSustainedMelodyTone(midi: number, velocity = 0.85): void {
    this.initAudioContext();
    this.stopSustainedMelodyTone(midi);
    if (!this.audioCtx) return;

    const handles: SustainedVoiceHandle[] = [];
    const h1 = this.createSingleSustainedHandle(VOICES[this.voiceIdx].type, midi, velocity);
    if (h1) handles.push(h1);

    if (this.dualVoiceEnabled && this.voice2Idx !== this.voiceIdx && VOICES[this.voice2Idx]) {
      const h2 = this.createSingleSustainedHandle(
        VOICES[this.voice2Idx].type,
        midi,
        velocity * 0.56,
      );
      if (h2) handles.push(h2);
    }

    if (handles.length > 0) {
      this.activeSustainedVoices.set(midi, handles);
    }
  }

  public stopSustainedMelodyTone(midi: number): void {
    const handles = this.activeSustainedVoices.get(midi);
    if (!handles) return;
    handles.forEach((v) => {
      if (v.intervalId !== undefined) {
        clearInterval(v.intervalId);
      }
      if (v.env && this.audioCtx) {
        const now = this.audioCtx.currentTime;
        const rel = v.release || 0.14;
        try {
          v.env.gain.cancelScheduledValues(now);
          v.env.gain.setTargetAtTime(0.0004, now, rel / 4);
          v.nodes.forEach((n) => n.stop(now + rel + 0.05));
        } catch {
          // ignore already stopped nodes
        }
      }
    });
    this.activeSustainedVoices.delete(midi);
  }

  public stopAllSustainedVoices(): void {
    Array.from(this.activeSustainedVoices.keys()).forEach((m) => this.stopSustainedMelodyTone(m));
  }

  // ============================================================================
  // STRENGTHENED KENDANG DANGDUT, KETIPUNG, KENDANG CIBLON & GAMELAN PERCUSSION
  // Clear, punchy, speaker-audible TAK • DUT • DANG • THUNG • KET • DUNG
  // ============================================================================

  /** Direct public trigger for hardware Kendang Pads (TAK / DUT / DANG / THUNG / KET / GONG) */
  public triggerKendangPad(pad: KendangPadType, vel = 1.0): void {
    this.initAudioContext();
    if (!this.audioCtx) return;
    this.withBus('melody', () => {
      switch (pad) {
        case 'tak':
          this.playKendangTak(vel);
          break;
        case 'dut':
          this.playKetipungDut(vel);
          break;
        case 'dang':
          this.playKendangDang(vel);
          break;
        case 'thung':
          this.playKendangCiblonThung(vel);
          break;
        case 'ket':
          this.playKendangCiblonSlap(vel);
          break;
        case 'gong':
          this.playGong(vel);
          break;
      }
    });
  }

  /** Kendang Dangdut Bass ("DUNG") — warm resonant low membrane punch calibrated to mix cleanly with bass */
  private playKendangDung(vel = 1.0): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.drums) return;
    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const harm = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    const harmGain = this.audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(168, now);
    osc.frequency.exponentialRampToValueAtTime(66, now + 0.11);
    osc.frequency.exponentialRampToValueAtTime(54, now + 0.25);

    // 2nd harmonic so DUNG cuts cleanly on phone & laptop speakers too
    harm.type = 'triangle';
    harm.frequency.setValueAtTime(320, now);
    harm.frequency.exponentialRampToValueAtTime(132, now + 0.12);
    harmGain.gain.setValueAtTime(0.001, now);
    harmGain.gain.linearRampToValueAtTime(0.24 * vel, now + 0.004);
    harmGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.54 * vel, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

    osc.connect(gain);
    harm.connect(harmGain);
    harmGain.connect(this.outNode);
    gain.connect(this.outNode);

    this.triggerNoiseBurst(now, 0.03, 520, 1.3, 0.22 * vel, 'bandpass');

    osc.start(now);
    harm.start(now);
    osc.stop(now + 0.28);
    harm.stop(now + 0.21);
  }

  /**
   * Kendang Jawa Ciblon & Dangdut Open Resonance ("DANG / DHANG!")
   * Unmistakable singing open-head pitch drop with woody skin resonance & balanced headroom.
   */
  private playKendangDang(vel = 1.0): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.drums) return;
    const now = this.audioCtx.currentTime;

    const body = this.audioCtx.createOscillator();
    const bodyGain = this.audioCtx.createGain();
    const harm = this.audioCtx.createOscillator();
    const harmEq = this.audioCtx.createBiquadFilter();
    const harmGain = this.audioCtx.createGain();
    const edge = this.audioCtx.createOscillator();
    const edgeGain = this.audioCtx.createGain();

    // Singing open head fundamental ("DHAAANG")
    body.type = 'sine';
    body.frequency.setValueAtTime(258, now);
    body.frequency.exponentialRampToValueAtTime(140, now + 0.085);
    body.frequency.exponentialRampToValueAtTime(114, now + 0.26);
    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.56 * vel, now + 0.004);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    // Warm woody skin 2nd harmonic ("AAANG" formant)
    harm.type = 'triangle';
    harm.frequency.setValueAtTime(516, now);
    harm.frequency.exponentialRampToValueAtTime(280, now + 0.085);
    harm.frequency.exponentialRampToValueAtTime(228, now + 0.22);
    harmEq.type = 'peaking';
    harmEq.frequency.setValueAtTime(460, now);
    harmEq.Q.setValueAtTime(1.5, now);
    harmEq.gain.setValueAtTime(4.0, now);
    harmGain.gain.setValueAtTime(0.001, now);
    harmGain.gain.linearRampToValueAtTime(0.28 * vel, now + 0.004);
    harmGain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

    // Crisp finger-edge "DH-" initial snap
    edge.type = 'triangle';
    edge.frequency.setValueAtTime(760, now);
    edge.frequency.exponentialRampToValueAtTime(380, now + 0.025);
    edgeGain.gain.setValueAtTime(0.001, now);
    edgeGain.gain.linearRampToValueAtTime(0.2 * vel, now + 0.003);
    edgeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);

    body.connect(bodyGain);
    bodyGain.connect(this.outNode);
    harm.connect(harmEq);
    harmEq.connect(harmGain);
    harmGain.connect(this.outNode);
    edge.connect(edgeGain);
    edgeGain.connect(this.outNode);

    this.triggerNoiseBurst(now, 0.036, 1850, 1.9, 0.34 * vel, 'bandpass');

    body.start(now);
    harm.start(now);
    edge.start(now);
    body.stop(now + 0.31);
    harm.stop(now + 0.24);
    edge.stop(now + 0.042);
  }

  /**
   * Ketipung Dangdut / Koplo ("DUT / NDUT!")
   * Unmistakable Indonesian elastic palm-heel upward pitch bounce calibrated without pumping the compressor.
   */
  private playKetipungDut(vel = 1.0): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.drums) return;
    const now = this.audioCtx.currentTime;

    const osc = this.audioCtx.createOscillator();
    const overtone = this.audioCtx.createOscillator();
    const formant = this.audioCtx.createBiquadFilter();
    const ovGain = this.audioCtx.createGain();
    const gain = this.audioCtx.createGain();

    // Signature upward elastic squeeze ("NDUUUT!")
    osc.type = 'sine';
    osc.frequency.setValueAtTime(98, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.024);
    osc.frequency.exponentialRampToValueAtTime(206, now + 0.115);
    osc.frequency.exponentialRampToValueAtTime(148, now + 0.24);

    // Prominent 2x harmonic tracking the exact elastic bounce (cuts cleanly on all speakers!)
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(196, now);
    overtone.frequency.exponentialRampToValueAtTime(160, now + 0.024);
    overtone.frequency.exponentialRampToValueAtTime(412, now + 0.115);
    overtone.frequency.exponentialRampToValueAtTime(296, now + 0.22);

    formant.type = 'peaking';
    formant.frequency.setValueAtTime(370, now);
    formant.Q.setValueAtTime(1.5, now);
    formant.gain.setValueAtTime(4.2, now);

    ovGain.gain.setValueAtTime(0.001, now);
    ovGain.gain.linearRampToValueAtTime(0.3 * vel, now + 0.004);
    ovGain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.58 * vel, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

    osc.connect(gain);
    overtone.connect(formant);
    formant.connect(ovGain);
    ovGain.connect(this.outNode);
    gain.connect(this.outNode);

    // Rubber-skin heel bounce impact transient
    this.triggerNoiseBurst(now, 0.032, 880, 1.5, 0.24 * vel, 'bandpass');

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.28);
    overtone.stop(now + 0.24);
  }

  /**
   * Kendang Dangdut / Ketipung Slap ("TAK!")
   * Crisp, dry, high-rim snap balanced cleanly with guitar chops & right-hand lead.
   */
  private playKendangTak(vel = 1.0): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.drums) return;
    const now = this.audioCtx.currentTime;

    // Tight small-head pitched snap
    const rim = this.audioCtx.createOscillator();
    const rimGain = this.audioCtx.createGain();
    rim.type = 'triangle';
    rim.frequency.setValueAtTime(780, now);
    rim.frequency.exponentialRampToValueAtTime(365, now + 0.034);
    rimGain.gain.setValueAtTime(0.001, now);
    rimGain.gain.linearRampToValueAtTime(0.36 * vel, now + 0.003);
    rimGain.gain.exponentialRampToValueAtTime(0.001, now + 0.062);

    // Bright upper rim ping
    const ping = this.audioCtx.createOscillator();
    const pingGain = this.audioCtx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(1520, now);
    ping.frequency.exponentialRampToValueAtTime(910, now + 0.022);
    pingGain.gain.setValueAtTime(0.001, now);
    pingGain.gain.linearRampToValueAtTime(0.22 * vel, now + 0.002);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    rim.connect(rimGain);
    rimGain.connect(this.outNode);
    ping.connect(pingGain);
    pingGain.connect(this.outNode);

    rim.start(now);
    ping.start(now);
    rim.stop(now + 0.068);
    ping.stop(now + 0.045);

    // Dual-band crisp palm-slap crack ("TAAAK!")
    this.triggerNoiseBurst(now, 0.048, 2850, 1.6, 0.54 * vel, 'bandpass');
    this.triggerNoiseBurst(now, 0.028, 1450, 1.8, 0.32 * vel, 'bandpass');
  }

  /** Kendang Ciblon Javanese ("THUNG!") — resonant singing mid-high Javanese double-headed drum */
  private playKendangCiblonThung(vel = 1.0): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.drums) return;
    const now = this.audioCtx.currentTime;
    const body = this.audioCtx.createOscillator();
    const head = this.audioCtx.createOscillator();
    const headGain = this.audioCtx.createGain();
    const bodyGain = this.audioCtx.createGain();

    // Characteristic Javanese Ciblon singing pitch drop
    body.type = 'sine';
    body.frequency.setValueAtTime(345, now);
    body.frequency.exponentialRampToValueAtTime(192, now + 0.095);
    body.frequency.exponentialRampToValueAtTime(165, now + 0.21);

    head.type = 'triangle';
    head.frequency.setValueAtTime(690, now);
    head.frequency.exponentialRampToValueAtTime(384, now + 0.085);
    headGain.gain.setValueAtTime(0.001, now);
    headGain.gain.linearRampToValueAtTime(0.22 * vel, now + 0.004);
    headGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.48 * vel, now + 0.004);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

    body.connect(bodyGain);
    head.connect(headGain);
    bodyGain.connect(this.outNode);
    headGain.connect(this.outNode);

    // Crisp finger-slap transient typical of Ciblon ngracik
    this.triggerNoiseBurst(now, 0.03, 1750, 2.0, 0.24 * vel, 'bandpass');

    body.start(now);
    head.start(now);
    body.stop(now + 0.24);
    head.stop(now + 0.15);
  }

  /** Kendang Ciblon ("DLUNG") — deep open bass-side Ciblon accent */
  private playKendangCiblonDlung(vel = 0.95): void {
    this.playKendangDang(vel * 0.96);
  }

  /** Kendang Ciblon ("KET") — tight dry high-pitched Javanese palm mute */
  private playKendangCiblonSlap(vel = 0.98): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.drums) return;
    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(840, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.028);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28 * vel, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
    osc.connect(gain);
    gain.connect(this.outNode);
    osc.start(now);
    osc.stop(now + 0.048);

    this.triggerNoiseBurst(now, 0.036, 3250, 2.2, 0.42 * vel, 'bandpass');
  }

  // ============================================================================
  // KENDANG JAIPONG SUNDA (INDUNG & KULANTER) + GOONG SUNDA
  // ============================================================================

  /** Kendang Indung Jaipong ("BLANG / DONG") — resonant Sundanese palm-heel pitch bend */
  private playJaipongDong(vel = 0.95): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.drums) return;
    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const body = this.audioCtx.createOscillator();
    const bodyGain = this.audioCtx.createGain();
    const gain = this.audioCtx.createGain();

    // Signature Sundanese kendang indung elastic bend (down then spring up)
    osc.type = 'sine';
    osc.frequency.setValueAtTime(132, now);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.065);
    osc.frequency.exponentialRampToValueAtTime(114, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(78, now + 0.26);

    body.type = 'triangle';
    body.frequency.setValueAtTime(215, now);
    body.frequency.exponentialRampToValueAtTime(135, now + 0.11);
    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.16 * vel, now + 0.004);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.46 * vel, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

    osc.connect(gain);
    body.connect(bodyGain);
    bodyGain.connect(this.outNode);
    gain.connect(this.outNode);

    this.triggerNoiseBurst(now, 0.024, 520, 1.4, 0.16 * vel, 'bandpass');

    osc.start(now);
    body.start(now);
    osc.stop(now + 0.28);
    body.stop(now + 0.14);
  }

  /** Kendang Jaipong Slap ("PLAK / PAK") — crisp cutting Sundanese syncopated snap */
  private playJaipongPlak(vel = 0.94): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.drums) return;
    const now = this.audioCtx.currentTime;
    const rim = this.audioCtx.createOscillator();
    const rimGain = this.audioCtx.createGain();

    rim.type = 'triangle';
    rim.frequency.setValueAtTime(590, now);
    rim.frequency.exponentialRampToValueAtTime(265, now + 0.036);
    rimGain.gain.setValueAtTime(0.001, now);
    rimGain.gain.linearRampToValueAtTime(0.24 * vel, now + 0.003);
    rimGain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);

    rim.connect(rimGain);
    rimGain.connect(this.outNode);
    rim.start(now);
    rim.stop(now + 0.052);

    this.triggerNoiseBurst(now, 0.042, 2650, 2.2, 0.38 * vel, 'bandpass');
  }

  /** Kulanter Jaipong ("PING / TUNG") — bright high-pitched Sundanese small drum */
  private playJaipongPing(vel = 0.9): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.drums) return;
    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(385, now);
    osc.frequency.exponentialRampToValueAtTime(235, now + 0.068);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32 * vel, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(gain);
    gain.connect(this.outNode);
    osc.start(now);
    osc.stop(now + 0.1);

    this.triggerNoiseBurst(now, 0.022, 1850, 2.5, 0.18 * vel, 'bandpass');
  }

  /** Computes resonant low gong fundamental locked to active chord root & transpose (55–105 Hz) */
  private getTunedGongFundamental(): number {
    let f = this.midiToFreq(36 + this.chordRoot);
    while (f > 105) f *= 0.5;
    while (f < 55) f *= 2;
    return f;
  }

  /** Goong Sunda — warm low Sundanese gong tuned harmonically to active chord root */
  private playGoongSunda(vel = 0.88): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.drums) return;
    const now = this.audioCtx.currentTime;
    const base = this.getTunedGongFundamental();
    [
      { f: base, a: 0.25 },
      { f: base * 1.031, a: 0.18 },
      { f: base * 1.5, a: 0.11 },
    ].forEach(({ f, a }) => {
      if (!this.audioCtx) return;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(a * vel, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.85);
      osc.connect(gain);
      gain.connect(this.outNode);
      osc.start(now);
      osc.stop(now + 1.9);
    });
  }

  /** Kenong / Kempul Javanese — warm resonant bronze punctuation gong */
  private playKenong(midi: number, vel = 0.72): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.drums) return;
    const now = this.audioCtx.currentTime;
    const freq = this.midiToFreq(midi);
    const o1 = this.audioCtx.createOscillator();
    const o2 = this.audioCtx.createOscillator();
    const o2G = this.audioCtx.createGain();
    const env = this.audioCtx.createGain();

    o1.type = 'sine';
    o1.frequency.setValueAtTime(freq, now);
    o2.type = 'sine';
    o2.frequency.setValueAtTime(freq * 1.98, now);
    o2G.gain.setValueAtTime(0.28, now);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.26 * vel, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.95);

    o1.connect(env);
    o2.connect(o2G);
    o2G.connect(env);
    env.connect(this.outNode);

    o1.start(now);
    o2.start(now);
    o1.stop(now + 0.98);
    o2.stop(now + 0.98);
  }

  /** Gong Ageng — deep shimmering Javanese gong with ombak waves tuned to active chord root */
  private playGong(vel = 0.95): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.drums) return;
    const now = this.audioCtx.currentTime;
    const base = this.getTunedGongFundamental();
    [
      { f: base, a: 0.26 },
      { f: base * 1.028, a: 0.19 },
      { f: base * 1.5, a: 0.13 },
      { f: base * 2.0, a: 0.09 },
    ].forEach(({ f, a }) => {
      if (!this.audioCtx) return;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(a * vel, now + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.1);
      osc.connect(gain);
      gain.connect(this.outNode);
      osc.start(now);
      osc.stop(now + 2.15);
    });
  }

  private playAcmpBass(midi: number, dur = 0.22): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.bass) return;
    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const filter = this.audioCtx.createBiquadFilter();
    const gain = this.audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(this.midiToFreq(midi), now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(560, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.34, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.outNode);
    osc.onended = () => {
      try {
        osc.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public playAcmpChordStab(
    notesMidi: number[],
    mode: 'stab' | 'arp' | 'cak' = 'stab',
    dur = 0.18,
  ): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.chord) return;
    const now = this.audioCtx.currentTime;
    notesMidi.forEach((m, i) => {
      if (!this.audioCtx) return;
      const delay = mode === 'arp' ? i * 0.035 : 0;
      const osc = this.audioCtx.createOscillator();
      const filter = this.audioCtx.createBiquadFilter();
      const gain = this.audioCtx.createGain();
      osc.type = mode === 'cak' ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(this.midiToFreq(m), now + delay);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(mode === 'cak' ? 2600 : 1480, now + delay);
      gain.gain.setValueAtTime(0.001, now + delay);
      gain.gain.linearRampToValueAtTime(0.078, now + delay + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.outNode);
      osc.onended = () => {
        try {
          osc.disconnect();
          filter.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      };
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    });
  }

  /** Keroncong Cello Pizzicato — iconic woody syncopated plucked cello */
  private playCelloPizzicato(midi: number, vel = 0.85, dur = 0.24): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.bass) return;
    const now = this.audioCtx.currentTime;
    const freq = this.midiToFreq(midi);
    const osc = this.audioCtx.createOscillator();
    const flt = this.audioCtx.createBiquadFilter();
    const env = this.audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq * 1.025, now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.028);
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(920, now);
    flt.frequency.exponentialRampToValueAtTime(340, now + dur);
    flt.Q.setValueAtTime(2.2, now);
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.24 * vel, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(flt);
    flt.connect(env);
    env.connect(this.outNode);
    osc.onended = () => {
      try {
        osc.disconnect();
        flt.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  /** Keroncong Cak — crisp high off-beat ukulele strum */
  private playKeroncongCak(notesMidi: number[], vel = 0.8): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.chord) return;
    const now = this.audioCtx.currentTime;
    notesMidi.slice(0, 3).forEach((m, i) => {
      if (!this.audioCtx) return;
      const t = now + i * 0.012;
      const osc = this.audioCtx.createOscillator();
      const flt = this.audioCtx.createBiquadFilter();
      const env = this.audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(this.midiToFreq(m + 12), t);
      flt.type = 'highpass';
      flt.frequency.setValueAtTime(980, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.082 * vel, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(flt);
      flt.connect(env);
      env.connect(this.outNode);
      osc.onended = () => {
        try {
          osc.disconnect();
          flt.disconnect();
          env.disconnect();
        } catch {
          // ignore
        }
      };
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  /** Keroncong Cuk — warm nylon mid-range interlocking arpeggio */
  private playKeroncongCuk(notesMidi: number[], vel = 0.8): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.chord) return;
    const now = this.audioCtx.currentTime;
    notesMidi.slice(0, 3).forEach((m, i) => {
      if (!this.audioCtx) return;
      const t = now + i * 0.032;
      const osc = this.audioCtx.createOscillator();
      const flt = this.audioCtx.createBiquadFilter();
      const env = this.audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(this.midiToFreq(m), t);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(2100, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.086 * vel, t + 0.006);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(flt);
      flt.connect(env);
      env.connect(this.outNode);
      osc.onended = () => {
        try {
          osc.disconnect();
          flt.disconnect();
          env.disconnect();
        } catch {
          // ignore
        }
      };
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  /** Warm Electric Piano / Soft Pad chord for Pop Indonesia Ballad */
  private playPopPadChord(notesMidi: number[], dur = 0.55, vel = 0.85, arp = false): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.chord) return;
    const now = this.audioCtx.currentTime;
    notesMidi.slice(0, 4).forEach((m, i) => {
      if (!this.audioCtx) return;
      const t = now + (arp ? i * 0.045 : 0);
      const osc = this.audioCtx.createOscillator();
      const flt = this.audioCtx.createBiquadFilter();
      const env = this.audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(this.midiToFreq(m), t);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(1650, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.088 * vel, t + 0.025);
      env.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(flt);
      flt.connect(env);
      env.connect(this.outNode);
      osc.onended = () => {
        try {
          osc.disconnect();
          flt.disconnect();
          env.disconnect();
        } catch {
          // ignore
        }
      };
      osc.start(t);
      osc.stop(t + dur + 0.03);
    });
  }

  /** Subtle 16th-note Dangdut / Koplo Tambourine jingle */
  private playTambourineShimmer(vel = 0.5): void {
    if (!this.audioCtx || !this.noiseBuffer) return;
    if (this.activeBus === 'style' && this.stylePartMutes.drums) return;
    const now = this.audioCtx.currentTime;
    this.triggerNoiseBurst(now, 0.045, 8600, 1.8, 0.042 * velClamp(vel), 'bandpass');
  }

  /** Crisp Dangdut / Campursari muted off-beat electric guitar chop */
  private playDangdutGuitarChop(notesMidi: number[], vel = 0.78): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && this.stylePartMutes.chord) return;
    const now = this.audioCtx.currentTime;
    notesMidi.slice(0, 3).forEach((m, i) => {
      if (!this.audioCtx) return;
      const t = now + i * 0.008;
      const osc = this.audioCtx.createOscillator();
      const flt = this.audioCtx.createBiquadFilter();
      const env = this.audioCtx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(this.midiToFreq(m), t);
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(1680, t);
      flt.Q.setValueAtTime(1.4, t);
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.084 * vel, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
      osc.connect(flt);
      flt.connect(env);
      env.connect(this.outNode);
      osc.onended = () => {
        try {
          osc.disconnect();
          flt.disconnect();
          env.disconnect();
        } catch {
          // ignore
        }
      };
      osc.start(t);
      osc.stop(t + 0.11);
    });
  }

  // Balanced Studio Percussion (supports exact `when` scheduling for smooth MIDI & Style playback)
  private playStudioKick(vel = 0.85, when?: number, target?: AudioNode): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && !target && this.stylePartMutes.drums) return;
    const now = when ?? this.audioCtx.currentTime;
    const dest = target ?? this.outNode;
    const v = velClamp(vel);

    const osc = this.audioCtx.createOscillator();
    const env = this.audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(132, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.085);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.22);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.36 * v, now + 0.005);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(env);
    env.connect(dest);
    osc.onended = () => {
      try {
        osc.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };
    osc.start(now);
    osc.stop(now + 0.26);
  }

  private playStudioSnare(vel = 0.8, when?: number, target?: AudioNode): void {
    if (!this.audioCtx) return;
    if (this.activeBus === 'style' && !target && this.stylePartMutes.drums) return;
    const now = when ?? this.audioCtx.currentTime;
    const dest = target ?? this.outNode;
    const v = velClamp(vel);

    // Warm snare body
    const osc = this.audioCtx.createOscillator();
    const oEnv = this.audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(215, now);
    osc.frequency.exponentialRampToValueAtTime(135, now + 0.09);
    oEnv.gain.setValueAtTime(0.001, now);
    oEnv.gain.linearRampToValueAtTime(0.2 * v, now + 0.004);
    oEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(oEnv);
    oEnv.connect(dest);
    osc.onended = () => {
      try {
        osc.disconnect();
        oEnv.disconnect();
      } catch {
        // ignore
      }
    };
    osc.start(now);
    osc.stop(now + 0.15);

    // Snare wire noise
    if (this.noiseBuffer) {
      const src = this.audioCtx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = this.audioCtx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(2200, now);
      flt.Q.setValueAtTime(1.1, now);
      const nEnv = this.audioCtx.createGain();
      nEnv.gain.setValueAtTime(0.2 * v, now);
      nEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      src.connect(flt);
      flt.connect(nEnv);
      nEnv.connect(dest);
      src.onended = () => {
        try {
          src.disconnect();
          flt.disconnect();
          nEnv.disconnect();
        } catch {
          // ignore
        }
      };
      src.start(now);
      src.stop(now + 0.16);
    }
  }

  private playStudioHiHat(vel = 0.6, open = false, when?: number, target?: AudioNode): void {
    if (!this.audioCtx || !this.noiseBuffer) return;
    if (this.activeBus === 'style' && !target && this.stylePartMutes.drums) return;
    const now = when ?? this.audioCtx.currentTime;
    const dest = target ?? this.outNode;
    const v = velClamp(vel);
    const dur = open ? 0.26 : 0.055;

    const src = this.audioCtx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.audioCtx.createBiquadFilter();
    flt.type = 'highpass';
    flt.frequency.setValueAtTime(open ? 6200 : 7400, now);
    const env = this.audioCtx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime((open ? 0.11 : 0.09) * v, now + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    src.connect(flt);
    flt.connect(env);
    env.connect(dest);
    src.onended = () => {
      try {
        src.disconnect();
        flt.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  private playStudioCymbal(vel = 0.65, when?: number, target?: AudioNode): void {
    if (!this.audioCtx || !this.noiseBuffer) return;
    if (this.activeBus === 'style' && !target && this.stylePartMutes.drums) return;
    const now = when ?? this.audioCtx.currentTime;
    const dest = target ?? this.outNode;
    const v = velClamp(vel);

    const src = this.audioCtx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.audioCtx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(5200, now);
    flt.Q.setValueAtTime(0.85, now);
    const env = this.audioCtx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.11 * v, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0008, now + 0.55);

    src.connect(flt);
    flt.connect(env);
    env.connect(dest);
    src.onended = () => {
      try {
        src.disconnect();
        flt.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };
    src.start(now);
    src.stop(now + 0.58);
  }

  private triggerCustomDrumHit(hit: CustomStepDrum, vel = 0.85): void {
    switch (hit) {
      case 'kick':
        this.playStudioKick(vel);
        break;
      case 'snare':
        this.playStudioSnare(vel);
        break;
      case 'hihat':
        this.playStudioHiHat(vel, false);
        break;
      case 'open_hihat':
        this.playStudioHiHat(vel, true);
        break;
      case 'cymbal':
        this.playStudioCymbal(vel);
        break;
      case 'dang':
        this.playKendangDang(vel * 0.86);
        break;
      case 'dut':
        this.playKetipungDut(vel * 0.86);
        break;
      case 'tak':
        this.playKendangTak(vel * 0.82);
        break;
      case 'dung':
        this.playKendangDung(vel * 0.85);
        break;
      case 'thung':
        this.playKendangCiblonThung(vel * 0.84);
        break;
      case 'ket':
        this.playKendangCiblonSlap(vel * 0.78);
        break;
      case 'gong':
        this.playGong(vel * 0.72);
        break;
      case 'jaipong_dong':
        this.playJaipongDong(vel * 0.86);
        break;
      case 'jaipong_plak':
        this.playJaipongPlak(vel * 0.84);
        break;
      case 'jaipong_ping':
        this.playJaipongPing(vel * 0.82);
        break;
    }
  }

  // ============================================================================
  // ARRANGER PATTERNS (STRENGTHENED JAVANESE & DANGDUT GROOVES)
  // ============================================================================
  private runFillPattern(
    s: number,
    fillNo: number,
    chordMidis: number[],
    fifthMidi: number,
    groove: string,
  ): void {
    const isJavanese =
      groove === 'campursari' ||
      groove === 'langgam' ||
      groove === 'ambyar' ||
      groove === 'campursari_cong' ||
      groove === 'campursari_tayub' ||
      groove === 'koplo_kempul';
    const isPopStyle =
      groove === 'pop' ||
      groove === 'pop_upbeat' ||
      groove === 'pop_akustik' ||
      groove === 'pop_slowrock';
    const isKeroncongStyle =
      groove === 'keroncong' ||
      groove === 'keroncong_stambul' ||
      groove === 'keroncong_modern';

    // Authentic West Javanese Angklung & Jaipong Sunda Fills
    if (groove === 'angklung') {
      if (fillNo === 1) {
        if (s === 8 || s === 12) this.playJaipongDong(0.95);
        if (s === 10 || s === 14) this.playJaipongPlak(0.96);
        if (s === 9 || s === 11 || s === 13 || s === 15) this.playJaipongPing(0.9);
        if (this.acmp && (s === 12 || s === 14)) {
          this.playAngklungChordShake(chordMidis, 2, 0.72);
        }
      } else if (fillNo === 2) {
        if (s >= 8 && s % 2 === 0) this.playJaipongPing(0.92);
        if (s === 9 || s === 11 || s === 13 || s === 15) this.playJaipongPlak(0.94);
        if (s === 12) this.playJaipongDong(0.98);
        if (this.acmp && s >= 8 && s % 2 === 0) {
          this.playCalungTone(chordMidis[(s / 2) % chordMidis.length] + 12, 0.78, 0.22);
        }
        if (this.acmp && s === 14) {
          this.playAngklungBass(fifthMidi, 0.88, 0.2);
          this.playAngklungChordShake(chordMidis, 3, 0.76);
        }
      } else if (fillNo === 3) {
        if (s === 8 || s === 11 || s === 14) this.playJaipongDong(0.96);
        if (s === 10 || s === 13 || s === 15) this.playJaipongPlak(0.98);
        if (s === 9 || s === 12) this.playJaipongPing(0.92);
        if (this.acmp && (s === 8 || s === 12)) {
          this.playAngklungChordShake(chordMidis, 3, 0.75);
        }
      } else {
        if (s >= 10 && s < 15) this.playJaipongPing(0.86 + (s - 10) * 0.03);
        if (s === 11 || s === 13) this.playJaipongPlak(0.95);
        if (s === 15) {
          this.playJaipongDong(1.0);
          this.playGoongSunda(0.9);
          if (this.acmp) {
            this.playAngklungChordShake(
              chordMidis.map((n) => n + 12),
              4,
              0.78,
            );
          }
        }
      }
      return;
    }

    // Authentic Pop Indonesia Studio Drum Fills (Ballad / Upbeat / Akustik / Slow Rock)
    if (isPopStyle) {
      if (fillNo === 1) {
        if (s === 8 || s === 10) this.playStudioKick(0.9);
        if (s === 12 || s === 14 || s === 15) this.playStudioSnare(0.75 + (s - 12) * 0.06);
        if (s === 14 && this.acmp) this.playPopPadChord(chordMidis, 0.35, 0.8);
      } else if (fillNo === 2) {
        if (s >= 8 && s % 2 === 0) this.playStudioHiHat(0.65, s === 14);
        if (s === 8 || s === 11) this.playStudioKick(0.88);
        if (s === 10 || s === 12 || s === 13 || s === 15) this.playStudioSnare(0.82);
        if (this.acmp && (s === 12 || s === 14)) this.playAcmpBass(fifthMidi, 0.22);
      } else if (fillNo === 3) {
        if (s === 8 || s === 12) this.playStudioKick(0.92);
        if (s === 9 || s === 10 || s === 13 || s === 14 || s === 15) this.playStudioSnare(0.78);
        if (s === 15) this.playStudioHiHat(0.85, true);
        if (this.acmp && s === 12) this.playPopPadChord(chordMidis, 0.4, 0.85, true);
      } else {
        if (s >= 10 && s < 15) this.playStudioSnare(0.65 + (s - 10) * 0.07);
        if (s === 12 || s === 14) this.playStudioKick(0.9);
        if (s === 15) {
          this.playStudioSnare(0.95);
          this.playStudioCymbal(0.7);
          if (this.acmp) this.playPopPadChord(chordMidis, 0.5, 0.9, true);
        }
      }
      return;
    }

    // Authentic Keroncong Cello & Cak-Cuk Transition Fills
    if (isKeroncongStyle) {
      if (s === 8 || s === 10 || s === 12 || s === 14) {
        this.playCelloPizzicato(fifthMidi + (s >= 12 ? 12 : 0), 0.85, 0.22);
      }
      if (s === 9 || s === 11 || s === 13 || s === 15) {
        this.playKeroncongCak(chordMidis, 0.72);
      }
      if (groove === 'keroncong_modern' && s >= 12 && s % 2 === 0) {
        this.playStudioHiHat(0.55, s === 14);
      }
      if (this.acmp && (s === 8 || s === 12)) {
        this.playKeroncongCuk(chordMidis, 0.78);
      }
      return;
    }

    if (fillNo === 1) {
      // Dangdut / Koplo Ketipung roll
      if (s >= 8 && s % 2 === 0) this.playKetipungDut(0.98);
      if (s >= 10 && s % 2 === 1) this.playKendangTak(0.95);
      if (isJavanese && (s === 12 || s === 14)) this.playSaronTone(chordMidis[0], 0.8, 0.35);
      if (s === 15) this.playAcmpChordStab(chordMidis, 'stab', 0.18);
    } else if (fillNo === 2) {
      // Authentic Javanese Kendang Ciblon ngracik fill!
      if (s === 8 || s === 11 || s === 14) this.playKendangCiblonThung(0.98);
      if (s === 9 || s === 12) this.playKendangCiblonDlung(0.92);
      if (s === 10 || s === 13 || s === 15) this.playKendangCiblonSlap(0.96);
      if (isJavanese && s >= 8 && s % 2 === 0) {
        this.playSaronTone(chordMidis[s % chordMidis.length], 0.78, 0.32);
      }
      if (this.acmp && (s === 12 || s === 14)) this.playAcmpBass(fifthMidi, 0.16);
    } else if (fillNo === 3) {
      if (s === 8 || s === 12 || s === 14) this.playKetipungDut(1.0);
      if (s === 9 || s === 11) this.playKendangCiblonThung(0.9);
      if (s === 10 || s === 13 || s === 15) this.playKendangTak(0.95);
      if (this.acmp && s >= 8 && s % 2 === 0) this.playAcmpChordStab(chordMidis, 'arp', 0.14);
    } else {
      if (s >= 10 && s < 15) this.playKendangTak(0.88 + (s - 10) * 0.03);
      if (s === 12 || s === 14) this.playKendangCiblonThung(0.92);
      if (s === 15) {
        this.playKetipungDut(1.0);
        if (isJavanese) this.playGong(0.85);
        if (this.acmp) {
          this.playAcmpChordStab(
            chordMidis.map((n) => n + 12),
            'stab',
            0.25,
          );
        }
      }
    }
  }

  private runEndingStep(
    s: number,
    endIdx: number,
    chordMidis: number[],
    rootMidi: number,
    groove: string,
  ): void {
    const isPopStyle =
      groove === 'pop' ||
      groove === 'pop_upbeat' ||
      groove === 'pop_akustik' ||
      groove === 'pop_slowrock';
    const isKeroncongStyle =
      groove === 'keroncong' ||
      groove === 'keroncong_stambul' ||
      groove === 'keroncong_modern';

    // Authentic Pop Indonesia Studio Endings
    if (isPopStyle) {
      if (endIdx === 0) {
        if (s === 0) {
          this.playStudioKick(0.92);
          this.playStudioCymbal(0.88);
          if (this.acmp) {
            this.playAcmpBass(rootMidi, 0.75);
            this.playPopPadChord(chordMidis, 1.35, 0.92, true);
          }
        }
        if (s === 15) this.stopArranger();
      } else if (endIdx === 1) {
        if (s === 0 || s === 4) this.playStudioKick(0.86);
        if (s === 4) this.playStudioSnare(0.8);
        if (s === 8) {
          this.playStudioKick(0.95);
          this.playStudioCymbal(0.92);
          if (this.acmp) {
            this.playAcmpBass(rootMidi, 0.7);
            this.playPopPadChord(chordMidis, 1.3, 0.95, true);
          }
        }
        if (s === 15) this.stopArranger();
      } else {
        if (s === 0 || s === 2 || s === 4) this.playStudioHiHat(0.75, s === 4);
        if (s === 6) this.playStudioSnare(0.88);
        if (s === 8) {
          this.playStudioKick(0.98);
          this.playStudioCymbal(0.96);
          if (this.acmp) {
            this.playAcmpBass(rootMidi, 0.8);
            this.playPopPadChord([...chordMidis, chordMidis[0] + 12], 1.5, 0.96, true);
          }
        }
        if (s === 15) this.stopArranger();
      }
      return;
    }

    // Authentic Keroncong Acoustic Endings
    if (isKeroncongStyle) {
      if (s === 0 || s === 4) {
        this.playCelloPizzicato(rootMidi + 12, 0.82, 0.25);
        if (this.acmp) this.playKeroncongCuk(chordMidis, 0.76);
      }
      if (s === 2 || s === 6) this.playKeroncongCak(chordMidis, 0.72);
      if (s === 8) {
        this.playCelloPizzicato(rootMidi + 12, 0.95, 0.55);
        if (this.acmp) {
          this.playAcmpBass(rootMidi, 0.7);
          this.playKeroncongCuk([...chordMidis, chordMidis[0] + 12], 0.88);
          this.playFluteTone(chordMidis[0] + 12, 0.45, 0.95);
        }
      }
      if (s === 15) this.stopArranger();
      return;
    }

    // Authentic West Javanese Angklung & Jaipong Sunda Endings
    if (groove === 'angklung') {
      if (endIdx === 0) {
        if (s === 0) {
          this.playJaipongDong(0.96);
          this.playGoongSunda(0.95);
          if (this.acmp) {
            this.playAngklungBass(rootMidi, 0.95, 0.5);
            this.playAngklungChordShake(chordMidis, 7, 0.78);
          }
        }
        if (s === 15) this.stopArranger();
      } else if (endIdx === 1) {
        if (s === 0 || s === 4) this.playJaipongDong(0.94);
        if (s === 2 || s === 6) this.playJaipongPlak(0.94);
        if (s === 8) {
          this.playJaipongDong(1.0);
          this.playGoongSunda(0.95);
          if (this.acmp) {
            this.playAngklungBass(rootMidi, 0.95, 0.5);
            this.playAngklungChordShake(chordMidis, 8, 0.8);
          }
        }
        if (s === 15) this.stopArranger();
      } else {
        if (s === 0 || s === 2 || s === 4) this.playJaipongPing(0.94);
        if (s === 6) this.playJaipongPlak(0.98);
        if (s === 8) {
          this.playJaipongDong(1.0);
          this.playGoongSunda(1.0);
          if (this.acmp) {
            this.playAngklungBass(rootMidi, 0.95, 0.55);
            this.playAngklungChordShake(
              [...chordMidis, chordMidis[0] + 12],
              9,
              0.82,
            );
          }
        }
        if (s === 15) this.stopArranger();
      }
      return;
    }

    if (endIdx === 0) {
      if (s === 0) {
        this.playKendangDung(0.9);
        this.playGong(0.9);
        this.playSaronTone(chordMidis[0], 0.8, 1.2);
        if (this.acmp) {
          this.playAcmpBass(rootMidi, 0.55);
          this.playAcmpChordStab(chordMidis, 'arp', 0.65);
        }
      }
      if (s === 15) this.stopArranger();
    } else if (endIdx === 1) {
      if (s === 0 || s === 4) this.playKetipungDut(0.95);
      if (s === 6) this.playKendangCiblonThung(0.9);
      if (s === 8) {
        this.playKetipungDut(1.0);
        this.playGong(0.85);
        if (this.acmp) {
          this.playAcmpBass(rootMidi, 0.45);
          this.playAcmpChordStab(chordMidis, 'stab', 0.55);
        }
      }
      if (s === 15) this.stopArranger();
    } else {
      if (s === 0 || s === 2 || s === 4) this.playKendangTak(0.95);
      if (s === 6) this.playKendangCiblonThung(0.95);
      if (s === 8) {
        this.playGong(1.0);
        this.playSaronTone(chordMidis[0] + 12, 0.85, 1.3);
        if (this.acmp) {
          this.playAcmpBass(rootMidi, 0.6);
          this.playAcmpChordStab(
            chordMidis.map((n) => n + 12),
            'stab',
            0.75,
          );
        }
      }
      if (s === 15) this.stopArranger();
    }
  }

  /** Distinct authentic INTRO I, II, III patterns tailored to each ethnic/modern groove */
  private runIntroStep(
    s: number,
    introIdx: number,
    chordMidis: number[],
    rootMidi: number,
    fifthMidi: number,
    groove: string,
  ): void {
    const isJavanese =
      groove === 'campursari' ||
      groove === 'langgam' ||
      groove === 'ambyar' ||
      groove === 'campursari_cong' ||
      groove === 'campursari_tayub' ||
      groove === 'koplo_kempul';
    const isSunda = groove === 'angklung';
    const isPop =
      groove === 'pop' ||
      groove === 'pop_upbeat' ||
      groove === 'pop_akustik' ||
      groove === 'pop_slowrock';
    const isKeroncong =
      groove === 'keroncong' ||
      groove === 'keroncong_stambul' ||
      groove === 'keroncong_modern';

    if (isPop) {
      if (introIdx === 0) {
        // Pop Studio Hi-Hat Count-In + Snare pickup
        if (s === 0 || s === 4 || s === 8 || s === 12) this.playStudioHiHat(0.82, s === 12);
        if (s === 12 || s === 14 || s === 15) this.playStudioSnare(0.76);
        if (s === 14 && this.acmp) this.playPopPadChord(chordMidis, 0.35, 0.78);
      } else if (introIdx === 1) {
        // Warm Ballad E.Piano Arp + Soft Drums
        if (s === 0 || s === 8) this.playStudioKick(0.84);
        if (s === 4 || s === 12) this.playStudioSnare(0.74);
        if (s % 2 === 0) this.playStudioHiHat(0.52, s === 14);
        if (this.acmp) {
          if (s === 0) this.playAcmpBass(rootMidi, 0.45);
          if (s === 8) this.playAcmpBass(fifthMidi, 0.45);
          if (s === 0 || s === 8) this.playPopPadChord(chordMidis, 0.65, 0.86, true);
        }
      } else {
        // Full Band Pop Ballad Swell + Cymbal
        if (s === 0 || s === 6 || s === 8 || s === 14) this.playStudioKick(0.88);
        if (s === 4 || s === 12 || s === 15) this.playStudioSnare(0.85);
        if (s % 2 === 0) this.playStudioHiHat(0.58, false);
        if (s === 0 || s === 15) this.playStudioCymbal(0.72);
        if (this.acmp) {
          if (s === 0) this.playAcmpBass(rootMidi, 0.45);
          if (s === 8) this.playAcmpBass(fifthMidi, 0.42);
          if (s === 0 || s === 8 || s === 12) {
            this.playPopPadChord(s === 12 ? chordMidis.map((n) => n + 12) : chordMidis, 0.6, 0.9, true);
          }
        }
      }
      return;
    }

    if (isKeroncong) {
      if (s === 0 || s === 6 || s === 8 || s === 14) {
        this.playCelloPizzicato(s >= 8 ? fifthMidi + 12 : rootMidi + 12, 0.82, 0.24);
      }
      if (this.acmp) {
        if (s === 0 || s === 8) this.playAcmpBass(s === 8 ? fifthMidi : rootMidi, 0.42);
        if (s % 4 === 0) this.playKeroncongCuk(chordMidis, 0.78);
        if (s % 4 === 2) this.playKeroncongCak(chordMidis, 0.74);
        if (introIdx >= 1 && (s === 0 || s === 8)) {
          this.playFluteTone(chordMidis[s === 0 ? 0 : 1] + 12, 0.42, 0.7);
        }
      }
      return;
    }

    if (introIdx === 0) {
      // INTRO I — Crisp Count-In / Bukaan Kendang
      if (isSunda) {
        if (s === 0 || s === 4) this.playJaipongPing(0.92);
        if (s === 8 || s === 12) {
          this.playJaipongPlak(0.96);
          if (this.acmp) this.playAngklungChordShake(chordMidis, 2, 0.72);
        }
        if (s === 10 || s === 13) this.playJaipongPing(0.9);
        if (s === 14) {
          this.playJaipongDong(1.0);
          this.playGoongSunda(0.88);
        }
      } else if (isJavanese) {
        if (s === 0 || s === 8) this.playKendangDang(1.0);
        if (s === 4 || s === 10) this.playKendangCiblonThung(0.96);
        if (s === 6 || s === 12 || s === 14) this.playKendangTak(0.96);
        if (s % 4 === 0) {
          this.playSaronTone(chordMidis[(s / 4) % chordMidis.length], 0.85, 0.65);
        }
        if (s === 12) this.playGong(0.9);
      } else {
        // Dangdut / Koplo count-in: TAK - TAK - TAK - DUT - TAK - DANG
        if (s === 0 || s === 4) this.playKendangTak(0.96);
        if (s === 8) this.playKendangTak(0.98);
        if (s === 10 || s === 14) this.playKetipungDut(1.02);
        if (s === 12) this.playKendangTak(1.04);
        if (s === 15) this.playKendangDang(1.04);
        if (this.acmp && (s === 12 || s === 14)) {
          this.playAcmpBass(s === 12 ? fifthMidi : rootMidi, 0.18);
          this.playAcmpChordStab(chordMidis, 'stab', 0.16);
        }
      }
      return;
    }

    if (introIdx === 1) {
      // INTRO II — Melodic Ethnic Bukaan (Saron/Bonang, Angklung/Calung, or Arpeggio Pickup)
      if (isSunda) {
        if (s === 0 || s === 8) {
          this.playJaipongDong(0.94);
          if (this.acmp) {
            this.playAngklungBass(s === 0 ? rootMidi : fifthMidi, 0.92, 0.3);
            this.playAngklungChordShake(chordMidis, 3, 0.76);
          }
        }
        if (s % 2 === 0) {
          const idx = (s / 2) % chordMidis.length;
          this.playCalungTone(chordMidis[idx] + (s >= 8 ? 12 : 0), 0.75, 0.24);
        }
        if (s === 4 || s === 12 || s === 15) this.playJaipongPlak(0.96);
        if (s === 14) this.playJaipongPing(0.94);
      } else if (isJavanese) {
        if (s % 2 === 0) {
          const deg = (s / 2) % chordMidis.length;
          this.playSaronTone(chordMidis[deg], 0.88, 0.6);
        }
        if (s % 4 === 2) {
          this.playBonangTone(chordMidis[s % chordMidis.length], 0.65, 0.45);
        }
        if (s === 0 || s === 12) this.playKendangDang(1.0);
        if (s === 4 || s === 8 || s === 14) this.playKendangCiblonThung(0.96);
        if (s === 10 || s === 15) this.playKendangTak(0.98);
        if (s === 0 && this.acmp) this.playAcmpBass(rootMidi, 0.4);
        if (s === 8 && this.acmp) this.playAcmpBass(fifthMidi, 0.4);
        if (s === 14) this.playGong(0.92);
      } else {
        // Melodic Dangdut / Koplo opening
        if (s === 0 || s === 6 || s === 10) this.playKetipungDut(1.0);
        if (s === 4 || s === 12 || s === 14) this.playKendangTak(1.0);
        if (s === 8 || s === 15) this.playKendangDang(1.02);
        if (this.acmp) {
          if (s === 0) this.playAcmpBass(rootMidi, 0.3);
          if (s === 8) this.playAcmpBass(fifthMidi, 0.3);
          if (s === 12) this.playAcmpBass(rootMidi + 12, 0.2);
          if (s % 4 === 0) {
            this.playAcmpChordStab(
              s >= 8 ? chordMidis.map((n) => n + 12) : chordMidis,
              'arp',
              0.24,
            );
          }
        }
      }
      return;
    }

    // INTRO III — Grand Rampak Full Ensemble Opening
    if (isSunda) {
      if (s % 2 === 0) this.playJaipongPing(0.88 + (s / 16) * 0.14);
      if (s === 4 || s === 10 || s === 13) this.playJaipongPlak(0.98);
      if (s === 0 || s === 8 || s === 15) this.playJaipongDong(1.0);
      if (this.acmp && (s === 0 || s === 6 || s === 12)) {
        this.playAngklungBass(s === 6 ? fifthMidi : rootMidi, 0.94, 0.28);
        this.playAngklungChordShake(
          s === 12 ? [...chordMidis, chordMidis[0] + 12] : chordMidis,
          4,
          0.8,
        );
      }
      if (s === 15) this.playGoongSunda(1.0);
    } else {
      if (s === 0 || s === 8) this.playKendangDang(1.04);
      if (s >= 8 && s % 2 === 0) this.playKetipungDut(1.02);
      if (s === 4 || (s >= 9 && s % 2 === 1)) this.playKendangTak(1.0);
      if (isJavanese && s % 2 === 0) {
        this.playSaronTone(chordMidis[(s / 2) % chordMidis.length] + (s >= 8 ? 12 : 0), 0.86, 0.52);
      }
      if (this.acmp) {
        if (s === 0) this.playAcmpBass(rootMidi, 0.3);
        if (s === 8) this.playAcmpBass(fifthMidi, 0.25);
        if (s === 0 || s === 8 || s === 12) {
          this.playAcmpChordStab(
            s === 12 ? chordMidis.map((n) => n + 12) : chordMidis,
            'arp',
            0.25,
          );
        }
      }
      if (s === 15) {
        this.playGong(0.95);
        this.playKendangDang(1.05);
      }
    }
  }

  private runArrangerStep = (): void => {
    this.withBus('style', () => {
      this.executeArrangerStep();
    });
  };

  private executeArrangerStep(): void {
    const s = this.step16;
    const customStyle = this.getCustomStyleByIndex(this.styleIdx);
    const style = customStyle
      ? {
          id: customStyle.id,
          name: customStyle.name,
          cat: customStyle.cat,
          tempo: customStyle.tempo,
          groove: customStyle.pattern.useAngklung ? 'angklung' : 'custom',
        }
      : STYLES[this.styleIdx] || STYLES[0];
    const v = this.mainVar;
    const rootMidi = 36 + this.chordRoot;
    const intervals = getChordIntervals(this.chordType);
    const thirdIv = intervals[1] ?? 4;
    const fifthIv = intervals[2] ?? 7;
    const chordMidis = intervals.map((iv) => 60 + this.chordRoot + iv);
    const fifthMidi = rootMidi + fifthIv;
    const octRootMidi = rootMidi + 12;

    let stateChanged = false;

    if (s === 0) {
      const prevSection = this.sectionType;
      if (this.justStartedArranger) {
        this.justStartedArranger = false;
      } else if (this.pendingSection) {
        this.sectionType = this.pendingSection.type;
        if (this.pendingSection.mainVar !== undefined) this.mainVar = this.pendingSection.mainVar;
        if (this.pendingSection.subVar !== undefined) this.subVar = this.pendingSection.subVar;
        if (this.pendingSection.fillType !== undefined) this.fillType = this.pendingSection.fillType;
        this.pendingSection = null;
        if (
          this.sectionType === 'MAIN' &&
          (prevSection === 'INTRO' || prevSection === 'FILL' || prevSection === 'BREAK')
        ) {
          this.justEnteredMainFromTransition = true;
        }
        stateChanged = true;
      } else if (
        this.sectionType === 'INTRO' ||
        this.sectionType === 'FILL' ||
        this.sectionType === 'BREAK'
      ) {
        this.sectionType = 'MAIN';
        this.justEnteredMainFromTransition = true;
        stateChanged = true;
      }
    }

    if (s % 4 === 0) {
      this.beat = s / 4;
      if (s === 0) this.bar++;
      stateChanged = true;
    }

    if (stateChanged) this.emit();

    this.handleChoirArrangerStep(s);

    if (this.sectionType === 'INTRO') {
      this.runIntroStep(s, this.subVar, chordMidis, rootMidi, fifthMidi, style.groove);
      this.advanceStep();
      return;
    }
    if (this.sectionType === 'ENDING') {
      this.runEndingStep(s, this.subVar, chordMidis, rootMidi, style.groove);
      this.advanceStep();
      return;
    }
    if (this.sectionType === 'BREAK' && s < 12) {
      this.advanceStep();
      return;
    }
    if (this.sectionType === 'FILL' || (this.sectionType === 'BREAK' && s >= 12)) {
      this.runFillPattern(s, this.fillType, chordMidis, fifthMidi, style.groove);
      this.advanceStep();
      return;
    }

    // Automatic Crash Cymbal / Gong transition accent on step 0 when entering MAIN from FILL / INTRO / BREAK
    if (s === 0 && this.justEnteredMainFromTransition) {
      this.justEnteredMainFromTransition = false;
      if (style.groove === 'angklung') {
        this.playGoongSunda(0.88);
      } else if (
        style.groove === 'campursari' ||
        style.groove === 'langgam' ||
        style.groove === 'campursari_cong' ||
        style.groove === 'campursari_tayub'
      ) {
        this.playGong(0.86);
      } else if (style.groove === 'ambyar' || style.groove === 'koplo_kempul') {
        this.playGong(0.82);
        this.playStudioCymbal(0.55);
      } else if (
        style.groove === 'keroncong' ||
        style.groove === 'keroncong_stambul' ||
        style.groove === 'keroncong_modern'
      ) {
        this.playCelloPizzicato(rootMidi + 12, 0.9, 0.35);
      } else {
        this.playStudioCymbal(0.76);
      }
    }

    // --- 0. USER UPLOADED CUSTOM STYLE (.STY / .PRS / .STL / .CKF / .JSON) ---
    if (customStyle) {
      const hasDistinctVariations = Boolean(customStyle.variations && customStyle.variations.length >= 4);
      const pat = (hasDistinctVariations ? customStyle.variations![v] : customStyle.pattern) || customStyle.pattern;
      const stepDrums = pat.drums[s] || [];
      stepDrums.forEach((hit, idx) => {
        // Balanced velocity: primary hit smooth, secondary layered hit slightly tucked
        const hitVel = idx === 0 ? 0.84 : 0.68;
        this.triggerCustomDrumHit(hit, hitVel);
      });

      // Only add gentle auto-variation percussion if the style did NOT supply its own Main A-D variations
      if (!hasDistinctVariations && stepDrums.length === 0) {
        if (v >= 1 && (s === 6 || s === 14)) {
          this.triggerCustomDrumHit(pat.useAngklung ? 'jaipong_ping' : 'hihat', 0.72);
        }
        if (v >= 2 && (s === 10 || s === 15)) {
          this.triggerCustomDrumHit(pat.useAngklung ? 'jaipong_plak' : 'tak', 0.68);
        }
      }

      if (pat.saronSteps && pat.saronSteps[s]) {
        const deg = (pat.saronSteps[s] - 1) % intervals.length;
        this.playSaronTone(60 + this.chordRoot + intervals[deg], 0.62, 0.5);
      }

      if (this.acmp) {
        const bCode = pat.bassSteps[s] || 0;
        if (bCode > 0) {
          const bMidi = bCode === 2 ? fifthMidi : bCode === 3 ? octRootMidi : rootMidi;
          if (pat.useAngklung) this.playAngklungBass(bMidi, 0.84, 0.25);
          else this.playAcmpBass(bMidi, 0.24);
        }

        const cCode = pat.chordSteps[s] || 0;
        if (cCode > 0) {
          if (pat.useAngklung) {
            this.playAngklungChordShake(chordMidis, cCode >= 2 ? 2 : 1, 0.64);
          } else {
            this.playAcmpChordStab(
              chordMidis,
              cCode === 2 ? 'arp' : cCode === 3 ? 'cak' : 'stab',
              0.15,
            );
          }
        }
      }

      this.advanceStep();
      return;
    }

    // --- 1. KOPLO JARANAN PRO (Unmistakable Koplo TAK - DUT - DANG + Ciblon Jaranan + Tambourine + Guitar Chop!) ---
    if (style.groove === 'koplo') {
      // Signature Indonesian Koplo Ketipung: "DUT - (tak) - DUT - TAK - DANG - (thung) - TAK - DUT"
      if (s === 0) this.playKetipungDut(1.05);
      if (s === 4 || s === 12) this.playKendangTak(1.05);
      if (s === 6) this.playKetipungDut(1.0);
      if (s === 8) this.playKendangDang(1.02);
      if (v >= 1 && s === 14) this.playKetipungDut(1.0);
      if (v >= 1 && (s === 2 || s === 10)) this.playKendangCiblonThung(0.92);
      if (v >= 2 && (s === 7 || s === 15)) this.playKendangTak(0.95);
      if (v >= 2 && s === 11) this.playKendangCiblonSlap(0.9);
      if (v === 3 && (s === 3 || s === 13)) this.playKendangDang(0.92);

      // Subtle 16th-note tambourine / hi-hat energy on Main B–D
      if (v >= 1 && s % 2 === 1) this.playTambourineShimmer(v >= 2 ? 0.62 : 0.45);
      if (v >= 2 && s % 4 === 2) this.playStudioHiHat(0.38, false);

      // Jaranan Saron accents on Main C & D
      if (v >= 2 && (s === 0 || s === 4 || s === 8 || s === 12)) {
        const jarananIv = s % 8 === 0 ? 0 : thirdIv;
        this.playSaronTone(60 + this.chordRoot + jarananIv, 0.56, 0.45);
      }

      if (this.acmp) {
        if (s === 0) this.playAcmpBass(rootMidi, 0.24);
        else if (s === 8) this.playAcmpBass(v >= 2 ? fifthMidi : rootMidi, 0.22);
        else if (v >= 1 && s === 6) this.playAcmpBass(rootMidi, 0.16);
        else if (v >= 2 && s === 12) this.playAcmpBass(fifthMidi, 0.16);
        else if (v === 3 && s === 14) this.playAcmpBass(octRootMidi, 0.14);

        if (v === 0 && (s === 4 || s === 12)) this.playDangdutGuitarChop(chordMidis, 0.8);
        else if (v === 1 && (s === 2 || s === 6 || s === 12)) {
          this.playDangdutGuitarChop(chordMidis, 0.78);
        } else if (v === 2 && (s === 2 || s === 6 || s === 10 || s === 14)) {
          this.playDangdutGuitarChop(chordMidis, 0.82);
        } else if (v === 3 && s % 2 === 0) {
          this.playDangdutGuitarChop(chordMidis, s % 4 === 2 ? 0.84 : 0.56);
        }
      }

    // --- 2. DANGDUT KLASIK SONETA (Iconic "DANG - TAK - DUT - DANG - TAK" + Tambourine + Rhythm Guitar) ---
    } else if (style.groove === 'dangdut') {
      // Classic unmistakable Dangdut: "DUNG/DANG - TAK - DUT - DANG - TAK - (dut)"
      if (s === 0) {
        this.playKendangDung(0.95);
        this.playKendangDang(0.85);
      }
      if (s === 4 || s === 12) this.playKendangTak(1.05);
      if (s === 6) this.playKetipungDut(1.04);
      if (s === 8) this.playKendangDang(1.02);
      if (v >= 1 && s === 14) this.playKetipungDut(0.98);
      if (v >= 1 && s === 10) this.playKendangTak(0.94);
      if (v >= 2 && (s === 2 || s === 11)) this.playKendangCiblonThung(0.86);
      if (v === 3 && (s === 7 || s === 15)) this.playKendangTak(0.96);

      // Authentic Soneta tambourine shimmer
      if (v >= 1 && s % 2 === 1) this.playTambourineShimmer(0.55);
      if (v >= 2 && (s === 4 || s === 12)) this.playStudioHiHat(0.35, false);

      if (this.acmp) {
        if (s === 0 || s === 8) this.playAcmpBass(s === 8 && v >= 1 ? fifthMidi : rootMidi, 0.28);
        if (v >= 2 && s === 6) this.playAcmpBass(fifthMidi, 0.18);
        if (v === 0 && (s === 4 || s === 12)) this.playDangdutGuitarChop(chordMidis, 0.82);
        else if (v === 1 && (s === 4 || s === 10 || s === 12)) {
          this.playDangdutGuitarChop(chordMidis, 0.84);
        } else if (v >= 2 && (s === 2 || s === 6 || s === 10 || s === 14)) {
          this.playDangdutGuitarChop(chordMidis, 0.82);
        }
      }

    // --- 3. CAMPURSARI SRAGENAN (Lively Ciblon DANG-THUNG-TAK-KET + Saron Imbal + Bonang + Guitar) ---
    } else if (style.groove === 'campursari') {
      // Energetic Javanese Kendang Ciblon groove ("DANG - thung - TAK - ket - DANG - thung - TAK - ket")
      if (s === 0) this.playKendangDang(1.05);
      if (s === 4 || s === 12) this.playKendangCiblonThung(1.0);
      if (s === 6 || s === 14) this.playKendangTak(0.96);
      if (s === 8) this.playKendangDang(0.98);
      if (v >= 1 && (s === 2 || s === 10)) this.playKendangCiblonSlap(0.94);
      if (v >= 2 && (s === 3 || s === 11 || s === 15)) this.playKendangTak(0.92);
      if (v === 3 && (s === 7 || s === 13)) this.playKendangCiblonThung(0.96);

      // Gong Ageng & Kenong/Kempul punctuation
      if (s === 0 && ((v === 0 && this.bar % 2 === 0) || v >= 1)) this.playGong(0.9);
      if (s === 4 || s === 12) this.playKenong(48 + this.chordRoot + fifthIv, 0.62);

      // Strong Saron Barung balungan & interlocking imbal on Main C/D
      const saronPattern = [0, thirdIv, fifthIv, thirdIv];
      const saronStepDiv = v >= 2 ? 2 : 4;
      if (s % saronStepDiv === 0) {
        const idx = Math.floor(s / saronStepDiv) % saronPattern.length;
        const saronNote = 60 + this.chordRoot + saronPattern[idx];
        this.playSaronTone(saronNote, 0.86, 0.7);
      }

      // Bonang Penerus interlocking mipil
      if ((v >= 1 && s % 2 === 1) || (v === 3 && s % 2 === 0)) {
        const bIv = intervals[s % intervals.length];
        this.playBonangTone(60 + this.chordRoot + bIv, 0.54, 0.42);
      }

      // Siter Kecapi fills
      if (v >= 1 && s % 4 === 2) {
        this.playSiterTone(60 + this.chordRoot + thirdIv, 0.48, 0.52);
      }

      if (this.acmp) {
        if (s === 0 || s === 8) this.playAcmpBass(s === 8 && v >= 1 ? fifthMidi : rootMidi, 0.32);
        if (v === 3 && s === 12) this.playAcmpBass(fifthMidi, 0.22);
        if (v >= 1 && (s === 4 || s === 12)) this.playDangdutGuitarChop(chordMidis, 0.68);
        if (v >= 2 && (s === 2 || s === 10)) this.playDangdutGuitarChop(chordMidis, 0.58);
      }

    // --- 4. LANGGAM JAWA PELOG (Serene Lyrical Javanese: Prominent Siter + Expressive Rebab + Suling + Soft Ciblon) ---
    } else if (style.groove === 'langgam') {
      // Gentle, dignified Javanese Ketipung / Ciblon pulse
      if (s === 0) this.playKendangDang(0.76);
      if (s === 8) this.playKendangDung(0.72);
      if (s === 4 || s === 12) this.playKendangCiblonThung(0.68);
      if (v >= 1 && (s === 6 || s === 14)) this.playKendangTak(0.6);
      if (v >= 2 && (s === 10 || s === 15)) this.playKendangCiblonSlap(0.62);

      // Deep ceremonial Gong Ageng & warm Kenong
      if (s === 0 && (this.bar % 2 === 0 || v >= 2)) this.playGong(0.86);
      if (s === 4 || s === 12) this.playKenong(48 + this.chordRoot + fifthIv, 0.66);

      // Prominent Siter Kecapi flowing arpeggios (hallmark of Langgam Jawa)
      const siterPattern = [0, thirdIv, fifthIv, 12, fifthIv, thirdIv, 0, fifthIv];
      if (s % 2 === 0) {
        const sIv = siterPattern[(s / 2) % siterPattern.length];
        this.playSiterTone(60 + this.chordRoot + sIv, v >= 1 ? 0.64 : 0.56, 0.72);
      }
      if (v >= 2 && s % 2 === 1) {
        const sIv = intervals[s % intervals.length];
        this.playSiterTone(60 + this.chordRoot + sIv + 12, 0.44, 0.52);
      }

      // Soft, spacious Saron balungan (gentle, never crowding the melody)
      if (s === 0 || s === 8) {
        const saronNote = 60 + this.chordRoot + (s === 0 ? 0 : fifthIv);
        this.playSaronTone(saronNote, 0.6, 1.05);
      }
      if (v >= 2 && (s === 4 || s === 12)) {
        this.playBonangTone(60 + this.chordRoot + thirdIv, 0.44, 0.6);
      }

      // Expressive Rebab Gesek & soft Suling Bambu lyrical counter-melody
      if (s === 0 || s === 8) {
        this.playRebabTone(60 + this.chordRoot + (s === 0 ? fifthIv : thirdIv), 0.48, 1.05);
      }
      if (v >= 1 && (s === 4 || s === 12)) {
        this.playFluteTone(60 + this.chordRoot + (s === 4 ? 12 : fifthIv), 0.36, 0.72);
      }

      if (this.acmp) {
        if (s === 0) this.playAcmpBass(rootMidi, 0.52);
        if (s === 8) this.playAcmpBass(fifthMidi, 0.48);
      }

    // --- 5. CAMPURSARI KOPLO AMBYAR (Full Fusion: Strong TAK-DUT-DANG + Kendang Ciblon + Saron + Tambourine!) ---
    } else if (style.groove === 'ambyar') {
      // Unmistakable Koplo Ketipung + Ciblon DANG drive
      if (s === 0) this.playKetipungDut(1.05);
      if (s === 4 || s === 12) this.playKendangTak(1.04);
      if (s === 6) this.playKetipungDut(1.0);
      if (s === 8) this.playKendangDang(1.04);
      if (v >= 1 && s === 14) this.playKetipungDut(0.98);

      // Strong Javanese Kendang Ciblon interwoven + tambourine
      if (s === 2 || s === 10) this.playKendangCiblonThung(0.96);
      if (v >= 1 && (s === 7 || s === 15)) this.playKendangCiblonSlap(0.94);
      if (v >= 1 && s % 2 === 1) this.playTambourineShimmer(0.5);
      if (v >= 2 && s === 11) this.playKendangDang(0.92);

      // Strong Saron Barung & Gong Ageng
      if (s === 0 && (this.bar % 2 === 0 || v >= 2)) this.playGong(0.85);
      const ambyarSaron = [0, fifthIv, thirdIv, fifthIv];
      if (s % (v >= 2 ? 2 : 4) === 0) {
        const iv = ambyarSaron[Math.floor(s / (v >= 2 ? 2 : 4)) % ambyarSaron.length];
        this.playSaronTone(60 + this.chordRoot + iv, 0.82, 0.62);
      }
      if (v >= 1 && s % 4 === 2) {
        this.playBonangTone(60 + this.chordRoot + intervals[s % intervals.length], 0.5, 0.35);
      }

      if (this.acmp) {
        if (s === 0) this.playAcmpBass(rootMidi, 0.24);
        else if (s === 8) this.playAcmpBass(fifthMidi, 0.22);
        else if (v >= 1 && s === 6) this.playAcmpBass(rootMidi, 0.16);
        else if (v >= 2 && s === 14) this.playAcmpBass(octRootMidi, 0.14);

        if (v === 0 && (s === 4 || s === 12)) this.playDangdutGuitarChop(chordMidis, 0.76);
        else if (v >= 1 && (s === 2 || s === 6 || s === 10 || s === 14)) {
          this.playDangdutGuitarChop(chordMidis, 0.74);
        }
      }

    // --- 6. KERONCONG ASLI CAK-CUK (Authentic Cello Pizzicato + Distinct Cak vs Cuk + Contrabass + Flute) ---
    } else if (style.groove === 'keroncong') {
      // Iconic Keroncong Cello Pizzicato rhythm (emulates kendang-like syncopated keroncong cello!)
      if (s === 0) this.playCelloPizzicato(rootMidi + 12, 0.9, 0.26);
      if (s === 3 || s === 11) this.playCelloPizzicato(fifthMidi + 12, 0.72, 0.18);
      if (s === 6) this.playCelloPizzicato(rootMidi + 12, 0.82, 0.2);
      if (s === 8) this.playCelloPizzicato(fifthMidi + 12, 0.86, 0.24);
      if (v >= 1 && (s === 10 || s === 14)) this.playCelloPizzicato(rootMidi + 12, 0.78, 0.18);
      if (v >= 2 && (s === 5 || s === 13 || s === 15)) {
        this.playCelloPizzicato(rootMidi + 12 + thirdIv, 0.7, 0.16);
      }

      if (this.acmp) {
        // Warm walking acoustic Contrabass
        if (s === 0) this.playAcmpBass(rootMidi, 0.44);
        else if (s === 8) this.playAcmpBass(v >= 1 ? fifthMidi : rootMidi, 0.42);
        else if (v >= 2 && s === 12) this.playAcmpBass(rootMidi + thirdIv, 0.26);

        // Interlocking Cuk (warm nylon mid-range arpeggio on beats) vs Cak (crisp high off-beat chops)
        if (s % 4 === 0) this.playKeroncongCuk(chordMidis, 0.82);
        if (s % 4 === 2) this.playKeroncongCak(chordMidis, v >= 2 ? 0.86 : 0.78);
        if (v >= 2 && (s === 1 || s === 5 || s === 9 || s === 13)) {
          this.playKeroncongCak(chordMidis, 0.46);
        }

        // Soft Keroncong Flute / Violin counter-melody on Main C & D
        if (v >= 2 && (s === 0 || s === 8)) {
          this.playFluteTone(60 + this.chordRoot + (s === 0 ? fifthIv : thirdIv) + 12, 0.34, 0.68);
        }
      }

    // --- 7. ANGKLUNG & JAIPONG SUNDA (Authentic West Javanese Bamboo Angklung + Calung + Arumba Bass + Kendang Jaipong) ---
    } else if (style.groove === 'angklung') {
      // Kendang Jaipong Sunda (Indung Dong + Kulanter Plak/Ping) + Goong Sunda
      if (s === 0) this.playJaipongDong(0.98);
      if (s === 8) this.playJaipongDong(0.9);
      if (s === 4 || s === 12) this.playJaipongPlak(0.95);
      if (s === 14) this.playJaipongPing(0.86);
      if (v >= 1 && s === 6) this.playJaipongDong(0.84);
      if (v >= 1 && (s === 2 || s === 10)) this.playJaipongPing(0.86);
      if (v >= 2 && (s === 7 || s === 15)) this.playJaipongPlak(0.9);
      if (v >= 2 && s === 11) this.playJaipongPing(0.88);
      if (v === 3 && (s === 3 || s === 13)) this.playJaipongPing(0.92);

      // Goong Sunda wilet punctuation
      if (s === 0 && (this.bar % 2 === 0 || v >= 2)) {
        this.playGoongSunda(0.84);
      }

      if (this.acmp) {
        // Bass Bambu Arumba (hollow low bamboo tubes)
        if (s === 0) this.playAngklungBass(rootMidi, 0.94, 0.3);
        else if (s === 8) this.playAngklungBass(v >= 1 ? fifthMidi : rootMidi, 0.9, 0.28);
        else if (v >= 1 && s === 6) this.playAngklungBass(rootMidi, 0.8, 0.2);
        else if (v >= 2 && s === 12) this.playAngklungBass(fifthMidi, 0.82, 0.2);
        else if (v === 3 && s === 14) this.playAngklungBass(octRootMidi, 0.78, 0.18);

        // Angklung Pengiring (Authentic West Javanese Bamboo Chord Shakes: Kurulung & Centok!)
        if (v === 0) {
          // Main A: Warm bamboo kurulung on downbeats + crisp off-beat centok
          if (s === 0 || s === 8) this.playAngklungChordShake(chordMidis, 3, 0.72);
          if (s === 4 || s === 12) this.playAngklungChordShake(chordMidis, 1, 0.62);
        } else if (v === 1) {
          // Main B: Bouncy Arumba Angklung with off-beat bamboo centok
          if (s === 0 || s === 8) this.playAngklungChordShake(chordMidis, 3, 0.74);
          if (s === 2 || s === 6 || s === 10 || s === 14) {
            this.playAngklungChordShake(chordMidis, 1, 0.56);
          }
          if (s === 4 || s === 12) this.playAngklungChordShake(chordMidis, 2, 0.64);
        } else if (v === 2) {
          // Main C: Full Angklung Ensemble + Interlocking Calung Bambu
          if (s === 0 || s === 8) this.playAngklungChordShake(chordMidis, 3, 0.74);
          if (s === 2 || s === 6 || s === 10 || s === 14) {
            this.playAngklungChordShake(
              chordMidis.map((n) => n + 12),
              1,
              0.5,
            );
          }
          if (s % 2 === 0) {
            const calungPattern = [0, thirdIv, fifthIv, 12, fifthIv, thirdIv, 0, fifthIv];
            const cNote = 60 + this.chordRoot + calungPattern[(s / 2) % calungPattern.length];
            this.playCalungTone(cNote, 0.64, 0.22);
          }
        } else {
          // Main D: Rampak Angklung & Jaipong Meriah
          if (s === 0 || s === 4 || s === 8 || s === 12) {
            this.playAngklungChordShake(chordMidis, 3, 0.74);
          }
          if (s === 2 || s === 6 || s === 10 || s === 14) {
            this.playAngklungChordShake(
              chordMidis.map((n) => n + 12),
              2,
              0.52,
            );
          }
          if (s % 2 === 0) {
            const calungPattern = [0, fifthIv, thirdIv, 12, fifthIv, thirdIv, 12, fifthIv];
            const cNote = 60 + this.chordRoot + calungPattern[(s / 2) % calungPattern.length];
            this.playCalungTone(cNote, 0.68, 0.2);
          }
        }
      }

    // --- 8. CAMPURSARI CONGDUT (Keroncong Cak-Cuk + Cello + Kendang Ciblon + Saron + Siter + Gong) ---
    } else if (style.groove === 'campursari_cong') {
      // Blend of Keroncong Cello Pizzicato & Dangdut/Ciblon Kendang
      if (s === 0) {
        this.playKendangDang(0.92);
        this.playCelloPizzicato(rootMidi + 12, 0.78, 0.24);
      }
      if (s === 4 || s === 12) this.playKendangTak(0.94);
      if (s === 6) this.playKetipungDut(0.92);
      if (s === 8) {
        this.playKendangCiblonThung(0.92);
        this.playCelloPizzicato(fifthMidi + 12, 0.76, 0.22);
      }
      if (v >= 1 && s === 14) this.playKetipungDut(0.88);
      if (v >= 2 && (s === 2 || s === 10)) this.playKendangCiblonSlap(0.84);
      if (v >= 2 && (s === 3 || s === 11)) this.playCelloPizzicato(fifthMidi + 12, 0.65, 0.16);
      if (v === 3 && (s === 7 || s === 15)) this.playKendangTak(0.88);

      // Gong Ageng & Kenong
      if (s === 0 && (this.bar % 2 === 0 || v >= 2)) this.playGong(0.82);
      if (s === 4 || s === 12) this.playKenong(48 + this.chordRoot + fifthIv, 0.56);

      // Gentle Saron & Siter ornamentation
      if (s === 0 || s === 8 || (v >= 2 && (s === 4 || s === 12))) {
        const degIv = s % 8 === 0 ? 0 : s === 4 ? thirdIv : fifthIv;
        this.playSaronTone(60 + this.chordRoot + degIv, 0.64, 0.62);
      }
      if (v >= 1 && s % 4 === 2) {
        this.playSiterTone(60 + this.chordRoot + fifthIv, 0.48, 0.54);
      }

      if (this.acmp) {
        if (s === 0) this.playAcmpBass(rootMidi, 0.36);
        else if (s === 8) this.playAcmpBass(v >= 1 ? fifthMidi : rootMidi, 0.34);
        else if (v >= 2 && s === 12) this.playAcmpBass(rootMidi + thirdIv, 0.22);

        // Signature Keroncong Cuk (beats) + Cak (off-beats)
        if (s % 4 === 0) this.playKeroncongCuk(chordMidis, 0.76);
        if (s % 4 === 2) this.playKeroncongCak(chordMidis, v >= 1 ? 0.78 : 0.7);
        if (v === 3 && (s === 1 || s === 9)) this.playKeroncongCak(chordMidis, 0.44);
      }

    // --- 9. CAMPURSARI TAYUB GENDING (Energetic Javanese Tayub Ciblon + Saron Imbal + Bonang Mipil + Gong) ---
    } else if (style.groove === 'campursari_tayub') {
      // Lively Javanese Tayub Ciblon ("DANG - thung - plak - TAK - ket - DANG - thung - TAK")
      if (s === 0) this.playKendangDang(1.04);
      if (s === 2 || s === 10) this.playKendangCiblonThung(0.95);
      if (s === 4 || s === 12) this.playKendangCiblonSlap(0.98);
      if (s === 6 || s === 14) this.playKendangTak(0.96);
      if (s === 8) this.playKendangDang(1.0);
      if (v >= 1 && (s === 3 || s === 11)) this.playKendangTak(0.88);
      if (v >= 2 && (s === 7 || s === 15)) this.playKendangCiblonThung(0.94);
      if (v === 3 && (s === 5 || s === 13)) this.playKendangCiblonSlap(0.92);

      // Ceremonial Gong Ageng & crisp Kenong/Kempul
      if (s === 0 && (this.bar % 2 === 0 || v >= 1)) this.playGong(0.92);
      if (s === 4 || s === 8 || s === 12) {
        this.playKenong(48 + this.chordRoot + (s === 8 ? 0 : fifthIv), 0.64);
      }

      // Interlocking Saron Imbal (signature Tayub energy)
      const tayubSaron = [0, thirdIv, fifthIv, 12, fifthIv, thirdIv, fifthIv, thirdIv];
      const div = v >= 1 ? 2 : 4;
      if (s % div === 0) {
        const iv = tayubSaron[Math.floor(s / div) % tayubSaron.length];
        this.playSaronTone(60 + this.chordRoot + iv, 0.84, 0.56);
      }

      // Bonang Penerus lively mipil
      if (s % 2 === 1) {
        const bIv = intervals[s % intervals.length];
        this.playBonangTone(60 + this.chordRoot + bIv, v >= 2 ? 0.62 : 0.5, 0.36);
      }
      if (v >= 2 && (s === 0 || s === 8)) {
        this.playRebabTone(60 + this.chordRoot + (s === 0 ? fifthIv : thirdIv), 0.42, 0.78);
      }

      if (this.acmp) {
        if (s === 0) this.playAcmpBass(rootMidi, 0.32);
        else if (s === 8) this.playAcmpBass(fifthMidi, 0.3);
        else if (v >= 2 && s === 12) this.playAcmpBass(octRootMidi, 0.22);
        if (v >= 1 && s % 4 === 2) this.playSiterTone(60 + this.chordRoot + thirdIv, 0.54, 0.48);
      }

    // --- 10. KERONCONG STAMBUL KLASIK (Romantic Slow Keroncong: Flowing Cuk + Crisp Cak + Rebab/Suling) ---
    } else if (style.groove === 'keroncong_stambul') {
      // Expressive slow Stambul Cello Pizzicato
      if (s === 0) this.playCelloPizzicato(rootMidi + 12, 0.88, 0.34);
      if (s === 4) this.playCelloPizzicato(rootMidi + 12 + thirdIv, 0.74, 0.24);
      if (s === 8) this.playCelloPizzicato(fifthMidi + 12, 0.86, 0.32);
      if (s === 12) this.playCelloPizzicato(rootMidi + 12 + fifthIv, 0.76, 0.24);
      if (v >= 1 && (s === 6 || s === 14)) this.playCelloPizzicato(rootMidi + 12, 0.72, 0.2);
      if (v >= 2 && (s === 3 || s === 11)) this.playCelloPizzicato(fifthMidi + 12, 0.68, 0.18);

      if (this.acmp) {
        // Warm slow Contrabass walking line
        if (s === 0) this.playAcmpBass(rootMidi, 0.56);
        else if (s === 8) this.playAcmpBass(fifthMidi, 0.54);
        else if (v >= 1 && s === 12) this.playAcmpBass(rootMidi + thirdIv, 0.36);

        // Interlocking Cuk (flowing arpeggio on beats) & Cak (delicate double off-beats)
        if (s % 4 === 0) this.playKeroncongCuk(chordMidis, 0.82);
        if (s % 4 === 2) this.playKeroncongCak(chordMidis, 0.76);
        if (v >= 1 && (s === 3 || s === 7 || s === 11 || s === 15)) {
          this.playKeroncongCak(chordMidis, 0.52);
        }

        // Romantic Stambul Flute & Violin/Rebab lyrical swells
        if (s === 0) {
          this.playFluteTone(60 + this.chordRoot + fifthIv + 12, 0.38, 0.92);
        }
        if (v >= 1 && s === 8) {
          this.playRebabTone(60 + this.chordRoot + thirdIv, 0.42, 0.95);
        }
        if (v >= 2 && s === 12) {
          this.playFluteTone(60 + this.chordRoot + 12, 0.34, 0.65);
        }
      }

    // --- 11. KERONCONG MODERN BOSSA (Upbeat Keroncong Pop: Cak-Cuk + Cello + Soft Hi-Hat/Shaker + E.Piano) ---
    } else if (style.groove === 'keroncong_modern') {
      // Bossa-inflected Keroncong Cello + gentle acoustic drum/shaker pulse
      if (s === 0) {
        this.playCelloPizzicato(rootMidi + 12, 0.84, 0.24);
        this.playStudioKick(0.68);
      }
      if (s === 6 || s === 8) this.playCelloPizzicato(fifthMidi + 12, 0.76, 0.2);
      if (s === 10 && v >= 1) this.playStudioKick(0.62);
      if (s === 14) this.playCelloPizzicato(rootMidi + 12, 0.78, 0.18);

      // Soft bossa hi-hat & tambourine shimmer
      if (s % 2 === 0) this.playStudioHiHat(s % 4 === 0 ? 0.44 : 0.32, false);
      if (v >= 1 && (s === 3 || s === 6 || s === 10 || s === 14)) {
        this.playTambourineShimmer(0.42);
      }
      if (v >= 2 && (s === 4 || s === 12)) this.playStudioSnare(0.46);

      if (this.acmp) {
        if (s === 0) this.playAcmpBass(rootMidi, 0.38);
        else if (s === 6) this.playAcmpBass(fifthMidi, 0.24);
        else if (s === 8) this.playAcmpBass(fifthMidi, 0.36);
        else if (v >= 2 && s === 14) this.playAcmpBass(octRootMidi, 0.2);

        // Crisp Cuk & Cak paired with warm modern E.Piano/Pop Pad chords
        if (s % 4 === 0) this.playKeroncongCuk(chordMidis, 0.74);
        if (s % 4 === 2) this.playKeroncongCak(chordMidis, 0.76);
        if (v >= 1 && (s === 0 || s === 6 || s === 12)) {
          this.playPopPadChord(chordMidis, 0.42, 0.68, v >= 2);
        }
      }

    // --- 12. DANGDUT KOPLO PANTURA (High-Energy East Java/Pantura Double Ketipung + Kick + Rapid Tak + Guitar) ---
    } else if (style.groove === 'koplo_pantura') {
      // Punchy Pantura Koplo: layered Studio Kick + Ketipung Dut + rapid Kendang Tak/Ciblon
      if (s === 0) {
        this.playStudioKick(0.86);
        this.playKetipungDut(1.06);
      }
      if (s === 4 || s === 12) this.playKendangTak(1.06);
      if (s === 6 || s === 14) this.playKetipungDut(1.02);
      if (s === 8) {
        this.playStudioKick(0.82);
        this.playKendangDang(1.04);
      }
      if (s === 2 || s === 10) this.playKendangCiblonThung(0.92);
      if (v >= 1 && (s === 7 || s === 15)) this.playKendangTak(0.96);
      if (v >= 2 && (s === 3 || s === 11)) this.playKendangCiblonSlap(0.94);
      if (v === 3 && (s === 5 || s === 13)) this.playKetipungDut(0.96);

      // Driving Pantura tambourine + crisp off-beat hi-hat
      if (s % 2 === 1) this.playTambourineShimmer(v >= 2 ? 0.64 : 0.48);
      if (v >= 1 && s % 4 === 2) this.playStudioHiHat(0.46, v >= 2 && s === 14);
      if (v === 3 && s === 0 && this.bar % 2 === 0) this.playStudioCymbal(0.58);

      if (this.acmp) {
        // Energetic walking Pantura octave bass
        if (s === 0) this.playAcmpBass(rootMidi, 0.22);
        else if (s === 4 && v >= 2) this.playAcmpBass(octRootMidi, 0.14);
        else if (s === 6) this.playAcmpBass(rootMidi, 0.16);
        else if (s === 8) this.playAcmpBass(fifthMidi, 0.22);
        else if (s === 12 && v >= 1) this.playAcmpBass(fifthMidi, 0.16);
        else if (s === 14) this.playAcmpBass(octRootMidi, 0.14);

        // Tight syncopated Dangdut guitar chops
        if (v === 0 && (s === 2 || s === 6 || s === 10 || s === 14)) {
          this.playDangdutGuitarChop(chordMidis, 0.8);
        } else if (v >= 1 && s % 2 === 0) {
          this.playDangdutGuitarChop(chordMidis, s % 4 === 2 ? 0.86 : 0.56);
        }
        if (v >= 2 && (s === 0 || s === 8)) {
          this.playAcmpChordStab(chordMidis, 'stab', 0.14);
        }
      }

    // --- 13. KOPLO KENDANG KEMPUL (Banyuwangi / Jatim Koplo + Kempul/Kenong + Gong + Ciblon + Guitar) ---
    } else if (style.groove === 'koplo_kempul') {
      // Banyuwangi Kendang Kempul Koplo drive
      if (s === 0) this.playKetipungDut(1.04);
      if (s === 4 || s === 12) this.playKendangTak(1.04);
      if (s === 6) this.playKetipungDut(0.98);
      if (s === 8) this.playKendangDang(1.02);
      if (s === 2 || s === 10) this.playKendangCiblonThung(0.96);
      if (v >= 1 && s === 14) this.playKetipungDut(0.98);
      if (v >= 1 && (s === 7 || s === 15)) this.playKendangCiblonSlap(0.92);
      if (v >= 2 && s % 2 === 1) this.playTambourineShimmer(0.52);

      // Signature Kendang Kempul: rhythmic Kempul/Kenong + Gong Ageng punctuation!
      if (s === 0 && (this.bar % 2 === 0 || v >= 1)) this.playGong(0.9);
      if (s === 4 || s === 12) this.playKenong(48 + this.chordRoot + fifthIv, 0.72);
      if (v >= 1 && s === 8) this.playKenong(48 + this.chordRoot, 0.64);
      if (v >= 2 && (s === 0 || s === 4 || s === 8 || s === 12)) {
        const kempulIv = s % 8 === 0 ? 0 : thirdIv;
        this.playSaronTone(60 + this.chordRoot + kempulIv, 0.68, 0.48);
      }

      if (this.acmp) {
        if (s === 0) this.playAcmpBass(rootMidi, 0.24);
        else if (s === 8) this.playAcmpBass(fifthMidi, 0.22);
        else if (v >= 1 && s === 6) this.playAcmpBass(rootMidi, 0.16);
        else if (v >= 2 && s === 14) this.playAcmpBass(octRootMidi, 0.14);

        if (v === 0 && (s === 4 || s === 12)) this.playDangdutGuitarChop(chordMidis, 0.78);
        else if (v >= 1 && (s === 2 || s === 6 || s === 10 || s === 14)) {
          this.playDangdutGuitarChop(chordMidis, 0.8);
        }
      }

    // --- 14. DANGDUT REMIX ORGAN (Organ Tunggal House/Disco Dangdut: 4-on-the-Floor Kick + Ketipung + Synth Stab) ---
    } else if (style.groove === 'dangdut_remix') {
      // 4-on-the-floor Club/Organ Tunggal Kick + Ketipung Koplo groove
      if (s % 4 === 0) this.playStudioKick(s % 8 === 0 ? 0.94 : 0.86);
      if (s === 4 || s === 12) {
        this.playStudioSnare(0.76);
        this.playKendangTak(0.94);
      }
      if (s === 6 || s === 14) this.playKetipungDut(0.98);
      if (s === 8) this.playKendangDang(0.92);
      if (v >= 1 && (s === 2 || s === 6 || s === 10 || s === 14)) {
        this.playStudioHiHat(0.62, true);
      }
      if (v >= 2 && (s === 3 || s === 11 || s === 15)) this.playKendangTak(0.9);
      if (v === 3 && s === 0 && this.bar % 2 === 0) this.playStudioCymbal(0.62);

      if (this.acmp) {
        // Pumping off-beat octave remix bass
        if (s === 0 || s === 8) this.playAcmpBass(s === 0 ? rootMidi : fifthMidi, 0.2);
        if (s === 2 || s === 6 || s === 10 || s === 14) {
          this.playAcmpBass(s >= 8 && v >= 1 ? fifthMidi + 12 : octRootMidi, 0.16);
        }

        // Crisp organ/synth stabs + off-beat guitar chops
        if (v === 0 && (s === 2 || s === 10)) this.playAcmpChordStab(chordMidis, 'stab', 0.16);
        else if (v === 1 && (s === 2 || s === 6 || s === 10 || s === 14)) {
          this.playAcmpChordStab(chordMidis, 'stab', 0.15);
        } else if (v >= 2 && (s === 0 || s === 3 || s === 6 || s === 8 || s === 11 || s === 14)) {
          this.playAcmpChordStab(chordMidis, s % 4 === 0 ? 'stab' : 'arp', 0.14);
        }
        if (v >= 2 && (s === 4 || s === 12)) this.playDangdutGuitarChop(chordMidis, 0.72);
      }

    // --- 15. DANGDUT MELAYU SLOW (Classic Emotional Orkes Melayu: Spacious Kendang + Suling + Strings Pad + Guitar) ---
    } else if (style.groove === 'dangdut_melayu') {
      // Gentle, expressive Orkes Melayu Kendang Dung-Dang + soft Ketipung Dut
      if (s === 0) this.playKendangDung(0.92);
      if (s === 4 || s === 12) this.playKendangTak(0.9);
      if (s === 6) this.playKetipungDut(0.92);
      if (s === 8) this.playKendangDang(0.92);
      if (v >= 1 && s === 14) this.playKetipungDut(0.84);
      if (v >= 1 && s % 2 === 1) this.playTambourineShimmer(0.44);
      if (v >= 2 && (s === 2 || s === 10)) this.playKendangCiblonThung(0.76);
      if (v === 3 && s === 15) this.playKendangTak(0.86);

      if (this.acmp) {
        if (s === 0) this.playAcmpBass(rootMidi, 0.42);
        else if (s === 8) this.playAcmpBass(fifthMidi, 0.38);
        else if (v >= 2 && s === 6) this.playAcmpBass(rootMidi + thirdIv, 0.24);

        // Warm strings/pad swell + clean acoustic Melayu guitar chops
        if (s === 0 || (v >= 1 && s === 8)) {
          this.playPopPadChord(chordMidis, 0.72, 0.76, v >= 2);
        }
        if (s === 4 || s === 12 || (v >= 2 && (s === 6 || s === 14))) {
          this.playDangdutGuitarChop(chordMidis, 0.72);
        }
        // Lyrical Suling Bambu ornament on Main B–D
        if (v >= 1 && s === 10) {
          this.playFluteTone(60 + this.chordRoot + fifthIv + 12, 0.34, 0.62);
        }
      }

    // --- 16. POP INDONESIA UPBEAT (Energetic Indonesian Pop-Rock: Driving 8th Drums + Bass + Rhythm Guitar + Piano) ---
    } else if (style.groove === 'pop_upbeat') {
      // Energetic Pop-Rock Studio Drum Kit
      if (s === 0 || s === 6 || s === 8) this.playStudioKick(s === 6 ? 0.8 : 0.94);
      if (v >= 1 && s === 10) this.playStudioKick(0.82);
      if (v >= 2 && s === 14) this.playStudioKick(0.78);
      if (s === 4 || s === 12) this.playStudioSnare(v >= 2 ? 0.92 : 0.84);
      if (v === 3 && (s === 7 || s === 15)) this.playStudioSnare(0.68);

      // Driving 8th / 16th Hi-Hat & Crash accents
      if (s % 2 === 0) this.playStudioHiHat(s % 4 === 0 ? 0.68 : 0.5, v >= 1 && s === 14);
      if (v >= 2 && s % 2 === 1) this.playStudioHiHat(0.36, false);
      if (v >= 2 && s === 0 && this.bar % 2 === 0) this.playStudioCymbal(0.64);

      if (this.acmp) {
        // Driving 8th-note Pop-Rock bassline
        if (s === 0 || s === 2) this.playAcmpBass(rootMidi, 0.24);
        else if (s === 4 || s === 6) this.playAcmpBass(v >= 1 ? fifthMidi : rootMidi, 0.22);
        else if (s === 8 || s === 10) this.playAcmpBass(fifthMidi, 0.24);
        else if (v >= 1 && (s === 12 || s === 14)) {
          this.playAcmpBass(s === 14 && v >= 2 ? octRootMidi : rootMidi, 0.2);
        }

        // Crisp rhythm guitar chops + full pop keyboard chords
        if (s === 0 || s === 6 || s === 8) {
          this.playPopPadChord(chordMidis, 0.44, 0.84, v >= 2);
        }
        if (s === 2 || s === 4 || s === 10 || s === 12 || (v >= 2 && s === 14)) {
          this.playDangdutGuitarChop(chordMidis, v >= 2 ? 0.78 : 0.68);
        }
      }

    // --- 17. POP INDONESIA AKUSTIK (Warm Acoustic Cafe Pop: Soft Kick/Snare + Plucked Acoustic Guitar + E.Piano) ---
    } else if (style.groove === 'pop_akustik') {
      // Light acoustic cajon/studio kit groove
      if (s === 0 || s === 10) this.playStudioKick(s === 0 ? 0.84 : 0.72);
      if (v >= 1 && s === 6) this.playStudioKick(0.68);
      if (s === 4 || s === 12) this.playStudioSnare(0.68);
      if (s % 2 === 0) this.playStudioHiHat(s % 4 === 0 ? 0.46 : 0.34, false);
      if (v >= 1 && (s === 2 || s === 6 || s === 10 || s === 14)) {
        this.playTambourineShimmer(0.42);
      }

      if (this.acmp) {
        if (s === 0) this.playAcmpBass(rootMidi, 0.46);
        else if (s === 8) this.playAcmpBass(fifthMidi, 0.42);
        else if (v >= 2 && s === 14) this.playAcmpBass(rootMidi + thirdIv, 0.24);

        // Acoustic fingerstyle guitar strums & arpeggios + warm E.Piano
        if (s === 0 || s === 6 || s === 8 || (v >= 2 && s === 12)) {
          this.playKeroncongCuk(chordMidis, 0.78);
        }
        if (s === 4 || s === 10 || s === 14) {
          this.playDangdutGuitarChop(chordMidis, 0.62);
        }
        if (v >= 1 && (s === 0 || s === 8)) {
          this.playPopPadChord(chordMidis, 0.7, 0.74, false);
        }
      }

    // --- 18. POP SLOW ROCK 90AN (Classic 90s Slow Rock Ballad: Heavy Spacious Kick/Snare + Lush Strings + Arp) ---
    } else if (style.groove === 'pop_slowrock') {
      // Heavy, dramatic 90s Slow Rock drum feel
      if (s === 0 || s === 6) this.playStudioKick(s === 0 ? 0.96 : 0.84);
      if (v >= 1 && s === 10) this.playStudioKick(0.86);
      if (v >= 2 && s === 14) this.playStudioKick(0.8);
      if (s === 4 || s === 12) this.playStudioSnare(v >= 2 ? 0.94 : 0.86);
      if (v === 3 && s === 15) this.playStudioSnare(0.72);

      // Slow spacious Hi-Hat & dramatic Crash Cymbal swells
      if (s % 2 === 0) this.playStudioHiHat(s % 4 === 0 ? 0.56 : 0.4, v >= 1 && s === 14);
      if (s === 0 && (this.bar % 2 === 0 || v >= 2)) this.playStudioCymbal(v >= 2 ? 0.72 : 0.56);

      if (this.acmp) {
        if (s === 0) this.playAcmpBass(rootMidi, 0.62);
        else if (s === 8) this.playAcmpBass(fifthMidi, 0.56);
        else if (v >= 1 && s === 6) this.playAcmpBass(rootMidi, 0.3);
        else if (v >= 2 && s === 12) this.playAcmpBass(fifthMidi, 0.32);

        // Lush sustained strings/pad chords + clean 90s slow rock arpeggio
        if (s === 0 || s === 8) {
          this.playPopPadChord(chordMidis, 0.95, 0.9, true);
        }
        if (v >= 1 && s % 2 === 0) {
          this.playAcmpChordStab(chordMidis, 'arp', 0.22);
        }
      }

    // --- 19. POP INDONESIA BALLAD (Clean Studio Pop Drums + Warm E.Piano/Pad + Melodic Bass) ---
    } else {
      // Studio Pop Ballad Drum Kit (zero kendang!)
      if (s === 0 || s === 8) this.playStudioKick(0.9);
      if (v >= 1 && s === 10) this.playStudioKick(0.76);
      if (v >= 2 && s === 6) this.playStudioKick(0.7);
      if (s === 4 || s === 12) this.playStudioSnare(v >= 2 ? 0.86 : 0.76);
      if (v === 3 && s === 15) this.playStudioSnare(0.62);

      // Crisp 8th / 16th Hi-Hat & bar-start Crash on Main C–D
      if (s % 2 === 0) this.playStudioHiHat(s % 4 === 0 ? 0.62 : 0.45, v >= 1 && s === 14);
      if (v >= 2 && s % 2 === 1) this.playStudioHiHat(0.32, false);
      if (v >= 2 && s === 0 && this.bar % 2 === 0) this.playStudioCymbal(0.55);

      if (this.acmp) {
        if (s === 0) this.playAcmpBass(rootMidi, 0.45);
        else if (s === 8) this.playAcmpBass(v >= 1 ? fifthMidi : rootMidi, 0.42);
        else if (v >= 2 && s === 6) this.playAcmpBass(fifthMidi, 0.24);
        else if (v === 3 && s === 14) this.playAcmpBass(octRootMidi, 0.22);

        if (v === 0 && (s === 0 || s === 8)) this.playPopPadChord(chordMidis, 0.72, 0.85, false);
        else if (v === 1 && (s === 0 || s === 6 || s === 8)) {
          this.playPopPadChord(chordMidis, 0.52, 0.82, s === 0);
        } else if (v >= 2 && s % 4 === 0) {
          this.playPopPadChord(chordMidis, 0.48, 0.86, true);
        }
      }
    }

    this.advanceStep();
  }

  private advanceStep(): void {
    this.step16 = (this.step16 + 1) % 16;
  }

  private pollArrangerClock = (): void => {
    if (!this.isPlaying || !this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    // Guard against browser background tab sleep catchup bursts
    if (now - this.nextStepTimeSec > 0.25) {
      this.nextStepTimeSec = now;
    }
    let guard = 0;
    while (this.isPlaying && this.nextStepTimeSec <= now + 0.025 && guard < 3) {
      this.runArrangerStep();
      this.nextStepTimeSec += 60 / this.tempo / 4;
      guard++;
    }
  };

  public startArranger(): void {
    this.initAudioContext();
    if (this.isPlaying || !this.audioCtx) return;
    this.isPlaying = true;
    this.step16 = 0;
    this.beat = 0;
    this.justStartedArranger = true;
    this.nextStepTimeSec = this.audioCtx.currentTime + 60 / this.tempo / 4;
    this.runArrangerStep();
    this.timerId = window.setInterval(this.pollArrangerClock, 20);
    if (this.arpState.enabled && (this.arpState.source === 'CHORD' || this.arpState.source === 'BOTH')) {
      this.arpChordTriggered = true;
      this.syncArpClock(true);
    }
    this.syncChoirLifecycle();
    this.emit();
  }

  public stopArranger(): void {
    this.isPlaying = false;
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.sectionType = 'MAIN';
    this.pendingSection = null;
    this.justStartedArranger = false;
    this.justEnteredMainFromTransition = false;
    this.step16 = 0;
    this.beat = 0;
    if (this.arpHeldChordNotes.length === 0 && this.arpHeldMelodyNotes.length === 0) {
      this.arpChordTriggered = false;
      this.syncArpClock(false);
    }
    this.syncChoirLifecycle();
    this.emit();
  }

  public setTempo(newTempo: number): void {
    this.tempo = Math.max(50, Math.min(240, newTempo));
  }

  public triggerFillType(fillNo: number): void {
    this.fillType = fillNo;
    this.initAudioContext();
    if (!this.isPlaying) this.startArranger();
    this.sectionType = 'FILL';
    this.pendingSection = { type: 'MAIN', mainVar: this.mainVar, fillType: fillNo };
    this.emit();
  }

  public triggerMain(varIdx: number): void {
    if (!this.isPlaying) {
      this.sectionType = 'MAIN';
      this.mainVar = varIdx;
      this.emit();
      return;
    }
    if (this.autoFill && this.mainVar !== varIdx) {
      this.sectionType = 'FILL';
      this.pendingSection = { type: 'MAIN', mainVar: varIdx, fillType: this.fillType };
    } else {
      this.pendingSection = { type: 'MAIN', mainVar: varIdx };
    }
    this.emit();
  }

  public triggerSection(type: 'INTRO' | 'ENDING', subIdx: number): { enableSyncStart?: boolean } {
    if (!this.isPlaying && type === 'INTRO') {
      this.sectionType = 'INTRO';
      this.subVar = subIdx;
      this.emit();
      return { enableSyncStart: true };
    }
    if (!this.isPlaying && type === 'ENDING') {
      this.subVar = subIdx;
      this.sectionType = 'ENDING';
      this.startArranger();
      return {};
    }
    this.pendingSection = { type, subVar: subIdx };
    this.emit();
    return {};
  }

  public triggerBreak(): void {
    if (this.isPlaying) {
      this.sectionType = 'BREAK';
      this.emit();
    }
  }

  // ============================================================================
  // BUILT-IN MIDI FILE SEQUENCER (ULTRA-LIGHTWEIGHT, ZERO-CRACKLE, 200MS LOOKAHEAD)
  // ============================================================================

  /** Immediately silence and release all currently active/scheduled MIDI voices cleanly */
  private stopAllActiveMidiVoices(): void {
    const handles = Array.from(this.activeMidiHandles);
    this.activeMidiHandles.clear();
    for (const h of handles) {
      h.stop();
    }
    if (this.audioCtx && this.midiPlaybackGate) {
      const now = this.audioCtx.currentTime;
      this.midiPlaybackGate.gain.cancelScheduledValues(now);
      this.midiPlaybackGate.gain.setValueAtTime(this.midiPlaybackGate.gain.value, now);
      this.midiPlaybackGate.gain.linearRampToValueAtTime(0, now + 0.015);
      this.midiPlaybackGate.gain.setValueAtTime(1, now + 0.02);
    }
  }

  /**
   * Look up the active & upcoming MIDI chord at songSec (with live transpose applied).
   * Returns true if either the current or upcoming chord label changed.
   */
  private syncMidiChordAt(songSec: number): boolean {
    const chords = this.midiFile?.chords;
    if (!chords || chords.length === 0) {
      const changed = this.midiChordLabel !== '' || this.midiNextChordLabel !== '';
      this.midiChordIdx = -1;
      this.midiChordLabel = '';
      this.midiNextChordLabel = '';
      return changed;
    }

    const lookSec = songSec + 0.04;
    let idx = this.midiChordIdx;

    // Fast path: advancing forward sequentially during playback
    if (
      idx >= 0 &&
      idx < chords.length &&
      chords[idx].timeSec <= lookSec &&
      (idx + 1 >= chords.length || chords[idx + 1].timeSec > lookSec)
    ) {
      // Same index
    } else if (
      idx + 1 >= 0 &&
      idx + 1 < chords.length &&
      chords[idx + 1].timeSec <= lookSec &&
      (idx + 2 >= chords.length || chords[idx + 2].timeSec > lookSec)
    ) {
      idx = idx + 1;
    } else {
      // Binary search for seek / start / rewind
      let lo = 0;
      let hi = chords.length - 1;
      idx = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (chords[mid].timeSec <= lookSec) {
          idx = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
    }

    this.midiChordIdx = idx;
    const curLabel = idx >= 0 ? formatMidiChordEvent(chords[idx], this.transpose) : '';
    const nextIdx = idx + 1;
    const nextLabel =
      nextIdx >= 0 && nextIdx < chords.length
        ? formatMidiChordEvent(chords[nextIdx], this.transpose)
        : '';

    const changed = curLabel !== this.midiChordLabel || nextLabel !== this.midiNextChordLabel;
    this.midiChordLabel = curLabel;
    this.midiNextChordLabel = nextLabel;

    if (
      this.midiPlaying &&
      !this.isPlaying &&
      this.choirState.enabled &&
      this.choirState.followMidiChords
    ) {
      const ev = idx >= 0 ? chords[idx] : null;
      if (ev && !ev.isNoChord) {
        const sig = `${ev.root}:${ev.suffix}`;
        if (sig !== this.choirLastMidiSig || !this.choirIsSinging) {
          this.choirLastMidiSig = sig;
          const mappedType = mapMidiSuffixToChordType(ev.suffix);
          this.ensureAndSingChoir(ev.root, mappedType, 'MIDI', true);
        }
      } else if (ev && ev.isNoChord && this.choirIsSinging && this.choirEnvGain && this.audioCtx) {
        this.choirLastMidiSig = 'NC';
        this.choirEnvGain.gain.setTargetAtTime(0.05, this.audioCtx.currentTime, 0.14);
      }
    }

    return changed;
  }

  public loadMidiFile(midi: ParsedMidiFile, autoPlay = false): void {
    this.stopMidi();
    this.midiFile = midi;
    this.midiPositionSec = 0;
    this.midiAnchorSongSec = 0;
    this.midiNextIdx = 0;
    this.midiChordIdx = -1;
    this.syncMidiChordAt(0);
    this.emit();
    if (autoPlay) {
      this.playMidi();
    }
  }

  public playMidi(): void {
    if (!this.midiFile) return;
    this.initAudioContext();
    if (this.midiPlaying || !this.audioCtx) return;
    if (this.midiPositionSec >= this.midiFile.durationSec - 0.05) {
      this.midiPositionSec = 0;
      this.midiNextIdx = 0;
      this.midiChordIdx = -1;
    }
    this.stopAllActiveMidiVoices();
    const now = this.audioCtx.currentTime;
    if (this.midiPlaybackGate) {
      this.midiPlaybackGate.gain.cancelScheduledValues(now);
      this.midiPlaybackGate.gain.setValueAtTime(1, now);
    }
    this.midiPlaying = true;
    this.midiAnchorAudioSec = now;
    this.midiAnchorSongSec = this.midiPositionSec;
    this.midiLastUiEmitSec = now;
    this.syncMidiChordAt(this.midiPositionSec);
    this.syncChoirLifecycle();
    this.runMidiTick();
    // 50ms poll + 200ms lookahead = super low JS overhead & completely immune to stutter!
    this.midiTickTimerId = window.setInterval(this.runMidiTick, 50);
    this.emit();
  }

  public pauseMidi(): void {
    if (!this.midiPlaying) return;
    if (this.audioCtx) {
      this.midiPositionSec =
        this.midiAnchorSongSec +
        Math.max(0, this.audioCtx.currentTime - this.midiAnchorAudioSec) * this.midiTempoScale;
    }
    this.midiPlaying = false;
    if (this.midiTickTimerId !== null) {
      clearInterval(this.midiTickTimerId);
      this.midiTickTimerId = null;
    }
    this.stopAllActiveMidiVoices();
    // Re-align cursor to exact audible pause point so resume never skips notes
    if (this.midiFile) {
      const notes = this.midiFile.notes;
      let idx = 0;
      while (idx < notes.length && notes[idx].timeSec < this.midiPositionSec) idx++;
      this.midiNextIdx = idx;
      this.syncMidiChordAt(this.midiPositionSec);
    }
    this.syncChoirLifecycle();
    this.emit();
  }

  public stopMidi(): void {
    this.midiPlaying = false;
    if (this.midiTickTimerId !== null) {
      clearInterval(this.midiTickTimerId);
      this.midiTickTimerId = null;
    }
    this.stopAllActiveMidiVoices();
    this.midiPositionSec = 0;
    this.midiAnchorSongSec = 0;
    this.midiNextIdx = 0;
    this.midiChordIdx = -1;
    this.choirLastMidiSig = '';
    this.syncMidiChordAt(0);
    this.syncChoirLifecycle();
    this.emit();
  }

  public seekMidi(targetSec: number): void {
    if (!this.midiFile) return;
    const clamped = Math.max(0, Math.min(this.midiFile.durationSec, targetSec));
    this.midiPositionSec = clamped;
    this.midiAnchorSongSec = clamped;
    const notes = this.midiFile.notes;
    let idx = 0;
    while (idx < notes.length && notes[idx].timeSec < clamped) idx++;
    this.midiNextIdx = idx;
    this.midiChordIdx = -1;
    this.syncMidiChordAt(clamped);
    if (this.audioCtx) {
      this.stopAllActiveMidiVoices();
      const now = this.audioCtx.currentTime;
      this.midiAnchorAudioSec = now;
      if (this.midiPlaybackGate) {
        this.midiPlaybackGate.gain.cancelScheduledValues(now);
        this.midiPlaybackGate.gain.setValueAtTime(1, now);
      }
      if (this.midiPlaying) {
        this.runMidiTick();
      }
    }
    this.emit();
  }

  public setMidiTempoScale(scale: number): void {
    const nextScale = Math.max(0.6, Math.min(1.5, Math.round(scale * 20) / 20));
    if (this.midiPlaying && this.audioCtx) {
      const now = this.audioCtx.currentTime;
      this.midiPositionSec =
        this.midiAnchorSongSec + Math.max(0, now - this.midiAnchorAudioSec) * this.midiTempoScale;
      this.midiAnchorSongSec = this.midiPositionSec;
      this.midiAnchorAudioSec = now;
    }
    this.midiTempoScale = nextScale;
    this.emit();
  }

  /**
   * Ultra-lightweight, zero-click scheduled MIDI percussion voice (1–2 nodes max, auto-disconnects!).
   */
  private playScheduledMidiDrum(midiNote: number, gainLvl: number, when: number): void {
    if (!this.audioCtx || !this.midiFamilyDrum) return;
    const dest = this.midiFamilyDrum;
    const hit = mapGmDrumToKendang(midiNote, false);

    // Zero-filter-allocation hi-hat / cymbal routed into persistent shared filters
    if (hit === 'hihat' || hit === 'open_hihat' || hit === 'cymbal') {
      if (!this.noiseBuffer || !this.midiDrumHiHatFilter || !this.midiDrumCymbalFilter) return;
      const src = this.audioCtx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const env = this.audioCtx.createGain();
      const dur = hit === 'cymbal' ? 0.32 : hit === 'open_hihat' ? 0.18 : 0.045;
      const peak = (hit === 'cymbal' ? 0.075 : hit === 'open_hihat' ? 0.07 : 0.06) * gainLvl;
      const noiseDest = hit === 'cymbal' ? this.midiDrumCymbalFilter : this.midiDrumHiHatFilter;

      env.gain.setValueAtTime(0, 0);
      env.gain.setValueAtTime(0, when);
      env.gain.linearRampToValueAtTime(peak, when + 0.004);
      env.gain.linearRampToValueAtTime(0, when + dur);

      src.connect(env);
      env.connect(noiseDest);

      const handle = {
        stop: () => {
          try {
            src.stop();
          } catch {
            // ignore
          }
          try {
            src.disconnect();
            env.disconnect();
          } catch {
            // ignore
          }
        },
      };
      this.activeMidiHandles.add(handle);
      src.onended = () => {
        this.activeMidiHandles.delete(handle);
        try {
          src.disconnect();
          env.disconnect();
        } catch {
          // ignore
        }
      };

      src.start(when);
      src.stop(when + dur + 0.015);
      return;
    }

    // Ultra-clean 1-oscillator Kick / Snare / Kendang (TAK, DUT, DANG, THUNG, KET)
    const osc = this.audioCtx.createOscillator();
    const env = this.audioCtx.createGain();

    let dur = 0.16;
    let peak = 0.2 * gainLvl;
    if (hit === 'kick' || hit === 'dut' || hit === 'dang' || hit === 'dung') {
      osc.type = hit === 'kick' ? 'sine' : 'triangle';
      const startF = hit === 'kick' ? 128 : hit === 'dut' ? 165 : 130;
      const endF = hit === 'kick' ? 44 : hit === 'dut' ? 74 : 62;
      dur = 0.2;
      peak = (hit === 'kick' ? 0.24 : 0.19) * gainLvl;
      osc.frequency.setValueAtTime(startF, when);
      osc.frequency.exponentialRampToValueAtTime(endF, when + 0.095);
    } else if (hit === 'snare' || hit === 'tak' || hit === 'ket' || hit === 'jaipong_ping') {
      osc.type = 'triangle';
      const startF = hit === 'snare' ? 220 : hit === 'jaipong_ping' ? 620 : 460;
      const endF = hit === 'snare' ? 128 : 220;
      dur = hit === 'snare' ? 0.115 : 0.085;
      peak = (hit === 'snare' ? 0.14 : 0.13) * gainLvl;
      osc.frequency.setValueAtTime(startF, when);
      osc.frequency.exponentialRampToValueAtTime(endF, when + 0.055);

      // Lightweight snare wire / rim slap routed into persistent shared midiDrumSnareFilter (zero filter alloc!)
      if ((hit === 'snare' || hit === 'tak') && this.noiseBuffer && this.midiDrumSnareFilter) {
        const wireSrc = this.audioCtx.createBufferSource();
        wireSrc.buffer = this.noiseBuffer;
        const wireEnv = this.audioCtx.createGain();
        const wireDur = hit === 'snare' ? 0.11 : 0.055;
        const wirePeak = (hit === 'snare' ? 0.105 : 0.085) * gainLvl;
        wireEnv.gain.setValueAtTime(0, 0);
        wireEnv.gain.setValueAtTime(0, when);
        wireEnv.gain.linearRampToValueAtTime(wirePeak, when + 0.004);
        wireEnv.gain.linearRampToValueAtTime(0, when + wireDur);
        wireSrc.connect(wireEnv);
        wireEnv.connect(this.midiDrumSnareFilter);
        const wireHandle = {
          stop: () => {
            try {
              wireSrc.stop();
            } catch {
              // ignore
            }
            try {
              wireSrc.disconnect();
              wireEnv.disconnect();
            } catch {
              // ignore
            }
          },
        };
        this.activeMidiHandles.add(wireHandle);
        wireSrc.onended = () => {
          this.activeMidiHandles.delete(wireHandle);
          try {
            wireSrc.disconnect();
            wireEnv.disconnect();
          } catch {
            // ignore
          }
        };
        wireSrc.start(when);
        wireSrc.stop(when + wireDur + 0.015);
      }
    } else {
      // THUNG / Mid Tom
      osc.type = 'triangle';
      dur = 0.15;
      peak = 0.16 * gainLvl;
      osc.frequency.setValueAtTime(235, when);
      osc.frequency.exponentialRampToValueAtTime(145, when + 0.085);
    }

    env.gain.setValueAtTime(0, 0);
    env.gain.setValueAtTime(0, when);
    env.gain.linearRampToValueAtTime(peak, when + 0.005);
    env.gain.linearRampToValueAtTime(0, when + dur);

    osc.connect(env);
    env.connect(dest);

    const handle = {
      stop: () => {
        try {
          osc.stop();
        } catch {
          // ignore
        }
        try {
          osc.disconnect();
          env.disconnect();
        } catch {
          // ignore
        }
      },
    };
    this.activeMidiHandles.add(handle);
    osc.onended = () => {
      this.activeMidiHandles.delete(handle);
      try {
        osc.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };

    osc.start(when);
    osc.stop(when + dur + 0.015);
  }

  /**
   * Ultra-clean, zero-crackle MIDI melodic voice:
   * Uses ONLY 1 Oscillator + 1 GainNode routed into shared persistent family filters (80% lower CPU!)
   * with strict zero-to-zero anti-click envelopes and automatic disconnect on end.
   */
  private playScheduledMidiNote(note: ParsedMidiNote, when: number, densityScale: number): void {
    if (!this.audioCtx || !this.midiFamilyWarm || !this.midiFamilyBass || !this.midiFamilyPad || !this.midiFamilyLead) {
      return;
    }

    // Skip GM Sound Effects (120–127: fret noise, seashore, telephone, applause, gunshot) so they never sound off-key
    const prog = note.program;
    if (note.channel !== 9 && prog >= 120) {
      return;
    }

    // Hard voice ceiling prevents browser audio buffer underruns ("kresek-kresek & putus-putus")
    const activeCount = this.activeMidiHandles.size;
    if (activeCount >= 22) {
      // Only allow bass, drums, or loud foreground lead notes when polyphony ceiling is reached
      const isEssential = note.channel === 9 || (prog >= 32 && prog <= 39) || note.velocity > 0.78;
      if (!isEssential || activeCount >= 28) return;
    }

    const shapedVel = 0.3 + 0.7 * Math.pow(note.velocity, 0.75);
    const level = Math.max(0.05, Math.min(1.0, shapedVel * note.channelGain * densityScale));

    if (note.channel === 9) {
      if (this.midiPartMutes.drums) return;
      this.playScheduledMidiDrum(note.midi, level, when);
      return;
    }

    // Minus-One mode: mute foreground vocal/solo melody tracks while keeping drums, bass & backing intact
    if (this.midiMuteMelody) {
      const isLeadProgram = (prog >= 52 && prog <= 87) || prog === 104 || prog === 105;
      const isMainMelodyCh = (note.channel === 0 || note.channel === 3) && note.midi >= 60 && note.velocity >= 0.62;
      if (isLeadProgram || isMainMelodyCh) {
        return;
      }
    }

    // Per-family MIDI part mutes (skip scheduling muted families cleanly to save CPU as well)
    const isBassPart = prog >= 32 && prog <= 39;
    const isPadPart = (prog >= 40 && prog <= 55) || (prog >= 88 && prog <= 103);
    const isLeadPart = (prog >= 56 && prog <= 87);
    if (isBassPart && this.midiPartMutes.bass) return;
    if (isPadPart && this.midiPartMutes.pad) return;
    if (isLeadPart && this.midiPartMutes.lead) return;
    if (!isBassPart && !isPadPart && !isLeadPart && this.midiPartMutes.chord) return;

    const freq = this.midiToFreq(note.midi);
    const rawDur = note.durationSec / this.midiTempoScale;
    // Dynamically shorten tails when polyphony is busy so active voice count stays silky & light
    const isMelodicPerc = prog >= 112 && prog <= 119;
    const isChromaticPerc = prog >= 8 && prog <= 15;
    const maxDur = isMelodicPerc ? 0.32 : isChromaticPerc ? 0.65 : activeCount > 14 ? 0.9 : 1.7;
    const dur = Math.max(0.065, Math.min(maxDur, rawDur));

    // Only dedicated GM Bass programs (32-39) route to Bass bus — avoids sudden volume jump on Piano left hand!
    const isBass = prog >= 32 && prog <= 39;
    const isStringsOrPad = (prog >= 40 && prog <= 55) || (prog >= 88 && prog <= 103);
    const isBrass = prog >= 56 && prog <= 63;
    const isReed = prog >= 64 && prog <= 71;
    const isPipe = prog >= 72 && prog <= 79;
    const isPlucked = prog <= 15 || (prog >= 24 && prog <= 31) || prog >= 104;

    const osc = this.audioCtx.createOscillator();
    const env = this.audioCtx.createGain();

    let dest: AudioNode = this.midiFamilyWarm;
    let peakGain = 0.112 * level;
    let attack = 0.012;
    let release = 0.1;

    if (isBass) {
      osc.type = 'triangle';
      dest = this.midiFamilyBass;
      peakGain = 0.165 * level;
      attack = 0.01;
      release = 0.08;
    } else if (isStringsOrPad) {
      osc.type = 'sawtooth';
      dest = this.midiFamilyPad;
      peakGain = 0.064 * level;
      attack = Math.min(0.075, dur * 0.35);
      release = 0.18;
    } else if (isBrass) {
      osc.type = 'sawtooth';
      dest = this.midiFamilyLead;
      peakGain = 0.076 * level;
      attack = 0.022;
      release = 0.1;
    } else if (isReed) {
      // Saxophone / Oboe / Clarinet — warm triangle reed body
      osc.type = 'triangle';
      dest = this.midiFamilyLead;
      peakGain = 0.112 * level;
      attack = 0.024;
      release = 0.1;
    } else if (isPipe) {
      // Flute / Recorder / Pan Flute — pure smooth sine pipe
      osc.type = 'sine';
      dest = this.midiFamilyLead;
      peakGain = 0.125 * level;
      attack = 0.028;
      release = 0.11;
    } else if (prog >= 16 && prog <= 23) {
      // Organ / Accordion
      osc.type = 'triangle';
      dest = this.midiFamilyWarm;
      peakGain = 0.092 * level;
      attack = 0.018;
      release = 0.09;
    } else if (prog >= 80 && prog <= 87) {
      // Synth Lead
      osc.type = 'triangle';
      dest = this.midiFamilyLead;
      peakGain = 0.105 * level;
      attack = 0.014;
      release = 0.1;
    } else if (isMelodicPerc) {
      // Steel Drums / Woodblock / Taiko / Melodic Tom
      osc.type = 'sine';
      dest = this.midiFamilyWarm;
      peakGain = 0.095 * level;
      attack = 0.006;
      release = 0.07;
    } else {
      // Piano / EP / Guitar / Chromatic Perc / Ethnic
      osc.type = isChromaticPerc ? 'sine' : 'triangle';
      dest = this.midiFamilyWarm;
      peakGain = (isChromaticPerc ? 0.108 : 0.112) * level;
      attack = 0.009;
      release = 0.12;
    }

    // Gentle register equalization so high notes never pierce and low non-bass chords never muddy the bass
    if (note.midi > 76) {
      peakGain *= Math.max(0.65, 1 - (note.midi - 76) * 0.02);
    } else if (!isBass && note.midi < 48) {
      peakGain *= Math.max(0.76, 1 - (48 - note.midi) * 0.015);
    }

    osc.frequency.setValueAtTime(freq, when);

    const safeAttack = Math.min(attack, Math.max(0.006, dur * 0.38));
    const sustainLvl = isPlucked ? peakGain * 0.35 : peakGain * 0.72;
    const decayEnd = Math.max(when + safeAttack + 0.012, when + dur);
    const stopAt = decayEnd + release;

    // 100% continuous 0 -> peak -> sustain -> 0 linear envelope: ZERO clicks, ZERO pops!
    env.gain.setValueAtTime(0, 0);
    env.gain.setValueAtTime(0, when);
    env.gain.linearRampToValueAtTime(peakGain, when + safeAttack);
    env.gain.linearRampToValueAtTime(sustainLvl, decayEnd);
    env.gain.linearRampToValueAtTime(0, stopAt);

    osc.connect(env);
    env.connect(dest);

    const handle = {
      stop: () => {
        try {
          osc.stop();
        } catch {
          // ignore
        }
        try {
          osc.disconnect();
          env.disconnect();
        } catch {
          // ignore
        }
      },
    };
    this.activeMidiHandles.add(handle);
    osc.onended = () => {
      this.activeMidiHandles.delete(handle);
      try {
        osc.disconnect();
        env.disconnect();
      } catch {
        // ignore
      }
    };

    osc.start(when);
    osc.stop(stopAt + 0.015);
  }

  private runMidiTick = (): void => {
    if (!this.midiPlaying || !this.midiFile || !this.audioCtx) return;
    const nowSec = this.audioCtx.currentTime;
    // Continuous anchored timeline: immune to timer jitter or brief UI frame drops!
    this.midiPositionSec =
      this.midiAnchorSongSec + Math.max(0, nowSec - this.midiAnchorAudioSec) * this.midiTempoScale;

    // 200ms lookahead buffer absorbs any browser/mobile main-thread hiccup smoothly
    const lookaheadAudioSec = 0.2;
    const windowEndSongSec = this.midiPositionSec + lookaheadAudioSec * this.midiTempoScale;
    const notes = this.midiFile.notes;

    const batch: ParsedMidiNote[] = [];
    while (
      this.midiNextIdx < notes.length &&
      notes[this.midiNextIdx].timeSec <= windowEndSongSec
    ) {
      const n = notes[this.midiNextIdx++];
      // Skip notes already stale by > 80ms (e.g., if tab woke up from background sleep)
      if (n.timeSec >= this.midiPositionSec - 0.08) {
        batch.push(n);
      }
    }

    if (batch.length > 0) {
      // Smooth headroom compensation when many notes hit together
      const densityScale = batch.length > 4 ? Math.max(0.55, 1 / Math.sqrt(batch.length / 3.5)) : 1.0;

      // If a huge chord/glissando burst arrives, prioritize rhythm/bass/lead so groove NEVER drops
      if (batch.length > 16) {
        batch.sort((a, b) => {
          const prio = (x: ParsedMidiNote) =>
            x.channel === 9 ? 3 : x.program >= 32 && x.program <= 39 ? 2 : x.velocity;
          return prio(b) - prio(a);
        });
      }

      const maxBatch = Math.min(batch.length, 16);
      this.withBus('midi', () => {
        for (let i = 0; i < maxBatch; i++) {
          const n = batch[i];
          const scheduledAudioTime =
            this.midiAnchorAudioSec + (n.timeSec - this.midiAnchorSongSec) / this.midiTempoScale;
          const when = Math.max(nowSec + 0.015, scheduledAudioTime);
          this.playScheduledMidiNote(n, when, densityScale);
        }
      });
    }

    if (this.midiPositionSec >= this.midiFile.durationSec + 0.3) {
      this.stopMidi();
      return;
    }

    const chordChanged = this.syncMidiChordAt(this.midiPositionSec);

    // Gentle 4 Hz UI progress bar updates (250ms), or immediate emit on chord change
    if (chordChanged || nowSec - this.midiLastUiEmitSec >= 0.25) {
      this.midiLastUiEmitSec = nowSec;
      this.emit();
    }
  };

  // ============================================================================
  // MELODIC ACCOMPANIMENT ARPEGGIATOR ENGINE
  // ============================================================================

  public setArpState(next: ArpeggiatorState): void {
    const prevEnabled = this.arpState.enabled;
    this.arpState = sanitizeArpState(next);
    if (!this.arpState.enabled) {
      this.arpChordTriggered = false;
      this.stopArpClockOnly();
      return;
    }
    if (!prevEnabled && (this.isPlaying || this.arpHeldChordNotes.length > 0)) {
      this.arpChordTriggered = true;
    }
    this.syncArpClock(false);
  }

  public setArpHeldMelodyNotes(notes: number[]): void {
    this.arpHeldMelodyNotes = [...notes];
    if (notes.length > 0) {
      this.arpLatchedMelodyNotes = [...notes];
    }
    this.syncArpClock(false);
  }

  public setArpHeldChordNotes(notes: number[]): void {
    this.arpHeldChordNotes = [...notes];
    if (notes.length > 0) {
      this.arpChordTriggered = true;
    } else if (!this.arpState.latch && !this.isPlaying) {
      this.arpChordTriggered = false;
    }
    this.syncArpClock(false);
  }

  public triggerArpAudition(forceOn?: boolean): boolean {
    this.initAudioContext();
    const shouldRun = typeof forceOn === 'boolean' ? forceOn : !this.arpChordTriggered;
    this.arpChordTriggered = shouldRun;
    if (shouldRun && !this.arpState.enabled) {
      this.arpState = { ...this.arpState, enabled: true };
    }
    this.syncArpClock(shouldRun);
    return this.arpTimerId !== null;
  }

  public getArpTelemetry(): {
    running: boolean;
    activeStep: number;
    sequence: number[];
    lastMidi: number | null;
  } {
    const seq = this.computeArpSequence();
    return {
      running: this.arpTimerId !== null && seq.length > 0,
      activeStep: this.arpTimerId !== null ? this.arpLastStepIdx : -1,
      sequence: seq,
      lastMidi: this.arpTimerId !== null ? this.arpLastMidi : null,
    };
  }

  private getArpBaseNotes(): number[] {
    const src = this.arpState.source;
    const chordActive =
      this.isPlaying ||
      this.arpHeldChordNotes.length > 0 ||
      (this.arpState.latch && this.arpChordTriggered);

    const buildChordNotes = () => {
      const ivs = getChordIntervals(this.chordType);
      return ivs.map((iv) => 60 + this.chordRoot + iv);
    };

    if (src === 'MELODY') {
      if (this.arpHeldMelodyNotes.length > 0) return this.arpHeldMelodyNotes;
      if (this.arpState.latch && this.arpLatchedMelodyNotes.length > 0) return this.arpLatchedMelodyNotes;
      return [];
    }

    if (src === 'CHORD') {
      return chordActive ? buildChordNotes() : [];
    }

    // BOTH: prioritize held melody notes, fallback to chord accompaniment or latched melody
    if (this.arpHeldMelodyNotes.length > 0) return this.arpHeldMelodyNotes;
    if (chordActive) return buildChordNotes();
    if (this.arpState.latch && this.arpLatchedMelodyNotes.length > 0) return this.arpLatchedMelodyNotes;
    return [];
  }

  private computeArpSequence(): number[] {
    const base = this.getArpBaseNotes();
    if (base.length === 0) return [];
    return buildArpSequence(base, this.arpState.pattern, this.arpState.octaveRange);
  }

  private stopArpClockOnly(): void {
    if (this.arpTimerId !== null) {
      clearInterval(this.arpTimerId);
      this.arpTimerId = null;
    }
    this.arpLastStepIdx = -1;
    this.arpLastMidi = null;
  }

  public stopArpeggiator(): void {
    this.stopArpClockOnly();
    this.arpHeldMelodyNotes = [];
    this.arpHeldChordNotes = [];
    this.arpLatchedMelodyNotes = [];
    this.arpChordTriggered = false;
    this.arpStepIndex = 0;
  }

  private syncArpClock(resetPhase: boolean): void {
    if (!this.arpState.enabled || this.arpState.volume <= 0) {
      this.stopArpClockOnly();
      return;
    }
    const seq = this.computeArpSequence();
    if (seq.length === 0) {
      this.stopArpClockOnly();
      return;
    }
    this.initAudioContext();
    if (!this.audioCtx) return;

    if (this.arpTimerId === null) {
      this.arpStepIndex = 0;
      const firstDur = getArpStepDurationSec(this.tempo, this.arpState.rate, 0, this.arpState.swing);
      this.arpNextStepTimeSec = this.audioCtx.currentTime + firstDur;
      this.runArpStep();
      this.arpTimerId = window.setInterval(this.pollArpClock, 16);
    } else if (resetPhase) {
      this.arpStepIndex = 0;
    }
  }

  private pollArpClock = (): void => {
    if (!this.arpState.enabled || !this.audioCtx) {
      this.stopArpClockOnly();
      return;
    }
    const now = this.audioCtx.currentTime;
    // Guard against browser background sleep bursts
    if (now - this.arpNextStepTimeSec > 0.25) {
      this.arpNextStepTimeSec = now;
    }
    let guard = 0;
    while (this.arpTimerId !== null && this.arpNextStepTimeSec <= now + 0.02 && guard < 3) {
      this.runArpStep();
      const dur = getArpStepDurationSec(
        this.tempo,
        this.arpState.rate,
        this.arpStepIndex,
        this.arpState.swing,
      );
      this.arpNextStepTimeSec += Math.max(0.032, dur);
      guard++;
    }
  };

  private runArpStep(): void {
    const seq = this.computeArpSequence();
    if (seq.length === 0) {
      this.stopArpClockOnly();
      return;
    }

    let stepPos = this.arpStepIndex % seq.length;
    let midiNote = seq[stepPos];
    if (this.arpState.pattern === 'random' && seq.length > 1) {
      let randIdx = Math.floor(Math.random() * seq.length);
      if (seq[randIdx] === this.arpLastMidi) {
        randIdx = (randIdx + 1) % seq.length;
      }
      stepPos = randIdx;
      midiNote = seq[randIdx];
    }

    this.arpLastStepIdx = stepPos;
    this.arpLastMidi = midiNote;

    // Expressive musical dynamics: subtle beat-1 emphasis and smooth fast-subdivision leveling
    const accentRatio = this.arpState.accent / 100;
    const volRatio = this.arpState.volume / 100;
    const isDownbeat = stepPos === 0;
    const rateScale = this.arpState.rate === '1/32' ? 0.72 : this.arpState.rate === '1/16T' ? 0.82 : 0.92;
    const vel = velClamp((isDownbeat ? 1.0 : 0.8) * accentRatio * volRatio * rateScale * 0.86);

    const voiceIdxToUse =
      this.arpState.arpVoiceIdx !== null && VOICES[this.arpState.arpVoiceIdx]
        ? this.arpState.arpVoiceIdx
        : this.voiceIdx;
    const vType = VOICES[voiceIdxToUse]?.type ?? 'piano';

    this.withBus('melody', () => {
      this.dispatchSingleVoiceTone(vType, midiNote, vel);
    });

    this.arpStepIndex = (this.arpStepIndex + 1) % Math.max(1, seq.length * 4);
  }

  /** Plays a clean piano-voiced reference chord for the LCD Chord Practice & Guessing Game */
  public playPracticeChord(
    root: number,
    type: ChordType,
    style: 'block' | 'arp' = 'arp',
  ): void {
    this.initAudioContext();
    if (!this.audioCtx) return;
    const ctx = this.audioCtx;
    const now = ctx.currentTime;
    const intervals = getChordIntervals(type);
    const notes = intervals.map((iv) => 48 + (((root % 12) + 12) % 12) + iv);

    this.withBus('melody', () => {
      const dest = this.outNode;
      notes.forEach((midi, idx) => {
        const startAt = now + (style === 'arp' ? idx * 0.11 : idx * 0.014);
        const dur = style === 'arp' ? 1.05 : 1.15;
        const freq = this.midiToFreq(midi, true);

        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        const o2Gain = ctx.createGain();
        const flt = ctx.createBiquadFilter();
        const env = ctx.createGain();

        o1.type = 'triangle';
        o1.frequency.setValueAtTime(freq, startAt);
        o2.type = 'sine';
        o2.frequency.setValueAtTime(freq * 2, startAt);
        o2Gain.gain.setValueAtTime(0.24, startAt);

        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(2800, startAt);
        flt.frequency.exponentialRampToValueAtTime(1100, startAt + dur);

        const peak = 0.22 / Math.sqrt(Math.max(1, notes.length * 0.7));
        env.gain.setValueAtTime(0.0008, startAt);
        env.gain.linearRampToValueAtTime(peak, startAt + 0.012);
        env.gain.exponentialRampToValueAtTime(peak * 0.35, startAt + 0.32);
        env.gain.exponentialRampToValueAtTime(0.0008, startAt + dur);

        o1.connect(flt);
        o2.connect(o2Gain);
        o2Gain.connect(flt);
        flt.connect(env);
        env.connect(dest);

        o1.onended = () => {
          try {
            o1.disconnect();
            o2.disconnect();
            o2Gain.disconnect();
            flt.disconnect();
            env.disconnect();
          } catch {
            // ignore
          }
        };

        o1.start(startAt);
        o2.start(startAt);
        o1.stop(startAt + dur + 0.03);
        o2.stop(startAt + dur + 0.03);
      });
    });
  }

  /** Subtle musical feedback chime for Chord Game right/wrong answers */
  public playGameFeedback(isCorrect: boolean): void {
    this.initAudioContext();
    if (!this.audioCtx) return;
    const ctx = this.audioCtx;
    const now = ctx.currentTime;
    const notes = isCorrect ? [76, 83] : [55, 52]; // Bright E5->B5 vs gentle G3->E3

    this.withBus('melody', () => {
      const dest = this.outNode;
      notes.forEach((midi, idx) => {
        const t = now + idx * 0.085;
        const dur = isCorrect ? 0.2 : 0.16;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = isCorrect ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(this.midiToFreq(midi, false), t);
        env.gain.setValueAtTime(0.0008, t);
        env.gain.linearRampToValueAtTime(isCorrect ? 0.12 : 0.09, t + 0.008);
        env.gain.exponentialRampToValueAtTime(0.0008, t + dur);
        osc.connect(env);
        env.connect(dest);
        osc.onended = () => {
          try {
            osc.disconnect();
            env.disconnect();
          } catch {
            // ignore
          }
        };
        osc.start(t);
        osc.stop(t + dur + 0.02);
      });
    });
  }

  // ============================================================================
  // SYNTHESIZED HARMONY BACKING CHOIR GENERATOR (3-FORMANT SATB VOICE-LEADING)
  // ============================================================================

  public getChoirState(): ChoirState {
    return { ...this.choirState };
  }

  public getChoirTelemetry(): ChoirTelemetry {
    const activeAssignments =
      this.choirAssignments.length > 0
        ? this.choirAssignments
        : buildChoirVoicing(this.chordRoot, this.chordType, this.choirState.voicing, null);
    return {
      active: this.choirIsSinging,
      auditioning: this.choirAuditioning,
      source: this.choirIsSinging ? this.choirActiveSource : 'IDLE',
      chordRoot: this.choirIsSinging ? this.choirActiveChordRoot : this.chordRoot,
      chordType: this.choirIsSinging ? this.choirActiveChordType : this.chordType,
      assignments: activeAssignments,
    };
  }

  public setChoirState(next: ChoirState): void {
    const prev = this.choirState;
    this.choirState = sanitizeChoirState(next);

    if (!this.choirState.enabled && !this.choirAuditioning) {
      this.stopChoirVoices(false);
      return;
    }

    if (this.shouldChoirSing()) {
      const voicingChanged = prev.voicing !== this.choirState.voicing;
      const vowelChanged = prev.vowel !== this.choirState.vowel;
      if (!this.choirIsSinging) {
        this.syncChoirLifecycle();
      } else {
        if (voicingChanged) {
          this.updateChoirVoicing(
            this.choirActiveChordRoot,
            this.choirActiveChordType,
            this.choirActiveSource === 'MIDI' ? 'MIDI' : 'CHORD',
            false,
          );
        }
        if (vowelChanged) {
          this.updateChoirMorphTimer();
        }
        this.applyChoirParams(false);
      }
    } else {
      this.stopChoirVoices(false);
    }
  }

  public triggerChoirAudition(active: boolean): void {
    this.choirAuditioning = active;
    if (active) {
      this.initAudioContext();
      this.ensureAndSingChoir(this.chordRoot, this.chordType, 'CHORD', true);
    } else {
      this.syncChoirLifecycle();
    }
  }

  public notifyChoirChordChanged(root?: number, type?: ChordType): void {
    const nextRoot = typeof root === 'number' ? ((root % 12) + 12) % 12 : this.chordRoot;
    const nextType = type ?? this.chordType;
    if (!this.choirIsSinging) {
      if (this.choirState.enabled && (this.isPlaying || this.choirAuditioning)) {
        this.ensureAndSingChoir(nextRoot, nextType, 'CHORD', true);
      }
      return;
    }
    if (this.choirActiveSource === 'MIDI' && this.midiPlaying && !this.isPlaying && !this.choirAuditioning) {
      return;
    }
    const chordChanged =
      nextRoot !== this.choirActiveChordRoot || nextType !== this.choirActiveChordType;
    this.updateChoirVoicing(nextRoot, nextType, 'CHORD', chordChanged);
  }

  private shouldChoirSing(): boolean {
    if (this.choirAuditioning) return true;
    if (!this.choirState.enabled) return false;
    if (this.isPlaying) return true;
    if (this.midiPlaying && this.choirState.followMidiChords && this.midiFile && this.midiFile.chords.length > 0) {
      return true;
    }
    return false;
  }

  private syncChoirLifecycle(): void {
    if (!this.shouldChoirSing()) {
      this.stopChoirVoices(false);
      return;
    }
    // Prefer MIDI chord when MIDI is actively playing and arranger is stopped
    if (
      !this.isPlaying &&
      !this.choirAuditioning &&
      this.midiPlaying &&
      this.choirState.followMidiChords &&
      this.midiFile &&
      this.midiFile.chords.length > 0
    ) {
      const idx = this.midiChordIdx >= 0 ? this.midiChordIdx : 0;
      const ev = this.midiFile.chords[idx];
      if (ev && !ev.isNoChord) {
        const mapped = mapMidiSuffixToChordType(ev.suffix);
        this.choirLastMidiSig = `${ev.root}:${ev.suffix}`;
        this.ensureAndSingChoir(ev.root, mapped, 'MIDI', true);
        return;
      }
    }
    this.ensureAndSingChoir(this.chordRoot, this.chordType, 'CHORD', !this.choirIsSinging);
  }

  private ensureChoirGraph(): boolean {
    if (!this.audioCtx || !this.styleBus) return false;
    if (this.choirStopTimeoutId !== null) {
      clearTimeout(this.choirStopTimeoutId);
      this.choirStopTimeoutId = null;
    }
    if (this.choirVoices.length === 4 && this.choirMasterGain && this.choirEnvGain) {
      return true;
    }

    const ctx = this.audioCtx;
    const now = ctx.currentTime;

    const inputBus = ctx.createGain();
    inputBus.gain.setValueAtTime(1.0, now);

    const envGain = ctx.createGain();
    envGain.gain.setValueAtTime(0.0001, now);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime((this.choirState.volume / 100) * 0.3, now);

    envGain.connect(masterGain);
    masterGain.connect(this.styleBus);

    // 3 parallel vocal tract formants (F1, F2, F3)
    const spec = getVowelSpec(this.choirState.vowel);
    const formantFilters: BiquadFilterNode[] = [];
    const formantGains: GainNode[] = [];
    for (let i = 0; i < 3; i++) {
      const [freq, q, g] = spec.formants[i];
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(freq, now);
      f.Q.setValueAtTime(q, now);

      const fg = ctx.createGain();
      fg.gain.setValueAtTime(g, now);

      inputBus.connect(f);
      f.connect(fg);
      fg.connect(envGain);

      formantFilters.push(f);
      formantGains.push(fg);
    }

    // Warm vocal chest fundamental body
    const chestFilter = ctx.createBiquadFilter();
    chestFilter.type = 'lowpass';
    chestFilter.frequency.setValueAtTime(320, now);
    chestFilter.Q.setValueAtTime(0.7, now);
    const chestGain = ctx.createGain();
    chestGain.gain.setValueAtTime(spec.chestGain, now);
    inputBus.connect(chestFilter);
    chestFilter.connect(chestGain);
    chestGain.connect(envGain);

    // Subtle airy choral breath layer
    let breathSrc: AudioBufferSourceNode | null = null;
    let breathFilter: BiquadFilterNode | null = null;
    let breathGain: GainNode | null = null;
    if (this.noiseBuffer) {
      breathSrc = ctx.createBufferSource();
      breathSrc.buffer = this.noiseBuffer;
      breathSrc.loop = true;

      breathFilter = ctx.createBiquadFilter();
      breathFilter.type = 'bandpass';
      breathFilter.frequency.setValueAtTime(2150, now);
      breathFilter.Q.setValueAtTime(1.2, now);

      breathGain = ctx.createGain();
      breathGain.gain.setValueAtTime((this.choirState.breath / 100) * 0.042, now);

      breathSrc.connect(breathFilter);
      breathFilter.connect(breathGain);
      breathGain.connect(envGain);
      breathSrc.start(now);
    }

    // 4 persistent SATB voice channels with humanized independent vibrato LFOs
    const vibRates = [4.75, 5.15, 5.45, 4.92];
    const voices: typeof this.choirVoices = [];
    for (let i = 0; i < 4; i++) {
      const oscSaw = ctx.createOscillator();
      oscSaw.type = 'sawtooth';
      oscSaw.frequency.setValueAtTime(220, now);
      oscSaw.detune.setValueAtTime(-3 + i * 1.5, now);

      const oscTri = ctx.createOscillator();
      oscTri.type = 'triangle';
      oscTri.frequency.setValueAtTime(220, now);
      oscTri.detune.setValueAtTime(5.5 - i * 1.2, now);

      const preFilter = ctx.createBiquadFilter();
      preFilter.type = 'lowpass';
      preFilter.frequency.setValueAtTime(2950, now);
      preFilter.Q.setValueAtTime(0.55, now);

      const vibLfo = ctx.createOscillator();
      vibLfo.type = 'sine';
      vibLfo.frequency.setValueAtTime(vibRates[i], now);

      const vibGain = ctx.createGain();
      vibGain.gain.setValueAtTime((this.choirState.vibrato / 100) * 16, now);
      vibLfo.connect(vibGain);
      vibGain.connect(oscSaw.detune);
      vibGain.connect(oscTri.detune);

      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(0.0001, now);

      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(0, now);

      oscSaw.connect(preFilter);
      oscTri.connect(preFilter);
      preFilter.connect(voiceGain);
      voiceGain.connect(panner);
      panner.connect(inputBus);

      oscSaw.start(now);
      oscTri.start(now);
      vibLfo.start(now);

      voices.push({ oscSaw, oscTri, preFilter, vibLfo, vibGain, voiceGain, panner });
    }

    this.choirInputBus = inputBus;
    this.choirFormantFilters = formantFilters;
    this.choirFormantGains = formantGains;
    this.choirChestFilter = chestFilter;
    this.choirChestGain = chestGain;
    this.choirBreathSource = breathSrc;
    this.choirBreathFilter = breathFilter;
    this.choirBreathGain = breathGain;
    this.choirEnvGain = envGain;
    this.choirMasterGain = masterGain;
    this.choirVoices = voices;
    return true;
  }

  private ensureAndSingChoir(
    root: number,
    type: ChordType,
    source: 'CHORD' | 'MIDI',
    triggerAttack: boolean,
  ): void {
    if (!this.audioCtx) return;
    if (!this.ensureChoirGraph()) return;

    const wasSinging = this.choirIsSinging;
    this.choirIsSinging = true;
    this.updateChoirVoicing(root, type, source, !wasSinging || triggerAttack);
    this.applyChoirParams(!wasSinging);
    this.updateChoirMorphTimer();

    if ((!wasSinging || triggerAttack) && this.choirEnvGain) {
      const now = this.audioCtx.currentTime;
      const attackSec = Math.max(0.06, this.choirState.attackMs / 1000);
      this.choirEnvGain.gain.cancelScheduledValues(now);
      const cur = Math.max(0.0001, this.choirEnvGain.gain.value);
      this.choirEnvGain.gain.setValueAtTime(wasSinging ? cur : 0.0001, now);
      if (this.choirState.syncMode === 'chord_hit') {
        this.choirEnvGain.gain.linearRampToValueAtTime(1.0, now + attackSec);
        this.choirEnvGain.gain.setTargetAtTime(0.6, now + attackSec + 0.05, 0.55);
      } else {
        this.choirEnvGain.gain.linearRampToValueAtTime(0.95, now + attackSec);
      }
    }
  }

  private updateChoirVoicing(
    root: number,
    type: ChordType,
    source: 'CHORD' | 'MIDI',
    isChordChange: boolean,
  ): void {
    const prevMidis =
      this.choirAssignments.length > 0 ? this.choirAssignments.map((a) => a.midi) : null;
    const nextAssignments = buildChoirVoicing(root, type, this.choirState.voicing, prevMidis);

    this.choirActiveChordRoot = ((root % 12) + 12) % 12;
    this.choirActiveChordType = type;
    this.choirActiveSource = source;
    this.choirAssignments = nextAssignments;

    if (!this.audioCtx || this.choirVoices.length === 0) return;
    const now = this.audioCtx.currentTime;
    const widthScale = this.choirState.stereoWidth / 100;
    const glideTc = isChordChange ? 0.042 : 0.02;

    for (let i = 0; i < this.choirVoices.length; i++) {
      const ch = this.choirVoices[i];
      const assign = nextAssignments[i];
      if (assign) {
        const freq = this.midiToFreq(assign.midi, true);
        ch.oscSaw.frequency.setTargetAtTime(freq, now, glideTc);
        ch.oscTri.frequency.setTargetAtTime(freq, now, glideTc);
        ch.voiceGain.gain.setTargetAtTime(0.24 * assign.gainWeight, now, 0.04);
        ch.panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, assign.pan * widthScale)), now, 0.05);
      } else {
        ch.voiceGain.gain.setTargetAtTime(0.0001, now, 0.04);
      }
    }

    if (isChordChange && this.choirState.syncMode === 'chord_hit' && this.choirEnvGain) {
      const attackSec = Math.max(0.06, this.choirState.attackMs / 1000);
      this.choirEnvGain.gain.cancelScheduledValues(now);
      const cur = Math.max(0.35, this.choirEnvGain.gain.value);
      this.choirEnvGain.gain.setValueAtTime(Math.min(0.65, cur), now);
      this.choirEnvGain.gain.linearRampToValueAtTime(1.0, now + attackSec);
      this.choirEnvGain.gain.setTargetAtTime(0.58, now + attackSec + 0.04, 0.55);
    }
  }

  private retuneChoirVoices(): void {
    if (!this.audioCtx || this.choirVoices.length === 0) return;
    const now = this.audioCtx.currentTime;
    for (let i = 0; i < this.choirVoices.length; i++) {
      const assign = this.choirAssignments[i];
      if (!assign) continue;
      const freq = this.midiToFreq(assign.midi, true);
      this.choirVoices[i].oscSaw.frequency.setTargetAtTime(freq, now, 0.03);
      this.choirVoices[i].oscTri.frequency.setTargetAtTime(freq, now, 0.03);
    }
  }

  private applyChoirParams(immediate = false): void {
    if (!this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    const tc = immediate ? 0.005 : 0.05;

    if (this.choirMasterGain) {
      const targetVol = (this.choirState.volume / 100) * 0.3;
      this.choirMasterGain.gain.setTargetAtTime(targetVol, now, tc);
    }
    if (this.choirBreathGain) {
      this.choirBreathGain.gain.setTargetAtTime((this.choirState.breath / 100) * 0.042, now, tc);
    }

    const vibDepth = (this.choirState.vibrato / 100) * 16;
    const widthScale = this.choirState.stereoWidth / 100;
    for (let i = 0; i < this.choirVoices.length; i++) {
      const ch = this.choirVoices[i];
      ch.vibGain.gain.setTargetAtTime(vibDepth, now, tc);
      const assign = this.choirAssignments[i];
      if (assign) {
        ch.panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, assign.pan * widthScale)), now, tc);
      }
    }

    if (this.choirState.vowel !== 'morph') {
      const spec = getVowelSpec(this.choirState.vowel);
      for (let i = 0; i < 3; i++) {
        const f = this.choirFormantFilters[i];
        const fg = this.choirFormantGains[i];
        if (!f || !fg) continue;
        const [freq, q, g] = spec.formants[i];
        f.frequency.setTargetAtTime(freq, now, tc);
        f.Q.setTargetAtTime(q, now, tc);
        fg.gain.setTargetAtTime(g, now, tc);
      }
      if (this.choirChestGain) {
        this.choirChestGain.gain.setTargetAtTime(spec.chestGain, now, tc);
      }
    }
  }

  private updateChoirMorphTimer(): void {
    if (this.choirMorphTimerId !== null) {
      clearInterval(this.choirMorphTimerId);
      this.choirMorphTimerId = null;
    }
    if (!this.choirIsSinging || this.choirState.vowel !== 'morph') return;

    const ooh = getVowelSpec('ooh');
    const aah = getVowelSpec('aah');
    this.choirMorphTimerId = window.setInterval(() => {
      if (!this.audioCtx || !this.choirIsSinging || this.choirState.vowel !== 'morph') return;
      this.choirMorphPhase += 0.14;
      const blend = 0.5 + 0.5 * Math.sin(this.choirMorphPhase);
      const now = this.audioCtx.currentTime;
      for (let i = 0; i < 3; i++) {
        const f = this.choirFormantFilters[i];
        const fg = this.choirFormantGains[i];
        if (!f || !fg) continue;
        const freq = ooh.formants[i][0] + (aah.formants[i][0] - ooh.formants[i][0]) * blend;
        const q = ooh.formants[i][1] + (aah.formants[i][1] - ooh.formants[i][1]) * blend;
        const g = ooh.formants[i][2] + (aah.formants[i][2] - ooh.formants[i][2]) * blend;
        f.frequency.setTargetAtTime(freq, now, 0.14);
        f.Q.setTargetAtTime(q, now, 0.14);
        fg.gain.setTargetAtTime(g, now, 0.14);
      }
      if (this.choirChestGain) {
        const chest = ooh.chestGain + (aah.chestGain - ooh.chestGain) * blend;
        this.choirChestGain.gain.setTargetAtTime(chest, now, 0.14);
      }
    }, 120);
  }

  private handleChoirArrangerStep(s: number): void {
    if (!this.choirIsSinging || !this.audioCtx || !this.choirEnvGain) return;
    const now = this.audioCtx.currentTime;
    const beatSec = 60 / Math.max(50, this.tempo);

    if (this.sectionType === 'BREAK' && s < 12) {
      if (s === 0) {
        this.choirEnvGain.gain.cancelScheduledValues(now);
        this.choirEnvGain.gain.setTargetAtTime(0.1, now, 0.08);
      }
      return;
    }

    if (this.sectionType === 'ENDING' && s >= 12) {
      if (s === 12) {
        this.choirEnvGain.gain.cancelScheduledValues(now);
        this.choirEnvGain.gain.setTargetAtTime(0.22, now, 0.25);
      }
      return;
    }

    if (this.choirState.syncMode === 'swell') {
      if (s === 0) {
        const swellDur = Math.min(1.4, beatSec * 2.4);
        this.choirEnvGain.gain.cancelScheduledValues(now);
        this.choirEnvGain.gain.setValueAtTime(Math.max(0.45, Math.min(0.68, this.choirEnvGain.gain.value)), now);
        this.choirEnvGain.gain.linearRampToValueAtTime(1.0, now + swellDur);
        this.choirEnvGain.gain.setTargetAtTime(0.72, now + swellDur + 0.05, Math.max(0.2, beatSec * 0.7));
      }
    } else if (this.choirState.syncMode === 'pulse') {
      if (s % 4 === 0) {
        const rise = Math.max(0.05, Math.min(beatSec * 0.35, this.choirState.attackMs / 1000));
        this.choirEnvGain.gain.cancelScheduledValues(now);
        this.choirEnvGain.gain.setValueAtTime(0.42, now);
        this.choirEnvGain.gain.linearRampToValueAtTime(1.0, now + rise);
        this.choirEnvGain.gain.setTargetAtTime(0.5, now + rise + 0.02, Math.max(0.08, beatSec * 0.35));
      }
    } else if (this.choirState.syncMode === 'sustain' && s === 0) {
      this.choirEnvGain.gain.setTargetAtTime(0.94, now, 0.15);
    }
  }

  private stopChoirVoices(immediate = false): void {
    this.choirIsSinging = false;
    this.choirActiveSource = 'IDLE';
    if (this.choirMorphTimerId !== null) {
      clearInterval(this.choirMorphTimerId);
      this.choirMorphTimerId = null;
    }
    if (this.choirStopTimeoutId !== null) {
      clearTimeout(this.choirStopTimeoutId);
      this.choirStopTimeoutId = null;
    }

    const tearDown = () => {
      for (const ch of this.choirVoices) {
        try {
          ch.oscSaw.stop();
          ch.oscTri.stop();
          ch.vibLfo.stop();
        } catch {
          // ignore
        }
        try {
          ch.oscSaw.disconnect();
          ch.oscTri.disconnect();
          ch.preFilter.disconnect();
          ch.vibLfo.disconnect();
          ch.vibGain.disconnect();
          ch.voiceGain.disconnect();
          ch.panner.disconnect();
        } catch {
          // ignore
        }
      }
      this.choirVoices = [];

      if (this.choirBreathSource) {
        try {
          this.choirBreathSource.stop();
          this.choirBreathSource.disconnect();
        } catch {
          // ignore
        }
        this.choirBreathSource = null;
      }
      for (const f of this.choirFormantFilters) {
        try {
          f.disconnect();
        } catch {
          // ignore
        }
      }
      for (const g of this.choirFormantGains) {
        try {
          g.disconnect();
        } catch {
          // ignore
        }
      }
      this.choirFormantFilters = [];
      this.choirFormantGains = [];

      const singleNodes: Array<AudioNode | null> = [
        this.choirInputBus,
        this.choirChestFilter,
        this.choirChestGain,
        this.choirBreathFilter,
        this.choirBreathGain,
        this.choirEnvGain,
        this.choirMasterGain,
      ];
      for (const n of singleNodes) {
        if (!n) continue;
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      }
      this.choirInputBus = null;
      this.choirChestFilter = null;
      this.choirChestGain = null;
      this.choirBreathFilter = null;
      this.choirBreathGain = null;
      this.choirEnvGain = null;
      this.choirMasterGain = null;
    };

    if (immediate || !this.audioCtx || !this.choirEnvGain) {
      tearDown();
      return;
    }

    const now = this.audioCtx.currentTime;
    this.choirEnvGain.gain.cancelScheduledValues(now);
    this.choirEnvGain.gain.setValueAtTime(Math.max(0.0001, this.choirEnvGain.gain.value), now);
    this.choirEnvGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    this.choirStopTimeoutId = window.setTimeout(() => {
      this.choirStopTimeoutId = null;
      if (!this.choirIsSinging) {
        tearDown();
      }
    }, 280);
  }

  public getStylePartMutes(): StylePartMutes {
    return { ...this.stylePartMutes };
  }

  public setStylePartMutes(next: StylePartMutes): void {
    this.stylePartMutes = {
      drums: Boolean(next.drums),
      bass: Boolean(next.bass),
      chord: Boolean(next.chord),
      melody: Boolean(next.melody),
    };
  }

  public getMidiPartMutes(): MidiPartMutes {
    return { ...this.midiPartMutes };
  }

  public setMidiPartMutes(next: MidiPartMutes): void {
    this.midiPartMutes = {
      drums: Boolean(next.drums),
      bass: Boolean(next.bass),
      chord: Boolean(next.chord),
      pad: Boolean(next.pad),
      lead: Boolean(next.lead),
    };
    if (!this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    if (this.midiFamilyDrum) {
      this.midiFamilyDrum.gain.setTargetAtTime(this.midiPartMutes.drums ? 0 : 0.92, now, 0.015);
    }
    if (this.midiMuteBassGain) {
      this.midiMuteBassGain.gain.setTargetAtTime(this.midiPartMutes.bass ? 0 : 1, now, 0.015);
    }
    if (this.midiMuteWarmGain) {
      this.midiMuteWarmGain.gain.setTargetAtTime(this.midiPartMutes.chord ? 0 : 1, now, 0.015);
    }
    if (this.midiMutePadGain) {
      this.midiMutePadGain.gain.setTargetAtTime(this.midiPartMutes.pad ? 0 : 1, now, 0.015);
    }
    if (this.midiMuteLeadGain) {
      this.midiMuteLeadGain.gain.setTargetAtTime(this.midiPartMutes.lead ? 0 : 1, now, 0.015);
    }
  }

  public panic(): void {
    this.choirAuditioning = false;
    this.stopChoirVoices(true);
    this.stopArpeggiator();
    this.stopAllSustainedVoices();
    this.stopLeftChordVoice();
    this.setPitchBend(0);
    this.stopArranger();
    this.stopMidi();
  }
}

function velClamp(v: number): number {
  return Math.max(0.1, Math.min(1.2, v));
}

export const audioEngine = new OrgenAudioEngine();
