import React from "react";
import {createRoot} from "react-dom/client";
import {StorefrontApp} from "./storefront-app";
import {MarketplaceApp} from "./marketplace-app";
import "./styles.css";
const app=window.location.pathname==="/marketplace"||window.location.pathname.startsWith("/marketplace/")?<MarketplaceApp/>:<StorefrontApp/>;
createRoot(document.getElementById("root")!).render(<React.StrictMode>{app}</React.StrictMode>);
