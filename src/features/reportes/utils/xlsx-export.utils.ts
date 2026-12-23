import { combinedFinancialNet } from '@/features/pedidosya/utils/pedidosya-finance.utils';
import { businessDay, businessHour } from './report-dates.utils';
import { summarizePromotionSales } from './report-promotions.utils';
import { analyzeProductMargins, buildProductMarginExportRows } from './product-margin.utils';
import type {
  ReportDataset,
  ReportFilters,
  ReportGroupBy,
  ReportGroupRow,
} from '../types/reporte.types';
import {
  reportPaymentLabel,
  reportDeliveryLabel,
  formatOrderSource,
  formatReportDate,
  formatReportDateTime,
  getReportSummary,
  groupReport,
  REPORT_GROUP_LABELS,
} from './reportes.utils';

type CellKind = 'text' | 'number' | 'currency' | 'percent';
type CellValue = string | number | null | undefined;

interface ExportColumn {
  header: string;
  key: string;
  width: number;
  kind?: CellKind;
}

interface ExportSheet {
  name: string;
  title: string;
  subtitle: string;
  columns: ExportColumn[];
  rows: Record<string, CellValue>[];
}

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const encoder = new TextEncoder();
let crcTable: Uint32Array | null = null;

function xmlEscape(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function buildCrcTable() {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
}

function crc32(data: Uint8Array) {
  const table = crcTable ?? (crcTable = buildCrcTable());
  let crc = 0xffffffff;
  for (const byte of data) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function u16(value: number) {
  const bytes = new Uint8Array(2);
  new DataView(bytes.buffer).setUint16(0, value, true);
  return bytes;
}

function u32(value: number) {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value >>> 0, true);
  return bytes;
}

function concat(parts: Uint8Array[]) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function dosTimestamp(date = new Date()) {
  const year = Math.max(1980, date.getFullYear());
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const day = date.getDate();
  const month = date.getMonth() + 1;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { time, date: dosDate };
}

function createStoredZip(entries: ZipEntry[]) {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  const stamp = dosTimestamp();
  let localOffset = 0;

  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const localHeader = concat([
      u32(0x04034b50), u16(20), u16(0), u16(0), u16(stamp.time), u16(stamp.date),
      u32(crc), u32(entry.data.length), u32(entry.data.length), u16(name.length), u16(0), name,
    ]);
    localParts.push(localHeader, entry.data);

    const centralHeader = concat([
      u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(stamp.time), u16(stamp.date),
      u32(crc), u32(entry.data.length), u32(entry.data.length), u16(name.length), u16(0), u16(0),
      u16(0), u16(0), u32(0), u32(localOffset), name,
    ]);
    centralParts.push(centralHeader);
    localOffset += localHeader.length + entry.data.length;
  }

  const locals = concat(localParts);
  const central = concat(centralParts);
  const end = concat([
    u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length),
    u32(central.length), u32(locals.length), u16(0),
  ]);

  return concat([locals, central, end]);
}

function columnName(index: number) {
  let value = index + 1;
  let name = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}

function cellStyle(kind: CellKind | undefined) {
  if (kind === 'currency') return 3;
  if (kind === 'percent') return 4;
  if (kind === 'number') return 5;
  return 6;
}

function cellXml(reference: string, value: CellValue, style: number) {
  if (value === null || value === undefined || value === '') return `<c r="${reference}" s="${style}"/>`;
  if (typeof value === 'number' && Number.isFinite(value)) return `<c r="${reference}" s="${style}"><v>${value}</v></c>`;
  return `<c r="${reference}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(String(value))}</t></is></c>`;
}

