import React, { useEffect, useMemo, useState } from "react";
import { Button, Col, Form, message, Row, Select, Segmented, Space, Typography } from "antd";
import { useAtom } from "jotai";
import { RiEdit2Fill } from "react-icons/ri";
import EditableDynamicTable from "../../../../../../../Common/EditableDynamicTable.jsx";
import { EnhancedDatePicker } from "../../../../../../../Common/DynamicFormField.jsx";
import dayjs from "dayjs";
import { SelectedClient, SelectedReviewAllData } from "../../../../../../../../store/authState.js";
import useApi from "../../../../../../../../hooks/useApi.js";
import { formatAustralianDate, formatNumber, toCommaAndDollar } from "../../../../../../../../hooks/helpers.js";
import { useGetReviewName, useReviewOptions } from "../../../../../../../../hooks/useUserDashboardData.js";

const { Text } = Typography;

const EMPTY_EXPECTED_RETURN = {};

const TABLE_PROPS = {
    showCount: false,
    noPagination: true,
    horizontalScroll: true,
    tableStyle: { borderRadius: 12, overflow: "hidden" },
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
    { label: "Random (occasional)", value: "Random (occasional)" },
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
    const rawValue = String(getChangedValue(value) ?? "").replace(/[^0-9.-]/g, "");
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
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, marginTop: 12 }}>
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
    const expectedRate = expectedReturn?.[RISK_PROFILE_RETURNS_Values_Switch[riskGoal]];
    return expectedRate !== undefined && expectedRate !== null && expectedRate !== ""
        ? formatPercentValue(expectedRate)
        : "";
}

function buildInitialPerson(person = {}, expectedReturn) {
    const riskGoal = person?.riskGoal || "Balanced";

    return {
        preferredName: person?.preferredName || "",
        DOB: person?.DOB ? dayjs(person.DOB) : null,
        accountBasedPensionTotal: formatCurrencyValue(person?.accountBasedPensionTotal),
        nccTopUp: formatCurrencyValue(person?.nccTopUp),
        nccTopUpYear: person?.nccTopUpYear || "Year 1",
        withdrawalAmount: formatCurrencyValue(person?.withdrawalAmount),
        riskGoal,
        investmentReturn: person?.investmentReturn !== undefined &&
            person?.investmentReturn !== null &&
            person?.investmentReturn !== ""
            ? formatPercentValue(person.investmentReturn)
            : getExpectedReturn(expectedReturn, riskGoal),
    };
}

function buildInitialValues(sectionData, expectedReturn) {
    const rawOwner = Array.isArray(sectionData?.owner) && sectionData.owner.length > 0
        ? sectionData.owner
        : ["client", "partner"];

    const agePension = sectionData?.agePensionProjection || {};

    return {
        owner: rawOwner,
        pensionStartDate: sectionData?.pensionStartDate ? dayjs(sectionData.pensionStartDate) : null,
        includeAgePension: sectionData?.includeAgePension ? "Yes" : "No",
        client: buildInitialPerson(sectionData?.client, expectedReturn),
        partner: buildInitialPerson(sectionData?.partner, expectedReturn),
        agePensionProjection: {
            relationshipStatus: agePension?.relationshipStatus || "Auto (from owners)",
            homeOwnership: agePension?.homeOwnership || "Non-Homeowner",
            personalAssets: agePension?.personalAssets || "$0",
            otherFinancialInvestments: (agePension?.otherFinancialInvestments || "$0"),
            thresholdIndexation: agePension?.thresholdIndexation ?? "2.5%",
            annualLivingExpenses: (agePension?.annualLivingExpenses || "$0"),
            expensesIndexation: agePension?.expensesIndexation ?? "2.5%",
            extraWithdrawal: (agePension?.extraWithdrawal || "$0"),
            withdrawalFrequency: agePension?.withdrawalFrequency || "None",
        },
    };
}





