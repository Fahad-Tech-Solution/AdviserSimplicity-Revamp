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
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { message } from "antd";
import { saveAs } from "file-saver";
import denaroLogoUrl from "../../../../../../../../assets/image/Denaro_Wealth_Logo.png";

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

const display = (value) =>
  value === null || value === undefined || String(value).trim() === ""
    ? "—"
    : String(value);

const money = (value) => {
  const parsed = Number(String(value ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed) ? CURRENCY.format(parsed) : display(value);
};

const moneyWithDecimals = (value) => {
  const parsed = Number(String(value ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed)
    ? CURRENCY_DECIMALS.format(parsed)
    : display(value);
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
        children: [
          new TextRun({
            text: display(value),
            font: FONT,
            size: options.size ?? 20,
            bold: options.bold,
            color: options.color ?? (options.header ? "FFFFFF" : "404040"),
          }),
        ],
      }),
    ],
  });

const makeHeaderCell = (value, width, align = AlignmentType.CENTER) =>
  makeCell(value, width, {
    fill: NAVY,
    header: true,
    bold: true,
    align,
    size: 19,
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
      ),
    ),
  });
  const dataRows = rows.map(
    (row, rowIndex) =>
      new TableRow({
        cantSplit: true,
        children: row.map((value, index) => {
          const cellOptions = options.cellOptions?.(row, rowIndex, index) || {};
          return makeCell(value, widths[index], {
            fill: rowIndex % 2 === 1 ? "F9FAFB" : "FFFFFF",
            size: options.size ?? 18,
            align: options.align?.[index] ?? AlignmentType.LEFT,
            ...cellOptions,
          });
        }),
      }),
  );
  return new Table({
    width: {
      size: widths.reduce((total, width) => total + width, 0),
      type: WidthType.DXA,
    },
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

const chartParagraph = (data) =>
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 80, after: 160 },
    children: [
      new ImageRun({
        data,
        transformation: { width: 590, height: 216 },
      }),
    ],
  });

const makeTaxRows = ({ current, proposed }) => {
  const saving = current.totalTaxIncSuper - proposed.totalTaxIncSuper;
  const currentIncome = current.incomeBreakdown;
  const proposedIncome = proposed.incomeBreakdown;
  const currentDeductions = current.deductionBreakdown;
  const proposedDeductions = proposed.deductionBreakdown;
  const rows = [
    [
      "Gross Salary",
      money(currentIncome.salary),
      money(proposedIncome.salary),
      "—",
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
        currentValue === proposedValue
          ? "—"
          : `${proposedValue > currentValue ? "+" : "−"}${money(Math.abs(proposedValue - currentValue))}`,
      ]);
    }
  });
  rows.push(
    [
      "Salary Sacrifice / Concessional Contribution",
      money(currentDeductions.ss),
      money(proposedDeductions.ss),
      "—",
    ],
    [
      "Taxable Income",
      money(current.taxable),
      money(proposed.taxable),
      `−${money(current.taxable - proposed.taxable)}`,
    ],
    [
      "Income Tax (Basic)",
      money(current.baseTax),
      money(proposed.baseTax),
      `−${money(current.baseTax - proposed.baseTax)}`,
    ],
    [
      "Medicare Levy (2%)",
      money(current.medicare),
      money(proposed.medicare),
      `−${money(current.medicare - proposed.medicare)}`,
    ],
    ["Less LITO", `−${money(current.lito)}`, `−${money(proposed.lito)}`, "—"],
    [
      "Personal Tax Payable",
      money(current.totalTax),
      money(proposed.totalTax),
      `−${money(current.totalTax - proposed.totalTax)}`,
    ],
    [
      "Super Contributions Tax (15%)",
      money(current.superTax),
      money(proposed.superTax),
      `+${money(proposed.superTax - current.superTax)}`,
    ],
    [
      "Total Tax (Personal + Super)",
      money(current.totalTaxIncSuper),
      money(proposed.totalTaxIncSuper),
      money(-saving),
    ],
    [
      "Effective Tax Rate",
      `${current.taxable > 0 ? ((current.totalTax / current.taxable) * 100).toFixed(1) : "0.0"}%`,
      `${proposed.taxable > 0 ? ((proposed.totalTax / proposed.taxable) * 100).toFixed(1) : "0.0"}%`,
      "—",
    ],
    ["Estimated Tax Saving", "", "", money(saving)],
  );
  return { rows, saving };
};

