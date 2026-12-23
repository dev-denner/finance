export type CategoryClassification =
  | 'expense'
  | 'income'
  | 'transfer'
  | 'card_settlement'
  | 'mixed';

export type AccountType = 'checking' | 'savings' | 'credit_card' | 'benefit_card' | 'cash' | 'unclassified';

export interface AccountInput {
  accountType?: AccountType;
  institution?: string | null;
  holder?: string | null;
  lastDigits?: string | null;
  closingDay?: number | null;
  dueDay?: number | null;
}

export interface Lookup {
  id: number;
  name: string;
  normalizedName: string;
  color: string | null;
  classification: CategoryClassification | null;
  balanceType?: 'credit' | 'debit' | 'wallet' | 'unclassified';
  balanceCents?: number;
  accountType?: AccountType;
  institution?: string | null;
  holder?: string | null;
  lastDigits?: string | null;
  closingDay?: number | null;
  dueDay?: number | null;
  usageCount: number;
  createdAt: string;
}

export interface PaymentBalanceHistory {
  account: { id: number; name: string; balanceType: 'credit' | 'debit' | 'wallet' | 'unclassified' };
  balance: { balanceType: string; balanceCents: number; minimumBalanceCents: number; minimumBalanceDate: string | null };
  events: Array<{ id: number; effectiveDate: string; amountCents: number; reason: string; description: string; kind: string; reversedAt: string | null }>;
}

export interface PurchaseItem {
  id?: number;
  categoryId?: number | null;
  categoryName?: string | null;
  categoryColor?: string | null;
  position?: number;
  description: string;
  quantity: string;
  unit: string;
  unitPriceCents: number;
  discountCents: number | null;
  totalCents: number;
  /** Código do produto no emitente (cProd), quando a nota informa. */
  code?: string | null;
  /** GTIN/EAN do produto, quando a nota informa. */
  ean?: string | null;
}

/** Forma de pagamento declarada na nota. */
export interface PurchasePayment {
  method: string;
  amountCents: number;
}

export interface Purchase {
  id?: number;
  accessKey?: string;
  supplierName: string;
  supplierCnpj: string;
  invoiceNumber: string;
  series: string;
  issuedAt: string;
  totalCents: number;
  invoiceDiscountCents: number;
  paymentMethod: string | null;
  importedAt?: string;
  categoryId?: number | null;
  categoryName?: string | null;
  categoryColor?: string | null;
  itemCount?: number;
  reconciledAt?: string | null;
  items?: PurchaseItem[];
  payments?: PurchasePayment[];
}


export interface PurchaseReconciliationCandidate {
  transactionId: number;
  purchaseDate: string;
  dueDate: string;
  description: string;
  amountCents: number;
  paymentMethodName: string;
  paymentMethodId?: number;
  balanceType?: 'credit' | 'debit' | 'wallet' | 'unclassified';
  balanceShortfallCents?: number;
  balanceShortfallDate?: string | null;
  categoryId: number;
  categoryName: string;
  categoryColor: string | null;
  dayDistance: number;
}

export interface PurchaseReconciliationCandidates {
  toleranceDays: number;
  linkedMovement: Omit<PurchaseReconciliationCandidate, 'dayDistance'> | null;
  candidates: PurchaseReconciliationCandidate[];
  settlements: Array<{ id: number; transactionId: number | null; paymentMethodId: number; paymentMethodName: string; amountCents: number; settlementType: 'movement' | 'wallet'; effectiveDate: string }>;
  wallets: Array<{ id: number; name: string; balanceType: 'wallet'; balanceCents: number; minimumBalanceCents: number; minimumBalanceDate: string | null }>;
  totalCents: number;
  settledCents: number;
  linkedTransactionIds: number[];
}

export interface PurchaseReconciliationInput {
  transactionIds: number[];
  walletPayments: Array<{ paymentMethodId: number; amountCents: number; adjustment?: { amountCents: number; effectiveDate: string; reason: 'opening_balance' | 'cashback' | 'bonus' | 'other'; description: string } }>;
  balanceAdjustments?: Array<{ paymentMethodId: number; amountCents: number; effectiveDate: string; reason: 'opening_balance' | 'cashback' | 'bonus' | 'other'; description: string }>;
  categoryId: number | null;
}

export type NfceBatchRowStatus =
  | 'valid'
  | 'invalid'
  | 'blank'
  | 'duplicate-file'
  | 'already-imported'
  | 'error'
  | 'not-queried';

