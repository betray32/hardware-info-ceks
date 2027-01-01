// What the computer is made of. Everything is read once, on this computer; nothing is sent anywhere.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import os from 'node:os';
import { builtIn } from '../shared/graphics.js';

const run = promisify(execFile);
const POWERSHELL = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
export async function powershell(script, timeout) {
  const { stdout } = await run(POWERSHELL, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from("$ProgressPreference='SilentlyContinue';[Console]::OutputEncoding=[Text.Encoding]::UTF8;" + script, 'utf16le').toString('base64')], { timeout, windowsHide: true, maxBuffer: 16e6 });
  return JSON.parse(stdout);
}

const WINDOWS = `
$ErrorActionPreference='SilentlyContinue'
function G($c,$p,$f){ $a=@{ClassName=$c;Property=$p}; if($f){$a.Filter=$f}; ,@(Get-CimInstance @a | Select-Object $p) }
function D($d){ if($d){ $d.ToUniversalTime().ToString('o') } }
$bios=Get-CimInstance Win32_BIOS; $os=Get-CimInstance Win32_OperatingSystem; $cv=Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion'
$vram=@{}; Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}' | Where-Object PSChildName -match '^\\d{4}$' | ForEach-Object { $p=Get-ItemProperty $_.PSPath; if($p.'HardwareInformation.qwMemorySize'){ $vram[$p.DriverDesc]=[double]$p.'HardwareInformation.qwMemorySize' } }
$full=(Get-CimInstance -Namespace root\\wmi BatteryFullChargedCapacity | Select-Object -First 1).FullChargedCapacity
$design=(Get-CimInstance -Namespace root\\wmi BatteryStaticData | Select-Object -First 1).DesignedCapacity
$drv=@(Get-CimInstance Win32_PnPSignedDriver -Property DeviceID,DeviceName,DriverVersion,DriverDate,DriverProviderName,DeviceClass -Filter "DeviceClass='NET' OR DeviceClass='MEDIA' OR DeviceClass='BLUETOOTH'" | ForEach-Object { @{id=$_.DeviceID;name=$_.DeviceName;version=$_.DriverVersion;date=D $_.DriverDate;by=$_.DriverProviderName;kind=$_.DeviceClass} })
@{
 system=G Win32_ComputerSystem Manufacturer,Model,PCSystemType; board=G Win32_BaseBoard Manufacturer,Product,Version
 bios=@{maker=$bios.Manufacturer;version=$bios.SMBIOSBIOSVersion;date=D $bios.ReleaseDate}
 os=@{name=$os.Caption;build="$($cv.CurrentBuild).$($cv.UBR)";version=$cv.DisplayVersion;installed=D $os.InstallDate;boot=D $os.LastBootUpTime}
 cpu=G Win32_Processor Name,NumberOfCores,NumberOfLogicalProcessors,MaxClockSpeed,L2CacheSize,L3CacheSize,SocketDesignation,Description,VirtualizationFirmwareEnabled
 memory=G Win32_PhysicalMemory Manufacturer,PartNumber,Capacity,Speed,ConfiguredClockSpeed,SMBIOSMemoryType,FormFactor,DeviceLocator,BankLabel,ConfiguredVoltage
 slots=G Win32_PhysicalMemoryArray MemoryDevices,MaxCapacityEx
 gpu=@(Get-CimInstance Win32_VideoController | ForEach-Object { @{name=$_.Name;driver=$_.DriverVersion;date=D $_.DriverDate;pnp=$_.PNPDeviceID;vram=$vram[$_.Name]} })
 net=G Win32_NetworkAdapter Name,NetConnectionID,Speed,NetEnabled,PNPDeviceID 'PhysicalAdapter=TRUE'
 sound=G Win32_SoundDevice Name,PNPDeviceID,Manufacturer
 monitors=@(Get-CimInstance -Namespace root\\wmi WmiMonitorID | ForEach-Object { @{id=$_.InstanceName;name=-join($_.UserFriendlyName|Where-Object {$_}|ForEach-Object {[char]$_});maker=-join($_.ManufacturerName|Where-Object {$_}|ForEach-Object {[char]$_});year=$_.YearOfManufacture} })
 plugs=@(Get-CimInstance -Namespace root\\wmi WmiMonitorConnectionParams | ForEach-Object { @{id=$_.InstanceName;kind=$_.VideoOutputTechnology} })
 sizes=@(Get-CimInstance -Namespace root\\wmi WmiMonitorBasicDisplayParams | ForEach-Object { @{id=$_.InstanceName;w=$_.MaxHorizontalImageSize;h=$_.MaxVerticalImageSize} })
 battery=@{present=[bool](Get-CimInstance Win32_Battery);full=$full;design=$design}
 trouble=G Win32_PnPEntity Name,ConfigManagerErrorCode 'ConfigManagerErrorCode<>0 AND ConfigManagerErrorCode<>22 AND ConfigManagerErrorCode<>45'
 secure=(Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\SecureBoot\\State').UEFISecureBootEnabled
 drivers=$drv
} | ConvertTo-Json -Depth 4 -Compress`;

