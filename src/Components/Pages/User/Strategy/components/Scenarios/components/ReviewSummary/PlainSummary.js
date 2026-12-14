const fmt$ = (value) => "$" + Math.round(Number(value) || 0).toLocaleString("en-AU");

const fmtApprox = (value, options) => {
  const amount = Math.round(Number(value) || 0);
  const absolute = Math.abs(amount);
  if (!absolute) return "$0";

  const step =
    absolute >= 100_000 ? 10_000 : absolute >= 10_000 ? 1_000 : absolute >= 1_000 ? 100 : 10;
  const rounded = Math.round(amount / step) * step;
  const formatted = `${amount < 0 ? "-" : ""}$${Math.abs(rounded).toLocaleString("en-AU")}`;
  const prefix =
    Math.abs(amount - rounded) > step * 0.1 && !(options && options.noApprox)
      ? "approximately "
      : "";

  return prefix + formatted;
};

const firstName = (value) =>
  String(value || "")
    .trim()
    .split(/\s+/)[0] || "";

const readAmount = (value) => Number(String(value || "").replace(/[^0-9.-]/g, "")) || 0;

const getSection = (summary, title) =>
  (summary.sections || []).find((section) => section.title === title);

const getSectionValue = (section, label) =>
  section?.rows?.find((row) => row.label === label)?.value;

const getAgePension = (summary) => {
  const section = getSection(summary, "Age Pension Assessment");
  if (!section) return null;

  const status = String(getSectionValue(section, "Assessment result") || "");
  const annualPension = readAmount(
    getSectionValue(section, "Combined annual pension"),
  );

  return {
    isNoPension: /not eligible|no pension/i.test(status) || annualPension <= 0,
    isFullPension: /full pension/i.test(status),
    totalWithSuppPA: annualPension,
  };
};

