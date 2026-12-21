import React, { useEffect, useMemo, useState } from "react";
import {
  Button,
  Col,
  Form,
  InputNumber,
  Row,
  Select,
  Spin,
  Typography,
  message,
} from "antd";
import { EditOutlined, ReloadOutlined } from "@ant-design/icons";
import useApi from "../../../../hooks/useApi";
import { RateReferenceObject } from "../../../../store/authState";
import { useAtom } from "jotai";
import RateReferenceEditableTable from "./RateReferenceEditableTable";
import RateReferenceSection from "./RateReferenceSection";
import { toCommaAndDollar } from "../../../../hooks/helpers";
import ErrorSummaryAlert from "../../../Common/ErrorSummaryAlert";

const { Text } = Typography;

/* ─────────────────────────────────────────────────────────────
    CONSTANTS & HELPERS
   ───────────────────────────────────────────────────────────── */

const DEFAULT_EXPECTED_RETURNS = {
  Cash: "3.0",
  Conservative: "3.8",
  ModeratelyConservative: "4.5",
  Balanced: "5.0",
  Growth: "6.0",
  HighGrowth: "6.5",
};

// Components that make up the full age pension (keys match the stored rateReference.fullPensionComponents)
const PENSION_COMPONENTS = [
  { path: "basisPayment", label: "Basis Payment" },
  { path: "pharmaceuticalBenefit", label: "Pharmaceutical Benefit" },
  { path: "cleanEnergySupplement", label: "Clean Energy Supplement" },
];

const getExpectedReturns = (expectedReturn = {}) =>
  Object.fromEntries(
    Object.entries(DEFAULT_EXPECTED_RETURNS).map(([key, defaultValue]) => [
      key,
      expectedReturn[key] ?? defaultValue,
    ]),
  );

const parseVal = (value) =>
  parseFloat(String(value || "").replace(/[^0-9.-]+/g, "")) || 0;

// Live form value helpers: `pick` returns the stored value until the form has one,
// `liveNum` does the same but always returns a number (cleared input counts as 0).
const pick = (formValue, stored) =>
  formValue === undefined ? stored : formValue;
const liveNum = (formValue, stored) =>
  formValue === undefined ? stored : parseVal(formValue);
const over8Weeks = (value) =>
  value === null || value === undefined || value === ""
    ? ""
    : parseVal(value) * 8;

// Stored tax rates are fractions (0.16); the UI edits them as percentages (16)
const pct = (fraction) => Number((Number(fraction || 0) * 100).toFixed(4));
const toFraction = (percent) =>
  String(Number(((percent ?? 0) / 100).toFixed(6)));

