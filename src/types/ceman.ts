export type SituacaoServidor = 'Ativo' | 'Férias' | 'Licença' | 'Afastado' | 'Suspenso';
export type RegimeEgresso = 'Aberto' | 'Semiaberto' | 'Fechado' | 'Monitorado';
export type CategoriaMaterial = 'controlado' | 'uso' | 'consumo';
export type CondicaoMaterial = 'Disponível' | 'Em Uso' | 'Danificado';
export type TipoMovimentacaoEstoque =
  | 'entrada_compra'
  | 'entrada_oficio'
  | 'saida_emprestimo'
  | 'saida_permanente'
  | 'mudanca_condicao';
export type StatusMissao = 'Solicitada' | 'Em Andamento' | 'Finalizada';
export type StatusIntersticio = 'Aberto' | 'Em Execução' | 'Encerrado';
export type StatusInscricao = 'Inscrito' | 'Confirmado' | 'Reserva' | 'Cancelado';
export type TipoPessoaOperacional = 'servidor' | 'terceirizado';

export const SITUACOES_SERVIDOR: SituacaoServidor[] = [
  'Ativo',
  'Férias',
  'Licença',
  'Afastado',
  'Suspenso',
];

export const REGIMES_EGRESSO: RegimeEgresso[] = [
  'Aberto',
  'Semiaberto',
  'Fechado',
  'Monitorado',
];

export const CATEGORIAS_MATERIAL: { value: CategoriaMaterial; label: string }[] = [
  { value: 'controlado', label: 'Material Controlado' },
  { value: 'uso', label: 'Material de Uso' },
  { value: 'consumo', label: 'Material de Consumo' },
];

export const CONDICOES_MATERIAL: CondicaoMaterial[] = [
  'Disponível',
  'Em Uso',
  'Danificado',
];

export const TIPOS_MOVIMENTACAO: {
  value: TipoMovimentacaoEstoque;
  label: string;
  grupo: 'entrada' | 'saida' | 'condicao';
}[] = [
  { value: 'entrada_compra', label: 'Entrada — Compra', grupo: 'entrada' },
  { value: 'entrada_oficio', label: 'Entrada — Abastecimento via Ofício Superior', grupo: 'entrada' },
  { value: 'saida_emprestimo', label: 'Saída — Empréstimo', grupo: 'saida' },
  { value: 'saida_permanente', label: 'Saída — Saída Permanente (Baixa)', grupo: 'saida' },
  { value: 'mudanca_condicao', label: 'Mudança de Condição (Danificado / Reparo / Retorno)', grupo: 'condicao' },
];

export const STATUS_MISSAO: StatusMissao[] = ['Solicitada', 'Em Andamento', 'Finalizada'];
export const STATUS_INTERSTICIO: StatusIntersticio[] = ['Aberto', 'Em Execução', 'Encerrado'];
export const STATUS_INSCRICAO: StatusInscricao[] = ['Inscrito', 'Confirmado', 'Reserva', 'Cancelado'];

