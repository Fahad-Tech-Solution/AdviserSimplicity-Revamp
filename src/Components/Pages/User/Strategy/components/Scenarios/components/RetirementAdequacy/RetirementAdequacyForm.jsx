import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Col,
  Form,
  message,
  Row,
  Select,
  Segmented,
  Space,
  Typography,
  Grid,
} from "antd";
import { useAtom } from "jotai";
import { RiEdit2Fill } from "react-icons/ri";
import EditableDynamicTable from "../../../../../../../Common/EditableDynamicTable.jsx";
import { EnhancedDatePicker } from "../../../../../../../Common/DynamicFormField.jsx";
import dayjs from "dayjs";
import {
  SelectedClient,
  SelectedReviewAllData,
} from "../../../../../../../../store/authState.js";
import useApi from "../../../../../../../../hooks/useApi.js";
import {
  formatNumber,
  toCommaAndDollar,
} from "../../../../../../../../hooks/helpers.js";
import {
  useGetReviewName,
  useReviewOptions,
} from "../../../../../../../../hooks/useUserDashboardData.js";
import ErrorSummaryAlert from "../../../../../../../Common/ErrorSummaryAlert.jsx";

const { Text } = Typography;

const EMPTY_EXPECTED_RETURN = {};

const TABLE_PROPS = {
  showCount: false,
  noPagination: true,
  horizontalScroll: true,
  tableStyle: { borderRadius: 12 },
  headerFontSize: 11,
  bodyFontSize: 12,
};

const RISK_PROFILE_OPTIONS = [
  { label: "Cash Management", value: "Cash Management" },
  { label: "Conservative", value: "Conservative" },
  { label: "Moderately Conservative", value: "Moderately Conservative" },
  { label: "Balanced", value: "Balanced" },
  { label: "Growth", value: "Growth" },
  { label: "High Growth", value: "High Growth" },
];

const RISK_PROFILE_RETURNS_Values_Switch = {
  "Cash Management": "Cash",
  Conservative: "Conservative",
  "Moderately Conservative": "ModeratelyConservative",
  Balanced: "Balanced",
  Growth: "Growth",
  "High Growth": "HighGrowth",
};

const HOME_OWNERSHIP_OPTIONS = [
  { label: "Homeowner", value: "Homeowner" },
  { label: "Non-Homeowner", value: "Non-Homeowner" },
];

const WITHDRAWAL_FREQUENCY_OPTIONS = [
  { label: "None", value: "None" },
  { label: "Year 1 only", value: "Year 1 only" },
  { label: "Every year", value: "Every year" },
  { label: "Every 2 years", value: "Every 2 years" },
  { label: "Every 3 years", value: "Every 3 years" },
  { label: "Every 5 years", value: "Every 5 years" },
  // { label: "Random (occasional)", value: "Random (occasional)" },
];

function parseCurrencyValue(value) {
  if (value === null || value === undefined || value === "") return undefined;
  const numeric = Number(String(value).replace(/[^0-9.-]/g, ""));
  return Number.isFinite(numeric) ? numeric : undefined;
}

function formatCurrencyValue(value) {
  const numeric = parseCurrencyValue(value);
  return numeric !== undefined ? toCommaAndDollar(numeric) : "";
}

function parseDigitsValue(value) {
  return String(value ?? "").replace(/[^0-9]/g, "");
}

function formatPercentValue(value) {
  const rawValue = String(getChangedValue(value) ?? "").replace(
    /[^0-9.-]/g,
    "",
  );
  if (!rawValue || rawValue === "." || rawValue === "-") return "";
  const numeric = Number(rawValue);
  if (!Number.isFinite(numeric)) return "";
  const limited = Math.min(Math.max(numeric, 0), 100);
  return `${limited}%`;
}

function getChangedValue(value) {
  return value?.target?.value ?? value;
}

function formatNumericInput(value, { currency = false } = {}) {
  const digits = parseDigitsValue(getChangedValue(value));
  if (!digits) return "";
  return currency ? toCommaAndDollar(digits) : formatNumber(Number(digits));
}

function SectionTitle({ children, extra }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 8,
        marginTop: 12,
      }}
    >
      <Text
        style={{
          display: "block",
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: "0.8px",
          color: "#6b7280",
          textTransform: "uppercase",
        }}
      >
        {children}
      </Text>
      {extra}
    </div>
  );
}

function getExpectedReturn(expectedReturn, riskGoal) {
  const expectedRate =
    expectedReturn?.[RISK_PROFILE_RETURNS_Values_Switch[riskGoal]];
  return expectedRate !== undefined &&
    expectedRate !== null &&
    expectedRate !== ""
    ? formatPercentValue(expectedRate)
    : "";
}

function readPersonDob(personalDetails, ownerKey) {
  const person = personalDetails?.[ownerKey] || {};
  return (
    person.DOB || person.dob || person.clientDOB || person.partnerDOB || ""
  );
}

