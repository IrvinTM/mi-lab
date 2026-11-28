import type { ReactNode } from 'react';
import type { ExpiryStatus } from '@/domain/expiry';
import type { MovementReportRow, ProductReportRow, ReportData, TypeTotals } from '@/domain/report';
import type { ReorderStatus } from '@/domain/reorder';
import {
  EMPTY,
  formatCoverage,
  formatCurrency,
  formatDate,
  formatNumber,
  formatQuantity,
} from '@/lib/format';
import { EXPIRY_STATUS, MOVEMENT_TYPE, REORDER_STATUS } from '@/lib/reportLabels';

/**
 * The period report as a paper document (PDF on the desktop, the print dialog in the browser).
 * Hidden on screen and from assistive technology (the page shows the preview); `@media print`
 * in `global.css` shows only this element (`data-print-root`) and gives it its paper styles
 * (`data-print="report"`). Same data as the Excel file: `domain/report.ts`.
 */

type Tone = 'danger' | 'warning' | 'ok' | 'muted';

const EXPIRY_TONE: Record<ExpiryStatus, Tone> = {
  expired: 'danger',
  critical: 'danger',
  warning: 'warning',
  ok: 'ok',
};
const REORDER_TONE: Record<ReorderStatus, Tone> = {
  out: 'danger',
  reorder: 'warning',
  excess: 'warning',
  ok: 'ok',
  unknown: 'muted',
};

const NUM = 'num';

/** "+12" / "−12" / "0": adjustments keep their sign on paper. */
function signed(value: number): string {
  if (value > 0) return `+${formatNumber(value)}`;
  if (value < 0) return `−${formatNumber(-value)}`;
  return formatNumber(value);
}

/** A zero is printed faintly so the figures that moved stand out. */
function Qty({ value, sign = false }: { value: number; sign?: boolean }) {
  return (
    <span data-zero={value === 0 ? '' : undefined}>
      {sign ? signed(value) : formatNumber(value)}
    </span>
  );
}

function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span data-tone={tone}>{children}</span>;
}

function Section({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children: ReactNode;
}) {
  return (
    <section data-print-section="">
      <header data-print-heading="" className="mb-2 flex items-baseline justify-between gap-4">
        <h2 className="text-headline font-bold">{title}</h2>
        {detail ? <p className="text-caption">{detail}</p> : null}
      </header>
      {children}
    </section>
  );
}

function Empty({ columns, children }: { columns: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={columns} data-empty="">
        {children}
      </td>
    </tr>
  );
}

function Tile({ label, totals, sign }: { label: string; totals: TypeTotals; sign?: boolean }) {
  return (
    <div data-print-tile="">
      <p className="text-caption font-semibold uppercase">{label}</p>
      <p className="text-title3 font-bold tabular-nums">
        {sign ? signed(totals.units) : formatNumber(totals.units)}
        <span className="text-caption font-regular"> unidades</span>
      </p>
      <p className="text-caption tabular-nums">
        {formatNumber(totals.count)} {totals.count === 1 ? 'movimiento' : 'movimientos'} ·{' '}
        {formatCurrency(totals.value)}
      </p>
    </div>
  );
}

