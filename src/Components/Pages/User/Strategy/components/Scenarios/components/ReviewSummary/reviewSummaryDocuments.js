import {
  calculateInsuranceNeeds,
  getAgeFromDob,
  projectInsurancePremiums,
} from "../InsuranceNeeds/insuranceNeedsCalculations.js";
import { calculateLoanResults } from "../LoanSimulator/LoanSimulator.jsx";
import {
  calculateTaxPlanningProfile,
  estimateConcessionalTaxSaving,
} from "../ReviewsTaxPlanning/taxPlanningCalculations.js";
import { calculateProjections } from "../ScenariosSuperProjection.jsx";
import { calculateRetirementAdequacyData } from "../RetirementAdequacy/retirementAdequacyModel.js";
import { calculateAgePensionAssessment } from "../ReviewAgePensionAssessment/ReviewAgePensionAssessment.jsx";

const REVIEW_QUESTION_LABELS = {
  income: "Income changed",
  employment: "Employment changed",
  health: "Health changed",
  dependants: "Dependants changed",
  goals: "Goals changed",
  incomeNeed: "Needs more income from investments",
  happyWithInvestments: "Happy with current investments",
  insurance: "Life insurance reviewed",
  address: "Address changed",
  inheritance: "Expecting inheritance in next 12 months",
  lifestyleSpending: "Money needed for car, renovations or holiday",
  homeLoan: "Still has a home loan",
  extraSuper: "Putting extra money into super",
};

const MONEY_FORMATTER = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  maximumFractionDigits: 0,
});

function toNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const raw = String(value ?? "").trim();
  if (!raw) return 0;
  const negative = raw.startsWith("(") && raw.endsWith(")");
  const parsed = Number(raw.replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed) ? (negative ? -Math.abs(parsed) : parsed) : 0;
}

function formatMoney(value) {
  return MONEY_FORMATTER.format(Number(value) || 0);
}

function parseAuDate(value) {
  if (value instanceof Date)
    return Number.isNaN(value.getTime()) ? null : value;
  if (!value) return null;
  const raw = String(value).trim();
  const match = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const date = match
    ? new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]))
    : new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

function hasNumericData(value) {
  if (!value || typeof value !== "object") return false;
  return Object.values(value).some((item) => {
    if (item && typeof item === "object") return hasNumericData(item);
    return toNumber(item) !== 0;
  });
}

function getPersonName(reviewData, selectedClient, role) {
  const details = reviewData?.personalDetails?.[role] || {};
  const clientRecord = selectedClient?.[role] || {};
  const name =
    details.preferredName ||
    details.name ||
    (role === "client"
      ? clientRecord.clientPreferredName ||
        clientRecord.clientName ||
        clientRecord.name
      : clientRecord.partnerPreferredName ||
        clientRecord.partnerName ||
        clientRecord.name);
  return String(name || (role === "client" ? "Client" : "Partner")).trim();
}

function getReviewQuestions(reviewData) {
  const answers = reviewData?.whatChanges || {};
  return Object.entries(REVIEW_QUESTION_LABELS).map(([key, question]) => ({
    key,
    question,
    answer:
      answers[key] === undefined || answers[key] === ""
        ? "—"
        : String(answers[key]),
    notes: String(answers[`${key}_notes`] || ""),
  }));
}

