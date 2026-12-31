// Turns the raw health pages of a drive into plain numbers. No system calls here, so it can be tested anywhere.
const big = (b, at) => Number(b.readBigUInt64LE(at)) + Number(b.readBigUInt64LE(at + 8)) * 2 ** 64;
const kelvin = (k) => (k > 200 && k < 473 ? k - 273 : null);

/** NVMe SMART / health information log (log page 2). */
export function parseNvme(b) {
  if (!b || b.length < 200) return null;
  const warning = b[0];
  return {
    temp: kelvin(b.readUInt16LE(1)), warning, spare: b[3], spareMin: b[4], used: b[5],
    read: big(b, 32) * 512000, written: big(b, 48) * 512000,
    cycles: big(b, 112), hours: big(b, 128), unsafe: big(b, 144), mediaErrors: big(b, 160),
    // Bit 1 is about temperature, which has its own warning in the app.
    state: warning & ~2 || b[3] < b[4] ? 'bad' : b[5] >= 90 || big(b, 160) > 0 ? 'watch' : 'good',
  };
}

/** NVMe identify controller page: from which temperature the maker itself warns. */
export function parseNvmeLimits(b) {
  if (!b || b.length < 270) return {};
  return { limit: kelvin(b.readUInt16LE(266)), critical: kelvin(b.readUInt16LE(268)) };
}

/** ATA SMART attributes: 2 bytes of revision, then 30 entries of 12 bytes. */
export function parseAta(b, failing = false) {
  if (!b || b.length < 362) return null;
  const raw = new Map();
  for (let i = 0; i < 30; i++) {
    const at = 2 + i * 12, id = b[at];
    if (id) raw.set(id, { low: b.readUInt32LE(at + 5), byte: b[at + 5] });
  }
  if (!raw.size) return null;
  const low = (id) => raw.get(id)?.low ?? null;
  const t = raw.get(194)?.byte ?? raw.get(190)?.byte ?? null;
  const out = { temp: t > 0 && t < 120 ? t : null, hours: low(9), cycles: low(12), reallocated: low(5), pending: low(197), uncorrectable: low(198), crc: low(199) };
  // Some makers pack minutes in the upper bytes of the hours.
  if (out.hours > 300000) out.hours &= 0xffff;
  out.state = failing ? 'bad' : out.reallocated > 0 || out.pending > 0 || out.uncorrectable > 0 ? 'watch' : 'good';
  return out;
}

/** Speeds between two readings of the counters. Times are in milliseconds. */
export function rates(a, b) {
  const ms = b.at - a.at;
  if (!(ms > 0) || b.read < a.read || b.written < a.written || b.ops < a.ops) return null;   // first reading, or the drive was reconnected
  const ops = b.ops - a.ops, busy = Math.max(0, b.busy - a.busy);
  return {
    r: (b.read - a.read) / ms * 1000, w: (b.written - a.written) / ms * 1000,
    iops: ops / ms * 1000, latency: ops ? busy / ops : null, queue: busy / ms,
    active: b.idle == null ? null : Math.min(1, Math.max(0, 1 - (b.idle - a.idle) / ms)),
  };
}

/** The temperature a drive should stay under when it does not say it itself. */
export const usualLimit = (kind, bus) => (kind === 'hdd' ? 60 : bus === 'NVMe' ? 80 : 70);
