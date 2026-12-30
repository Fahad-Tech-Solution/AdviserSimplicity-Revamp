import { useMemo, useState } from "react";
import {
  AppstoreOutlined,
  DollarOutlined,
  FileOutlined,
  HomeOutlined,
  LogoutOutlined,
  MenuOutlined,
  UserOutlined,
} from "@ant-design/icons";
import {
  message,
  Drawer,
  Layout,
  Menu,
  Typography,
  Grid,
  Avatar,
  ConfigProvider,
  Button,
  Dropdown,
} from "antd";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import logo from "../../assets/image/Adviser-Simpilicity1.png";
import {
  allUserRoutes,
  DISCOVERY_ADD_SECTION_KEY,
  REVIEWS_ADD_SECTION_KEY,
  discoveryRoutes,
  reviewRoutes,
  strategyRoutes,
  userRoutes,
  withSpacing,
} from "../Routes/User.Routes.jsx";
import DiscoveryFlowLayout from "./DiscoveryFlowLayout.jsx";
import AddDiscoverySectionsModal from "../Pages/User/Discovery/AddSection/AddDiscoverySections.jsx";
import { useAtomValue, useSetAtom } from "jotai";
import {
  addDiscoverySectionsModalOpen,
  addReviewSectionsModalOpen,
  clientReviewQuestion,
  loggedInUser,
  SelectedClient,
  SelectedReview,
  SelectedReviewAllData,
} from "../../store/authState.js";
import useUserDashboardData from "../../hooks/useUserDashboardData";
import useAuthSession from "../../hooks/useAuthSession";
import { isAuthenticatedSession } from "../../utils/authSession";

const { Sider, Content } = Layout;
const { Title, Text } = Typography;
const { useBreakpoint } = Grid;
import { discoverySectionQuestionsAtom } from "../../store/authState.js";
import { HiDotsVertical } from "react-icons/hi";
import {
  capitalizeWords,
  verifyPersonalDetailsFilled,
} from "../../hooks/helpers.js";
import ReviewStepsLayout from "./ReviewStepsLayout.jsx";
import ReviewAddQuestions from "../Pages/User/Strategy/components/Scenarios/components/ReviewAddQuestions/ReviewAddQuestions.jsx";

