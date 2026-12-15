import { Button, Col, Form, message, Row, Select, Space } from "antd";
import { useAtomValue, useSetAtom } from "jotai";
import React, { useEffect, useMemo, useState } from "react";
import { RiEdit2Fill } from "react-icons/ri";
import EditableDynamicTable from "../../../../../../Common/EditableDynamicTable.jsx";
import { confirmRemoveData } from "../../../../../../Common/confirmationModal.js";
import {
  formatNumber,
  toCommaAndDollar,
} from "../../../../../../../hooks/helpers.js";
import {
  InvestmentOffersData,
  discoveryDataAtom,
} from "../../../../../../../store/authState.js";
import useApi from "../../../../../../../hooks/useApi.js";
import ErrorSummaryAlert from "../../../../../../Common/ErrorSummaryAlert.jsx";
import { useOwnerOptions } from "../../../../../../../hooks/useUserDashboardData.js";

const TABLE_PROPS = {
  showCount: false,
  noPagination: true,
  horizontalScroll: true,
  tableStyle: { borderRadius: 12, overflow: "hidden" },
  headerFontSize: 11,
  bodyFontSize: 12,
};

const LOAN_TYPE_OPTIONS = [
  { value: "i/only", label: "i/only" },
  { value: "P&I", label: "P&I" },
];

const FREQUENCY_OPTIONS = [
  { value: "52", label: "Weekly" },
  { value: "26", label: "Fortnightly" },
  { value: "12", label: "Monthly" },
  { value: "1", label: "Annually" },
];

const LOAN_TERM_OPTIONS = Array.from({ length: 30 }, (_, index) => ({
  value: `Year ${index + 1}`,
  label: `Year ${index + 1}`,
}));

const COUNT_OPTIONS = [
  { value: 0, label: "0" },
  { value: 1, label: "1" },
  { value: 2, label: "2" },
];

function parseCurrencyValue(value) {
  if (value === null || value === undefined || value === "") return undefined;
  const numeric = Number(String(value).replace(/[^0-9.-]/g, ""));
  return Number.isFinite(numeric) ? numeric : undefined;
}

function formatCurrencyValue(value) {
  const numeric = parseCurrencyValue(value);
  return numeric ? toCommaAndDollar(numeric) : "";
}

function parseDigitsValue(value) {
  return String(value ?? "").replace(/[^0-9]/g, "");
}

function parseLoanTermYears(value) {
  const match = String(value ?? "").match(/^(?:Year\s*)?(\d+)$/i);
  return match ? Number(match[1]) : undefined;
}

function getChangedValue(value) {
  return value?.target?.value ?? value;
}

function formatNumericInput(value, { currency = false } = {}) {
  const digits = parseDigitsValue(getChangedValue(value));
  if (!digits) return "";
  return currency ? toCommaAndDollar(digits) : formatNumber(Number(digits));
}

function formatPercentValue(value) {
  const digits = String(getChangedValue(value) ?? "").replace(/[^0-9]/g, "");
  if (!digits) return "";
  return `${Math.min(Number(digits), 100)}%`;
}

function buildEmptyLoan() {
  return {
    LenderCurrent: undefined,
    LoanBalance: "",
    LoanType: undefined,
    RepaymentsAmount: "",
    Frequency: undefined,
    AnnualRepayments: "",
    InterestRate: "",
    LoanTerm: undefined,
    LoanTermRemaining: undefined,
  };
}

function calculateAnnualRepayments(record, currentForm) {
  const repaymentsAmount = parseCurrencyValue(
    currentForm.getFieldValue([...record.formPath, "RepaymentsAmount"]),
  );
  const frequency = Number(
    currentForm.getFieldValue([...record.formPath, "Frequency"]) || 0,
  );

  if (repaymentsAmount === undefined || !frequency) {
    currentForm.setFieldValue([...record.formPath, "AnnualRepayments"], "");
    return;
  }

  currentForm.setFieldValue(
    [...record.formPath, "AnnualRepayments"],
    formatCurrencyValue(repaymentsAmount * frequency),
  );
}

