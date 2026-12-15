import React, { useMemo, useState } from "react";
import { Card, Button, Segmented, Row, Col, Typography, Space } from "antd";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
  ComposedChart,
  Line,
} from "recharts";
import { useAtom } from "jotai";
import DynamicDataTable from "../../../../../../../Common/DynamicDataTable";
import AppModal from "../../../../../../../Common/AppModal";
import useTitleBlock from "../../../../../../../../hooks/useTitleBlock";
import RetirementAdequacyForm from "./RetirementAdequacyForm.jsx";
import { SelectedReviewAllData } from "../../../../../../../../store/authState";
import { useGetReviewName } from "../../../../../../../../hooks/useUserDashboardData";
import AnalysisModal from "../AnalysisModal/AnalysisModal.jsx";
import {
  AGE_PENSION_AGE,
  buildRetirementModel,
  formatCurrency,
  parseNumber,
} from "./retirementAdequacyModel.js";

const { Text, Title } = Typography;

const columns = [
  {
    title: "Financial Year",
    dataIndex: "financialYear",
    key: "financialYear",
    align: "center",
  },
  { title: "Age", dataIndex: "age", key: "age", align: "center" },
  {
    title: "Opening Balance",
    dataIndex: "openingBalance",
    key: "openingBalance",
    align: "right",
    render: formatCurrency,
  },
  {
    title: "Top-Up",
    dataIndex: "topUp",
    key: "topUp",
    align: "right",
    render: formatCurrency,
  },
  {
    title: "One-Off Withdrawal",
    dataIndex: "oneOffWithdrawal",
    key: "oneOffWithdrawal",
    align: "right",
    render: (value) => (
      <span style={{ color: "#dc2626" }}>{formatCurrency(value)}</span>
    ),
  },
  {
    title: "Earnings",
    dataIndex: "earnings",
    key: "earnings",
    align: "right",
    render: (value) => (
      <span style={{ color: "#16a34a", fontWeight: 600 }}>
        {formatCurrency(value)}
      </span>
    ),
  },
  {
    title: "Min %",
    dataIndex: "minimumRate",
    key: "minimumRate",
    align: "right",
    render: (value, record) => {
      if (value === null || value === undefined) return "—";
      const minimumAmount = (Number(record?.openingBalance) || 0) * value;
      return (
        <>
          {formatCurrency(minimumAmount)}{" "}
          <span style={{ color: "#6b7280", fontSize: 10 }}>
            (${(value * 100).toFixed(1)}%)
          </span>
        </>
      );
    },
  },
  {
    title: "Annual Payment",
    dataIndex: "annualPayment",
    key: "annualPayment",
    align: "right",
    render: (value) => (
      <span style={{ color: "#b45309" }}>{formatCurrency(value)}</span>
    ),
  },
  {
    title: "Closing Balance",
    dataIndex: "closingBalance",
    key: "closingBalance",
    align: "right",
    render: (value) => (
      <span style={{ color: "#2563eb", fontWeight: 700 }}>
        {formatCurrency(value)}
      </span>
    ),
  },
];

const cashflowColumns = [
  {
    title: "Year",
    dataIndex: "financialYear",
    key: "financialYear",
    align: "center",
  },
  { title: "Age", dataIndex: "age", key: "age", align: "center" },
  {
    title: "Account Based Pensions",
    width: 100,
    dataIndex: "closingBalance",
    key: "closingBalance",
    align: "center",
    render: (value) => (value > 0 ? formatCurrency(value) : "—"),
  },
  {
    title: "Financial Investment",
    dataIndex: "financialInvestment",
    key: "financialInvestment",
    align: "center",
    render: (value) => (value > 0 ? formatCurrency(value) : "—"),
  },
  {
    title: "Assessable Assets",
    dataIndex: "assessableAssets",
    key: "assessableAssets",
    align: "center",
    render: formatCurrency,
  },
  {
    title: "Deemed Income",
    dataIndex: "deemedIncome",
    key: "deemedIncome",
    align: "center",
    render: formatCurrency,
  },
  {
    title: "Age Pension (p.a.)",
    width: 75,
    dataIndex: "agePension",
    key: "agePension",
    align: "center",
    render: (value) =>
      value === null ? (
        <Text type="secondary">— pre-{AGE_PENSION_AGE}</Text>
      ) : value > 0 ? (
        formatCurrency(value)
      ) : (
        "—"
      ),
  },
  {
    title: "ABP Drawdown",
    width: 70,
    dataIndex: "annualPayment",
    key: "annualPayment",
    align: "center",
    render: formatCurrency,
  },
  {
    title: "Total Income (p.a.)",
    width: 90,
    dataIndex: "totalIncome",
    key: "totalIncome",
    align: "center",
    render: formatCurrency,
  },
  {
    title: "Surplus / (Shortfall)",
    width: 80,
    dataIndex: "surplus",
    key: "surplus",
    align: "center",
    render: (value) =>
      value === null ? (
        "—"
      ) : (
        <span
          style={{ color: value < 0 ? "#dc2626" : "#15803d", fontWeight: 600 }}
        >
          {value < 0
            ? `(${formatCurrency(Math.abs(value))})`
            : formatCurrency(value)}
        </span>
      ),
  },
];

