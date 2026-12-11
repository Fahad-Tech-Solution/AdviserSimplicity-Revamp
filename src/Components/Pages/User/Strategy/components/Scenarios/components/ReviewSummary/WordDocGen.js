import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  ImageRun,
  PageNumber,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { message } from "antd";
import { saveAs } from "file-saver";
import denaroLogoUrl from "../../../../../../../../assets/image/Denaro_Wealth_Logo.png";
import { buildReviewSummaryData } from "./reviewSummaryDocuments.js";

const PAGE_WIDTH = 12240;
const CONTENT_WIDTH = 8640;
const NAVY = "1A3A6B";
const GRID = "CCCCCC";
const FONT = "Segoe UI Light";
const CURRENCY = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  maximumFractionDigits: 0,
});
const CURRENCY_DECIMALS = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const toAmount = (value) => {
  const parsed = Number(String(value ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};

const joinList = (items) => {
  const list = items.filter(Boolean);
  if (list.length <= 1) return list[0] || "";
  if (list.length === 2) return `${list[0]} and ${list[1]}`;
  return `${list.slice(0, -1).join(", ")}, and ${list[list.length - 1]}`;
};

const ageFromDob = (value) => {
  if (!value) return 0;
  const birth = new Date(value);
  if (Number.isNaN(birth.getTime())) return 0;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  if (
    today.getMonth() < birth.getMonth() ||
    (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())
  ) {
    age -= 1;
  }
  return Math.max(0, age);
};

const prepareReviewData = (reviewData = {}) => {
  const prepared = structuredClone(reviewData);
  ["client", "partner"].forEach((key) => {
    const salarySacrifice =
      prepared.superannuationDetails?.[key]?.ssPersonalConcessional;
    const proposed = prepared.taxPlanningDetails?.[key]?.deductions?.proposed;
    if (proposed && toAmount(salarySacrifice) > 0) {
      proposed.salarySacrifice = salarySacrifice;
    }
  });
  const pensionPersonal = prepared.agePensionDetails?.personalDetails;
  if (pensionPersonal) {
    const clientAge = ageFromDob(prepared.personalDetails?.client?.DOB);
    const partnerAge = ageFromDob(prepared.personalDetails?.partner?.DOB);
    if (clientAge) pensionPersonal.clientAge = clientAge;
    if (partnerAge) pensionPersonal.partnerAge = partnerAge;
  }
  const homeLoan = toAmount(prepared.personalDetails?.homeLoanTotal);
  if (homeLoan > 0 && prepared.loanSimulatorDetails?.loanSetup) {
    prepared.loanSimulatorDetails.loanSetup.homeLoanTotal = homeLoan;
  }
  const property = prepared.agePensionDetails?.investmentPropertyAndOtherAssets;
  const rentalIncome = toAmount(property?.rentalIncome);
  const otherIncome = toAmount(
    prepared.agePensionDetails?.income?.client?.otherIncome,
  );
  const clientIncome = prepared.taxPlanningDetails?.client?.incomeSources;
  if (clientIncome) {
    ["current", "proposed"].forEach((side) => {
      if (!clientIncome[side]) return;
      if (rentalIncome > 0) clientIncome[side].rental = rentalIncome;
      if (otherIncome > 0) clientIncome[side].otherInc = otherIncome;
    });
  }
  return prepared;
};

const asPercent = (value, fallback = "5%") => {
  const raw = String(value ?? "").trim();
  if (!raw) return fallback;
  return raw.includes("%") ? raw : `${raw}%`;
};

const display = (value) =>
  value === null || value === undefined || String(value).trim() === ""
    ? "—"
    : String(value);

const money = (value) => {
  const parsed = Number(String(value ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed) ? CURRENCY.format(parsed) : display(value);
};

const signedDifference = (current, proposed, options = {}) => {
  const format = options.format || money;
  const decimals = options.decimals ?? 0;
  const difference = (Number(current) || 0) - (Number(proposed) || 0);
  if (!Number.isFinite(difference)) return "—";
  const factor = 10 ** decimals;
  const rounded = Math.round(difference * factor) / factor;
  if (rounded === 0) return "—";
  return `${rounded > 0 ? "+" : "-"}${format(Math.abs(rounded))}`;
};

const moneyWithDecimals = (value) => {
  const parsed = Number(String(value ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed)
    ? CURRENCY_DECIMALS.format(parsed)
    : display(value);
};

const signedAmountColor = (value) => {
  const text = String(value ?? "").trim();
  if (!text || text === "—" || text === "-") return undefined;
  const negative = /^[(−-]/.test(text);
  const amount = Number(text.replace(/[^0-9.-]/g, ""));
  if (negative || amount < 0) return "B91C1C";
  if (text.startsWith("+") || amount > 0) return "15803D";
  return undefined;
};

const border = {
  top: { style: BorderStyle.SINGLE, size: 4, color: GRID },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: GRID },
  left: { style: BorderStyle.SINGLE, size: 4, color: GRID },
  right: { style: BorderStyle.SINGLE, size: 4, color: GRID },
};

const makeCell = (value, width, options = {}) =>
  new TableCell({
    width: { size: width, type: WidthType.DXA },
    columnSpan: options.columnSpan,
    borders: options.noBorder ? undefined : border,
    shading: options.fill
      ? { type: ShadingType.CLEAR, color: "auto", fill: options.fill }
      : undefined,
    margins: {
      top: options.padding ?? 70,
      bottom: options.padding ?? 70,
      left: options.padding ?? 100,
      right: options.padding ?? 100,
    },
    children: [
      new Paragraph({
        alignment: options.align ?? AlignmentType.LEFT,
        spacing: { before: 0, after: 0 },
        children: (
          options.allowEmpty && String(value ?? "").trim() === ""
            ? ""
            : display(value)
        )
          .split("\n")
          .map(
            (line, index) =>
              new TextRun({
                text: line,
                break: index > 0 ? 1 : undefined,
                font: FONT,
                size: options.size ?? 20,
                bold: options.bold,
                color: options.color ?? (options.header ? "FFFFFF" : "404040"),
              }),
          ),
      }),
    ],
  });

const makeHeaderCell = (value, width, align = AlignmentType.CENTER, options = {}) =>
  makeCell(value, width, {
    fill: NAVY,
    header: true,
    bold: true,
    align,
    size: options.size ?? 19,
    padding: options.padding,
  });

const makeTable = (headers, rows, widths, options = {}) => {
  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: headers.map((header, index) =>
      makeHeaderCell(
        header,
        widths[index],
        options.headerAlign?.[index] ?? AlignmentType.CENTER,
        { size: options.headerSize, padding: options.padding },
      ),
    ),
  });
  const dataRows = rows.map(
    (row, rowIndex) =>
      new TableRow({
        cantSplit: true,
        children: row.map((value, index) => {
          const content =
            value && typeof value === "object" ? value : { text: value };
          const cellOptions = options.cellOptions?.(row, rowIndex, index) || {};
          return makeCell(content.text, content.width || widths[index], {
            fill: rowIndex % 2 === 1 ? "F9FAFB" : "FFFFFF",
            size: options.size ?? 18,
            align: options.align?.[index] ?? AlignmentType.LEFT,
            padding: options.padding,
            ...cellOptions,
            ...content,
          });
        }),
      }),
  );
  return new Table({
    width: {
      size: widths.reduce((total, width) => total + width, 0),
      type: WidthType.DXA,
    },
    layout: options.fixed ? TableLayoutType.FIXED : undefined,
    columnWidths: widths,
    rows: [headerRow, ...dataRows],
  });
};

const bodyParagraph = (text, options = {}) =>
  new Paragraph({
    alignment: options.align ?? AlignmentType.JUSTIFIED,
    spacing: {
      before: options.before ?? 0,
      after: options.after ?? 100,
      line: 276,
    },
    children: [
      new TextRun({
        text: display(text),
        font: FONT,
        size: options.size ?? 22,
        bold: options.bold,
        italics: options.italics,
        color: options.color ?? "404040",
      }),
    ],
  });

const sectionHeading = (text, options = {}) =>
  new Paragraph({
    keepNext: true,
    spacing: { before: options.before ?? 180, after: 60 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 5, color: "C7D3E2" },
    },
    children: [
      new TextRun({
        text,
        font: FONT,
        size: 28,
        bold: true,
        color: NAVY,
      }),
    ],
  });

const subHeading = (text) =>
  new Paragraph({
    keepNext: true,
    spacing: { before: 180, after: 80 },
    children: [
      new TextRun({
        text,
        font: FONT,
        size: 24,
        bold: true,
        color: NAVY,
      }),
    ],
  });

const groupedBarChart = (series, legend, colors) => {
  if (!series.length) return null;
  const canvas = window.document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 330;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to create the Word document chart.");

  const width = canvas.width;
  const height = canvas.height;
  const padding = { top: 28, right: 24, bottom: 42, left: 80 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const maxValue = Math.max(1, ...series.flatMap((item) => item.values)) * 1.15;
  const groupWidth = chartWidth / series.length;
  const barWidth = Math.max(4, Math.min(20, groupWidth * 0.32));
  const gap = 3;

  context.fillStyle = "#FFFFFF";
  context.fillRect(0, 0, width, height);
  context.font = "13px Arial";
  context.textAlign = "right";
  context.textBaseline = "middle";
  for (let tick = 0; tick <= 4; tick += 1) {
    const ratio = tick / 4;
    const y = padding.top + chartHeight * ratio;
    const amount = maxValue * (1 - ratio);
    context.strokeStyle = tick === 4 ? "#E5E7EB" : "#EEF1F5";
    context.lineWidth = 1;
    context.setLineDash(tick > 0 && tick < 4 ? [4, 4] : []);
    context.beginPath();
    context.moveTo(padding.left, y);
    context.lineTo(width - padding.right, y);
    context.stroke();
    context.setLineDash([]);
    context.fillStyle = "#8B929B";
    context.fillText(
      amount >= 1_000_000
        ? `$${(amount / 1_000_000).toFixed(1)}M`
        : amount >= 1_000
          ? `$${Math.round(amount / 1_000)}K`
          : "$0",
      padding.left - 8,
      y,
    );
  }

  const labeledYears = yearLabelIndexes(series.length);
  series.forEach((item, index) => {
    const center = padding.left + groupWidth * (index + 0.5);
    const totalBars = item.values.length;
    const start = center - (totalBars * barWidth + (totalBars - 1) * gap) / 2;
    item.values.forEach((value, valueIndex) => {
      const barHeight = Math.max(0, value / maxValue) * chartHeight;
      context.fillStyle = colors[valueIndex];
      context.fillRect(
        start + valueIndex * (barWidth + gap),
        padding.top + chartHeight - barHeight,
        barWidth,
        barHeight,
      );
    });
    if (!labeledYears.has(index)) return;
    context.fillStyle = "#8B929B";
    context.font = "12px Arial";
    context.textAlign = "center";
    context.fillText(item.label, center, height - 19);
  });
  context.fillStyle = "#6B7280";
  context.font = "600 12px Arial";
  context.textAlign = "center";
  context.fillText("Year", width / 2, height - 3);

  const legendWidth = Math.min(
    220,
    Math.max(152, ...legend.map((label) => label.length * 7 + 34)),
  );
  const legendHeight = legend.length * 22 + 16;
  const legendX = width - padding.right - legendWidth;
  const legendY = padding.top;
  context.fillStyle = "rgba(255,255,255,0.96)";
  context.fillRect(legendX, legendY, legendWidth, legendHeight);
  context.strokeStyle = "#E5E7EB";
  context.strokeRect(legendX, legendY, legendWidth, legendHeight);
  legend.forEach((label, index) => {
    context.fillStyle = colors[index];
    context.fillRect(legendX + 10, legendY + 10 + index * 22, 12, 10);
    context.fillStyle = "#374151";
    context.font = "12px Arial";
    context.textAlign = "left";
    context.fillText(label, legendX + 29, legendY + 19 + index * 22);
  });

  const base64 = canvas.toDataURL("image/png").split(",")[1];
  const binary = window.atob(base64);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
};

const chartParagraph = (data, size) =>
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 80, after: 160 },
    children: [
      new ImageRun({
        data,
        transformation: {
          width: size?.width || 590,
          height: size?.height || 216,
        },
      }),
    ],
  });

