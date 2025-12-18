
export interface Box {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ProcessingConfig {
  intensity: number; // 0-100
  smoothness: number; // 0-100
  smartMode: boolean;
}

export interface ImageItem {
  id: string;
  originalBase64: string;
  resultBase64: string | null;
  boxes: Box[];
  status: 'IDLE' | 'PROCESSING' | 'COMPLETED' | 'ERROR';
  mimeType: string;
  width: number;
  height: number;
}

export type AppStatus = 'IDLE' | 'EDITING' | 'BATCH_PROCESSING' | 'ERROR';
