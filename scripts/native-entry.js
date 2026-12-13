// Puente a los plugins nativos (se empaqueta en www/vendor/native.js con esbuild)
export { Capacitor } from '@capacitor/core';
export { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
export { Share } from '@capacitor/share';
// Escáner de documentos y reconocimiento de texto de Google ML Kit (sólo en Android/iOS)
export { DocumentScanner } from '@capacitor-mlkit/document-scanner';
export { TextRecognition } from '@capacitor-mlkit/text-recognition';