function ByProductTable({ rows }: { rows: readonly ProductReportRow[] }) {
  const areas: { name: string; rows: ProductReportRow[]; value: number }[] = [];
  for (const row of rows) {
    let area = areas.at(-1);
    if (!area || area.name !== row.areaName) {
      area = { name: row.areaName, rows: [], value: 0 };
      areas.push(area);
    }
    area.rows.push(row);
    area.value += row.value ?? 0;
  }
  const total = areas.reduce((sum, area) => sum + area.value, 0);

  return (
    <table data-print="table">
      <thead>
        <tr>
          <th>Producto</th>
          <th>Unidad</th>
          <th className={NUM}>Saldo inicial</th>
          <th className={NUM}>Entradas</th>
          <th className={NUM}>Salidas</th>
          <th className={NUM}>Ajustes</th>
          <th className={NUM}>Bajas</th>
          <th className={NUM}>Saldo final</th>
          <th className={NUM}>Valor</th>
        </tr>
      </thead>
      {areas.length === 0 ? (
        <tbody>
          <Empty columns={9}>No hay productos con saldo ni movimientos en el periodo.</Empty>
        </tbody>
      ) : (
        areas.map((area) => (
          <tbody key={area.name}>
            <tr data-group="">
              <th colSpan={9} scope="colgroup">
                {area.name}
              </th>
            </tr>
            {area.rows.map((row) => (
              <tr key={row.productId}>
                <td>{row.productName}</td>
                <td>{row.unit}</td>
                <td className={NUM}>
                  <Qty value={row.opening} />
                </td>
                <td className={NUM}>
                  <Qty value={row.receipts} />
                </td>
                <td className={NUM}>
                  <Qty value={row.issues} />
                </td>
                <td className={NUM}>
                  <Qty value={row.adjustments} sign />
                </td>
                <td className={NUM}>
                  <Qty value={row.writeoffs} />
                </td>
                <td className={`${NUM} font-semibold`}>
                  <Qty value={row.closing} />
                </td>
                <td className={NUM}>{formatCurrency(row.value)}</td>
              </tr>
            ))}
            <tr data-subtotal="">
              <td colSpan={8}>Subtotal {area.name}</td>
              <td className={NUM}>{formatCurrency(area.value)}</td>
            </tr>
          </tbody>
        ))
      )}
      {areas.length > 0 ? (
        <tfoot>
          <tr>
            <td colSpan={8}>Valor total del inventario al corte</td>
            <td className={NUM}>{formatCurrency(total)}</td>
          </tr>
        </tfoot>
      ) : null}
    </table>
  );
}

function ReceiptsTable({
  rows,
  totals,
}: {
  rows: readonly MovementReportRow[];
  totals: TypeTotals;
}) {
  return (
    <table data-print="table">
      <thead>
        <tr>
          <th>Fecha</th>
          <th>Producto</th>
          <th>N.º de lote</th>
          <th>Vencimiento</th>
          <th>Procedencia</th>
          <th className={NUM}>Cantidad</th>
          <th className={NUM}>Precio</th>
          <th className={NUM}>Valor</th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <Empty columns={8}>Sin entradas en el periodo.</Empty>
        ) : (
          rows.map((row) => (
            <tr key={row.movementId}>
              <td className="whitespace-nowrap">{formatDate(row.date)}</td>
              <td>
                {row.productName}
                <span data-secondary=""> · {row.areaName}</span>
              </td>
              <td className="whitespace-nowrap">{row.lotNumber || EMPTY}</td>
              <td className="whitespace-nowrap">{formatDate(row.expiryDate)}</td>
              <td>{row.sourceName ?? EMPTY}</td>
              <td className={`${NUM} font-semibold`}>{formatNumber(row.quantity)}</td>
              <td className={NUM}>{formatCurrency(row.unitPrice)}</td>
              <td className={NUM}>{formatCurrency(row.value)}</td>
            </tr>
          ))
        )}
      </tbody>
      {rows.length > 0 ? (
        <tfoot>
          <tr>
            <td colSpan={5}>
              Total de entradas · {formatNumber(totals.count)}{' '}
              {totals.count === 1 ? 'movimiento' : 'movimientos'}
            </td>
            <td className={NUM}>{formatNumber(totals.units)}</td>
            <td />
            <td className={NUM}>{formatCurrency(totals.value)}</td>
          </tr>
        </tfoot>
      ) : null}
    </table>
  );
}