const tidy = (s) => { const t = (s ?? '').replace(/\((R|TM|C)\)/gi, '').replace(/\s+/g, ' ').trim(); return /^(to be filled|default string|system (product|manufacturer|version)|not specified|unknown|none|o\.e\.m|undefined)/i.test(t) ? '' : t; };
const MAKERS = { 'micro-star international co., ltd.': 'MSI', 'asustek computer inc.': 'ASUS', 'gigabyte technology co., ltd.': 'Gigabyte', 'dell inc.': 'Dell', 'hewlett-packard': 'HP', 'lenovo': 'Lenovo', 'a-data technology': 'ADATA', 'american megatrends international, llc.': 'AMI', 'american megatrends inc.': 'AMI' };
const maker = (s) => { const t = tidy(s); return MAKERS[t.toLowerCase()] ?? t; };
const RAM = { 20: 'DDR', 21: 'DDR2', 24: 'DDR3', 26: 'DDR4', 27: 'LPDDR', 28: 'LPDDR2', 29: 'LPDDR3', 30: 'LPDDR4', 34: 'DDR5', 35: 'LPDDR5' };

/** The speed a memory module is sold for, which its part number usually spells out (AX4U3200…, CMK32GX4M2E3200C16). */
export function ratedSpeed(part, type) {
  const range = { DDR3: [800, 2400], DDR4: [2133, 5333], DDR5: [4800, 9000] }[type];
  if (!range || !part) return null;
  const steps = [1066, 1333, 1600, 1866, 2133, 2400, 2666, 2800, 2933, 3000, 3200, 3333, 3400, 3466, 3600, 3733, 3800, 3866, 4000, 4133, 4266, 4400, 4600, 4800, 5000, 5200, 5333, 5600, 5800, 6000, 6200, 6400, 6600, 6800, 7000, 7200, 7600, 7800, 8000, 8200, 8400];
  const hits = steps.filter((n) => n >= range[0] && n <= range[1] && part.includes(String(n)));
  return hits.length === 1 ? hits[0] : null;   // two readings are possible: better not to guess
}
/** NVIDIA's own number inside the one Windows uses: 32.0.16.1714 is 617.14. */
export function nvidiaVersion(v) { const m = /^\d+\.\d+\.(\d+)\.(\d+)$/.exec(v ?? ''), d = m && m[1].at(-1) + m[2].padStart(4, '0'); return d?.length === 5 && d[0] !== '0' ? `${d.slice(0, 3)}.${d.slice(3)}` : null; }
const vendor = (name) => (/nvidia|geforce|quadro/i.test(name) ? 'nvidia' : /amd|radeon/i.test(name) ? 'amd' : /intel/i.test(name) ? 'intel' : /apple/i.test(name) ? 'apple' : '');
const real = (id) => /^(PCI|USB|HDAUDIO|SD)\\/i.test(id ?? '');

