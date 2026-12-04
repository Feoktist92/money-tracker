import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Где лежит файл: кэш система чистит сама, документы приложения живут, пока приложение установлено. */
export type StorageArea = 'cache' | 'document';

const root = (area: StorageArea) => (area === 'cache' ? Paths.cache : Paths.document);

const fileIn = (area: StorageArea, folder: string, name: string) => new File(root(area), folder, name);

/** Записывает текст в файл (папки создаются, существующий файл заменяется) и возвращает его URI. */
export function writeTextFile(area: StorageArea, folder: string, name: string, content: string): string {
  const file = fileIn(area, folder, name);
  file.create({ overwrite: true, intermediates: true });
  file.write(content);
  return file.uri;
}

export function fileUri(area: StorageArea, folder: string, name: string): string {
  return fileIn(area, folder, name).uri;
}

export function fileExists(area: StorageArea, folder: string, name: string): boolean {
  return fileIn(area, folder, name).exists;
}

/** Файл, выбранный пользователем в системном окне. Содержимое читается по запросу. */
export interface PickedFile {
  name: string;
  readText(): Promise<string>;
  readBytes(): Promise<Uint8Array>;
}

/** Системное окно выбора файла. Любые типы: файлы из мессенджеров часто приходят с общим типом `octet-stream`. null — отмена. */
export async function pickFile(): Promise<PickedFile | null> {
  const picked = await File.pickFileAsync({ mimeTypes: '*/*' });
  if (picked.canceled) return null;
  const file = picked.result;
  return { name: file.name, readText: () => file.text(), readBytes: () => file.bytes() };
}

/** Окно «Поделиться» для файла. false — на устройстве нечем делиться. */
export async function shareFile(uri: string, mimeType: string, dialogTitle: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(uri, { mimeType, dialogTitle });
  return true;
}
