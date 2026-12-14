import {
useState
} from 'react';
import {
Ban
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import type {
ImportField,PreviewRow
} from '../../lib/types';
import { FIELD_CONFIG } from './fields';

export function CorrectionModal({
  row,
  initial,
  onClose,
  onSave,
  onReject,
}: {
  row: PreviewRow;
  initial: Record<ImportField, string>;
  onClose: () => void;
  onSave: (values: Record<ImportField, string>) => void;
  onReject: () => void;
}) {
  const [values, setValues] = useState<Record<ImportField, string>>(initial);

  const update = (field: ImportField, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
  };

  return (
    <Modal
      title={`Corrigir linha ${row.rowNumber}`}
      description="A correção será aplicada somente a esta linha e a prévia será recalculada."
      size="lg"
      onClose={onClose}
      footer={
        <>
          <Button variant="danger-soft" onClick={onReject}>
            <Ban className="h-3.5 w-3.5" />
            Ignorar linha
          </Button>
          <div className="flex-1" />
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => onSave(values)}>
            Aplicar correção
          </Button>
        </>
      }
    >
      {row.errors.length > 0 && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
          <p className="mb-1 font-medium">Erros encontrados:</p>
          <ul className="list-inside list-disc space-y-0.5">
            {row.errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {FIELD_CONFIG.map((config) => (
          <Field
            key={config.field}
            label={config.label}
            required={config.required}
            className={config.field === 'description' ? 'sm:col-span-2' : ''}
            hint={
              config.field === 'amount'
                ? 'Aceita -R$ 500,00, R$ 1.250,50 e -R$ 500.00'
                : config.field === 'installments'
                  ? 'Ex.: 1/12 ou 12x'
                  : config.field === 'purchaseDate'
                    ? 'DD/MM/AAAA'
                    : config.field === 'dueDate'
                      ? 'Opcional: calculado pela data de compra e parcela'
                      : undefined
            }
          >
            <input
              className="input"
              value={values[config.field] ?? ''}
              onChange={(event) => update(config.field, event.target.value)}
            />
          </Field>
        ))}
      </div>
    </Modal>
  );
}
