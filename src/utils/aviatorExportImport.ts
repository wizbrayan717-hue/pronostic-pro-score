import type { ObservationRecord } from '../types/aviator';
import { classifyMultiplier, formatTimeHM, parseMultiplierInput } from './aviatorStatistics';

function escapeCsvCell(value: string): string {
  if (/[",\n\r;]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function getDateStamp(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportObservationsToJSON(observations: ObservationRecord[]): void {
  const payload = {
    app: 'AVIATOR PREDUTION',
    exportedAt: new Date().toISOString(),
    count: observations.length,
    observations: observations.map((obs) => ({
      timeHM: obs.timeHM,
      multiplier: obs.multiplier,
      category: classifyMultiplier(obs.multiplier),
      source: obs.source,
      createdAt: new Date(obs.createdAt).toISOString(),
    })),
  };
  const json = JSON.stringify(payload, null, 2);
  triggerFileDownload(
    json,
    `aviator-observations-${getDateStamp()}.json`,
    'application/json;charset=utf-8'
  );
}

export function exportObservationsToCSV(observations: ObservationRecord[]): void {
  const header = ['heure', 'cote', 'categorie', 'source', 'date_iso'].join(',');
  const rows = observations.map((obs) => {
    const cells = [
      obs.timeHM,
      obs.multiplier.toFixed(2),
      classifyMultiplier(obs.multiplier),
      obs.source,
      new Date(obs.createdAt).toISOString(),
    ];
    return cells.map(escapeCsvCell).join(',');
  });
  const csv = '\uFEFF' + [header, ...rows].join('\r\n');
  triggerFileDownload(
    csv,
    `aviator-observations-${getDateStamp()}.csv`,
    'text/csv;charset=utf-8'
  );
}

export interface ImportedObservationInput {
  timeHM: string;
  multiplier: number;
  createdAt?: number;
  source?: 'calcul' | 'manuel' | 'import';
}

function normalizeTime(raw: unknown, fallbackHM: string): string | null {
  if (typeof raw !== 'string') return fallbackHM;
  const trimmed = raw.trim();
  if (!trimmed) return fallbackHM;
  const match = /^(\d{1,2}):(\d{1,2})$/.exec(trimmed);
  if (!match) return null;
  return formatTimeHM(match[1], match[2]);
}

function normalizeMultiplier(raw: unknown): number | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 1.0 || raw > 100000) return null;
    return Math.round(raw * 100) / 100;
  }
  if (typeof raw === 'string') {
    return parseMultiplierInput(raw.replace(/x$/i, ''));
  }
  return null;
}

function normalizeSource(raw: unknown): 'calcul' | 'manuel' | 'import' {
  if (raw === 'calcul' || raw === 'manuel' || raw === 'import') return raw;
  return 'import';
}

function normalizeTimestamp(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Date.parse(raw.trim());
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}

function splitCsvLine(line: string, delimiter: ',' | ';'): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseImportedFileContent(
  content: string,
  filename: string
): { records: ImportedObservationInput[]; format: 'JSON' | 'CSV'; error?: string } {
  const cleaned = content.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return {
      records: [],
      format: filename.toLowerCase().endsWith('.json') ? 'JSON' : 'CSV',
      error: 'Le fichier sélectionné est vide.',
    };
  }

  const now = new Date();
  const fallbackHM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const looksLikeJson =
    filename.toLowerCase().endsWith('.json') ||
    cleaned.startsWith('{') ||
    cleaned.startsWith('[');

  if (looksLikeJson) {
    try {
      const parsed = JSON.parse(cleaned) as unknown;
      const list: unknown[] = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { observations?: unknown[] }).observations)
          ? (parsed as { observations: unknown[] }).observations
          : [];

      const records: ImportedObservationInput[] = [];
      for (const item of list) {
        if (typeof item === 'number' || typeof item === 'string') {
          const m = normalizeMultiplier(item);
          if (m !== null) {
            records.push({ timeHM: fallbackHM, multiplier: m, source: 'import' });
          }
          continue;
        }
        if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          const m = normalizeMultiplier(obj.multiplier ?? obj.cote ?? obj.value ?? obj.x);
          if (m === null) continue;
          const timeHM = normalizeTime(obj.timeHM ?? obj.heure ?? obj.time, fallbackHM) ?? fallbackHM;
          records.push({
            timeHM,
            multiplier: m,
            source: normalizeSource(obj.source),
            createdAt: normalizeTimestamp(obj.createdAt ?? obj.date_iso),
          });
        }
      }

      if (records.length === 0) {
        return {
          records: [],
          format: 'JSON',
          error: 'Aucune observation valide trouvée dans le fichier JSON.',
        };
      }
      return { records, format: 'JSON' };
    } catch {
      return {
        records: [],
        format: 'JSON',
        error: 'Fichier JSON invalide ou corrompu.',
      };
    }
  }

  // CSV parsing
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { records: [], format: 'CSV', error: 'Le fichier CSV ne contient aucune ligne.' };
  }

  const delimiter: ',' | ';' = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  const firstCells = splitCsvLine(lines[0], delimiter).map((c) => c.toLowerCase());
  const hasHeader =
    firstCells.some((c) => c.includes('cote') || c.includes('multiplier') || c.includes('heure') || c.includes('time'));

  const startIndex = hasHeader ? 1 : 0;
  const heureIdx = hasHeader
    ? firstCells.findIndex((c) => c.includes('heure') || c.includes('time'))
    : 0;
  const coteIdx = hasHeader
    ? firstCells.findIndex((c) => c.includes('cote') || c.includes('multiplier') || c.includes('valeur'))
    : firstCells.length >= 2
      ? 1
      : 0;
  const sourceIdx = hasHeader ? firstCells.findIndex((c) => c.includes('source')) : -1;
  const dateIdx = hasHeader ? firstCells.findIndex((c) => c.includes('date')) : -1;

  const records: ImportedObservationInput[] = [];

  for (let i = startIndex; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i], delimiter);
    if (cells.length === 0) continue;

    // Support 1-column CSV containing only multipliers
    const rawMultiplier =
      cells.length === 1
        ? cells[0]
        : coteIdx >= 0 && coteIdx < cells.length
          ? cells[coteIdx]
          : cells[1] ?? cells[0];
    const m = normalizeMultiplier(rawMultiplier);
    if (m === null) continue;

    const rawTime =
      cells.length === 1
        ? fallbackHM
        : heureIdx >= 0 && heureIdx < cells.length
          ? cells[heureIdx]
          : cells[0];
    const timeHM = normalizeTime(rawTime, fallbackHM) ?? fallbackHM;

    records.push({
      timeHM,
      multiplier: m,
      source: sourceIdx >= 0 ? normalizeSource(cells[sourceIdx]) : 'import',
      createdAt: dateIdx >= 0 ? normalizeTimestamp(cells[dateIdx]) : undefined,
    });
  }

  if (records.length === 0) {
    return {
      records: [],
      format: 'CSV',
      error: 'Aucune cote valide trouvée dans le fichier CSV.',
    };
  }

  return { records, format: 'CSV' };
}
