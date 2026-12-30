import { useMemo, useState } from "react";
import { Button, Input, Select, Space, Tag, Typography } from "antd";
import DynamicDataTable from "../../../Common/DynamicDataTable";
import AppModal from "../../../Common/AppModal";
import { IoReloadCircleOutline } from "react-icons/io5";
import { TfiReload } from "react-icons/tfi";

const { Title, Text } = Typography;

const clientId = "66f000000000000000000101";
const adminUserId = "66f000000000000000000301";
const reviewerUserId = "66f000000000000000000302";
const record1Id = "66f000000000000000000401";
const record2Id = "66f000000000000000000402";
const record3Id = "66f000000000000000000403";
const updateLogId = "66f000000000000000000202";

const sampleAuditLogs = [
  {
    _id: "66f000000000000000000201",
    clientFK: clientId,
    userFK: adminUserId,
    userName: "Ayesha Khan",
    userRole: "ADMIN",
    module: "BasicQuestionsDetails",
    action: "CREATE",
    recordFK: record1Id,
    beforeDocument: null,
    afterDocument: {
      _id: record1Id,
      clientFK: clientId,
      questionText: "Do you have any prior experience?",
      isRequired: true,
      order: 1,
    },
    changes: [],
    rollbackOf: null,
    requestId: "req_9a8b7c6d01",
    createdAt: "2026-12-20T09:15:00.000Z",
  },
  {
    _id: updateLogId,
    clientFK: clientId,
    userFK: reviewerUserId,
    userName: "Bilal Ahmed",
    userRole: ["EDITOR", "COMPLIANCE"],
    module: "BasicQuestionsDetails",
    action: "UPDATE",
    recordFK: record1Id,
    beforeDocument: {
      _id: record1Id,
      clientFK: clientId,
      questionText: "Do you have any prior experience?",
      isRequired: true,
      order: 1,
    },
    afterDocument: {
      _id: record1Id,
      clientFK: clientId,
      questionText: "Do you have any prior industry experience?",
      isRequired: false,
      order: 2,
    },
    changes: [
      {
        field: "questionText",
        oldValue: "Do you have any prior experience?",
        newValue: "Do you have any prior industry experience?",
      },
      {
        field: "isRequired",
        oldValue: true,
        newValue: false,
      },
      {
        field: "order",
        oldValue: 1,
        newValue: 2,
      },
    ],
    rollbackOf: null,
    requestId: "req_9a8b7c6d02",
    createdAt: "2026-12-21T11:30:00.000Z",
  },
  {
    _id: "66f000000000000000000203",
    clientFK: clientId,
    userFK: adminUserId,
    userName: "Ayesha Khan",
    userRole: "ADMIN",
    module: "BasicQuestionsDetails",
    action: "ROLLBACK",
    recordFK: record1Id,
    beforeDocument: {
      _id: record1Id,
      clientFK: clientId,
      questionText: "Do you have any prior industry experience?",
      isRequired: false,
      order: 2,
    },
    afterDocument: {
      _id: record1Id,
      clientFK: clientId,
      questionText: "Do you have any prior experience?",
      isRequired: true,
      order: 1,
    },
    changes: [
      {
        field: "questionText",
        oldValue: "Do you have any prior industry experience?",
        newValue: "Do you have any prior experience?",
      },
      {
        field: "isRequired",
        oldValue: false,
        newValue: true,
      },
      {
        field: "order",
        oldValue: 2,
        newValue: 1,
      },
    ],
    rollbackOf: updateLogId,
    requestId: "req_9a8b7c6d03",
    createdAt: "2026-12-21T12:05:00.000Z",
  },
  {
    _id: "66f000000000000000000204",
    clientFK: clientId,
    userFK: adminUserId,
    userName: "Ayesha Khan",
    userRole: "ADMIN",
    module: "BasicQuestionsDetails",
    action: "DELETE",
    recordFK: record2Id,
    beforeDocument: {
      _id: record2Id,
      clientFK: clientId,
      questionText: "Legacy draft question",
      isRequired: false,
      order: 99,
    },
    afterDocument: null,
    changes: [],
    rollbackOf: null,
    requestId: "req_9a8b7c6d04",
    createdAt: "2026-12-22T14:45:00.000Z",
  },
  {
    _id: "66f000000000000000000205",
    clientFK: null,
    userFK: null,
    userName: "System",
    userRole: null,
    module: "BasicQuestionsDetails",
    action: "UPDATE",
    recordFK: record3Id,
    beforeDocument: {
      _id: record3Id,
      status: "DRAFT",
      archived: false,
    },
    afterDocument: {
      _id: record3Id,
      status: "ARCHIVED",
      archived: true,
    },
    changes: [
      {
        field: "status",
        oldValue: "DRAFT",
        newValue: "ARCHIVED",
      },
      {
        field: "archived",
        oldValue: false,
        newValue: true,
      },
    ],
    rollbackOf: null,
    requestId: "cron_retention_job_88",
    createdAt: "2026-12-29T00:00:00.000Z",
  },
];