export interface NfceBatchLimits {
  fileBytes: number;
  lines: number;
  queries: number;
  lineChars: number;
}

export interface NfceBatchColumnInfo {
  index: number;
  label: string;
  validCount: number;
  totalCount: number;
}

export interface NfceBatchInspection {
  headers: string[] | null;
  columns: NfceBatchColumnInfo[];
  suggestedColumn: number | null;
  dataLines: number;
  blankLines: number;
  tooLongLines: number;
  limits: NfceBatchLimits;
}

export interface NfceBatchRow {
  line: number;
  state: 'RJ' | 'SP' | 'TO' | null;
  status: NfceBatchRowStatus;
  message: string | null;
  supplierName: string | null;
  supplierCnpj: string | null;
  invoiceNumber: string | null;
  series: string | null;
  issuedAt: string | null;
  totalCents: number | null;
  invoiceDiscountCents: number | null;
  itemCount: number | null;
}

export interface NfceBatchSummary {
  total: number;
  valid: number;
  invalid: number;
  blank: number;
  duplicateFile: number;
  alreadyImported: number;
  error: number;
  notQueried: number;
}

export interface NfceBatchPreview {
  inspection: NfceBatchInspection;
  rows: NfceBatchRow[];
  summary: NfceBatchSummary;
}

export type NfceBatchImportStatus = 'imported' | 'duplicate' | 'error' | 'not-queried';

export interface NfceBatchImportRow {
  line: number;
  status: NfceBatchImportStatus;
  message: string | null;
  purchaseId: number | null;
}

export interface NfceBatchImportSummary {
  total: number;
  imported: number;
  duplicate: number;
  error: number;
  notQueried: number;
}

export interface NfceBatchImportResult {
  rows: NfceBatchImportRow[];
  summary: NfceBatchImportSummary;
}

export type CopiedNfceRowStatus = 'ready' | 'invalid' | 'duplicate-file' | 'already-imported';

export interface CopiedNfcePreviewRow {
  block: number;
  state: string | null;
  status: CopiedNfceRowStatus;
  message: string | null;
  purchase: Omit<Purchase, 'accessKey'> | null;
  purchaseId: number | null;
}

export interface CopiedNfcePreview {
  rows: CopiedNfcePreviewRow[];
  summary: { total: number; ready: number; invalid: number; duplicateFile: number; alreadyImported: number };
}

export interface CopiedNfceImportResult {
  rows: { block: number; status: 'imported' | 'duplicate' | 'error'; message: string | null; purchaseId: number | null }[];
  summary: { total: number; imported: number; duplicate: number; error: number };
}

export interface Meta {
  categories: Lookup[];
  paymentMethods: Lookup[];
  years: number[];
  latestDueDate: string | null;
  latestPurchaseDate: string | null;
  transactionCount: number;
  /** Recursos opcionais ligados no servidor. */
  features: { nfcePortalQuery: boolean };
}

export interface TransferLeg {
  id: number;
  description: string;
  amountCents: number;
  dueDate: string;
  purchaseDate: string;
  paymentMethodId: number;
  paymentMethodName: string;
  categoryName: string;
  transfer: string | null;
}

export interface TransferLink {
  id: number;
  direction: 'out' | 'in';
  confidence: string;
  origin: string;
  counterpart: TransferLeg;
  sourceAccount: string;
  destinationAccount: string;
}

export type TransferStatus = 'confirmed' | 'unconfirmed' | null;

export interface TransferParty {
  key: string;
  source: 'file' | 'database';
  rowNumber: number | null;
  transactionId: number | null;
  dueDate: string;
  purchaseDate: string;
  description: string;
  amountCents: number;
  paymentMethod: string;
  transfer: string | null;
  category?: string;
  classification?: CategoryClassification | null;
}

export interface TransferCandidate {
  key: string;
  confidence: 'high' | 'possible';
  ambiguous: boolean;
  reasons: string[];
  dayDistance: number;
  outgoing: TransferParty;
  incoming: TransferParty;
}

