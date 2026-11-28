import { render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { buildReport } from '@/domain/report';
import type { InventoryData, Movement } from '@/domain/types';
import { sampleData } from '@/test/fixtures';
import { PrintableReport } from './PrintableReport';

const TODAY = '2026-11-27';
const HOSTILE = '<img src=x onerror="alert(1)"> =SUM(A1)';

function movement(
  fields: Partial<Movement> & Pick<Movement, 'id' | 'type' | 'quantity'>,
): Movement {
  return {
    date: '2026-11-10',
    productId: 'p1',
    lotId: 'l1',
    concept: 'Consumo diario',
    createdAt: `2026-11-10T08:00:00.000Z`,
    ...fields,
  };
}

/** Glucosa (48 at the start of November) plus a second product in another area, with every type. */
function data(): InventoryData {
  const base = sampleData();
  return {
    ...base,
    areas: [...base.areas, { id: 'a2', name: 'Hematología' }],
    products: [
      ...base.products,
      { id: 'p2', name: HOSTILE, areaId: 'a2', unit: 'unidad', minStock: 50, maxStock: 100 },
    ],
    lots: [
      { ...base.lots[0]!, unitPrice: 0.5, sourceCode: 1 },
      {
        id: 'l2',
        productId: 'p2',
        lotNumber: 'H-77',
        expiryDate: '2026-11-20',
        receivedDate: '2026-11-03',
        unitPrice: 2,
        sourceCode: 1,
      },
    ],
    movements: [
      ...base.movements,
      movement({
        id: 'r2',
        type: 'receipt',
        productId: 'p2',
        lotId: 'l2',
        quantity: 30,
        concept: 'Compra',
        date: '2026-11-03',
        sourceCode: 1,
      }),
      movement({ id: 'i1', type: 'issue', quantity: 10, fefoOverrideReason: 'Lote abierto' }),
      movement({ id: 'i2', type: 'issue', productId: 'p2', lotId: 'l2', quantity: 5 }),
      movement({ id: 'a1', type: 'adjustment', quantity: -2, concept: 'Conteo físico' }),
      movement({
        id: 'w1',
        type: 'expiry_writeoff',
        productId: 'p2',
        lotId: 'l2',
        quantity: 25,
        date: '2026-11-21',
        concept: 'Vencido',
      }),
    ],
  };
}

function renderReport(inventory: InventoryData = data()) {
  const report = buildReport(inventory, { from: '2026-11-01', to: '2026-11-27' }, TODAY);
  render(<PrintableReport report={report} />);
  const root = document.querySelector<HTMLElement>('[data-print="report"]');
  if (!root) throw new Error('printable report not found');
  return { root, report };
}

const section = (root: HTMLElement, title: RegExp) => {
  const heading = within(root).getByRole('heading', { name: title, hidden: true });
  return heading.closest('section')!;
};

describe('PrintableReport', () => {
  it('is hidden on screen and from assistive technology, and marked as the print root', () => {
    const { root } = renderReport();
    expect(root).toHaveClass('hidden', 'print:block');
    expect(root).toHaveAttribute('aria-hidden', 'true');
    expect(root).toHaveAttribute('data-print-root');
  });

  it('has the lab, the period, the cutoff and the totals of every type', () => {
    const { root } = renderReport();
    expect(root).toHaveTextContent('Laboratorio');
    expect(root).toHaveTextContent('Informe de movimientos e inventario');
    expect(root).toHaveTextContent('Del 1 nov 2026 al 27 nov 2026');
    const tiles = root.querySelectorAll('[data-print-tile]');
    expect(tiles).toHaveLength(4);
    expect(tiles[0]).toHaveTextContent('30 unidades');
    expect(tiles[0]).toHaveTextContent('1 movimiento');
    expect(tiles[0]).toHaveTextContent('$60.00');
    expect(tiles[1]).toHaveTextContent('15 unidades');
    expect(tiles[2]).toHaveTextContent('−2 unidades');
    expect(tiles[3]).toHaveTextContent('25 unidades');
  });

  it('groups the reconciliation by area with a subtotal and the inventory value', () => {
    const { root } = renderReport();
    const table = section(root, /Cuadre por producto/);
    const groups = [...table.querySelectorAll('tr[data-group]')].map((row) => row.textContent);
    expect(groups).toEqual(['Hematología', 'Química seca']);
    // Glucosa: 48 − 10 − 2 = 36 at $0.50.
    const glucose = within(table).getByText('Glucosa').closest('tr')!;
    expect(glucose).toHaveTextContent('48');
    expect(glucose).toHaveTextContent('−2');
    expect(glucose).toHaveTextContent('36');
    expect(glucose).toHaveTextContent('$18.00');
    expect(table.querySelector('tfoot')).toHaveTextContent('$18.00');
  });

  it('lists receipts, issues (with the FEFO reason) and the other movements apart', () => {
    const { root } = renderReport();
    const receipts = section(root, /Entradas/);
    expect(receipts.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(receipts).toHaveTextContent('H-77');
    expect(receipts).toHaveTextContent('GOES');

    const issues = section(root, /Salidas/);
    expect(issues.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(issues).toHaveTextContent('Fuera de FEFO: Lote abierto');
    expect(issues.querySelector('tfoot')).toHaveTextContent('15');

    const others = section(root, /Ajustes y bajas/);
    expect(others.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(others).toHaveTextContent('Baja por vencimiento');
    expect(others).toHaveTextContent('−25');

    expect(section(root, /^5\. Existencias/)).toBeTruthy();
    expect(section(root, /^6\. Lotes en existencia/)).toBeTruthy();
  });

  it('numbers the sections without a gap when there are no adjustments or write-offs', () => {
    const inventory = data();
    inventory.movements = inventory.movements.filter(
      (m) => m.type !== 'adjustment' && m.type !== 'expiry_writeoff',
    );
    const { root } = renderReport(inventory);
    expect(
      within(root).queryByRole('heading', { name: /Ajustes y bajas/, hidden: true }),
    ).toBeNull();
    expect(section(root, /^4\. Existencias/)).toBeTruthy();
    expect(section(root, /^5\. Lotes/)).toBeTruthy();
  });

  it('prints an empty period without breaking', () => {
    const { root } = renderReport({ ...sampleData(), movements: [], lots: [] });
    expect(section(root, /Entradas/)).toHaveTextContent('Sin entradas en el periodo.');
    expect(section(root, /Salidas/)).toHaveTextContent('Sin salidas en el periodo.');
    expect(section(root, /Lotes en existencia/)).toHaveTextContent('No hay lotes con saldo');
  });

  it('shows hostile text as text and never prints NaN, Infinity or undefined', () => {
    const { root } = renderReport();
    expect(root.querySelector('img')).toBeNull();
    expect(root).toHaveTextContent(HOSTILE);
    expect(root.textContent).not.toMatch(/NaN|Infinity|undefined|null/);
  });
});