export const buildPlainSummaryLines = (summary) => {
  const clientName = summary.clientName || firstName(summary.householdName) || "Client";
  const partnerName = summary.partnerName || "";
  const isCouple = Boolean(partnerName);
  const lines = [
    isCouple
      ? `👋 Right, ${clientName} and ${partnerName} — let me wrap up where we've landed today in plain English.`
      : `👋 Right, ${clientName} — let me wrap up where we've landed today in plain English.`,
  ];

  const clientFirstName = firstName(clientName);
  const addressClient = (text) => {
    if (isCouple || !clientFirstName || /^client$/i.test(clientFirstName)) return text;

    const source = String(text);
    const firstSpace = source.indexOf(" ");
    let lead = "";
    let rest = source;
    const firstTokenHasUnicode = Array.from(source.slice(0, firstSpace)).some(
      (character) => character.codePointAt(0) > 0xff,
    );
    if (firstSpace > 0 && firstTokenHasUnicode) {
      lead = source.slice(0, firstSpace + 1);
      rest = source.slice(firstSpace + 1);
    }

    rest = rest.replace(/^\s+/, "");
    if (!rest) return text;

    return `${lead}${clientFirstName}, ${rest.charAt(0).toLowerCase()}${rest.slice(1)}`;
  };

  let covered = false;

  const superPeople = summary.superProjections || [];
  if (superPeople.length) {
    let anyProjection = false;
    let anyTaxSaving = false;
    superPeople.forEach((person) => {
      const contribution = Number(person.salarySacrifice) || 0;
      const taxSaving = Number(person.annualTaxSaving) || 0;
      const finalProjection = person.chart?.[person.chart.length - 1] || {};
      const finalWith = Number(finalProjection.withStrategy) || 0;
      const finalWithout = Number(finalProjection.minimumSG) || 0;
      const strategyIncrease = finalWith - finalWithout;
      const intro =
        contribution > 0
          ? `you're putting an extra ${fmt$(contribution)} a year into your super through salary sacrifice`
          : "we looked at how your super is tracking";
      let line = `💼 ${firstName(person.name) ? `${firstName(person.name)}, ` : ""}${intro}`;

      if (contribution > 0 && taxSaving > 0) {
        line += `, which saves you about ${fmtApprox(taxSaving)} in tax this year`;
        anyTaxSaving = true;
      }

      if (strategyIncrease > 1_000) {
        line += `. Over the next ${person.years} years, this is projected to add around ${fmtApprox(strategyIncrease)} to your super. Based on an assumed return of ${person.investmentReturn}% a year, that points to a projected balance of about ${fmtApprox(finalWith)} — compared with about ${fmtApprox(finalWithout)} without the extra contributions`;
        anyProjection = true;
      }

      lines.push(`${line}.`);
    });

    if (anyTaxSaving) {
      lines.push(
        "ℹ️ In plain terms, money going into super is taxed more lightly than your normal income, so these contributions cut the tax you pay now while building your retirement savings.",
      );
    }

    if (anyProjection) {
      lines.push(
        "⚠️ These super projections are a guide only — they're based on the assumptions used, including the assumed investment return, and can't be guaranteed.",
      );
    }
    covered = true;
  }

  const agePension = getAgePension(summary);
  if (agePension) {
    if (agePension.isNoPension) {
      lines.push(
        addressClient(
          "🏛️ On the Age Pension, your income and assets are currently above the limits, so there's no payment at this stage — we'll keep it under review as things change.",
        ),
      );
    } else {
      const rate = agePension.isFullPension ? "full" : "part";
      const fortnightly = agePension.totalWithSuppPA / 26;
      lines.push(
        addressClient(
          `🏛️ On the Age Pension, you're entitled to about ${fmtApprox(agePension.totalWithSuppPA)} a year (around ${fmtApprox(fortnightly)} a fortnight) at the ${rate} rate.`,
        ),
      );
    }
    covered = true;
  }

  const insurancePeople = summary.insurance || [];
  const hasInsuranceSection = insurancePeople.length > 0;
  if (hasInsuranceSection) {
    const multipleInsuredPeople = insurancePeople.length > 1;
    insurancePeople.forEach((person) => {
      const gaps = (person.cover || [])
        .filter((cover) => cover.gap > 50_000)
        .map((cover) => {
          const type =
            cover.type.toLowerCase() === "tpd"
              ? "total & permanent disability"
              : cover.type.toLowerCase();
          return `about ${fmtApprox(cover.gap)} more ${type} cover`;
        });
      if (person.ip?.gap > 100) {
        gaps.push(`around ${fmt$(person.ip.gap)} a month more income protection`);
      }

      if (gaps.length) {
        const gapList =
          gaps.length === 1
            ? gaps[0]
            : `${gaps.slice(0, -1).join(", ")} and ${gaps[gaps.length - 1]}`;
        lines.push(
          multipleInsuredPeople
            ? `🛡️ ${person.person} could do with ${gapList} to be fully protected.`
            : addressClient(`🛡️ On insurance, you could do with ${gapList} to be fully protected.`),
        );
      } else {
        lines.push(
          multipleInsuredPeople
            ? `🛡️ ${person.person}'s insurance cover looks about right, so we'd keep it as is.`
            : addressClient("🛡️ On insurance, your cover looks about right, so we'd keep it as is."),
        );
      }
    });
    covered = true;
  }

  const loan = summary.loan;
  if (loan && (Number(loan.termSaved) > 0 || Number(loan.interestSaved) > 0)) {
    const extraRepayments = Number(loan.extraRepayments) || 0;
    const rate = readAmount(loan.interestRate);
    const frequency = String(loan.paymentFrequency || "").toLowerCase();
    const frequencyWord = frequency.startsWith("fortnight")
      ? "a fortnight"
      : frequency.startsWith("week")
        ? "a week"
        : "a month";
    const benefits = [];

    if (Number(loan.termSaved) > 0) {
      benefits.push(`pay your home loan off about ${Math.round(Number(loan.termSaved))} years sooner`);
    }
    if (Number(loan.interestSaved) > 0) {
      benefits.push(`save around ${fmtApprox(loan.interestSaved)} in interest over the life of the loan`);
    }

    let line = "🏠 On your home loan";
    if (extraRepayments > 0) {
      line += `, by putting an extra ${fmt$(extraRepayments)} ${frequencyWord} towards it`;
    }
    line += `, the plan could ${benefits.join(" and ")}`;
    if (rate) {
      line += `. That's based on an interest rate of ${rate.toFixed(1)}% a year — if rates change, the actual saving will differ`;
    }
    lines.push(addressClient(`${line}.`));
    covered = true;
  }

  if (!covered) {
    const activeSections = [];
    if (superPeople.length) activeSections.push("💰 Concessional super contribution");
    if (getSection(summary, "Retirement Adequacy")) {
      activeSections.push("🏦 ABP / retirement adequacy projection");
    }
    if (getSection(summary, "Home Loan Strategy")) activeSections.push("🏠 Home loan simulator");
    if (hasInsuranceSection) activeSections.push("🛡️ Insurance needs analysis");
    if (getSection(summary, "Age Pension Assessment")) {
      activeSections.push("🏛️ Age Pension assessment");
    }

    const friendly = {
      "💵 Pension/Super withdrawal": "pulling some money out of super",
      "🔄 6-month withdrawal review": "reviewing your regular withdrawals",
      "💵 Withdrawal-only advice": "a one-off withdrawal",
      "🔄 Partial rollover into CFS": "moving some funds into your CFS account",
      "💰 Concessional super contribution": "putting extra into super (with the tax benefit)",
      "💸 Salary sacrifice arrangement": "sacrificing some salary into super",
      "🏦 ABP / retirement adequacy projection": "how long your retirement income will last",
      "🏠 Home loan simulator": "your home loan options",
      "🛡️ Insurance needs analysis": "reviewing your insurance cover",
      "🏛️ Age Pension assessment": "your Age Pension entitlement",
    };

    if (activeSections.length) {
      const friendlyList = activeSections.map((section) => {
        const [icon, ...rest] = section.split(" ");
        return `${icon} ${friendly[section] || rest.join(" ").toLowerCase()}`;
      });
      lines.push(`🗂️ The main things we covered: ${friendlyList.join("; ")}.`);
    }
  }

  if ((summary.questions || []).some((question) => /yes|review required/i.test(question.answer))) {
    lines.push(
      "❓ A few things have changed since last time that we'll keep an eye on — these are written up in your Record of Advice.",
    );
  }
  lines.push(
    "That’s the overview. Each area also has its own detailed analysis if you’d like to go deeper, and we’ll follow up if we need anything else.",
  );

  return lines;
};