export interface Transaction {
  id: number;
  purchaseDate: string;
  /** Origem da data de compra: arquivo, derivada do vencimento ou não registrada. */
  purchaseDateSource: 'file' | 'due_date_fallback' | null;
  dueDateSource: 'file' | 'estimated_from_installment' | 'derived_from_cash_purchase' | 'derived_from_purchase_fallback' | null;
  dueDate: string;
  description: string;
  amountCents: number;
  paymentMethodId: number;
  categoryId: number;
  installmentNumber: number | null;
  installmentTotal: number | null;
  installmentSource: 'column' | 'description' | 'manual' | null;
  installmentOriginal: string | null;
  transfer: string | null;
  importBatchId: number | null;
  createdAt: string;
  updatedAt: string;
  categoryName: string;
  paymentMethodName: string;
  transferStatus: TransferStatus;
  transferLink: TransferLink | null;
  /** Conta a pagar que este lançamento quita (Módulo 1), quando houver. */
  billPayment?: { billId: number; description: string; dueDate: string } | null;
  /** Data estimada da primeira parcela (derivada; nunca a data real da compra). */
  estimatedFirstInstallmentDate: string | null;
}

export interface TransactionSummary {
  count: number;
  netCents: number;
  expenseCents: number;
  incomeCents: number;
  resultNetCents: number;
  cashFlowCents: number;
  transferCents: number;
  cardSettlementCents: number;
}