const yearLabelIndexes = (count) => {
  const step = 3;
  const indexes = new Set();
  if (!count) return indexes;
  for (let index = 0; index < count; index += step) indexes.add(index);
  const last = count - 1;
  const previous = [...indexes].filter((index) => index < last).at(-1);
  if (previous != null && last - previous < step) indexes.delete(previous);
  indexes.add(0);
  indexes.add(last);
  return indexes;
};

const niceAxis = (maxValue) => {
  const padded = Math.max(maxValue, 1) * 1.08;
  const roughStep = padded / 4;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const normalized = roughStep / magnitude;
  const nice = [1, 2, 2.5, 5, 10].find((value) => normalized <= value) || 10;
  const step = nice * magnitude;
  return { max: Math.ceil(padded / step) * step, step };
};

const axisMoney = (value) => {
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    const digits = millions >= 10 || Number.isInteger(millions) ? 0 : 1;
    return `$${millions.toFixed(digits)}M`;
  }
  return `$${Math.round(value).toLocaleString("en-AU")}`;
};

const canvasImage = (canvas) => {
  const base64 = canvas.toDataURL("image/png").split(",")[1];
  const binary = window.atob(base64);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
};

const stackedCashflowChart = (rows) => {
  if (!rows.length) return null;
  const canvas = window.document.createElement("canvas");
  canvas.width = 1240;
  canvas.height = 520;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to create the Word document chart.");

  const width = canvas.width;
  const height = canvas.height;
  const padding = { top: 24, right: 18, bottom: 92, left: 118 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const points = rows.map((row) => ({
    year: String(row.financialYear),
    drawdown: Number(row.annualPayment) || 0,
    pension: Number(row.agePension) || 0,
    otherInvestments: Number(row.otherInvestments) || 0,
    expenses: Number(row.livingExpenses) || 0,
  }));
  const peak = Math.max(
    1,
    ...points.map((point) =>
      Math.max(
        point.drawdown + point.pension + point.otherInvestments,
        point.expenses,
      ),
    ),
  );
  const { max, step } = niceAxis(peak);
  const tickCount = Math.max(1, Math.round(max / step));
  const ticks = Array.from(
    { length: tickCount + 1 },
    (_, index) => index * step,
  );
  const yOf = (value) =>
    padding.top + chartHeight * (1 - Math.max(0, Math.min(value, max)) / max);
  const groupWidth = chartWidth / points.length;
  const barWidth = Math.max(4, groupWidth * 0.78);

  context.fillStyle = "#FFFFFF";
  context.fillRect(0, 0, width, height);
  context.font = "20px Arial";
  context.textAlign = "right";
  context.textBaseline = "middle";
  ticks.forEach((value) => {
    const y = yOf(value);
    context.strokeStyle = "#F1F5F9";
    context.lineWidth = 1;
    context.setLineDash(value === 0 ? [] : [4, 4]);
    context.beginPath();
    context.moveTo(padding.left, y);
    context.lineTo(width - padding.right, y);
    context.stroke();
    context.setLineDash([]);
    context.fillStyle = "#64748B";
    context.fillText(axisMoney(value), padding.left - 12, y);
  });

  points.forEach((point, index) => {
    const x = padding.left + groupWidth * (index + 0.5) - barWidth / 2;
    const drawdownHeight = (point.drawdown / max) * chartHeight;
    const pensionHeight = (point.pension / max) * chartHeight;
    const otherHeight = (point.otherInvestments / max) * chartHeight;
    const base = yOf(0);
    context.fillStyle = "#2563EB";
    context.fillRect(x, base - drawdownHeight, barWidth, drawdownHeight);
    context.fillStyle = "#22C55E";
    context.fillRect(
      x,
      base - drawdownHeight - pensionHeight,
      barWidth,
      pensionHeight,
    );
    context.fillStyle = "#7B3AEC";
    context.fillRect(
      x,
      base - drawdownHeight - pensionHeight - otherHeight,
      barWidth,
      otherHeight,
    );
  });

  if (points.some((point) => point.expenses > 0)) {
    context.strokeStyle = "#DC2626";
    context.lineWidth = 4;
    context.lineJoin = "round";
    context.setLineDash([8, 7]);
    context.beginPath();
    points.forEach((point, index) => {
      const x = padding.left + groupWidth * (index + 0.5);
      const y = yOf(point.expenses);
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.stroke();
    context.setLineDash([]);
  }

  context.fillStyle = "#64748B";
  context.textAlign = "center";
  context.textBaseline = "top";
  let yearFont = 18;
  context.font = `${yearFont}px Arial`;
  while (
    yearFont > 12 &&
    context.measureText("0000").width > groupWidth * 0.96
  ) {
    yearFont -= 1;
    context.font = `${yearFont}px Arial`;
  }
  const labeledYears = yearLabelIndexes(points.length);
  points.forEach((point, index) => {
    if (!labeledYears.has(index)) return;
    context.fillText(
      point.year,
      padding.left + groupWidth * (index + 0.5),
      height - padding.bottom + 12,
    );
  });

  const legendItems = [
    { label: "ABP Drawdown", color: "#2563EB", kind: "bar" },
    { label: "Age Pension", color: "#22C55E", kind: "bar" },
    { label: "Other Investments", color: "#7B3AEC", kind: "bar" },
    { label: "Living Expenses", color: "#DC2626", kind: "line" },
  ];
  context.font = "18px Arial";
  context.textBaseline = "middle";
  const swatch = 16;
  const legendGap = 28;
  const itemWidths = legendItems.map(
    (item) => swatch + 8 + context.measureText(item.label).width,
  );
  const legendWidth =
    itemWidths.reduce((total, itemWidth) => total + itemWidth, 0) +
    legendGap * (legendItems.length - 1);
  let legendX = Math.max(padding.left, (width - legendWidth) / 2);
  const legendY = height - 24;
  legendItems.forEach((item, index) => {
    if (item.kind === "bar") {
      context.fillStyle = item.color;
      context.fillRect(legendX, legendY - 6, swatch, 12);
    } else {
      context.strokeStyle = item.color;
      context.lineWidth = 3;
      context.setLineDash([5, 4]);
      context.beginPath();
      context.moveTo(legendX, legendY);
      context.lineTo(legendX + swatch, legendY);
      context.stroke();
      context.setLineDash([]);
    }
    context.fillStyle = "#334155";
    context.textAlign = "left";
    context.fillText(item.label, legendX + swatch + 8, legendY);
    legendX += itemWidths[index] + legendGap;
  });

  return canvasImage(canvas);
};

const pensionBalanceChart = (projection) => {
  const source = projection?.chartData?.length
    ? projection.chartData
    : projection?.rows || [];
  if (!source.length) return null;

  const points = source.map((row, index) => {
    const rawLabel = String(row.yearLabel || row.year || "");
    return {
      label: rawLabel.startsWith("Yr") ? rawLabel : `Yr ${index + 1}`,
      minimum: Number(row.minimumBalance ?? row.openingBalance) || 0,
      calculated:
        Number(
          row.calculatedBalance ??
            row.balance ??
            row.closingBalance ??
            row.openingBalance,
        ) || 0,
    };
  });
  const paired =
    projection?.chartMode === "expenses" ||
    points.some((point) => Math.abs(point.minimum - point.calculated) > 1);
  const last = (projection?.rows || source).at(-1);
  const closing = Number(last?.closingBalance ?? last?.balance) || 0;
  const exhausted = closing <= 1;
  const age = last?.age ?? "—";
  const note = exhausted
    ? `⚠️ Exhausted at age ${age}`
    : `Remaining ${axisMoney(closing)} at age ${age}`;

  const canvas = window.document.createElement("canvas");
  canvas.width = 1240;
  canvas.height = 500;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to create the Word document chart.");

  const width = canvas.width;
  const height = canvas.height;
  const padding = { top: 24, right: 18, bottom: 86, left: 148 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const peak = Math.max(
    1,
    ...points.map((point) => Math.max(point.minimum, point.calculated)),
  );
  const { max, step } = niceAxis(peak);
  const tickCount = Math.max(1, Math.round(max / step));
  const ticks = Array.from(
    { length: tickCount + 1 },
    (_, index) => index * step,
  );
  const yOf = (value) =>
    padding.top + chartHeight * (1 - Math.max(0, Math.min(value, max)) / max);
  const groupWidth = chartWidth / points.length;
  const barWidth = Math.max(3, groupWidth * (paired ? 0.34 : 0.62));
  const gap = Math.max(2, groupWidth * 0.08);

  context.fillStyle = "#FFFFFF";
  context.fillRect(0, 0, width, height);
  context.font = "20px Arial";
  context.textAlign = "right";
  context.textBaseline = "middle";
  ticks.forEach((value) => {
    const y = yOf(value);
    context.strokeStyle = "#F1F5F9";
    context.lineWidth = 1;
    context.setLineDash(value === 0 ? [] : [4, 4]);
    context.beginPath();
    context.moveTo(padding.left, y);
    context.lineTo(width - padding.right, y);
    context.stroke();
    context.setLineDash([]);
    context.fillStyle = "#64748B";
    context.fillText(axisMoney(value), padding.left - 12, y);
  });

  points.forEach((point, index) => {
    const center = padding.left + groupWidth * (index + 0.5);
    const series = paired
      ? [
          {
            value: point.minimum,
            color: "#22C55E",
            x: center - gap / 2 - barWidth,
          },
          { value: point.calculated, color: "#2B3A5E", x: center + gap / 2 },
        ]
      : [
          {
            value: point.calculated || point.minimum,
            color: "#22C55E",
            x: center - barWidth / 2,
          },
        ];
    series.forEach((bar) => {
      const barHeight = (bar.value / max) * chartHeight;
      context.fillStyle = bar.color;
      context.fillRect(bar.x, yOf(0) - barHeight, barWidth, barHeight);
    });
  });

  context.fillStyle = "#64748B";
  context.textAlign = "center";
  context.textBaseline = "top";
  let yearFont = 18;
  context.font = `${yearFont}px Arial`;
  while (
    yearFont > 12 &&
    context.measureText("Yr 00").width > groupWidth * 0.98
  ) {
    yearFont -= 1;
    context.font = `${yearFont}px Arial`;
  }
  const labeledYears = yearLabelIndexes(points.length);
  points.forEach((point, index) => {
    if (!labeledYears.has(index)) return;
    context.fillText(
      point.label,
      padding.left + groupWidth * (index + 0.5),
      height - padding.bottom + 12,
    );
  });

  context.fillStyle = exhausted ? "#DC2626" : "#15803D";
  context.font = "bold 22px Arial";
  context.textBaseline = "middle";
  context.fillText(note, width / 2, height - 22);

  return canvasImage(canvas);
};

const makeTaxRows = ({ current, proposed }) => {
  const saving = current.totalTaxIncSuper - proposed.totalTaxIncSuper;
  const currentIncome = current.incomeBreakdown;
  const proposedIncome = proposed.incomeBreakdown;
  const currentDeductions = current.deductionBreakdown;
  const proposedDeductions = proposed.deductionBreakdown;
  const currentRate =
    current.taxable > 0 ? (current.totalTax / current.taxable) * 100 : 0;
  const proposedRate =
    proposed.taxable > 0 ? (proposed.totalTax / proposed.taxable) * 100 : 0;
  const rows = [
    [
      "Gross Salary",
      money(currentIncome.salary),
      money(proposedIncome.salary),
      signedDifference(currentIncome.salary, proposedIncome.salary),
    ],
  ];
  [
    ["biz", "Business Income"],
    ["centrelink", "Centrelink / Pension Income"],
    ["rental", "Rental Income"],
    ["interest", "Interest Income"],
    ["div", "Dividends"],
    ["other", "Other Income"],
    ["cgt", "Capital Gains"],
    ["frank", "Franking Credits"],
  ].forEach(([key, label]) => {
    const currentValue = Number(currentIncome[key]) || 0;
    const proposedValue = Number(proposedIncome[key]) || 0;
    if (currentValue || proposedValue) {
      rows.push([
        label,
        money(currentValue),
        money(proposedValue),
        signedDifference(currentValue, proposedValue),
      ]);
    }
  });
  rows.push(
    [
      "Salary Sacrifice / Concessional Contribution",
      money(currentDeductions.ss),
      money(proposedDeductions.ss),
      signedDifference(currentDeductions.ss, proposedDeductions.ss),
    ],
    [
      "Taxable Income",
      money(current.taxable),
      money(proposed.taxable),
      signedDifference(current.taxable, proposed.taxable),
    ],
    [
      "Income Tax (Basic)",
      money(current.baseTax),
      money(proposed.baseTax),
      signedDifference(current.baseTax, proposed.baseTax),
    ],
    [
      "Medicare Levy (2%)",
      money(current.medicare),
      money(proposed.medicare),
      signedDifference(current.medicare, proposed.medicare),
    ],
    [
      "Less LITO",
      `−${money(current.lito)}`,
      `−${money(proposed.lito)}`,
      signedDifference(current.lito, proposed.lito),
    ],
    [
      "Personal Tax Payable",
      money(current.totalTax),
      money(proposed.totalTax),
      signedDifference(current.totalTax, proposed.totalTax),
    ],
    [
      "Super Contributions Tax (15%)",
      money(current.superTax),
      money(proposed.superTax),
      signedDifference(current.superTax, proposed.superTax),
    ],
    [
      "Total Tax (Personal + Super)",
      money(current.totalTaxIncSuper),
      money(proposed.totalTaxIncSuper),
      signedDifference(current.totalTaxIncSuper, proposed.totalTaxIncSuper),
    ],
    [
      "Effective Tax Rate",
      `${currentRate.toFixed(1)}%`,
      `${proposedRate.toFixed(1)}%`,
      signedDifference(currentRate, proposedRate, {
        decimals: 1,
        format: (value) => `${Number(value).toFixed(1)}%`,
      }),
    ],
    [
      "Estimated Tax Saving",
      "",
      "",
      signedDifference(current.totalTaxIncSuper, proposed.totalTaxIncSuper),
    ],
  );
  return { rows, saving };
};

const addSuperProjection = (children, projection) => {
  if (!projection.chart?.length || !projection.table?.length) return;
  if (projection.name) children.push(subHeading(projection.name));

  const chart = groupedBarChart(
    projection.chart.map((row) => ({
      label: row.year,
      values: [row.withStrategy, row.minimumSG],
    })),
    ["With Contributions", "Without Contributions"],
    ["#22c55e", "#2b3a5e"],
  );
  if (chart) children.push(chartParagraph(chart));
  children.push(subHeading("Superannuation Projection — Year-by-Year"));

  const columns = [
    "Yr",
    "Opening",
    "SG",
    "Sal. Sacrifice",
    "NCC",
    "Earnings",
    "Tax",
    "Closing (With)",
    "Closing (Without)",
    "Difference",
  ];
  const widths = [500, 930, 680, 950, 680, 850, 700, 1050, 1150, 1150];
  const rows = projection.table.map((row) => [
    row.year,
    row.openingBalance,
    row.sg,
    row.salarySacrifice,
    row.ncc,
    row.earnings,
    row.contribTax,
    row.closingWith,
    row.closingWithout,
    signedDifference(
      toAmount(row.closingWith),
      toAmount(row.closingWithout),
    ),
  ]);
  children.push(
    makeTable(columns, rows, widths, {
      size: 16,
      align: Array(columns.length).fill(AlignmentType.RIGHT),
      headerAlign: Array(columns.length).fill(AlignmentType.CENTER),
      cellOptions: (_row, _rowIndex, column) =>
        column === 0
          ? { bold: true, align: AlignmentType.CENTER }
          : column === 5
            ? { color: "15803D" }
            : column === 6
              ? { color: "B91C1C" }
              : column === 7
                ? { bold: true, color: "1D4ED8" }
                : column === 9
                  ? {
                      bold: true,
                      color:
                        signedAmountColor(rows[_rowIndex]?.[9]) || "404040",
                    }
                  : {},
    }),
  );
};

const ACTION_POINTS = {
  income: {
    on: "Yes",
    // icon: "💼",
    icon: "",
    title: "Income changed",
    prompt:
      "Review contribution capacity, cashflow, tax position and any salary-sacrifice arrangements in light of the change in income.",
  },
  employment: {
    on: "Yes",
    icon: "",
    // icon: "🔑",
    title: "Condition of release",
    prompt:
      "Client or partner aged 60+ may have met a condition of release — consider commencing an Account-Based Pension for tax-free earnings and tax-free pension payments after age 60.",
  },
  health: {
    on: "Yes",
    icon: "",
    // icon: "🩺",
    title: "Critical strategy review",
    prompt:
      "Consider terminal-illness early super access and Trauma / TPD / Income Protection claims, and review life cover, beneficiary nominations, Will, EPOA and estate planning.",
  },
  dependants: {
    on: "Yes",
    icon: "",
    // icon: "👪",
    title: "Dependants changed",
    prompt:
      "Review insurance needs, beneficiary nominations and estate-planning documents to reflect the change in dependants.",
  },
  goals: {
    on: "Yes",
    icon: "",
    // icon: "🎯",
    title: "Goals changed",
    prompt:
      "Reconfirm objectives, time horizon and risk profile before updating the investment and retirement strategy.",
  },
  incomeNeed: {
    on: "Yes",
    icon: "",
    // icon: "💵",
    title: "More income required",
    prompt:
      "Review drawdown levels, pension payments and income-focused investment options to meet the additional income need.",
  },
  happyWithInvestments: {
    on: "No",
    // icon: "🔄",
    icon: "",
    title: "Investment review",
    prompt:
      "Client is not satisfied with current investments — review the portfolio against risk profile, objectives and current positioning.",
  },
  insurance: {
    on: "No",
    // icon: "🛡️",
    icon: "",
    title: "Insurance review",
    prompt:
      "Reassess cover type, sum insured, premium structure and beneficiary nominations.",
  },
  address: {
    on: "Yes",
    // icon: "🏠",
    icon: "",
    title: "Downsizer opportunity",
    prompt:
      "If aged 55+, consider contributing up to $300,000 each to super from the sale of a 10-year-held home — confirm the 90-day settlement deadline.",
  },
  inheritance: {
    on: "Yes",
    // icon: "🎁",
    icon: "",
    title: "Inheritance planning",
    prompt:
      "An inheritance is expected within 12 months — plan for contribution caps, investment of the proceeds and any estate-planning updates.",
  },
  lifestyleSpending: {
    on: "Yes",
    // icon: "🚗",
    icon: "",
    title: "Lifestyle expense",
    prompt:
      "Funds are needed for a car, renovations or holiday — plan the withdrawal, its timing and the impact on the retirement projection.",
  },
  homeLoan: {
    on: "Yes",
    // icon: "💳",
    icon: "",
    title: "Debt-reduction strategy",
    prompt:
      "Consider an ABP drawdown (aged 65+) or Transition-to-Retirement (aged 60–64) using tax-free pension income to accelerate loan repayment.",
  },
  extraSuper: {
    on: "No",
    // icon: "📈",
    icon: "",
    title: "Additional contributions",
    prompt:
      "Consider salary sacrifice or personal concessional contributions (taxed at 15%), plus carry-forward of any unused concessional cap.",
  },
};

const ageStrategyPoints = (name, age) => {
  if (!age || age <= 0) return [];
  const points = [];
  if (age >= 55 && age <= 59) {
    points.push({
      // icon: "🌱",
      icon: "",
      title: `Pre-retirement planning — ${name} (55–59)`,
      prompt:
        "Preservation age is 60. Focus on building super through salary sacrifice or personal concessional contributions (taxed at 15%) and carry-forward of any unused cap, and on reducing non-deductible debt ahead of retirement. A downsizer contribution of up to $300,000 each is available from age 55 if a 10-year-held home is sold.",
    });
  }
  if (age >= 60 && age <= 64) {
    points.push({
      // icon: "⏱️",
      icon: "",
      title: `Transition to Retirement — ${name} (60–64)`,
      prompt:
        "If still working, a Transition-to-Retirement pension can supplement income or support contribution strategies; if employment has ceased, a full condition of release may be met, allowing an Account-Based Pension with tax-free earnings and tax-free pension payments after age 60.",
    });
  }
  if (age >= 65 && age <= 73) {
    points.push({
      // icon: "♻️",
      icon: "",
      title: `Recontribution strategy — ${name} (65–73)`,
      prompt:
        "A condition of release is automatically met at 65. Consider a withdrawal-and-recontribution to reduce the taxable component of super for estate-planning and death-benefits tax.",
    });
  }
  if (age === 74) {
    points.push({
      // icon: "⌛",
      icon: "",
      title: `Final bring-forward year — ${name} (74)`,
      prompt:
        "Last year to use the non-concessional bring-forward (up to $390,000) before contributions cease at age 75 — confirm available cap space and total-super-balance eligibility.",
    });
  }
  if (age >= 66 && age <= 68) {
    points.push({
      // icon: "🏦",
      icon: "",
      title: `Age Pension eligibility — ${name} (approaching/at 67)`,
      prompt:
        "Complete an Age Pension eligibility assessment; if not eligible on the income or assets test, consider the Commonwealth Seniors Health Card (CSHC).",
    });
  }
  if (age >= 75) {
    points.push({
      // icon: "📋",
      icon: "",
      title: `Post-contribution phase — ${name} (75+)`,
      prompt:
        "Voluntary concessional and non-concessional contributions are no longer available (a downsizer contribution aside). Focus shifts to pension drawdown management, estate planning and death-benefits tax, and aged-care considerations.",
    });
  }
  return points;
};

const appendActionPoints = (children, questions, people) => {
  const answerPoints = (questions || [])
    .map((question) => {
      const rule = ACTION_POINTS[question.key];
      return rule && question.answer === rule.on ? rule : null;
    })
    .filter(Boolean);
  const agePoints = (people || []).flatMap((person) =>
    ageStrategyPoints(person.name, person.age),
  );
  children.push(subHeading("Action Points — Strategies to Consider"));
  if (!answerPoints.length && !agePoints.length) {
    children.push(
      bodyParagraph(
        "No strategy prompts were triggered by the review responses or the client’s age. The full question-by-question prompt matrix is included in the Review Prompt Guide at the end of this document.",
      ),
    );
    return;
  }
  children.push(
    bodyParagraph(
      "Based on the responses recorded above and the client’s age, the following strategies are flagged for consideration. Each is a decision aid only and must be assessed against the client’s full circumstances, contribution caps and eligibility before any recommendation is made.",
    ),
  );
  const pointRows = (points) =>
    points.map((point) => [`${point.icon}  ${point.title}`, point.prompt]);
  if (answerPoints.length) {
    children.push(
      makeTable(
        ["Action point", "Strategy to consider"],
        pointRows(answerPoints),
        [3000, 5640],
        {
          cellOptions: (_row, _rowIndex, column) =>
            column === 0 ? { bold: true, color: NAVY } : {},
        },
      ),
    );
  }
  if (agePoints.length) {
    children.push(
      bodyParagraph(
        "Age-based strategies (triggered automatically from date of birth)",
        { bold: true, before: 120 },
      ),
      makeTable(
        ["Action point", "Strategy to consider"],
        pointRows(agePoints),
        [3000, 5640],
        {
          cellOptions: (_row, _rowIndex, column) =>
            column === 0 ? { bold: true, color: NAVY } : {},
        },
      ),
    );
  }
};

const chartLabels = (rows, labelOf) =>
  rows.map((row, index) =>
    rows.length > 16 && index % 5 !== 0 ? "" : labelOf(row, index),
  );

const appendRetirementSection = (children, summary, reviewData) => {
  const retirement = summary.retirementProjections || {};
  const cashflow = retirement.cashflow;
  const people = [
    retirement.client ? { key: "client", projection: retirement.client } : null,
    retirement.partner
      ? { key: "partner", projection: retirement.partner }
      : null,
  ].filter((person) => person?.projection?.rows?.length);
  if (!cashflow?.rows?.length && !people.length) return;

  const details = reviewData?.retirementAdequacyDetails || {};
  const clientReturn = asPercent(details.client?.investmentReturn);
  const partnerReturn = asPercent(
    details.partner?.investmentReturn,
    clientReturn,
  );
  const includeAgePension = Boolean(details.includeAgePension);
  const rateLabel =
    summary.partnerName && partnerReturn !== clientReturn
      ? `${clientReturn} per annum for ${summary.clientName} and ${partnerReturn} per annum for ${summary.partnerName}`
      : `${clientReturn} per annum`;

  children.push(
    sectionHeading("Retirement Adequacy and Household Cashflow Review"),
  );

  const rows = cashflow?.rows || [];
  if (rows.length) {
    const first = rows[0];
    const last = rows[rows.length - 1];
    const pension = (row) => Number(row.agePension) || 0;
    const firstPension = rows.find((row) => row.eligible && pension(row) > 0);
    const shortfall = rows.find(
      (row) => row.surplus !== null && row.surplus < -1,
    );
    const depleted = rows.find((row) => (row.closingBalance || 0) <= 1);
    const drawdown = Math.max(
      0,
      (first.annualPayment || 0) - (first.oneOffWithdrawal || 0),
    );
    const income = drawdown + pension(first);
    const expenses = first.livingExpenses || 0;

    children.push(
      bodyParagraph(
        `During the meeting, we prepared and reviewed retirement projections with the client to assess how long their account-based pension could last and whether projected household income would cover their living expenses. The modelling used the current pension balance, an assumed investment return of ${rateLabel} after fees and taxes, and assumptions for inflation, minimum pension payments and ongoing withdrawals. We first looked at the account-based pension on its own to show how regular withdrawals affect the balance over time. ${
          includeAgePension
            ? "We then included estimated Age Pension payments to assess the household’s overall retirement cashflow."
            : "At the client’s request, the household cashflow projection deliberately excludes any Age Pension entitlement, so income is shown as funded from the account-based pension and other capital only."
        }`,
      ),
    );

    let firstYear = includeAgePension
      ? `In FY ${first.financialYear}, the first year of the projection, total household income is estimated at ${money(income)}, comprising ${money(drawdown)} in account-based pension withdrawals and ${money(pension(first))} in Age Pension payments`
      : `In FY ${first.financialYear}, the first year of the projection, total household income is estimated at ${money(income)}, drawn from the account-based pension`;
    if (expenses > 0) {
      firstYear += `, against indexed living expenses of ${money(expenses)}`;
    }
    firstYear += ". ";
    if (includeAgePension) {
      if (pension(first) > 0) {
        firstYear += `The household receives Age Pension payments from the start of the projection. As the account-based pension balance falls and assessable assets reduce, the means-tested Age Pension payment is projected to increase, reaching approximately ${money(pension(last))} per annum by FY ${last.financialYear}.`;
      } else if (firstPension) {
        firstYear += `The Age Pension is projected to commence from FY ${firstPension.financialYear}, once ${summary.partnerName ? "a member of the household reaches" : `${summary.clientName || "the client"} reaches`} Age Pension age (currently 67), initially providing approximately ${money(pension(firstPension))} per annum. As the account-based pension is drawn down and assessable assets reduce, the means-tested Age Pension is projected to increase to approximately ${money(pension(last))} per annum by FY ${last.financialYear}.`;
      } else {
        firstYear +=
          "On the assumptions used, no Age Pension is projected to be payable during the projection period, as the household’s assessable assets and income remain above the relevant thresholds.";
      }
    } else {
      firstYear +=
        "Because the Age Pension has been excluded from this projection, the household is shown funding its living expenses entirely from its own account-based pension and any other capital.";
    }
    children.push(bodyParagraph(firstYear));

    const relyOn = includeAgePension
      ? "the Age Pension and any other income or capital available"
      : "other income or capital available";
    let adequacy;
    if (expenses > 0 && shortfall) {
      adequacy = `On the assumptions used, projected household income covers indexed living expenses until FY ${shortfall.financialYear}, after which a cashflow shortfall emerges as the account-based pension is substantially drawn down. `;
      if (depleted) {
        adequacy += `The account-based pension itself is projected to be exhausted by FY ${depleted.financialYear}. `;
      }
    } else if (depleted) {
      adequacy = `On the assumptions used, projected household income covers indexed living expenses throughout the projection period, even though the account-based pension is projected to be exhausted by FY ${depleted.financialYear}. Once that balance is depleted, the household would rely on ${relyOn} to meet living costs. `;
    } else {
      adequacy = `On the assumptions used, projected household income covers indexed living expenses throughout the projection period, and the account-based pension is projected to be sustained across the full projection, with a closing balance of approximately ${money(last.closingBalance)} at FY ${last.financialYear}. `;
    }
    if (depleted) {
      adequacy +=
        "This makes the rate of pension withdrawals and the household’s reliance on the Age Pension in later years important points to revisit at future reviews.";
    }
    children.push(
      bodyParagraph(adequacy),
      bodyParagraph(
        "We discussed the results with the client in the context of their overall retirement strategy. We identified no material changes to their personal circumstances, objectives or risk profile that would alter the basis of the existing advice. The projections are indicative and depend on the assumptions used. Actual investment returns, spending and Age Pension payments may differ, and Services Australia determines Age Pension entitlements.",
      ),
      subHeading("Household Cashflow — Account-Based Pension & Age Pension"),
    );

    const cashflowChart = stackedCashflowChart(rows);
    if (cashflowChart) {
      children.push(chartParagraph(cashflowChart, { width: 620, height: 240 }));
    }
    children.push(subHeading("Cashflow — Year-by-Year Projection"));
    children.push(
      makeTable(
        [
          "Year",
          "Age",
          "Account\nBased\nPensions",
          "Financial\nInvestment",
          "Assessable\nAssets",
          "Deemed\nIncome",
          "Age\nPension",
          "ABP\nDrawdown",
          "Total\nIncome",
          "Surplus /\n(Shortfall)",
        ],
        rows.map((row) => [
          String(row.financialYear),
          String(row.age ?? "—"),
          row.closingBalance > 0 ? money(row.closingBalance) : "—",
          row.financialInvestment > 0 ? money(row.financialInvestment) : "—",
          money(row.assessableAssets),
          money(row.deemedIncome),
          pension(row) > 0 ? money(pension(row)) : "-",
          money(row.annualPayment),
          money(row.totalIncome),
          row.surplus === null || row.surplus === undefined
            ? "—"
            : row.surplus < 0
              ? `(${money(Math.abs(row.surplus))})`
              : money(row.surplus),
        ]),
        [
          540, // Year
          700, // Age
          980, // Account Based Pensions
          940, // Financial Investment
          980, // Assessable Assets
          800, // Deemed Income
          780, // Age Pension
          880, // ABP Drawdown
          900, // Total Income
          1140, // Surplus / (Shortfall)
        ],
        {
          fixed: true,
          size: 15,
          headerSize: 14,
          padding: 40,
          align: Array(10).fill(AlignmentType.CENTER),
          headerAlign: Array(10).fill(AlignmentType.CENTER),
          cellOptions: (row, _rowIndex, column) => {
            if (column <= 1) return { bold: true };
            if (column === 6 && !["-", "—"].includes(String(row[6] ?? ""))) {
              return { color: "15803D", bold: true };
            }
            if (column === 8) return { color: "15803D", bold: true };
            if (column === 9) {
              return {
                color: signedAmountColor(row[9]) === "B91C1C" ? "DC2626" : "15803D",
                bold: true,
              };
            }
            return {};
          },
        },
      ),
    );
  } else {
    children.push(
      bodyParagraph(
        `During the meeting, we prepared and reviewed retirement projections with the client to assess how long their account-based pension could last and whether projected household income would cover their living expenses. The modelling used the current pension balance, an assumed investment return of ${rateLabel} after fees and taxes, and assumptions for inflation, minimum pension payments and ongoing withdrawals. The projections are indicative and depend on the assumptions used; Services Australia determines Age Pension entitlements.`,
      ),
    );
  }

  people.forEach((person, index) => {
    const name =
      person.key === "partner" ? summary.partnerName : summary.clientName;
    children.push(
      subHeading(
        people.length > 1
          ? name || (person.key === "partner" ? "Partner" : "Client")
          : "Account-Based Pension — Balance Projection",
      ),
    );
    const projectionRows = person.projection.rows;
    const pensionChart = pensionBalanceChart(person.projection);
    if (pensionChart) {
      children.push(chartParagraph(pensionChart, { width: 620, height: 250 }));
    }
    children.push(
      subHeading("Account Based Pension — Year-by-Year Projection"),
    );
    children.push(
      makeTable(
        [
          "Year",
          "Age",
          "Opening Balance",
          "Growth",
          "Fees",
          "Min Rate",
          "Pension Paid",
          "Closing Balance",
        ],
        projectionRows.map((row) => [
          String(row.financialYear),
          String(row.age ?? "—"),
          money(row.openingBalance),
          money(row.earnings),
          "-$0",
          row.minimumRate === null || row.minimumRate === undefined
            ? "—"
            : `${(row.minimumRate * 100).toFixed(1)}%`,
          money(row.annualPayment),
          (row.closingBalance || 0) <= 1
            ? "Exhausted"
            : money(row.closingBalance),
        ]),
        [780, 700, 1300, 1100, 700, 800, 1400, 1860],
        {
          size: 16,
          align: Array(8).fill(AlignmentType.RIGHT),
          headerAlign: Array(8).fill(AlignmentType.CENTER),
          cellOptions: (row, _rowIndex, column) =>
            column <= 1
              ? { bold: true, align: AlignmentType.CENTER }
              : column === 6
                ? { color: "794D31" }
                : column === 7
                  ? {
                      bold: row[7] === "Exhausted",
                      color: "1D4ED8",
                    }
                  : column === 3
                    ? { color: "15803D" }
                    : {},
        },
      ),
    );
  });
};

const coverCell = (value, deduct = false) => {
  if (value === "N/A") return "N/A";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  if (deduct && amount > 0) return `(${money(amount)})`;
  if (amount < 0) return `(${money(Math.abs(amount))})`;
  return money(amount);
};

const appendInsuranceSection = (children, insurancePeople) => {
  if (!insurancePeople?.length) return;
  const assumptions = insurancePeople[0].assumptions || {};
  const investmentReturn = (toAmount(assumptions.investmentReturn) || 5) / 100;
  const inflation = (toAmount(assumptions.inflation) || 2.5) / 100;
  const realReturn = (1 + investmentReturn) / (1 + inflation) - 1;
  children.push(
    sectionHeading("Insurance Needs Analysis"),
    bodyParagraph(
      "A personal insurance needs analysis was prepared to assess the client's requirements for Life, Total and Permanent Disability (TPD), Trauma and Income Protection cover. The analysis considered existing liabilities, ongoing income replacement requirements, and potential medical or capital needs, offset by realisable assets and existing insurance arrangements. Calculations used a present-value methodology with assumed long-term investment returns and inflation rates to determine the lump-sum cover required to meet the client's objectives across each insurance type.",
    ),
    bodyParagraph(
      `Assumptions: investment return ${(investmentReturn * 100).toFixed(2)}% p.a., inflation ${(inflation * 100).toFixed(2)}% p.a., real discount rate ${(realReturn * 100).toFixed(2)}% p.a.`,
      { italics: true },
    ),
  );

  insurancePeople.forEach((person) => {
    const rows = person.detailedRows || [];
    const findRow = (key) => rows.find((row) => row.key === key);
    const lumpSum = findRow("lump-sum-total");
    const ongoing = findRow("income-present-value");
    const tax = findRow("tpd-tax");
    const existing = findRow("existing-insurance");
    const shortfall = findRow("cover-required");
    const assets = rows.filter(
      (row) =>
        row.rowType === "asset" && String(row.key || "").startsWith("asset-"),
    );
    const assetTotal = (key) =>
      assets.reduce((total, row) => total + (Number(row[key]) || 0), 0);
    children.push(subHeading(person.person));
    children.push(
      makeTable(
        ["Cover Calculation", "Life", "TPD", "Trauma"],
        [
          [
            "Total Lumpsum Needs",
            coverCell(lumpSum?.life),
            coverCell(lumpSum?.tpd),
            coverCell(lumpSum?.trauma),
          ],
          [
            "Total Ongoing Needs",
            coverCell(ongoing?.life),
            coverCell(ongoing?.tpd),
            coverCell(ongoing?.trauma),
          ],
          [
            "Potential tax on TPD claim if held in Super (22%)",
            coverCell(tax?.life),
            coverCell(tax?.tpd),
            coverCell(tax?.trauma),
          ],
          [
            "Less: Realisable Assets",
            coverCell(assetTotal("life"), true),
            coverCell(assetTotal("tpd"), true),
            coverCell(assetTotal("trauma"), true),
          ],
          [
            "Less: Existing Insurance Cover",
            coverCell(existing?.life, true),
            coverCell(existing?.tpd, true),
            coverCell(existing?.trauma, true),
          ],
          [
            "Shortfall / Surplus",
            coverCell(shortfall?.life),
            coverCell(shortfall?.tpd),
            coverCell(shortfall?.trauma),
          ],
        ],
        [3240, 1800, 1800, 1800],
        {
          align: [
            AlignmentType.LEFT,
            AlignmentType.RIGHT,
            AlignmentType.RIGHT,
            AlignmentType.RIGHT,
          ],
          cellOptions: (row, _rowIndex, column) => {
            const base =
              row[0] === "Shortfall / Surplus"
                ? { bold: true, fill: "F3F6FB" }
                : row[0].startsWith("Total")
                  ? { bold: true }
                  : {};
            if (column === 0) return base;
            return signedAmountColor(row[column]) === "B91C1C"
              ? { ...base, color: "B91C1C" }
              : base;
          },
        },
      ),
    );
    const ip = person.ip || {};
    children.push(
      makeTable(
        ["Income Protection", ""],
        [
          ["Monthly Income Benefit", `${money(ip.monthlyBenefit)} per month`],
          [
            "Monthly Super Contribution Cover",
            `${money(ip.monthlySuper)} per month`,
          ],
          ["Less: Existing Monthly Cover", `(${money(ip.existing)} per month)`],
          [
            "Shortfall / Surplus (Monthly)",
            `${(ip.gap || 0) < 0 ? `(${money(Math.abs(ip.gap))})` : money(ip.gap)} per month`,
          ],
          ["Waiting Period", ip.waitingPeriod || "—"],
          ["Benefit Period", ip.benefitPeriod || "—"],
        ],
        [5200, 3440],
        {
          cellOptions: (row, _rowIndex, column) => {
            const base =
              row[0] === "Shortfall / Surplus (Monthly)"
                ? { bold: true, fill: "F3F6FB" }
                : {};
            if (column === 0) return base;
            return signedAmountColor(row[column]) === "B91C1C"
              ? { ...base, color: "B91C1C" }
              : base;
          },
        },
      ),
    );
  });

  children.push(
    bodyParagraph(
      "The client was advised that personal insurance arrangements should be reviewed regularly to ensure cover levels remain appropriate as circumstances change (e.g. changes in income, debt, dependants, or superannuation balances).",
    ),
  );
};

const appendAgePensionSection = (children, summary, reviewData) => {
  const assessment = summary.agePensionAssessment;
  if (!assessment) return;
  const recorded = reviewData?.agePensionDetails?.personalDetails || {};
  const clientDobAge = summary.clientDetails?.[0]?.age || 0;
  const partnerDobAge = summary.clientDetails?.[1]?.age || 0;
  const assessedClientAge = assessment.clientAge || 0;
  const assessedPartnerAge = assessment.partnerAge || 0;
  const clientGap =
    clientDobAge > 0 && assessedClientAge > clientDobAge
      ? assessedClientAge - clientDobAge
      : 0;
  const partnerGap =
    assessment.isCouple &&
    partnerDobAge > 0 &&
    assessedPartnerAge > partnerDobAge
      ? assessedPartnerAge - partnerDobAge
      : 0;
  const projected = clientGap > 0 || partnerGap > 0;
  const yearsLabel = (count) => `${count} ${count === 1 ? "year" : "years"}`;
  const homeowner =
    String(recorded.homeOwnership || "homeowner").toLowerCase() === "homeowner";
  const underAge = [
    !assessment.clientEligible
      ? `${summary.clientName || "The client"} is under pension age (67)`
      : "",
    assessment.isCouple && !assessment.partnerEligible
      ? `${summary.partnerName || "The partner"} is under pension age (67)`
      : "",
  ].filter(Boolean);

  children.push(
    sectionHeading("Age Pension Assessment"),
    bodyParagraph(
      `${
        projected
          ? "An Age Pension assessment was prepared on a projected basis, using the assessable assets, income levels, and superannuation and investment balances modelled for the client at the age set out below rather than those held today. The assessment applied current Centrelink means testing rules, including both the assets test and income test, to estimate the entitlement the client may qualify for on those figures."
          : "An Age Pension assessment was prepared based on the client's current financial position, including assessable assets, income levels, and existing superannuation and investment balances. The assessment applied current Centrelink means testing rules, including both the assets test and income test, to determine an estimate of the client's current entitlement. This assessment provides a snapshot of the Age Pension the client may be eligible to receive based on their present circumstances and prevailing legislative settings."
      } It reflects the outcome under current thresholds, deeming rates, and eligibility criteria at the time of preparation. The assessment is intended to be indicative only and does not represent a guarantee of entitlement. Actual Age Pension outcomes may vary due to changes in asset values, income levels, Centrelink assessments, or legislative changes.${
        projected
          ? ""
          : " It was explained to the client that this is a point-in-time estimate and does not take into account future changes in circumstances, including variations in investments, spending, or government policy, unless otherwise stated."
      } The results were considered in the context of the client's broader financial position, and no factors were identified that would materially alter the basis of the existing advice.`,
    ),
  );

  if (projected) {
    const ageNotes = [
      clientGap > 0
        ? `${summary.clientName || "the client"} has been assessed at age ${assessedClientAge}, which is ${yearsLabel(clientGap)} from the date of this meeting`
        : "",
      partnerGap > 0
        ? `${summary.partnerName || "their partner"} has been assessed at age ${assessedPartnerAge}, which is ${yearsLabel(partnerGap)} from the date of this meeting`
        : "",
    ].filter(Boolean);
    children.push(
      subHeading("Basis of Assessment — Projected to Age Pension Age"),
      bodyParagraph(
        `The assessment set out below was deliberately prepared at a future age rather than as at the date of this meeting, so that we could look at the Age Pension position the client is heading toward rather than only the position today.${
          ageNotes.length
            ? ` ${ageNotes.join("; ").replace(/^./, (letter) => letter.toUpperCase())}.`
            : ""
        }`,
      ),
      bodyParagraph(
        `We explained to ${summary.attendees?.split(", and ")[0] || summary.householdName} that this is a modelling exercise intended to illustrate the entitlement they may qualify for at Age Pension age on the assumptions used, and that it is not an estimate of any entitlement available to them now. Any projection over that period depends on investment returns, contribution levels, drawdowns, and spending decisions between now and then, none of which can be known in advance. Small differences in those assumptions compound over the projection period and can change the outcome materially.`,
      ),
      bodyParagraph(
        "It was also explained that the assets test thresholds, income test free areas, deeming rates and Age Pension payment rates applied in the assessment are those current at the date of this meeting, and that the Government indexes those figures over time. For that reason the projected balances have been converted to today's dollars before being assessed, so that the client's projected position and the thresholds it is tested against are measured on the same basis. Testing a future-dollar balance against present-day thresholds would overstate the assets relative to the limits and understate the entitlement; expressing both in today's terms approximates the outcome under the indexed thresholds that will apply at the time. The resulting entitlement is likewise expressed in today's dollars — the actual amount paid at that future date would be a correspondingly higher dollar figure.",
      ),
      bodyParagraph(
        "This approach assumes that the thresholds, free areas and payment rates are indexed at broadly the same rate as the inflation assumption applied to the balances. Indexation is set by the Government and has not always moved in step with general inflation, so the two will not track perfectly. The assessment also assumes the Age Pension means testing rules themselves remain broadly as they are today, which is not guaranteed over a projection of this length.",
      ),
      bodyParagraph(
        "For those reasons the projected assessment should be treated as a planning indication only, and should be revisited at each review as the client approaches Age Pension age and their actual balances become known. Entitlement is ultimately determined by Services Australia at the time of claim, based on the client's circumstances and the rules in force at that time.",
      ),
    );
  }

  const names = [
    summary.clientName || "Client",
    ...(assessment.isCouple ? [summary.partnerName || "Partner"] : []),
    "Total",
  ];
  const blankAmount = (value) => {
    const text = String(value ?? "").trim();
    return !text || text === "—" || text === "$0" || text === "($0)";
  };
  const visibleRows = (source) =>
    (source || []).filter(
      (row) =>
        !blankAmount(row.total) ||
        !blankAmount(row.client) ||
        !blankAmount(row.partner),
    );
  const assetRows = visibleRows(assessment.assetRows);
  const investmentLoans = toAmount(
    reviewData?.agePensionDetails?.investmentPropertyAndOtherAssets
      ?.investmentLoans,
  );
  if (
    investmentLoans > 0 &&
    !assetRows.some((row) => row.item === "Investment Loans")
  ) {
    const half = assessment.isCouple ? investmentLoans / 2 : investmentLoans;
    const loansRow = {
      item: "Investment Loans",
      client: `(${money(half)})`,
      partner: assessment.isCouple ? `(${money(investmentLoans / 2)})` : "—",
      total: `(${money(investmentLoans)})`,
    };
    const insertAt = assetRows.findIndex((row) =>
      /Superannuation|Account Based Pension/.test(row.item),
    );
    assetRows.splice(
      insertAt === -1 ? assetRows.length : insertAt,
      0,
      loansRow,
    );
  }
  const mapRows = (source) =>
    source.map((row) => [
      row.item,
      personAmount(row.item, row.client),
      ...(assessment.isCouple ? [personAmount(row.item, row.partner)] : []),
      row.total || "",
    ]);
  const personAmount = (label, value) =>
    value
      ? value
      : /Threshold|Excess |Reduction|Under |Free Area/.test(label)
        ? { text: "", allowEmpty: true }
        : "";
  const sectionBand = (label) => [
    {
      text: label,
      columnSpan: columnCount,
      width: widths.reduce((sum, width) => sum + width, 0),
      bold: true,
      fill: "DCFCE7",
      color: "14532D",
      align: AlignmentType.LEFT,
    },
  ];
  const situation = `Situation: ${assessment.isCouple ? "Couple" : "Single"} | ${homeowner ? "Homeowner" : "Non-homeowner"}${underAge.length ? ` — Note: ${underAge.join("; ")}` : ""}`;
  const columnCount = assessment.isCouple ? 4 : 3;
  const widths = assessment.isCouple
    ? [3000, 1880, 1880, 1880]
    : [4320, 2160, 2160];
  const amountStyle = (row, column) => {
    const label = typeof row[0] === "object" ? row[0].text : row[0];
    if (/^Total Assessable/.test(label)) {
      return {
        bold: true,
        fill: "DCFCE7",
        color: column === 0 ? "14532D" : "15803D",
      };
    }
    if (/^Under |^Excess /.test(label)) {
      return { bold: true, fill: "F0FDF4" };
    }
    const raw = row[column];
    const text = typeof raw === "object" ? raw.text : raw;
    const color = column > 0 ? signedAmountColor(text) : undefined;
    return color === "B91C1C" ? { color, bold: true } : {};
  };
  children.push(
    subHeading("Age Pension Assessment Summary"),
    makeTable(
      ["Item", ...names],
      [
        [
          {
            text: situation,
            columnSpan: columnCount - 1,
            width: widths.slice(0, -1).reduce((sum, width) => sum + width, 0),
            color: "C2410C",
            bold: true,
            align: AlignmentType.LEFT,
            fill: "FFFFFF",
          },
          {
            text: summary.date || "",
            fill: "FEF3C7",
            bold: true,
            align: AlignmentType.RIGHT,
            color: "404040",
          },
        ],
        sectionBand("ASSETS TEST"),
        ...mapRows(assetRows).map((row) => {
          if (row[0] === "Investment Property (Net)") {
            row[0] = "Investment Property (Net of Loan)";
          }
          return row;
        }),
      ],
      widths,
      {
        align: [
          AlignmentType.LEFT,
          AlignmentType.RIGHT,
          AlignmentType.RIGHT,
          AlignmentType.RIGHT,
        ],
        cellOptions: (row, _rowIndex, column) => amountStyle(row, column),
      },
    ),
    makeTable(
      ["Item", ...names],
      [
        sectionBand("INCOME TEST"),
        ...mapRows(visibleRows(assessment.incomeRows)).map((row) => {
          if (row[0] === "Salary / Business Income (gross)") {
            row[0] = "Salary / Business Income";
          }
          if (row[0] === "Total Assessable Income") {
            row[0] = "Total Assessable Income (p.a.)";
          }
          if (row[0].startsWith("Other Income Streams")) {
            row[0] = "Income Streams / ABP (net of deductible amt)";
          }
          return row;
        }),
      ],
      widths,
      {
        align: [
          AlignmentType.LEFT,
          AlignmentType.RIGHT,
          AlignmentType.RIGHT,
          AlignmentType.RIGHT,
        ],
        cellOptions: (row, _rowIndex, column) => amountStyle(row, column),
      },
    ),
    subHeading("CENTRELINK ENTITLEMENT SUMMARY"),
    makeTable(
      ["Item", "Amount"],
      [
        [
          "Applicable Test",
          assessment.determiningTest === "income"
            ? "Income Test"
            : "Assets Test",
        ],
        [
          "Maximum Full Age Pension — Eligible Person(s) (p.a.)",
          money(assessment.maxPension),
        ],
        ["   • Basis Payment", money(0)],
        ["   • Pharmaceutical Benefit", money(0)],
        ["   • Clean Energy Supplement", money(0)],
        [
          "Pension Reduction — Total (p.a.)",
          assessment.pensionLost > 0
            ? `(${money(assessment.pensionLost)})`
            : "—",
        ],
        [
          "Estimated Age Pension — Total (p.a.)",
          money(assessment.combinedPension),
        ],
        [
          "Estimated Age Pension — Fortnightly",
          `${moneyWithDecimals(assessment.combinedPension / 26)} / fn`,
        ],
      ],
      [5600, 3040],
      {
        align: [AlignmentType.LEFT, AlignmentType.RIGHT],
        cellOptions: (row) =>
          row[0].startsWith("Estimated Age Pension")
            ? { bold: true, fill: "F3F6FB" }
            : {},
      },
    ),
  );
};

const appendTaxTable = (children, tax) => {
  const { rows, saving } = makeTaxRows(tax);
  children.push(
    makeTable(
      ["", "Current Strategy", "Proposed Strategy", "Difference"],
      rows,
      [3120, 2020, 2020, 1480],
      {
        align: [
          AlignmentType.LEFT,
          AlignmentType.RIGHT,
          AlignmentType.RIGHT,
          AlignmentType.RIGHT,
        ],
        cellOptions: (row, _rowIndex, column) => {
          const base =
            row[0] === "Estimated Tax Saving"
              ? { bold: true, fill: saving >= 0 ? "F0FDF4" : "FEF2F2" }
              : row[0] === "Total Tax (Personal + Super)"
                ? { bold: true, fill: "F2F2F2" }
                : row[0] === "Taxable Income" ||
                    row[0] === "Personal Tax Payable"||
                    row[0] === "Gross Salary"
                  ? { bold: true }
                  : {};
          if (column !== 3) return base;
          const color = signedAmountColor(row[3]);
          return color ? { ...base, color, bold: true } : base;
        },
      },
    ),
  );
  return saving;
};

export const generateWordDocument = async (selectedReviewAllData) => {
  try {
    const logoResponse = await fetch(denaroLogoUrl);
    if (!logoResponse.ok) {
      throw new Error(`Unable to load Denaro logo (${logoResponse.status}).`);
    }
    const logoData = new Uint8Array(await logoResponse.arrayBuffer());
    const summary = buildReviewSummaryData(
      prepareReviewData(selectedReviewAllData),
      {},
      selectedReviewAllData?.reviewRateReference?.taxRatesSchema,
    );
    const reportDate = summary.date || new Date().toLocaleDateString("en-AU");
    const householdName = display(summary.householdName);
    const clientPartner = summary.partnerName
      ? `${summary.clientName} and ${summary.partnerName}`
      : summary.clientName || householdName;
    const people = summary.clientDetails || [];
    const reviewResponses = summary.questions || [];
    const loan = summary.loan;
    const projections = summary.superProjections || [];

    const header = new Header({
      children: [
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          spacing: { after: 80 },
          children: [
            new ImageRun({
              data: logoData,
              transformation: { width: 82, height: 82 },
            }),
          ],
        }),
      ],
    });
    const footer = new Footer({
      children: [
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          children: [
            new TextRun({
              text: "Page ",
              font: FONT,
              size: 16,
              color: "808080",
            }),
            new TextRun({
              children: [PageNumber.CURRENT],
              font: FONT,
              size: 16,
              color: "808080",
            }),
          ],
        }),
      ],
    });

    const children = [
      sectionHeading("Review Meeting Summary", { before: 0 }),
      ...(summary.mattersCovered?.length
        ? [
            bodyParagraph(
              `Matters covered: ${summary.mattersCovered.join(", ")}`,
              { italics: true },
            ),
          ]
        : []),
      bodyParagraph(
        `Attendees: ${summary.attendees || `${householdName}, and Adviser`}`,
        { bold: true, after: 30 },
      ),
      bodyParagraph(`Meeting date: ${reportDate}`, { bold: true, after: 30 }),
      bodyParagraph(
        `Meeting type: ${summary.meetingType || "Scheduled annual review"}`,
        { bold: true },
      ),
      bodyParagraph(
        "This file note has been prepared by Natalino Lidestri (Authorised Representative No. 456875) on behalf of Denaro Wealth Pty Ltd, a Corporate Authorised Representative (ASIC No. 1263750) of Lifespan Financial Planning Pty Ltd (AFSL 229892). It records the review meeting held with the client, the matters discussed, the figures worked through, and the outcomes agreed.",
      ),
    ];

    children.push(
      sectionHeading("Client Details"),
      bodyParagraph(`Recorded as at the meeting date, ${reportDate}.`, {
        italics: true,
      }),
    );
    if (people.length) {
      const hasPartner = people.length > 1;
      const widths = hasPartner
        ? [2500, 3070, 3070]
        : [2500, CONTENT_WIDTH - 2500];
      const headers = [
        "Detail",
        people[0].name,
        ...(hasPartner ? [people[1].name] : []),
      ];
      const detailMoney = (value) => (value ? money(value) : "Not set");
      const detailRows = [
        [
          "Date of Birth (Age)",
          ...people.map((person) =>
            person.dateOfBirth === "Not set"
              ? "Not set"
              : `${person.dateOfBirth}${person.age ? ` (${person.age})` : ""}`,
          ),
        ],
        [
          "Salary (p.a.)",
          ...people.map((person) => detailMoney(person.salary)),
        ],
        [
          "Years to Retirement",
          ...people.map((person) =>
            person.yearsToRetirement
              ? `${person.yearsToRetirement} years`
              : person.yearsToRetirement === 0
                ? "Now"
                : "Not set",
          ),
        ],
        [
          "Risk Profile",
          ...people.map((person) => display(person.riskProfile)),
        ],
        [
          "Superannuation Balance",
          ...people.map((person) => detailMoney(person.superBalance)),
        ],
        [
          "Account Based Pension",
          ...people.map((person) => detailMoney(person.pensionBalance)),
        ],
      ];
      children.push(
        makeTable(headers, detailRows, widths, {
          cellOptions: (_row, rowIndex, column) => ({
            bold: column === 0,
            color:
              rowIndex === 3 &&
              column > 0 &&
              people[column - 1]?.riskProfile === "Not set"
                ? "9CA3AF"
                : "404040",
          }),
        }),
      );
    }

    const currentSuper = people.reduce(
      (total, person) => total + (person.superBalance || 0),
      0,
    );
    const projectedSuper = projections.reduce(
      (total, projection) =>
        total + (projection.chart.at(-1)?.withStrategy || 0),
      0,
    );
    const realProjectedSuper = projections.reduce(
      (total, projection) =>
        total +
        (projection.chart.at(-1)?.withStrategy || 0) /
          Math.pow(1.025, projection.years),
      0,
    );
    const glance = [
      ...(currentSuper > 0
        ? [
            [
              "🏦  Super Balance",
              money(currentSuper),
              "held today, combined",
              "EEF2FF",
              "3730A3",
            ],
          ]
        : []),
      ...(projections.length && projectedSuper > 0
        ? [
            [
              "🐷  Projected Super",
              money(projectedSuper),
              `${money(realProjectedSuper)} in today's $`,
              "F0FDF4",
              "15803D",
            ],
          ]
        : []),
      ...(() => {
        const pensionToday = ["client", "partner"].reduce((total, key) => {
          if (key === "partner" && !summary.partnerName) return total;
          return (
            total +
            toAmount(
              selectedReviewAllData?.personalDetails?.[key]
                ?.accountBasedPensionTotal,
            )
          );
        }, 0);
        return pensionToday > 0
          ? [
              [
                "💸  Pension Balance",
                money(pensionToday),
                "account-based pension",
                "F5F3FF",
                "6D28D9",
              ],
            ]
          : [];
      })(),
      ...(loan && Number(loan.interestSaved) > 0
        ? [
            [
              "🏡  Interest Saved",
              money(loan.interestSaved),
              "over the loan term",
              "EFF6FF",
              "1D4ED8",
            ],
          ]
        : toAmount(selectedReviewAllData?.personalDetails?.homeLoanTotal) > 0 ||
            toAmount(loan?.loanAmount) > 0
          ? [
              [
                "🏡  Home Loan",
                money(
                  toAmount(
                    selectedReviewAllData?.personalDetails?.homeLoanTotal,
                  ) || toAmount(loan?.loanAmount),
                ),
                "balance outstanding",
                "EFF6FF",
                "1D4ED8",
              ],
            ]
          : []),
    ];
    if (glance.length) {
      const cardWidth = Math.floor(CONTENT_WIDTH / glance.length);
      const cardWidths = glance.map((_, index) =>
        index === glance.length - 1
          ? CONTENT_WIDTH - cardWidth * (glance.length - 1)
          : cardWidth,
      );
      children.push(sectionHeading("At a Glance"));
      children.push(
        new Table({
          width: { size: CONTENT_WIDTH, type: WidthType.DXA },
          columnWidths: cardWidths,
          rows: [
            new TableRow({
              cantSplit: true,
              children: glance.map(
                ([label, amount, caption, fill, color], index) =>
                  new TableCell({
                    width: { size: cardWidths[index], type: WidthType.DXA },
                    shading: { type: ShadingType.CLEAR, color: "auto", fill },
                    margins: { top: 130, bottom: 130, left: 150, right: 150 },
                    children: [
                      new Paragraph({
                        spacing: { after: 20 },
                        children: [
                          new TextRun({
                            text: label,
                            font: FONT,
                            size: 18,
                            bold: true,
                            color,
                          }),
                        ],
                      }),
                      new Paragraph({
                        spacing: { after: 20 },
                        children: [
                          new TextRun({
                            text: amount,
                            font: FONT,
                            size: 30,
                            bold: true,
                            color,
                          }),
                        ],
                      }),
                      new Paragraph({
                        children: [
                          new TextRun({
                            text: caption,
                            font: FONT,
                            size: 15,
                            color: "8A8A8A",
                          }),
                        ],
                      }),
                    ],
                  }),
              ),
            }),
          ],
        }),
      );
    }

    children.push(
      sectionHeading("Annual Review Summary"),
      bodyParagraph(
        (
          summary.reviewSummaryNote ||
          `We met with ${clientPartner} for their annual review. The matters recorded in this summary were discussed on that basis.`
        ).replace(
          `We met with ${summary.clientName}`,
          `We met with ${clientPartner}`,
        ),
      ),
      subHeading("Review Question Responses"),
      makeTable(
        ["Question", "Response"],
        reviewResponses.map((item) => [
          item.key === "incomeNeed"
            ? "Needs more income"
            : item.key === "happyWithInvestments"
              ? "Happy with investments"
              : item.question,
          item.answer,
        ]),
        [6360, 2280],
        {
          cellOptions: (row, _rowIndex, column) => {
            if (column !== 1) return { bold: true };
            const response = String(row[1] ?? "")
              .trim()
              .toLowerCase();
            if (!response || response === "—") return { color: "777777" };
            if (response.startsWith("yes")) {
              return { color: "1A7A2A", bold: true };
            }
            if (response.startsWith("no")) {
              return { color: "C0392B", bold: true };
            }
            return { bold: true };
          },
        },
      ),
    );
    reviewResponses
      .filter(({ notes }) => notes?.trim())
      .forEach(({ question, notes }) => {
        children.push(
          bodyParagraph(`${question} — Notes: ${notes.trim()}`, {
            italics: true,
          }),
        );
      });
    appendActionPoints(children, reviewResponses, people);

    children.push(
      sectionHeading("Circumstances Discussed"),
      bodyParagraph(
        `We spoke with ${clientPartner} as part of their scheduled review. They confirmed there have been no significant or material changes to their personal details, financial needs, objectives, investment strategy, time horizon, or risk profile since the previous advice. The matters discussed at this meeting were therefore considered against the circumstances that formed the basis of that advice.`,
      ),
    );
    (summary.riskProfiles || []).forEach(({ name, riskProfile }, index) => {
      children.push(
        bodyParagraph(
          index === 0
            ? `${name} confirmed at the meeting that they remained a ${riskProfile} investor.`
            : `${name} confirmed they remained a ${riskProfile} investor.`,
        ),
      );
    });

    children.push(
      sectionHeading("Matters Discussed and Agreed"),
      bodyParagraph(
        `The following matters were worked through with ${clientPartner} during the meeting. Each was discussed in the context of their objectives and current position, and what is recorded below reflects what was talked through and agreed on the day. The supporting figures, projections and tables referred to in the discussion follow in the sections below.`,
      ),
    );

    const salaryStrategy = projections.find(
      (projection) => projection.salarySacrifice > 0,
    );
    if (salaryStrategy) {
      const concessionalCap =
        toAmount(
          selectedReviewAllData?.reviewRateReference?.contributionCaps
            ?.concessionalCap,
        ) || 32500;
      const employerContribution =
        salaryStrategy.annualEmployerContribution || 0;
      const capRemaining = Math.max(
        0,
        concessionalCap - employerContribution - salaryStrategy.salarySacrifice,
      );
      children.push(
        subHeading("Salary Sacrifice"),
        bodyParagraph(
          `We discussed the existing salary sacrifice arrangement of ${money(salaryStrategy.salarySacrifice)} per financial year into superannuation, which redirects a portion of their pre-tax salary into superannuation. We talked through how the arrangement increases their superannuation savings in a tax-effective manner while reducing their overall taxable income, and the client confirmed they wished to continue with it.`,
        ),
        bodyParagraph(
          `The total concessional contribution cap of ${money(concessionalCap)} per financial year includes employer Superannuation Guarantee contributions and all salary sacrifice amounts. At the time of this review, the client's employer had contributed ${money(employerContribution)} in concessional contributions year to date. Based on this, an estimated ${money(capRemaining)} of concessional contribution cap remained available.`,
        ),
        bodyParagraph(
          `The salary sacrifice amount was monitored throughout the financial year and adjusted where required to ensure total concessional contributions remained within the applicable ${money(concessionalCap)} cap, having regard to employer contributions actually received.`,
        ),
      );
    }

    if (summary.taxComparisons?.length) {
      summary.taxComparisons.forEach((tax) => {
        children.push(
          subHeading(
            tax.key === "client"
              ? "Tax Comparison — Current vs Proposed"
              : `Tax Comparison — ${tax.name} (Current vs Proposed)`,
          ),
        );
        const saving = appendTaxTable(children, tax);
        if (saving > 0) {
          const proposed = tax.proposed;
          const netContribution = proposed.deductionBreakdown.ss * 0.85;
          children.push(
            bodyParagraph(
              tax.key === "client"
                ? `The above comparison demonstrates that by implementing the recommended salary sacrifice strategy, the client's estimated total tax payable (including contributions tax) is reduced by approximately ${money(saving)} in the current financial year. The net contribution credited to the client's superannuation account, after the applicable 15% contributions tax of ${money(proposed.superTax)}, is ${money(netContribution)}.`
                : `For ${tax.name}, implementing the recommended salary sacrifice strategy reduces estimated total tax payable (including contributions tax) by approximately ${money(saving)} in the current financial year. The net contribution credited to ${tax.name}'s superannuation account, after the applicable 15% contributions tax of ${money(proposed.superTax)}, is ${money(netContribution)}.`,
            ),
          );
        }
        children.push(
          bodyParagraph(
            "This analysis is provided for illustrative purposes only and is based on the income and contribution figures provided. It does not constitute tax advice. The client should confirm their final position with a registered tax agent.",
          ),
        );
      });
    }

    appendRetirementSection(children, summary, selectedReviewAllData);

    if (projections.length) {
      children.push(
        sectionHeading("Superannuation Projection"),
        bodyParagraph(
          "A superannuation projection was prepared based on the client's current superannuation balance, expected future contributions, and assumed investment return assumptions. The projection applied an assumed investment return of 5% per annum before taxes and was modelled over a 10-year projection period, together with reasonable assumptions in relation to fees, inflation, contribution levels, contribution caps, and the anticipated timing of retirement.",
        ),
        bodyParagraph(
          "The projection demonstrates the estimated growth of the client's superannuation balance over the 10-year period and the potential impact of ongoing contributions, investment earnings, and legislative limits on the accumulation of retirement savings. The calculation also illustrates how changes in key variables, including contribution levels or investment returns, may affect the projected superannuation balance at the end of the projection period.",
        ),
        bodyParagraph(
          `We discussed with ${clientPartner} that the projected balances are expressed in future dollars — that is, the actual dollar amount expected in the account at the end of the projection period. Because the cost of living rises over that period, those dollars will not buy what the same amount buys today. To make the difference clear, the projected balances are also shown in today's dollars, which is the equivalent purchasing power of that future balance measured against prices as they stand now. Today's-dollar figures are calculated by discounting the projected balance at an assumed inflation rate of 2.5% per annum over the projection period.`,
        ),
        bodyParagraph(
          "It was explained that the today's-dollar figure is the more meaningful measure of the retirement lifestyle the balance can support, while the future-dollar figure is the amount that will actually appear on the client's statement. Both are shown so that neither is read in isolation. The inflation rate applied is an assumption only, and the real outcome will differ if inflation over the period is higher or lower than assumed.",
        ),
        bodyParagraph(
          "The projection is intended to provide an indicative assessment only and does not represent a guarantee of future performance or outcomes. Actual results may differ materially due to changes in investment markets, taxation, legislation, fees, contribution patterns, or personal circumstances.",
        ),
        bodyParagraph(
          "It was explained to the client that the projection does not take into account potential future changes such as salary increases, employment changes, additional lump-sum contributions beyond those modelled, or future government benefits, unless otherwise stated. The projection is therefore provided for illustrative purposes only.",
        ),
        bodyParagraph(
          "The results of the projection were reviewed in the context of the client's broader retirement planning objectives. No changes to the client's personal circumstances, objectives, or risk profile were identified that would materially alter the basis of the existing advice.",
        ),
      );
      projections.forEach((projection) =>
        addSuperProjection(children, projection),
      );
    }

    if (loan) {
      const extraAmount = money(loan.extraRepayments);
      const amount = money(loan.loanAmount);
      const rateValue = Number(
        String(loan.interestRate ?? "").match(/\d+(?:\.\d+)?/)?.[0],
      );
      const rate = `${(Number.isFinite(rateValue) ? rateValue : 0).toFixed(1)}%`;
      const saved = money(loan.interestSaved);
      const chart = groupedBarChart(
        (loan.chartData || []).map((row) => ({
          label: row.year,
          values: [row.withExtraOffset, row.minimumOnly],
        })),
        ["With Extra / Offset", "Minimum Only"],
        ["#22c55e", "#2b3a5e"],
      );
      children.push(sectionHeading("Loan Simulator"));
      if (chart) children.push(chartParagraph(chart));
      children.push(
        bodyParagraph(
          `Make additional repayments towards your home loan of ${extraAmount} over and above the required minimum repayments to reduce the outstanding loan balance and overall interest payable. By contributing extra funds, the loan principal reduces faster, which results in less interest being charged over time and may shorten the loan term. Based on the current loan balance of ${amount} and interest rate of ${rate}, making an additional repayment of ${extraAmount} could result in an estimated interest saving of approximately ${saved} over the life of the loan, however this will depend on interest rate movements and repayment consistency.`,
        ),
        bodyParagraph(
          "We recommended implementing this strategy as it improves long-term cash flow and accelerates debt reduction, allowing you to build equity in your home sooner. We also discussed the importance of maintaining flexibility by ensuring any additional repayments are made into a loan with a redraw facility or offset account, so funds remain accessible if required. This strategy provides a low-risk, effective way to strengthen your financial position by reducing non-deductible debt. These projections are estimates only and should be reviewed periodically to ensure they remain appropriate based on your circumstances and any changes in interest rates.",
        ),
        subHeading("Loan Repayment Summary"),
        bodyParagraph(
          `Loan Amount: ${amount}  |  Interest Rate: ${rate}  |  Minimum Repayment: ${moneyWithDecimals(loan.minimumScenario?.minimumRepayment)} / ${(loan.paymentFrequency || "monthly").toLowerCase()}${Number(loan.termSaved) > 0 ? `  |  Term Saved: ${Number(loan.termSaved)} years` : ""}${Number(loan.interestSaved) > 0 ? `  |  Interest Saved: ${saved}` : ""}`,
          { italics: true },
        ),
        subHeading("Loan Amortisation — Year-by-Year"),
      );

      const extraRows = loan.withExtrasScenario?.rows || [];
      const minimumRows = loan.minimumScenario?.rows || [];
      const rowCount = Math.max(extraRows.length, minimumRows.length);
      const loanRows = Array.from({ length: rowCount }, (_, index) => {
        const extra = extraRows[index];
        const minimum = minimumRows[index];
        return [
          String(index + 1),
          extra ? money(extra.repayment) : "—",
          extra ? money(extra.principal) : "—",
          extra ? money(extra.interest) : "—",
          extra?.paidOff ? "Paid Off" : extra ? money(extra.loanBalance) : "—",
          minimum ? money(minimum.loanBalance) : "—",
          extra && extra.offsetAccount > 0 ? money(extra.offsetAccount) : "—",
          extra ? money(extra.netBalance) : "—",
        ];
      });
      children.push(
        makeTable(
          [
            "Yr",
            "Repayment (With Extra)",
            "Principal",
            "Interest",
            "Balance (With Extra)",
            "Balance (Min Only)",
            "Offset",
            "Net Balance",
          ],
          loanRows,
          [600, 1100, 1100, 1100, 1200, 1200, 1200, 1140],
          {
            size: 17,
            align: Array(8).fill(AlignmentType.RIGHT),
            headerAlign: Array(8).fill(AlignmentType.CENTER),
            cellOptions: (row, _rowIndex, column) =>
              column === 0
                ? { bold: true, align: AlignmentType.CENTER }
                : column === 3
                  ? { color: "B91C1C" }
                  : column === 4 && row[4] === "Paid Off"
                    ? { bold: true, color: "16A34A" }
                    : column === 7
                      ? { bold: true, color: NAVY }
                      : {},
          },
        ),
      );
    }

    appendInsuranceSection(children, summary.insurance);
    appendAgePensionSection(children, summary, selectedReviewAllData);

    const goalOn = (key) =>
      String(selectedReviewAllData?.reviewGoalQuestions?.[key] || "")
        .trim()
        .toLowerCase() === "yes";
    const areasCovered = [
      "their portfolio and its alignment to the agreed strategic asset allocation",
      projections.some((projection) => projection.salarySacrifice > 0)
        ? "their salary sacrifice arrangements"
        : null,
      goalOn("superProjection")
        ? "their long-term superannuation projections"
        : null,
      goalOn("retirementAdequacy")
        ? "the adequacy and longevity of their retirement income"
        : null,
      goalOn("taxPlanning") ? "their taxation position" : null,
      goalOn("loanSimulator") ? "their home loan and repayment strategy" : null,
      goalOn("insuranceNeeds") ? "their personal insurance needs" : null,
      goalOn("agePensionAssessment") ? "their Age Pension position" : null,
    ].filter(Boolean);

    children.push(
      sectionHeading("Outcome and Client Decisions"),
      bodyParagraph(
        `We met with ${clientPartner} on ${reportDate} for their scheduled annual review.${areasCovered.length ? ` Over the course of the meeting we reviewed ${joinList(areasCovered)}. Each of these was worked through with them, and the figures, projections and comparisons set out in this summary were shown and explained during the meeting.` : ""}`,
      ),
      bodyParagraph(
        summary.outcomeNote ||
          `${clientPartner} confirmed at the meeting that they understood what was discussed and were comfortable with the outcome of the review. No changes to their current arrangements were required at this time.`,
      ),
      ...(summary.isAnnualReview
        ? [
            bodyParagraph(
              `${clientPartner} confirmed they were comfortable with the outcome of the review. Their responses to each of the review questions raised at the meeting are recorded in the Annual Review Summary and the Review Question Responses table in this document.`,
            ),
          ]
        : []),
      sectionHeading("Next Steps"),
      bodyParagraph(
        "There is no additional cost to the client for this review. Ongoing monitoring will continue, with the next review scheduled in 12 months, or earlier if circumstances change.",
      ),
    );

    if (summary.taxComparisons?.length) {
      children.push(
        sectionHeading("Taxation — Full Tax Calculation"),
        bodyParagraph(
          "The following sets out the full estimated tax position for each person, comparing the current arrangement with the proposed strategy. Figures are estimates based on the information provided and current rates, and do not constitute tax advice.",
        ),
      );
      summary.taxComparisons.forEach((tax) => {
        children.push(
          subHeading(`${tax.name} — Tax Position (Current vs Proposed)`),
        );
        appendTaxTable(children, tax);
      });
    }

    const document = new Document({
      creator: "Denaro Wealth",
      title: "Review Meeting Summary",
      styles: {
        default: {
          document: {
            run: { font: FONT, size: 22, color: "404040" },
            paragraph: {
              alignment: AlignmentType.JUSTIFIED,
              spacing: { after: 100, line: 276 },
            },
          },
        },
      },
      sections: [
        {
          properties: {
            page: {
              size: { width: PAGE_WIDTH, height: 15840 },
              margin: {
                top: 1440,
                right: 1800,
                bottom: 1440,
                left: 1800,
                header: 720,
                footer: 720,
              },
            },
          },
          headers: { default: header },
          footers: { default: footer },
          children,
        },
      ],
    });

    const blob = await Packer.toBlob(document);
    const filename = (summary.clientName || "Client").replace(/\s+/g, "_");
    const isoDate = String(
      selectedReviewAllData?.scenario?.createdAt || new Date().toISOString(),
    ).slice(0, 10);
    saveAs(blob, `Review_Meeting_Summary_${filename}_${isoDate}.docx`);
    message.success("Word review summary downloaded successfully!");
  } catch (error) {
    console.error("Unable to generate Word review summary", error);
    message.error("Failed to generate the Word review summary.");
  }
};