function buildInsuranceResults(
  reviewData,
  selectedClient,
  taxRatesSchema,
  people,
) {
  const section =
    reviewData?.insuranceNeedsDetails ||
    (reviewData?.insuranceNeeds && typeof reviewData.insuranceNeeds === "object"
      ? reviewData.insuranceNeeds
      : {});
  const mortgageAmount =
    reviewData?.loanSimulatorDetails?.loanSetup?.homeLoanTotal;

  return people.flatMap((person) => {
    const profile = section?.[person.key];
    if (!profile || !hasNumericData(profile)) return [];
    const age = getAgeFromDob(
      reviewData?.personalDetails?.[person.key]?.DOB ||
        selectedClient?.[person.key]?.DOB ||
        selectedClient?.[person.key]?.dob,
    );
    const calculated = calculateInsuranceNeeds(profile, age, taxRatesSchema, {
      mortgageAmount,
    });
    const premiumProjection = projectInsurancePremiums(profile, age, "10y");
    return [
      {
        person: person.name,
        age,
        assumptions: profile.assumptions || {},
        calculationRows: calculated.detailedRows.map((row) => ({
          label: row.label,
          value:
            ["life", "tpd", "trauma"]
              .filter((type) => row[type] !== "" && row[type] !== undefined)
              .map((type) => {
                const amount = row[type];
                const formatted = Number.isFinite(Number(amount))
                  ? formatMoney(amount)
                  : String(amount);
                return `${type.toUpperCase()}: ${formatted}`;
              })
              .join(" · ") || "—",
        })),
        detailedRows: calculated.detailedRows,
        cover: ["life", "tpd", "trauma"].map((key) => ({
          type:
            key.toUpperCase() === "TPD"
              ? "TPD"
              : key[0].toUpperCase() + key.slice(1),
          existing: calculated.existingByType[key],
          required: Math.max(0, calculated.coverRequiredByType[key]),
          totalNeed: calculated.totalNeedsByType[key],
          gap:
            calculated.coverRequiredByType[key] -
            calculated.existingByType[key],
          recommended: calculated.recommendedByType[key],
        })),
        chartData: [
          ...["life", "tpd", "trauma"].map((key) => ({
            category:
              key === "tpd" ? "TPD" : key[0].toUpperCase() + key.slice(1),
            currentCover: calculated.existingByType[key],
            shortfall: Math.max(
              0,
              calculated.totalNeedsByType[key] - calculated.existingByType[key],
            ),
          })),
          {
            category: "IP (annualised)",
            currentCover: calculated.ip.existingMonthly * 12,
            shortfall: Math.max(0, calculated.ip.shortfall * 12),
          },
        ],
        premiumProjection: premiumProjection.rows,
        ip: {
          annualIncome: calculated.ip.annualIncome,
          annualBenefit: calculated.ip.annualBenefit,
          annualSuper: calculated.ip.annualSuper,
          monthlyBenefit: calculated.ip.monthlyBenefit,
          monthlySuper: calculated.ip.monthlySuper,
          existing: calculated.ip.existingMonthly,
          required: calculated.ip.monthlyBenefit + calculated.ip.monthlySuper,
          gap: calculated.ip.shortfall,
          netMonthlyAfterTax: calculated.ip.netMonthlyAfterTax,
          waitingPeriod:
            profile.incomeProtectionDetails?.waitingPeriod || "30 days",
          benefitPeriod:
            profile.incomeProtectionDetails?.benefitPeriod || "To age 65",
        },
      },
    ];
  });
}

