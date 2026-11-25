import { CheckOutlined } from "@ant-design/icons";
import { Button, message, Space, Spin, Typography } from "antd";
import { useAtom, useAtomValue } from "jotai";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { addReviewSectionsModalOpen, clientReviewQuestion, SelectedReview, SelectedReviewAllData } from "../../store/authState";
import {
    getReviewStepperRoutes,
    matchReviewRoute,
    pathMatchesReviewRoute,
} from "../Routes/User.Routes.jsx";
import { formatAustralianDate, toCommaAndDollar, verifyPersonalDetailsFilled } from "../../hooks/helpers.js";
import useApi from "../../hooks/useApi.js";
import { FaArrowRight } from "react-icons/fa6";
import dayjs from "dayjs"; // if not already imported

const { Text, Title } = Typography;

const PRIMARY_GREEN = "#22c55e";
const MUTED = "#9ca3af";
const LINE = "#e5e7eb";


function ReviewStepper({ pathname, visibleRoutes, onNavigate }) {
    const activeIndex = visibleRoutes.findIndex((r) =>
        pathMatchesReviewRoute(pathname, r)
    );
    const current = activeIndex >= 0 ? activeIndex : -1;

    return (
        <div style={{ position: "relative", marginBottom: 28, paddingTop: 8 }}>
            <div
                style={{
                    position: "absolute",
                    left: "2%",
                    right: "2%",
                    top: 30,
                    height: 2,
                    background: LINE,
                    zIndex: 0,
                }}
            />
            <div
                style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    position: "relative",
                    zIndex: 1,
                    gap: 2,
                    overflowX: "auto",
                    paddingBottom: 4,
                    paddingInline: 20,
                }}
            >
                {visibleRoutes.map((route, index) => {
                    const active = index === current;
                    const completed = index < current;
                    const icon = route.stepIcon ?? "•";
                    const label = route.stepTitle ?? route.key;

                    return (
                        <div
                            key={route.key}
                            style={{
                                flex: "1 1 56px",
                                minWidth: 52,
                                maxWidth: 120,
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                padding: "5px 2px",
                                cursor: "pointer",
                            }}
                            onClick={() => onNavigate(route.key)}
                        >
                            <div
                                style={{
                                    width: 40,
                                    height: 40,
                                    borderRadius: "50%",
                                    background: active || completed ? PRIMARY_GREEN : "#fff",
                                    border:
                                        active || completed
                                            ? `2px solid ${PRIMARY_GREEN}`
                                            : `2px solid ${LINE}`,
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    fontSize: 13,
                                    lineHeight: 1,
                                    boxShadow: active
                                        ? "0 0 0 4px rgba(34, 197, 94, .15)"
                                        : "none",
                                }}
                            >
                                {completed ? (
                                    <CheckOutlined style={{ color: "#fff", fontSize: 15 }} />
                                ) : (
                                    <span style={{ opacity: active ? 1 : 0.75 }}>{icon}</span>
                                )}
                            </div>
                            <Text
                                style={{
                                    marginTop: 8,
                                    fontSize: 9,
                                    lineHeight: 1.2,
                                    textAlign: "center",
                                    color: active || completed ? PRIMARY_GREEN : MUTED,
                                    fontWeight: active || completed ? 700 : 400,
                                    display: "block",
                                }}
                            >
                                {label}
                            </Text>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}



const ReviewStepsLayout = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const [, setIsAddSectionModalOpen] = useAtom(addReviewSectionsModalOpen);
    const [reviewQuestion, setReviewQuestion] = useAtom(clientReviewQuestion);
    const [selectedReviewAllData, setSelectedReviewAllData] = useAtom(SelectedReviewAllData)

    const [loading, setLoading] = useState(false)
    const selectedReview = useAtomValue(SelectedReview);
    let { get } = useApi();

    // 1. Get dynamically filtered stepper routes based on condition functions
    const stepperRoutes = useMemo(
        () => getReviewStepperRoutes(reviewQuestion),
        [reviewQuestion]
    );

    const matched = matchReviewRoute(location.pathname, reviewQuestion);
    const pageTitle = matched?.stepTitle ?? "Review";
    const showSteps = matched?.noReviewLayout || false

    const handleStepNavigate = (key) => {
        // Intercept "Add Section" click to open modal instead of routing
        if (key === "/user/review-routes/add-section") {

            if (verifyPersonalDetailsFilled(selectedReviewAllData)) {
                setIsAddSectionModalOpen(true);
                return;
            }
            else {
                message.error(`Please complete client details first.`);
                return;
            }
        }
        navigate(key);
    };

    /* eslint-disable react-hooks/exhaustive-deps -- stable setters and get are intentionally omitted */
    const fetchFullData = useCallback(async () => {
        try {
            setLoading(true);
            let res = await get('reviewScenario/fullDetails/' + selectedReview?._id);
            if (res?.data) {
                setSelectedReviewAllData(res.data);
                setReviewQuestion(res?.data?.reviewGoalQuestions || {});
            }
        }
        catch (error) {
            message.error(
                error?.response?.data?.message ||
                error?.message ||
                `Some error accrued Please try later`,
            );
        }
        finally {
            setLoading(false);
        }
    }, [selectedReview?._id]);
    /* eslint-enable react-hooks/exhaustive-deps */

    useEffect(() => {
        if (selectedReview?._id) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            fetchFullData();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedReview?._id])


    // Returns the navigable routes (those that appear in the stepper)
    const navigableRoutes = useMemo(
        () => stepperRoutes.filter((r) => !r.noReviewLayout),
        [stepperRoutes]
    );

    // Index of the current route among navigable routes
    const currentRouteIndex = useMemo(
        () => navigableRoutes.findIndex((r) => pathMatchesReviewRoute(location.pathname, r)),
        [navigableRoutes, location.pathname]
    );

    const ClickBack = () => {
        if (currentRouteIndex <= 0) return;
        navigate(navigableRoutes[currentRouteIndex - 1].key);
    };

    const ClickNext = () => {
        if (currentRouteIndex < 0 || currentRouteIndex >= navigableRoutes.length - 1) return;
        navigate(navigableRoutes[currentRouteIndex + 1].key);
    };


    function parseCurrencyValue(value) {
        if (value === null || value === undefined || value === "") return undefined;
        const numeric = Number(String(value).replace(/[^0-9.-]/g, ""));
        return Number.isFinite(numeric) ? numeric : undefined;
    }


    function formatCurrencyValue(value) {
        const numeric = parseCurrencyValue(value);
        return numeric !== undefined ? toCommaAndDollar(numeric) : "";
    }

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
        const shared = {}; // fields shared by client & partner
        const personUpdates = {}; // fields stored per client / partner

        // 1. Pension start date (shared)
        const person = selectedReviewAllData?.personalDetails?.[dataOf];
        const pensionStartDate = getPensionStartDate(person);

        if (pensionStartDate === null) {
            message.warning(`Date of birth or planned retirement age missing for ${dataOf}`);
        } else {
            shared.pensionStartDate = pensionStartDate;
        }

        // 2. Account based pension total (per person)
        const projectedBalance =
            selectedReviewAllData?.superannuationDetails?.[dataOf]?.projectedBalance;

        if (projectedBalance === undefined || projectedBalance === null || projectedBalance === "") {
            message.warning(`No projected balance found for ${dataOf}`);
        } else {
            personUpdates.accountBasedPensionTotal = formatCurrencyValue(projectedBalance);
        }

        const hasPersonUpdates = Object.keys(personUpdates).length > 0;

        // nothing valid to save
        if (!shared.pensionStartDate && !hasPersonUpdates) return;

        setSelectedReviewAllData((prev) => ({
            ...prev,
            retirementAdequacyDetails: {
                ...prev?.retirementAdequacyDetails,
                ...shared,
                ...(hasPersonUpdates
                    ? {
                        [dataOf]: {
                            ...prev?.retirementAdequacyDetails?.[dataOf],
                            ...personUpdates,
                        },
                    }
                    : {}),
            },
        }));

        ClickNext();
    };



    return (
        <div style={{ maxWidth: 1100, margin: "21px auto", padding: "0 0 24px" }}>
            {!showSteps && (
                <>
                    <div
                        style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 16,
                            marginBottom: 18,
                            marginTop: 18,
                            flexWrap: "wrap",
                        }}
                    >
                        <div>
                            <Text
                                style={{
                                    display: "block",
                                    fontSize: 11,
                                    letterSpacing: 3,
                                    color: PRIMARY_GREEN,
                                    textTransform: "uppercase",
                                    marginBottom: 6,
                                    fontWeight: 400,
                                }}
                            >
                                ANNUAL REVIEW
                            </Text>
                            <Title
                                style={{
                                    margin: 0,
                                    fontFamily: "Georgia,serif",
                                    fontWeight: 500,
                                    fontSize: 28,
                                }}
                            >
                                {pageTitle}
                            </Title>
                        </div>
                        <div>
                            <Space size={10}>
                                📅 Date: <Text>{formatAustralianDate(selectedReviewAllData?.scenario?.createdAt) || "10/10/2026"}</Text>
                            </Space>
                        </div>
                    </div>

                    {/* Horizontal Stepper */}

                    <ReviewStepper
                        pathname={location.pathname}
                        visibleRoutes={stepperRoutes.filter((r) => !r.noReviewLayout)}
                        onNavigate={handleStepNavigate}
                    />
                </>
            )}

            {loading ?
                <div style={{
                    minHeight: "70vh",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                }}>
                    <Spin size="large" />
                </div>
                :
                <>
                    {/* Renders the current step page component dynamically */}
                    <Outlet />
                </>
            }



            {!["/user/review-routes/whats-changed", "/user/review-routes/scenarios"].includes(location.pathname) &&
                <div style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "65px" }}>
                    <Button onClick={ClickBack} disabled={currentRouteIndex <= 0}>← Back</Button>
                    {["/user/review-routes/super-projection"].includes(location.pathname) &&
                        <Button onClick={() => extractData("client")} disabled={currentRouteIndex <= 0}>Transfer client to ABP →</Button>
                    }
                    {["/user/review-routes/super-projection"].includes(location.pathname) && selectedReviewAllData?.personalDetails?.owner.includes("partner") &&
                        <Button onClick={() => extractData("partner")} disabled={currentRouteIndex <= 0}>Transfer partner to ABP →</Button>
                    }

                    {!["/user/review-routes/summary"].includes(location.pathname) &&
                        <Button
                            onClick={ClickNext}
                            type='primary'
                            htmlType='next'
                            key='next'
                            disabled={currentRouteIndex < 0 || currentRouteIndex >= navigableRoutes.length - 1}
                        > Next →
                        </Button>
                    }
                </div>}
        </div>
    );
};

export default ReviewStepsLayout;