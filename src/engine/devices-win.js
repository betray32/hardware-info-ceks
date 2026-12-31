// What is plugged into the computer or paired with it. Windows groups everything one gadget offers in a container,
// so a keyboard with its media keys, or a headset with its microphone, shows up once.
import koffi from 'koffi';

const cm = koffi.load('cfgmgr32.dll');
const ListSize = cm.func('uint32 __stdcall CM_Get_Device_ID_List_SizeW(_Out_ uint32 *n, str16 filter, uint32 flags)'), List = cm.func('uint32 __stdcall CM_Get_Device_ID_ListW(str16 filter, _Out_ void *b, uint32 n, uint32 flags)');
const Locate = cm.func('uint32 __stdcall CM_Locate_DevNodeW(_Out_ uint32 *d, str16 id, uint32 flags)'), Property = cm.func('uint32 __stdcall CM_Get_DevNode_PropertyW(uint32 d, void *key, _Out_ uint32 *type, _Out_ void *b, _Inout_ uint32 *n, uint32 flags)');

const key = (guid, pid) => { const [a, b, c, d, e] = guid.split('-'), k = Buffer.alloc(20); k.writeUInt32LE(parseInt(a, 16), 0); k.writeUInt16LE(parseInt(b, 16), 4); k.writeUInt16LE(parseInt(c, 16), 6); Buffer.from(d + e, 'hex').copy(k, 8); k.writeUInt32LE(pid, 16); return k; };
const DEVICE = 'a45c254e-df1c-4efd-8020-67d146a850e0', K = { label: key(DEVICE, 2), className: key(DEVICE, 9), friendly: key(DEVICE, 14), bus: key('540b947e-8b40-45bc-a8a2-6a0b894cbda2', 4), box: key('8c7ed206-3f8a-4827-b3ab-ae9e1faefc6c', 2), linked: key('83da6326-97a6-4088-9453-a1923f573b29', 15), charge: key('104ea319-6ee2-4701-bd47-8ddbf425bbe5', 2), radio: key('a92f26ca-eda7-4b1d-9db2-27b68aa5a2eb', 4) };
/** The number a Bluetooth radio gives for the version of the standard it follows. */
const BLUETOOTH = ['1.0b', '1.1', '1.2', '2.0', '2.1', '3.0', '4.0', '4.1', '4.2', '5.0', '5.1', '5.2', '5.3', '5.4', '6.0', '6.1'];
export const bluetoothVersion = (n) => BLUETOOTH[n] ?? null;
function read(dev, k) {
  const b = Buffer.alloc(1024), n = [1024], type = [0]; if (Property(dev, k, type, b, n, 0)) return null;
  if (type[0] === 0x12) return b.toString('utf16le', 0, Math.max(0, n[0] - 2)); if (type[0] === 0x0d) return b.toString('hex', 0, 16);
  if (type[0] === 0x11) return b[0] !== 0; return type[0] === 0x03 ? b[0] : type[0] === 0x05 ? b.readUInt16LE(0) : type[0] === 0x07 ? b.readUInt32LE(0) : null;
}
function ids(enumerator) {
  const n = [0]; if (ListSize(n, enumerator, 0x101) || n[0] < 2) return [];   // only what is present
  const b = Buffer.alloc(n[0] * 2); return List(enumerator, b, n[0], 0x101) ? [] : b.toString('utf16le').split('\0').filter(Boolean);
}

/** The makers of common gadgets, by the number they register for USB. */
const MAKERS = { '046d': 'Logitech', '045e': 'Microsoft', '054c': 'Sony', '057e': 'Nintendo', '1532': 'Razer', '1b1c': 'Corsair', '0951': 'HyperX', '03f0': 'HP', '1038': 'SteelSeries', '0b05': 'ASUS', '3434': 'Keychron', '2357': 'TP-Link', '0ecb': 'AKG', '0d8c': 'C-Media', '1e7d': 'Roccat', '28de': 'Valve', '2dc8': '8BitDo', '0f0d': 'Hori', '0e6f': 'PDP', '20d6': 'PowerA', '056a': 'Wacom', '0fd9': 'Elgato', '1235': 'Focusrite', '0582': 'Roland', '413c': 'Dell', '17ef': 'Lenovo', '04e8': 'Samsung', '04b8': 'Epson', '04a9': 'Canon', '04f9': 'Brother', '18d1': 'Google', '258a': 'SINO Wealth' };
const KIND = { Keyboard: 'keyboard', Mouse: 'mouse', XnaComposite: 'gamepad', XboxComposite: 'gamepad', Camera: 'camera', Image: 'camera', MEDIA: 'sound', AudioEndpoint: 'sound', Printer: 'printer', PrintQueue: 'printer', WPD: 'phone', DiskDrive: 'drive', CDROM: 'drive', Net: 'net', SmartCardReader: 'card', Biometric: 'finger' };
const plain = /^(usb (composite|input|mass storage|serial|audio|attached).*|hid-compliant.*|hid keyboard.*|.*\broot hub.*|generic.*hub.*|usb ?[23]?\.?\d? hub.*|bluetooth (device|le).*|billboard.*)$/i;