function buildSummarySections(
  reviewData,
  selectedClient,
  taxRatesSchema,
  people,
) {
  const sections = [];
  const personal = reviewData?.personalDetails || {};
  const goalQuestions = reviewData?.reviewGoalQuestions || {};
  const isSectionSelected = (key) =>
    String(goalQuestions[key] || "")
      .trim()
      .toLowerCase() === "yes";
  const superProjections = [];
  const taxComparisons = [];
  const clientDetails = people.map(({ key, name }) => {
    const person = personal[key] || {};
    const personalRows = Object.entries(person)
      .filter(
        ([field, value]) =>
          !field.startsWith("_") &&
          ![
            "preferredName",
            "firstName",
            "lastName",
            "fullName",
            "name",
          ].includes(field) &&
          !/(createdAt|updatedAt)$/i.test(field) &&
          ["string", "number", "boolean"].includes(typeof value) &&
          String(value).trim() !== "",
      )
      .map(([field, value]) => ({
        label: `${name} — ${field === "DOB" ? "Date of birth" : field.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase())}`,
        value:
          field === "DOB" && !Number.isNaN(new Date(value).getTime())
            ? new Date(value).toLocaleDateString("en-AU")
            : String(value),
      }));
    return [{ label: "Review participant", value: name }, ...personalRows];
  });
  if (clientDetails.length) {
    sections.push({ title: "Client Details", rows: clientDetails.flat() });
  }

  const superData = reviewData?.superannuationDetails || {};
  const superRows = people.flatMap(({ key, name }) => {
    if (!isSectionSelected("superProjection")) return [];
    const profile = superData[key];
    if (!profile || !hasNumericData(profile)) return [];
    const projection = calculateProjections(
      profile,
      getAgeFromDob(personal?.[key]?.DOB || selectedClient?.[key]?.DOB),
    );
    const finalRow = projection.chart.at(-1);
    if (!finalRow) return [];
    const annualSalary = toNumber(profile.incomeFromBusinessTotal);
    const salarySacrifice = toNumber(profile.ssPersonalConcessional);
    superProjections.push({
      key,
      name,
      currentBalance: toNumber(profile.superAnnuationTotal),
      annualSalary,
      salarySacrifice,
      annualTaxSaving: estimateConcessionalTaxSaving(
        annualSalary,
        salarySacrifice,
        taxRatesSchema,
      ),
      sgcPercent: toNumber(profile.sgcPercent) || 12,
      annualEmployerContribution:
        toNumber(profile.incomeFromBusinessTotal) *
        ((toNumber(profile.sgcPercent) || 12) / 100),
      years: projection.chart.length,
      investmentReturn: toNumber(profile.investmentReturn) || 5,
      chart: projection.chart,
      table: projection.table,
    });
    return [
      {
        label: `${name} — current super balance`,
        value: formatMoney(toNumber(profile.superAnnuationTotal)),
      },
      {
        label: `${name} — annual income`,
        value: formatMoney(toNumber(profile.incomeFromBusinessTotal)),
      },
      {
        label: `${name} — salary sacrifice`,
        value: formatMoney(toNumber(profile.ssPersonalConcessional)),
      },
      {
        label: `${name} — projected years`,
        value: String(projection.chart.length),
      },
      {
        label: `${name} — assumed investment return`,
        value: `${toNumber(profile.investmentReturn) || 5}% p.a.`,
      },
      {
        label: `${name} — projected balance`,
        value: formatMoney(finalRow.withStrategy),
      },
      {
        label: `${name} — without additional strategy`,
        value: formatMoney(finalRow.minimumSG),
      },
      {
        label: `${name} — strategy difference`,
        value: formatMoney(finalRow.withStrategy - finalRow.minimumSG),
      },
    ];
  });
  if (superRows.length)
    sections.push({ title: "Superannuation Projection", rows: superRows });

  const loan = isSectionSelected("loanSimulator")
    ? calculateLoanResults(reviewData?.loanSimulatorDetails)
    : null;
  if (loan) {
    const setup = reviewData.loanSimulatorDetails.loanSetup || {};
    const extras = reviewData.loanSimulatorDetails.extrasAndOffsets || {};
    sections.push({
      title: "Home Loan Strategy",
      rows: [
        {
          label: "Current loan balance",
          value: formatMoney(toNumber(setup.homeLoanTotal)),
        },
        {
          label: "Interest rate",
          value: `${toNumber(setup.interestRate)}% p.a.`,
        },
        { label: "Loan term", value: `${toNumber(setup.termYears)} years` },
        { label: "Repayment frequency", value: loan.frequencyLabel },
        {
          label: "Additional repayments and surplus cash",
          value: formatMoney(
            toNumber(extras.extraRepayments) + toNumber(extras.surplusCash),
          ),
        },
        {
          label: "Offset balance",
          value: formatMoney(toNumber(extras.offsetAccountBalance)),
        },
        { label: "Interest saved", value: formatMoney(loan.interestSaved) },
        { label: "Term saved", value: `${loan.termSaved} years` },
      ],
    });
  }

  const retirement = reviewData?.retirementAdequacyDetails || {};
  const retirementProjections = {};
  const retirementRows = people.flatMap(({ key, name }) => {
    if (!isSectionSelected("retirementAdequacy")) return [];
    const person = retirement[key];
    if (!person || !hasNumericData(person)) return [];
    const projection = calculateRetirementAdequacyData(reviewData, key);
    if (projection.rows?.length) retirementProjections[key] = projection;
    return [
      {
        label: `${name} — account-based pension balance`,
        value: formatMoney(toNumber(person.accountBasedPensionTotal)),
      },
      {
        label: `${name} — non-concessional top-up`,
        value: formatMoney(toNumber(person.nccTopUp)),
      },
      {
        label: `${name} — top-up timing`,
        value: String(person.nccTopUpYear || "—"),
      },
      {
        label: `${name} — annual pension withdrawal`,
        value: formatMoney(toNumber(person.withdrawalAmount)),
      },
      {
        label: `${name} — investment return`,
        value: `${toNumber(person.investmentReturn)}% p.a.`,
      },
      {
        label: `${name} — risk profile`,
        value: String(person.riskGoal || "—"),
      },
    ];
  });
  if (retirementRows.length) {
    sections.push({
      title: "Retirement Adequacy",
      rows: [
        {
          label: "Pension start date",
          value: retirement.pensionStartDate
            ? new Date(retirement.pensionStartDate).toLocaleDateString("en-AU")
            : "—",
        },
        {
          label: "Include Age Pension projection",
          value: String(retirement.includeAgePension || "—"),
        },
        ...retirementRows,
      ],
    });
  }
  if (retirementRows.length) {
    const cashflow = calculateRetirementAdequacyData(reviewData, "cashflow");
    if (cashflow.rows?.length) retirementProjections.cashflow = cashflow;
  }

  const agePensionData = isSectionSelected("agePensionAssessment")
    ? reviewData?.agePensionAssessmentDetails || reviewData?.agePensionDetails
    : null;
  let agePensionAssessment = null;
  if (agePensionData && hasNumericData(agePensionData)) {
    agePensionAssessment = calculateAgePensionAssessment(
      agePensionData,
      reviewData?.personalDetails,
      reviewData?.reviewRateReference,
    );
    const assessment = agePensionAssessment;
    sections.push({
      title: "Age Pension Assessment",
      rows: [
        { label: "Assessment result", value: assessment.status },
        {
          label: "Combined annual pension",
          value: formatMoney(assessment.combinedPension),
        },
        {
          label: "Fortnightly pension",
          value: formatMoney(assessment.combinedPension / 26),
        },
        {
          label: "Maximum annual pension",
          value: formatMoney(assessment.maxPension),
        },
        {
          label: "Pension reduction",
          value: formatMoney(assessment.pensionLost),
        },
        {
          label: "Assessable assets",
          value: formatMoney(assessment.totalAssets),
        },
        {
          label: "Assessable income",
          value: formatMoney(assessment.totalAssessableIncome),
        },
        { label: "Determining test", value: assessment.determiningTest || "—" },
      ],
    });
  }

  const insurance = isSectionSelected("insuranceNeeds")
    ? buildInsuranceResults(reviewData, selectedClient, taxRatesSchema, people)
    : [];
  insurance.forEach((insurancePerson) => {
    sections.push({
      title: `Insurance Needs — ${insurancePerson.person}`,
      rows: [
        ...(Array.isArray(insurancePerson.calculationRows)
          ? insurancePerson.calculationRows
          : []),
        ...insurancePerson.cover.map(({ type, existing, required, gap }) => ({
          label: `${type} — existing / required / shortfall`,
          value: `${formatMoney(existing)} / ${formatMoney(required)} / ${formatMoney(gap)}`,
        })),
        {
          label:
            "Income protection — existing / required / shortfall (monthly)",
          value: `${formatMoney(insurancePerson.ip.existing)} / ${formatMoney(insurancePerson.ip.required)} / ${formatMoney(insurancePerson.ip.gap)}`,
        },
      ],
    });
  });

  const taxData = reviewData?.taxPlanningDetails || {};
  const taxRows = people.flatMap(({ key, name }) => {
    if (!isSectionSelected("taxPlanning")) return [];
    const profile = taxData[key];
    if (!profile || !hasNumericData(profile)) return [];
    const calculation = calculateTaxPlanningProfile(profile, taxRatesSchema);
    if (!calculation.current || !calculation.proposed) return [];
    taxComparisons.push({
      key,
      name,
      current: calculation.current,
      proposed: calculation.proposed,
      difference:
        (toNumber(calculation?.current) || 0) -
        (toNumber(calculation?.proposed) || 0),
    });
    return [
      ...calculation.tableRows
        .filter((row) => row.type !== "section")
        .map((row) => ({
          label: `${name} — ${row.label}`,
          value: `Current: ${formatMoney(row.currentValue)} · Proposed: ${formatMoney(row.proposedValue)} · Difference: ${formatMoney(toNumber(row.currentValue) - toNumber(row.proposedValue))}`,
        })),
    ];
  });
  if (taxRows.length) sections.push({ title: "Tax Planning", rows: taxRows });

  const questions = getReviewQuestions(reviewData);
  sections.push({
    title: "Annual Review Questions",
    rows: questions.map(({ question, answer, notes }) => ({
      label: question,
      value: notes ? `${answer} — ${notes}` : answer,
    })),
  });
  return {
    sections,
    insurance,
    loan,
    questions,
    superProjections,
    taxComparisons,
    retirementProjections,
    agePensionAssessment,
  };
}