export const FIELD_LIMITS = {
  idPattern: /^[a-zA-Z0-9_\-]+$/,
  maxId: 128,
  nome: 140,
  nomeCurto: 80,
  matricula: 30,
  qra: 50,
  telefone: 30,
  cpf: 20,
  rg: 30,
  funcao: 100,
  obs: 600,
  obsMissao: 800,
  descricaoMissao: 1000,
  descricaoServico: 2500,
  motivo: 500,
  tombo: 40,
  fotoData: 120000,
  fotoRelatorioData: 115000,
  maxFotosRelatorio: 6,
  maxCursos: 10,
} as const;

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: 'admin' | 'operador';
  ativo: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Equipe {
  id: string;
  nome: string;
  sigla?: string;
  descricao?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Unidade {
  id: string;
  nome: string;
  sigla?: string;
  municipio?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Profissao {
  id: string;
  nome: string;
  area?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Curso {
  id: string;
  nome: string;
  cargaHoraria: number;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamColorToken {
  id: string;
  label: string;
  hex: string;
  bg: string;
  border: string;
  text: string;
  dot: string;
}

export const TEAM_PALETTE: TeamColorToken[] = [
  {
    id: 'cobalt',
    label: 'Azul Operacional',
    hex: '#1D4ED8',
    bg: 'bg-blue-50',
    border: 'border-blue-300',
    text: 'text-blue-900',
    dot: 'bg-blue-600',
  },
  {
    id: 'emerald',
    label: 'Verde Esmeralda',
    hex: '#047857',
    bg: 'bg-emerald-50',
    border: 'border-emerald-300',
    text: 'text-emerald-900',
    dot: 'bg-emerald-600',
  },
  {
    id: 'amber',
    label: 'Âmbar / Ouro',
    hex: '#B45309',
    bg: 'bg-amber-50',
    border: 'border-amber-300',
    text: 'text-amber-900',
    dot: 'bg-amber-600',
  },
  {
    id: 'violet',
    label: 'Violeta Técnico',
    hex: '#6D28D9',
    bg: 'bg-violet-50',
    border: 'border-violet-300',
    text: 'text-violet-900',
    dot: 'bg-violet-600',
  },
  {
    id: 'rose',
    label: 'Carmim / Alerta',
    hex: '#BE123C',
    bg: 'bg-rose-50',
    border: 'border-rose-300',
    text: 'text-rose-900',
    dot: 'bg-rose-600',
  },
  {
    id: 'teal',
    label: 'Petróleo / Ciano',
    hex: '#0F766E',
    bg: 'bg-teal-50',
    border: 'border-teal-300',
    text: 'text-teal-900',
    dot: 'bg-teal-600',
  },
  {
    id: 'orange',
    label: 'Laranja Obra',
    hex: '#C2410C',
    bg: 'bg-orange-50',
    border: 'border-orange-300',
    text: 'text-orange-900',
    dot: 'bg-orange-600',
  },
  {
    id: 'slate',
    label: 'Ardósia Neutro',
    hex: '#334155',
    bg: 'bg-slate-100',
    border: 'border-slate-300',
    text: 'text-slate-900',
    dot: 'bg-slate-600',
  },
];

export interface EquipeTrabalho {
  id: string;
  nome: string;
  frente?: string;
  encarregadoPadrao?: string;
  cor?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ValidacaoCampo {
  id: string;
  tipo: TipoPessoaOperacional;
  pessoaId: string;
  nomeExibicao: string;
  identificacao: string;
  equipeId?: string;
  equipeNome?: string;
  ativo: boolean;
  createdBy: string;
  updatedAt?: unknown;
}

export interface EgressoCampo {
  id: string;
  egressoId: string;
  nome: string;
  regime: RegimeEgresso;
  equipeTrabalhoId?: string;
  cpfMascarado?: string;
  cpfHash?: string;
  campoVisivel: boolean;
  createdBy: string;
  updatedAt?: unknown;
}

export interface Servidor {
  id: string;
  matricula: string;
  nome: string;
  qra: string;
  equipeId: string;
  telefone?: string;
  unidadeId: string;
  penalizacaoBonificacao?: string;
  situacao: SituacaoServidor;
  dataInicioSituacao?: string;
  dataFimSituacao?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Terceirizado {
  id: string;
  cpf: string;
  nome: string;
  profissaoId?: string;
  funcao: string;
  obs?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Egresso {
  id: string;
  cpf: string;
  rg: string;
  nome: string;
  fotoPasta?: string;
  fotoData?: string;
  regime: RegimeEgresso;
  profissaoId?: string;
  cursoIds: string[];
  equipeTrabalhoId?: string;
  obs?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Material {
  id: string;
  categoria: CategoriaMaterial;
  tombo?: string;
  nomeAbreviado: string;
  descricao?: string;
  estoqueTotal: number;
  qtdEmUso: number;
  qtdDanificados: number;
  condicao: CondicaoMaterial;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MovimentacaoEstoque {
  id: string;
  materialId: string;
  materialNome: string;
  categoria: CategoriaMaterial;
  tipoMovimentacao: TipoMovimentacaoEstoque;
  quantidade: number;
  condicaoAnterior: CondicaoMaterial;
  condicaoNova: CondicaoMaterial;
  motivo: string;
  missaoId?: string;
  responsavelNome: string;
  dataMovimentacao: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface MaterialPrevistoMissao {
  materialId: string;
  tombo?: string;
  nomeAbreviado: string;
  quantidadePrevista: number;
}

export interface Missao {
  id: string;
  titulo: string;
  local?: string;
  dataInicioPrevisto?: string;
  prazoPrevisto?: string;
  equipeTrabalhoId?: string;
  encarregadoTipo?: TipoPessoaOperacional;
  encarregadoId?: string;
  encarregadoNome?: string;
  materiaisPrevistos?: MaterialPrevistoMissao[];
  descricao?: string;
  status: StatusMissao;
  solicitante: string;
  dataPedido: string;
  responsavelPedido: string;
  contatoResponsavel?: string;
  suite?: string;
  inicioExecucao?: string;
  fimExecucao?: string;
  obs?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EscalaEquipeItem {
  id: string;
  nome: string;
}

export interface Intersticio {
  id: string;
  nome: string;
  dataInicio: string;
  dataFim: string;
  horasDisponibilizadas: number;
  horasUsadas: number;
  vagasTotais?: number;
  status: StatusIntersticio;
  escalaDataBase?: string;
  escalaEquipes?: EscalaEquipeItem[];
  obs?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VagaAbono {
  id: string;
  intersticioId: string;
  missaoId?: string;
  atividade: string;
  local?: string;
  dataTurno: string;
  equipeDiaId?: string;
  equipeDiaNome?: string;
  horaInicio?: string;
  horaFim?: string;
  horasPorVaga: number;
  quantidadeVagas: number;
  obs?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InscricaoAbono {
  id: string;
  intersticioId: string;
  vagaId?: string;
  servidorId: string;
  servidorNome: string;
  servidorQra: string;
  dataTurno: string;
  equipeDiaNome?: string;
  horasSolicitadas: number;
  disponibilidadeHoras?: number;
  atividadeMissao?: string;
  local?: string;
  status: StatusInscricao;
  obs?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FrequenciaTerceirizados {
  id: string;
  intersticioId?: string;
  missaoId?: string;
  equipeTrabalhoId?: string;
  data: string;
  totalPresentes: number;
  obsGeral?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FrequenciaTerceirizadoItem {
  id: string;
  terceirizadoId: string;
  terceirizadoNome: string;
  funcao: string;
  presente: boolean;
  avaliacao: number;
  obs?: string;
  createdBy: string;
}

export interface FrequenciaEgressos {
  id: string;
  intersticioId: string;
  missaoId?: string;
  equipeTrabalhoId?: string;
  data: string;
  totalPresentes: number;
  obsGeral?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FrequenciaEgressoItem {
  id: string;
  egressoId: string;
  egressoNome: string;
  presente: boolean;
  avaliacao: number;
  obs?: string;
  createdBy: string;
}

export interface ConferenciaMaterialItem {
  id: string;
  materialId: string;
  tombo?: string;
  nomeAbreviado: string;
  quantidadePrevista?: number;
  quantidade: number;
  condicao: CondicaoMaterial;
  conferido: boolean;
  justificativaDivergencia?: string;
  obs?: string;
  createdBy: string;
}

export type StatusRelatorioMissao = 'Rascunho' | 'Finalizado';
export type MomentoFotoMissao = 'Antes' | 'Durante' | 'Depois' | 'Geral';

export interface RelatorioMissao {
  id: string;
  missaoId: string;
  missaoTitulo: string;
  localDemanda: string;
  data: string;
  horaInicio: string;
  encarregadoTipo: TipoPessoaOperacional;
  encarregadoId: string;
  encarregadoNome: string;
  descricaoServico: string;
  status?: StatusRelatorioMissao;
  qtdComponentes: number;
  qtdEgressos: number;
  qtdMateriais: number;
  qtdFotos?: number;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RelatorioComponente {
  id: string;
  tipo: TipoPessoaOperacional;
  pessoaId: string;
  nome: string;
  identificacao?: string;
  createdBy: string;
}

export interface RelatorioFoto {
  id: string;
  imagemData: string;
  legenda?: string;
  momento?: MomentoFotoMissao;
  registradoEm?: string;
  createdBy: string;
}

export type AppSection =
  | 'dashboard'
  | 'intersticios'
  | 'calendario'
  | 'frequencia-terceirizados'
  | 'frequencia-egressos'
  | 'abonos'
  | 'missoes'
  | 'almoxarifado'
  | 'servidores'
  | 'terceirizados'
  | 'egressos'
  | 'auxiliares'
  | 'relatorios'
  | 'acesso';