const RetirementAdequacy = () => {
  const [selectedProfile, setSelectedProfile] = useState("client");
  const [viewMode, setViewMode] = useState("Graph");
  const [visibleChartSeries, setVisibleChartSeries] = useState({
    minimumBalance: true,
    calculatedBalance: true,
  });
  const [cashflowChartSeries, setCashflowChartSeries] = useState({
    abpDrawdown: true,
    agePension: true,
    otherInvestments: true,
    livingExpenses: true,
  });
  const [openModal, setOpenModal] = useState(false);
  const [openAnalysisModal, setOpenAnalysisModal] = useState(false);
  const [selectedReviewAllData] = useAtom(SelectedReviewAllData);
  const getReviewName = useGetReviewName();
  const headingStyle = { fontFamily: '"Inter", sans-serif' };
  const renderTitleBlock = useTitleBlock({
    titleStyle: headingStyle,
  });

  const model = useMemo(
    () => buildRetirementModel(selectedReviewAllData || {}),
    [selectedReviewAllData],
  );
  const calculatedData = model[selectedProfile] || model.client;

  const currentMetrics = calculatedData.metrics;
  const currentChartData = calculatedData.rows;
  const graphData = calculatedData.chartData || currentChartData;
  const currentTableData = calculatedData.rows;
  const currentColumns =
    selectedProfile === "cashflow" ? cashflowColumns : columns;
  const hasData = currentChartData.length > 0;

  // Standard Client/Partner status note evaluation
  const standardStatusNote = useMemo(() => {
    if (!currentChartData.length) return "";
    const lastRow = currentChartData.at(-1);
    const exhausted = (lastRow?.closingBalance ?? lastRow?.balance ?? 0) <= 0;
    const age = lastRow?.age ?? "—";
    const closingAmt = formatCurrency(
      lastRow?.closingBalance ?? lastRow?.balance ?? 0,
    );
    return exhausted
      ? `⚠️ Exhausted at age ${age}`
      : `Remaining ${closingAmt} at age ${age}`;
  }, [currentChartData]);

  const analysisContent = useMemo(() => {
    const section = selectedReviewAllData?.retirementAdequacyDetails || {};
    const owners =
      section.owner || selectedReviewAllData?.personalDetails?.owner || [];
    const hasPartner = owners.includes("partner") || Boolean(section.partner);

    const clientData = { ...section.client };
    const partnerData = { ...section.partner };
    const clientProjection = model.client;
    const partnerProjection = hasPartner ? model.partner : null;

    const getPreferredName = (profileKey) => {
      const person = section[profileKey] || {};
      const name = String(
        person.preferredName || getReviewName(profileKey) || "",
      ).trim();
      return name && !["client", "partner"].includes(name.toLowerCase())
        ? name.split(/\s+/)[0]
        : profileKey === "partner"
          ? "Partner"
          : "Client";
    };

    const clientName = getPreferredName("client");
    const partnerName = getPreferredName("partner");

    const clientYears = clientProjection.rows.length;
    const clientStartBal = parseNumber(clientData.accountBasedPensionTotal);
    const clientFirstDrawdown = parseNumber(
      clientProjection.rows[0]?.annualPayment,
    );

    const partnerYears = partnerProjection ? partnerProjection.rows.length : 0;
    const partnerStartBal = parseNumber(partnerData.accountBasedPensionTotal);
    const partnerFirstDrawdown = partnerProjection
      ? parseNumber(partnerProjection.rows[0]?.annualPayment)
      : 0;

    // qwds: $5,000 at 6.5% · annual pension $146,508 · lasts about 1 years
    // aysha: $40,000 at 6% · annual pension $1,600 · lasts over 50+ years (sustainable)

    const analysis = [
      `<strong>${clientName}</strong>: <strong>${formatCurrency(clientStartBal)}</strong> at  ${clientData.investmentReturn}· annual pension <strong>${formatCurrency(clientFirstDrawdown)}</strong> · last  ${clientYears > 50 ? `over <strong>50+ yrs` : `about <strong>${clientYears} yrs`}</strong>`,
    ];
    const speech = [
      `${clientName}, your account-based pension starts at ${formatCurrency(clientStartBal)} with a first-year payment of ${formatCurrency(clientFirstDrawdown)}, projected to last ${clientYears} years.`,
    ];

    if (hasPartner) {
      analysis.push(
        `<strong>${partnerName}</strong>: <strong>${formatCurrency(partnerStartBal)}</strong> at  ${partnerData.investmentReturn}· annual pension <strong>${formatCurrency(partnerFirstDrawdown)}</strong> · last  ${partnerYears > 50 ? `over <strong>50+ yrs` : `about <strong>${partnerYears} yrs`}</strong>`,
      );
      speech.push(
        `${partnerName}, your account-based pension starts at ${formatCurrency(partnerStartBal)} with a first-year payment of ${formatCurrency(partnerFirstDrawdown)}, projected to last ${partnerYears} years.`,
      );
    }

    const metrics = [
      { label: `${clientName}'s ABP`, value: formatCurrency(clientStartBal) },
      {
        label: `${clientName}s pension`,
        value: formatCurrency(clientFirstDrawdown) + `/yr`,
      },
      { label: `${clientName} lasts`, value: `${clientYears} yrs` },
      ...(hasPartner
        ? [
            {
              label: `${partnerName}'s ABP`,
              value: formatCurrency(partnerStartBal),
            },
            {
              label: `${partnerName}s pension`,
              value: formatCurrency(partnerFirstDrawdown) + `/yr`,
            },
            { label: `${partnerName} lasts`, value: `${partnerYears} yrs` },
          ]
        : []),
    ];

    return {
      subtitle: `🏦 Account based pension for ${clientName} ${hasPartner ? `and ${partnerName}` : ""}`,
      metrics,
      analysis,
      readAloud: speech.join(" "),
    };
  }, [model, selectedReviewAllData, getReviewName]);

  return (
    <div
      style={{
        maxWidth: 1200,
        margin: "0 auto",
        padding: "20px",
        fontFamily: '"Inter", sans-serif',
      }}
    >
      {/* Top Toolbar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
          marginBottom: 20,
        }}
      >
        {/* Profile Selector */}
        <Segmented
          value={selectedProfile}
          onChange={(val) => setSelectedProfile(val)}
          options={[
            { label: getReviewName("client"), value: "client", icon: "👤" },
            ...(selectedReviewAllData?.personalDetails?.owner?.includes(
              "partner",
            )
              ? [
                  {
                    label: getReviewName("partner"),
                    value: "partner",
                    icon: "👥",
                  },
                ]
              : []),
            { label: "Cashflow", value: "cashflow", icon: "🏛️" },
          ]}
          style={{ padding: 3, backgroundColor: "#f3f4f6", borderRadius: 8 }}
        />

        <Space size={12}>
          <Segmented
            value={viewMode}
            onChange={setViewMode}
            options={[
              { label: "Graph", value: "Graph", icon: "📈" },
              { label: "Table", value: "Table", icon: "📋" },
            ]}
            style={{ backgroundColor: "#f0f0f0", borderRadius: 8 }}
          />

          <Button
            style={{
              backgroundColor: "#8b5cf6",
              borderColor: "#8b5cf6",
              color: "#fff",
              borderRadius: 8,
              fontWeight: 600,
            }}
            icon={"🧠"}
            onClick={() => setOpenAnalysisModal(true)}
          >
            Analyse
          </Button>

          <Button
            type="primary"
            icon={"✏️"}
            style={{
              backgroundColor: "#22c55e",
              borderColor: "#22c55e",
              borderRadius: 8,
              fontWeight: 600,
            }}
            onClick={() => setOpenModal(true)}
          >
            Edit Inputs
          </Button>
        </Space>
      </div>

      {/* KPI Cards Grid */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24, display: "flex" }}>
        {selectedProfile === "cashflow" ? (
          <>
            <Col
              xs={24}
              sm={12}
              md={6}
              style={{ flex: 1, display: "flex", flexDirection: "column" }}
            >
              <Card
                bodyStyle={{
                  padding: "16px",
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
                style={{
                  borderRadius: 12,
                  borderColor: "#e8e8e8",
                  height: "100%",
                }}
              >
                <div>
                  <Text type="secondary" style={{ fontSize: 13 }}>
                    First-Year Pension
                  </Text>
                  <Title
                    level={3}
                    style={{
                      margin: "4px 0",
                      fontWeight: 600,
                      color: "#1f2937",
                    }}
                  >
                    {currentMetrics.firstYearPension}
                  </Title>
                </div>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {currentMetrics.firstYearPensionSubtext}
                </Text>
              </Card>
            </Col>

            <Col
              xs={24}
              sm={12}
              md={6}
              style={{ flex: 1, display: "flex", flexDirection: "column" }}
            >
              <Card
                bodyStyle={{
                  padding: "16px",
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
                style={{
                  borderRadius: 12,
                  borderColor: "#e8e8e8",
                  height: "100%",
                }}
              >
                <div>
                  <Text type="secondary" style={{ fontSize: 13 }}>
                    Total Pension
                  </Text>
                  <Title
                    level={3}
                    style={{
                      margin: "4px 0",
                      fontWeight: 600,
                      color: "#1f2937",
                    }}
                  >
                    {currentMetrics.totalPension}
                  </Title>
                </div>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {currentMetrics.totalPensionSubtext}
                </Text>
              </Card>
            </Col>

            <Col
              xs={24}
              sm={12}
              md={6}
              style={{ flex: 1, display: "flex", flexDirection: "column" }}
            >
              <Card
                bodyStyle={{
                  padding: "16px",
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
                style={{
                  borderRadius: 12,
                  borderColor: "#bfdbfe",
                  backgroundColor: "#eff6ff",
                  height: "100%",
                }}
              >
                <div>
                  <Text style={{ fontSize: 13, color: "#2563eb" }}>
                    Expenses Met
                  </Text>
                  <Title
                    level={3}
                    style={{
                      margin: "4px 0",
                      fontWeight: 600,
                      color: "#2563eb",
                    }}
                  >
                    {currentMetrics.expensesMet}
                  </Title>
                </div>
                <Text style={{ fontSize: 11, color: "#3b82f6" }}>
                  {currentMetrics.expensesMetSubtext}
                </Text>
              </Card>
            </Col>

            <Col
              xs={24}
              sm={12}
              md={6}
              style={{ flex: 1, display: "flex", flexDirection: "column" }}
            >
              <Card
                bodyStyle={{
                  padding: "16px",
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
                style={{
                  borderRadius: 12,
                  borderColor: "#e8e8e8",
                  height: "100%",
                }}
              >
                <div>
                  <Text type="secondary" style={{ fontSize: 13 }}>
                    First-Year Position
                  </Text>
                  <Title
                    level={3}
                    style={{
                      margin: "4px 0",
                      fontWeight: 600,
                      color: "#1f2937",
                    }}
                  >
                    {currentMetrics.firstYearPosition}
                  </Title>
                </div>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {currentMetrics.positionSubtext}
                </Text>
              </Card>
            </Col>
          </>
        ) : (
          <>
            <Col
              xs={24}
              sm={12}
              md={6}
              style={{ flex: 1, display: "flex", flexDirection: "column" }}
            >
              <Card
                bodyStyle={{
                  padding: "16px",
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
                style={{
                  borderRadius: 12,
                  borderColor: "#e8e8e8",
                  height: "100%",
                }}
              >
                <div>
                  <Text type="secondary" style={{ fontSize: 13 }}>
                    Starting Balance
                  </Text>
                  <Title
                    level={3}
                    style={{
                      margin: "4px 0",
                      fontWeight: 600,
                      color: "#1f2937",
                    }}
                  >
                    {currentMetrics.startingBalance}
                  </Title>
                </div>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {currentMetrics.startingSubtext}
                </Text>
              </Card>
            </Col>

            <Col
              xs={24}
              sm={12}
              md={6}
              style={{ flex: 1, display: "flex", flexDirection: "column" }}
            >
              <Card
                bodyStyle={{
                  padding: "16px",
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
                style={{
                  borderRadius: 12,
                  borderColor: "#e8e8e8",
                  height: "100%",
                }}
              >
                <div>
                  <Text type="secondary" style={{ fontSize: 13 }}>
                    Annual Drawdown
                  </Text>
                  <Title
                    level={3}
                    style={{
                      margin: "4px 0",
                      fontWeight: 600,
                      color: "#1f2937",
                    }}
                  >
                    {currentMetrics.annualDrawdown}
                  </Title>
                </div>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {currentMetrics.drawdownSubtext}
                </Text>
              </Card>
            </Col>

            <Col
              xs={24}
              sm={12}
              md={6}
              style={{ flex: 1, display: "flex", flexDirection: "column" }}
            >
              <Card
                bodyStyle={{
                  padding: "16px",
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
                style={{
                  borderRadius: 12,
                  borderColor: "#e8e8e8",
                  height: "100%",
                }}
              >
                <div>
                  <Text type="secondary" style={{ fontSize: 13 }}>
                    Years Sustained
                  </Text>
                  <Title
                    level={3}
                    style={{
                      margin: "4px 0",
                      fontWeight: 600,
                      color: "#1f2937",
                    }}
                  >
                    {currentMetrics.yearsSustained}
                  </Title>
                </div>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {currentMetrics.sustainedSubtext}
                </Text>
              </Card>
            </Col>

            <Col
              xs={24}
              sm={12}
              md={6}
              style={{ flex: 1, display: "flex", flexDirection: "column" }}
            >
              <Card
                bodyStyle={{
                  padding: "16px",
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
                style={{
                  borderRadius: 12,
                  borderColor: "#bbf7d0",
                  backgroundColor: "#f0fdf4",
                  height: "100%",
                }}
              >
                <div>
                  <Text style={{ fontSize: 13, color: "#16a34a" }}>
                    Total Drawn
                  </Text>
                  <Title
                    level={3}
                    style={{
                      margin: "4px 0",
                      fontWeight: 600,
                      color: "#16a34a",
                    }}
                  >
                    {currentMetrics.totalDrawn}
                  </Title>
                </div>
                <Text
                  style={{ fontSize: 11, color: "#15803d", fontWeight: 600 }}
                >
                  {currentMetrics.drawnSubtext}
                </Text>
              </Card>
            </Col>
          </>
        )}
      </Row>

      {/* Graph vs Table Main Container */}
      <Card
        bodyStyle={{ padding: "24px" }}
        style={{ borderRadius: 16, borderColor: "#e8e8e8", minHeight: 380 }}
      >
        {viewMode === "Graph" ? (
          <>
            <Title
              level={4}
              style={{
                textAlign: "center",
                marginBottom: 24,
                fontWeight: 700,
                color: "#0f172a",
              }}
            >
              Pension Balance Projection
            </Title>

            {hasData ? (
              <div>
                <div style={{ width: "100%", height: 300 }}>
                  <ResponsiveContainer>
                    {selectedProfile === "cashflow" ? (
                      <ComposedChart
                        data={graphData}
                        margin={{ top: 10, right: 30, left: 10, bottom: 20 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="#f1f5f9"
                        />
                        <XAxis
                          dataKey="yearLabel"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#64748b", fontSize: 11 }}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#64748b", fontSize: 11 }}
                          tickFormatter={(val) => formatCurrency(val)}
                        />
                        <Tooltip
                          formatter={(val, name) => [formatCurrency(val), name]}
                        />
                        <Bar
                          dataKey="annualPayment"
                          name="ABP Drawdown"
                          fill="#2563eb"
                          stackId="a"
                          hide={!cashflowChartSeries.abpDrawdown}
                          radius={[0, 0, 0, 0]}
                          maxBarSize={24}
                        />
                        <Bar
                          dataKey="agePension"
                          name="Age Pension"
                          fill="#22c55e"
                          stackId="a"
                          hide={!cashflowChartSeries.agePension}
                          radius={[3, 3, 0, 0]}
                          maxBarSize={24}
                        />
                        <Bar
                          dataKey="otherInvestments"
                          name="Other Investments"
                          fill="#7B3AEC"
                          stackId="a"
                          hide={!cashflowChartSeries.otherInvestments}
                          radius={[3, 3, 0, 0]}
                          maxBarSize={24}
                        />
                        <Line
                          type="monotone"
                          dataKey="livingExpenses"
                          name="Living Expenses"
                          stroke="#dc2626"
                          strokeDasharray="4 4"
                          strokeWidth={2}
                          hide={!cashflowChartSeries.livingExpenses}
                          dot={false}
                        />
                      </ComposedChart>
                    ) : (
                      <BarChart
                        data={graphData}
                        margin={{ top: 10, right: 30, left: 0, bottom: 20 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="#f1f5f9"
                        />
                        <XAxis
                          dataKey="year"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#64748b", fontSize: 11 }}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#64748b", fontSize: 11 }}
                          tickFormatter={(val) => formatCurrency(val)}
                        />
                        <Tooltip
                          formatter={(val, name) => [formatCurrency(val), name]}
                        />
                        {calculatedData.chartMode === "expenses" ? (
                          <>
                            <Bar
                              dataKey="minimumBalance"
                              name="Minimum"
                              fill="#22c55e"
                              hide={!visibleChartSeries.minimumBalance}
                              radius={[3, 3, 0, 0]}
                              maxBarSize={24}
                            />
                            <Bar
                              dataKey="calculatedBalance"
                              name="Calculated Drawdown"
                              fill="#2b3a5e"
                              hide={!visibleChartSeries.calculatedBalance}
                              radius={[3, 3, 0, 0]}
                              maxBarSize={24}
                            />
                          </>
                        ) : (
                          <>
                            {calculatedData.hasAdjustments && <Legend />}
                            {calculatedData.hasAdjustments && (
                              <Bar
                                dataKey="currentBalance"
                                name="Current Balance"
                                fill="#2b3a5e"
                                radius={[3, 3, 0, 0]}
                                maxBarSize={24}
                              />
                            )}
                            <Bar
                              dataKey="balance"
                              name={
                                calculatedData.hasAdjustments
                                  ? "Adjusted Balance"
                                  : "Pension Balance"
                              }
                              fill="#22c55e"
                              radius={[3, 3, 0, 0]}
                              maxBarSize={24}
                            />
                          </>
                        )}
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                </div>

                {/* Clickable Legend Toggle Buttons for Cashflow */}
                {selectedProfile === "cashflow" && (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 8,
                      marginTop: 12,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "center",
                        flexWrap: "wrap",
                        gap: 10,
                      }}
                    >
                      <Button
                        size="small"
                        aria-pressed={cashflowChartSeries.abpDrawdown}
                        onClick={() =>
                          setCashflowChartSeries((current) => ({
                            ...current,
                            abpDrawdown: !current.abpDrawdown,
                          }))
                        }
                        style={{
                          height: 34,
                          padding: "0 14px",
                          borderRadius: 999,
                          borderColor: cashflowChartSeries.abpDrawdown
                            ? "#2563eb"
                            : "#cbd5e1",
                          backgroundColor: cashflowChartSeries.abpDrawdown
                            ? "#eff6ff"
                            : "#fff",
                          color: cashflowChartSeries.abpDrawdown
                            ? "#1d4ed8"
                            : "#aeb6c4",
                          fontWeight: 600,
                        }}
                      >
                        <span
                          style={{
                            display: "inline-block",
                            width: 10,
                            height: 10,
                            marginRight: 7,
                            borderRadius: 3,
                            backgroundColor: cashflowChartSeries.abpDrawdown
                              ? "#2563eb"
                              : "#cbd5e1",
                          }}
                        />
                        ABP Drawdown
                      </Button>
                      <Button
                        size="small"
                        aria-pressed={cashflowChartSeries.agePension}
                        onClick={() =>
                          setCashflowChartSeries((current) => ({
                            ...current,
                            agePension: !current.agePension,
                          }))
                        }
                        style={{
                          height: 34,
                          padding: "0 14px",
                          borderRadius: 999,
                          borderColor: cashflowChartSeries.agePension
                            ? "#22c55e"
                            : "#cbd5e1",
                          backgroundColor: cashflowChartSeries.agePension
                            ? "#f0fdf4"
                            : "#fff",
                          color: cashflowChartSeries.agePension
                            ? "#15803d"
                            : "#aeb6c4",
                          fontWeight: 600,
                        }}
                      >
                        <span
                          style={{
                            display: "inline-block",
                            width: 10,
                            height: 10,
                            marginRight: 7,
                            borderRadius: 3,
                            backgroundColor: cashflowChartSeries.agePension
                              ? "#22c55e"
                              : "#cbd5e1",
                          }}
                        />
                        Age Pension
                      </Button>
                      <Button
                        size="small"
                        aria-pressed={cashflowChartSeries.otherInvestments}
                        onClick={() =>
                          setCashflowChartSeries((current) => ({
                            ...current,
                            otherInvestments: !current.otherInvestments,
                          }))
                        }
                        style={{
                          height: 34,
                          padding: "0 14px",
                          borderRadius: 999,
                          borderColor: cashflowChartSeries.otherInvestments
                            ? "#7B3AEC"
                            : "#cbd5e1",
                          backgroundColor: cashflowChartSeries.otherInvestments
                            ? "#f5f3ff"
                            : "#fff",
                          color: cashflowChartSeries.otherInvestments
                            ? "#6d28d9"
                            : "#aeb6c4",
                          fontWeight: 600,
                        }}
                      >
                        <span
                          style={{
                            display: "inline-block",
                            width: 10,
                            height: 10,
                            marginRight: 7,
                            borderRadius: 3,
                            backgroundColor:
                              cashflowChartSeries.otherInvestments
                                ? "#7B3AEC"
                                : "#cbd5e1",
                          }}
                        />
                        Other Investments
                      </Button>
                      <Button
                        size="small"
                        aria-pressed={cashflowChartSeries.livingExpenses}
                        onClick={() =>
                          setCashflowChartSeries((current) => ({
                            ...current,
                            livingExpenses: !current.livingExpenses,
                          }))
                        }
                        style={{
                          height: 34,
                          padding: "0 14px",
                          borderRadius: 999,
                          borderColor: cashflowChartSeries.livingExpenses
                            ? "#dc2626"
                            : "#cbd5e1",
                          backgroundColor: cashflowChartSeries.livingExpenses
                            ? "#fef2f2"
                            : "#fff",
                          color: cashflowChartSeries.livingExpenses
                            ? "#b91c1c"
                            : "#aeb6c4",
                          fontWeight: 600,
                        }}
                      >
                        <span
                          style={{
                            display: "inline-block",
                            width: 10,
                            height: 10,
                            marginRight: 7,
                            borderRadius: 3,
                            backgroundColor: cashflowChartSeries.livingExpenses
                              ? "#dc2626"
                              : "#cbd5e1",
                          }}
                        />
                        Living Expenses
                      </Button>
                    </div>
                    <Text
                      type="secondary"
                      style={{
                        color: "#94a3b8",
                        fontSize: 11,
                        textAlign: "center",
                      }}
                    >
                      Click legend items to toggle series visibility
                    </Text>
                  </div>
                )}

                {/* Standard Client/Partner Status Note & Toggle Buttons */}
                {calculatedData.chartMode === "expenses" &&
                  selectedProfile !== "cashflow" && (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 8,
                        marginTop: 4,
                      }}
                    >
                      {standardStatusNote && (
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            color: standardStatusNote.includes("⚠️")
                              ? "#dc2626"
                              : "#15803d",
                            marginBottom: 2,
                          }}
                        >
                          {standardStatusNote}
                        </Text>
                      )}
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "center",
                          flexWrap: "wrap",
                          gap: 10,
                        }}
                      >
                        <Button
                          size="small"
                          aria-pressed={visibleChartSeries.minimumBalance}
                          onClick={() =>
                            setVisibleChartSeries((current) => ({
                              ...current,
                              minimumBalance: !current.minimumBalance,
                            }))
                          }
                          style={{
                            height: 34,
                            padding: "0 14px",
                            borderRadius: 999,
                            borderColor: visibleChartSeries.minimumBalance
                              ? "#22c55e"
                              : "#cbd5e1",
                            backgroundColor: visibleChartSeries.minimumBalance
                              ? "#f0fdf4"
                              : "#fff",
                            color: visibleChartSeries.minimumBalance
                              ? "#15803d"
                              : "#aeb6c4",
                            fontWeight: 600,
                          }}
                        >
                          <span
                            style={{
                              display: "inline-block",
                              width: 10,
                              height: 10,
                              marginRight: 7,
                              borderRadius: 3,
                              backgroundColor: visibleChartSeries.minimumBalance
                                ? "#22c55e"
                                : "#cbd5e1",
                            }}
                          />
                          Minimum
                        </Button>
                        <Button
                          size="small"
                          aria-pressed={visibleChartSeries.calculatedBalance}
                          onClick={() =>
                            setVisibleChartSeries((current) => ({
                              ...current,
                              calculatedBalance: !current.calculatedBalance,
                            }))
                          }
                          style={{
                            height: 34,
                            padding: "0 14px",
                            borderRadius: 999,
                            borderColor: visibleChartSeries.calculatedBalance
                              ? "#cbd5e1"
                              : "#e2e8f0",
                            backgroundColor:
                              visibleChartSeries.calculatedBalance
                                ? "#f8fafc"
                                : "#fff",
                            color: visibleChartSeries.calculatedBalance
                              ? "#aeb6c4"
                              : "#cbd5e1",
                            fontWeight: 600,
                          }}
                        >
                          <span
                            style={{
                              display: "inline-block",
                              width: 10,
                              height: 10,
                              marginRight: 7,
                              borderRadius: 3,
                              backgroundColor:
                                visibleChartSeries.calculatedBalance
                                  ? "#bfc5d2"
                                  : "#e2e8f0",
                            }}
                          />
                          Calculated Drawdown
                        </Button>
                      </div>
                      <Text
                        type="secondary"
                        style={{
                          color: "#94a3b8",
                          fontSize: 11,
                          textAlign: "center",
                        }}
                      >
                        Comparing minimum vs nominated drawdown balance
                      </Text>
                    </div>
                  )}
              </div>
            ) : (
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  height: 260,
                }}
              >
                <Text
                  style={{ color: "#94a3b8", fontSize: 15, fontWeight: 600 }}
                >
                  Enter pension details to see projection
                </Text>
              </div>
            )}
          </>
        ) : (
          <>
            <Title
              level={5}
              style={{
                color: "#22c55e",
                letterSpacing: "0.5px",
                marginBottom: 16,
                textTransform: "uppercase",
              }}
            >
              {selectedProfile === "cashflow"
                ? "CASHFLOW PROJECTION BREAKDOWN"
                : "PENSION PROJECTION BREAKDOWN"}
            </Title>

            <DynamicDataTable
              columns={currentColumns}
              data={currentTableData}
              headerFontSize={12}
              bodyFontSize={12}
              showCount={false}
              size="small"
              tableProps={{
                scroll: { x: "max-content" },
                locale: {
                  emptyText:
                    "Enter pension balance and date of birth to see projection",
                },
              }}
              tableStyle={{ borderRadius: 12 }}
            />
          </>
        )}

        {/* Cashflow Footer Note */}
        {selectedProfile === "cashflow" && (
          <div
            style={{
              marginTop: 24,
              paddingTop: 16,
              borderTop: "1px solid #f1f5f9",
            }}
          >
            <Text
              type="secondary"
              style={{
                fontSize: 11,
                color: "#94a3b8",
                lineHeight: "1.5",
                display: "block",
              }}
            >
              Assessed as a{" "}
              <strong>{currentMetrics.isCouple ? "couple" : "single"}</strong>,{" "}
              <strong>
                {currentMetrics.homeowner ? "homeowner" : "non-homeowner"}
              </strong>
              . Payment rates and means-test thresholds come from this review's
              Rate Reference, indexed{" "}
              {currentMetrics.thresholdIndexation || 2.5}% p.a. Assessable
              assets = closing ABP + personal assets (
              {formatCurrency(currentMetrics.personalAssets)}) + other financial
              investments (
              {formatCurrency(currentMetrics.otherFinancialInvestments)}). Other
              financial investments grow at the upper deeming rate and, once the
              ABP is exhausted, are drawn down to help meet the shortfall
              (counted in total income). The income test deems the ABP and other
              financial investments only. Indicative estimate — not a Centrelink
              determination. ABP payments start at the minimum, then top up in
              proportion to each balance to meet living expenses of{" "}
              {formatCurrency(currentMetrics.expenses)} p.a. in today's dollars,
              indexed {currentMetrics.expensesIndexation || 2.5}%. Each person's
              extra withdrawal is then taken from that person's own ABP, on that
              person's frequency. Age Pension is reassessed on the closing
              balances.
            </Text>
          </div>
        )}
      </Card>

      {/* Inputs Modal */}
      <AppModal
        open={openModal}
        onClose={() => setOpenModal(false)}
        width={"70vw"}
        title={renderTitleBlock({
          title: "Retirement & Pension Inputs",
          icon: "💸",
        })}
      >
        <RetirementAdequacyForm
          modalData={{
            closeModal: () => {
              setOpenModal(false);
            },
          }}
        />
      </AppModal>
      <AnalysisModal
        content={analysisContent}
        subtitle={analysisContent.subtitle}
        openAnalysisModal={openAnalysisModal}
        onClose={() => {
          setOpenAnalysisModal(false);
        }}
      />
    </div>
  );
};

export default RetirementAdequacy;