// Formatting for values written back to the API (same shapes the old forms produced)
const moneyStr = (n) =>
  `$${Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const moneyFixed = (n) => `$${Number(n || 0).toFixed(2)}`;

const groupInt = (v) => {
  const [i, d] = String(v).split(".");
  return (
    i.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (d !== undefined ? `.${d}` : "")
  );
};
const moneyFormatter = (v) =>
  v === null || v === undefined || v === "" ? "" : `$${groupInt(v)}`;
const moneyParser = (v) => v?.replace(/[$,\s]/g, "") ?? "";
const pctFormatter = (v) =>
  v === null || v === undefined || v === "" ? "" : `${v}%`;
const pctParser = (v) => v?.replace(/[%\s]/g, "") ?? "";

const moneyFieldProps = (precision, step) => ({
  min: 0,
  step,
  ...(precision ? { precision } : {}),
  formatter: moneyFormatter,
  parser: moneyParser,
});
const pctFieldProps = (precision = 2, step = 0.01) => ({
  min: 0,
  step,
  precision,
  formatter: pctFormatter,
  parser: pctParser,
});

const formatIncomeNumber = (value) => {
  const numeric = Number(value || 0);
  return numeric.toLocaleString("en-AU", {
    minimumFractionDigits: Number.isInteger(numeric) ? 0 : 2,
    maximumFractionDigits: 2,
  });
};

const renderIncomeThreshold = (value) => {
  if (value === null || value === undefined || value === "") return "";
  const numeric = parseVal(value);
  return (
    <span style={{ display: "inline-flex", alignItems: "baseline", gap: 8 }}>
      <strong>{formatIncomeNumber(numeric)}</strong>
      <span style={{ color: "#8a97a0", fontSize: 12, fontWeight: 500 }}>
        (${formatIncomeNumber(numeric * 26)} p.a.)
      </span>
    </span>
  );
};

const isOpenEnded = (max) =>
  max === null || max === undefined || max === "" || max === "∞";

/* Map stored (string) Centrelink values into the numeric form fields used by the tables */
const buildCentrelinkValues = (ref = {}) => {
  const comps = ref.fullPensionComponents || {};
  const dr = ref.deemingRates || {};
  const lihcc = ref.lowIncomeHealthCareCard || {};
  const out = {
    single: {
      homeownerLower: parseVal(ref.assetsTestHomeowner?.client?.lower),
      homeownerUpper: parseVal(ref.assetsTestHomeowner?.client?.upper),
      nonHomeownerLower: parseVal(ref.assetsTestNonHomeowner?.client?.lower),
      nonHomeownerUpper: parseVal(ref.assetsTestNonHomeowner?.client?.upper),
      fullPension: parseVal(ref.incomeTestFreeAreas?.client),
      partPension: parseVal(ref.incomeTestCutOffPoints?.client),
      threshold: parseVal(dr.clientThreshold),
      lowerRate: parseVal(dr.lowerRate),
      balanceRate: parseVal(dr.upperRate),
      perWeek: parseVal(lihcc.clientPerWeek),
    },
    couple: { threshold: parseVal(dr.partnerThreshold) },
    coupleTogether: {
      homeownerLower: parseVal(ref.assetsTestHomeowner?.partner?.lower),
      homeownerUpper: parseVal(ref.assetsTestHomeowner?.partner?.upper),
      nonHomeownerLower: parseVal(ref.assetsTestNonHomeowner?.partner?.lower),
      nonHomeownerUpper: parseVal(ref.assetsTestNonHomeowner?.partner?.upper),
      fullPension: parseVal(ref.incomeTestFreeAreas?.partner),
      partPension: parseVal(ref.incomeTestCutOffPoints?.partner),
    },
    coupleIllHealth: {
      homeownerUpper: parseVal(ref.illnessSeparatedAssetCutOff?.homeownerUpper),
      nonHomeownerUpper: parseVal(
        ref.illnessSeparatedAssetCutOff?.nonHomeownerUpper,
      ),
      partPension: parseVal(
        ref.incomeTestCutOffPoints?.illnessSeparatedCombined,
      ),
    },
    coupleCombined: { perWeek: parseVal(lihcc.partnerCombinedPerWeek) },
    perChild: { perWeek: parseVal(lihcc.perDependentChildPerWeek) },
    assetsTaper: { value: parseVal(ref.assetsTaper?.reductionRate) },
  };
  PENSION_COMPONENTS.forEach((c) => {
    out[c.path] = {
      client: parseVal(comps[c.path]?.client),
      partner: parseVal(comps[c.path]?.partner),
    };
  });
  return out;
};

/* Map stored tax schema into form fields (rates shown as percentages) */
const buildTaxValues = (tax = {}) => {
  const m = tax.medicareLevy || {};
  const l = tax.lowIncomeTaxOffset || {};
  const ss = tax.saptoSingle || {};
  const sc = tax.saptoCouple || {};
  return {
    brackets: (tax.incomeTaxBrackets || []).map((b) => ({
      min: parseVal(b.min),
      max: isOpenEnded(b.max) ? null : parseVal(b.max),
      rate: pct(b.rate),
      baseTax: parseVal(b.baseTax),
    })),
    medicare: {
      exemptBelow: parseVal(m.exemptBelow),
      fullRateAbove: parseVal(m.fullRateAbove),
      shadeInRate: pct(m.shadeInRate),
      fullRate: pct(m.fullRate ?? 0.02),
    },
    lito: {
      maxOffset: parseVal(l.maxOffset),
      fullAtOrBelow: parseVal(l.fullAtOrBelow),
      band1EndsAt: parseVal(l.band1EndsAt),
      band1Taper: pct(l.band1Taper ?? 0.05),
      phasesOutAt: parseVal(l.phasesOutAt),
      band2Taper: pct(l.band2Taper ?? 0.015),
    },
    saptoSingle: {
      maxOffset: parseVal(ss.maxOffset),
      fullBelow: parseVal(ss.fullBelow),
      nilAbove: parseVal(ss.nilAbove),
    },
    saptoCouple: {
      maxOffset: parseVal(sc.maxOffset),
      fullBelow: parseVal(sc.fullBelow),
      nilAbove: parseVal(sc.nilAbove),
      taperRate: pct(sc.taperRate),
    },
  };
};

/* ─────────────────────────────────────────────────────────────
    SMALL UI PIECES
   ───────────────────────────────────────────────────────────── */

function CatalogCategoryCard({ route, active, onClick, count }) {
  const icon = route.icon ?? "📁";
  const title = route.catalogTitle ?? route.label ?? "Section";
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 8,
        padding: "14px 6px 12px",
        borderRadius: 11,
        cursor: "pointer",
        transition: "all 0.15s ease",
        border: "none",
        flex: "1 1 0",
        minWidth: 0,
        background: active ? "#f0fdf4" : "#fff",
      }}
    >
      <span
        style={{
          fontSize: 16,
          lineHeight: 1,
          background: active ? "#22c55e" : "#f3f4f6",
          color: active ? "#6b7280" : "#fff",
          boxShadow: active ? "0 3px 10px rgba(34, 197, 94, .35)" : "none",
          borderRadius: 50,
          padding: "4px 8px",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 36,
          height: 36,
        }}
        aria-hidden
      >
        {icon}
      </span>
      <Text
        style={{
          fontSize: 11,
          fontWeight: 700,
          color: active ? "#16a34a" : "#6b7280",
          textAlign: "center",
          lineHeight: 1.35,
          minHeight: 30,
          maxWidth: 100,
          fontFamily: '"Inter", sans-serif',
        }}
      >
        {title}
      </Text>
      <span
        style={{
          minWidth: 28,
          height: 22,
          padding: "0 8px",
          borderRadius: 999,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 11,
          fontWeight: 700,
          background: active ? "#22c55e" : "#f3f4f6",
          color: active ? "#fff" : "#6b7280",
        }}
      >
        {count}
      </span>
    </button>
  );
}

const thStyle = {
  textAlign: "left",
  padding: "10px 14px",
  letterSpacing: ".07em",
  fontSize: 10.5,
  fontWeight: 700,
  textTransform: "uppercase",
};
const tdStyle = {
  padding: "10px 14px",
  borderTop: "1px solid #eef1f2",
  fontWeight: 500,
};
const tdDetailStyle = { ...tdStyle, color: "#55636d" };

// Input used inside the Tax tab's plain tables (needs a surrounding <Form form={taxForm}>)
const TaxInput = ({ name, kind = "money", step, placeholder, style }) => (
  <Form.Item name={name} noStyle>
    <InputNumber
      {...(kind === "pct"
        ? pctFieldProps(4, step ?? 0.1)
        : moneyFieldProps(0, step ?? 1))}
      placeholder={placeholder}
      style={{ width: "100%", ...style }}
    />
  </Form.Item>
);

const LabeledTaxInput = ({ label, ...props }) => (
  <label
    style={{
      display: "flex",
      flexDirection: "column",
      gap: 4,
      fontSize: 11.5,
      fontWeight: 600,
      color: "#55636d",
      width: 150,
    }}
  >
    <span>{label}</span>
    <TaxInput {...props} />
  </label>
);

const FieldGroup = ({ children }) => (
  <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>{children}</div>
);

/* ─────────────────────────────────────────────────────────────
    MAIN COMPONENT
   ───────────────────────────────────────────────────────────── */

const RateReference = () => {
  const [rateReference, setRateReference] = useAtom(RateReferenceObject);
  const [isLoading, setIsLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("centrelink");
  const [errorMessages, setErrorMessages] = useState({});

  const [financialYear, setFinancialYear] = useState(() => {
    try {
      return localStorage.getItem("rateRefFY") || "2026/27";
    } catch {
      return "2026/27";
    }
  });
  const [searchQueries] = useState({
    centrelink: "",
    tax: "",
    super: "",
    investment: "",
  });
  const [investmentReturns, setInvestmentReturns] = useState(
    DEFAULT_EXPECTED_RETURNS,
  );
  const [centrelinkForm] = Form.useForm();
  const [investmentForm] = Form.useForm();
  const [superForm] = Form.useForm();
  const [taxForm] = Form.useForm();
  const { get, patch } = useApi();
  // Live values of the editable inputs, used to calculate dependent fields while editing
  const centrelinkValues = Form.useWatch([], centrelinkForm);
  const superValues = Form.useWatch([], superForm);

  const storedRef = rateReference?.rateReference;
  const storedTax = rateReference?.taxRatesSchema;
  const ref = storedRef || {};
  const tax = storedTax || {};
  const brackets = tax.incomeTaxBrackets || [];
  const medicare = tax.medicareLevy || {};
  const lito = tax.lowIncomeTaxOffset || {};
  const saptoS = tax.saptoSingle || {};
  const saptoC = tax.saptoCouple || {};
  const lihcc = ref.lowIncomeHealthCareCard || {};

  // ---- Calculated values (driven by the editable inputs) ----
  const cl = centrelinkValues || {};
  const compSum = (who) =>
    PENSION_COMPONENTS.reduce(
      (sum, c) =>
        sum +
        liveNum(
          cl[c.path]?.[who],
          parseVal(ref.fullPensionComponents?.[c.path]?.[who]),
        ),
      0,
    );
  // Full Age Pension = basis + pharmaceutical + clean energy; couple combined = each x 2; annual = fortnightly x 26
  const liveSingleFortnightly = compSum("client");
  const liveCoupleEachFortnightly = compSum("partner");
  const liveCoupleCombinedFortnightly = liveCoupleEachFortnightly * 2;
  // Assets taper: annual equivalent = reduction rate x 26
  const liveReductionRate = liveNum(
    cl.assetsTaper?.value,
    parseVal(ref.assetsTaper?.reductionRate),
  );
  // LIHCC: over 8 weeks = per week x 8
  const liveLihccSingle = liveNum(
    cl.single?.perWeek,
    parseVal(lihcc.clientPerWeek),
  );
  const liveLihccCouple = liveNum(
    cl.coupleCombined?.perWeek,
    parseVal(lihcc.partnerCombinedPerWeek),
  );
  const liveLihccChild = liveNum(
    cl.perChild?.perWeek,
    parseVal(lihcc.perDependentChildPerWeek),
  );
  // "Couple living apart due to ill health" shares the couple-together lower thresholds / free area
  const liveCoupleHomeownerLower = liveNum(
    cl.coupleTogether?.homeownerLower,
    parseVal(ref.assetsTestHomeowner?.partner?.lower),
  );
  const liveCoupleNonHomeownerLower = liveNum(
    cl.coupleTogether?.nonHomeownerLower,
    parseVal(ref.assetsTestNonHomeowner?.partner?.lower),
  );
  const liveCoupleFreeArea = liveNum(
    cl.coupleTogether?.fullPension,
    parseVal(ref.incomeTestFreeAreas?.partner),
  );
  // Deeming rates are shared by single & couple (edited on the Single row)
  const liveLowerRate = liveNum(
    cl.single?.lowerRate,
    parseVal(ref.deemingRates?.lowerRate),
  );
  const liveBalanceRate = liveNum(
    cl.single?.balanceRate,
    parseVal(ref.deemingRates?.upperRate),
  );
  // Super: NCC bring-forward = non-concessional cap x 3
  const liveNcc = liveNum(
    superValues?.nonConcessional?.amount,
    parseVal(ref.contributionCaps?.nonConcessionalCap),
  );

  const annualValue = (value) => toCommaAndDollar(Number(value || 0) * 26);
  const moneyText = (value) => {
    const numeric = parseVal(value);
    if (!Number.isFinite(numeric)) return "$0.00";
    return `$${numeric.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const fyOptions = useMemo(() => {
    const options = [];
    for (let y = 2026; y < 2026 + 30; y += 1) {
      options.push(`${y}/${String((y + 1) % 100).padStart(2, "0")}`);
    }
    return options;
  }, []);

  const initialExpectedReturns = getExpectedReturns(
    rateReference?.expectedReturn,
  );

  /* ---------- Investment returns ---------- */
  const handleReturnChange = (key, value) => {
    setInvestmentReturns((prev) => ({
      ...prev,
      [key]: value === null || value === undefined ? "" : String(value),
    }));
  };

  const hasInvalidExpectedReturn = Object.keys(DEFAULT_EXPECTED_RETURNS).some(
    (key) =>
      investmentReturns[key] === "" ||
      !Number.isFinite(Number(investmentReturns[key])),
  );

  const handleResetDefaults = () => {
    setInvestmentReturns({ ...DEFAULT_EXPECTED_RETURNS });
  };

  /* ---------- Saving ---------- */
  const persist = async (changes, successMsg, errorMsg) => {
    setIsSaving(true);
    try {
      await patch("/reviewRateReference/Update", {
        ...rateReference,
        ...changes,
      });
      setRateReference((prev) => ({ ...prev, ...changes }));
      setErrorMessages({});
      message.success(successMsg);
      return true;
    } catch (error) {
      const apiMessage = error?.response?.data?.message;
      if (
        typeof apiMessage === "object" &&
        apiMessage !== null &&
        Object.keys(apiMessage).length > 0
      ) {
        setErrorMessages(apiMessage);
        message.error(
          `Failed to update Rate Reference. Please check the error messages below.`,
        );
      } else {
        console.error(errorMsg, error);
        message.error(`${errorMsg} Please try again later.`);
      }
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveExpectedReturns = async () => {
    if (hasInvalidExpectedReturn) return false;
    const expectedReturn = Object.fromEntries(
      Object.keys(DEFAULT_EXPECTED_RETURNS).map((key) => [
        key,
        Number(investmentReturns[key]).toFixed(1),
      ]),
    );
    return persist(
      { expectedReturn },
      "Expected returns updated successfully.",
      "Failed to update expected returns.",
    );
  };

  const handleSaveContributionCaps = async () => {
    try {
      const values = await superForm.validateFields();
      const contributionCaps = {
        ...ref.contributionCaps,
        concessionalCap: `$${Number(values.concessional.amount).toLocaleString("en-AU")}`,
        nonConcessionalCap: `$${Number(values.nonConcessional.amount).toLocaleString("en-AU", { maximumFractionDigits: 2 })}`,
      };
      return persist(
        { rateReference: { ...ref, contributionCaps } },
        "Contribution caps updated successfully.",
        "Failed to update contribution caps.",
      );
    } catch (error) {
      if (error?.errorFields) return false;
      console.error(error);
      message.error(
        "Failed to update contribution caps. Please try again later.",
      );
      return false;
    }
  };

  const handleSaveCentrelink = async () => {
    const v = centrelinkForm.getFieldsValue(true);
    const g = (a, b, stored) => liveNum(v[a]?.[b], parseVal(stored));
    const comps = ref.fullPensionComponents || {};

    const updated = {
      ...ref,
      fullPensionComponents: Object.fromEntries(
        PENSION_COMPONENTS.map((c) => [
          c.path,
          {
            ...comps[c.path],
            client: moneyFixed(g(c.path, "client", comps[c.path]?.client)),
            partner: moneyFixed(g(c.path, "partner", comps[c.path]?.partner)),
          },
        ]),
      ),
      assetsTestHomeowner: {
        client: {
          lower: moneyStr(
            g(
              "single",
              "homeownerLower",
              ref.assetsTestHomeowner?.client?.lower,
            ),
          ),
          upper: moneyStr(
            g(
              "single",
              "homeownerUpper",
              ref.assetsTestHomeowner?.client?.upper,
            ),
          ),
        },
        partner: {
          lower: moneyStr(
            g(
              "coupleTogether",
              "homeownerLower",
              ref.assetsTestHomeowner?.partner?.lower,
            ),
          ),
          upper: moneyStr(
            g(
              "coupleTogether",
              "homeownerUpper",
              ref.assetsTestHomeowner?.partner?.upper,
            ),
          ),
        },
      },
      assetsTestNonHomeowner: {
        client: {
          lower: moneyStr(
            g(
              "single",
              "nonHomeownerLower",
              ref.assetsTestNonHomeowner?.client?.lower,
            ),
          ),
          upper: moneyStr(
            g(
              "single",
              "nonHomeownerUpper",
              ref.assetsTestNonHomeowner?.client?.upper,
            ),
          ),
        },
        partner: {
          lower: moneyStr(
            g(
              "coupleTogether",
              "nonHomeownerLower",
              ref.assetsTestNonHomeowner?.partner?.lower,
            ),
          ),
          upper: moneyStr(
            g(
              "coupleTogether",
              "nonHomeownerUpper",
              ref.assetsTestNonHomeowner?.partner?.upper,
            ),
          ),
        },
      },
      illnessSeparatedAssetCutOff: {
        ...ref.illnessSeparatedAssetCutOff,
        homeownerUpper: moneyStr(
          g(
            "coupleIllHealth",
            "homeownerUpper",
            ref.illnessSeparatedAssetCutOff?.homeownerUpper,
          ),
        ),
        nonHomeownerUpper: moneyStr(
          g(
            "coupleIllHealth",
            "nonHomeownerUpper",
            ref.illnessSeparatedAssetCutOff?.nonHomeownerUpper,
          ),
        ),
      },
      incomeTestFreeAreas: {
        client: moneyStr(
          g("single", "fullPension", ref.incomeTestFreeAreas?.client),
        ),
        partner: moneyStr(
          g("coupleTogether", "fullPension", ref.incomeTestFreeAreas?.partner),
        ),
      },
      incomeTestCutOffPoints: {
        ...ref.incomeTestCutOffPoints,
        client: moneyFixed(
          g("single", "partPension", ref.incomeTestCutOffPoints?.client),
        ),
        partner: moneyFixed(
          g(
            "coupleTogether",
            "partPension",
            ref.incomeTestCutOffPoints?.partner,
          ),
        ),
        illnessSeparatedCombined: moneyFixed(
          g(
            "coupleIllHealth",
            "partPension",
            ref.incomeTestCutOffPoints?.illnessSeparatedCombined,
          ),
        ),
      },
      deemingRates: {
        ...ref.deemingRates,
        clientThreshold: moneyStr(
          g("single", "threshold", ref.deemingRates?.clientThreshold),
        ),
        partnerThreshold: moneyStr(
          g("couple", "threshold", ref.deemingRates?.partnerThreshold),
        ),
        lowerRate: `${g("single", "lowerRate", ref.deemingRates?.lowerRate)}%`,
        upperRate: `${g("single", "balanceRate", ref.deemingRates?.upperRate)}%`,
      },
      assetsTaper: {
        ...ref.assetsTaper,
        reductionRate: `$${g("assetsTaper", "value", ref.assetsTaper?.reductionRate)}`,
      },
      lowIncomeHealthCareCard: {
        ...ref.lowIncomeHealthCareCard,
        clientPerWeek: moneyStr(g("single", "perWeek", lihcc.clientPerWeek)),
        partnerCombinedPerWeek: moneyStr(
          g("coupleCombined", "perWeek", lihcc.partnerCombinedPerWeek),
        ),
        perDependentChildPerWeek: moneyStr(
          g("perChild", "perWeek", lihcc.perDependentChildPerWeek),
        ),
      },
    };

    return persist(
      { rateReference: updated },
      "Rate reference updated successfully.",
      "Failed to update rate reference.",
    );
  };

  const handleSaveTax = async () => {
    const v = taxForm.getFieldsValue(true);
    const m = v.medicare || {};
    const l = v.lito || {};
    const ss = v.saptoSingle || {};
    const sc = v.saptoCouple || {};

    const updated = {
      ...tax,
      incomeTaxBrackets: (v.brackets || []).map((b, i) => ({
        ...(brackets[i] || {}),
        min: moneyStr(b.min),
        max: b.max === null || b.max === undefined ? "∞" : moneyStr(b.max),
        rate: toFraction(b.rate),
        baseTax: moneyStr(b.baseTax),
      })),
      medicareLevy: {
        ...tax.medicareLevy,
        exemptBelow: moneyStr(m.exemptBelow),
        fullRateAbove: moneyStr(m.fullRateAbove),
        shadeInRate: toFraction(m.shadeInRate),
        fullRate: toFraction(m.fullRate),
      },
      lowIncomeTaxOffset: {
        ...tax.lowIncomeTaxOffset,
        maxOffset: moneyStr(l.maxOffset),
        fullAtOrBelow: moneyStr(l.fullAtOrBelow),
        band1EndsAt: moneyStr(l.band1EndsAt),
        band1Taper: toFraction(l.band1Taper),
        phasesOutAt: moneyStr(l.phasesOutAt),
        band2Taper: toFraction(l.band2Taper),
      },
      saptoSingle: {
        ...tax.saptoSingle,
        maxOffset: moneyStr(ss.maxOffset),
        fullBelow: moneyStr(ss.fullBelow),
        nilAbove: moneyStr(ss.nilAbove),
      },
      saptoCouple: {
        ...tax.saptoCouple,
        maxOffset: moneyStr(sc.maxOffset),
        fullBelow: moneyStr(sc.fullBelow),
        nilAbove: moneyStr(sc.nilAbove),
        taperRate: toFraction(sc.taperRate),
      },
    };

    return persist(
      { taxRatesSchema: updated },
      "Tax rates updated successfully.",
      "Failed to update tax rates.",
    );
  };

  const handleSubmit = async () => {
    let saved = false;
    if (activeTab === "super") saved = await handleSaveContributionCaps();
    else if (activeTab === "centrelink") saved = await handleSaveCentrelink();
    else if (activeTab === "tax") saved = await handleSaveTax();
    else saved = await handleSaveExpectedReturns();
    if (saved) setIsEditing(false);
  };

  const seedForms = () => {
    centrelinkForm.setFieldsValue(buildCentrelinkValues(storedRef || {}));
    superForm.setFieldsValue({
      concessional: { amount: parseVal(ref.contributionCaps?.concessionalCap) },
      nonConcessional: {
        amount: parseVal(ref.contributionCaps?.nonConcessionalCap),
      },
    });
    taxForm.setFieldsValue(buildTaxValues(storedTax || {}));
  };

  const startEditing = () => {
    seedForms();
    setErrorMessages({});
    setIsEditing(true);
  };

  const handleCancel = () => {
    seedForms();
    setInvestmentReturns(getExpectedReturns(rateReference?.expectedReturn));
    setErrorMessages({});
    setIsEditing(false);
  };

  /* ---------- Data loading ---------- */
  useEffect(() => {
    const fetchRateReference = async () => {
      setIsLoading(true);
      try {
        const response = await get("/reviewRateReference");
        if (response && response.data) {
          setRateReference(response.data);
          setInvestmentReturns(
            getExpectedReturns(response.data.expectedReturn),
          );
        }
      } catch (error) {
        console.error("Error fetching rate reference:", error);
        message.error(
          "Failed to fetch rate reference. Please try again later.",
        );
      } finally {
        setIsLoading(false);
      }
    };

    fetchRateReference();
  }, [get, setRateReference]);

  /* ---------- Keep forms in sync with stored data ---------- */
  useEffect(() => {
    centrelinkForm.setFieldsValue(buildCentrelinkValues(storedRef || {}));
  }, [centrelinkForm, storedRef]);

  useEffect(() => {
    taxForm.setFieldsValue(buildTaxValues(storedTax || {}));
  }, [taxForm, storedTax]);

  // Load stored caps into the form (only when the stored data changes, so edits are not overwritten)
  useEffect(() => {
    superForm.setFieldsValue({
      concessional: { amount: parseVal(ref.contributionCaps?.concessionalCap) },
      nonConcessional: {
        amount: parseVal(ref.contributionCaps?.nonConcessionalCap),
      },
    });
  }, [superForm, ref.contributionCaps]);

  // Keep calculated (read-only) fields in the Centrelink form in sync with the editable inputs
  useEffect(() => {
    centrelinkForm.setFieldsValue({
      fullPensionTotal: {
        client: liveSingleFortnightly,
        partner: liveCoupleEachFortnightly,
      },
      single: {
        fortnightly: liveSingleFortnightly,
        annual: liveSingleFortnightly * 26,
        over8Weeks: over8Weeks(liveLihccSingle),
      },
      eachCouple: {
        fortnightly: liveCoupleEachFortnightly,
        annual: liveCoupleEachFortnightly * 26,
      },
      combined: {
        fortnightly: liveCoupleCombinedFortnightly,
        annual: liveCoupleCombinedFortnightly * 26,
      },
      coupleCombined: { over8Weeks: over8Weeks(liveLihccCouple) },
      perChild: { over8Weeks: over8Weeks(liveLihccChild) },
      assetsTaperAnnual: { value: liveReductionRate * 26 },
    });
  }, [
    centrelinkForm,
    liveSingleFortnightly,
    liveCoupleEachFortnightly,
    liveCoupleCombinedFortnightly,
    liveReductionRate,
    liveLihccSingle,
    liveLihccCouple,
    liveLihccChild,
  ]);

  // Bring-forward is always 3 x the non-concessional cap
  useEffect(() => {
    superForm.setFieldsValue({ bringForward: { amount: liveNcc * 3 } });
  }, [superForm, liveNcc]);

  useEffect(() => {
    investmentForm.setFieldsValue(
      Object.fromEntries(
        Object.keys(DEFAULT_EXPECTED_RETURNS).map((key) => [
          key,
          { expectedReturn: investmentReturns[key] ?? "" },
        ]),
      ),
    );
  }, [investmentForm, investmentReturns]);

  /* ---------- Centrelink rows ---------- */
  const centrelinkFullAgeRows = useMemo(
    () => [
      {
        key: "single",
        formPath: "single",
        rate: "Single",
        fortnightly: liveSingleFortnightly,
        annual: liveSingleFortnightly.toFixed(2) * 26,
      },
      {
        key: "each-couple",
        formPath: "eachCouple",
        rate: "Each in a couple",
        fortnightly: liveCoupleEachFortnightly,
        annual: liveCoupleEachFortnightly.toFixed(2) * 26,
      },
      {
        key: "combined",
        formPath: "combined",
        rate: "Couple combined",
        fortnightly: liveCoupleCombinedFortnightly,
        annual: liveCoupleCombinedFortnightly.toFixed(2) * 26,
      },
    ],
    [
      liveSingleFortnightly,
      liveCoupleEachFortnightly,
      liveCoupleCombinedFortnightly,
    ],
  );

  const pensionComponentRows = useMemo(
    () => [
      ...PENSION_COMPONENTS.map((c) => ({
        key: c.path,
        formPath: c.path,
        label: c.label,
        client: parseVal(ref.fullPensionComponents?.[c.path]?.client),
        partner: parseVal(ref.fullPensionComponents?.[c.path]?.partner),
      })),
      {
        key: "total",
        formPath: "fullPensionTotal",
        label: "Total full pension ($/fn)",
        client: liveSingleFortnightly,
        partner: liveCoupleEachFortnightly,
        editable: false,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storedRef, liveSingleFortnightly, liveCoupleEachFortnightly],
  );

  const centrelinkAssetRows = useMemo(
    () => [
      {
        key: "single",
        formPath: "single",
        household: "Single",
        homeownerLower: parseVal(ref.assetsTestHomeowner?.client?.lower),
        homeownerUpper: parseVal(ref.assetsTestHomeowner?.client?.upper),
        nonHomeownerLower: parseVal(ref.assetsTestNonHomeowner?.client?.lower),
        nonHomeownerUpper: parseVal(ref.assetsTestNonHomeowner?.client?.upper),
      },
      {
        key: "couple-together",
        formPath: "coupleTogether",
        household: "A couple living together (combined)",
        homeownerLower: parseVal(ref.assetsTestHomeowner?.partner?.lower),
        homeownerUpper: parseVal(ref.assetsTestHomeowner?.partner?.upper),
        nonHomeownerLower: parseVal(ref.assetsTestNonHomeowner?.partner?.lower),
        nonHomeownerUpper: parseVal(ref.assetsTestNonHomeowner?.partner?.upper),
      },
      {
        key: "couple-ill-health",
        formPath: "coupleIllHealth",
        household: "A couple living apart due to ill health (combined)",
        homeownerLower: liveCoupleHomeownerLower,
        homeownerUpper: parseVal(
          ref.illnessSeparatedAssetCutOff?.homeownerUpper,
        ),
        nonHomeownerLower: liveCoupleNonHomeownerLower,
        nonHomeownerUpper: parseVal(
          ref.illnessSeparatedAssetCutOff?.nonHomeownerUpper,
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storedRef, liveCoupleHomeownerLower, liveCoupleNonHomeownerLower],
  );

  const centrelinkIncomeRows = useMemo(
    () => [
      {
        key: "single",
        formPath: "single",
        situation: "Single",
        fullPension: parseVal(ref.incomeTestFreeAreas?.client),
        partPension: parseVal(ref.incomeTestCutOffPoints?.client),
        reduction: 0.5,
      },
      {
        key: "couple-together",
        formPath: "coupleTogether",
        situation: "A couple living together (combined)",
        fullPension: parseVal(ref.incomeTestFreeAreas?.partner),
        partPension: parseVal(ref.incomeTestCutOffPoints?.partner),
        reduction: 0.5,
      },
      {
        key: "couple-ill-health",
        formPath: "coupleIllHealth",
        situation: "A couple living apart due to ill health (combined)",
        fullPension: liveCoupleFreeArea,
        partPension: parseVal(
          ref.incomeTestCutOffPoints?.illnessSeparatedCombined,
        ),
        reduction: 0.5,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storedRef, liveCoupleFreeArea],
  );

  const centrelinkDeemingRows = useMemo(
    () => [
      {
        key: "single",
        formPath: "single",
        relationship: "Single",
        threshold: parseVal(ref.deemingRates?.clientThreshold),
        lowerRate: liveLowerRate,
        balanceRate: liveBalanceRate,
      },
      {
        key: "couple",
        formPath: "couple",
        relationship: "Couple",
        threshold: parseVal(ref.deemingRates?.partnerThreshold),
        lowerRate: liveLowerRate,
        balanceRate: liveBalanceRate,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storedRef, liveLowerRate, liveBalanceRate],
  );

  const assetTaperRows = useMemo(
    () => [
      {
        key: "reduction-rate",
        formPath: "assetsTaper",
        item: "Reduction rate",
        description: "per $1,000 over lower threshold",
        value: parseVal(ref.assetsTaper?.reductionRate),
      },
      {
        key: "annual-equivalent",
        formPath: "assetsTaperAnnual",
        item: "Annual equivalent",
        value: liveReductionRate * 26,
        isAnnual: true,
        editable: false,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storedRef, liveReductionRate],
  );

  const centrelinkLihccRows = useMemo(
    () => [
      {
        key: "single",
        formPath: "single",
        rate: "Single",
        perWeek: parseVal(lihcc.clientPerWeek),
        over8Weeks: over8Weeks(liveLihccSingle),
      },
      {
        key: "couple-combined",
        formPath: "coupleCombined",
        rate: "Couple (combined)",
        perWeek: parseVal(lihcc.partnerCombinedPerWeek),
        over8Weeks: over8Weeks(liveLihccCouple),
      },
      {
        key: "child",
        formPath: "perChild",
        rate: "+ per dependent child",
        perWeek: parseVal(lihcc.perDependentChildPerWeek),
        over8Weeks: over8Weeks(liveLihccChild),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storedRef, liveLihccSingle, liveLihccCouple, liveLihccChild],
  );

  const investmentRows = useMemo(
    () => [
      {
        key: "Cash",
        formPath: "Cash",
        label: "Cash",
        default: "3.00%",
        expectedReturn: investmentReturns.Cash,
      },
      {
        key: "Conservative",
        formPath: "Conservative",
        label: "Conservative",
        default: "3.80%",
        expectedReturn: investmentReturns.Conservative,
      },
      {
        key: "ModeratelyConservative",
        formPath: "ModeratelyConservative",
        label: "Moderately Conservative",
        default: "4.50%",
        expectedReturn: investmentReturns.ModeratelyConservative,
      },
      {
        key: "Balanced",
        formPath: "Balanced",
        label: "Balanced",
        default: "5.00%",
        expectedReturn: investmentReturns.Balanced,
      },
      {
        key: "Growth",
        formPath: "Growth",
        label: "Growth",
        default: "6.00%",
        expectedReturn: investmentReturns.Growth,
      },
      {
        key: "HighGrowth",
        formPath: "HighGrowth",
        label: "High Growth",
        default: "6.50%",
        expectedReturn: investmentReturns.HighGrowth,
      },
    ],
    [investmentReturns],
  );

  const contributionCapRows = useMemo(
    () => [
      {
        key: "concessional",
        formPath: "concessional",
        label: "Concessional cap",
        amount: parseVal(ref.contributionCaps?.concessionalCap),
        isAnnual: true,
      },
      {
        key: "nonConcessional",
        formPath: "nonConcessional",
        label: "Non-concessional cap",
        amount: parseVal(ref.contributionCaps?.nonConcessionalCap),
        isAnnual: true,
      },
      {
        key: "bringForward",
        formPath: "bringForward",
        label: "NCC bring-forward (3 yr)",
        amount: liveNcc * 3,
        editable: false,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storedRef, liveNcc],
  );

  /* ---------- Columns ---------- */
  const contributionCapColumns = useMemo(
    () => [
      {
        title: "Cap",
        dataIndex: "label",
        key: "label",
        width: 280,
        editable: false,
      },
      {
        title: "Amount",
        dataIndex: "amount",
        key: "amount",
        type: "number",
        fieldProps: moneyFieldProps(0, 500),
        rules: [{ required: true, message: "Enter a contribution cap." }],
        renderView: ({ value, record }) =>
          `$${Number(value || 0).toLocaleString("en-AU")}${record.isAnnual ? " p.a." : ""}`,
        editable: (record) => record.editable !== false,
      },
    ],
    [],
  );

  const centrelinkFullAgeColumns = useMemo(
    () => [
      {
        title: "Rate",
        dataIndex: "rate",
        key: "rate",
        width: 180,
        editable: false,
      },
      {
        title: "Fortnightly",
        dataIndex: "fortnightly",
        key: "fortnightly",
        width: 170,
        editable: false,
        renderView: ({ value }) => (
          <span style={{ fontWeight: 600, color: "#16a34a" }}>
            {moneyText(value)}
          </span>
        ),
      },
      {
        title: "Annual",
        dataIndex: "annual",
        key: "annual",
        width: 180,
        editable: false,
        renderView: ({ value, record }) => (
          <span style={{ color: "#55636d", fontWeight: 500 }}>
            {annualValue(record.fortnightly)} p.a.
          </span>
        ),
      },
    ],
    [],
  );

  const pensionComponentColumns = useMemo(
    () => [
      {
        title: "Component",
        dataIndex: "label",
        key: "label",
        width: 260,
        editable: false,
      },
      {
        title: "Single (client) $/fn",
        dataIndex: "client",
        key: "client",
        width: 200,
        type: "number",
        editable: (record) => record.editable !== false,
        fieldProps: moneyFieldProps(2, 0.01),
        renderView: ({ value, record }) => (
          <span style={{ fontWeight: record.editable === false ? 700 : 500 }}>
            {moneyText(value)}
          </span>
        ),
      },
      {
        title: "Each in a couple (partner) $/fn",
        dataIndex: "partner",
        key: "partner",
        width: 220,
        type: "number",
        editable: (record) => record.editable !== false,
        fieldProps: moneyFieldProps(2, 0.01),
        renderView: ({ value, record }) => (
          <span style={{ fontWeight: record.editable === false ? 700 : 500 }}>
            {moneyText(value)}
          </span>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const assetColumns = useMemo(
    () => {
      const view = ({ value }) => <span>{value ? moneyText(value) : ""}</span>;
      const notIllHealth = (record) => record.key !== "couple-ill-health";
      return [
        {
          title: "Household",
          dataIndex: "household",
          key: "household",
          width: 260,
          editable: false,
        },
        {
          title: "Homeowner lower",
          dataIndex: "homeownerLower",
          key: "homeownerLower",
          width: 130,
          type: "number",
          editable: notIllHealth,
          fieldProps: moneyFieldProps(0, 500),
          renderView: view,
        },
        {
          title: "Homeowner upper",
          dataIndex: "homeownerUpper",
          key: "homeownerUpper",
          width: 130,
          type: "number",
          fieldProps: moneyFieldProps(0, 500),
          renderView: view,
        },
        {
          title: "Non-homeowner lower",
          dataIndex: "nonHomeownerLower",
          key: "nonHomeownerLower",
          width: 140,
          type: "number",
          editable: notIllHealth,
          fieldProps: moneyFieldProps(0, 500),
          renderView: view,
        },
        {
          title: "Non-homeowner upper",
          dataIndex: "nonHomeownerUpper",
          key: "nonHomeownerUpper",
          width: 140,
          type: "number",
          fieldProps: moneyFieldProps(0, 500),
          renderView: view,
        },
      ];
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const incomeColumns = useMemo(
    () => [
      {
        title: "Situation",
        dataIndex: "situation",
        key: "situation",
        width: 220,
        editable: false,
      },
      {
        title: "Full pension (free area)",
        dataIndex: "fullPension",
        key: "fullPension",
        width: 200,
        type: "number",
        editable: (record) => record.key !== "couple-ill-health",
        fieldProps: moneyFieldProps(2, 1),
        renderView: ({ value }) => renderIncomeThreshold(value),
      },
      {
        title: "Part pension (cut-off)",
        dataIndex: "partPension",
        key: "partPension",
        width: 200,
        type: "number",
        fieldProps: moneyFieldProps(2, 0.1),
        renderView: ({ value }) => renderIncomeThreshold(value),
      },
      {
        title: "Reduction",
        dataIndex: "reduction",
        key: "reduction",
        width: 120,
        editable: false,
        renderView: ({ value }) => <span>{value ?? 0}</span>,
      },
    ],
    [],
  );

  const deemingColumns = useMemo(() => {
    const rateView = ({ value }) => (
      <span>{value || value === 0 ? `${value}%` : ""}</span>
    );
    const singleOnly = (record) => record.key === "single"; // rates are shared by single & couple
    return [
      {
        title: "Relationship",
        dataIndex: "relationship",
        key: "relationship",
        width: 200,
        editable: false,
      },
      {
        title: "Threshold",
        dataIndex: "threshold",
        key: "threshold",
        width: 150,
        type: "number",
        fieldProps: moneyFieldProps(0, 100),
        renderView: ({ value }) => <span>{value ? moneyText(value) : ""}</span>,
      },
      {
        title: "Lower rate",
        dataIndex: "lowerRate",
        key: "lowerRate",
        width: 150,
        type: "number",
        editable: singleOnly,
        fieldProps: pctFieldProps(2, 0.01),
        renderView: rateView,
      },
      {
        title: "Balance rate",
        dataIndex: "balanceRate",
        key: "balanceRate",
        width: 150,
        type: "number",
        editable: singleOnly,
        fieldProps: pctFieldProps(2, 0.01),
        renderView: rateView,
      },
    ];
  }, []);

  const assetTaperColumns = useMemo(
    () => [
      {
        title: "Item",
        dataIndex: "item",
        key: "item",
        width: 280,
        editable: false,
        renderView: ({ record }) => (
          <span>
            {record.item}
            {record.description ? (
              <span
                style={{
                  display: "block",
                  marginTop: 2,
                  color: "#8a97a0",
                  fontSize: 11.5,
                }}
              >
                {record.description}
              </span>
            ) : null}
          </span>
        ),
      },
      {
        title: "Value",
        dataIndex: "value",
        key: "value",
        type: "number",
        fieldProps: moneyFieldProps(2, 0.5),
        editable: (record) => record.editable !== false,
        renderView: ({ value, record }) =>
          record.isAnnual
            ? `$${Number(value || 0).toLocaleString("en-AU")} p.a.`
            : `$${Number(value || 0).toFixed(2)} / fn`,
      },
    ],
    [],
  );

  const lihccColumns = useMemo(
    () => [
      {
        title: "Rate",
        dataIndex: "rate",
        key: "rate",
        width: 220,
        editable: false,
      },
      {
        title: "Per week",
        dataIndex: "perWeek",
        key: "perWeek",
        width: 150,
        type: "number",
        fieldProps: moneyFieldProps(0, 1),
        renderView: ({ value }) => <span>{value ? moneyText(value) : ""}</span>,
      },
      {
        title: "Over 8 wks",
        dataIndex: "over8Weeks",
        key: "over8Weeks",
        width: 180,
        editable: false,
        renderView: ({ value }) => (
          <span style={{ color: "#55636d", fontWeight: 500 }}>
            {value ? `$${Number(value).toLocaleString("en-AU")} / 8 wk` : ""}
          </span>
        ),
      },
    ],
    [],
  );

  const investmentColumns = useMemo(
    () => [
      {
        title: "Risk profile",
        dataIndex: "label",
        key: "label",
        width: 220,
        editable: false,
      },
      {
        title: "Default",
        dataIndex: "default",
        key: "default",
        width: 120,
        editable: false,
      },
      {
        title: "Expected return p.a.",
        dataIndex: "expectedReturn",
        key: "expectedReturn",
        width: 180,
        type: "number",
        fieldProps: {
          min: 0,
          max: 100,
          step: 0.1,
          precision: 1,
          formatter: pctFormatter,
          parser: pctParser,
        },
        onChange: (nextValue, record) =>
          handleReturnChange(record.key, nextValue),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const renderTabHeader = (title, count, badgeText) => (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        flexWrap: "wrap",
        padding: "16px 20px 14px",
        borderBottom: "1px solid #eef1f2",
      }}
    >
      <h2
        style={{
          margin: 0,
          fontSize: 12,
          fontWeight: 700,
          letterSpacing: ".09em",
          textTransform: "uppercase",
          color: "#3f8f3f",
        }}
      >
        {title}{" "}
        <span
          style={{
            color: "#8a97a0",
            fontWeight: 500,
            letterSpacing: 0,
            textTransform: "none",
            fontSize: 13,
            marginLeft: 4,
          }}
        >
          · {count} reference{count === 1 ? "" : "s"}
        </span>
      </h2>
      <div
        style={{
          marginLeft: "auto",
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        {badgeText ? (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 7,
              fontSize: 12.5,
              fontWeight: 600,
              color: "#3f8f3f",
              background: "#eef7ee",
              border: "1px solid #cfe7cf",
              padding: "7px 12px",
              borderRadius: 999,
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: "#22C55E",
              }}
            />
            {badgeText}
          </span>
        ) : null}
      </div>
    </div>
  );

  const matchedCentrelinkSections = useMemo(() => {
    const query = searchQueries.centrelink.toLowerCase().trim();
    const sections = [
      {
        key: "fullAgePension",
        title: "Full Age Pension",
        subtitle: "per fortnight · calculated from components",
        columns: centrelinkFullAgeColumns,
        data: centrelinkFullAgeRows,
      },
      {
        key: "pensionComponents",
        title: "Full Age Pension — Component Breakdown",
        subtitle: "per fortnight",
        columns: pensionComponentColumns,
        data: pensionComponentRows,
      },
      {
        key: "assetTest",
        title: "Asset Test Thresholds",
        subtitle: "lower / upper by household",
        columns: assetColumns,
        data: centrelinkAssetRows,
      },
      {
        key: "incomeTest",
        title: "Income Test",
        subtitle: "per fortnight",
        columns: incomeColumns,
        data: centrelinkIncomeRows,
      },
      {
        key: "deeming",
        title: "Deeming Rates",
        subtitle: "rates apply to single & couple",
        columns: deemingColumns,
        data: centrelinkDeemingRows,
      },
      {
        key: "assetsTaper",
        title: "Assets Taper",
        subtitle: "",
        columns: assetTaperColumns,
        data: assetTaperRows,
      },
      {
        key: "lihc",
        title: "Low Income Health Care Card",
        subtitle: "8-week income test",
        columns: lihccColumns,
        data: centrelinkLihccRows,
      },
    ];

    if (!query) return sections;
    return sections.filter((section) =>
      `${section.title} ${section.subtitle}`.toLowerCase().includes(query),
    );
  }, [
    searchQueries.centrelink,
    isEditing,
    centrelinkFullAgeColumns,
    centrelinkFullAgeRows,
    pensionComponentColumns,
    pensionComponentRows,
    assetColumns,
    centrelinkAssetRows,
    incomeColumns,
    centrelinkIncomeRows,
    deemingColumns,
    centrelinkDeemingRows,
    assetTaperColumns,
    assetTaperRows,
    lihccColumns,
    centrelinkLihccRows,
  ]);

  if (isLoading) {
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          height: "100vh",
        }}
      >
        <Spin size="large" tip="Loading Rate Reference..." />
      </div>
    );
  }

  /* ---------- Tax tab helpers ---------- */
  const bracketRule = (bracket, index) => {
    if (index === 0) return "Nil (tax-free threshold)";
    const base =
      index >= 2 && bracket.baseTax ? ` + ${bracket.baseTax} base` : "";
    return `${pct(bracket.rate)}% of excess over ${bracket.min}${base}`;
  };
  const bracketMax = (bracket) =>
    isOpenEnded(bracket.max) || bracket.max === "$0" ? "above" : bracket.max;

  return (
    <div
      style={{
        maxWidth: 1180,
        margin: "0 auto",
        padding: "24px 16px 64px",
        fontFamily:
          '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        color: "#1f2a33",
      }}
    >
      <style>{`
                .rate-ref-page .ant-table-thead > tr > th {
                    background: #22C55E !important;
                    color: #fff !important;
                    border-right: 1px solid rgba(255,255,255,.25) !important;
                    font-size: 10.5px !important;
                    font-weight: 700 !important;
                    letter-spacing: .07em !important;
                    text-transform: uppercase !important;
                    padding: 10px 14px !important;
                }
                .rate-ref-page .ant-table-tbody > tr > td {
                    padding: 10px 14px !important;
                    border-top: 1px solid #eef1f2 !important;
                    vertical-align: middle !important;
                }
                .rate-ref-page .ant-table-tbody > tr:hover > td {
                    background: #fafcfb !important;
                }
                .rate-ref-page .ant-table {
                    border-collapse: collapse !important;
                }
                /* Consistent left alignment for every table column */
                .rate-ref-page .ant-table-thead > tr > th,
                .rate-ref-page .ant-table-tbody > tr > td,
                .rate-ref-page .ant-table-cell {
                    text-align: left !important;
                }
                .rate-ref-page .ant-input-number-input {
                    text-align: left !important;
                }
                .rate-ref-panel {
                    background: #fff;
                }
                .rate-ref-section {
                    margin-top: 20px;
                }
                .rate-ref-section:first-child { margin-top: 18px; }
                .rate-ref-section h3 {
                    margin: 0 0 10px;
                    font-size: 13px;
                    font-weight: 700;
                    letter-spacing: -0.01em;
                    color: #1f2a33;
                }
                .rate-ref-section h3 span {
                    color: #8a97a0;
                    font-weight: 500;
                    font-size: 12px;
                    margin-left: 8px;
                }
                .rate-ref-table-shell {
                    border: 1px solid #e4e8ea;
                    border-radius: 10px;
                    overflow: hidden;
                }
                .rate-ref-header-title {
                    color: #4da24d;
                    font-size: 12px;
                    font-weight: 700;
                    letter-spacing: .18em;
                    text-transform: uppercase;
                    margin-bottom: 6px;
                }
                .rate-ref-title {
                    font-family: "Inter", sans-serif;
                    font-size: 34px;
                    font-weight: 600;
                    letter-spacing: -0.01em;
                    margin: 0 0 8px;
                    color: #1b2730;
                }
                .rate-ref-subtitle {
                    color: #55636d;
                    font-size: 14.5px;
                    margin: 0;
                    max-width: 640px;
                }
                .rate-ref-nav {
                    background: #fff;
                    border: 1px solid #e5e7eb;
                    border-radius: 20px;
                    box-shadow: 0 8px 28px rgba(15,23,42,.07);
                    padding: 12px;
                    display: flex;
                    gap: 6px;
                    margin: 22px 0;
                }
            `}</style>

      <div className="rate-ref-page">
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 24,
            flexWrap: "wrap",
            marginBottom: 24,
          }}
        >
          <div>
            <div className="rate-ref-header-title">Admin</div>
            <h1 className="rate-ref-title">Rate Reference</h1>
            <p className="rate-ref-subtitle">
              Government and Centrelink rates used across the calculators. Turn
              on <strong>Edit rates</strong> to override any value, then{" "}
              <strong>Submit</strong> to save the current tab.
            </p>
          </div>
          <div
            style={{
              display: "flex",
              gap: 10,
              flexWrap: "wrap",
              alignItems: "center",
            }}
          >
            <div
              style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
            >
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#55636d",
                  whiteSpace: "nowrap",
                }}
              >
                Financial year
              </span>
              <Select
                value={financialYear}
                onChange={(value) => {
                  setFinancialYear(value);
                  try {
                    localStorage.setItem("rateRefFY", value);
                  } catch {
                    // no-op
                  }
                }}
                options={fyOptions.map((fy) => ({ value: fy, label: fy }))}
              />
            </div>
            {isEditing && activeTab === "investment" && (
              <Button
                icon={<ReloadOutlined />}
                onClick={handleResetDefaults}
                style={{
                  height: 38,
                  borderRadius: 9,
                  fontWeight: 600,
                  borderColor: "#e3e7ea",
                }}
              >
                Reset to defaults
              </Button>
            )}
            {isEditing && (
              <Button
                onClick={handleCancel}
                disabled={isSaving}
                style={{ height: 38, borderRadius: 9, fontWeight: 600 }}
              >
                Cancel
              </Button>
            )}
            <Button
              icon={!isEditing && <EditOutlined />}
              onClick={() => (isEditing ? handleSubmit() : startEditing())}
              type={isEditing ? "primary" : "default"}
              loading={isEditing && isSaving}
              disabled={
                isEditing &&
                activeTab === "investment" &&
                hasInvalidExpectedReturn
              }
              style={{ height: 38, borderRadius: 9, fontWeight: 600 }}
            >
              {isEditing ? "Submit" : "Edit rates"}
            </Button>
          </div>
        </div>

        <Row>
          <Col md={24} className="mb-4">
            <ErrorSummaryAlert
              errorMessages={errorMessages}
              ownerOptions={[]}
            />
          </Col>
        </Row>

        <div className="rate-ref-nav">
          {[
            { key: "centrelink", label: "Centrelink", count: 7, icon: "🏛️" },
            { key: "tax", label: "Tax", count: 2, icon: "🧾" },
            { key: "super", label: "Super", count: 1, icon: "💰" },
            { key: "investment", label: "Investment", count: 1, icon: "📈" },
          ].map((tab) => (
            <CatalogCategoryCard
              count={tab.count}
              key={tab.key}
              route={tab}
              active={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
            />
          ))}
        </div>

        {/* ───────────── CENTRELINK ───────────── */}
        {activeTab === "centrelink" && (
          <div className="rate-ref-panel">
            {renderTabHeader(
              "Centrelink",
              7,
              `${financialYear} financial year`,
            )}
            <Form form={centrelinkForm} component={false}>
              <div style={{ padding: "6px 20px 20px" }}>
                {matchedCentrelinkSections.map((section) => (
                  <RateReferenceSection
                    key={section.key}
                    title={section.title}
                    subtitle={section.subtitle}
                  >
                    <RateReferenceEditableTable
                      editing={isEditing}
                      columns={section.columns}
                      data={section.data}
                    />
                  </RateReferenceSection>
                ))}
              </div>
            </Form>
          </div>
        )}

        {/* ───────────── TAX ───────────── */}
        {activeTab === "tax" && (
          <div className="rate-ref-panel">
            {renderTabHeader("Tax", 2, "2024/25 brackets")}
            <Form form={taxForm} component={false}>
              <div style={{ padding: "6px 20px 20px" }}>
                <div className="rate-ref-section">
                  <h3>
                    Income Tax Brackets{" "}
                    <span>
                      resident individuals · 2024–25
                      {isEditing
                        ? " · leave Max blank for the top bracket"
                        : ""}
                    </span>
                  </h3>
                  <div className="rate-ref-table-shell">
                    <table
                      style={{ width: "100%", borderCollapse: "collapse" }}
                    >
                      <thead>
                        <tr style={{ background: "#22C55E", color: "#fff" }}>
                          {isEditing ? (
                            <>
                              <th style={thStyle}>Min ($)</th>
                              <th style={thStyle}>Max ($)</th>
                              <th style={thStyle}>Rate (%)</th>
                              <th style={thStyle}>Base tax ($)</th>
                            </>
                          ) : (
                            <>
                              <th style={thStyle}>Taxable income</th>
                              <th style={thStyle}>Tax on this income</th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {brackets.map((bracket, index) => (
                          <tr key={index}>
                            {isEditing ? (
                              <>
                                <td style={tdStyle}>
                                  <TaxInput name={["brackets", index, "min"]} />
                                </td>
                                <td style={tdStyle}>
                                  <TaxInput
                                    name={["brackets", index, "max"]}
                                    placeholder="∞"
                                  />
                                </td>
                                <td style={tdStyle}>
                                  <TaxInput
                                    name={["brackets", index, "rate"]}
                                    kind="pct"
                                    step={0.5}
                                  />
                                </td>
                                <td style={tdStyle}>
                                  <TaxInput
                                    name={["brackets", index, "baseTax"]}
                                  />
                                </td>
                              </>
                            ) : (
                              <>
                                <td style={tdStyle}>
                                  {bracket.min} – {bracketMax(bracket)}
                                </td>
                                <td style={tdDetailStyle}>
                                  {bracketRule(bracket, index)}
                                </td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="rate-ref-section">
                  <h3>Offsets &amp; Levies</h3>
                  <div className="rate-ref-table-shell">
                    <table
                      style={{ width: "100%", borderCollapse: "collapse" }}
                    >
                      <thead>
                        <tr style={{ background: "#22C55E", color: "#fff" }}>
                          <th style={thStyle}>Item</th>
                          <th style={thStyle}>Detail</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td style={tdStyle}>Medicare levy</td>
                          <td style={tdDetailStyle}>
                            {isEditing ? (
                              <FieldGroup>
                                <LabeledTaxInput
                                  label="Exempt below ($)"
                                  name={["medicare", "exemptBelow"]}
                                />
                                <LabeledTaxInput
                                  label="Full rate above ($)"
                                  name={["medicare", "fullRateAbove"]}
                                />
                                <LabeledTaxInput
                                  label="Shade-in rate (%)"
                                  name={["medicare", "shadeInRate"]}
                                  kind="pct"
                                />
                                <LabeledTaxInput
                                  label="Full rate (%)"
                                  name={["medicare", "fullRate"]}
                                  kind="pct"
                                />
                              </FieldGroup>
                            ) : (
                              <>
                                Exempt &lt; {medicare.exemptBelow || ""} ·
                                shade-in to {medicare.fullRateAbove || ""} ·{" "}
                                {pct(medicare.fullRate ?? 0.02)}% above
                              </>
                            )}
                          </td>
                        </tr>
                        <tr>
                          <td style={tdStyle}>Low income tax offset (LITO)</td>
                          <td style={tdDetailStyle}>
                            {isEditing ? (
                              <FieldGroup>
                                <LabeledTaxInput
                                  label="Max offset ($)"
                                  name={["lito", "maxOffset"]}
                                />
                                <LabeledTaxInput
                                  label="Full at or below ($)"
                                  name={["lito", "fullAtOrBelow"]}
                                />
                                <LabeledTaxInput
                                  label="Band 1 ends at ($)"
                                  name={["lito", "band1EndsAt"]}
                                />
                                <LabeledTaxInput
                                  label="Band 1 taper (%)"
                                  name={["lito", "band1Taper"]}
                                  kind="pct"
                                />
                                <LabeledTaxInput
                                  label="Phases out at ($)"
                                  name={["lito", "phasesOutAt"]}
                                />
                                <LabeledTaxInput
                                  label="Band 2 taper (%)"
                                  name={["lito", "band2Taper"]}
                                  kind="pct"
                                />
                              </FieldGroup>
                            ) : (
                              <>
                                Max {lito.maxOffset || ""} ≤{" "}
                                {lito.fullAtOrBelow || ""} ·{" "}
                                {pct(lito.band1Taper ?? 0.05)}%/$1 to{" "}
                                {lito.band1EndsAt || ""} ·{" "}
                                {pct(lito.band2Taper ?? 0.015)}%/$1 to nil at{" "}
                                {lito.phasesOutAt || ""}
                              </>
                            )}
                          </td>
                        </tr>
                        <tr>
                          <td style={tdStyle}>SAPTO — single</td>
                          <td style={tdDetailStyle}>
                            {isEditing ? (
                              <FieldGroup>
                                <LabeledTaxInput
                                  label="Max offset ($)"
                                  name={["saptoSingle", "maxOffset"]}
                                />
                                <LabeledTaxInput
                                  label="Full below ($)"
                                  name={["saptoSingle", "fullBelow"]}
                                />
                                <LabeledTaxInput
                                  label="Nil above ($)"
                                  name={["saptoSingle", "nilAbove"]}
                                />
                              </FieldGroup>
                            ) : (
                              <>
                                Max {saptoS.maxOffset || ""} ≤{" "}
                                {saptoS.fullBelow || ""} · nil at{" "}
                                {saptoS.nilAbove || ""}
                              </>
                            )}
                          </td>
                        </tr>
                        <tr>
                          <td style={tdStyle}>SAPTO — couple (each)</td>
                          <td style={tdDetailStyle}>
                            {isEditing ? (
                              <FieldGroup>
                                <LabeledTaxInput
                                  label="Max offset ($)"
                                  name={["saptoCouple", "maxOffset"]}
                                />
                                <LabeledTaxInput
                                  label="Full below ($)"
                                  name={["saptoCouple", "fullBelow"]}
                                />
                                <LabeledTaxInput
                                  label="Nil above ($)"
                                  name={["saptoCouple", "nilAbove"]}
                                />
                                <LabeledTaxInput
                                  label="Taper rate (%)"
                                  name={["saptoCouple", "taperRate"]}
                                  kind="pct"
                                />
                              </FieldGroup>
                            ) : (
                              <>
                                Max {saptoC.maxOffset || ""} ≤{" "}
                                {saptoC.fullBelow || ""} · nil at{" "}
                                {saptoC.nilAbove || ""} each
                              </>
                            )}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </Form>
          </div>
        )}

        {/* ───────────── SUPER ───────────── */}
        {activeTab === "super" && (
          <div className="rate-ref-panel">
            {renderTabHeader("Super", 1, `${financialYear} financial year`)}
            <div style={{ padding: "6px 20px 20px" }}>
              <Form form={superForm} component={false}>
                <RateReferenceSection
                  title="Contribution Caps"
                  subtitle="annual, per member"
                >
                  <RateReferenceEditableTable
                    editing={isEditing}
                    columns={contributionCapColumns}
                    data={contributionCapRows}
                  />
                </RateReferenceSection>
              </Form>
            </div>
          </div>
        )}

        {/* ───────────── INVESTMENT ───────────── */}
        {activeTab === "investment" && (
          <div className="rate-ref-panel">
            {renderTabHeader("Investment", 1, "")}
            <div style={{ padding: "6px 20px 20px" }}>
              <RateReferenceSection
                title="Investment Returns by Risk Profile"
                subtitle="expected p.a. after fees"
                footer={
                  <p style={{ marginTop: 14, color: "#8a97a0", fontSize: 12 }}>
                    Used as the default return assumptions across projections.
                    Edit a value to override, or{" "}
                    <strong>Reset to defaults</strong> to restore.
                  </p>
                }
              >
                <Form form={investmentForm} component={false}>
                  <RateReferenceEditableTable
                    editing={isEditing}
                    columns={investmentColumns}
                    data={investmentRows}
                    rowPathKey="formPath"
                  />
                </Form>
              </RateReferenceSection>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default RateReference;
