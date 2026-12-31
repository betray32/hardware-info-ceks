// File kinds. The index is what the engine stores; the order is also the colour order in the UI.
export const CATEGORIES = ['images', 'video', 'documents', 'archives', 'audio', 'code', 'apps', 'other'];
export const OTHER = 7;

const EXT = {
  images: 'jpg jpeg png gif webp bmp tif tiff heic heif avif svg ico icns psd psb ai eps raw cr2 cr3 nef arw dng orf rw2 raf xcf kra blend1 hdr exr tga dds jxl',
  video: 'mp4 mkv mov avi wmv flv webm m4v mpg mpeg m2ts mts vob 3gp ogv braw r3d mxf prores',
  documents: 'pdf doc docx odt rtf txt md xls xlsx ods csv tsv ppt pptx odp epub mobi azw3 djvu tex pages numbers key one gp gp3 gp4 gp5 gpx',
  archives: 'zip rar 7z tar gz bz2 xz zst tgz lz4 cab iso img dmg pkg vhd vhdx vmdk qcow2 bak pak wim arc bsa ba2 forge',
  audio: 'mp3 wav flac aac ogg opus m4a wma aif aiff mid midi als alp asd nki ncw nkx nam caf amxd fxp',
  code: 'ts js mjs cjs jsx tsx css scss html htm json xml yml yaml toml py ipynb java kt class jar c h cpp hpp cs go rs rb php sh ps1 bat sql swift lua r dart vue svelte map lock gradle pack idx wasm',
  apps: 'exe dll sys msi msix appx so dylib apk aab ipa app ocx drv efi node bin dat pdb lib a o obj cat mui winmd ttf otf woff woff2 db sqlite log etl tmp cache',
};
const BY_EXT = new Map();
for (const [cat, list] of Object.entries(EXT)) for (const e of list.split(' ')) BY_EXT.set(e, CATEGORIES.indexOf(cat));

export const categoryOf = (ext) => BY_EXT.get(ext) ?? OTHER;