function sheetXml(sheet: ExportSheet) {
  const lastColumn = columnName(sheet.columns.length - 1);
  const lastRow = sheet.rows.length + 4;
  const columnWidths = sheet.columns
    .map((column, index) => `<col min="${index + 1}" max="${index + 1}" width="${column.width}" customWidth="1"/>`)
    .join('');
  const headerCells = sheet.columns
    .map((column, index) => cellXml(`${columnName(index)}4`, column.header, 2))
    .join('');
  const dataRows = sheet.rows.map((row, rowIndex) => {
    const excelRow = rowIndex + 5;
    const cells = sheet.columns.map((column, columnIndex) =>
      cellXml(`${columnName(columnIndex)}${excelRow}`, row[column.key], cellStyle(column.kind)),
    ).join('');
    return `<row r="${excelRow}">${cells}</row>`;
  }).join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:${lastColumn}${Math.max(lastRow, 4)}"/>
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="15"/>
  <cols>${columnWidths}</cols>
  <sheetData>
    <row r="1" ht="28" customHeight="1">${cellXml('A1', sheet.title, 1)}</row>
    <row r="2" ht="20" customHeight="1">${cellXml('A2', sheet.subtitle, 6)}</row>
    <row r="3"/>
    <row r="4" ht="24" customHeight="1">${headerCells}</row>
    ${dataRows}
  </sheetData>
  <autoFilter ref="A4:${lastColumn}${Math.max(lastRow, 4)}"/>
  <mergeCells count="2"><mergeCell ref="A1:${lastColumn}1"/><mergeCell ref="A2:${lastColumn}2"/></mergeCells>
</worksheet>`;
}

function rawSheetXml(columns: ExportColumn[], rows: Record<string, CellValue>[]) {
  const lastColumn = columnName(columns.length - 1);
  const lastRow = Math.max(rows.length + 1, 1);
  const headerCells = columns
    .map((column, index) => cellXml(`${columnName(index)}1`, column.header, 0))
    .join('');
  const dataRows = rows.map((row, rowIndex) => {
    const excelRow = rowIndex + 2;
    const cells = columns.map((column, columnIndex) =>
      cellXml(`${columnName(columnIndex)}${excelRow}`, row[column.key], 0),
    ).join('');
    return `<row r="${excelRow}">${cells}</row>`;
  }).join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:${lastColumn}${lastRow}"/>
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="15"/>
  <sheetData>
    <row r="1">${headerCells}</row>
    ${dataRows}
  </sheetData>
  <autoFilter ref="A1:${lastColumn}${lastRow}"/>
</worksheet>`;
}

function stylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2"><numFmt numFmtId="164" formatCode="$ #,##0"/><numFmt numFmtId="165" formatCode="0.0%"/></numFmts>
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/><family val="2"/></font>
    <font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/><family val="2"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF11100F"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFD88918"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border><left style="thin"><color rgb="FFE5E1DB"/></left><right style="thin"><color rgb="FFE5E1DB"/></right><top style="thin"><color rgb="FFE5E1DB"/></top><bottom style="thin"><color rgb="FFE5E1DB"/></bottom><diagonal/></border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="7">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"><alignment vertical="top" wrapText="1"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
}