export interface TransactionListResponse {
  rows: Transaction[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  summary: TransactionSummary;
}

export type DateField = 'due' | 'purchase';
export type TransactionKind = 'all' | 'expenses' | 'income' | 'transfers';

export interface TransactionFilters {
  year?: number;
  month?: number;
  dateField: DateField;
  categoryId?: number;
  paymentMethodId?: number;
  search?: string;
  kind: TransactionKind;
  sortBy:
    | 'dueDate'
    | 'purchaseDate'
    | 'amount'
    | 'description'
    | 'categoryName'
    | 'paymentMethodName'
    | 'createdAt';
  sortDir: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface TransactionInput {
  purchaseDate?: string;
  dueDate?: string;
  description?: string;
  amount?: string;
  amountCents?: number;
  paymentMethodId?: number;
  categoryId?: number;
  installmentNumber?: number | null;
  installmentTotal?: number | null;
  transfer?: string | null;
}

export interface ConsolidationRow {
  categoryId: number;
  categoryName: string;
  color: string | null;
  monthTotals: number[];
  monthCounts: number[];
  totalCents: number;
  averageCents: number;
  monthsWithData: number;
}

export interface ConsolidationResponse {
  year: number;
  dateField: DateField;
  kind: 'expenses' | 'income' | 'transfers';
  categories: ConsolidationRow[];
  totals: {
    monthTotals: number[];
    monthCounts: number[];
    totalCents: number;
    averageCents: number;
    monthsWithData: number;
  };
}

export interface AccountCashFlowRow {
  paymentMethodId: number;
  paymentMethodName: string;
  transactionCount: number;
  inCents: number;
  outCents: number;
  netCents: number;
  transferCents: number;
  cardSettlementCents: number;
}

export interface AccountCashFlowResult {
  year: number;
  dateField: DateField;
  rows: AccountCashFlowRow[];
  totals: {
    transactionCount: number;
    inCents: number;
    outCents: number;
    netCents: number;
    transferCents: number;
    cardSettlementCents: number;
  };
}

export type ImportField =
  | 'purchaseDate'
  | 'dueDate'
  | 'description'
  | 'amount'
  | 'paymentMethod'
  | 'installments'
  | 'category'
  | 'transfer';

export type ColumnMapping = Partial<Record<ImportField, number | null>>;

export interface PreviewValues {
  purchaseDate: string | null;
  /** Origem da data de compra: arquivo ou derivada do vencimento (fallback). */
  purchaseDateSource: 'file' | 'due_date_fallback' | null;
  dueDate: string | null;
  /** Origem da data de vencimento: arquivo ou derivada da data de compra. */
  dueDateSource: 'file' | 'estimated_from_installment' | 'derived_from_cash_purchase' | 'derived_from_purchase_fallback' | null;
  description: string;
  amountCents: number | null;
  paymentMethod: string | null;
  category: string;
  installmentNumber: number | null;
  installmentTotal: number | null;
  installmentSource: 'column' | 'description' | null;
  installmentOriginal: string | null;
  /** Data estimada da primeira parcela (calculada, nunca histórica). */
  estimatedFirstInstallmentDate: string | null;
  cashPurchase: boolean;
  transfer: string | null;
}

export interface FieldIssue {
  field: ImportField;
  message: string;
}

export interface RowSuggestion {
  field: ImportField;
  number: number;
  total: number;
  label: string;
}

export interface DuplicateCounterpart {
  source: 'file' | 'database';
  rowNumber: number | null;
  transactionId: number | null;
  purchaseDate: string;
  dueDate: string;
  description: string;
  amountCents: number;
  paymentMethod: string;
  category: string;
  installmentNumber: number | null;
  installmentTotal: number | null;
  importBatchId: number | null;
  importedAt: string | null;
}

export interface DuplicateInfo {
  kind: 'exact' | 'probable';
  source: 'file' | 'database';
  groupKey: string;
  counterpartRowNumber: number | null;
  counterpartTransactionId: number | null;
  counterpart: DuplicateCounterpart;
  reason: string;
}

export interface CategorySuggestionAlternative {
  categoryId: number;
  categoryName: string;
  score: number;
}

export interface CategorySuggestion {
  sourceCategory: string;
  sourceNormalized: string;
  targetCategoryId: number | null;
  targetCategoryName: string | null;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
  method: string;
  ambiguous: boolean;
  alternatives: CategorySuggestionAlternative[];
}

export interface CategorySuggestionGroup {
  sourceCategory: string;
  sourceNormalized: string;
  count: number;
  targetCategoryId: number | null;
  targetCategoryName: string | null;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
  method: string;
  ambiguous: boolean;
  alternatives: CategorySuggestionAlternative[];
}

/** Decisão enviada pelo cliente para resolver uma categoria de origem. */
export interface CategoryDecisionPayload {
  action: 'accept' | 'use' | 'create' | 'reject';
  sourceCategory?: string | null;
  targetCategoryId?: number | null;
  newCategoryName?: string | null;
  /** true somente para escolha explícita do usuário (aceite/uso). */
  confirmed?: boolean;
}

export type CategoryDecisionsPayload = Record<string, CategoryDecisionPayload>;

export interface PreviewRow {
  rowNumber: number;
  raw: Record<ImportField, string>;
  values: PreviewValues;
  errors: string[];
  issues: FieldIssue[];
  suggestions: RowSuggestion[];
  installmentNote: string | null;
  duplicate: DuplicateInfo | null;
  categorySuggestion: CategorySuggestion;
}

export type BillDecision = 'confirm' | 'reject' | 'pending';

export interface BillCandidateBill {
  id: number;
  description: string;
  amountCents: number;
  dueDate: string;
  categoryName: string;
  paidCents: number;
}

/** Saída do arquivo que parece pagar uma conta a pagar em aberto. */
export interface BillPaymentCandidate {
  /** `file:<linha>:bill:<id>` — chave das decisões. */
  key: string;
  confidence: 'high' | 'possible';
  ambiguous: boolean;
  reasons: string[];
  dayDistance: number;
  amountDiffCents: number;
  party: TransferParty;
  /** `paidCents`: parciais já pagos; a sugestão casa com o que falta. */
  bill: BillCandidateBill;
  /** Boleto agrupado: todas as contas que a linha paga juntas (2 a 4); vazio no par comum. */
  groupBills: BillCandidateBill[];
}

export interface ImportPreview {
  filename: string;
  sheetName: string;
  headers: string[];
  mapping: ColumnMapping;
  mappingErrors: string[];
  /** Avisos do reconhecimento automático (coluna genérica, semelhança, não usadas). */
  mappingWarnings: { level: 'info' | 'warning'; field: ImportField | null; message: string }[];
  /** Modelo de mapeamento aplicado automaticamente ao arquivo, quando houver. */
  appliedTemplate: { id: number; name: string } | null;
  /** Formato de banco reconhecido pelo arquivo (mapeamento fixo e descrições resumidas). */
  profile?: { id: string; label: string; accountKind: 'checking' | 'credit_card' } | null;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  rows: PreviewRow[];
  transferToleranceDays: number;
  transferCandidates: TransferCandidate[];
  /** Opcional só para compatibilidade com prévias antigas em testes; o servidor sempre envia. */
  billCandidates?: BillPaymentCandidate[];
  categorySuggestions: CategorySuggestionGroup[];
}

export interface ImportMappingTemplate {
  id: number;
  name: string;
  headers: string[];
  mapping: Partial<Record<ImportField, string | null>>;
  createdAt: string;
  updatedAt: string;
}

export interface ImportOverrides {
  [rowNumber: string]: Partial<Record<ImportField, string>>;
}

export type TransferDecision = 'confirm' | 'reject' | 'pending';

export interface ImportSummary {
  batchId: number;
  filename: string;
  totalRows: number;
  importedRows: number;
  rejectedRows: number;
  duplicateRows: number;
  skippedDuplicates: number;
  invalidRows: number;
  explicitRejections: number;
  createdCategories: string[];
  createdPaymentMethods: string[];
  duplicateRowsInPreview: number;
  transferCandidates: number;
  confirmedTransfers: number;
  pendingTransfers: number;
  rejectedTransfers: number;
  billCandidates?: number;
  linkedBillPayments?: number;
  pendingBillPayments?: number;
  rejectedBillPayments?: number;
  skippedBillPayments?: { rowNumber: number | null; billDescription: string; reason: string }[];
  ignoredRows: number;
  firstDueDate: string | null;
  lastDueDate: string | null;
  errors: { rowNumber: number; errors: string[] }[];
}

export interface ImportBatch {
  id: number;
  filename: string;
  importedAt: string;
  totalRows: number;
  importedRows: number;
  rejectedRows: number;
  /** Nome do modelo de mapeamento utilizado, quando houver. */
  templateName: string | null;
}

export type BillState = 'open' | 'paid' | 'skipped';

/** Derivado no servidor a partir do estado e das datas. */
export type BillDisplayStatus = 'overdue' | 'due_today' | 'scheduled' | 'upcoming' | 'paid' | 'skipped';

export interface BillAttachment {
  id: number;
  filename: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
}

export type BarcodeParseResult =
  | {
      valid: true;
      digits: string;
      kind: 'bank' | 'utility';
      amountCents: number | null;
      dueDate: string | null;
      formatted: string;
    }
  | { valid: false; error: string };

export interface BoletoReading {
  barcode: Omit<Extract<BarcodeParseResult, { valid: true }>, 'valid'> | null;
  beneficiary: string | null;
  suggestion: {
    description: string;
    categoryId: number | null;
    categoryName: string | null;
    source: 'same_company' | 'similar_bill' | 'boleto';
    basedOn: { id: number; description: string; dueDate: string } | null;
  } | null;
}

export type BarcodeFromPdfResult =
  | ({ found: true } & Omit<Extract<BarcodeParseResult, { valid: true }>, 'valid'>)
  | { found: false };

export interface BillPayment {
  id: number;
  /** null quando o pagamento foi registrado sem lançamento. */
  transactionId: number | null;
  amountCents: number;
  paidAt: string;
  origin: 'manual' | 'import_match' | 'migration';
  /** true quando o lançamento foi criado pelo próprio pagamento (desfazer apaga). */
  createdTransaction: boolean;
  paymentMethodName: string | null;
  transactionDescription: string | null;
  /** Contas pagas pelo mesmo lançamento (boleto agrupado); 1 no pagamento comum. */
  groupSize: number;
}

export interface Bill {
  id: number;
  templateId: number | null;
  /** Posição na recorrência ("3 de 6"); nulo para conta avulsa. */
  sequence: number | null;
  description: string;
  amountCents: number;
  dueDate: string;
  state: BillState;
  displayStatus: BillDisplayStatus;
  scheduledFor: string | null;
  paidAt: string | null;
  paidCents: number | null;
  /** Soma dos pagamentos parciais de uma conta ainda em aberto; 0 nos demais casos. */
  partialPaidCents: number;
  migratedPayment: boolean;
  categoryId: number;
  categoryName: string;
  paymentMethodId: number | null;
  paymentMethodName: string | null;
  notes: string | null;
  /** Linha digitável (só dígitos) e a mesma formatada para leitura. */
  barcode: string | null;
  barcodeFormatted: string | null;
  payments: BillPayment[];
  attachments: BillAttachment[];
  createdAt: string;
  updatedAt: string;
}

export interface BillSummary {
  totalCents: number;
  openCents: number;
  paidCents: number;
  overdueCents: number;
  statusCounts: Record<BillDisplayStatus, number>;
}

export interface BillAgenda {
  today: string;
  days: number;
  overdue: Bill[];
  dueToday: Bill[];
  upcoming: Bill[];
  summary: BillSummary;
}

export interface BillForecast {
  today: string;
  months: { year: number; month: number; from: string; to: string; summary: BillSummary }[];
}

export type BillFrequency = 'monthly' | 'weekly' | 'yearly';

export interface BillRecurrence {
  frequency: BillFrequency;
  interval: number;
  dayOfMonth: number | null;
  weekday: number | null;
  monthOfYear: number | null;
  /** Mensal no último dia útil bancário (fins de semana e feriados nacionais fora). */
  lastBusinessDay?: boolean;
}

export interface BillTemplate {
  id: number;
  description: string;
  amountCents: number;
  amountMinCents: number | null;
  amountMaxCents: number | null;
  categoryId: number;
  categoryName: string;
  paymentMethodId: number | null;
  recurrence: BillRecurrence;
  recurrenceLabel: string;
  startDate: string;
  endDate: string | null;
  occurrenceCount: number | null;
  active: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BillTemplateInput {
  description: string;
  amountCents: number;
  amountMinCents?: number | null;
  amountMaxCents?: number | null;
  categoryId: number;
  paymentMethodId?: number | null;
  recurrence: {
    frequency: BillFrequency;
    interval?: number;
    dayOfMonth?: number | null;
    weekday?: number | null;
    monthOfYear?: number | null;
    lastBusinessDay?: boolean;
  };
  startDate: string;
  endDate?: string | null;
  occurrenceCount?: number | null;
  active?: boolean;
  notes?: string | null;
}

export type BillTemplateUpdate = Partial<Omit<BillTemplateInput, 'recurrence'>> & {
  recurrence?: Partial<BillTemplateInput['recurrence']>;
};

export type PayBillInput = (
  | { mode: 'external'; paidAt: string; paidCents: number; notes?: string | null }
  | { mode: 'transaction'; paidAt: string; paidCents: number; paymentMethodId: number; notes?: string | null }
  | { mode: 'link'; transactionId: number; notes?: string | null }
) & {
  /** Pagamento parcial: a conta continua em aberto até a soma alcançar o valor previsto. */
  partial?: boolean;
};

export interface BillListFilters {
  state?: 'all' | BillState;
  q?: string;
  categoryId?: number;
}

export interface BillListResponse {
  bills: Bill[];
  summary: BillSummary;
}
export interface ConfirmedTransferRecord {
  id: number;
  confidence: string;
  origin: string;
  createdAt: string;
  outgoing: TransferLeg;
  incoming: TransferLeg;
}

export interface RejectedTransferRecord {
  id: number;
  signature: string;
  signatureMatches: boolean;
  createdAt: string;
  outgoing: TransferLeg;
  incoming: TransferLeg;
}

export interface ReconciliationResult {
  toleranceDays: number;
  confirmed: ConfirmedTransferRecord[];
  candidates: TransferCandidate[];
  unmatched: TransferParty[];
  rejected: RejectedTransferRecord[];
  summary: {
    confirmed: number;
    candidates: number;
    unmatched: number;
    rejected: number;
  };
}

export interface InstallmentRecoveryProposal {
  transactionId: number;
  description: string;
  dueDate: string;
  currentNumber: number | null;
  currentTotal: number | null;
  proposedNumber: number;
  proposedTotal: number;
  previous: string | null;
  conflict: boolean;
  reason: string;
}

// ---------------------------------------------------------------------------
// Importação de contas a pagar por planilha
// ---------------------------------------------------------------------------

export type BillImportField = 'description' | 'amount' | 'dueDate' | 'status' | 'category' | 'repeat';

export type BillImportMapping = Partial<Record<BillImportField, number | null>>;

export interface BillImportPreviewRow {
  rowNumber: number;
  raw: Record<string, string>;
  values: {
    description: string;
    amountCents: number | null;
    dueDate: string | null;
    status: '' | 'AG' | 'PG';
    category: string;
    recurrence: {
      frequency: BillFrequency;
      interval: number;
      lastBusinessDay: boolean;
      occurrenceCount: number | null;
      label: string;
    } | null;
  };
  errors: string[];
  duplicate: boolean;
}

export interface BillImportPreview {
  filename: string;
  sheetName: string;
  headers: string[];
  mapping: BillImportMapping;
  mappingErrors: string[];
  mappingWarnings: string[];
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  rows: BillImportPreviewRow[];
}

export interface BillImportSummary {
  filename: string;
  totalRows: number;
  importedRows: number;
  rejectedRows: number;
  duplicateRows: number;
  skippedDuplicates: number;
  invalidRows: number;
  createdTemplates: number;
  errors: { rowNumber: number; errors: string[] }[];
}