function IssuesTable({ rows, totals }: { rows: readonly MovementReportRow[]; totals: TypeTotals }) {
  return (
    <table data-print="table">
      <thead>
        <tr>
          <th>Fecha</th>
          <th>Producto</th>
          <th>N.º de lote</th>
          <th>Vencimiento</th>
          <th>Concepto</th>
          <th className={NUM}>Cantidad</th>
          <th className={NUM}>Valor</th>
          <th className={NUM}>Saldo después</th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <Empty columns={8}>Sin salidas en el periodo.</Empty>
        ) : (
          rows.map((row) => (
            <tr key={row.movementId}>
              <td className="whitespace-nowrap">{formatDate(row.date)}</td>
              <td>
                {row.productName}
                <span data-secondary=""> · {row.areaName}</span>
              </td>
              <td className="whitespace-nowrap">{row.lotNumber || EMPTY}</td>
              <td className="whitespace-nowrap">{formatDate(row.expiryDate)}</td>
              <td>
                {row.concept || EMPTY}
                {row.fefoOverrideReason ? (
                  <span data-note=""> Fuera de FEFO: {row.fefoOverrideReason}</span>
                ) : null}
              </td>
              <td className={`${NUM} font-semibold`}>{formatNumber(-row.quantity)}</td>
              <td className={NUM}>{formatCurrency(row.value === null ? null : -row.value)}</td>
              <td className={NUM}>{formatNumber(row.balanceAfter)}</td>
            </tr>
          ))
        )}
      </tbody>
      {rows.length > 0 ? (
        <tfoot>
          <tr>
            <td colSpan={5}>
              Total de salidas · {formatNumber(totals.count)}{' '}
              {totals.count === 1 ? 'movimiento' : 'movimientos'}
            </td>
            <td className={NUM}>{formatNumber(totals.units)}</td>
            <td className={NUM}>{formatCurrency(totals.value)}</td>
            <td />
          </tr>
        </tfoot>
      ) : null}
    </table>
  );
}

