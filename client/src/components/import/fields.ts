import type {
ImportField
} from '../../lib/types';

export const FIELD_CONFIG: {
  field: ImportField;
  label: string;
  required: boolean;
}[] = [
  { field: 'purchaseDate', label: 'Data Compra', required: false },
  { field: 'dueDate', label: 'Vencimento', required: false },
  { field: 'description', label: 'Compra', required: true },
  { field: 'amount', label: 'Valor', required: true },
  { field: 'paymentMethod', label: 'Pagamento', required: false },
  { field: 'installments', label: 'Parcelas', required: false },
  { field: 'category', label: 'Categorias', required: false },
  { field: 'transfer', label: 'Transf', required: false },
];