const ACTION_COLORS = {
  CREATE: "green",
  UPDATE: "blue",
  ROLLBACK: "orange",
  DELETE: "red",
};

function formatWhen(value) {
  if (!value) return "—";
  return <> {new Date(value).toLocaleString("en-AU", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })} <br />

    <Text type="secondary" style={{ fontSize: 12 }}>
      {new Date(value).toLocaleString("en-AU", {
        hour: "2-digit",
        minute: "2-digit",
      })}
    </Text>
  </>;
}

function formatRole(role) {
  if (Array.isArray(role)) return role.join(", ");
  return role || "—";
}

function formatValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function documentFields(document) {
  if (!document || typeof document !== "object") return [];
  return Object.entries(document)
    .filter(([field]) => field !== "_id" && field !== "clientFK")
    .map(([field, value]) => ({ field, value }));
}

function isInPeriod(createdAt, period) {
  if (period === "all") return true;
  const time = new Date(createdAt).getTime();
  if (!Number.isFinite(time)) return false;

  const now = new Date();
  if (period === "hour") return time >= now.getTime() - 60 * 60 * 1000;

  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === "today") return time >= start.getTime();

  if (period === "week") {
    const day = start.getDay();
    const daysFromMonday = day === 0 ? 6 : day - 1;
    start.setDate(start.getDate() - daysFromMonday);
    return time >= start.getTime();
  }

  if (period === "month") {
    return time >= new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  }

  if (period === "year") {
    return time >= new Date(now.getFullYear(), 0, 1).getTime();
  }

  return true;
}

function changeSummary(log) {
  if (log.action === "CREATE") {
    const label = log.afterDocument?.questionText || log.afterDocument?.status;
    return label ? `Created: ${label}` : "Record created";
  }
  if (log.action === "DELETE") {
    const label =
      log.beforeDocument?.questionText || log.beforeDocument?.status;
    return label ? `Deleted: ${label}` : "Record deleted";
  }
  const fields = (log.changes || []).map((change) => change.field);
  if (!fields.length) return "No field changes recorded";
  const prefix = log.action === "ROLLBACK" ? "Rolled back" : "Updated";
  return `${prefix}: ${fields.join(", ")}`;
}

function DetailBlock({ title, children }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <Text
        style={{
          display: "block",
          fontSize: 12,
          fontWeight: 600,
          color: "#6b7280",
          marginBottom: 6,
        }}
      >
        {title}
      </Text>
      {children}
    </div>
  );
}

