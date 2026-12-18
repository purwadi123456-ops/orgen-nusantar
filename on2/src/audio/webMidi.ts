export interface MidiDeviceStatus {
  supported: boolean;
  connected: boolean;
  deviceNames: string[];
  error?: string;
}

export interface WebMidiCallbacks {
  onNoteOn: (midi: number, velocity: number) => void;
  onNoteOff: (midi: number) => void;
  onSustainPedal?: (pressed: boolean) => void;
  onPitchBend?: (semitones: number) => void;
  onStatusChange: (status: MidiDeviceStatus) => void;
}

export class WebMidiManager {
  private access: MIDIAccess | null = null;
  private callbacks: WebMidiCallbacks | null = null;

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  public async connect(callbacks: WebMidiCallbacks): Promise<MidiDeviceStatus> {
    this.callbacks = callbacks;
    if (!this.isSupported()) {
      const st: MidiDeviceStatus = {
        supported: false,
        connected: false,
        deviceNames: [],
        error: 'Browser belum mendukung Web MIDI (gunakan Chrome/Edge).',
      };
      callbacks.onStatusChange(st);
      return st;
    }

    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      this.access = access;
      access.onstatechange = () => this.bindInputs();
      return this.bindInputs();
    } catch {
      const st: MidiDeviceStatus = {
        supported: true,
        connected: false,
        deviceNames: [],
        error: 'Akses USB/Bluetooth MIDI ditolak atau diblokir iframe.',
      };
      callbacks.onStatusChange(st);
      return st;
    }
  }

  private bindInputs(): MidiDeviceStatus {
    const names: string[] = [];
    if (this.access) {
      this.access.inputs.forEach((input) => {
        if (input.name) names.push(input.name);
        input.onmidimessage = (ev) => {
          const data = ev.data;
          if (!data || data.length < 3 || !this.callbacks) return;
          const status = data[0] & 0xf0;
          const d1 = data[1];
          const d2 = data[2];
          if (status === 0x90 && d2 > 0) {
            this.callbacks.onNoteOn(d1, Math.max(0.22, Math.min(1.0, d2 / 127)));
          } else if (status === 0x80 || (status === 0x90 && d2 === 0)) {
            this.callbacks.onNoteOff(d1);
          } else if (status === 0xb0 && d1 === 64) {
            // Sustain Pedal (CC64)
            this.callbacks.onSustainPedal?.(d2 >= 64);
          } else if (status === 0xe0) {
            // 14-bit Pitch Bend Wheel -> -2..+2 semitones
            const raw14 = ((d2 << 7) | d1) - 8192;
            const semis = Math.max(-2, Math.min(2, (raw14 / 8192) * 2));
            this.callbacks.onPitchBend?.(Math.abs(semis) < 0.05 ? 0 : semis);
          }
        };
      });
    }

    const st: MidiDeviceStatus = {
      supported: true,
      connected: names.length > 0,
      deviceNames: names,
    };
    this.callbacks?.onStatusChange(st);
    return st;
  }

  public disconnect(): void {
    if (this.access) {
      this.access.inputs.forEach((input) => {
        input.onmidimessage = null;
      });
      this.access.onstatechange = null;
    }
    this.access = null;
    this.callbacks = null;
  }
}

export const webMidiManager = new WebMidiManager();