function normalizeLoan(entry = {}) {
  return {
    LenderCurrent: entry?.LenderCurrent || undefined,
    LoanBalance: formatCurrencyValue(entry?.LoanBalance),
    LoanType: entry?.LoanType || undefined,
    RepaymentsAmount: formatCurrencyValue(entry?.RepaymentsAmount),
    Frequency: entry?.Frequency || undefined,
    AnnualRepayments: formatCurrencyValue(entry?.AnnualRepayments),
    InterestRate: entry?.InterestRate || "",
    LoanTerm: entry?.LoanTerm || undefined,
    LoanTermRemaining: entry?.LoanTermRemaining || undefined,
  };
}

function buildInitialValues(sectionData) {
  const loans = Array.isArray(sectionData?.client)
    ? sectionData.client.map(normalizeLoan)
    : [];
  const count = Math.min(Math.max(loans.length, 0), 2);

  return {
    numberOfLoans: count,
    personalLoans:
      count === 0
        ? []
        : Array.from({ length: count }, (_, idx) =>
          loans[idx] ? loans[idx] : buildEmptyLoan(),
        ),
  };
}

export default function PersonalLoanModal({ modalData }) {
  const [form] = Form.useForm();
  const investmentOffers = useAtomValue(InvestmentOffersData);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const { post, patch } = useApi();

  const [errorMessages, setErrorMessages] = useState({});
  const ownerOptions = useOwnerOptions();



  const discoveryData = useAtomValue(discoveryDataAtom);
  const setDiscoveryData = useSetAtom(discoveryDataAtom);
  const sectionData = discoveryData?.[modalData?.key] || {};

  const lenderOptions = useMemo(() => {
    const institutions = investmentOffers?.FinancialInstitutions || [];
    const mapped = institutions
      .map((item) => ({
        value: String(item?._id ?? item?.value ?? ""),
        label:
          item?.platformName || item?.label || item?.name || item?._id || "",
      }))
      .filter((option) => option.value && option.label);

    const existingValues = (
      Array.isArray(sectionData?.client) ? sectionData.client : []
    )
      .map((loan) => loan?.LenderCurrent)
      .filter(Boolean);

    existingValues.forEach((value) => {
      if (!mapped.some((option) => option.value === value)) {
        mapped.unshift({ value, label: value });
      }
    });

    return mapped;
  }, [investmentOffers, sectionData?.client]);

  const initialValues = useMemo(
    () => buildInitialValues(sectionData),
    [sectionData],
  );
  const numberOfLoans =
    Form.useWatch("numberOfLoans", form) ?? initialValues.numberOfLoans;
  const personalLoans =
    Form.useWatch("personalLoans", form) ?? initialValues.personalLoans;

  // useEffect(() => {
  //   form.setFieldsValue(initialValues);
  // }, [form, initialValues]);

  useEffect(() => {
    form.setFieldsValue(initialValues);
    setEditing(!sectionData?._id);
  }, [form, initialValues, sectionData?._id]);

  useEffect(() => {
    const count = Number(numberOfLoans ?? 0);
    const current = Array.isArray(personalLoans) ? [...personalLoans] : [];
    if (current.length === count) return;

    if (count === 0) {
      form.setFieldValue("personalLoans", []);
      return;
    }

    const nextLoans = Array.from({ length: count }, (_, idx) =>
      current[idx] ? current[idx] : buildEmptyLoan(),
    );
    form.setFieldValue("personalLoans", nextLoans);
  }, [form, numberOfLoans, personalLoans]);

  const handleDeleteRow = (rowIndex) => {
    const current = Array.isArray(form.getFieldValue("personalLoans"))
      ? [...form.getFieldValue("personalLoans")]
      : [];

    if (current.length <= 1) {
      form.setFieldValue("personalLoans", []);
      form.setFieldValue("numberOfLoans", 0);
      return;
    }

    const filtered = current.filter((_, idx) => idx !== rowIndex);
    form.setFieldValue("personalLoans", filtered);
    form.setFieldValue("numberOfLoans", filtered.length);
  };


  function requiredRule(message) {
    return { required: true, message };
  }

  const columns = useMemo(
    () => [

      {
        title: "No#",
        dataIndex: "index",
        key: "owner",
        width: 60,
        editable: false,
        renderView: ({ record }) => record.rowIndex + 1,
      },
      {
        title: "Lender",
        dataIndex: "LenderCurrent",
        key: "LenderCurrent",
        field: "LenderCurrent",
        type: "select",
        options: lenderOptions,
        placeholder: "Lender",
      },
      {
        title: "Loan Balance",
        dataIndex: "LoanBalance",
        key: "LoanBalance",
        field: "LoanBalance",
        type: "text",
        placeholder: "Loan Balance",
        rules: [requiredRule("Loan Balance is required")],
        onChange: (value, record, column, currentForm) => {
          currentForm.setFieldValue(
            [...record.formPath, column.field],
            formatNumericInput(value, { currency: true }),
          );
        },
      },
      {
        title: "Loan Type",
        dataIndex: "LoanType",
        key: "LoanType",
        field: "LoanType",
        type: "select",
        options: LOAN_TYPE_OPTIONS,
      },
      {
        title: "Repayments Amount",
        dataIndex: "RepaymentsAmount",
        key: "RepaymentsAmount",
        field: "RepaymentsAmount",
        type: "text",
        placeholder: "Repayments Amount",
        onChange: (value, record, column, currentForm) => {
          currentForm.setFieldValue(
            [...record.formPath, column.field],
            formatNumericInput(value, { currency: true }),
          );
          calculateAnnualRepayments(record, currentForm);
        },
      },
      {
        title: "Frequency",
        dataIndex: "Frequency",
        key: "Frequency",
        field: "Frequency",
        type: "select",
        options: FREQUENCY_OPTIONS,
        onChange: (_, record, __, currentForm) => {
          calculateAnnualRepayments(record, currentForm);
        },
      },
      {
        title: "Annual Repayments",
        dataIndex: "AnnualRepayments",
        key: "AnnualRepayments",
        field: "AnnualRepayments",
        type: "text",
        placeholder: "Annual Repayments",
        disabled: true,
        editable: true,
      },
      {
        title: "Interest Rate (p.a)",
        dataIndex: "InterestRate",
        key: "InterestRate",
        field: "InterestRate",
        type: "text",
        placeholder: "Interest Rate (p.a)",
        onChange: (value, record, column, currentForm) => {
          currentForm.setFieldValue(
            [...record.formPath, column.field],
            formatPercentValue(value),
          );
        },
      },
      {
        title: "Loan Term",
        dataIndex: "LoanTerm",
        key: "LoanTerm",
        field: "LoanTerm",
        type: "select",
        options: LOAN_TERM_OPTIONS,
      },
      {
        title: "Loan Term Remaining",
        dataIndex: "LoanTermRemaining",
        key: "LoanTermRemaining",
        field: "LoanTermRemaining",
        type: "select",
        options: LOAN_TERM_OPTIONS,
        dependencies: ({ record }) => [
          [...record.formPath, "LoanTerm"],
        ],
        rules: ({ record, form: currentForm }) => [
          {
            validator: (_, value) => {
              const remainingYears = parseLoanTermYears(value);
              const selectedLoanTerm = currentForm.getFieldValue([
                ...record.formPath,
                "LoanTerm",
              ]);
              const loanTermYears = parseLoanTermYears(selectedLoanTerm);

              if (
                remainingYears !== undefined &&
                loanTermYears !== undefined &&
                remainingYears > loanTermYears
              ) {
                return Promise.reject(
                  new Error(
                    "Loan Term Remaining must be less than or equal to Loan Term",
                  ),
                );
              }
              return Promise.resolve();
            },
          },
        ],
      },
      {
        title: "Action",
        dataIndex: "action",
        key: "action",
        editable: false,
        renderEdit: ({ record }) => (
          <Button
            type="text"
            danger
            onClick={() =>
              confirmRemoveData(() => handleDeleteRow(record.rowIndex))
            }
            disabled={!editing}
          >
            🗑️
          </Button>
        ),
        renderView: () => "--",
      },
    ],
    [editing, lenderOptions],
  );

  const rows = useMemo(
    () =>
      Array.from({ length: Number(numberOfLoans) || 0 }, (_, rowIndex) => {
        const row = personalLoans?.[rowIndex] || {};
        return {
          key: `loan-${rowIndex}`,
          rowIndex,
          formPath: ["personalLoans", rowIndex],
          ...row,
        };
      }),
    [numberOfLoans, personalLoans],
  );

  const handleFinish = async (values) => {
    const loans = (
      Array.isArray(values?.personalLoans) ? values.personalLoans : []
    )
      .slice(0, Number(values?.numberOfLoans) || 0)
      .map((loan) => ({
        ...loan,
        LoanBalance: formatCurrencyValue(loan?.LoanBalance),
        RepaymentsAmount: formatCurrencyValue(loan?.RepaymentsAmount),
        AnnualRepayments: formatCurrencyValue(loan?.AnnualRepayments),
      }));

    const payload = {
      ...sectionData,
      clientFK:
        sectionData?.clientFK ||
        discoveryData?.personalDetails?._id ||
        undefined,
      client: loans,
      clientTotal: formatCurrencyValue(
        loans.reduce(
          (total, loan) => total + (parseCurrencyValue(loan?.LoanBalance) || 0),
          0,
        ),
      ),

    };
    try {
      setSaving(true);
      const saved = sectionData?.clientFK
        ? await patch("/personalLoans/Update", payload)
        : await post("/personalLoans/Add", payload);

      setDiscoveryData((prev) => ({
        ...(prev && typeof prev === "object" ? prev : {}),
        [modalData.key]: saved || payload,
      }));

      message.success(
        `${modalData?.title || "Personal Loan"} ${sectionData?._id ? "updated" : "saved"} successfully`,
      );
      modalData?.closeModal?.();
    } catch (error) {
      if (typeof error?.response?.data?.message === "object" && Object.keys(error?.response?.data?.message).length > 0) {
        setErrorMessages(error?.response?.data?.message || {})
        message.error(
          `Failed to ${sectionData?.clientFK ? "update" : "save"} ${modalData?.title || "Employment"}. Please check the error messages below.`,
        );
      }
      else {
        message.error(
          error?.response?.data?.message ||
          error?.message ||
          `Failed to update ${modalData?.title || "Personal Loan"}`,
        );
      }
    } finally {
      setSaving(false);
    }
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
        <Row gutter={[16, 16]}>
          <Col xs={24} md={8}>
            <Form.Item
              label="Number of Personal Loan :"
              name="numberOfLoans"
              style={{ marginBottom: 0 }}
              rules={[
                {
                  required: true,
                  message: "Number of Personal Loan is required",
                },
              ]}
            >
              <Select
                options={COUNT_OPTIONS}
                placeholder="Select number"
                style={{ width: "100%" }}
                disabled={!editing}
              />
            </Form.Item>
          </Col>


          <ErrorSummaryAlert
            errorMessages={errorMessages}
            ownerOptions={ownerOptions}
          />

          <Col xs={24}>
            <EditableDynamicTable
              form={form}
              editing={editing}
              columns={columns}
              data={rows}
              tableProps={TABLE_PROPS}
            />
          </Col>

          <Col xs={24}>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 12,
                marginTop: 8,
              }}
            >
              <Space>
                <Button onClick={() => modalData?.closeModal?.()}>
                  Cancel
                </Button>
                {!editing ? (
                  <Button
                    type="primary"
                    htmlType="button"
                    key="edit"
                    onClick={() => setEditing(true)}
                  >
                    Edit <RiEdit2Fill />
                  </Button>
                ) : (
                  <Button
                    type="primary"
                    htmlType="submit"
                    key="save"
                    loading={saving}
                    disabled={saving}
                  >
                    Save
                  </Button>
                )}
              </Space>
            </div>
          </Col>
        </Row>
      </Form>
    </div>
  );
}
