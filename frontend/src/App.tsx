import { Navigate, Route, Routes } from "react-router-dom";
import { AppProvider } from "@/context/AppContext";
import { AppShell } from "@/components/layout/AppShell";
import ExecutiveOverview from "@/pages/ExecutiveOverview";
import SalesIntelligence from "@/pages/SalesIntelligence";
import InventoryManagement from "@/pages/InventoryManagement";
import ProfitabilityAnalytics from "@/pages/ProfitabilityAnalytics";
import ExpiryStockRisk from "@/pages/ExpiryStockRisk";
import SupplierIntelligence from "@/pages/SupplierIntelligence";
import AbcXyzAnalysis from "@/pages/AbcXyzAnalysis";
import DemandForecasting from "@/pages/DemandForecasting";
import TransactionCenter from "@/pages/TransactionCenter";
import SqlAnalyticsLab from "@/pages/SqlAnalyticsLab";
import SystemHealth from "@/pages/SystemHealth";

export default function App() {
  return (
    <AppProvider>
      <AppShell>
        <Routes>
          <Route path="/" element={<ExecutiveOverview />} />
          <Route path="/sales" element={<SalesIntelligence />} />
          <Route path="/inventory" element={<InventoryManagement />} />
          <Route path="/profitability" element={<ProfitabilityAnalytics />} />
          <Route path="/risk" element={<ExpiryStockRisk />} />
          <Route path="/suppliers" element={<SupplierIntelligence />} />
          <Route path="/abc-xyz" element={<AbcXyzAnalysis />} />
          <Route path="/forecasting" element={<DemandForecasting />} />
          <Route path="/transactions" element={<TransactionCenter />} />
          <Route path="/sql-lab" element={<SqlAnalyticsLab />} />
          <Route path="/system-health" element={<SystemHealth />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </AppProvider>
  );
}