const SCREENS = { SAM: 'Samsung', AUS: 'ASUS', ACI: 'ASUS', GSM: 'LG', LGD: 'LG', DEL: 'Dell', ACR: 'Acer', BNQ: 'BenQ', AOC: 'AOC', HWP: 'HP', HPN: 'HP', MSI: 'MSI', LEN: 'Lenovo', PHL: 'Philips', VSC: 'ViewSonic', GBT: 'Gigabyte', APP: 'Apple', SNY: 'Sony', EIZ: 'EIZO', IVM: 'iiyama', AUO: 'AU Optronics', BOE: 'BOE', CMN: 'Innolux', SHP: 'Sharp', HKC: 'HKC', XMI: 'Xiaomi', HUA: 'Huawei' };
const PLUGS = { 0: 'VGA', 4: 'DVI', 5: 'HDMI', 6: 'LVDS', 10: 'DisplayPort', 11: 'eDP', 15: 'Miracast' };
/** What each screen says of itself. The id is what ties it to its place on the desktop. */
function monitors(j) {
  const of = (list, id) => (list ?? []).find((x) => x.id === id);
  return (j.monitors ?? []).map((m) => { const size = of(j.sizes, m.id), plug = of(j.plugs, m.id)?.kind; return { id: m.id.replace(/_\d+$/, '').replace(/\\/g, '#').toUpperCase(), name: tidy(m.name), maker: SCREENS[m.maker] ?? m.maker ?? '', year: m.year > 1990 ? m.year : null, inches: size?.w && size.h ? Math.round(Math.hypot(size.w, size.h) / 2.54 * 10) / 10 : null, plug: PLUGS[plug] ?? (plug >= 0x80000000 || plug < 0 ? 'internal' : '') }; });
}
export function fromWindows(j) {
  const [sys = {}] = j.system ?? [], [board = {}] = j.board ?? [], [cpu = {}] = j.cpu ?? [], drivers = j.drivers ?? [];
  const driverOf = (id) => { const d = drivers.find((x) => x.id?.toLowerCase() === id?.toLowerCase()); return d ? { driver: d.version, driverDate: d.date, driverBy: d.by } : {}; };
  const modules = (j.memory ?? []).map((m) => {
    const type = RAM[m.SMBIOSMemoryType] ?? '', part = tidy(m.PartNumber);
    return { maker: maker(m.Manufacturer), part, size: Number(m.Capacity), type, speed: m.ConfiguredClockSpeed || m.Speed || null, rated: ratedSpeed(part, type), slot: [tidy(m.BankLabel).replace(/^P0 /, ''), tidy(m.DeviceLocator)].filter(Boolean).join(', '), volts: m.ConfiguredVoltage ? m.ConfiguredVoltage / 1000 : null };
  });
  const slots = (j.slots ?? []).reduce((n, s) => n + (s.MemoryDevices ?? 0), 0);
  const net = (j.net ?? []).filter((n) => real(n.PNPDeviceID));
  return {
    platform: 'win', laptop: sys.PCSystemType === 2, system: { maker: maker(sys.Manufacturer), model: tidy(sys.Model) },
    os: { name: tidy(j.os?.name).replace(/^Microsoft /, ''), version: j.os?.version ?? '', build: j.os?.build ?? '', installed: j.os?.installed, boot: j.os?.boot, secureBoot: j.secure == null ? null : j.secure === 1 },
    cpu: { name: tidy(cpu.Name).replace(/ (\d+-Core )?Processor$/i, '').replace(/ CPU @.*$/, ''), cores: cpu.NumberOfCores, threads: cpu.NumberOfLogicalProcessors, mhz: cpu.MaxClockSpeed, cache: cpu.L3CacheSize ? cpu.L3CacheSize * 1024 : null, cache2: cpu.L2CacheSize ? cpu.L2CacheSize * 1024 : null, socket: tidy(cpu.SocketDesignation), virtual: cpu.VirtualizationFirmwareEnabled ?? null },
    board: { maker: maker(board.Manufacturer), model: tidy(board.Product), revision: tidy(board.Version) },
    bios: { maker: maker(j.bios?.maker), version: tidy(j.bios?.version), date: j.bios?.date },
    memory: { total: modules.reduce((n, m) => n + m.size, 0) || os.totalmem(), modules, slots: Math.max(slots, modules.length), max: (j.slots?.[0]?.MaxCapacityEx ?? 0) * 1024 || null, fixed: modules.length > 0 && modules.every((m) => m.type.startsWith('LPDDR')) },
    gpus: (j.gpu ?? []).filter((g) => /^PCI\\/i.test(g.pnp ?? '')).map((g) => ({ name: tidy(g.name), vendor: vendor(g.name), vram: g.vram ?? null, driver: (vendor(g.name) === 'nvidia' && nvidiaVersion(g.driver)) || g.driver, driverDate: g.date })).sort((a, b) => builtIn(a.name) - builtIn(b.name)),   // the card people mean goes first
    network: net.map((n) => ({ name: tidy(n.Name), port: n.NetConnectionID ?? '', on: n.NetEnabled === true, speed: n.NetEnabled && Number(n.Speed) < 1e12 ? Number(n.Speed) : null, ...driverOf(n.PNPDeviceID) })),
    audio: (j.sound ?? []).filter((s) => real(s.PNPDeviceID) && !/virtual/i.test(s.Name)).map((s) => ({ name: tidy(s.Name), ...driverOf(s.PNPDeviceID) })),
    monitors: monitors(j),
    battery: j.battery?.present ? { health: j.battery.full && j.battery.design ? Math.min(100, Math.round(j.battery.full / j.battery.design * 100)) : null, cycles: null } : null,
    trouble: (j.trouble ?? []).map((t) => ({ name: tidy(t.Name), code: t.ConfigManagerErrorCode })),
  };
}

