import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { ToastProvider } from "./context/ToastContext.jsx";
import { WalletProvider } from "./context/WalletContext.jsx";
import { MarketProvider } from "./context/MarketContext.jsx";
import { TxProvider } from "./context/TxContext.jsx";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <WalletProvider>
          <MarketProvider>
            <TxProvider>
              <App />
            </TxProvider>
          </MarketProvider>
        </WalletProvider>
      </ToastProvider>
    </BrowserRouter>
  </React.StrictMode>
);