/** Turns the raw list into gadgets. */
export function group(rows) {
  const boxes = new Map();
  for (const r of rows) { if (!r.box || /^0{16}/.test(r.box) || /^0+$/.test(r.box) || /f{12}$/.test(r.box)) continue; if (!boxes.has(r.box)) boxes.set(r.box, []); boxes.get(r.box).push(r); }
  const out = [];
  for (const [box, all] of boxes) {
    const part = (r) => Number(/MI_(\d\d)/i.exec(r.id)?.[1] ?? 0), root = all.find((r) => /^(USB|BTHENUM\\DEV|BTHLE\\DEV)/i.test(r.id) && !/MI_\d\d/i.test(r.id)) ?? all[0];
    const air = all.some((r) => /^BTH/i.test(r.id)); if (air && !all.some((r) => r.linked)) continue;   // paired, but not here now
    if (all.every((r) => /hub/i.test(r.label ?? '') || r.className === 'USB' && /hub/i.test(r.bus ?? ''))) continue;
    // The first interface of a gadget says what it is: a mouse receiver also offers a keyboard, but second.
    const typed = all.filter((r) => KIND[r.className] || /game ?(pad|controller)|joystick/i.test(r.label ?? '')).sort((a, b) => part(a) - part(b));
    let kind = all.some((r) => /^Xna|^Xbox/.test(r.className) || /game ?(pad|controller)|joystick|wireless controller/i.test(`${r.label} ${r.bus}`)) ? 'gamepad' : KIND[typed[0]?.className] ?? (all.some((r) => r.className === 'Bluetooth') && !air ? 'radio' : 'other');
    const vid = /VID[_&](?:[0-9a-f]{4})?([0-9a-f]{4})/i.exec(root.id)?.[1]?.toLowerCase(), names = [root.friendly, root.bus, ...typed.map((r) => r.friendly ?? r.bus ?? r.label), ...all.map((r) => r.bus), root.label].map((x) => x?.replace(/\s+/g, ' ').trim()).filter((x) => x && !plain.test(x));
    const name = names[0] ?? ''; if (kind === 'sound') kind = /micro|\bmic\b/i.test(names.join(' ')) && !air ? 'microphone' : 'headset';
    if (!name && kind === 'other') continue;
    out.push({ id: box, kind, name, maker: MAKERS[vid] && !name.toLowerCase().includes(MAKERS[vid].toLowerCase()) ? MAKERS[vid] : '', link: air ? 'bluetooth' : 'usb', charge: all.find((r) => r.charge != null)?.charge ?? null, ...(all.some((r) => r.radio != null) && { version: bluetoothVersion(all.find((r) => r.radio != null).radio) }), also: [...new Set(typed.map((r) => KIND[r.className]).filter(Boolean))] });
  }
  // A wireless receiver lists every gadget it could hold under its own name.
  const named = new Set(out.filter((x) => x.kind !== 'other').map((x) => x.name)), once = out.filter((x, i) => (x.kind !== 'other' || !named.has(x.name)) && out.findIndex((y) => y.name === x.name && y.kind === x.kind && y.id === x.id) === i);
  const order = ['gamepad', 'keyboard', 'mouse', 'headset', 'microphone', 'camera', 'phone', 'printer', 'drive'];
  return once.sort((a, b) => ((order.indexOf(a.kind) + 1) || 99) - ((order.indexOf(b.kind) + 1) || 99) || a.name.localeCompare(b.name));
}
export function devices() {
  const rows = [];
  for (const from of ['USB', 'HID', 'BTHENUM', 'BTHLE', 'BTHLEDEVICE', 'BTHHFENUM']) for (const id of ids(from)) {
    const d = [0]; if (Locate(d, id, 0)) continue; const get = (k) => read(d[0], K[k]);
    rows.push({ id, label: get('label'), className: get('className'), friendly: get('friendly'), bus: get('bus'), box: get('box'), ...(get('className') === 'Bluetooth' && from === 'USB' && { radio: get('radio') }), ...(from.startsWith('BTH') && { linked: get('linked') === true, charge: get('charge') }) });
  }
  return group(rows);
}
