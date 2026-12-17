import { Material, TEAM_PALETTE, TeamColorToken, TipoPessoaOperacional } from '../types/ceman';

export function generateId(prefix = 'id'): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'id';
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${cleanPrefix}_${ts}_${rand}`;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function nowTimeHHMM(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

const WEEKDAYS_SHORT_BR = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function formatDateBR(dateStr?: string): string {
  if (!dateStr) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
  }
  return dateStr;
}

export function getWeekdayShortBR(dateStr?: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(y, m - 1, d);
  return WEEKDAYS_SHORT_BR[dt.getDay()] || '';
}

export function formatShortTeamName(name?: string): string {
  const cleaned = (name || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const stripped = cleaned.replace(/^equipe\s+/i, '').trim();
  return stripped || cleaned;
}

export function normalizeTeamCompareKey(name?: string): string {
  return formatShortTeamName(name)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ph/g, 'f')
    .replace(/[^a-z0-9]/g, '');
}

export function isSameEquipe(
  equipeAId?: string,
  equipeANome?: string,
  equipeBId?: string,
  equipeBNome?: string
): boolean {
  if (equipeAId && equipeBId && equipeAId === equipeBId) return true;
  const keyA = normalizeTeamCompareKey(equipeANome);
  const keyB = normalizeTeamCompareKey(equipeBNome);
  return Boolean(keyA && keyB && keyA === keyB);
}

export function resolveEquipeDoDia(params: {
  dataTurno?: string;
  vagaEquipeId?: string;
  vagaEquipeNome?: string;
  escalaDataBase?: string;
  escalaEquipes?: Array<{ id: string; nome: string }>;
}): { equipeId?: string; equipeNome?: string } {
  const { dataTurno, vagaEquipeId, vagaEquipeNome, escalaDataBase, escalaEquipes } = params;
  if (vagaEquipeNome && vagaEquipeNome.trim()) {
    return {
      equipeId: vagaEquipeId || undefined,
      equipeNome: formatShortTeamName(vagaEquipeNome),
    };
  }
  if (
    !dataTurno ||
    !/^\d{4}-\d{2}-\d{2}$/.test(dataTurno) ||
    !escalaDataBase ||
    !/^\d{4}-\d{2}-\d{2}$/.test(escalaDataBase) ||
    !escalaEquipes ||
    escalaEquipes.length === 0
  ) {
    return { equipeId: vagaEquipeId || undefined, equipeNome: undefined };
  }

  const [ty, tm, td] = dataTurno.split('-').map(Number);
  const [by, bm, bd] = escalaDataBase.split('-').map(Number);
  const targetUtc = Date.UTC(ty, tm - 1, td);
  const baseUtc = Date.UTC(by, bm - 1, bd);
  const diffDays = Math.round((targetUtc - baseUtc) / 86400000);
  const len = escalaEquipes.length;
  const idx = ((diffDays % len) + len) % len;
  const chosen = escalaEquipes[idx];
  return chosen
    ? { equipeId: chosen.id, equipeNome: formatShortTeamName(chosen.nome) }
    : {};
}

export function formatDataTurnoCompleta(dateStr?: string, equipeNome?: string): string {
  const br = formatDateBR(dateStr);
  if (br === '—') return '—';
  const weekday = getWeekdayShortBR(dateStr);
  const teamShort = formatShortTeamName(equipeNome);
  const parts = [br];
  if (weekday) parts.push(weekday);
  if (teamShort) parts.push(teamShort);
  return parts.join(' - ');
}

export function clampString(value: string | undefined, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

const LOWERCASE_PARTICLES = new Set([
  'da',
  'de',
  'do',
  'das',
  'dos',
  'e',
  'em',
  'na',
  'no',
  'nas',
  'nos',
  'para',
  'por',
  'com',
]);

export function normalizeTitleCase(value: string): string {
  const cleaned = value.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((word, index) => {
      if (!word) return '';
      const lower = word.toLowerCase();
      if (index > 0 && LOWERCASE_PARTICLES.has(lower)) {
        return lower;
      }
      // Handle hyphenated names like "João-Pedro"
      return lower
        .split('-')
        .map((part) => {
          if (!part) return '';
          return part.charAt(0).toUpperCase() + part.slice(1);
        })
        .join('-');
    })
    .join(' ');
}

export function normalizeMatriculaCode(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

export function normalizeCpfDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function maskCpf(raw: string): string {
  const digits = normalizeCpfDigits(raw);
  if (digits.length !== 11) return '';
  return `${digits.slice(0, 3)}.***.***-${digits.slice(9, 11)}`;
}

export async function hashCpfDigits(raw: string): Promise<string> {
  const digits = normalizeCpfDigits(raw);
  if (digits.length !== 11) return '';
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(`ceman_cpf_v1:${digits}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return '';
}

