export type EolStyle = '\n' | '\r\n';

export interface BufferState {
  readonly path: string;
  readonly content: string;
  readonly savedVersion: string;
  readonly eol: EolStyle;
  readonly language: string;
  readonly dirty: boolean;
  readonly conflict: boolean;
}

export function detectEol(text: string): EolStyle {
  return text.includes('\r\n') ? '\r\n' : '\n';
}

export function applyEol(params: {
  readonly text: string;
  readonly eol: EolStyle;
}): string {
  const normalized = params.text.replaceAll('\r\n', '\n');
  return params.eol === '\r\n'
    ? normalized.replaceAll('\n', '\r\n')
    : normalized;
}

export function isBinaryBytes(bytes: Uint8Array): boolean {
  const sampleLength = Math.min(bytes.length, 8192);
  if (sampleLength === 0) {
    return false;
  }
  let suspicious = 0;
  for (let i = 0; i < sampleLength; i += 1) {
    const byte = bytes[i] ?? 0;
    if (byte === 0) {
      return true;
    }
    const isControl = byte < 32 && byte !== 9 && byte !== 10 && byte !== 13;
    if (isControl) {
      suspicious += 1;
    }
  }
  return suspicious / sampleLength > 0.3;
}

export function hasVersionConflict(params: {
  readonly expectedVersion: string;
  readonly actualVersion: string;
}): boolean {
  return params.expectedVersion !== params.actualVersion;
}

export function markBufferDirty(params: {
  readonly buffer: BufferState;
  readonly nextContent: string;
}): BufferState {
  return {
    ...params.buffer,
    content: params.nextContent,
    dirty: true,
  };
}

export function markBufferSaved(params: {
  readonly buffer: BufferState;
  readonly newVersion: string;
}): BufferState {
  return {
    ...params.buffer,
    savedVersion: params.newVersion,
    dirty: false,
    conflict: false,
  };
}