export default function UserLayout() {
  const location = useLocation();
  const screens = useBreakpoint();
  const isMobile = !screens.lg;
  const session = useAtomValue(loggedInUser);
  const selectedClient = useAtomValue(SelectedClient);
  const navigate = useNavigate();
  const discoveryQuestions = useAtomValue(discoverySectionQuestionsAtom);
  const ClientReviewQuestion = useAtomValue(clientReviewQuestion);
  const setAddDiscoveryModalOpen = useSetAtom(addDiscoverySectionsModalOpen);
  const setAddReviewSectionsModalOpen = useSetAtom(addReviewSectionsModalOpen);
  const selectedReview = useAtomValue(SelectedReview);
  const selectedReviewAllData = useAtomValue(SelectedReviewAllData);

  const { logout } = useAuthSession();

  const navItems = useMemo(() => {
    const passes = (route) => route.condition?.(discoveryQuestions) !== false;
    const passes2 = (route) =>
      route.condition?.(ClientReviewQuestion) !== false;
    // `!== false` keeps routes with no `condition` visible; use `=== true` if you require condition
    return [
      ...userRoutes.filter(passes),
      {
        key: "discovery",
        ...withSpacing({ icon: "⚙️", label: "Discovery", fontSize: "13px" }),
        children: discoveryRoutes.filter(passes),
      },
      {
        key: "strategy",
        ...withSpacing({ icon: "📋", label: "Strategy", fontSize: "13px" }),
        children: strategyRoutes.filter(passes),
      },
      {
        key: "review",
        ...withSpacing({ icon: "🔄", label: "Review", fontSize: "13px" }),
        children: reviewRoutes.filter(passes2),
      },
    ];
  }, [discoveryQuestions, ClientReviewQuestion]);

  useUserDashboardData({
    enabled: isAuthenticatedSession(session),
  });

  const [drawerOpen, setDrawerOpen] = useState(false);

  const selectedKey = useMemo(() => {
    const all = [
      ...navItems.flatMap((item) => [item, ...(item.children || [])]),
    ];
    const found =
      all.find((item) => location.pathname === item.key) ||
      all.find((item) => location.pathname.startsWith(item.key));
    return found?.key || "/user";
  }, [location.pathname]);

  const visibleRoutes = useMemo(() => {
    return allUserRoutes;
  }, []);

  const handleMenuClick = (info) => {
    const selectedClientId = selectedClient?._id ?? selectedClient?.id;

    if (info.key === DISCOVERY_ADD_SECTION_KEY && selectedClientId) {
      setAddDiscoveryModalOpen(true);
      return;
    }
    const isReviewSelected = selectedReview?._id ?? selectedReview?.id;

    if (
      info.key === "/user/review-routes/add-section" &&
      selectedClientId &&
      isReviewSelected
    ) {
      if (verifyPersonalDetailsFilled(selectedReviewAllData)) {
        setAddReviewSectionsModalOpen(true);
        return;
      } else {
        message.error(`Please complete client details first.`);
        return;
      }
    }

    if (info.key.startsWith("/")) {
      const requiresSelectedClient =
        info.key.startsWith("/user/discovery") ||
        info.key.startsWith("/strategy") ||
        info.key.startsWith("/user/review-routes");

      if (requiresSelectedClient && !selectedClientId) {
        message.warning(
          "Please select a client from My Clients before proceeding.",
        );
        return;
      }

      if (
        info.key.startsWith("/user/review-routes") &&
        info.key !== "/user/review-routes/scenarios" &&
        !isReviewSelected
      ) {
        message.warning(
          "Please select the first review for the selected client",
        );
        return;
      }

      navigate(info.key);
    }
  };

  return (
    <Layout style={{ height: "100vh" }}>
      {/* Desktop sidebar */}
      {!isMobile && (
        <Sider
          width={220}
          height="100vh"
          style={{
            background: "#fff",
            borderRight: "1px solid #f0f0f0",
          }}
        >
          <div className="d-flex flex-column h-100">
            <div
              className="d-flex justify-content-center align-items-center"
              style={{ height: "100px" }}
            >
              <img
                src={logo}
                alt="logo"
                className="img-fluid"
                style={{ width: "75%", height: "auto", objectFit: "contain" }}
              />
            </div>
            <div
              style={{
                maxHeight: screens.xl
                  ? "calc(100vh - 16.9vh)"
                  : "calc(100vh - 27vh)",
                overflowY: "auto",
              }}
            // style={{ flex: 1, overflowY: "auto" }}
            >
              <ConfigProvider
                theme={{
                  components: {
                    Menu: {
                      fontSize: 12,
                      subMenuItemBg: "#fff",
                    },
                  },
                }}
              >
                <Menu
                  mode="inline"
                  selectedKeys={[selectedKey]}
                  items={navItems}
                  inlineIndent={12}
                  style={{ borderRight: 0 }}
                  styles={{
                    item: { padding: "0px 10px", height: "35px" },
                    subMenu: {
                      item: {
                        padding: "0px 20px",
                        height: "35px",
                      },
                    },
                  }}
                  onClick={(info) => handleMenuClick(info)}
                />
              </ConfigProvider>
            </div>

            {/* User Profile Section */}
            <div
              style={{
                marginTop: "auto",
                padding: "10px",
                borderTop: "1px solid #f0f0f0",
                display: "flex",
                alignItems: "center",
                gap: "10px",
                cursor: "pointer",
              }}
            >
              <Avatar
                size={35}
                src={session?.user?.profileImage}
                style={{
                  background:
                    "linear-gradient(135deg, #22c55e, rgb(22, 163, 74))",
                  color: "#fff",
                }}
              >
                {!session?.user?.profileImage &&
                  (capitalizeWords(
                    session?.user?.firstName?.charAt(0) +
                    session?.user?.lastName?.charAt(0),
                  ) ||
                    "JD")}
              </Avatar>

              <div style={{ lineHeight: 1.2, }}>
                <div style={{ fontWeight: 500, fontSize: "12px", maxWidth: "130px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {capitalizeWords(
                    session?.user?.firstName + " " + session?.user?.lastName ||
                    "John Doe",
                  )}
                </div>
                <div style={{ fontSize: "10px", color: "#888", maxWidth: "130px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {session?.user?.email || "john.doe@example.com"}
                </div>
              </div>
              <div>
                <Dropdown
                  trigger={["click"]}
                  menu={{
                    items: [
                      {
                        key: "profile",
                        label: "Profile",
                        icon: <UserOutlined />,
                        onClick: () => {
                          navigate("/user/profile");
                        },
                      },
                      {
                        key: "Logs & Reports",
                        label: "Logs & Reports",
                        icon: <FileOutlined />,
                        onClick: () => {
                          navigate("/user/logs-and-reports");
                        },
                      },
                      {
                        key: "logout",
                        label: "Logout",
                        icon: <LogoutOutlined />,
                        danger: true,
                        onClick: () => {
                          logout();
                        },
                      },
                    ],
                  }}
                  styles={{
                    root: {
                      width: 200,
                      left: "10px",
                      bottom: "65px",
                    },
                  }}
                >
                  <HiDotsVertical />
                </Dropdown>
              </div>
            </div>
          </div>
        </Sider>
      )}

      {/* Mobile drawer */}
      {isMobile && (
        <>
          <Drawer
            title={
              <span style={{ fontFamily: '"Inter", sans-serif' }}>
                Navigation
              </span>
            }
            placement="left"
            onClose={() => setDrawerOpen(false)}
            open={drawerOpen}
          >
            <Menu
              mode="vertical"
              selectedKeys={[selectedKey]}
              items={navItems}
              onClick={(info) => {
                handleMenuClick(info);
                setDrawerOpen(false);
              }}
            />
          </Drawer>

          {/* Mobile drawer button */}
          <div
            style={{
              position: "fixed",
              top: 16,
              left: 16,
              zIndex: 1000,
              background: "#fff",
              borderRadius: 8,
              padding: 6,
              boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
              cursor: "pointer",
            }}
            onClick={() => setDrawerOpen(true)}
          >
            <MenuOutlined />
          </div>
        </>
      )}

      {/* Content */}
      <Layout>
        <Content
          style={{
            background: "#fff",
            height: "100vh",
            overflowX: "hidden",
            overflowY: "auto",
          }}
        >
          <div
            style={{
              background: "#fff",
              padding: 8,
              maxWidth: screens.lg ? "1100px" : "100%",
              justifyContent: "center",
              alignItems: "center",
              margin: "0 auto",
            }}
          >
            <Routes>
              {visibleRoutes.map((r) => (
                <Route
                  key={r.key}
                  path={r.path}
                  element={r.component ?? <Navigate to="/user" replace />}
                />
              ))}
              <Route path="discovery" element={<DiscoveryFlowLayout />}>
                <Route
                  index
                  element={<Navigate to="client-summary" replace />}
                />
                {discoveryRoutes
                  .filter((r) => !r.modalOnly)
                  .map((r) => (
                    <Route
                      key={r.key}
                      path={r.routePath || r.relativePath}
                      element={r.component ?? <Navigate to="/user" replace />}
                    />
                  ))}
              </Route>
              {/* NEW: Nested Review Routes */}
              <Route path="review-routes" element={<ReviewStepsLayout />}>
                <Route index element={<Navigate to="scenarios" replace />} />
                {reviewRoutes
                  .filter((r) => !r.modalOnly)
                  .map((r) => (
                    <Route
                      key={r.key}
                      path={r.relativePath}
                      element={r.component ?? <Navigate to="/user" replace />}
                    />
                  ))}
              </Route>
            </Routes>
          </div>
        </Content>
      </Layout>
      <AddDiscoverySectionsModal />
      <ReviewAddQuestions />
    </Layout>
  );
}