export function buildValidacaoDocId(tipo: TipoPessoaOperacional, codigo: string): string {
  if (tipo === 'servidor') {
    const clean = normalizeMatriculaCode(codigo);
    return clean ? `srv_${clean}` : '';
  }
  const digits = normalizeCpfDigits(codigo);
  return digits ? `terc_${digits}` : '';
}

export function buildFieldReportLink(missaoId?: string): string {
  if (typeof window === 'undefined') return '/?modo=relatorio-campo';
  const url = new URL(window.location.origin + '/');
  url.searchParams.set('modo', 'relatorio-campo');
  if (missaoId) {
    url.searchParams.set('missao', missaoId);
  }
  return url.toString();
}

export function buildInscricaoAbonoLink(intersticioId?: string): string {
  if (typeof window === 'undefined') return '/?modo=inscricao-abono';
  const url = new URL(window.location.origin + '/');
  url.searchParams.set('modo', 'inscricao-abono');
  if (intersticioId) {
    url.searchParams.set('intersticio', intersticioId);
  }
  return url.toString();
}

export function getTeamColorToken(corId?: string, indexFallback = 0): TeamColorToken {
  if (corId) {
    const found = TEAM_PALETTE.find((t) => t.id === corId);
    if (found) return found;
  }
  return TEAM_PALETTE[Math.abs(indexFallback) % TEAM_PALETTE.length];
}

export function generateNextTombo(materiais: Material[]): string {
  let maxNum = 0;
  for (const item of materiais) {
    if (item.tombo) {
      const match = item.tombo.toLowerCase().match(/ceman(\d+)/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!Number.isNaN(num) && num > maxNum) {
          maxNum = num;
        }
      }
    }
  }
  return `ceman${String(maxNum + 1).padStart(4, '0')}`;
}

export function getDisponiveis(material: Pick<Material, 'estoqueTotal' | 'qtdEmUso' | 'qtdDanificados'>): number {
  return Math.max(0, material.estoqueTotal - material.qtdEmUso - material.qtdDanificados);
}

export function buildFotoPasta(cpf: string, nome: string): string {
  const cleanCpf = cpf.replace(/\D/g, '') || 'sem_cpf';
  const slug = nome
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return `egressos_fotos/${cleanCpf}_${slug || 'egresso'}.jpg`;
}

export function buildCampoDraftDocId(missaoId: string, encarregadoId: string): string {
  const m = (missaoId || 'geral').replace(/[^a-zA-Z0-9_-]/g, '');
  const e = (encarregadoId || 'enc').replace(/[^a-zA-Z0-9_-]/g, '');
  return `rasc_${m}_${e}`.slice(0, 128);
}

export async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo selecionado não é uma imagem válida.'));
      img.onload = () => {
        const maxSide = 320;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Contexto gráfico indisponível.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        if (dataUrl.length > 115000) {
          resolve(canvas.toDataURL('image/jpeg', 0.5));
        } else {
          resolve(dataUrl);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function compressReportPhotoToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo de foto.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('O arquivo selecionado não é uma imagem válida.'));
      img.onload = () => {
        const tryEncode = (maxSide: number, quality: number): string => {
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            throw new Error('Contexto gráfico indisponível.');
          }
          ctx.drawImage(img, 0, 0, w, h);
          return canvas.toDataURL('image/jpeg', quality);
        };

        try {
          let result = tryEncode(820, 0.68);
          if (result.length > 105000) {
            result = tryEncode(720, 0.55);
          }
          if (result.length > 105000) {
            result = tryEncode(600, 0.44);
          }
          resolve(result);
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Erro ao comprimir foto.'));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };
  const csvContent = [headers.map(escapeCell).join(';'), ...rows.map((r) => r.map(escapeCell).join(';'))].join('\n');
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
