// The refresh rate each screen is using, and the highest it accepts at the same size.
import koffi from 'koffi';
export function refreshRates() {
  try {
    const lib = koffi.load('user32.dll');
    const devices = lib.func('bool __stdcall EnumDisplayDevicesW(str16 d, uint32 i, _Inout_ void *o, uint32 f)'), modes = lib.func('bool __stdcall EnumDisplaySettingsW(str16 d, uint32 i, _Inout_ void *o)');
    const mode = (name, i) => { const b = Buffer.alloc(220); b.writeUInt16LE(220, 68); return modes(name, i, b) ? { w: b.readUInt32LE(172), h: b.readUInt32LE(176), hz: b.readUInt32LE(184) } : null; };
    const out = [];
    for (let i = 0; i < 32; i++) {
      const b = Buffer.alloc(840); b.writeUInt32LE(840, 0);
      if (!devices(null, i, b, 0)) break;
      if (!(b.readUInt32LE(324) & 1)) continue;   // not part of the desktop
      const name = b.toString('utf16le', 4, 68).split('\0')[0], now = mode(name, 0xffffffff); if (!now) continue;
      let best = now.hz; for (let m = 0, x; (x = mode(name, m)); m++) if (x.w === now.w && x.h === now.h && x.hz > best) best = x.hz;
      const mon = Buffer.alloc(840); mon.writeUInt32LE(840, 0); devices(name, 0, mon, 1);   // 1: with the address that names this very screen
      out.push({ id: mon.toString('utf16le', 328, 584).split('\0')[0].toUpperCase(), ...now, max: best, primary: !!(b.readUInt32LE(324) & 4) });
    }
    return out;
  } catch { return []; }
}