/** Gadgets on a Mac: what is plugged in by USB, paired and near, or its own camera. */
function gadgets(j) {
  const out = [], add = (kind, name, link, charge = null, maker = '') => { if (name && !out.some((x) => x.name === name)) out.push({ id: `${kind} ${name}`, kind, name, maker, link, charge, also: [] }); };
  const guess = (n) => (/game|controller|dualsense|dualshock|joy-?con/i.test(n) ? 'gamepad' : /keyboard|teclado/i.test(n) ? 'keyboard' : /mouse|trackpad/i.test(n) ? 'mouse' : /headphone|headset|airpods|speaker/i.test(n) ? 'headset' : /micro|\bmic\b/i.test(n) ? 'microphone' : /camera|webcam/i.test(n) ? 'camera' : /iphone|ipad|phone/i.test(n) ? 'phone' : /ssd|disk|flash|storage/i.test(n) ? 'drive' : 'other');
  const walk = (list) => { for (const x of list ?? []) { const name = tidy(x._name); if (!/bus$|hub/i.test(name) && !x.host_controller) add(guess(name), name, 'usb', null, tidy(x.manufacturer ?? x.USBDeviceKeyVendorName)); walk(x._items); } };
  walk(j.SPUSBDataType); walk(j.SPUSBHostDataType);
  for (const b of j.SPBluetoothDataType ?? []) for (const d of b.device_connected ?? []) for (const [name, x] of Object.entries(d)) add(guess(`${x.device_minorType ?? ''} ${name}`), tidy(name), 'bluetooth', parseInt(x.device_batteryLevelMain ?? x.device_batteryLevelLeft) || null);
  for (const b of j.SPBluetoothDataType ?? []) { const c = b.controller_properties; if (c?.controller_chipset) out.push({ id: 'radio', kind: 'radio', name: 'Bluetooth', maker: '', link: 'internal', charge: null, chip: c.controller_chipset.replace('_', ' '), also: [] }); }
  for (const c of j.SPCameraDataType ?? []) if (!/^i(phone|pad)/i.test(c['spcamera_model-id'] ?? '')) add('camera', tidy(c._name), 'internal');   // a phone lends its camera, it is not part of the Mac
  return out;
}
const macScreens = (j) => (j.SPDisplaysDataType ?? []).flatMap((g) => g.spdisplays_ndrvs ?? []).filter((d) => d.spdisplays_online !== 'spdisplays_no').map((d) => { const [, w, h] = /(\d+) ?x ?(\d+)/.exec(d._spdisplays_pixels ?? '') ?? [], hz = Math.round(Number(/@ ?([\d.]+) ?Hz/.exec(d._spdisplays_resolution ?? '')?.[1])) || null, own = /internal/.test(d.spdisplays_connection_type ?? ''); return { w: Number(w) || 0, h: Number(h) || 0, hz: hz ?? 0, max: hz ?? 0, primary: d.spdisplays_main === 'spdisplays_yes', name: own ? '' : tidy(d._name), maker: '', year: Number(d['_spdisplays_display-year']) || null, inches: null, plug: own ? 'internal' : '' }; }).filter((d) => d.w);