const NCC_YEAR_OPTIONS = Array.from({ length: 30 }, (_, index) => ({
  label: `Year ${index + 1}`,
  value: `Year ${index + 1}`,
}));
const NCC_TSB_CAP = 2100000;
const NCC_FY_LABEL = "2026-27";
const DEFAULT_NCC_ANNUAL_CAP = 130000;

function readNccAnnualCap(reviewData) {
  const cap = parseCurrencyValue(
    reviewData?.reviewRateReference?.contributionCaps?.nonConcessionalCap,
  );
  return cap > 0 ? cap : DEFAULT_NCC_ANNUAL_CAP;
}

function projectNccAge(dob, pensionStart, yearLabel) {
  const yearNum = parseInt(String(yearLabel || "").replace(/\D/g, ""), 10) || 1;
  const offset = Math.max(0, yearNum - 1);
  const start = dayjs(pensionStart);
  const startYear = start.isValid() ? start.year() : dayjs().year();
  const birth = dayjs(dob);
  const currentAge = Number(ageFromDob(dob)) || 0;
  return {
    yearNum,
    nccFY: startYear + 1 + offset,
    currentAge,
    ageInYear: birth.isValid()
      ? startYear - birth.year() + offset
      : currentAge + offset,
  };
}

function ageFromDob(dob) {
  if (!dob) return "";
  const date = dayjs(dob);
  if (!date.isValid()) return "";
  const today = dayjs();
  let age = today.year() - date.year();
  if (
    today.month() < date.month() ||
    (today.month() === date.month() && today.date() < date.date())
  ) {
    age -= 1;
  }
  return age >= 0 ? String(age) : "";
}

function buildInitialPerson(
  person = {},
  expectedReturn,
  sharedWithdrawal = null,
) {
  const riskGoal = person?.riskGoal || "Balanced";
  const savedExtra = person?.extraWithdrawal;
  const extraWithdrawal =
    savedExtra !== undefined && savedExtra !== null && savedExtra !== ""
      ? savedExtra
      : sharedWithdrawal?.extraWithdrawal;
  const ageFromPersonalDetails = ageFromDob(person?.DOB);

  return {
    preferredName: person?.preferredName || "",
    age:
      ageFromPersonalDetails ||
      (person?.age !== undefined && person?.age !== null && person?.age !== ""
        ? String(person.age)
        : ""),
    accountBasedPensionTotal: formatCurrencyValue(
      person?.accountBasedPensionTotal,
    ),
    nccTopUp: formatCurrencyValue(person?.nccTopUp),
    nccTopUpYear: person?.nccTopUpYear || "Year 1",
    withdrawalAmount: formatCurrencyValue(person?.withdrawalAmount),
    extraWithdrawal: formatCurrencyValue(extraWithdrawal),
    withdrawalFrequency:
      person?.withdrawalFrequency ||
      sharedWithdrawal?.withdrawalFrequency ||
      "None",
    riskGoal,
    investmentReturn:
      person?.investmentReturn !== undefined &&
      person?.investmentReturn !== null &&
      person?.investmentReturn !== ""
        ? formatPercentValue(person.investmentReturn)
        : getExpectedReturn(expectedReturn, riskGoal),
  };
}

function buildInitialValues(sectionData, expectedReturn, reviewData) {
  const rawOwner =
    Array.isArray(sectionData?.owner) && sectionData.owner.length > 0
      ? sectionData.owner
      : ["client", "partner"];

  const agePension = sectionData?.agePensionProjection || {};

  return {
    owner: rawOwner,
    pensionStartDate: sectionData?.pensionStartDate
      ? dayjs(sectionData.pensionStartDate)
      : null,
    includeAgePension: sectionData?.includeAgePension ? "Yes" : "No",
    client: buildInitialPerson(
      {
        ...sectionData?.client,
        DOB: readPersonDob(reviewData?.personalDetails, "client"),
      },
      expectedReturn,
      agePension,
    ),
    partner: buildInitialPerson(
      {
        ...sectionData?.partner,
        DOB: readPersonDob(reviewData?.personalDetails, "partner"),
      },
      expectedReturn,
      null,
    ),
    agePensionProjection: {
      relationshipStatus: agePension?.relationshipStatus || "Auto",
      homeOwnership: agePension?.homeOwnership || "Non-Homeowner",
      personalAssets: agePension?.personalAssets || "$0",
      otherFinancialInvestments: agePension?.otherFinancialInvestments || "$0",
      thresholdIndexation: agePension?.thresholdIndexation ?? "2.5%",
      annualLivingExpenses: agePension?.annualLivingExpenses || "$0",
      expensesIndexation: agePension?.expensesIndexation ?? "2.5%",
    },
  };
}

