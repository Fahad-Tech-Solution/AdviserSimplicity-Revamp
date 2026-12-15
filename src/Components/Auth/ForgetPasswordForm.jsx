import { useEffect, useMemo, useState } from "react";
import { Alert, App as AntdApp, Button, Form, Input, Space, Typography } from "antd";
import { Link, useNavigate } from "react-router-dom";
import logo from "../../assets/svg/Enter OTP-pana.svg";
import { ClockCircleOutlined } from "@ant-design/icons";
import useApi from "../../hooks/useApi";

const { Title, Text } = Typography;
const OTP_EXPIRY_SECONDS = 10 * 60;

function formatRemainingTime(totalSeconds) {
  const safeSeconds = Math.max(totalSeconds, 0);
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

const formatTime = (seconds) => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
};

export default function ForgetPasswordForm() {
  const { message } = AntdApp.useApp();
  const navigate = useNavigate();
  const api = useApi();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [timeLeft, setTimeLeft] = useState(OTP_EXPIRY_SECONDS);
  const [error, setError] = useState("");
  const [loginAttemptsFailed, setLoginAttemptsFailed] = useState(0);


  const heading = useMemo(() => {
    if (step === 2) return "Verify OTP";
    if (step === 3) return "Reset Password";
    return "Forgot Password";
  }, [step]);

  const subtitle = useMemo(() => {
    if (step === 2) return "Enter the OTP sent to your email.";
    if (step === 3) return "Enter your new password.";
    return "Enter your email for reset instructions.";
  }, [step]);

  const isOtpExpired = step === 2 && timeLeft === 0;

  useEffect(() => {
    if (step !== 2 || timeLeft <= 0) return undefined;

    const timer = window.setInterval(() => {
      setTimeLeft((current) => {
        if (current <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return current - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [step, timeLeft]);

  // Timer effect counting down every 1 second (1000ms)
  useEffect(() => {
    if (loginAttemptsFailed > 0) {
      const timer = setInterval(() => {
        setLoginAttemptsFailed((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000); // 1000ms = 1 second

      return () => clearInterval(timer);
    }
  }, [loginAttemptsFailed]);

  const handleSendOtp = async (values) => {
    try {
      setSubmitting(true);
      const cleanedEmail = values.email?.toLowerCase().trim();
      await api.patch("/auth/forgot-password", { email: cleanedEmail });
      setEmail(cleanedEmail);
      setTimeLeft(OTP_EXPIRY_SECONDS);
      setStep(2);
      message.success("OTP sent to your email.");
    } catch (err) {
      message.error(err?.response?.data?.message || "Failed to send OTP.");
      setError(err?.response?.data?.message || "Failed to send OTP.");

      setLoginAttemptsFailed(err?.response?.data?.retryAfter || 900)

    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (values) => {
    if (isOtpExpired) {
      message.error("OTP has expired. Please resend OTP and try again.");
      return;
    }

    try {
      setSubmitting(true);
      const cleanedOtp = values.otp?.trim();
      await api.post("/auth/verify-otp", { email, otp: cleanedOtp });
      setOtp(cleanedOtp);
      setStep(3);
      message.success("OTP verified.");
    } catch (err) {
      message.error(err?.response?.data?.message || "OTP verification failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (values) => {
    try {
      setSubmitting(true);
      await api.patch("/auth/reset-password", {
        email,
        otp,
        newPassword: values.newPassword,
      });
      message.success("Password updated successfully.");
      navigate("/auth/login", { replace: true });
    } catch (err) {
      message.error(
        err?.response?.data?.message || "Failed to reset password.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="row g-0 h-100 ">
      <div className="col-md-6 p-4 p-lg-5 d-flex flex-column justify-content-center">
        <Title
          level={3}
          style={{ marginBottom: 4, fontFamily: '"Inter", sans-serif' }}
          className="text-center"
        >
          {heading}
        </Title>
        <Text type="secondary" className="text-center w-100">
          {subtitle}
        </Text>

        {error !== "" && error !== undefined && error !== null &&
          <Alert
            type="error"
            showIcon
            style={{ marginTop: 16, marginBottom: 16 }}
            message={error || "Too many failed login attempts"}
            description={
              loginAttemptsFailed > 0 ? (
                <Space size="small" style={{ marginTop: 4 }}>
                  <ClockCircleOutlined />
                  <span>Remaining cooling time:</span>
                  <Text type="danger" strong>
                    {formatTime(loginAttemptsFailed)}
                  </Text>
                </Space>
              ) : null
            }
          />
        }

        {step === 1 && (
          <Form
            layout="vertical"
            requiredMark={false}
            style={{ marginTop: 18 }}
            onFinish={handleSendOtp}
          >
            <Form.Item
              label="Email"
              name="email"
              rules={[
                { required: true, message: "Email is required" },
                { type: "email", message: "Enter a valid email" },
              ]}
            >
              <Input size="large" placeholder="someone@example.com" />
            </Form.Item>
            <Button
              type="primary"
              size="large"
              block
              htmlType="submit"
              loading={submitting}
            >
              Send OTP
            </Button>
          </Form>
        )}

        {step === 2 && (
          <Form
            layout="vertical"
            requiredMark={false}
            style={{ marginTop: 18 }}
            onFinish={handleVerifyOtp}
          >
            {isOtpExpired ? (
              <div
                style={{
                  marginBottom: 12,
                  color: "#dc2626",
                  fontSize: 14,
                  fontWeight: 500,
                }}
              >
                OTP expired. Please resend OTP to continue.
              </div>
            ) : null}
            <Form.Item
              label="OTP"
              name="otp"
              rules={[{ required: true, message: "OTP is required" }]}
              extra={
                <span
                  style={{
                    float: "right",
                    fontWeight: 400,
                    color: "rgba(12, 177, 48, 0.66)",
                    fontSize: 14,
                    fontFamily: '"Inter", sans-serif',
                  }}
                >
                  {formatRemainingTime(timeLeft)}
                </span>
              }
            >
              <Input.OTP length={6} size="large" />
            </Form.Item>
            <Button
              type="primary"
              size="large"
              block
              htmlType="submit"
              loading={submitting}
              disabled={isOtpExpired}
            >
              Verify OTP
            </Button>
          </Form>
        )}

        {step === 3 && (
          <Form
            layout="vertical"
            requiredMark={false}
            style={{ marginTop: 18 }}
            onFinish={handleReset}
          >
            <Form.Item
              label="New Password"
              name="newPassword"
              rules={[
                { required: true, message: "New password is required" },
                { min: 8, message: "Minimum 8 characters" },
              ]}
            >
              <Input.Password size="large" placeholder="New password" />
            </Form.Item>
            <Form.Item
              label="Confirm Password"
              name="confirmPassword"
              dependencies={["newPassword"]}
              rules={[
                { required: true, message: "Confirm your password" },
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!value || getFieldValue("newPassword") === value) {
                      return Promise.resolve();
                    }
                    return Promise.reject(new Error("Passwords do not match"));
                  },
                }),
              ]}
            >
              <Input.Password size="large" placeholder="Confirm password" />
            </Form.Item>
            <Button
              type="primary"
              size="large"
              block
              htmlType="submit"
              loading={submitting}
            >
              Reset Password
            </Button>
          </Form>
        )}

        <div style={{ textAlign: "center", marginTop: 14 }}>
          {step === 1 ? (
            <Link to="/auth/login" style={{ color: "#22c55e" }}>
              Back to login
            </Link>
          ) : (
            <Button
              type="link"
              onClick={() => {
                setTimeLeft(OTP_EXPIRY_SECONDS);
                setStep(1);
              }}
            >
              Resend OTP
            </Button>
          )}
        </div>
      </div>
      <div className="col-md-6 d-none d-md-flex align-items-center justify-content-center bg-light">
        <img
          src={logo}
          alt="Forgot password illustration"
          style={{
            width: "100%",
            maxHeight: 420,
            objectFit: "contain",
            padding: 18,
          }}
        />
      </div>
    </div>
  );
}