export function fromMac(j, boot = Date.now() - os.uptime() * 1000) {
  const hw = j.SPHardwareDataType?.[0] ?? {}, sw = j.SPSoftwareDataType?.[0] ?? {}, mem = j.SPMemoryDataType?.[0] ?? {}, chip = tidy(hw.chip_type ?? hw.cpu_type), silicon = /^Apple/.test(chip);
  const [, total, p, e] = (hw.number_processors + '').match(/proc (\d+):(\d+):(\d+)/) ?? [], cores = Number(total ?? hw.number_processors) || os.cpus().length;
  const [, version = '', build = ''] = (sw.os_version ?? '').match(/macOS ([\d.]+) \((\w+)\)/) ?? [];
  const sticks = (mem._items ?? []).filter((m) => /\d/.test(m.dimm_size ?? ''));
  const bat = (j.SPPowerDataType ?? []).find((x) => x._name === 'spbattery_information')?.sppower_battery_health_info;
  const bytes = (s) => { const m = (s ?? '').match(/(\d+)\s*(GB|MB|TB)/); return m ? m[1] * { MB: 2 ** 20, GB: 2 ** 30, TB: 2 ** 40 }[m[2]] : 0; };
  return {
    platform: 'mac', laptop: /book/i.test(hw.machine_name ?? ''), system: { maker: 'Apple', model: tidy(hw.machine_name) },
    os: { name: 'macOS', version, build, installed: null, boot: new Date(boot).toISOString(), secureBoot: null, protection: sw.system_integrity == null ? null : sw.system_integrity === 'integrity_enabled' },
    cpu: { name: chip, cores, performance: Number(p) || null, efficiency: Number(e) || null, threads: silicon ? null : os.cpus().length, mhz: null, cache: null, socket: '' },
    board: { maker: 'Apple', model: tidy(hw.machine_model), revision: '' }, bios: { maker: 'Apple', version: tidy(hw.boot_rom_version), date: null },
    memory: { total: bytes(hw.physical_memory) || os.totalmem(), modules: sticks.length ? sticks.map((m) => ({ maker: tidy(m.dimm_manufacturer), part: tidy(m.dimm_part_number), size: bytes(m.dimm_size), type: m.dimm_type ?? '', speed: parseInt(m.dimm_speed) || null, rated: null })) : [{ maker: tidy(mem.dimm_manufacturer), part: '', size: bytes(hw.physical_memory), type: mem.dimm_type ?? '', speed: null, rated: null }], slots: null, max: null, fixed: silicon },
    gpus: (j.SPDisplaysDataType ?? []).map((g) => ({ name: tidy(g.sppci_model), vendor: vendor(g.sppci_model ?? ''), vram: bytes(g.spdisplays_vram) || null, cores: Number(g.sppci_cores) || null, driver: null, driverDate: null })),
    network: Object.entries(os.networkInterfaces()).filter(([n, a]) => /^en\d/.test(n) && a.some((x) => x.family === 'IPv4')).map(([n]) => ({ name: n === 'en0' && /book/i.test(hw.machine_name ?? '') ? 'Wi-Fi' : n, port: n, on: true, speed: null })),
    screens: macScreens(j), devices: gadgets(j),
    audio: (j.SPAudioDataType ?? []).flatMap((x) => x._items ?? []).filter((x) => /builtin|hdmi|displayport|usb/.test(x.coreaudio_device_transport ?? '')).map((x) => ({ name: tidy(x._name) })), battery: bat ? { health: parseInt(bat.sppower_battery_health_maximum_capacity) || null, cycles: bat.sppower_battery_cycle_count ?? null } : null, trouble: [],
  };
}

export async function hardware() {
  if (process.platform === 'darwin') {
    const { stdout } = await run('/usr/sbin/system_profiler', ['-json', 'SPHardwareDataType', 'SPDisplaysDataType', 'SPMemoryDataType', 'SPSoftwareDataType', 'SPPowerDataType', 'SPUSBDataType', 'SPUSBHostDataType', 'SPBluetoothDataType', 'SPCameraDataType', 'SPAudioDataType'], { timeout: 60000, maxBuffer: 16e6 });
    return fromMac(JSON.parse(stdout));
  }
  const hw = fromWindows(await powershell(WINDOWS, 60000));
  const { refreshRates } = await import('./screens-win.js');
  hw.screens = refreshRates().map(({ id, ...s }) => { const m = hw.monitors.find((x) => id.includes(x.id)); return { ...s, ...(m && { name: m.name, maker: m.maker, year: m.year, inches: m.inches, plug: m.plug }) }; }); delete hw.monitors;
  try { hw.devices = (await import('./devices-win.js')).devices(); } catch { hw.devices = []; }
  return hw;
}
