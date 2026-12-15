import React from "react";
import { Alert, Col, List, Space, Typography } from "antd";
import { RiErrorWarningLine } from "react-icons/ri";
import parse from "html-react-parser";
const { Title, Paragraph, Text } = Typography;

export default function ErrorSummaryAlert({ errorMessages = {}, ownerOptions = [], generalParagraphText = "" }) {
    if (!errorMessages || typeof errorMessages !== "object" || Object.keys(errorMessages).length === 0) {
        return null;
    }

    const getOwnerLabel = (key) => {
        return ownerOptions.find((option) => option.value === key)?.label || key;
    };

    const sections = [
        { key: "client", title: getOwnerLabel("client") },
        { key: "partner", title: getOwnerLabel("partner") },
        { key: "general", title: "General" },
    ].filter(
        (section) =>
            Array.isArray(errorMessages?.[section.key]) &&
            errorMessages[section.key].length > 0,
    );

    return (
        <Col xs={24} md={24}>
            <Alert
                type="error"
                showIcon
                icon={<RiErrorWarningLine style={{ fontSize: 20 }} />}
                title={
                    <Title level={5} style={{ marginBottom: 4, color: "#cf1322" }}>
                        Error Message:
                    </Title>
                }
                description={
                    <div>
                        <Paragraph style={{ marginBottom: 8, fontSize: 13, color: "#434343" }}>
                            {parse(generalParagraphText)}
                        </Paragraph>

                        {sections.map((section, sectionIndex) => (
                            <div key={section.key}>
                                <Title
                                    level={5}
                                    style={{
                                        marginBottom: 4,
                                        marginTop: sectionIndex === 0 ? 0 : 8,
                                        color: "#cf1322",
                                    }}
                                >
                                    {section.title}
                                </Title>
                                <List
                                    size="small"
                                    split={false}
                                    dataSource={errorMessages[section.key]}
                                    renderItem={(item, index) => (
                                        <List.Item style={{ padding: "4px 0" }}>
                                            <Space align="start">
                                                <span
                                                    style={{
                                                        display: "inline-flex",
                                                        alignItems: "center",
                                                        justifyContent: "center",
                                                        fontSize: 11,
                                                        fontWeight: 600,
                                                        marginTop: 2,
                                                    }}
                                                >
                                                    {index + 1} :
                                                </span>
                                                <Text style={{ fontSize: 13 }}>{item}.</Text>
                                            </Space>
                                        </List.Item>
                                    )}
                                />
                            </div>
                        ))}

                    </div>
                }
                style={{
                    borderRadius: 8,
                    border: "1px solid #ffccc7",
                    backgroundColor: "#fff2f0",
                }}
            />
        </Col>
    );
}