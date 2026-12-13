import { BrowserRouter, Route, Routes } from "react-router-dom";
import { LocaleProvider } from "./locale.jsx";
import { AdminPage } from "../features/business/AdminPage.jsx";
import { PublicPage } from "../features/business/PublicPage.jsx";
import { HomePage } from "../features/discovery/HomePage.jsx";
import { SalesPage } from "../features/sales/SalesPage.jsx";

export function App() {
  return (
    <LocaleProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/adminsales" element={<SalesPage />} />
          <Route path="/:slug/admin" element={<AdminPage />} />
          <Route path="/:slug" element={<PublicPage />} />
        </Routes>
      </BrowserRouter>
    </LocaleProvider>
  );
}
