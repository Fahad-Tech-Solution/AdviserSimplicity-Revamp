import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import { App as AntdApp, ConfigProvider } from "antd";
import { Provider as JotaiProvider } from "jotai";
import { BrowserRouter, HashRouter } from "react-router-dom";
import "bootstrap/dist/css/bootstrap.min.css";
import "./inter.css";
import { appStore } from "./store/jotaiStore";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: "#22c55e",
          fontFamily: '"Inter", sans-serif',
          fontSize: 14,
          fontSizeSM: 13,
          fontSizeLG: 16,
          fontSizeHeading3: 22,
          fontSizeHeading4: 20,
          fontSizeHeading5: 16,
          fontWeightStrong: 600,
        },
      }}
    >
      <JotaiProvider store={appStore}>
        <AntdApp>
          <HashRouter>
            {/* <BrowserRouter> */}
            <App />
            {/* </BrowserRouter> */}
          </HashRouter>
        </AntdApp>
      </JotaiProvider>
    </ConfigProvider>
  </StrictMode>,
);