export default function RetirementAdequacyForm({ modalData }) {
  const [form] = Form.useForm();
  const [errorMessages, setErrorMessages] = useState({});
  const ownerOptions = useReviewOptions();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const clientForm = Form.useWatch("client", form);
  const partnerForm = Form.useWatch("partner", form);
  const pensionStartValue = Form.useWatch("pensionStartDate", form);
  const { patch } = useApi();
  const getReviewName = useGetReviewName();
  const [selectedClient] = useAtom(SelectedClient);
  const { useBreakpoint } = Grid;
  const screens = useBreakpoint();

  const [selectedReviewAllData, setSelectedReviewAllData] = useAtom(
    SelectedReviewAllData,
  );
  const initialData = selectedReviewAllData?.retirementAdequacyDetails || {};

  const expectedReturn =
    selectedReviewAllData?.reviewRateReference?.expectedReturn ||
    EMPTY_EXPECTED_RETURN;

  const initialValues = useMemo(
    () =>
      buildInitialValues(initialData, expectedReturn, {
        agePensionDetails: selectedReviewAllData?.agePensionDetails,
        personalDetails: selectedReviewAllData?.personalDetails,
      }),
    [
      initialData,
      expectedReturn,
      selectedReviewAllData?.agePensionDetails,
      selectedReviewAllData?.personalDetails,
    ],
  );

  const selectedOwners = Form.useWatch("owner", form) || initialValues.owner;
  const includeAgePension =
    Form.useWatch("includeAgePension", form) || initialValues.includeAgePension;
  const agePensionProjection =
    Form.useWatch("agePensionProjection", form) ||
    initialValues.agePensionProjection;
  const personalDetailsOwners = selectedReviewAllData?.personalDetails?.owner;
  const superannuationOwners =
    selectedReviewAllData?.superannuationDetails?.owner;
  const showPartnerRows =
    selectedReviewAllData?.personalDetails?.owner?.includes("partner") ?? false;

  const showPartnerTransferButton =
    Array.isArray(personalDetailsOwners) &&
    personalDetailsOwners.includes("partner") &&
    Array.isArray(superannuationOwners) &&
    superannuationOwners.includes("partner") &&
    Array.isArray(selectedOwners) &&
    selectedOwners.includes("partner");

  const RELATIONSHIP_STATUS_OPTIONS = [
    ...(showPartnerRows
      ? [{ label: "Auto (from owners)", value: "Auto" }]
      : []),

    { label: "Single", value: "Single" },
    ...(showPartnerRows ? [{ label: "Couple", value: "Couple" }] : []),
  ];

  useEffect(() => {
    form.setFieldsValue(initialValues);
    setEditing(!initialData?._id);
  }, [form, initialValues, initialData?._id]);

  const nccAnnualCap = readNccAnnualCap(selectedReviewAllData);
  const nccBringForwardCap = nccAnnualCap * 3;
  const ownerFormValues = { client: clientForm, partner: partnerForm };

  const nccNotices = useMemo(() => {
    const pensionStart = pensionStartValue || initialValues.pensionStartDate;
    return (selectedOwners || []).flatMap((ownerKey) => {
      const person = ownerFormValues[ownerKey] || initialValues[ownerKey] || {};
      const dob = readPersonDob(
        selectedReviewAllData?.personalDetails,
        ownerKey,
      );
      const amount = parseCurrencyValue(person.nccTopUp) || 0;
      const name =
        person.preferredName ||
        selectedReviewAllData?.personalDetails?.[ownerKey]?.preferredName ||
        (ownerKey === "partner" ? "Partner" : "Client");
      const { ageInYear, yearNum, nccFY, currentAge } = projectNccAge(
        dob,
        pensionStart,
        person.nccTopUpYear,
      );
      const money = (value) => formatCurrencyValue(value);
      const yearWarning =
        amount > 0 && ageInYear >= 75
          ? `${name} will be about ${ageInYear} in Year ${yearNum} (FY ${nccFY}). Members aged 75+ generally cannot make non-concessional contributions (except the one-off downsizer). The top-up is still included in the projection as entered.`
          : "";

      if (amount > 0 && ageInYear >= 75) {
        return [
          {
            key: `${ownerKey}-year`,
            ownerKey,
            yearWarning,
            type: "warning",
            title: "⚠️ NCC in a year the member is 75 or over",
            description: (
              <>
                {name} is projected to be about <strong>{ageInYear}</strong> in
                the selected top-up year (Year {yearNum}, FY {nccFY}). Members
                aged 75 or over generally cannot make non-concessional
                contributions (except the one-off downsizer contribution, which
                has separate rules). The top-up of{" "}
                <strong>{money(amount)}</strong> has still been included in the
                projection as entered — confirm the contribution is achievable
                (e.g. made before age 75, or via the downsizer rules).
              </>
            ),
          },
        ];
      }

      if (currentAge >= 75) {
        return [
          {
            key: `${ownerKey}-age`,
            ownerKey,
            yearWarning: "",
            type: "error",
            title: "⛔ Age 75+ — Non-Concessional Contribution not permitted",
            description: (
              <>
                {name} is {currentAge}. The ATO does not allow members aged 75
                or over to make non-concessional contributions to their super
                (except the one-off downsizer contribution from the sale of a
                home, which has separate rules and is not modelled here).
                <br />
                <br />
                {amount > 0 ? (
                  <>
                    This lump-sum amount of <strong>{money(amount)}</strong>{" "}
                    will be projected but would not actually be accepted by the
                    super fund. Consider whether the planning intent is
                    achievable before this person turns 75, or whether the
                    downsizer contribution rules apply.
                  </>
                ) : (
                  "Any lump-sum NCC entered here will be projected but would not actually be accepted by the super fund. Consider whether the downsizer contribution rules apply instead."
                )}
              </>
            ),
          },
        ];
      }

      if (amount > nccBringForwardCap) {
        const excess = amount - (nccAnnualCap + nccBringForwardCap);
        return [
          {
            key: `${ownerKey}-cap`,
            ownerKey,
            yearWarning: "",
            type: "warning",
            title: "⚠ Exceeds Bring-Forward NCC Cap",
            description: (
              <>
                The lump-sum amount of <strong>{money(amount)}</strong> exceeds
                the 3-year bring-forward NCC cap of{" "}
                <strong>{money(nccBringForwardCap)}</strong> (FY {NCC_FY_LABEL}
                ).
                <br />
                <br />
                <strong>NCC contribution rules (FY {NCC_FY_LABEL}):</strong>
                <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>
                  <li>
                    Annual NCC cap: <strong>{money(nccAnnualCap)}</strong> per
                    financial year
                  </li>
                  <li>
                    Bring-forward cap (over 3 FYs combined):{" "}
                    <strong>{money(nccBringForwardCap)}</strong>
                  </li>
                  <li>
                    Members aged 75 or over cannot make NCCs (except downsizer)
                  </li>
                  <li>
                    Total Super Balance (TSB) must be under{" "}
                    <strong>{money(NCC_TSB_CAP)}</strong> at 30 June of the
                    previous FY to use bring-forward
                  </li>
                </ul>
                <br />
                <strong>Strategy — split across two financial years:</strong>
                <ol style={{ margin: "4px 0 0 18px", padding: 0 }}>
                  <li>
                    <strong>Before 30 June this FY:</strong> up to{" "}
                    {money(nccAnnualCap)} (uses current-year annual cap)
                  </li>
                  <li>
                    <strong>From 1 July next FY:</strong> up to{" "}
                    {money(nccBringForwardCap)} (uses 3-year bring-forward)
                  </li>
                  <li>
                    Total achievable across two FYs:{" "}
                    <strong>{money(nccAnnualCap + nccBringForwardCap)}</strong>
                  </li>
                </ol>
                {excess > 0 ? (
                  <>
                    <br />
                    Amount still in excess after splitting:{" "}
                    <strong style={{ color: "#b91c1c" }}>
                      {money(excess)}
                    </strong>
                    . Consider deferring to a later FY, the downsizer
                    contribution ($300k cap if eligible), spousal contribution,
                    or splitting across both spouses.
                  </>
                ) : null}
              </>
            ),
          },
        ];
      }

      if (amount > nccAnnualCap) {
        const bringForwardYears = Math.ceil(amount / nccAnnualCap);
        return [
          {
            key: `${ownerKey}-forward`,
            ownerKey,
            yearWarning: "",
            type: "info",
            title: "ℹ Triggers Bring-Forward Rule",
            description: (
              <>
                The lump-sum amount of <strong>{money(amount)}</strong> exceeds
                the annual NCC cap of <strong>{money(nccAnnualCap)}</strong> (FY{" "}
                {NCC_FY_LABEL}) and will trigger the bring-forward rule, using
                approximately {bringForwardYears} years of NCC cap.
                <br />
                <br />
                <strong>Requirements to use bring-forward:</strong>
                <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>
                  <li>
                    Under age 75 at any time in the FY the trigger contribution
                    is made
                  </li>
                  <li>
                    Total Super Balance under{" "}
                    <strong>{money(NCC_TSB_CAP)}</strong> at 30 June of the
                    prior FY
                  </li>
                  <li>
                    No other NCCs already made that would breach the
                    bring-forward cap
                  </li>
                </ul>
              </>
            ),
          },
        ];
      }

      return [];
    });
  }, [
    initialValues,
    nccAnnualCap,
    nccBringForwardCap,
    ownerFormValues,
    pensionStartValue,
    selectedOwners,
    selectedReviewAllData,
  ]);

  // Account Details Table Columns
  const ACCOUNT_DETAILS_COLUMNS = [
    {
      title: "Owner",
      key: "ownerRole",
      dataIndex: "ownerRole",
      editable: false,
      width: 80,
      renderView: ({ record }) => (
        <span style={{ fontWeight: 600 }}>{record?.preferredName}</span>
      ),
    },
    {
      title: "Age",
      key: "age",
      dataIndex: "age",
      field: "number",
      width: 40,
      editable: false,
      renderView: ({ record }) => record?.age || "—",
    },
    {
      title: "Balance ($)",
      dataIndex: "accountBasedPensionTotal",
      key: "accountBasedPensionTotal",
      field: "accountBasedPensionTotal",
      type: "text",
      width: 125,
      placeholder: "$0",
      onChange: (value, record, column, currentForm) => {
        currentForm.setFieldValue(
          [record.formPath, column.field],
          formatNumericInput(value, { currency: true }),
        );
      },
    },
    {
      title: (
        <>
          NCC Top Up ($) {!screens.xl ? <br /> : ""}
          <sub>(one-off)</sub>
        </>
      ),
      dataIndex: "nccTopUp",
      key: "nccTopUp",
      field: "nccTopUp",
      width: 125,
      type: "text",
      placeholder: "$0",
      onChange: (value, record, column, currentForm) => {
        currentForm.setFieldValue(
          [record.formPath, column.field],
          formatNumericInput(value, { currency: true }),
        );
      },
    },
    {
      title: "NCC Top Up Year",
      dataIndex: "nccTopUpYear",
      key: "nccTopUpYear",
      field: "nccTopUpYear",
      type: "select",
      width: 120,
      fieldProps: {
        style: {
          width: "100%",
          height: "28px",
        },
      },
      options: NCC_YEAR_OPTIONS,
      renderView: ({ record }) => {
        const warning = nccNotices.find(
          (notice) => notice.ownerKey === record.formPath && notice.yearWarning,
        );
        return (
          <span>
            {record.nccTopUpYear || "Year 1"}
            {warning ? (
              <span title={warning.yearWarning} style={{ marginLeft: 4 }}>
                ⚠️
              </span>
            ) : null}
          </span>
        );
      },
      renderEdit: ({ record }) => {
        const warning = nccNotices.find(
          (notice) => notice.ownerKey === record.formPath && notice.yearWarning,
        );
        return (
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <Form.Item
              name={[record.formPath, "nccTopUpYear"]}
              style={{ marginBottom: 0, flex: 1, minWidth: 0 }}
            >
              <Select disabled={!editing} options={NCC_YEAR_OPTIONS} />
            </Form.Item>
            {warning ? (
              <span title={warning.yearWarning} style={{ lineHeight: 1 }}>
                ⚠️
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      title: (
        <>
          Withdrawal
          {!screens.xl ? <br /> : ""} Amount ($) <sub>(one-off)</sub>
        </>
      ),
      dataIndex: "withdrawalAmount",
      key: "withdrawalAmount",
      field: "withdrawalAmount",
      type: "text",
      placeholder: "$0",
      onChange: (value, record, column, currentForm) => {
        currentForm.setFieldValue(
          [record.formPath, column.field],
          formatNumericInput(value, { currency: true }),
        );
      },
    },
    {
      title: "Extra Withdrawal ($)",
      dataIndex: "extraWithdrawal",
      key: "extraWithdrawal",
      field: "extraWithdrawal",
      type: "text",
      placeholder: "$0",
      onChange: (value, record, column, currentForm) => {
        currentForm.setFieldValue(
          [record.formPath, column.field],
          formatNumericInput(value, { currency: true }),
        );
      },
    },
    {
      title: "Withdrawal Frequency",
      dataIndex: "withdrawalFrequency",
      key: "withdrawalFrequency",
      field: "withdrawalFrequency",
      type: "select",
      options: WITHDRAWAL_FREQUENCY_OPTIONS,
      fieldProps: {
        style: {
          width: "100%",
          height: "28px",
        },
      },
    },
    {
      title: "Risk Goal",
      dataIndex: "riskGoal",
      key: "riskGoal",
      field: "riskGoal",
      type: "select",
      options: RISK_PROFILE_OPTIONS,
      fieldProps: {
        style: {
          width: "100%",
          height: "28px",
        },
      },
      onChange: (value, record, _column, currentForm) => {
        currentForm.setFieldValue(
          [record.formPath, "investmentReturn"],
          getExpectedReturn(expectedReturn, value),
        );
      },
    },
    {
      title: "Investment Return (%)",
      dataIndex: "investmentReturn",
      key: "investmentReturn",
      field: "investmentReturn",
      type: "text",
      width: 40,
      placeholder: "0",
      onChange: (value, record, column, currentForm) => {
        currentForm.setFieldValue(
          [record.formPath, column.field],
          formatPercentValue(value, { currency: false }),
        );
      },
    },
  ];

  // Centrelink / Age Pension Table Columns
  const CENTRELINK_COLUMNS = [
    {
      title: "Relationship Status",
      dataIndex: "relationshipStatus",
      key: "relationshipStatus",
      field: "relationshipStatus",
      placeholder: "Auto (from owners)",
      type: "select",
      options: RELATIONSHIP_STATUS_OPTIONS,
      width: 190,
      fieldProps: {
        style: {
          width: "100%",
          height: "28px",
        },
      },
    },
    {
      title: "Home Ownership",
      dataIndex: "homeOwnership",
      key: "homeOwnership",
      field: "homeOwnership",
      type: "select",
      options: HOME_OWNERSHIP_OPTIONS,
      width: 173,
      fieldProps: {
        style: {
          width: "100%",
          height: "28px",
        },
      },
    },
    {
      title: "Personal Assets ($)",
      dataIndex: "personalAssets",
      key: "personalAssets",
      field: "personalAssets",
      type: "text",
      placeholder: "$0",
      onChange: (value, record, column, currentForm) => {
        currentForm.setFieldValue(
          [record.formPath, column.field],
          formatNumericInput(value, { currency: true }),
        );
      },
    },
    {
      title: "Other Financial Investments ($)",
      dataIndex: "otherFinancialInvestments",
      key: "otherFinancialInvestments",
      field: "otherFinancialInvestments",
      type: "text",
      placeholder: "$0",
      onChange: (value, record, column, currentForm) => {
        currentForm.setFieldValue(
          [record.formPath, column.field],
          formatNumericInput(value, { currency: true }),
        );
      },
    },
    {
      title: "Threshold Indexation (%)",
      dataIndex: "thresholdIndexation",
      key: "thresholdIndexation",
      field: "thresholdIndexation",
      type: "text",
      placeholder: "2.5%",
      width: 100,
      onChange: (value, record, column, currentForm) => {
        currentForm.setFieldValue(
          [record.formPath, column.field],
          formatPercentValue(value, { currency: false }),
        );
      },
    },
    {
      title: "Annual Living Expenses ($)",
      dataIndex: "annualLivingExpenses",
      key: "annualLivingExpenses",
      field: "annualLivingExpenses",
      type: "text",
      placeholder: "$0",
      onChange: (value, record, column, currentForm) => {
        currentForm.setFieldValue(
          [record.formPath, column.field],
          formatNumericInput(value, { currency: true }),
        );
      },
    },
    {
      title: "Expenses Indexation (%)",
      dataIndex: "expensesIndexation",
      key: "expensesIndexation",
      field: "expensesIndexation",
      type: "text",
      placeholder: "2.5%",
      width: 100,
      onChange: (value, record, column, currentForm) => {
        currentForm.setFieldValue(
          [record.formPath, column.field],
          formatPercentValue(value, { currency: false }),
        );
      },
    },
  ];

  // Rows mapping for Account Details
  const accountRows = useMemo(
    () =>
      (selectedOwners || []).map((ownerKey) => {
        const isClient = ownerKey.toLowerCase() === "client";
        const personData = isClient
          ? initialData?.client
          : initialData?.partner;

        return {
          key: ownerKey,
          formPath: ownerKey,
          ownerRole: isClient ? "Client" : "Partner",
          ownerLabel:
            ownerOptions.find((option) => option.value === ownerKey)?.label ||
            (isClient ? "Client" : "Partner"),
          preferredName:
            form.getFieldValue([ownerKey, "preferredName"]) ??
            personData?.preferredName ??
            "",
          age:
            ageFromDob(
              readPersonDob(selectedReviewAllData?.personalDetails, ownerKey),
            ) ||
            form.getFieldValue([ownerKey, "age"]) ||
            initialValues?.[ownerKey]?.age ||
            "",
          accountBasedPensionTotal:
            form.getFieldValue([ownerKey, "accountBasedPensionTotal"]) ??
            formatCurrencyValue(personData?.accountBasedPensionTotal),
          nccTopUp:
            form.getFieldValue([ownerKey, "nccTopUp"]) ??
            formatCurrencyValue(personData?.nccTopUp),
          nccTopUpYear:
            form.getFieldValue([ownerKey, "nccTopUpYear"]) ??
            personData?.nccTopUpYear ??
            "Year 1",
          withdrawalAmount:
            form.getFieldValue([ownerKey, "withdrawalAmount"]) ??
            formatCurrencyValue(personData?.withdrawalAmount),
          extraWithdrawal:
            form.getFieldValue([ownerKey, "extraWithdrawal"]) ??
            initialValues?.[ownerKey]?.extraWithdrawal ??
            "",
          withdrawalFrequency:
            form.getFieldValue([ownerKey, "withdrawalFrequency"]) ??
            initialValues?.[ownerKey]?.withdrawalFrequency ??
            "None",
          riskGoal:
            form.getFieldValue([ownerKey, "riskGoal"]) ??
            personData?.riskGoal ??
            "Balanced",
          investmentReturn:
            form.getFieldValue([ownerKey, "investmentReturn"]) ??
            personData?.investmentReturn ??
            "",
        };
      }),
    [
      form,
      initialData,
      initialValues,
      ownerOptions,
      selectedOwners,
      selectedReviewAllData?.personalDetails,
    ],
  );

  // Single row mapping for Centrelink table
  const centrelinkRow = useMemo(
    () => [
      {
        key: "agePensionProjection",
        formPath: "agePensionProjection",
        ...agePensionProjection,
      },
    ],
    [agePensionProjection],
  );

  const handleFinish = async (values) => {
    try {
      setSaving(true);
      const activeOwners = values?.owner || [];

      const buildPayloadForOwner = (ownerKey) => {
        const ownerInput = values?.[ownerKey] || {};
        const ownerOldInput = initialData?.[ownerKey] || {};
        return {
          preferredName:
            ownerInput.preferredName || ownerOldInput.preferredName || "",
          age: (() => {
            const calculatedAge = ageFromDob(
              readPersonDob(selectedReviewAllData?.personalDetails, ownerKey),
            );
            const ageValue =
              calculatedAge ||
              (ownerInput.age === undefined ||
              ownerInput.age === null ||
              ownerInput.age === ""
                ? ""
                : ownerInput.age);
            return ageValue === "" ? "" : Number(ageValue);
          })(),
          accountBasedPensionTotal: ownerInput.accountBasedPensionTotal || "",
          nccTopUp: ownerInput.nccTopUp || "",
          nccTopUpYear: ownerInput.nccTopUpYear || "",
          withdrawalAmount: ownerInput.withdrawalAmount || "",
          extraWithdrawal: ownerInput.extraWithdrawal || "",
          withdrawalFrequency: ownerInput.withdrawalFrequency || "None",
          riskGoal: ownerInput.riskGoal || "",
          investmentReturn: ownerInput.investmentReturn || "",
        };
      };

      const partnerSelected = activeOwners.includes("partner");
      const isAgePensionIncluded = values?.includeAgePension === "Yes";

      const agePensionInput = values?.agePensionProjection || {};
      const clientPayload = activeOwners.includes("client")
        ? buildPayloadForOwner("client")
        : null;

      const payload = {
        ...initialData,
        pensionStartDate:
          (values?.pensionStartDate &&
            dayjs(values.pensionStartDate).toISOString()) ||
          "",
        includeAgePension: isAgePensionIncluded,
        owner: activeOwners,
        client: clientPayload || initialData?.client,
        partner: partnerSelected
          ? buildPayloadForOwner("partner")
          : initialData?.partner,
        agePensionProjection: {
          includeAgePension: isAgePensionIncluded,
          relationshipStatus: agePensionInput.relationshipStatus || "",
          homeOwnership: agePensionInput.homeOwnership || "",
          personalAssets: agePensionInput.personalAssets || "",
          otherFinancialInvestments:
            agePensionInput.otherFinancialInvestments || "",
          thresholdIndexation: agePensionInput.thresholdIndexation || "",
          annualLivingExpenses: agePensionInput.annualLivingExpenses || "",
          expensesIndexation: agePensionInput.expensesIndexation || "",
        },
      };

      const res = await patch("/review/retirementAdequacy/Update", payload);

      setSelectedReviewAllData((prev) => ({
        ...prev,
        retirementAdequacyDetails: res?.data || payload,
      }));

      message.success("Retirement adequacy details updated successfully");
      setEditing(false);
      modalData?.closeModal?.();
    } catch (error) {
      if (
        typeof error?.response?.data?.message === "object" &&
        Object.keys(error?.response?.data?.message).length > 0
      ) {
        setErrorMessages(error?.response?.data?.message || {});
        message.error(
          `Failed to ${initialData?._id ? "update" : "save"} client & partner details. Please check the error messages below.`,
        );
      } else {
        message.error(
          error?.response?.data?.message ||
            "Failed to update retirement adequacy details",
        );
      }
    } finally {
      setSaving(false);
    }
  };

  // Pension start date: 1 May of (birth year + planned retirement age),
  // +1 if born Jul-Dec (turns that age after the 30 June financial year-end)
  const getPensionStartDate = (person) => {
    const age = Number(person?.plannedRetirementAge);
    const dob = person?.DOB ? new Date(person.DOB) : null;

    if (
      !Number.isFinite(age) ||
      age <= 0 ||
      !dob ||
      Number.isNaN(dob.getTime())
    ) {
      return null;
    }

    const bornAfterJune = dob.getMonth() > 6; // 0 = Jan ... 6 = Jul, 7 = Aug
    const year = dob.getFullYear() + age + (bornAfterJune ? 1 : 0);

    return dayjs(new Date(year, 6, 1)); // month index 6 = May -> 01/06/year
  };

  const extractData = (dataOf) => {
    // 1. Pension start date (single shared field, not per client/partner)
    const person = selectedReviewAllData?.personalDetails?.[dataOf];
    const pensionStartDate = getPensionStartDate(person);

    if (pensionStartDate === null) {
      message.warning(
        `Date of birth or planned retirement age missing for ${dataOf}`,
      );
    } else {
      form.setFieldValue("pensionStartDate", pensionStartDate);
    }

    // 2. Account based pension total
    const superannuation =
      selectedReviewAllData?.superannuationDetails?.[dataOf] || {};
    const projectedBalance = superannuation.projectedBalance;

    if (
      projectedBalance === undefined ||
      projectedBalance === null ||
      projectedBalance === ""
    ) {
      message.warning(`No projected balance found for ${dataOf}`);
      return;
    }

    form.setFieldValue(
      [dataOf, "accountBasedPensionTotal"],
      formatCurrencyValue(projectedBalance),
    );
  };

  return (
    <div style={{ padding: "16px 4px 0px 4px" }}>
      <Form
        form={form}
        initialValues={initialValues}
        onFinish={handleFinish}
        styles={{
          label: {
            fontWeight: "600",
            fontSize: "13px",
            fontFamily: '"Inter", sans-serif',
          },
        }}
        colon={false}
        requiredMark={false}
      >
        <Row gutter={[16, 8]}>
          {/* Owner Selector */}
          <Col xs={24} md={8}>
            <Form.Item
              label="Owner"
              name="owner"
              style={{ marginBottom: 8 }}
              rules={[
                { required: true, message: "Owner is required" },
                {
                  validator: (_, owners) => {
                    if (
                      Array.isArray(owners) &&
                      owners.includes("partner") &&
                      !owners.includes("client")
                    ) {
                      return Promise.reject(
                        new Error(
                          `Select ${getReviewName("client")} when ${getReviewName("partner")} is selected`,
                        ),
                      );
                    }

                    return Promise.resolve();
                  },
                },
              ]}
            >
              <Select
                options={ownerOptions}
                mode="multiple"
                placeholder="Select owner"
                style={{ width: "100%" }}
                disabled={!editing}
              />
            </Form.Item>
          </Col>

          <Col xs={24} md={24}>
            <ErrorSummaryAlert
              errorMessages={errorMessages}
              ownerOptions={ownerOptions}
            />
          </Col>

          {/* Section 1: Account Details */}
          <Col xs={24}>
            <SectionTitle>ACCOUNT DETAILS</SectionTitle>

            <Form.Item
              label="Pension Start Date"
              name="pensionStartDate"
              extra="applies to both Client & Partner"
              style={{ marginBottom: 12, width: 350 }}
            >
              <EnhancedDatePicker
                placeholder="DD/MM/YYYY or DDMMYYYY"
                style={{ width: "100%", backgroundColor: "#f0fdf4" }}
                disabled={!editing}
              />
            </Form.Item>

            <EditableDynamicTable
              form={form}
              editing={editing}
              columns={ACCOUNT_DETAILS_COLUMNS}
              data={accountRows}
              tableProps={TABLE_PROPS}
            />
            {nccNotices.map((notice) => (
              <Alert
                key={notice.key}
                type={notice.type}
                showIcon={false}
                title={notice.title}
                description={notice.description}
                style={{ marginTop: 10 }}
              />
            ))}
          </Col>

          {/* Section 2: Centrelink / Age Pension Projection */}
          <Col xs={24} style={{ marginTop: 12 }}>
            <SectionTitle
              extra={
                <Space align="center">
                  <Text style={{ fontSize: 12, color: "#4b5563" }}>
                    Include Age Pension
                  </Text>
                  <Form.Item name="includeAgePension" noStyle>
                    <Segmented
                      options={["Yes", "No"]}
                      disabled={!editing}
                      style={{
                        backgroundColor:
                          includeAgePension === "Yes" ? "#e6f4ea" : "#f3f4f6",
                      }}
                    />
                  </Form.Item>
                </Space>
              }
            >
              CENTRELINK / AGE PENSION PROJECTION
            </SectionTitle>

            <EditableDynamicTable
              form={form}
              editing={editing}
              columns={CENTRELINK_COLUMNS}
              data={centrelinkRow}
              tableProps={TABLE_PROPS}
            />

            <Text
              type="secondary"
              style={{ display: "block", fontSize: 11, marginTop: 8 }}
            >
              The Age Pension is assessed each year on the{" "}
              <b>closing account-based pension balance</b> (Client + Partner)
              plus the assets above. Payment rates & thresholds are taken from
              the <b>2025/26 Rate Reference</b> and indexed annually. Personal
              assets are assets-test only; other financial investments are also
              deemed for the income test. Living expenses (indexed) drive the{" "}
              <b>Surplus / (Shortfall)</b> column against total retirement
              income.
            </Text>
          </Col>

          {/* Action Buttons */}
          <Col xs={24}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 12,
                marginTop: 16,
              }}
            >
              {selectedReviewAllData?.reviewGoalQuestions?.superProjection ===
                "Yes" && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-start",
                    gap: 12,
                    marginTop: 16,
                  }}
                >
                  <Button
                    disabled={!editing}
                    onClick={() => {
                      extractData("client");
                    }}
                  >
                    → Transfer Client from Super
                  </Button>

                  {showPartnerTransferButton && (
                    <Button
                      disabled={!editing}
                      onClick={() => {
                        extractData("partner");
                      }}
                    >
                      {" "}
                      → Transfer Partner from Super
                    </Button>
                  )}
                </div>
              )}

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 12,
                  marginTop: 16,
                  flexWrap: "wrap",
                }}
              >
                <Button onClick={() => modalData?.closeModal?.()}>Close</Button>
                {!editing ? (
                  <Button
                    type="primary"
                    htmlType="button"
                    key="edit"
                    style={{ backgroundColor: "#22c55e" }}
                    onClick={() => setEditing(true)}
                  >
                    Edit <RiEdit2Fill style={{ marginLeft: 4 }} />
                  </Button>
                ) : (
                  <Button
                    type="primary"
                    key="submit"
                    htmlType="submit"
                    style={{ backgroundColor: "#22c55e" }}
                    loading={saving}
                    disabled={saving}
                  >
                    Save
                  </Button>
                )}
              </div>
            </div>
          </Col>
        </Row>
      </Form>
    </div>
  );
}