function workbookXml(sheets: ExportSheet[]) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${sheets.map((sheet, index) => `<sheet name="${xmlEscape(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')}</sheets>
</workbook>`;
}

function workbookRelsXml(sheetCount: number) {
  const sheetRels = Array.from({ length: sheetCount }, (_, index) =>
    `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
  ).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheetRels}<Relationship Id="rId${sheetCount + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
}

function contentTypesXml(sheetCount: number) {
  const sheets = Array.from({ length: sheetCount }, (_, index) =>
    `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
  ).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheets}
</Types>`;
}

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;

function groupRows(rows: ReportGroupRow[]) {
  return rows.map((row) => ({
    grupo: row.label,
    pedidos: row.orders,
    cancelados: row.cancelledOrders,
    unidades: row.units,
    facturacion: row.revenue,
    neto: row.netRevenue ?? null,
    ticket: row.averageTicket,
    participacion: row.share,
  }));
}

function groupColumns(firstHeader = 'Grupo', showNet=false): ExportColumn[] {
  return [
    { header: firstHeader, key: 'grupo', width: 30 },
    { header: 'Pedidos', key: 'pedidos', width: 12, kind: 'number' },
    { header: 'Cancelados', key: 'cancelados', width: 12, kind: 'number' },
    { header: 'Unidades', key: 'unidades', width: 12, kind: 'number' },
    { header: 'Facturación bruta', key: 'facturacion', width: 19, kind: 'currency' },
    ...(showNet ? [{header:'Ingreso neto',key:'neto',width:19,kind:'currency' as const}] : []),
    { header: 'Ticket medio', key: 'ticket', width: 16, kind: 'currency' },
    { header: 'Participación', key: 'participacion', width: 14, kind: 'percent' },
  ];
}

function buildSheets(
  dataset: ReportDataset,
  filters: ReportFilters,
  groupBy: ReportGroupBy,
  businessName: string,
): ExportSheet[] {
  const summary = getReportSummary(dataset);
  const margins = analyzeProductMargins(dataset);
  const subtitle = `Período: ${formatReportDate(`${filters.from}T12:00:00`)} al ${formatReportDate(`${filters.to}T12:00:00`)} · Generado: ${formatReportDateTime(new Date().toISOString())}`;
  const validOrderIds = new Set(dataset.orders.filter((order) => order.status !== 'cancelado').map((order) => order.id));
  const orderMap = new Map(dataset.orders.map((order) => [order.id, order]));

  const summaryRows: Record<string, CellValue>[] = [
    {indicador:'Facturación bruta interna',valor:summary.grossRevenue},
    {indicador:'Comisiones liquidadas de Delivery',valor:summary.settledDeliveryCommission},
    { indicador: 'Neto de ventas internas', valor: summary.netRevenue },
    { indicador: 'Ingreso neto final PedidosYa (Excel)', valor: dataset.pedidosYaFinance?.net ?? null },
    { indicador: 'Ingreso neto acumulado (sin costos de elaboración)', valor: combinedFinancialNet(summary.netRevenue, dataset.pedidosYaFinance?.net) },
    { indicador: 'PedidosYa con ingreso informado', valor: dataset.pedidosYaFinance ? `${dataset.pedidosYaFinance.known} / ${dataset.pedidosYaFinance.orders}` : null },
    { indicador: 'Pedidos válidos', valor: summary.validOrders },
    { indicador: 'Pedidos cancelados', valor: summary.cancelledOrders },
    { indicador: 'Ticket promedio', valor: summary.averageTicket },
    { indicador: 'Unidades vendidas', valor: summary.unitsSold },
    { indicador: 'Delivery cobrado', valor: summary.deliveryRevenue },
    { indicador: 'Tasa de cancelación (%)', valor: summary.cancellationRate*100 },
    { indicador: 'Venta de productos con costo identificado', valor: margins.summary.coveredRevenue },
    { indicador: 'Costo de ingredientes identificado', valor: margins.summary.cost },
    { indicador: 'Margen bruto identificado (no neto)', valor: margins.summary.grossMargin },
    { indicador: 'Ventas sin costo completo', valor: margins.summary.uncoveredRevenue },
    { indicador: 'Unidades con costo reconstruido (vigencia confirmada desde 31/10)', valor: margins.summary.estimatedUnits },
  ];

  const orderRows = dataset.orders.map((order) => ({
    fecha: formatReportDateTime(order.createdAt),
    pedido: order.orderCode,
    origen: formatOrderSource(order.source),
    cliente: order.customerName,
    telefono: order.customerPhone,
    entrega: reportDeliveryLabel(order),
    pago: reportPaymentLabel(order.paymentPreference),
    estado: order.status,
    subtotal: order.subtotal,
    delivery: order.deliveryCost,
    total: order.total,
  }));

  const itemRows = dataset.items.map((item) => {
    const order = orderMap.get(item.orderId);
    return {
      fecha: order ? formatReportDateTime(order.createdAt) : '',
      pedido: order?.orderCode ?? '',
      estado: order?.status ?? '',
      cliente: order?.customerName ?? '',
      producto: item.productName,
      categoria: item.categoryName ?? 'Sin dato de categoría',
      fuenteCategoria: item.categoryNameSource === 'sale_snapshot' ? 'Registrada al vender'
        : item.categoryNameSource === 'current_catalog' ? 'Categoría actual (referencia)' : 'Sin dato',
      cantidad: item.quantity,
      unitario: item.unitPrice,
      total: item.total,
      promo: item.isPromotion ? 'Sí' : 'No',
      campania: item.discountCampaignTitle ?? '',
      descuento: item.discountPercent !== null ? item.discountPercent : null,
      precioOriginal: item.originalUnitPrice,
      ahorro: item.originalUnitPrice !== null && item.originalUnitPrice > item.unitPrice
        ? (item.originalUnitPrice - item.unitPrice) * item.quantity : null,
      valida: validOrderIds.has(item.orderId) ? 'Sí' : 'No',
    };
  });

  return [
    {
      name: 'Resumen',
      title: `${businessName} · Reporte de ventas`,
      subtitle,
      columns: [
        { header: 'Indicador', key: 'indicador', width: 28 },
        { header: 'Valor', key: 'valor', width: 22 },
      ],
      rows: summaryRows,
    },
    {
      name: 'Rentabilidad',
      title: 'Margen bruto por producto',
      subtitle: subtitle + ' · Margen conocido, no neto. Las categorías sin nombre histórico usan la categoría actual (referencia).',
      columns: [
        { header: 'ID producto', key: 'id', width: 38 },
        { header: 'Producto', key: 'producto', width: 34 },
        { header: 'Categoría', key: 'categoria', width: 24 },
        { header: 'Unidades', key: 'unidades', width: 13, kind: 'number' },
        { header: 'Ventas producto', key: 'ventas', width: 19, kind: 'currency' },
        { header: 'Costo identificado', key: 'costo', width: 19, kind: 'currency' },
        { header: 'Margen identificado', key: 'margen', width: 20, kind: 'currency' },
        { header: 'Margen % (costeado)', key: 'porcentaje', width: 18, kind: 'percent' },
        { header: 'Unidades sin costo', key: 'sinCosto', width: 19, kind: 'number' },
        { header: 'Ventas sin costo', key: 'ventasSinCosto', width: 20, kind: 'currency' },
      ],
      rows: margins.rows.map(row => ({
        id: row.productId, producto: row.productName, categoria: row.categoryName, unidades: row.units,
        ventas: row.sales, costo: row.knownUnits ? row.cost : null,
        margen: row.knownUnits ? row.margin : null,
        porcentaje: row.knownUnits ? row.marginPercent / 100 : null,
        sinCosto: row.missingUnits, ventasSinCosto: row.missingSales,
      })),
    },
    {
      name: 'Margen pivote',
      title: '',
      subtitle: '',
      columns: MARGIN_PIVOT_COLUMNS,
      rows: buildProductMarginExportRows(dataset),
    },
    {
      name: 'Pedidos',
      title: 'Detalle de pedidos',
      subtitle,
      columns: [
        { header: 'Fecha', key: 'fecha', width: 20 },
        { header: 'Pedido', key: 'pedido', width: 20 },
        { header:'Origen',key:'origen',width:20 },
        { header: 'Cliente', key: 'cliente', width: 26 },
        { header: 'Teléfono', key: 'telefono', width: 18 },
        { header: 'Entrega', key: 'entrega', width: 16 },
        { header: 'Pago', key: 'pago', width: 16 },
        { header: 'Estado', key: 'estado', width: 14 },
        { header: 'Subtotal', key: 'subtotal', width: 15, kind: 'currency' },
        { header: 'Delivery', key: 'delivery', width: 15, kind: 'currency' },
        { header: 'Total', key: 'total', width: 15, kind: 'currency' },
      ],
      rows: orderRows,
    },
    {
      name: 'Detalle productos',
      title: 'Detalle de productos vendidos',
      subtitle,
      columns: [
        { header: 'Fecha', key: 'fecha', width: 20 },
        { header: 'Pedido', key: 'pedido', width: 20 },
        { header: 'Estado', key: 'estado', width: 14 },
        { header: 'Cliente', key: 'cliente', width: 26 },
        { header: 'Producto', key: 'producto', width: 32 },
        { header: 'Categoría', key: 'categoria', width: 24 },
        { header: 'Origen categoría', key: 'fuenteCategoria', width: 32 },
        { header: 'Cantidad', key: 'cantidad', width: 12, kind: 'number' },
        { header: 'Precio unit.', key: 'unitario', width: 15, kind: 'currency' },
        { header: 'Total', key: 'total', width: 15, kind: 'currency' },
        { header: 'Promoción', key: 'promo', width: 12 },
        { header: 'Campaña al vender', key: 'campania', width: 32 },
        { header: 'Descuento %', key: 'descuento', width: 16, kind: 'number' },
        { header: 'Precio original', key: 'precioOriginal', width: 18, kind: 'currency' },
        { header: 'Ahorro registrado', key: 'ahorro', width: 20, kind: 'currency' },
        { header: 'Venta válida', key: 'valida', width: 12 },
      ],
      rows: itemRows,
    },
    {
      name: 'Ofertas',
      title: 'Ventas de productos en oferta',
      subtitle: subtitle + ' · Ahorro: únicamente compras con precio original registrado',
      columns: [
        { header: 'Campaña', key: 'campania', width: 36 },
        { header: 'Pedidos', key: 'pedidos', width: 12, kind: 'number' },
        { header: 'Unidades', key: 'unidades', width: 12, kind: 'number' },
        { header: 'Facturado', key: 'facturado', width: 19, kind: 'currency' },
        { header: 'Ahorro registrado', key: 'ahorro', width: 20, kind: 'currency' },
        { header: 'Unidades sin dato ahorro', key: 'sinDato', width: 27, kind: 'number' },
        { header: 'Participación', key: 'participacion', width: 18, kind: 'percent' },
      ],
      rows: summarizePromotionSales(dataset, 'campaign').rows.map(row => ({
        campania: row.label, pedidos: row.orders, unidades: row.units,
        facturado: row.revenue, ahorro: row.savings, sinDato: row.savingsUntrackedUnits,
        participacion: row.share,
      })),
    },
    {
      name: 'Consolidado',
      title: `Consolidado por ${REPORT_GROUP_LABELS[groupBy].toLocaleLowerCase('es-AR')}`,
      subtitle: subtitle + (groupBy === 'payment' || groupBy === 'delivery' ? ' · Solo ventas internas' : ''),
      columns: groupColumns(REPORT_GROUP_LABELS[groupBy],groupBy==='source'),
      rows: groupRows(groupReport(dataset, groupBy)),
    },
    {
      name: 'Origen de venta',
      title: 'Consolidado por origen de venta',
      subtitle,
      columns: groupColumns('Origen de venta',true),
      rows: groupRows(groupReport(dataset,'source')),
    },
    {
      name: 'Productos',
      title: 'Consolidado por producto',
      subtitle,
      columns: groupColumns('Producto'),
      rows: groupRows(groupReport(dataset, 'product')),
    },
    {
      name: 'Categorías',
      title: 'Consolidado por categoría',
      subtitle,
      columns: groupColumns('Categoría'),
      rows: groupRows(groupReport(dataset, 'category')),
    },
    {
      name: 'Medios de pago',
      title: 'Consolidado por método de pago',
      subtitle: subtitle + ' · Solo ventas internas',
      columns: groupColumns('Método de pago'),
      rows: groupRows(groupReport(dataset, 'payment')),
    },
    {
      name: 'Entregas',
      title: 'Consolidado por tipo de entrega',
      subtitle: subtitle + ' · Solo ventas internas',
      columns: groupColumns('Tipo de entrega'),
      rows: groupRows(groupReport(dataset, 'delivery')),
    },
  ];
}

const MARGIN_PIVOT_COLUMNS: ExportColumn[] = [
  { header: 'Fecha', key: 'fecha', width: 14 },
  { header: 'Pedido', key: 'pedido', width: 20 },
  { header: 'ID producto', key: 'productoId', width: 38 },
  { header: 'Producto', key: 'producto', width: 34 },
  { header: 'Categoría', key: 'categoria', width: 25 },
  { header: 'Origen categoría', key: 'fuenteCategoria', width: 34 },
  { header: 'Origen', key: 'origen', width: 14 },
  { header: 'Estado', key: 'estado', width: 16 },
  { header: 'Venta válida', key: 'valido', width: 14 },
  { header: 'Cantidad válida', key: 'cantidad', width: 17 },
  { header: 'Precio de venta/u.', key: 'unitario', width: 20 },
  { header: 'Ingreso productos', key: 'ingreso', width: 21 },
  { header: 'Costo ingredientes/u.', key: 'costoUnitario', width: 22 },
  { header: 'Costo total', key: 'costo', width: 20 },
  { header: 'Margen bruto', key: 'margen', width: 20 },
  { header: 'Margen %', key: 'margenPorcentaje', width: 15 },
  { header: 'Costo registrado', key: 'cobertura', width: 20 },
  { header: 'Fuente costo', key: 'fuente', width: 28 },
  { header: 'Es promoción', key: 'promocion', width: 15 },
];

const RAW_COLUMNS: ExportColumn[] = [
  { header: 'Período', key: 'periodo', width: 12 },
  { header: 'Año', key: 'anio', width: 8 },
  { header: 'Mes', key: 'mes', width: 8 },
  { header: 'Día', key: 'dia', width: 8 },
  { header: 'Hora', key: 'hora', width: 8 },
  { header: 'Fecha y hora pedido', key: 'fechaPedido', width: 24 },
  { header: 'ID pedido', key: 'pedidoId', width: 38 },
  { header: 'Código pedido', key: 'codigoPedido', width: 20 },
  { header: 'Estado', key: 'estado', width: 18 },
  { header: 'Venta válida', key: 'ventaValida', width: 14 },
  { header: 'Origen', key: 'origen', width: 14 },
  { header: 'ID cliente', key: 'clienteId', width: 38 },
  { header: 'Cliente', key: 'cliente', width: 28 },
  { header: 'Teléfono', key: 'telefono', width: 18 },
  { header: 'Email', key: 'email', width: 28 },
  { header: 'Tipo de entrega', key: 'entrega', width: 18 },
  { header: 'Dirección', key: 'direccion', width: 36 },
  { header: 'Latitud cliente', key: 'latitud', width: 16 },
  { header: 'Longitud cliente', key: 'longitud', width: 16 },
  { header: 'Distancia delivery km', key: 'distancia', width: 20 },
  { header: 'URL mapa', key: 'mapa', width: 42 },
  { header: 'Método de pago', key: 'pago', width: 18 },
  { header: 'Subtotal pedido', key: 'subtotalPedido', width: 18 },
  { header: 'Costo delivery pedido', key: 'deliveryPedido', width: 22 },
  { header: 'Total pedido', key: 'totalPedido', width: 18 },
  { header: 'Notas pedido', key: 'notasPedido', width: 36 },
  { header: 'Fecha aceptación', key: 'fechaAceptacion', width: 24 },
  { header: 'Fecha cancelación', key: 'fechaCancelacion', width: 24 },
  { header: 'Última actualización pedido', key: 'fechaActualizacion', width: 28 },
  { header: 'ID detalle', key: 'detalleId', width: 38 },
  { header: 'Fecha detalle', key: 'fechaDetalle', width: 24 },
  { header: 'ID producto', key: 'productoId', width: 38 },
  { header: 'Producto', key: 'producto', width: 34 },
  { header: 'ID categoría', key: 'categoriaId', width: 38 },
  { header: 'Categoría', key: 'categoria', width: 24 },
  { header: 'Origen categoría', key: 'fuenteCategoria', width: 34 },
  { header: 'Es promoción', key: 'promocion', width: 14 },
  { header: 'ID campaña descuento', key: 'campaniaId', width: 38 },
  { header: 'Campaña descuento', key: 'campaniaTitulo', width: 36 },
  { header: 'Descuento %', key: 'descuentoPorcentaje', width: 16 },
  { header: 'Precio original por unidad', key: 'precioOriginalUnitario', width: 24 },
  { header: 'Ahorro línea', key: 'ahorroLinea', width: 18 },
  { header: 'Cantidad', key: 'cantidad', width: 12 },
  { header: 'Precio unitario', key: 'precioUnitario', width: 18 },
  { header: 'Importe producto', key: 'importeProducto', width: 18 },
  { header: 'Costo ingredientes unitario', key: 'costoIngredientesUnitario', width: 25 },
  { header: 'Costo ingredientes total', key: 'costoIngredientesTotal', width: 24 },
  { header: 'Margen bruto producto', key: 'margenBrutoProducto', width: 24 },
  { header: 'Estado costo', key: 'estadoCosto', width: 18 },
  { header: 'Fuente costo', key: 'fuenteCosto', width: 26 },
  { header: 'Nota producto', key: 'notaProducto', width: 32 },
  { header: 'URL imagen producto', key: 'imagenProducto', width: 42 },
  { header: 'Cantidad pedidos imputable', key: 'pedidosImputables', width: 26 },
  { header: 'Delivery imputable', key: 'deliveryImputable', width: 20 },
  { header: 'Total venta imputable', key: 'totalImputable', width: 22 },
];

function getDateParts(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return { periodo: '', anio: null, mes: null, dia: null, hora: null };
  }

  const [anio,mes,dia]=businessDay(date).split('-').map(Number);
  return {periodo:businessDay(date).slice(0,7),anio,mes,dia,hora:businessHour(date)};
}

function buildRawRows(dataset: ReportDataset) {
  const itemsByOrder = new Map<string, ReportDataset['items']>();
  for (const item of dataset.items) {
    const rows = itemsByOrder.get(item.orderId) ?? [];
    rows.push(item);
    itemsByOrder.set(item.orderId, rows);
  }

  const rows: Record<string, CellValue>[] = [];

  for (const order of dataset.orders) {
    const orderItems = itemsByOrder.get(order.id) ?? [];
    const detailRows = orderItems.length ? orderItems : [null];
    const dateParts = getDateParts(order.createdAt);

    detailRows.forEach((item, itemIndex) => {
      const firstItem = itemIndex === 0;
      const itemTotal = item?.total ?? 0;

      rows.push({
        ...dateParts,
        fechaPedido: order.createdAt,
        pedidoId: order.id,
        codigoPedido: order.orderCode,
        estado: order.status,
        ventaValida: order.status === 'cancelado' ? 'No' : 'Sí',
        origen: order.source,
        clienteId: order.customerId,
        cliente: order.customerName,
        telefono: order.customerPhone,
        email: order.customerEmail,
        entrega: order.source==='pedidosya'?'pedidosya':order.deliveryMethod,
        direccion: order.address,
        latitud: order.customerLatitude,
        longitud: order.customerLongitude,
        distancia: order.deliveryDistanceKm,
        mapa: order.deliveryMapsUrl,
        pago: order.paymentPreference,
        subtotalPedido: order.subtotal,
        deliveryPedido: order.deliveryCost,
        totalPedido: order.total,
        notasPedido: order.notes,
        fechaAceptacion: order.acceptedAt,
        fechaCancelacion: order.cancelledAt,
        fechaActualizacion: order.updatedAt,
        detalleId: item?.id,
        fechaDetalle: item?.createdAt,
        productoId: item?.productId,
        producto: item?.productName,
        categoriaId: item?.categoryId,
        categoria: item?.categoryName ?? (item ? 'Sin dato de categoría' : null),
        fuenteCategoria: item ? (item.categoryNameSource === 'sale_snapshot' ? 'Registrada al vender'
          : item.categoryNameSource === 'current_catalog' ? 'Categoría actual (referencia)' : 'Sin dato') : null,
        promocion: item ? (item.isPromotion ? 'Sí' : 'No') : null,
        campaniaId: item?.discountCampaignId,
        campaniaTitulo: item?.discountCampaignTitle,
        descuentoPorcentaje: item?.discountPercent,
        precioOriginalUnitario: item?.originalUnitPrice,
        ahorroLinea: item && item.originalUnitPrice !== null && item.originalUnitPrice > item.unitPrice
          ? (item.originalUnitPrice - item.unitPrice) * item.quantity : null,
        cantidad: item?.quantity,
        precioUnitario: item?.unitPrice,
        importeProducto: item?.total,
        costoIngredientesUnitario: item?.unitCostSnapshot,
        costoIngredientesTotal: item?.totalCostSnapshot,
        margenBrutoProducto: order.status !== 'cancelado' && item?.totalCostSnapshot != null ? item.total - item.totalCostSnapshot : null,
        estadoCosto: item?.costSnapshotStatus ?? 'Sin captura',
        fuenteCosto: item?.costSnapshotSource ?? '',
        notaProducto: item?.note,
        imagenProducto: item?.imageUrl,
        pedidosImputables: firstItem ? 1 : 0,
        deliveryImputable: firstItem ? order.deliveryCost : 0,
        totalImputable: item
          ? itemTotal + (firstItem ? order.deliveryCost : 0)
          : order.total,
      });
    });
  }

  return rows;
}

function slugifyFile(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es-AR')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function buildWorkbookBytes(sheets: ExportSheet[], raw = false) {
  const entries: ZipEntry[] = [
    { name: '[Content_Types].xml', data: encoder.encode(contentTypesXml(sheets.length)) },
    { name: '_rels/.rels', data: encoder.encode(ROOT_RELS) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbookXml(sheets)) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRelsXml(sheets.length)) },
    { name: 'xl/styles.xml', data: encoder.encode(stylesXml()) },
    ...sheets.map((sheet, index) => ({
      name: `xl/worksheets/sheet${index + 1}.xml`,
      data: encoder.encode(raw || sheet.name === 'Margen pivote' ? rawSheetXml(sheet.columns, sheet.rows) : sheetXml(sheet)),
    })),
  ];

  return createStoredZip(entries);
}

function downloadWorkbook(bytes: Uint8Array, filename: string) {
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function buildRawReportWorkbookBytes(dataset: ReportDataset) {
  const rawSheet: ExportSheet = {
    name: 'Base cruda',
    title: '',
    subtitle: '',
    columns: RAW_COLUMNS,
    rows: buildRawRows(dataset),
  };

  return buildWorkbookBytes([rawSheet], true);
}

export function exportReportToExcel(params: {
  dataset: ReportDataset;
  filters: ReportFilters;
  groupBy: ReportGroupBy;
  businessName: string;
}) {
  const sheets = buildSheets(params.dataset, params.filters, params.groupBy, params.businessName);
  const bytes = buildWorkbookBytes(sheets);
  downloadWorkbook(
    bytes,
    `${slugifyFile(params.businessName) || 'reporte'}-${params.filters.from}-a-${params.filters.to}.xlsx`,
  );
}

export function exportProductMarginsToExcel(params: {
  dataset: ReportDataset;
  filters: ReportFilters;
  businessName: string;
}) {
  const sheets = buildSheets(params.dataset, params.filters, 'product', params.businessName)
    .filter(sheet => sheet.name === 'Rentabilidad' || sheet.name === 'Margen pivote');
  const bytes = buildWorkbookBytes(sheets);
  downloadWorkbook(
    bytes,
    `${slugifyFile(params.businessName) || 'reporte'}-margenes-${params.filters.from}-a-${params.filters.to}.xlsx`,
  );
}

export function exportRawDataToExcel(params: {
  dataset: ReportDataset;
  businessName: string;
}) {
  const bytes = buildRawReportWorkbookBytes(params.dataset);
  const today = businessDay(new Date());
  downloadWorkbook(
    bytes,
    `${slugifyFile(params.businessName) || 'reporte'}-base-cruda-${today}.xlsx`,
  );
}

/** Exportación simple reutilizable (sin transformar los datos financieros de origen). */
export function exportSimpleTableToExcel(params: {
  filename: string;
  sheetName: string;
  columns: { header: string; key: string; width: number; kind?: CellKind }[];
  rows: Record<string, CellValue>[];
}) {
  const sheet: ExportSheet = {
    name: params.sheetName,
    title: '',
    subtitle: '',
    columns: params.columns,
    rows: params.rows,
  };
  const filename = params.filename.endsWith('.xlsx') ? params.filename : params.filename + '.xlsx';
  downloadWorkbook(buildWorkbookBytes([sheet], true), filename);
}