export function buildReviewSummaryData(
  reviewData = {},
  selectedClient = {},
  taxRatesSchema,
) {
  const ownerValues = reviewData?.personalDetails?.owner;
  const hasPartner = String(ownerValues ?? "")
    .toLowerCase()
    .includes("partner");
  const people = [
    {
      key: "client",
      name: getPersonName(reviewData, selectedClient, "client"),
    },
    ...(hasPartner
      ? [
          {
            key: "partner",
            name: getPersonName(reviewData, selectedClient, "partner"),
          },
        ]
      : []),
  ];
  const {
    sections,
    insurance,
    loan,
    questions,
    superProjections,
    taxComparisons,
    retirementProjections,
    agePensionAssessment,
  } = buildSummarySections(reviewData, selectedClient, taxRatesSchema, people);
  const totalInsuranceShortfall = insurance.reduce(
    (total, person) =>
      total +
      person.cover.reduce(
        (coverTotal, cover) => coverTotal + Math.max(0, cover.gap),
        0,
      ),
    0,
  );
  const superProjection = sections.find(
    (section) => section.title === "Superannuation Projection",
  );
  const superStrategyDifference = superProjection?.rows
    ?.filter((row) => row.label.endsWith("strategy difference"))
    .reduce((total, row) => total + toNumber(row.value), 0);
  const pensionSection = sections.find(
    (section) => section.title === "Age Pension Assessment",
  );
  const loanSetup = reviewData?.loanSimulatorDetails?.loanSetup || {};
  const detailedLoan = loan
    ? {
        ...loan,
        loanAmount: formatMoney(toNumber(loanSetup.homeLoanTotal)),
        interestRate: `${toNumber(loanSetup.interestRate)}% p.a.`,
        termSaved: Number(loan.termSaved || 0).toFixed(1),
        extraRepayments:
          toNumber(
            reviewData?.loanSimulatorDetails?.extrasAndOffsets?.extraRepayments,
          ) +
          toNumber(
            reviewData?.loanSimulatorDetails?.extrasAndOffsets?.surplusCash,
          ),
        offsetBalance: toNumber(
          reviewData?.loanSimulatorDetails?.extrasAndOffsets
            ?.offsetAccountBalance,
        ),
        paymentFrequency: loan.frequencyLabel,
      }
    : null;
  const clientName = people[0].name;
  const partnerName = people[1]?.name || "";
  const householdName = partnerName
    ? `${clientName} & ${partnerName}`
    : clientName;
  const dateValue =
    reviewData?.scenario?.reviewDate ||
    reviewData?.scenario?.meetingDate ||
    reviewData?.scenario?.createdAt ||
    new Date().toISOString();
  const date = parseAuDate(dateValue);
  const dateText = !date
    ? new Date().toLocaleDateString("en-AU")
    : date.toLocaleDateString("en-AU");
  const personal = reviewData?.personalDetails || {};
  const clientDetails = people.map(({ key, name }) => {
    const detail = personal?.[key] || {};
    const dob =
      detail.DOB || selectedClient?.[key]?.DOB || selectedClient?.[key]?.dob;
    const age = getAgeFromDob(dob);
    const retirementAge = toNumber(detail.plannedRetirementAge);
    return {
      key,
      name,
      dateOfBirth: parseAuDate(dob)
        ? parseAuDate(dob).toLocaleDateString("en-AU")
        : "Not set",
      age: age || null,
      salary: toNumber(
        detail.incomeFromBusinessTotal ||
          reviewData?.superannuationDetails?.[key]?.incomeFromBusinessTotal,
      ),
      yearsToRetirement:
        retirementAge > age && age > 0
          ? retirementAge - age
          : age === retirementAge
            ? 0
            : null,
      riskProfile: detail.riskGoal || "Balanced",
      superBalance: toNumber(
        detail.superAnnuationTotal ||
          reviewData?.superannuationDetails?.[key]?.superAnnuationTotal,
      ),
      pensionBalance: toNumber(
        detail.accountBasedPensionTotal ||
          reviewData?.retirementAdequacyDetails?.[key]
            ?.accountBasedPensionTotal,
      ),
    };
  });
  const annualReviewChanges = questions
    .filter(
      ({ key, answer }) =>
        key !== "happyWithInvestments" &&
        key !== "insurance" &&
        answer.toLowerCase() === "yes",
    )
    .map(({ question }) => question.toLowerCase());
  const reviewSummaryNote = annualReviewChanges.length
    ? `We met with ${clientName} for their annual review. ${clientName} advised of the following changes since the previous review: ${annualReviewChanges.join(", ")}. All other aspects of their personal circumstances remain unchanged. The matters recorded in this summary were discussed having regard to that updated information.`
    : `We met with ${clientName} for their annual review. ${clientName} confirmed there have been no material changes to their personal circumstances since the previous review, and all aspects of their situation remain unchanged. The matters recorded in this summary were discussed on that basis.`;
  const salarySacrificeDiscussed = superProjections.some(
    (projection) => projection.salarySacrifice > 0,
  );
  const agreedMatters = [
    "the portfolio switch and rebalance",
    ...(salarySacrificeDiscussed
      ? ["continuing the salary sacrifice arrangement"]
      : []),
  ];
  const outcomeNote = `${householdName} confirmed at the meeting that they understood what was discussed and agreed to proceed with ${agreedMatters.join(" and ")}. The implications and any cost difference were explained during the meeting and they agreed to proceed. No other products or alternatives were considered, as their current Colonial First State wholesale Platform continued to be suitable and meet their needs.`;

  return {
    clientName,
    partnerName,
    householdName,
    date: dateText,
    attendees: `${partnerName ? `${clientName} and ${partnerName}` : clientName}, and Natalino Lidestri (Adviser)`,
    meetingType: "Scheduled annual review",
    isAnnualReview: true,
    mattersCovered: [
      "Rebalance",
      ...(salarySacrificeDiscussed ? ["Salary Sacrifice"] : []),
    ],
    clientDetails,
    riskProfiles: clientDetails.map(({ name, riskProfile }) => ({
      name,
      riskProfile,
    })),
    reviewSummaryNote,
    outcomeNote,
    superProjections,
    taxComparisons,
    people,
    sections,
    insurance,
    loan: detailedLoan,
    retirementProjections,
    agePensionAssessment,
    questions,
    highlights: [
      ...(loan
        ? [{ label: "Interest saved", value: formatMoney(loan.interestSaved) }]
        : []),
      ...(superProjection?.rows?.length
        ? [
            {
              label: "Super strategy difference",
              value: formatMoney(superStrategyDifference),
            },
          ]
        : []),
      ...(pensionSection
        ? [
            {
              label: "Annual Age Pension",
              value: pensionSection.rows[1]?.value || "—",
            },
          ]
        : []),
      ...(insurance.length
        ? [
            {
              label: "Life, TPD & trauma shortfall",
              value: formatMoney(totalInsuranceShortfall),
            },
          ]
        : []),
    ].slice(0, 4),
    nextSteps: [
      ...(String(reviewData?.whatChanges?.extraSuper || "").toLowerCase() ===
      "yes"
        ? ["Review additional super contributions."]
        : []),
      ...(String(reviewData?.whatChanges?.insurance || "").toLowerCase() ===
        "yes" || insurance.length
        ? ["Review insurance recommendations and cover gaps."]
        : []),
      ...(pensionSection
        ? ["Review Age Pension eligibility and means-test outcomes."]
        : []),
      ...(loan ? ["Discuss the home loan strategy with the lender."] : []),
      "Prepare and issue the Record of Advice for client review and signature.",
    ].slice(0, 5),
  };
}

export { formatMoney };