export default function LogsAndReports() {
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("all");
  const [periodFilter, setPeriodFilter] = useState("all");
  const [logs, setLogs] = useState(sampleAuditLogs);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedLog, setSelectedLog] = useState(null);

  const handleRefresh = () => {
    setRefreshing(true);
    setLogs([...sampleAuditLogs]);
    setSelectedLog(null);
    window.setTimeout(() => setRefreshing(false), 300);
  };

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return logs
      .filter((log) => actionFilter === "all" || log.action === actionFilter)
      .filter((log) => isInPeriod(log.createdAt, periodFilter))
      .filter((log) => {
        if (!query) return true;
        const haystack = [
          log.userName,
          formatRole(log.userRole),
          log.module,
          log.action,
          log.requestId,
          changeSummary(log),
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(query);
      })
      .map((log, index) => ({
        ...log,
        key: log._id,
        no: index + 1,
      }));
  }, [logs, search, actionFilter, periodFilter]);

  const columns = [
    {
      title: "No",
      dataIndex: "no",
      key: "no",
      width: 56,
      onCell: () => ({
        style: {
          textAlign: "center",
          fontSize: 12,
          color: "#9ca3af",
          fontWeight: 700,
        },
      }),
    },
    {
      title: "When",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 100,
      render: (value) => formatWhen(value),
    },
    {
      title: "User",
      key: "user",
      width: 150,
      render: (_, row) => (
        <div>
          <div style={{ fontWeight: 600 }}>{row.userName || "System"}</div>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {formatRole(row.userRole)}
          </Text>
        </div>
      ),
    },
    {
      title: "Action",
      dataIndex: "action",
      key: "action",
      width: 110,
      render: (action) => (
        <Tag color={ACTION_COLORS[action] || "default"}>{action}</Tag>
      ),
    },
    {
      title: "Module",
      dataIndex: "module",
      key: "module",
      width: 190,
    },
    {
      title: "What changed",
      key: "summary",
      render: (_, row) => changeSummary(row),
    },
    {
      title: "Request",
      dataIndex: "requestId",
      key: "requestId",
      width: 170,
    },
    {
      title: "Details",
      key: "details",
      width: 90,
      render: (_, row) => (
        <Button type="link" onClick={() => setSelectedLog(row)}>
          View
        </Button>
      ),
    },
  ];

  const detailChanges =
    selectedLog?.changes?.length > 0
      ? selectedLog.changes
      : selectedLog?.action === "CREATE"
        ? documentFields(selectedLog.afterDocument).map((item) => ({
          field: item.field,
          oldValue: null,
          newValue: item.value,
        }))
        : selectedLog?.action === "DELETE"
          ? documentFields(selectedLog.beforeDocument).map((item) => ({
            field: item.field,
            oldValue: item.value,
            newValue: null,
          }))
          : [];

  return (
    <div>
      <div style={{ marginTop: 18, marginBottom: 18 }}>
        <Text
          style={{
            display: "block",
            fontSize: 11,
            letterSpacing: 3,
            color: "#22c55e",
            textTransform: "uppercase",
            marginBottom: 6,
          }}
        >
          Audit
        </Text>
        <Title
          style={{
            margin: 0,
            fontFamily: '"Inter", sans-serif',
            fontWeight: 500,
            fontSize: 28,
          }}
        >
          Logs & Reports
        </Title>
        <Text type="secondary">
          Sample history of API changes, including who made them and what was
          updated.
        </Text>
      </div>

      <Space wrap style={{ marginBottom: 16 }}>
        <Input.Search
          allowClear
          placeholder="Search user, module, request"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          style={{ width: 280 }}
        />
        <Select
          value={actionFilter}
          onChange={setActionFilter}
          style={{ width: 160 }}
          options={[
            { value: "all", label: "All actions" },
            { value: "CREATE", label: "Create" },
            { value: "UPDATE", label: "Update" },
            { value: "ROLLBACK", label: "Rollback" },
            { value: "DELETE", label: "Delete" },
          ]}
        />
        <Select
          value={periodFilter}
          onChange={setPeriodFilter}
          style={{ width: 160 }}
          options={[
            { value: "all", label: "All time" },
            { value: "hour", label: "Last hour" },
            { value: "today", label: "Today" },
            { value: "week", label: "Week" },
            { value: "month", label: "Monthly" },
            { value: "year", label: "Yearly" },
          ]}
        />
        <Button
          onClick={handleRefresh}
          loading={refreshing}
          style={{ borderRadius: 8, fontWeight: 600 }}
          icon={<TfiReload />}
        />
      </Space>

      <DynamicDataTable
        title="Audit logs"
        columns={columns}
        data={rows}
        pageSize={10}
        bordered
        size="small"
        loading={refreshing}
        tableStyle={{ borderRadius: 12, overflow: "hidden" }}
      />

      <AppModal
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title="Change details"
        width={760}
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Button onClick={() => setSelectedLog(null)}>Close</Button>
          </div>
        }
      >
        {selectedLog && (
          <div style={{ paddingTop: 16 }}>
            <DetailBlock title="Request">
              <div>
                {selectedLog.userName || "System"} · {selectedLog.action} ·{" "}
                {selectedLog.module}
              </div>
              <Text type="secondary">
                {formatWhen(selectedLog.createdAt)} · {selectedLog.requestId}
              </Text>
              {selectedLog.rollbackOf && (
                <div>
                  <Text type="secondary">
                    Rollback of {selectedLog.rollbackOf}
                  </Text>
                </div>
              )}
            </DetailBlock>

            <DetailBlock title="Field changes">
              <DynamicDataTable
                columns={[
                  { title: "Field", dataIndex: "field", key: "field" },
                  {
                    title: "Before",
                    dataIndex: "oldValue",
                    key: "oldValue",
                    render: (value) => formatValue(value),
                  },
                  {
                    title: "After",
                    dataIndex: "newValue",
                    key: "newValue",
                    render: (value) => formatValue(value),
                  },
                ]}
                data={detailChanges.map((change, index) => ({
                  ...change,
                  key: `${change.field}-${index}`,
                }))}
                noPagination
                showCount={false}
                bordered
                size="small"
                tableStyle={{ borderRadius: 12, overflow: "hidden" }}
              />
            </DetailBlock>
          </div>
        )}
      </AppModal>
    </div>
  );
}
