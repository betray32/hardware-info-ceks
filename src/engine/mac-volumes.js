/** Pairs what is mounted with the physical disk it lives on, through the APFS containers. */
export function mapVolumes(plist) {
  const out = {}, whole = (id) => id.match(/^disk\d+/)?.[0];
  for (const d of plist.AllDisksAndPartitions ?? []) {
    const home = whole(d.APFSPhysicalStores?.[0]?.DeviceIdentifier ?? d.DeviceIdentifier);
    if (d.APFSVolumes?.length) {   // one container shares its space among its volumes: show it once
      const at = d.APFSVolumes.find((v) => v.MountPoint === '/System/Volumes/Data') ?? d.APFSVolumes.find((v) => v.MountPoint && !v.MountPoint.startsWith('/System/Volumes'));
      if (at) (out[home] ??= []).push({ name: (d.APFSVolumes.find((v) => v.MountPoint?.startsWith('/') && (v.MountPoint === '/' || v.MountedSnapshots?.some((s) => s.SnapshotMountPoint === '/'))) ?? at).VolumeName ?? at.VolumeName, root: at.MountPoint });
    }
    for (const p of [d, ...(d.Partitions ?? [])]) if (p.MountPoint && !p.MountPoint.startsWith('/System/')) (out[home] ??= []).push({ name: p.VolumeName ?? p.DeviceIdentifier, root: p.MountPoint });
  }
  return out;
}
