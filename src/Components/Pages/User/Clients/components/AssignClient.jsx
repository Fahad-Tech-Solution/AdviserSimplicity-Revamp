import { useEffect, useMemo, useState } from "react";
import {
  App as AntdApp,
  Button,
  Form,
  Select,
  Typography,
} from "antd";
import { useAtomValue } from "jotai";
import { FaArrowRight } from "react-icons/fa";
import AppModal from "../../../../Common/AppModal";
import { MyTeamData } from "../../../../../store/authState";
import useApi from "../../../../../hooks/useApi";

const { Text } = Typography;
const FORM_ID = "assign-client-form";

function normalizeEmployees(value) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.employees)) return value.employees;
  if (Array.isArray(value?.data)) return value.data;
  return [];
}

function employeeLabel(employee = {}) {
  const name = `${employee.firstName || ""} ${employee.lastName || ""}`.trim();
  if (name && employee.email) return `${name} (${employee.email})`;
  return name || employee.email || "";
}

function currentAssigneeLabel(assignee, employees) {
  if (!assignee) return "Unassigned";

  const employee =
    typeof assignee === "object"
      ? assignee
      : employees.find((item) => item?._id === assignee);

  if (employee) {
    return employeeLabel(employee) || employee._id || "Unassigned";
  }
  return String(assignee);
}

export default function AssignClient({ open, client, onClose, onSuccess }) {
  const api = useApi();
  const { message } = AntdApp.useApp();
  const teamData = useAtomValue(MyTeamData);
  const employees = useMemo(() => normalizeEmployees(teamData), [teamData]);
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) form.resetFields();
  }, [open, client?._id, form]);

  const handleFinish = async (values) => {
    if (!client?._id) {
      message.error("Could not identify the selected household.");
      return;
    }

    const employee = employees.find((item) => item?._id === values.employeeID);
    if (!employee) {
      message.error("Select a valid employee.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await api.patch("/user/AssignClient", {
        employeeID: values.employeeID,
        clientID: client._id,
      });
      onSuccess?.(response, employee);
      message.success("Client assigned successfully.");
      form.resetFields();
      onClose?.();
    } catch (error) {
      message.error(
        error?.response?.data?.error ||
          error?.response?.data?.message ||
          error?.message ||
          "Could not assign client.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppModal
      open={open}
      onClose={onClose}
      title="Assign Client"
      width={740}
      destroyOnClose
      footer={
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
            borderTop: "1px solid rgb(243, 244, 246)",
            paddingTop: 8,
          }}
        >
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="primary"
            htmlType="submit"
            form={FORM_ID}
            loading={submitting}
            style={{ background: "#22c55e", borderColor: "#22c55e" }}
          >
            Assign Client
          </Button>
        </div>
      }
    >
      <Form
        id={FORM_ID}
        form={form}
        layout="vertical"
        onFinish={handleFinish}
        style={{ marginTop: 16 }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1fr) 24px minmax(0, 1fr)",
            alignItems: "center",
            gap: 12,
            padding: 12,
            borderRadius: 12,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <Text type="secondary" style={{ display: "block", fontSize: 12 }}>
              Current Assignee
            </Text>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                minHeight: 40,
                marginTop: 8,
                padding: "0 10px",
                borderRadius: 8,
                background: "#fff",
                border: "1px solid rgba(15, 23, 42, 0.08)",
              }}
            >
              <Text strong ellipsis>
                {currentAssigneeLabel(client?.assignID, employees)}
              </Text>
            </div>
          </div>

          <FaArrowRight
            aria-hidden="true"
            style={{ justifySelf: "center", color: "#6b7280" }}
          />

          <div style={{ minWidth: 0 }}>
            <Text type="secondary" style={{ display: "block", fontSize: 12 }}>
              New Assignee
            </Text>
            <Form.Item
              name="employeeID"
              rules={[
                { required: true, message: "Select an employee to assign." },
              ]}
              style={{ marginTop: 8, marginBottom: 0 }}
            >
              <Select
                size="large"
                placeholder="Select an employee"
                options={employees
                  .filter((employee) => employee?._id)
                  .map((employee) => ({
                    value: employee._id,
                    label: employeeLabel(employee) || employee._id,
                  }))}
                showSearch
                optionFilterProp="label"
                filterOption={(input, option) =>
                  String(option?.label || "")
                    .toLowerCase()
                    .includes(input.toLowerCase())
                }
              />
            </Form.Item>
          </div>
        </div>
      </Form>
    </AppModal>
  );
}