function OtherMovementsTable({ rows }: { rows: readonly MovementReportRow[] }) {
  return (
    <table data-print="table">
      <thead>
        <tr>
          <th>Fecha</th>
          <th>Tipo</th>
          <th>Producto</th>
          <th>N.º de lote</th>
          <th>Vencimiento</th>
          <th>Concepto o motivo</th>
          <th className={NUM}>Cantidad</th>
          <th className={NUM}>Valor</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.movementId}>
            <td className="whitespace-nowrap">{formatDate(row.date)}</td>
            <td>
              <Status tone={row.type === 'expiry_writeoff' ? 'danger' : 'muted'}>
                {MOVEMENT_TYPE[row.type]}
              </Status>
            </td>
            <td>
              {row.productName}
              <span data-secondary=""> · {row.areaName}</span>
            </td>
            <td className="whitespace-nowrap">{row.lotNumber || EMPTY}</td>
            <td className="whitespace-nowrap">{formatDate(row.expiryDate)}</td>
            <td>{row.concept || EMPTY}</td>
            <td className={`${NUM} font-semibold`}>{signed(row.quantity)}</td>
            <td className={NUM}>{formatCurrency(row.value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function StockTable({ report }: { report: ReportData }) {
  const { stock } = report;
  return (
    <table data-print="table">
      <thead>
        <tr>
          <th>Producto</th>
          <th>Área</th>
          <th className={NUM}>Útil</th>
          <th className={NUM}>Vencido</th>
          <th>Próximo vencimiento</th>
          <th className={NUM}>Consumo mensual</th>
          <th className={NUM}>Cobertura</th>
          <th>Estado</th>
        </tr>
      </thead>
      <tbody>
        {stock.length === 0 ? (
          <Empty columns={8}>No hay productos con existencias.</Empty>
        ) : (
          stock.map((row) => (
            <tr key={row.productId}>
              <td>{row.productName}</td>
              <td>{row.areaName}</td>
              <td className={`${NUM} font-semibold`}>
                <span data-zero={row.usable === 0 ? '' : undefined}>
                  {formatQuantity(row.usable, row.unit)}
                </span>
              </td>
              <td className={NUM}>
                <Qty value={row.expired} />
              </td>
              <td className="whitespace-nowrap">
                {row.nextExpiry && row.nextExpiryStatus ? (
                  <>
                    {formatDate(row.nextExpiry)}{' '}
                    <Status tone={EXPIRY_TONE[row.nextExpiryStatus]}>
                      {EXPIRY_STATUS[row.nextExpiryStatus]}
                    </Status>
                    <span data-secondary=""> · lote {row.nextExpiryLot || EMPTY}</span>
                  </>
                ) : (
                  EMPTY
                )}
              </td>
              <td className={NUM}>{formatNumber(row.consumption, 1)}</td>
              <td className={NUM}>{formatCoverage(row.coverageMonths)}</td>
              <td>
                <Status tone={REORDER_TONE[row.reorderStatus]}>
                  {REORDER_STATUS[row.reorderStatus]}
                </Status>
                {(row.reorderStatus === 'out' || row.reorderStatus === 'reorder') &&
                row.suggestedQty !== null &&
                row.suggestedQty > 0 ? (
                  <span data-secondary="">
                    {' '}
                    · pedir {formatQuantity(row.suggestedQty, row.unit)}
                    {row.suggestedPackages !== null
                      ? ` (${formatNumber(row.suggestedPackages)} ${row.suggestedPackages === 1 ? 'caja' : 'cajas'})`
                      : ''}
                  </span>
                ) : null}
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}

function LotsTable({ report }: { report: ReportData }) {
  const { lots } = report;
  const total = lots.reduce((sum, lot) => sum + (lot.value ?? 0), 0);
  return (
    <table data-print="table">
      <thead>
        <tr>
          <th>Vencimiento</th>
          <th>Estado</th>
          <th className={NUM}>Días</th>
          <th>Producto</th>
          <th>N.º de lote</th>
          <th className={NUM}>Saldo</th>
          <th className={NUM}>Precio</th>
          <th className={NUM}>Valor</th>
        </tr>
      </thead>
      <tbody>
        {lots.length === 0 ? (
          <Empty columns={8}>No hay lotes con saldo a la fecha de corte.</Empty>
        ) : (
          lots.map((lot) => (
            <tr key={lot.lotId}>
              <td className="whitespace-nowrap">{formatDate(lot.expiryDate)}</td>
              <td>
                <Status tone={EXPIRY_TONE[lot.expiryStatus]}>
                  {EXPIRY_STATUS[lot.expiryStatus]}
                </Status>
              </td>
              <td className={NUM}>{formatNumber(lot.daysLeft)}</td>
              <td>
                {lot.productName}
                <span data-secondary=""> · {lot.areaName}</span>
              </td>
              <td className="whitespace-nowrap">{lot.lotNumber || EMPTY}</td>
              <td className={`${NUM} font-semibold`}>{formatNumber(lot.balance)}</td>
              <td className={NUM}>{formatCurrency(lot.unitPrice)}</td>
              <td className={NUM}>{formatCurrency(lot.value)}</td>
            </tr>
          ))
        )}
      </tbody>
      {lots.length > 0 ? (
        <tfoot>
          <tr>
            <td colSpan={7}>
              Total · {formatNumber(lots.length)} {lots.length === 1 ? 'lote' : 'lotes'}
            </td>
            <td className={NUM}>{formatCurrency(total)}</td>
          </tr>
        </tfoot>
      ) : null}
    </table>
  );
}

export function PrintableReport({ report }: { report: ReportData }) {
  const { period, summary, movements } = report;
  const receipts = movements.filter((row) => row.type === 'receipt');
  const issues = movements.filter((row) => row.type === 'issue');
  const others = movements.filter(
    (row) => row.type === 'adjustment' || row.type === 'expiry_writeoff',
  );
  const stockValue = report.byProduct.reduce((sum, row) => sum + (row.value ?? 0), 0);
  const expiredLots = report.lots.filter((lot) => lot.expiryStatus === 'expired').length;
  const toBuy = report.stock.filter(
    (row) => row.reorderStatus === 'out' || row.reorderStatus === 'reorder',
  ).length;

  return (
    <div
      data-print="report"
      data-print-root=""
      aria-hidden="true"
      className="hidden text-footnote text-label print:block"
    >
      <header data-print-masthead="" className="mb-4 flex items-end justify-between gap-6">
        <div>
          <p className="text-subheadline font-semibold">{period.labName}</p>
          <h1 className="text-title2 font-bold">Informe de movimientos e inventario</h1>
          <p className="text-callout">
            Del {formatDate(period.from)} al {formatDate(period.cutoff)}
          </p>
        </div>
        <dl data-print-meta="" className="grid grid-cols-[auto_auto] gap-x-3 text-caption">
          <dt>Fecha de corte</dt>
          <dd>{formatDate(period.cutoff)}</dd>
          <dt>Generado el</dt>
          <dd>{formatDate(period.generatedOn)}</dd>
          <dt>Movimientos</dt>
          <dd>{formatNumber(summary.movements)}</dd>
        </dl>
      </header>

      <div data-print-tiles="" className="mb-2 grid grid-cols-4 gap-2">
        <Tile label="Entradas" totals={summary.receipt} />
        <Tile label="Salidas" totals={summary.issue} />
        <Tile label="Ajustes (neto)" totals={summary.adjustment} sign />
        <Tile label="Bajas por vencimiento" totals={summary.expiry_writeoff} />
      </div>
      <p data-print-highlights="" className="mb-5 text-caption">
        Valor del inventario al corte: <strong>{formatCurrency(stockValue)}</strong> ·{' '}
        {formatNumber(report.stock.length)} productos en existencia ·{' '}
        {formatNumber(report.lots.length)} lotes con saldo
        {expiredLots > 0 ? (
          <>
            {' '}
            · <Status tone="danger">{formatNumber(expiredLots)} vencidos</Status>
          </>
        ) : null}
        {toBuy > 0 ? (
          <>
            {' '}
            · <Status tone="warning">{formatNumber(toBuy)} por comprar o agotados</Status>
          </>
        ) : null}
      </p>

      <Section
        title="1. Cuadre por producto"
        detail="Saldo inicial + entradas − salidas ± ajustes − bajas = saldo final"
      >
        <ByProductTable rows={report.byProduct} />
      </Section>

      <Section
        title="2. Entradas"
        detail={`${formatNumber(summary.receipt.units)} unidades · ${formatCurrency(summary.receipt.value)}`}
      >
        <ReceiptsTable rows={receipts} totals={summary.receipt} />
      </Section>

      <Section
        title="3. Salidas"
        detail={`${formatNumber(summary.issue.units)} unidades · ${formatCurrency(summary.issue.value)}`}
      >
        <IssuesTable rows={issues} totals={summary.issue} />
      </Section>

      {others.length > 0 ? (
        <Section title="4. Ajustes y bajas por vencimiento">
          <OtherMovementsTable rows={others} />
        </Section>
      ) : null}

      <Section
        title={`${others.length > 0 ? 5 : 4}. Existencias al ${formatDate(period.cutoff)}`}
        detail="Útil = sin vencer; cobertura = útil ÷ consumo mensual"
      >
        <StockTable report={report} />
      </Section>

      <Section
        title={`${others.length > 0 ? 6 : 5}. Lotes en existencia`}
        detail="Ordenados por vencimiento (sale primero lo que vence primero)"
      >
        <LotsTable report={report} />
      </Section>

      <footer data-print-signatures="" className="mt-10 grid grid-cols-2 gap-16 text-caption">
        <p>Elaborado por</p>
        <p>Revisado por</p>
      </footer>
    </div>
  );
}