const addSuperProjection = (children, projection) => {
  if (!projection.chart?.length || !projection.table?.length) return;
  if (children.length)
    children.push(bodyParagraph(projection.name, { bold: true, after: 40 }));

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
    row.difference,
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
                  ? { bold: true, color: "16A34A" }
                  : {},
    }),
  );
};

export const generateWordDocument = async (summary, selectedReviewAllData) => {
  try {
    console.log(summary)
    const logoResponse = await fetch(denaroLogoUrl);
    if (!logoResponse.ok) {
      throw new Error(`Unable to load Denaro logo (${logoResponse.status}).`);
    }
    const logoData = new Uint8Array(await logoResponse.arrayBuffer());
    const date = new Date(summary.date);
    const reviewNames = ["client", "partner"]
      .map((role) => selectedReviewAllData?.personalDetails?.[role]?.preferredName)
      .filter(Boolean);
    const reportDate = Number.isNaN(date.getTime())
      ? display(summary.date)
      : date.toLocaleDateString("en-AU");
    const householdName = display(
      summary.householdName || reviewNames.join(" & ") || "Client",
    );
    const people = summary.clientDetails || [];
    const reviewResponses = summary.questions || [];
    const loan = summary.loan;
    const projections = summary.superProjections || [];
    const retirementProjections = summary.retirementProjections || {};
    const insurance = summary.insurance || [];
    const agePensionAssessment = summary.agePensionAssessment;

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
        : loan && Number(String(loan.loanAmount).replace(/[^0-9.-]/g, "")) > 0
          ? [
              [
                "🏡  Home Loan",
                money(loan.loanAmount),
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
        `${summary.reviewSummaryNote || `We met with ${householdName} for their annual review. The matters recorded in this summary were discussed on that basis.`} Their responses to each of the review questions raised at the meeting are recorded in the Annual Review Summary and the Review Question Responses table in this document.`,
      ),
      subHeading("Review Question Responses"),
      makeTable(
        ["Question", "Response"],
        reviewResponses.map(({ question, answer }) => [question, answer]),
        [6360, 2280],
        {
          cellOptions: (row) => ({
            color:
              row[1] === "Yes"
                ? "C0392B"
                : row[1] === "—"
                  ? "777777"
                  : "1A7A2A",
            bold: row[1] !== "—",
          }),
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

    children.push(
      sectionHeading("Action Points — Strategies to Consider"),
      bodyParagraph(
        `No strategy prompts were triggered by the review responses or the client’s age. The full question-by-question prompt matrix is included in the Review Prompt Guide at the end of this document.`,
      ),
    );

    children.push(
      sectionHeading("Circumstances Discussed"),
      bodyParagraph(
        `We spoke with ${householdName} as part of their scheduled review. They confirmed there have been no significant or material changes to their personal details, financial needs, objectives, investment strategy, time horizon, or risk profile since the previous advice. The matters discussed at this meeting were therefore considered against the circumstances that formed the basis of that advice.`,
      ),
    );
    (summary.riskProfiles || []).forEach(({ name, riskProfile }) => {
      children.push(
        bodyParagraph(
          `${name} confirmed at the meeting that they remained a ${riskProfile} investor.`,
        ),
      );
    });

    children.push(
      sectionHeading("Matters Discussed and Agreed"),
      bodyParagraph(
        `The following matters were worked through with ${householdName} during the meeting. Each was discussed in the context of their objectives and current position, and what is recorded below reflects what was talked through and agreed on the day. The supporting figures, projections and tables referred to in the discussion follow in the sections below.`,
      ),
    );

    const salaryStrategy = projections.find(
      (projection) => projection.salarySacrifice > 0,
    );
    if (salaryStrategy) {
      const concessionalCap = 32500;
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
          `The total concessional contribution cap of ${money(concessionalCap)} per financial year includes employer Superannuation Guarantee contributions and all salary sacrifice amounts. Based on the projected employer contribution of ${money(employerContribution)}, an estimated ${money(capRemaining)} of concessional contribution cap remains available.`,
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
        const { rows, saving } = makeTaxRows(tax);
        // const taxChart = groupedBarChart(
        //   [
        //     {
        //       label: "Tax payable",
        //       values: [tax.current.netPayable, tax.proposed.netPayable].map(
        //         (value) => Number(value) || 0,
        //       ),
        //     },
        //   ],
        //   ["Current", "Proposed"],
        //   ["#2b3a5e", "#22c55e"],
        // );
        // if (taxChart) children.push(chartParagraph(taxChart));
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
              cellOptions: (row) =>
                row[0] === "Estimated Tax Saving"
                  ? { bold: true, fill: saving >= 0 ? "F0FDF4" : "FEF2F2" }
                  : row[0] === "Total Tax (Personal + Super)"
                    ? { bold: true, fill: "F2F2F2" }
                    : {},
            },
          ),
        );
        if (saving > 0) {
          const proposed = tax.proposed;
          children.push(
            bodyParagraph(
              `The above comparison demonstrates that by implementing the recommended salary sacrifice strategy, the client's estimated total tax payable (including contributions tax) is reduced by approximately ${money(saving)} in the current financial year. The net contribution credited to the client's superannuation account, after the applicable 15% contributions tax of ${money(proposed.superTax)}, is ${money(proposed.deductionBreakdown.ss * 0.85)}.`,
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
          `We discussed with ${householdName} that the projected balances are expressed in future dollars — that is, the actual dollar amount expected in the account at the end of the projection period. Because the cost of living rises over that period, those dollars will not buy what the same amount buys today. To make the difference clear, the projected balances are also shown in today's dollars, which is the equivalent purchasing power of that future balance measured against prices as they stand now. Today's-dollar figures are calculated by discounting the projected balance at an assumed inflation rate of 2.5% per annum over the projection period.`,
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

    const cashflow = retirementProjections.cashflow;
    const cashflowRows = cashflow?.rows || [];
    const retirementPeople = ["client", "partner"].filter(
      (key) => retirementProjections[key]?.rows?.length,
    );
    if (cashflowRows.length || retirementPeople.length) {
      children.push(
        sectionHeading("Retirement Adequacy and Household Cashflow Review"),
        bodyParagraph(
          "The retirement adequacy projections show the estimated account-based pension balance and household cashflow over time, using the assumptions recorded in the retirement adequacy calculator. These projections are illustrative and actual outcomes will depend on investment returns, withdrawals, expenses, and Age Pension eligibility.",
        ),
      );
    }

    if (cashflowRows.length) {
      const hasExpenses = cashflowRows.some(
        (row) => Number(row.livingExpenses) > 0,
      );
      const cashflowChart = groupedBarChart(
        cashflowRows.map((row) => ({
          label: row.yearLabel || row.financialYear || row.year,
          values: [
            Number(row.annualPayment) || 0,
            Number(row.agePension) || 0,
            ...(hasExpenses ? [Number(row.livingExpenses) || 0] : []),
          ],
        })),
        [
          "ABP Drawdown",
          "Age Pension",
          ...(hasExpenses ? ["Living Expenses"] : []),
        ],
        ["#2b3a5e", "#3b82f6", "#f59e0b"],
      );
      children.push(
        subHeading("Household Cashflow — Account-Based Pension and Age Pension"),
      );
      if (cashflowChart) children.push(chartParagraph(cashflowChart));
      children.push(
        subHeading("Cashflow — Year-by-Year Projection"),
        makeTable(
          [
            "Year",
            "Age",
            "Account-Based Pension",
            "Financial Investment",
            "Assessable Assets",
            "Deemed Income",
            "Age Pension",
            "ABP Drawdown",
            "Total Income",
            "Surplus / (Shortfall)",
          ],
          cashflowRows.map((row) => [
            row.financialYear || row.yearLabel || row.year,
            row.age ?? "—",
            money(row.closingBalance),
            money(row.financialInvestment),
            money(row.assessableAssets),
            money(row.deemedIncome),
            row.agePension == null ? "—" : money(row.agePension),
            money(row.annualPayment),
            money(row.totalIncome),
            row.surplus == null
              ? "—"
              : row.surplus < 0
                ? `(${money(Math.abs(row.surplus))})`
                : money(row.surplus),
          ]),
          [510, 510, 950, 850, 900, 830, 850, 850, 900, 1490],
          {
            size: 15,
            align: Array(10).fill(AlignmentType.RIGHT),
            headerAlign: Array(10).fill(AlignmentType.CENTER),
            cellOptions: (_row, _rowIndex, column) =>
              column === 0
                ? { bold: true, align: AlignmentType.CENTER }
                : column === 9
                  ? { bold: true }
                  : {},
          },
        ),
      );
    }

    retirementPeople.forEach((key) => {
      const projection = retirementProjections[key];
      const person = people.find((item) => item.key === key);
      const chart = groupedBarChart(
        projection.chartData.map((row) => ({
          label: row.year,
          values: [
            Number(row.minimumBalance) || 0,
            Number(row.calculatedBalance) || 0,
          ],
        })),
        ["Minimum Drawdown", "Calculated Projection"],
        ["#2b3a5e", "#22c55e"],
      );
      children.push(
        subHeading(
          person?.name
            ? `${person.name} — Account-Based Pension`
            : "Account-Based Pension — Balance Projection",
        ),
      );
      if (chart) children.push(chartParagraph(chart));
      children.push(
        subHeading("Account-Based Pension — Year-by-Year Projection"),
        makeTable(
          [
            "Year",
            "Age",
            "Opening Balance",
            "Top-Up",
            "One-Off Withdrawal",
            "Earnings",
            "Minimum Rate",
            "Annual Payment",
            "Closing Balance",
          ],
          projection.rows.map((row) => [
            row.financialYear || row.yearLabel || row.year,
            row.age ?? "—",
            money(row.openingBalance),
            money(row.topUp),
            money(row.oneOffWithdrawal),
            money(row.earnings),
            row.minimumRate == null
              ? "—"
              : `${(Number(row.minimumRate) * 100).toFixed(1)}%`,
            money(row.annualPayment),
            money(row.closingBalance),
          ]),
          [600, 500, 1120, 800, 1150, 900, 850, 1050, 1670],
          {
            size: 16,
            align: Array(9).fill(AlignmentType.RIGHT),
            headerAlign: Array(9).fill(AlignmentType.CENTER),
            cellOptions: (_row, _rowIndex, column) =>
              column === 0
                ? { bold: true, align: AlignmentType.CENTER }
                : column === 8
                  ? { bold: true, color: "1D4ED8" }
                  : {},
          },
        ),
      );
    });

    if (loan) {
      const extraAmount = money(loan.extraRepayments);
      const amount = money(loan.loanAmount);
      const rate = `${Number(String(loan.interestRate).replace(/[^0-9.]/g, "") || 0).toFixed(1)}%`;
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

    if (insurance.length) {
      children.push(
        sectionHeading("Insurance Needs Analysis"),
        bodyParagraph(
          "A personal insurance needs analysis was prepared to assess Life, Total and Permanent Disability (TPD), Trauma, and Income Protection requirements. The figures below reflect the information and assumptions recorded in the insurance needs calculator.",
        ),
      );
      insurance.forEach((insurancePerson) => {
        const chart = groupedBarChart(
          insurancePerson.chartData.map((row) => ({
            label: row.category,
            values: [
              Number(row.currentCover) || 0,
              Number(row.shortfall) || 0,
            ],
          })),
          ["Existing Cover", "Additional Cover Required"],
          ["#2b3a5e", "#22c55e"],
        );
        const detailedRows = insurancePerson.detailedRows || [];
        children.push(
          subHeading(insurancePerson.person),
          bodyParagraph(
            `Assumptions: investment return ${Number(insurancePerson.assumptions.investmentReturn ?? 5).toFixed(2)}% p.a., inflation ${Number(insurancePerson.assumptions.inflation ?? 2.5).toFixed(2)}% p.a., real discount rate ${((Number(insurancePerson.assumptions.investmentReturn ?? 5) / 100 + 1) / (Number(insurancePerson.assumptions.inflation ?? 2.5) / 100 + 1) - 1) * 100}% p.a.`,
            { italics: true, size: 18 },
          ),
        );
        if (chart) children.push(chartParagraph(chart));
        if (detailedRows.length) {
          children.push(
            subHeading("Insurance Needs — Calculation"),
            makeTable(
              ["Need / Asset", "Life", "TPD", "Trauma"],
              detailedRows.map((row) => [
                row.label,
                ...["life", "tpd", "trauma"].map((key) => {
                  const value = row[key];
                  if (value === "" || value === null || value === undefined) {
                    return "—";
                  }
                  return typeof value === "number" ? money(value) : String(value);
                }),
              ]),
              [3600, 1680, 1680, 1680],
              {
                size: 16,
                align: [
                  AlignmentType.LEFT,
                  AlignmentType.RIGHT,
                  AlignmentType.RIGHT,
                  AlignmentType.RIGHT,
                ],
                cellOptions: (_row, rowIndex) =>
                  detailedRows[rowIndex]?.rowType === "section"
                    ? { fill: "E8EEF6", bold: true, color: NAVY }
                    : detailedRows[rowIndex]?.rowType === "total" ||
                        detailedRows[rowIndex]?.rowType === "cover"
                      ? { bold: true }
                      : {},
              },
            ),
          );
        }
        children.push(
          subHeading("Recommended Cover"),
          makeTable(
            ["Cover Type", "Existing Cover", "Calculated Need", "Shortfall / Surplus", "Recommended"],
            insurancePerson.cover.map((cover) => [
              cover.type,
              money(cover.existing),
              money(cover.required),
              money(cover.gap),
              money(cover.recommended),
            ]),
            [1500, 1650, 1650, 1900, 1940],
            {
              size: 16,
              align: Array(5).fill(AlignmentType.RIGHT),
              headerAlign: Array(5).fill(AlignmentType.CENTER),
              cellOptions: (_row, _rowIndex, column) =>
                column === 0
                  ? { bold: true, align: AlignmentType.LEFT }
                  : column === 3
                    ? { bold: true, color: "B91C1C" }
                    : {},
            },
          ),
        );
        const premiumRows = insurancePerson.premiumProjection || [];
        if (premiumRows.length) {
          const premiumChart = groupedBarChart(
            premiumRows.map((row) => ({
              label: `Age ${row.age}`,
              values: [
                Number(row.life) || 0,
                Number(row.tpd) || 0,
                Number(row.trauma) || 0,
                Number(row.ip) || 0,
              ],
            })),
            ["Life", "TPD", "Trauma", "Income Protection"],
            ["#2b3a5e", "#3b82f6", "#22c55e", "#f59e0b"],
          );
          children.push(
            subHeading("Cost of Cover — Annual Premium Projection"),
          );
          if (premiumChart) children.push(chartParagraph(premiumChart));
          children.push(
            makeTable(
              [
                "Age",
                "Life",
                "TPD",
                "Trauma",
                "Income Protection",
                "Annual Total",
                "Cumulative Premium",
              ],
              premiumRows.map((row) => [
                row.age,
                money(row.life),
                money(row.tpd),
                money(row.trauma),
                money(row.ip),
                money(row.total),
                money(row.cumulative),
              ]),
              [600, 950, 950, 950, 1500, 1500, 2190],
              {
                size: 16,
                align: Array(7).fill(AlignmentType.RIGHT),
                headerAlign: Array(7).fill(AlignmentType.CENTER),
                cellOptions: (_row, _rowIndex, column) =>
                  column === 0
                    ? { bold: true, align: AlignmentType.CENTER }
                    : column === 5 || column === 6
                      ? { bold: true }
                      : {},
              },
            ),
          );
        }
        children.push(
          subHeading("Income Protection"),
          makeTable(
            ["Item", "Amount"],
            [
              ["Annual income to be covered", money(insurancePerson.ip.annualIncome)],
              ["Monthly income benefit", moneyWithDecimals(insurancePerson.ip.monthlyBenefit)],
              ["Monthly super contribution cover", moneyWithDecimals(insurancePerson.ip.monthlySuper)],
              ["Existing monthly cover", moneyWithDecimals(insurancePerson.ip.existing)],
              ["Total monthly cover required", moneyWithDecimals(insurancePerson.ip.required)],
              ["Monthly shortfall / surplus", moneyWithDecimals(insurancePerson.ip.gap)],
              ["Net monthly benefit after tax", moneyWithDecimals(insurancePerson.ip.netMonthlyAfterTax)],
              ["Waiting / benefit period", `${insurancePerson.ip.waitingPeriod} / ${insurancePerson.ip.benefitPeriod}`],
            ],
            [5760, 2880],
            {
              align: [AlignmentType.LEFT, AlignmentType.RIGHT],
              cellOptions: (_row, rowIndex) => ({
                bold: rowIndex === 4 || rowIndex === 5,
              }),
            },
          ),
        );
      });
    }

    if (agePensionAssessment) {
      const agePensionChart = groupedBarChart(
        agePensionAssessment.graphData.map((row) => ({
          label: row.person,
          values: [
            Number(row.actualPension) || 0,
            Number(row.assetsTestPension) || 0,
            Number(row.incomeTestPension) || 0,
            Number(row.maxPension) || 0,
          ],
        })),
        ["Assessed Pension", "Assets Test", "Income Test", "Maximum Pension"],
        ["#22c55e", "#3b82f6", "#f59e0b", "#2b3a5e"],
      );
      const agePensionHeaders = [
        "Assessment Item",
        summary.people?.[0]?.name || "Client",
        summary.people?.[1]?.name || "Partner",
        "Total",
      ];
      const makeAgePensionRows = (rows = []) =>
        rows.map((row) => [row.item, row.client, row.partner, row.total]);
      children.push(
        sectionHeading("Age Pension Assessment"),
        bodyParagraph(
          `Assessment outcome: ${agePensionAssessment.status}. Combined annual pension: ${money(agePensionAssessment.combinedPension)} (${money(agePensionAssessment.combinedPension / 26)} per fortnight). Determining test: ${agePensionAssessment.determiningTest || "—"}.`,
        ),
      );
      if (agePensionChart) children.push(chartParagraph(agePensionChart));
      children.push(
        subHeading("Assets Test Assessment"),
        makeTable(
          agePensionHeaders,
          makeAgePensionRows(agePensionAssessment.assetRows),
          [3240, 1800, 1800, 1800],
          {
            size: 16,
            align: [
              AlignmentType.LEFT,
              AlignmentType.RIGHT,
              AlignmentType.RIGHT,
              AlignmentType.RIGHT,
            ],
            cellOptions: (_row, rowIndex) =>
              agePensionAssessment.assetRows[rowIndex]?.isHighlighted
                ? { bold: true, fill: "F2F2F2" }
                : {},
          },
        ),
        subHeading("Income Test Assessment"),
        makeTable(
          agePensionHeaders,
          makeAgePensionRows(agePensionAssessment.incomeRows),
          [3240, 1800, 1800, 1800],
          {
            size: 16,
            align: [
              AlignmentType.LEFT,
              AlignmentType.RIGHT,
              AlignmentType.RIGHT,
              AlignmentType.RIGHT,
            ],
            cellOptions: (_row, rowIndex) =>
              agePensionAssessment.incomeRows[rowIndex]?.isHighlighted
                ? { bold: true, fill: "F2F2F2" }
                : {},
          },
        ),
      );
    }

    children.push(
      sectionHeading("Outcome and Client Decisions"),
      bodyParagraph(
        summary.outcomeNote ||
          `${householdName} confirmed at the meeting that they understood what was discussed and were comfortable with the outcome of the review. No changes to their current arrangements were required at this time.`,
      ),
      ...(summary.isAnnualReview
        ? [
            bodyParagraph(
              `${householdName} confirmed they were comfortable with the outcome of the review. Their responses to each of the review questions raised at the meeting are recorded in the Annual Review Summary and the Review Question Responses table in this document.`,
            ),
          ]
        : []),
      sectionHeading("Next Steps"),
      bodyParagraph(
        "There is no additional cost to the client for this review. Ongoing monitoring will continue, with the next review scheduled in 12 months, or earlier if circumstances change.",
      ),
    );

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
    const filename = householdName
      .replace(/[^a-z0-9]+/gi, "_")
      .replace(/^_|_$/g, "");
    saveAs(blob, `Review_Meeting_Summary_${filename || "Client"}.docx`);
    message.success("Word review summary downloaded successfully!");
  } catch (error) {
    console.error("Unable to generate Word review summary", error);
    message.error("Failed to generate the Word review summary.");
  }
};