export default function RetirementAdequacyForm({ modalData }) {
    const [form] = Form.useForm();
    const ownerOptions = useReviewOptions();
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const { patch } = useApi();
    const getReviewName = useGetReviewName();
    const [selectedClient] = useAtom(SelectedClient);

    const [selectedReviewAllData, setSelectedReviewAllData] = useAtom(SelectedReviewAllData);
    const initialData = selectedReviewAllData?.retirementAdequacyDetails || {};

    const expectedReturn =
        selectedReviewAllData?.reviewRateReference?.expectedReturn || EMPTY_EXPECTED_RETURN;

    const initialValues = useMemo(
        () => buildInitialValues(initialData, expectedReturn),
        [initialData, expectedReturn]
    );

    const selectedOwners = Form.useWatch("owner", form) || initialValues.owner;
    const includeAgePension = Form.useWatch("includeAgePension", form) || initialValues.includeAgePension;
    const agePensionProjection =
        Form.useWatch("agePensionProjection", form) || initialValues.agePensionProjection;
    const personalDetailsOwners = selectedReviewAllData?.personalDetails?.owner;
    const superannuationOwners = selectedReviewAllData?.superannuationDetails?.owner;
    const showPartnerRows =
        selectedReviewAllData?.personalDetails?.owner?.includes("partner") ??
        false;

    const showPartnerTransferButton =
        Array.isArray(personalDetailsOwners) &&
        personalDetailsOwners.includes("partner") &&
        Array.isArray(superannuationOwners) &&
        superannuationOwners.includes("partner") &&
        Array.isArray(selectedOwners) &&
        selectedOwners.includes("partner");

    const RELATIONSHIP_STATUS_OPTIONS = [
        ...showPartnerRows ? [
            { label: "Auto (from owners)", value: "Auto" },
        ] : [],

        { label: "Single", value: "Single" },
        ...showPartnerRows ? [
            { label: "Couple", value: "Couple" },
        ] : [],
    ];

    useEffect(() => {
        form.setFieldsValue(initialValues);
        setEditing(!initialData?._id);
    }, [form, initialValues, initialData?._id]);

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
            title: "Date Of Birth",
            key: "DOB",
            dataIndex: "DOB",
            field: 'dob',
            type: 'date',
            placeholder: 'DD/MM/YYYY or DDMMYYYY',
            renderView: ({ record }) => {
                const rawDob = form.getFieldValue([record.formPath, 'dob']) || (record.ownerRole === 'Client' ? initialData?.client?.DOB : initialData?.partner?.DOB);
                return rawDob ? formatAustralianDate(rawDob) : '--';
            }
        },
        {
            title: "Balance ($)",
            dataIndex: "accountBasedPensionTotal",
            key: "accountBasedPensionTotal",
            field: "accountBasedPensionTotal",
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
            title: <>NCC Top Up ($) <sub>(one-off)</sub></>,
            dataIndex: "nccTopUp",
            key: "nccTopUp",
            field: "nccTopUp",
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
            options: Array.from({ length: 30 }, (_, i) => ({ label: `Year ${i + 1}`, value: `Year ${i + 1}` })),
        },
        {
            title: <>Withdrawal Amount ($) <sub>(one-off)</sub></>,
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
            title: "Risk Goal",
            dataIndex: "riskGoal",
            key: "riskGoal",
            field: "riskGoal",
            type: "select",
            options: RISK_PROFILE_OPTIONS,
            width: 140,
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
            placeholder: "0",
            onChange: (value, record, column, currentForm) => {
                currentForm.setFieldValue(
                    [record.formPath, column.field],
                    formatPercentValue(value, { currency: false }),
                );
            }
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
        },
        {
            title: "Home Ownership",
            dataIndex: "homeOwnership",
            key: "homeOwnership",
            field: "homeOwnership",
            type: "select",
            options: HOME_OWNERSHIP_OPTIONS,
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
            onChange: (value, record, column, currentForm) => {
                currentForm.setFieldValue(
                    [record.formPath, column.field],
                    formatPercentValue(value, { currency: false }),
                );
            }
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
            onChange: (value, record, column, currentForm) => {
                currentForm.setFieldValue(
                    [record.formPath, column.field],
                    formatPercentValue(value, { currency: false }),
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
        },
    ];

    // Rows mapping for Account Details
    const accountRows = useMemo(
        () =>
            (selectedOwners || []).map((ownerKey) => {
                const isClient = ownerKey.toLowerCase() === "client";
                const personData = isClient ? initialData?.client : initialData?.partner;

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
                    DOB:
                        form.getFieldValue([ownerKey, "DOB"]) ??
                        (personData?.DOB ? dayjs(personData.DOB) : null),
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
        [form, initialData, ownerOptions, selectedOwners]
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
        [agePensionProjection]
    );

    const handleFinish = async (values) => {
        try {
            setSaving(true);
            const activeOwners = values?.owner || [];

            const buildPayloadForOwner = (ownerKey) => {
                const ownerInput = values?.[ownerKey] || {};
                const ownerOldInput = initialData?.[ownerKey] || {};
                return {
                    preferredName: ownerInput.preferredName || ownerOldInput.preferredName || "",
                    DOB: ownerInput?.DOB && dayjs(ownerInput.DOB).toISOString() || "",
                    accountBasedPensionTotal: ownerInput.accountBasedPensionTotal || "",
                    nccTopUp: ownerInput.nccTopUp || "",
                    nccTopUpYear: ownerInput.nccTopUpYear || "",
                    withdrawalAmount: ownerInput.withdrawalAmount || "",
                    riskGoal: ownerInput.riskGoal || "",
                    investmentReturn: ownerInput.investmentReturn || "",
                };
            };

            const clientSelected = activeOwners.includes("client");
            const partnerSelected = activeOwners.includes("partner");
            const isAgePensionIncluded = values?.includeAgePension === "Yes";

            const agePensionInput = values?.agePensionProjection || {};
            const agePensionOldInput = initialData?.agePensionProjection || {};

            const payload = {
                ...initialData,
                pensionStartDate: values?.pensionStartDate && dayjs(values.pensionStartDate).toISOString() || "",
                includeAgePension: isAgePensionIncluded,
                owner: activeOwners,
                client: clientSelected ? buildPayloadForOwner("client") : initialData?.client,
                partner: partnerSelected ? buildPayloadForOwner("partner") : initialData?.partner,
                agePensionProjection: {
                    includeAgePension: isAgePensionIncluded,
                    relationshipStatus: agePensionInput.relationshipStatus || "",
                    homeOwnership: agePensionInput.homeOwnership || "",
                    personalAssets: agePensionInput.personalAssets || "",
                    otherFinancialInvestments: agePensionInput.otherFinancialInvestments || "",
                    thresholdIndexation: agePensionInput.thresholdIndexation || "",
                    annualLivingExpenses: agePensionInput.annualLivingExpenses || "",
                    expensesIndexation: agePensionInput.expensesIndexation || "",
                    extraWithdrawal: agePensionInput.extraWithdrawal || "",
                    withdrawalFrequency: agePensionInput.withdrawalFrequency || "",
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
            message.error(error?.response?.data?.message || "Failed to update retirement adequacy details");
        } finally {
            setSaving(false);
        }
    };

    // const extractData = (dataOf) => {
    //     const superannuation =
    //         selectedReviewAllData?.superannuationDetails?.[dataOf] || {};
    //     const projectedBalance = superannuation.projectedBalance;

    //     if (projectedBalance === undefined || projectedBalance === null || projectedBalance === "") {
    //         message.warning(`No projected balance found for ${dataOf}`);
    //         return;
    //     }

    //     form.setFieldValue(
    //         [dataOf, "accountBasedPensionTotal"],
    //         formatCurrencyValue(projectedBalance),
    //     );
    // }



    // Pension start date: 1 May of (birth year + planned retirement age),
    // +1 if born Jul-Dec (turns that age after the 30 June financial year-end)
    const getPensionStartDate = (person) => {
        const age = Number(person?.plannedRetirementAge);
        const dob = person?.DOB ? new Date(person.DOB) : null;

        if (!Number.isFinite(age) || age <= 0 || !dob || Number.isNaN(dob.getTime())) {
            return null;
        }

        const bornAfterJune = dob.getMonth() > 5; // 0 = Jan ... 5 = Jun, 6 = Jul
        const year = dob.getFullYear() + age + (bornAfterJune ? 1 : 0);

        return dayjs(new Date(year, 4, 1)); // month index 4 = May -> 01/05/year
    };

    const extractData = (dataOf) => {
        // 1. Pension start date (single shared field, not per client/partner)
        const person = selectedReviewAllData?.personalDetails?.[dataOf];
        const pensionStartDate = getPensionStartDate(person);

        if (pensionStartDate === null) {
            message.warning(`Date of birth or planned retirement age missing for ${dataOf}`);
        } else {
            form.setFieldValue("pensionStartDate", pensionStartDate);
        }

        // 2. Account based pension total
        const superannuation =
            selectedReviewAllData?.superannuationDetails?.[dataOf] || {};
        const projectedBalance = superannuation.projectedBalance;

        if (projectedBalance === undefined || projectedBalance === null || projectedBalance === "") {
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
                        fontFamily: "Arial, serif",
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
                                        if (Array.isArray(owners) && owners.includes('partner') && !owners.includes('client')) {
                                            return Promise.reject(new Error(`Select ${getReviewName("client")} when ${getReviewName("partner")} is selected`));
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
                    </Col>

                    {/* Section 2: Centrelink / Age Pension Projection */}
                    <Col xs={24} style={{ marginTop: 12 }}>
                        <SectionTitle
                            extra={
                                <Space align="center">
                                    <Text style={{ fontSize: 12, color: "#4b5563" }}>Include Age Pension</Text>
                                    <Form.Item name="includeAgePension" noStyle>
                                        <Segmented
                                            options={["Yes", "No"]}
                                            disabled={!editing}
                                            style={{
                                                backgroundColor: includeAgePension === "Yes" ? "#e6f4ea" : "#f3f4f6",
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

                        <Text type="secondary" style={{ display: "block", fontSize: 11, marginTop: 8 }}>
                            The Age Pension is assessed each year on the <b>closing account-based pension balance</b> (Client + Partner) plus the assets above. Payment rates & thresholds are taken from the <b>2025/26 Rate Reference</b> and indexed annually. Personal assets are assets-test only; other financial investments are also deemed for the income test. Living expenses (indexed) drive the <b>Surplus / (Shortfall)</b> column against total retirement income.
                        </Text>
                    </Col>

                    {/* Action Buttons */}
                    <Col xs={24}>
                        <div
                            style={{
                                display: "flex",
                                justifyContent: "space-between",
                                gap: 12,
                                marginTop: 16,
                            }}
                        >
                            {selectedReviewAllData?.reviewGoalQuestions?.superProjection === "Yes" &&
                                <div style={{
                                    display: "flex",
                                    justifyContent: "flex-start",
                                    gap: 12,
                                    marginTop: 16,
                                }}>
                                    <Button disabled={!editing}
                                        onClick={() => { extractData("client") }}
                                    >
                                        → Transfer Client from Super
                                    </Button>

                                    {showPartnerTransferButton && (
                                        <Button disabled={!editing}
                                            onClick={() => { extractData("partner") }}
                                        > → Transfer Partner from Super</Button>
                                    )}

                                </div>
                            }

                            <div
                                style={{
                                    display: "flex",
                                    justifyContent: "flex-end",
                                    gap: 12,
                                    marginTop: 16,
                                    width: "100%"
                                }}
                            >
                                <Button onClick={() => modalData?.closeModal?.()}>
                                    Close
                                </Button>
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