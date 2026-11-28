import type { ExpiryStatus } from '@/domain/expiry';
import type { ReorderStatus } from '@/domain/reorder';
import type { MovementType } from '@/domain/types';

/** Spanish names used by the period report, in Excel and in PDF alike. */
export const MOVEMENT_TYPE: Record<MovementType, string> = {
  receipt: 'Entrada',
  issue: 'Salida',
  adjustment: 'Ajuste',
  expiry_writeoff: 'Baja por vencimiento',
};
export const EXPIRY_STATUS: Record<ExpiryStatus, string> = {
  expired: 'Vencido',
  critical: 'Crítico',
  warning: 'Por vencer',
  ok: 'Vigente',
};
export const REORDER_STATUS: Record<ReorderStatus, string> = {
  out: 'Agotado',
  reorder: 'Comprar',
  excess: 'Sobre el máximo',
  ok: 'Stock suficiente',
  unknown: 'Sin consumo configurado',
};
