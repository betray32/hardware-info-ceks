// Just enough of IOKit and CoreFoundation, called through koffi, to read disks on macOS without extra tools or a password.
import koffi from 'koffi';

const CF = koffi.load('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation');
const IO = koffi.load('/System/Library/Frameworks/IOKit.framework/IOKit');
const UTF8 = 0x08000100;
const Uuid = koffi.struct('CekUuidBytes', { b: koffi.array('uint8', 16) });

const cf = {
  release: CF.func('void CFRelease(void *o)'),
  typeOf: CF.func('unsigned long CFGetTypeID(void *o)'),
  str: CF.func('void *CFStringCreateWithCString(void *a, const char *s, uint32 enc)'),
  strLen: CF.func('long CFStringGetLength(void *s)'),
  strGet: CF.func('bool CFStringGetCString(void *s, _Out_ uint8 *b, long n, uint32 enc)'),
  num: CF.func('bool CFNumberGetValue(void *n, long type, _Out_ int64 *v)'),
  bool: CF.func('bool CFBooleanGetValue(void *b)'),
  dictCount: CF.func('long CFDictionaryGetCount(void *d)'),
  dictAll: CF.func('void CFDictionaryGetKeysAndValues(void *d, _Out_ void **k, _Out_ void **v)'),
  uuid: CF.func('void *CFUUIDCreateFromString(void *a, void *s)'),
};
const types = Object.fromEntries(['String', 'Number', 'Boolean', 'Dictionary'].map((t) => [t, CF.func(`unsigned long CF${t}GetTypeID()`)()]));
const io = {
  matching: IO.func('void *IOServiceMatching(const char *n)'),
  services: IO.func('int IOServiceGetMatchingServices(uint32 port, void *m, _Out_ uint32 *it)'),
  next: IO.func('uint32 IOIteratorNext(uint32 it)'),
  release: IO.func('int IOObjectRelease(uint32 o)'),
  prop: IO.func('void *IORegistryEntryCreateCFProperty(uint32 e, void *key, void *a, uint32 o)'),
  search: IO.func('void *IORegistryEntrySearchCFProperty(uint32 e, const char *plane, void *key, void *a, uint32 o)'),
  parent: IO.func('int IORegistryEntryGetParentEntry(uint32 e, const char *plane, _Out_ uint32 *p)'),
  plugin: IO.func('int IOCreatePlugInInterfaceForService(uint32 s, void *type, void *iface, _Out_ void **plug, _Out_ int32 *score)'),
  destroy: IO.func('int IODestroyPlugInInterface(void *plug)'),
};

/** A CoreFoundation value as a plain JavaScript one. */
function toJs(ref) {
  if (!ref) return null;
  const type = cf.typeOf(ref);
  if (type === types.String) {
    const b = Buffer.alloc(Number(cf.strLen(ref)) * 4 + 1);
    return cf.strGet(ref, b, b.length, UTF8) ? b.toString('utf8', 0, b.indexOf(0)) : null;
  }
  if (type === types.Number) { const v = [0]; cf.num(ref, 4, v); return Number(v[0]); }
  if (type === types.Boolean) return cf.bool(ref);
  if (type === types.Dictionary) {
    const n = Number(cf.dictCount(ref)), k = new Array(n).fill(null), v = new Array(n).fill(null), out = {};
    if (n) cf.dictAll(ref, k, v);
    for (let i = 0; i < n; i++) out[toJs(k[i])] = toJs(v[i]);
    return out;
  }
  return null;
}

const keys = new Map();   // the few property names used, made once
const key = (name) => { if (!keys.has(name)) keys.set(name, cf.str(null, name, UTF8)); return keys.get(name); };
const take = (ref) => { if (!ref) return null; try { return toJs(ref); } finally { cf.release(ref); } };

export const property = (entry, name) => take(io.prop(entry, key(name), null, 0));
/** Looks for the property in what hangs below the entry. */
export const below = (entry, name) => take(io.search(entry, 'IOService', key(name), null, 1));
/** Looks for the property in the entry and then in what it hangs from. */
export const above = (entry, name) => take(io.search(entry, 'IOService', key(name), null, 3));

/** Calls fn with each service of a class. The entry is only valid during the call. */
export function eachService(cls, fn) {
  const it = [0];
  if (io.services(0, io.matching(cls), it) || !it[0]) return;
  try { for (let s; (s = io.next(it[0]));) { try { fn(s); } finally { io.release(s); } } } finally { io.release(it[0]); }
}

const SMART_CLIENT = 'AA0FA6F9-C2D6-457F-B10B-59A13253292F', SMART_IFACE = 'CCD1DB19-FD9A-4DAF-BF95-12454B230AB6', PLUGIN = 'C244E858-109C-11D4-91D4-0050E4C6426F';
const uuids = new Map();
const uuid = (text) => { if (!uuids.has(text)) uuids.set(text, cf.uuid(null, key(text))); return uuids.get(text); };
const bytes = (text) => ({ b: [...Buffer.from(text.replaceAll('-', ''), 'hex')] });
const QueryInterface = koffi.proto('int CekQueryInterface(void *self, CekUuidBytes id, _Out_ void **out)');
const Release = koffi.proto('uint32 CekRelease(void *self)');
const ReadSmart = koffi.proto('int CekReadSmart(void *self, _Out_ uint8 *data)');
const method = (self, slot, proto) => koffi.decode(koffi.decode(koffi.decode(self, 'void *'), slot * 8, 'void *'), proto);

/** The 512-byte NVMe health log of the controller the entry hangs from. Null when it did not answer, undefined when it has none. */
export function nvmeHealth(entry) {
  let node = entry, own = false;
  const up = () => { const p = [0]; const bad = io.parent(node, 'IOService', p); if (own) io.release(node); node = bad ? 0 : p[0]; own = true; };
  while (node && property(node, 'NVMe SMART Capable') !== true) up();
  if (!node) return undefined;
  const plug = [null], score = [0];
  try {
    if (io.plugin(node, uuid(SMART_CLIENT), uuid(PLUGIN), plug, score) || !plug[0]) return null;
    try {
      const smart = [null];
      if (method(plug[0], 1, QueryInterface)(plug[0], bytes(SMART_IFACE), smart) || !smart[0]) return null;
      try {
        const data = Buffer.alloc(512);
        return method(smart[0], 5, ReadSmart)(smart[0], data) ? null : data;
      } finally { method(smart[0], 3, Release)(smart[0]); }
    } finally { io.destroy(plug[0]); }
  } finally { if (own) io.release(node); }
}
