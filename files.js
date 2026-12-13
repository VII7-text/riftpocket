// Guardar y compartir archivos de texto.
// En el móvil usa los plugins nativos de Capacitor; en el navegador, una descarga normal.
let nativeP = null;
const native = () => (nativeP ||= import('../vendor/native.js'));

export const safeName = s => (s || 'mazo').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().replace(/\s+/g, ' ') || 'mazo';

async function isNative() {
  try { const { Capacitor } = await native(); return Capacitor.isNativePlatform(); } catch { return false; }
}

// Guarda en Documentos/RiftPocket del teléfono. Devuelve la ruta legible.
export async function saveTxt(filename, text) {
  if (await isNative()) {
    const { Filesystem, Directory, Encoding } = await native();
    await Filesystem.writeFile({ path: `RiftPocket/${filename}`, data: text, directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true });
    return `Documents/RiftPocket/${filename}`;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return filename;
}

// Abre la hoja de compartir de Android (WhatsApp, Drive, Gmail, Archivos…)
export async function shareTxt(filename, text, title) {
  if (await isNative()) {
    const { Filesystem, Directory, Encoding, Share } = await native();
    const r = await Filesystem.writeFile({ path: filename, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title, files: [r.uri] });
    return;
  }
  if (navigator.canShare?.({ files: [new File([text], filename, { type: 'text/plain' })] })) {
    await navigator.share({ title, files: [new File([text], filename, { type: 'text/plain' })] });
  } else {
    await saveTxt(filename, text);
  }
}

// Lee un archivo .txt elegido por el usuario
export function pickTxt() {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.txt,text/plain';
    input.onchange = () => {
      const f = input.files[0];
      if (!f) return resolve(null);
      const r = new FileReader();
      r.onload = () => resolve({ text: String(r.result), name: f.name.replace(/\.txt$/i, '') });
      r.readAsText(f);
    };
    input.click();
  });
}
