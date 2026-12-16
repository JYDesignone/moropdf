export function supportsSaveFilePicker(): boolean {
  return typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function';
}

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}

export async function pickSaveDirectory(): Promise<FileSystemDirectoryHandle | null> {
  if (!supportsDirectoryPicker()) return null;
  try {
    return await window.showDirectoryPicker!({
      id: 'moropdf-export-dir',
      mode: 'readwrite',
    });
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      return null;
    }
    throw err;
  }
}

export async function saveBytesToDirectory(
  dirHandle: FileSystemDirectoryHandle,
  fileName: string,
  bytes: Uint8Array,
  mimeType: string
): Promise<void> {
  const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(new Blob([bytes.slice().buffer], { type: mimeType }));
  await writable.close();
}

export async function saveBytesWithPicker(
  bytes: Uint8Array,
  suggestedName: string,
  mimeType: string,
  description: string,
  extension: string
): Promise<'saved' | 'cancelled' | 'unsupported'> {
  if (!supportsSaveFilePicker()) {
    return 'unsupported';
  }
  try {
    const handle = await window.showSaveFilePicker!({
      suggestedName,
      types: [
        {
          description,
          accept: { [mimeType]: [extension] },
        },
      ],
    });
    const writable = await handle.createWritable();
    await writable.write(new Blob([bytes.slice().buffer], { type: mimeType }));
    await writable.close();
    return 'saved';
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      return 'cancelled';
    }
    throw err;
  }
}

export function downloadBlobFile(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 4000);
}
