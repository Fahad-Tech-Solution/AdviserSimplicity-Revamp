import {  useMemo, useRef, useState } from "react";
import {
  Avatar,
  Button,
  ConfigProvider,
  Dropdown,
  message,
  Modal,
  notification,
  Spin,
  Tooltip,
} from "antd";
import DynamicDataTable from "../../../Common/DynamicDataTable";
import { normalizeMyClientsList } from "../../../../hooks/helpers";
import {
  discoveryDataAtom,
  discoverySectionQuestionsAtom,
  loggedInUser,
  MyClientsData,
  SelectedClient,
  userDashboardLoading,
  goalsDataAtom,
  goalsSectionQuestionsAtom,
  riskProfileDataAtom,
  InvestmentOffersData,
  SelectedReview,
  SelectedReviewAllData,
  selectedClientsReview,
  clientReviewQuestion,
} from "../../../../store/authState";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import {
  CheckOutlined,
  CloseOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  FileTextOutlined,
  LoadingOutlined,
  MailOutlined,
  SettingOutlined,
  SwapOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import useApi from "../../../../hooks/useApi";
import { useNavigate } from "react-router-dom";
import { generatePersonalDetailsDocument } from "../../../Common/docx/generatePersonalDetailsDocument";
import { MdOutlineArchive } from "react-icons/md";
import AssignClient from "./components/AssignClient";

const getInitials = (name = "") => {
  const parts = name.trim().split(/\s+/);
  if (!parts.length) return "";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

const formatDate = (value) => {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  // Invalid date
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-AU");
};

const getClientName = (client = {}) =>
  client.clientPreferredName ||
  client.clientGivenName ||
  client.firstName ||
  client.name ||
  "";

const getPartnerName = (partner = {}) =>
  partner.partnerPreferredName ||
  partner.partnerGivenName ||
  partner.firstName ||
  partner.name ||
  "";

const getClientLastName = (client = {}) =>
  client.clientLastName || client.lastName || "";

const getClientEmail = (client = {}) => client.Email || client.email || "";

const getPartnerEmail = (partner = {}) =>
  partner.partnerEmail || partner.email || "";

const getClientPhone = (client = {}) =>
  client.clientMobile || client.clientPhone || client.phone || "";

const getPartnerPhone = (partner = {}) =>
  partner.partnerMobile || partner.partnerPhone || partner.phone || "";

const getClientAddress = (client = {}) =>
  client.clientHomeAddress || client.clientAddress || client.address || "";

const getPartnerAddress = (partner = {}) =>
  partner.partnerHomeAddress || partner.partnerAddress || partner.address || "";

const MEMBER_NAME_STYLE = {
  fontFamily: '"Inter", sans-serif',
  fontSize: 12,
  color: "rgb(55, 65, 81)",
  fontWeight: 600,
};

const buildMembersNode = (client = {}, partner = {}) => {
  const clientName = getClientName(client) || "—";
  const partnerName = getPartnerName(partner);

  return (
    <div style={{ display: "grid", gap: 4 }}>
      <div>
        <span style={MEMBER_NAME_STYLE}>{clientName}</span>
        <span>
          {` - Primary${client.clientAge ? `, ${client.clientAge}` : ""}`}
        </span>
      </div>

      {partnerName ? (
        <div>
          <span style={MEMBER_NAME_STYLE}>{partnerName}</span>
          <span>
            {` - Partner${partner.partnerAge ? `, ${partner.partnerAge}` : ""}`}
          </span>
        </div>
      ) : null}
    </div>
  );
};

function normalizeSearchText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function getEmailSearchValues(record) {
  if (!record || typeof record !== "object") return [];

  return Object.entries(record)
    .filter(([key]) => key.toLowerCase().includes("email"))
    .map(([, value]) => value)
    .filter((value) => value !== undefined && value !== null && value !== "");
}

function buildRowSearchHaystack(row) {
  const client = row?.client ?? {};
  const partner = row?.partner ?? {};
  const parts = [
    row?.household,
    row?.no,
    row?._id,
    row?.assignID?.email,
    ...getEmailSearchValues(row),
    ...getEmailSearchValues(client),
    ...getEmailSearchValues(partner),
    getClientLastName(client),
    client.clientTitle,
    client.clientGivenName,
    client.clientMiddleName,
    client.clientLastName,
    client.clientPreferredName,
    getClientName(client),
    client.clientAge,
    partner.partnerTitle,
    partner.partnerGivenName,
    partner.partnerMiddleName,
    partner.partnerLastName,
    partner.partnerPreferredName,
    getPartnerName(partner),
    partner.partnerAge,
    getClientPhone(client),
    getPartnerPhone(partner),
    getClientEmail(client),
    getPartnerEmail(partner),
    getClientAddress(client),
    getPartnerAddress(partner),
  ];
  return normalizeSearchText(parts.filter((part) => part !== "").join(" "));
}

function rowMatchesSearch(row, queryRaw) {
  const q = normalizeSearchText(queryRaw).trim();
  if (!q) return true;

  const hay = buildRowSearchHaystack(row);
  const queryTerms = q.split(/\s+/);
  if (queryTerms.every((term) => hay.includes(term))) return true;

  const digitsQuery = q.replace(/\D/g, "");
  if (digitsQuery.length >= 2) {
    const phones =
      `${getClientPhone(row?.client)} ${getPartnerPhone(row?.partner)}`.replace(
        /\D/g,
        "",
      );
    if (phones.includes(digitsQuery)) return true;
  }
  return false;
}

const HouseholdTable = ({ onAction, searchText = "", viewMode = false }) => {
  const session = useAtomValue(loggedInUser);
  const navigate = useNavigate();

  const setDiscoveryData = useSetAtom(discoveryDataAtom);
  const setDiscoverySectionQuestions = useSetAtom(
    discoverySectionQuestionsAtom,
  );
  const setGoalsData = useSetAtom(goalsDataAtom);
  const setGoalsSectionQuestions = useSetAtom(goalsSectionQuestionsAtom);

  const [myClientsData, setMyClientsData] = useAtom(MyClientsData);
  const isDashboardLoading = useAtomValue(userDashboardLoading);

  const { get, post, patch, remove } = useApi();

  const [selectedClient, setSelectedClient] = useAtom(SelectedClient);
  const setRiskProfileData = useSetAtom(riskProfileDataAtom);
  const setInvestmentsData = useSetAtom(InvestmentOffersData);
  const setSelectedReview = useSetAtom(SelectedReview);
  const setSelectedReviewAllData = useSetAtom(SelectedReviewAllData);
  const setSelectedClientsReview = useSetAtom(selectedClientsReview);
  const setClientReviewQuestion = useSetAtom(clientReviewQuestion);

  const [openDropdownRowId, setOpenDropdownRowId] = useState(null);
  const [selectLoadingRowId, setSelectLoadingRowId] = useState(null);
  const [Loading, setLoading] = useState(false);
  const [assignmentClient, setAssignmentClient] = useState(null);
  /** Sync guard so onOpenChange cannot close the menu before Select loading state is applied. */
  const selectLoadingRowIdRef = useRef(null);

  const permissions =
    session?.user?.roleID?.permissions ?? session?.permissions ?? [];

  const finishSelectClientFlow = () => {
    selectLoadingRowIdRef.current = null;
    setSelectLoadingRowId(null);
    setOpenDropdownRowId(null);
  };

  const DownloadReport = async (row) => {
    setLoading(true);
    try {
      await generatePersonalDetailsDocument(
        row?._id || "",
        "template.docx",
        `Adviser Simplicity Fact Find of ${row?.client?.clientPreferredName || "Client"}.docx`,
      );
      message.success("Report downloaded.");
    } catch (error) {
      message.error(error?.message || "Failed to download report.");
    } finally {
      setLoading(false);
    }
  };

  const getClientDetails = async (row, action) => {
    const rowId = row?._id ?? row?.key;
    let yesNoQuestionsRes = [];
    let fullDetailsRes = {};
    let goalsYesNoQuestionsRes = [];
    let goalsFullDetailsRes = {};
    let riskProfileRes = {};
    let investmentsRes = {};
    setLoading(true);
    try {
      const [
        yesNoQuestionsResult,
        fullDetailsResult,
        goalsYesNoQuestionsResult,
        goalsFullDetailsResult,
        riskProfileResult,
        investments,
      ] = await Promise.allSettled([
        get(`/questions/${row?._id}`),
        get(`/dataOfAllSection/${row?._id}`),
        get(`/goalsQuestions/getByClient/${row?._id}`),
        get(`/CombinedGoalsAndObjectives/${row?._id}`),
        get(`/riskProfile/${row?._id}`),
        get(`/investmentoffer`),
      ]);

      if (goalsYesNoQuestionsResult.status === "fulfilled") {
        goalsYesNoQuestionsRes = goalsYesNoQuestionsResult.value;
      } else {
        // Assign default values for failed API call
        goalsYesNoQuestionsRes = {};
      }
      if (goalsFullDetailsResult.status === "fulfilled") {
        goalsFullDetailsRes = goalsFullDetailsResult.value;
      } else {
        // Assign default values for failed API call
        goalsFullDetailsRes = {};
      }

      if (yesNoQuestionsResult.status === "fulfilled") {
        yesNoQuestionsRes = yesNoQuestionsResult.value;
      } else {
        // Assign default values for failed API call
        yesNoQuestionsRes = {};
      }

      if (fullDetailsResult.status === "fulfilled") {
        fullDetailsRes = fullDetailsResult.value;
      } else {
        // Assign default values for failed API call
        fullDetailsRes = {};
      }

      if (riskProfileResult.status === "fulfilled") {
        riskProfileRes = riskProfileResult.value;
      } else {
        // Assign default values for failed API call
        riskProfileRes = {};
      }

      if (investments.status === "fulfilled") {
        investmentsRes = investments.value;
      } else {
        investmentsRes = {};
      }

      setDiscoverySectionQuestions(yesNoQuestionsRes);
      setDiscoveryData(fullDetailsRes);
      // Goals and Objectives Questions and Details
      setSelectedClient(row);

      setGoalsSectionQuestions(goalsYesNoQuestionsRes);
      setGoalsData(goalsFullDetailsRes);

      setRiskProfileData(riskProfileRes);

      setInvestmentsData(investmentsRes);

      const displayName = getClientLastName(row?.client || {}) || "Client";
      message.success(`"${displayName.toUpperCase()}" is active now`);
      if (action === "View") {
        navigate(`/user/discovery/personal-details`);
      }

      if (action === "Download-Report") {
        DownloadReport(row);
      }

      if (action === "View Risk Profile" || action === "viewRiskProfile") {
        navigate(`/user/discovery/risk-profile`);
      }
    } catch (error) {
      // If an unexpected error occurs, assign default values
      setDiscoverySectionQuestions([]);
      setDiscoveryData({});
      setSelectedClient(null);
      // Do not show error to the client, but log for debugging
      console.error("Error getting client details", error);
    } finally {
      finishSelectClientFlow(rowId);
      setLoading(false);
    }
  };

  const sendRiskProfileEmail = async (row) => {
    const client = row?.client || {};
    const payload = {
      name: client.clientGivenName || client.clientPreferredName || "Client",
      email: client.Email || client.email || "",
      clientFK: row?._id,
    };

    const key = "sendingEmail";

    notification.open({
      key,
      message: "Sending Email",
      description: "Please wait while we send the Risk Profile...",
      duration: 0,
      icon: (
        <ConfigProvider
          theme={{
            token: {
              colorPrimary: "#36b446",
            },
          }}
        >
          <Spin size="small" />
        </ConfigProvider>
      ),
    });

    setLoading(true);

    try {
      const res = await post("/riskprofile/email", payload);

      if (res) {
        notification.success({
          key,
          message: "Risk Profile Sent",
          description: "Risk Profile has been sent successfully.",
          duration: 3,
        });
      }
    } catch (error) {
      notification.error({
        key,
        message: "Failed to Send",
        description:
          error?.response?.data?.message ||
          "An error occurred while sending the Risk Profile.",
        duration: 3,
      });
      console.error("Error in sendRiskProfileEmail:", error);
    } finally {
      setLoading(false);
    }
  };

  const menuGenerator = (row, selectedClient) => {
    const rowId = row?._id ?? row?.key;
    const selectedId = selectedClient?._id ?? selectedClient?.key;
    const isRowSelected =
      Boolean(selectedId) && Boolean(rowId) && selectedId === rowId;
    const isSelectLoading = Boolean(rowId) && selectLoadingRowId === rowId;

    const items = [
      {
        key: "view",
        label: "View",
        icon: isSelectLoading ? (
          <Spin
            size="small"
            indicator={<LoadingOutlined spin />}
            styles={{
              indicator: {
                color: "lightgray",
              },
            }}
          />
        ) : (
          <FileTextOutlined />
        ),
      },
      { type: "divider" },
      {
        key: "downloadReport",
        label: "Download Report",
        icon: <DownloadOutlined />,
      },
      { type: "divider" },
      {
        key: "pushToAdviser",
        label: "Push to Adviser-link",
        icon: <UploadOutlined />,
      },
      { type: "divider" },
      { key: "assign", label: "Assign", icon: <SwapOutlined /> },
      { type: "divider" },
      {
        // Must differ by key so AntD `onClick({ key })` can distinguish Select vs Deselect
        key: isRowSelected ? "deselect" : "select",
        label: isRowSelected ? "Deselect" : "Select",
        icon: isSelectLoading ? (
          <Spin
            size="small"
            indicator={<LoadingOutlined spin />}
            styles={{
              indicator: {
                color: "lightgray",
              },
            }}
          />
        ) : isRowSelected ? (
          <CloseOutlined />
        ) : (
          <CheckOutlined />
        ),
        disabled: !isRowSelected && isSelectLoading,
      },
      { type: "divider" },
      {
        key: "archive",
        label: viewMode === true ? "Restore" : "Archive",
        icon: <MdOutlineArchive />,
        danger: true,
      },
      { type: "divider" },
      {
        key: "delete",
        label: "Delete",
        icon: <DeleteOutlined />,
        danger: true,
      },
    ];

    // Adviser: show Unassign instead of Assign when assigned to someone else
    if (
      permissions.includes("adviser") &&
      row?.assignID?.email &&
      session?.email &&
      row.assignID.email !== session.email
    ) {
      const assignIndex = items.findIndex((item) => item?.key === "assign");
      if (assignIndex !== -1) {
        items[assignIndex] = {
          ...items[assignIndex],
          key: "unAssign",
          label: "Unassign",
        };
      }
    }

    // Prospects + Fact Find: insert risk profile send/view after assign/unassign
    if (
      permissions.includes("prospects") &&
      permissions.includes("fact find")
    ) {
      const anchorIndex = items.findIndex(
        (item) => item?.key === "assign" || item?.key === "unAssign",
      );
      if (anchorIndex !== -1) {
        items.splice(anchorIndex + 1, 0, { type: "divider" });
        items.splice(anchorIndex + 2, 0, {
          key: row?.isRiskProfileCompleted
            ? "viewRiskProfile"
            : "sendRiskProfile",
          label: row?.isRiskProfileCompleted
            ? "View Risk Profile"
            : "Send Risk Profile",
          icon: row?.isRiskProfileCompleted ? (
            <FileTextOutlined />
          ) : (
            <MailOutlined />
          ),
        });
      }
    }

    const keyToAction = {
      view: "View",
      discovery: "Edit",
      downloadReport: "Download-Report",
      pushToAdviser: "Push-to-Adviser-link",
      assign: "Assign",
      unAssign: "Unassign",
      select: "Select",
      deselect: "Deselect",
      delete: "Delete",
      archive: "Archive",
      sendRiskProfile: "sendRiskProfile",
      viewRiskProfile: "viewRiskProfile",
    };

    return {
      items,
      onClick: ({ key }) => {
        const action = keyToAction[key] || key;
        if (
          action === "Select" ||
          action === "View" ||
          action === "Download-Report" ||
          action == "View Risk Profile" ||
          action == "viewRiskProfile"
        ) {
          void getClientDetails(row, action);
        } else if (action === "Deselect") {
          setDiscoverySectionQuestions({});
          setDiscoveryData({});
          setSelectedClient(null);
          setSelectedReview(null);
          setSelectedReviewAllData(null);
          setSelectedClientsReview([]);
          setGoalsData({});
          setGoalsSectionQuestions({});
          setRiskProfileData({});
          setInvestmentsData({});
          setClientReviewQuestion({});
        } else if (
          action == "Send Risk Profile" ||
          action == "sendRiskProfile"
        ) {
          sendRiskProfileEmail(row);
        } else if (action === "Archive") {
          SoftDeleteClient(row);
        } else if (action === "Delete") {
          DeleteClient(row);
        } else if (action === "Assign") {
          setAssignmentClient(row);
        } else if (action === "Unassign") {
          unAssignClient(row);
        }

        onAction?.(action, row);
      },
    };
  };

  let SoftDeleteClient = (row) => {
    const loadingKey = `archive-client-${row?._id}`;

    Modal.confirm({
      centered: true,
      title: `${row.softDelete ? "Restore" : "Archive"} ${getClientLastName(row?.client) || "Unknown"}?`,
      content: `Are you sure you want to ${row.softDelete ? "restore" : "archive"} this ${getClientLastName(row?.client) || "Unknown"}?`,
      okText: `${row.softDelete ? "Restore" : "Archive"}`,
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: async () => {
        message.loading({
          content: `${row.softDelete ? "Restoring" : "Archiving"} ...`,
          key: loadingKey,
          duration: 0,
        });

        try {
          setLoading(true);
          // Call the API to archive the client /personalDetails/softDelete/${row?._id}
          const response = await patch(
            `/personalDetails/softDelete/${row?._id}`,
          );

          if (response) {
            // now filter that id from MyClientsData atom
            setMyClientsData((prevData) => ({
              ...prevData,
              clients: prevData.clients.map((client) =>
                client._id === row?._id
                  ? { ...client, softDelete: !client.softDelete }
                  : client,
              ),
            }));
            message.success({
              content: `Client ${row.client.clientPreferredName} (${row.client.Email}) is ${row.softDelete ? "restored" : "archived"} successfully.`,
              key: loadingKey,
            });
          } else {
            message.destroy(loadingKey);
          }
        } catch (error) {
          message.error({
            content: `Failed to ${row.softDelete ? "restore" : "archive"} client. Please try again.`,
            key: loadingKey,
          });
          console.error(
            `Error ${row.softDelete ? "restoring" : "archiving"} client:`,
            error,
          );
        } finally {
          setLoading(false);
        }
      },
    });
  };

  let DeleteClient = (row) => {
    const loadingKey = `delete-client-${row?._id}`;

    Modal.confirm({
      centered: true,
      title: `Delete ${getClientLastName(row?.client) || "client"}?`,
      content: `Are you sure you want to delete this ${getClientLastName(row?.client) || "client"}?`,
      okText: "Delete",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      onOk: async () => {
        message.loading({
          content: `Deleting ${getClientLastName(row?.client) || "client"}... This may take up to 13 seconds. Please wait.`,
          key: loadingKey,
          duration: 0,
        });

        try {
          setLoading(true);
          // Call the API to delete the client /personalDetails/delete/${row?._id}
          const response = await remove(`/personalDetails/Delete/${row?._id}`);

          if (response) {
            // now filter that id from MyClientsData atom
            setMyClientsData((prevData) => ({
              ...prevData,
              clients: prevData.clients.filter(
                (client) => client._id !== row?._id,
              ),
            }));

            if (selectedClient?._id === row?._id) {
              setDiscoverySectionQuestions({});
              setDiscoveryData({});
              setSelectedClient(null);
              setSelectedReview(null);
              setSelectedReviewAllData(null);
              setSelectedClientsReview([]);
            }

            message.success({
              content: `Client ${row.client.clientPreferredName} (${row.client.Email}) is deleted successfully.`,
              key: loadingKey,
            });
          } else {
            message.destroy(loadingKey);
          }
        } catch (error) {
          message.error({
            content: "Failed to delete. Please try again.",
            key: loadingKey,
          });
          console.error("Error deleting client:", error);
        } finally {
          setLoading(false);
        }
      },
    });
  };

  const unAssignClient = (row) => {
    Modal.confirm({
      title: "Are you sure you want to unassign this client?",
      content: "This action will remove the client assignment.",
      okText: "Yes, Unassign",
      cancelText: "Cancel",
      okButtonProps: { danger: true },
      centered: true,
      onOk: async () => {
        setLoading(true);
        try {
          const response = await patch("/user/AssignClient", {
            clientID: row?._id,
          });
          const returnedRow =
            response?.clients && !Array.isArray(response.clients)
              ? response.clients
              : response?.client;
          const updatedRow = {
            ...row,
            ...(returnedRow && typeof returnedRow === "object"
              ? returnedRow
              : {}),
            assignID: null,
          };

          setMyClientsData((prevData) => ({
            ...prevData,
            clients: (prevData?.clients || []).map((client) =>
              client?._id === row?._id ? updatedRow : client,
            ),
          }));
          message.success("Client has been unassigned successfully.");
        } catch (error) {
          console.error("Error unassigning client:", error);
          message.error(
            error?.response?.data?.error ||
              error?.response?.data?.message ||
              "An error occurred while unassigning the client.",
          );
        } finally {
          setLoading(false);
        }
      },
    });
  };

  const columns = [
    {
      title: <div style={{ textAlign: "center", width: "100%" }}>No#</div>,
      dataIndex: "no",
      key: "no",
      width: 50,
      onCell: () => ({
        style: {
          textAlign: "center",
          fontSize: 12,
          fontWeight: 700,
          color: "#9ca3af",
        },
      }),
    },
    {
      title: "Household",
      dataIndex: "client",
      key: "household",
      render: (_, record) =>
        (() => {
          const client = record?.client || {};
          const household = (
            getClientLastName(client) || "Unknown"
          ).toUpperCase();
          const rowId = record?._id ?? record?.key;
          const selectedId = selectedClient?._id ?? selectedClient?.key;
          const isRowSelected =
            Boolean(selectedId) && Boolean(rowId) && selectedId === rowId;

          return (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
              }}
            >
              <div style={{ width: 36, height: 36 }}>
                <Avatar
                  size={36}
                  style={{
                    background:
                      "linear-gradient(135deg, #22c55e, rgb(22, 163, 74))",
                    color: "#fff",
                    fontWeight: 600,
                    fontSize: 14,
                  }}
                >
                  {getInitials(household)}
                </Avatar>
              </div>

              <div style={{ lineHeight: 1.2 }}>
                <div
                  style={{
                    fontWeight: 700,
                    textTransform: "uppercase",
                    fontSize: 13,
                    fontFamily: '"Inter", sans-serif',
                  }}
                >
                  {household}
                </div>

                {isRowSelected && (
                  <div
                    style={{
                      fontSize: 10,
                      fontFamily: '"Inter", sans-serif',
                      fontWeight: 700,
                      color: "#22c55e",
                      letterSpacing: 0.5,
                    }}
                  >
                    ACTIVE
                  </div>
                )}
              </div>
            </div>
          );
        })(),
      // Add basic alphabetical sorting on Household name
      sorter: (a, b) => {
        const nameA = String(a.household || "").toLowerCase();
        const nameB = String(b.household || "").toLowerCase();
        if (nameA < nameB) return -1;
        if (nameA > nameB) return 1;
        return 0;
      },
    },
    {
      title: "Members",
      dataIndex: "client",
      key: "members",
      onCell: () => ({
        style: { fontSize: 11, color: "#4b5563" },
      }),
      render: (_, record) => {
        const client = record?.client || {};
        const partner = !["Single", "Widowed"].includes(record.client.clientMaritalStatus) ? record?.partner || {} : {};
        return (
          <div style={{ color: "#4b5563", fontSize: 11 }}>
            {buildMembersNode(client, partner)}
          </div>
        );
      },
    },
    {
      title: "Contact",
      dataIndex: "client",
      key: "contact",
      onCell: () => ({
        style: { fontSize: 11, color: "#4b5563" },
      }),
      render: (_, record) => {
        const client = record?.client || {};
        const partner = !["Single", "Widowed"].includes(record.client.clientMaritalStatus) ? record?.partner || {} : {}
        const lines = [getClientPhone(client), getPartnerPhone(partner)].filter(
          Boolean,
        );
        return (
          <div style={{ whiteSpace: "pre-line" }}>
            {lines.join("\n") || "—"}
          </div>
        );
      },
    },
    {
      title: "Email",
      dataIndex: "client",
      key: "email",
      onCell: () => ({
        style: { fontSize: 11, color: "#4b5563" },
      }),
      render: (_, record) => {
        const client = record?.client || {};
        const partner = !["Single", "Widowed"].includes(record.client.clientMaritalStatus) ? record?.partner || {} : {};
        const lines = [getClientEmail(client), getPartnerEmail(partner)].filter(
          Boolean,
        );
        return (
          <div style={{ whiteSpace: "pre-line" }}>
            {lines.join("\n") || "—"}
          </div>
        );
      },
    },
    {
      title: "Address",
      dataIndex: "client",
      key: "address",
      onCell: () => ({
        style: { fontSize: 11, color: "#4b5563" },
      }),
      render: (_, record) => {
        const client = record?.client || {};
        const partner = !["Single", "Widowed"].includes(record.client.clientMaritalStatus) ? record?.partner || {} : {};
        const address = getClientAddress(client) || getPartnerAddress(partner);
        return address || "—";
      },
    },
    {
      title: "Last Updated",
      dataIndex: "lastUpdated",
      key: "lastUpdated",
      onCell: () => ({
        style: { fontSize: 11, color: "#4b5563" },
      }),
      render: (_, record) => formatDate(record?.updatedAt),
      sorter: (a, b) => {
        const dateA = a?.updatedAt ? new Date(a.updatedAt).getTime() : 0;
        const dateB = b?.updatedAt ? new Date(b.updatedAt).getTime() : 0;
        return dateA - dateB;
      },
    },
    {
      title: "Actions",
      key: "actions",
      render: (_, row) => {
        const rowId = row?._id ?? row?.key;
        return (
          <Dropdown
            trigger={["click"]}
            open={openDropdownRowId === rowId}
            onOpenChange={(visible) => {
              if (!visible) {
                if (selectLoadingRowIdRef.current === rowId) {
                  return;
                }
                setOpenDropdownRowId(null);
              } else {
                setOpenDropdownRowId(rowId);
              }
            }}
            menu={menuGenerator(row, selectedClient)}
            styles={{
              item: {
                fontWeight: 700,
              },
            }}
          >
            <Tooltip title="Settings">
              <Button
                type="text"
                shape="circle"
                icon={
                  // <SettingOutlined style={{ color: "#374151", fontSize: 18 }} />
                  "⚙️"
                }
                style={{ fontSize: 18 }}
              />
            </Tooltip>
          </Dropdown>
        );
      },
    },
  ];

  const clients = normalizeMyClientsList(myClientsData);

  const tableData = useMemo(
    () =>
      clients.map((item, index) => ({
        ...item,
        key: item?._id || String(index + 1),
        no: index + 1,
        household: getClientLastName(item?.client || {}) || "Unknown",
      })),
    [clients],
  );

  const filteredTableData = useMemo(() => {
    const q = String(searchText ?? "").trim();
    const allTableData = tableData.filter((row) => {
      if (viewMode === true) {
        return row.softDelete === true;
      }
      return row.softDelete !== true;
    });
    const baseData = !q
      ? allTableData
      : allTableData.filter((row) => rowMatchesSearch(row, q));

    return baseData.map((row, index) => ({
      ...row,
      no: index + 1,
    }));
  }, [tableData, searchText, viewMode]);

  const titleText =
    searchText.trim() && filteredTableData.length !== tableData.length
      ? `Showing ${filteredTableData.length} of ${tableData.length} households`
      : `Showing ${filteredTableData.length} households`;

  return (
    <>
      <DynamicDataTable
        columns={columns}
        data={filteredTableData}
        title={titleText}
        total={filteredTableData.length}
        pageSize={10}
        className="household-table"
        bordered
        size="small"
        tableStyle={{ borderRadius: 12 }}
        tableProps={{
          childrenColumnName: "__antdNestedRows__",
          loading: {
            spinning: isDashboardLoading || Loading,
            tip: "Loading households...",
          },
        }}
      />
      <AssignClient
        open={Boolean(assignmentClient)}
        client={assignmentClient}
        onClose={() => setAssignmentClient(null)}
        onSuccess={(response, employee) => {
          const returnedRow =
            response?.clients && !Array.isArray(response.clients)
              ? response.clients
              : response?.client;
          const updatedRow = {
            ...assignmentClient,
            ...(returnedRow && typeof returnedRow === "object"
              ? returnedRow
              : {}),
            assignID: employee,
          };

          setMyClientsData((prevData) => ({
            ...prevData,
            clients: (prevData?.clients || []).map((client) =>
              client?._id === assignmentClient?._id ? updatedRow : client,
            ),
          }));
        }}
      />
    </>
  );
};

export default HouseholdTable;
